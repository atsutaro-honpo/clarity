import {
  VOXEL_BLOCK_META,
  type VoxelBlockPreset,
} from '../../renderer/VoxelTextures';

export const VOXEL_CHUNK_SIZE = 16;
export const VOXEL_DEFAULT_MIN_Y = -16;
export const VOXEL_DEFAULT_HEIGHT = 64;

const PRESET_LIST: readonly VoxelBlockPreset[] = Object.keys(
  VOXEL_BLOCK_META
) as VoxelBlockPreset[];

const PRESET_TO_ID = new Map<VoxelBlockPreset, number>();
const ID_TO_PRESET: Array<VoxelBlockPreset | null> = [null];
for (let i = 0; i < PRESET_LIST.length; i++) {
  const p = PRESET_LIST[i];
  PRESET_TO_ID.set(p, i + 1);
  ID_TO_PRESET.push(p);
}

export function voxelPresetToId(preset: VoxelBlockPreset | null): number {
  if (!preset) return 0;
  return PRESET_TO_ID.get(preset) ?? 0;
}

export function voxelIdToPreset(id: number): VoxelBlockPreset | null {
  return ID_TO_PRESET[id] ?? null;
}

export function isVoxelBlockTransparent(preset: VoxelBlockPreset | null): boolean {
  if (!preset) return true;
  return Boolean(VOXEL_BLOCK_META[preset]?.transparent);
}

export interface VoxelChunkData {
  readonly cx: number;
  readonly cz: number;
  /** 16 * height * 16 の密配列（0 = air, 1..N = VoxelBlockPreset） */
  readonly blocks: Uint8Array;
  dirty: boolean;
}

export type VoxelTerrainGenerator = (
  wx: number,
  wy: number,
  wz: number,
  seed: number
) => VoxelBlockPreset | null;

export interface VoxelWorldConfig {
  seed?: number;
  chunkSize?: number;
  minY?: number;
  height?: number;
  /** 固定ワールド時の最小/最大チャンク座標（省略時は任意座標を動的生成） */
  minChunkX?: number;
  maxChunkX?: number;
  minChunkZ?: number;
  maxChunkZ?: number;
  generator?: VoxelTerrainGenerator;
  edits?: Record<string, VoxelBlockPreset | null>;
}

export interface VoxelRaycastHit {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  normalX: number;
  normalY: number;
  normalZ: number;
  distance: number;
  preset: VoxelBlockPreset;
}

export interface VoxelAABBCollisionResult {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  hitX: boolean;
  hitY: boolean;
  hitZ: boolean;
}

function defaultVoxelGenerator(
  wx: number,
  wy: number,
  wz: number,
  seed: number
): VoxelBlockPreset | null {
  const s = seed * 0.137;
  const h = Math.round(
    Math.sin(wx * 0.08 + s) * Math.cos(wz * 0.08 - s) * 4.0 +
      Math.cos((wx + wz) * 0.04 + s * 0.5) * 2.5
  );
  if (wy > h) return null;
  if (wy === h) {
    if (h >= 5) return 'snow';
    if (h <= -2) return 'sand';
    return 'grass';
  }
  if (wy >= h - 2) return 'dirt';
  if (wy <= -15) return 'bedrock';
  return 'stone';
}

function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

function editKey(wx: number, wy: number, wz: number): string {
  return `${wx},${wy},${wz}`;
}

/**
 * 16×16×H の密配列（Uint8Array）によるボクセルチャンクワールド管理クラス。
 *
 * - 1 ワールド = 1 データ構造（シード＋変更ブロックの差分のみ保存）
 * - ブロック破壊/設置時に該当チャンクと、境界（lx=0/15, lz=0/15）なら隣接チャンクも自動で dirty 化
 * - 3D Amanatides-Woo DDA レイキャスト & O(1) 近傍 AABB 衝突判定を内蔵
 */
export class VoxelChunkWorld {
  readonly seed: number;
  readonly chunkSize: number;
  readonly minY: number;
  readonly height: number;
  readonly maxY: number;
  readonly minChunkX?: number;
  readonly maxChunkX?: number;
  readonly minChunkZ?: number;
  readonly maxChunkZ?: number;

  private readonly generator: VoxelTerrainGenerator;
  private readonly chunks = new Map<string, VoxelChunkData>();
  private readonly edits = new Map<string, VoxelBlockPreset | null>();

  constructor(config: VoxelWorldConfig = {}) {
    this.seed = config.seed ?? 1337;
    this.chunkSize = Math.max(4, Math.floor(config.chunkSize ?? VOXEL_CHUNK_SIZE));
    this.minY = Math.floor(config.minY ?? VOXEL_DEFAULT_MIN_Y);
    this.height = Math.max(8, Math.floor(config.height ?? VOXEL_DEFAULT_HEIGHT));
    this.maxY = this.minY + this.height - 1;
    this.minChunkX = config.minChunkX;
    this.maxChunkX = config.maxChunkX;
    this.minChunkZ = config.minChunkZ;
    this.maxChunkZ = config.maxChunkZ;
    this.generator = config.generator ?? defaultVoxelGenerator;

    if (config.edits) {
      this.importEdits(config.edits);
    }
  }

  private isChunkInBounds(cx: number, cz: number): boolean {
    if (this.minChunkX !== undefined && cx < this.minChunkX) return false;
    if (this.maxChunkX !== undefined && cx > this.maxChunkX) return false;
    if (this.minChunkZ !== undefined && cz < this.minChunkZ) return false;
    if (this.maxChunkZ !== undefined && cz > this.maxChunkZ) return false;
    return true;
  }

  worldToChunk(wx: number, wz: number): { cx: number; cz: number; lx: number; lz: number } {
    const cx = Math.floor(wx / this.chunkSize);
    const cz = Math.floor(wz / this.chunkSize);
    const lx = wx - cx * this.chunkSize;
    const lz = wz - cz * this.chunkSize;
    return { cx, cz, lx, lz };
  }

  private blockIndex(lx: number, ly: number, lz: number): number {
    return (ly * this.chunkSize + lz) * this.chunkSize + lx;
  }

  getChunkCount(): number {
    return this.chunks.size;
  }

  getLoadedChunks(): VoxelChunkData[] {
    return Array.from(this.chunks.values());
  }

  getChunk(cx: number, cz: number): VoxelChunkData | undefined {
    return this.chunks.get(chunkKey(cx, cz));
  }

  ensureChunk(cx: number, cz: number): VoxelChunkData | null {
    if (!this.isChunkInBounds(cx, cz)) return null;
    const key = chunkKey(cx, cz);
    const existing = this.chunks.get(key);
    if (existing) return existing;

    const size = this.chunkSize;
    const blocks = new Uint8Array(size * this.height * size);
    const baseX = cx * size;
    const baseZ = cz * size;

    for (let lz = 0; lz < size; lz++) {
      const wz = baseZ + lz;
      for (let lx = 0; lx < size; lx++) {
        const wx = baseX + lx;
        for (let ly = 0; ly < this.height; ly++) {
          const wy = this.minY + ly;
          const ek = editKey(wx, wy, wz);
          const preset = this.edits.has(ek)
            ? (this.edits.get(ek) ?? null)
            : this.generator(wx, wy, wz, this.seed);
          const id = voxelPresetToId(preset);
          if (id !== 0) {
            blocks[this.blockIndex(lx, ly, lz)] = id;
          }
        }
      }
    }

    const chunk: VoxelChunkData = { cx, cz, blocks, dirty: true };
    this.chunks.set(key, chunk);
    return chunk;
  }

  /**
   * 固定サイズワールドの全チャンクを一括生成する（例: min=-4, max=3 で 8×8 = 128×128）。
   */
  generateAllBoundsChunks(): number {
    if (
      this.minChunkX === undefined ||
      this.maxChunkX === undefined ||
      this.minChunkZ === undefined ||
      this.maxChunkZ === undefined
    ) {
      return 0;
    }
    let count = 0;
    for (let cz = this.minChunkZ; cz <= this.maxChunkZ; cz++) {
      for (let cx = this.minChunkX; cx <= this.maxChunkX; cx++) {
        if (this.ensureChunk(cx, cz)) count++;
      }
    }
    return count;
  }

  unloadChunk(cx: number, cz: number): boolean {
    return this.chunks.delete(chunkKey(cx, cz));
  }

  getDirtyChunks(): VoxelChunkData[] {
    const out: VoxelChunkData[] = [];
    for (const c of this.chunks.values()) {
      if (c.dirty) out.push(c);
    }
    return out;
  }

  clearDirty(cx: number, cz: number): void {
    const c = this.chunks.get(chunkKey(cx, cz));
    if (c) c.dirty = false;
  }

  getBlockId(wx: number, wy: number, wz: number): number {
    const ix = Math.floor(wx);
    const iy = Math.floor(wy);
    const iz = Math.floor(wz);
    if (iy < this.minY || iy > this.maxY) return 0;
    const { cx, cz, lx, lz } = this.worldToChunk(ix, iz);
    const chunk = this.chunks.get(chunkKey(cx, cz));
    if (!chunk) return 0;
    return chunk.blocks[this.blockIndex(lx, iy - this.minY, lz)];
  }

  getBlock(wx: number, wy: number, wz: number): VoxelBlockPreset | null {
    return voxelIdToPreset(this.getBlockId(wx, wy, wz));
  }

  /**
   * ブロックを設置または破壊（null）し、差分マップへ記録＆必要なら隣接チャンクも dirty にする。
   */
  setBlock(
    wx: number,
    wy: number,
    wz: number,
    preset: VoxelBlockPreset | null,
    recordEdit = true
  ): boolean {
    const ix = Math.floor(wx);
    const iy = Math.floor(wy);
    const iz = Math.floor(wz);
    if (iy < this.minY || iy > this.maxY) return false;
    const { cx, cz, lx, lz } = this.worldToChunk(ix, iz);
    const chunk = this.ensureChunk(cx, cz);
    if (!chunk) return false;

    const nextId = voxelPresetToId(preset);
    const idx = this.blockIndex(lx, iy - this.minY, lz);
    const prevId = chunk.blocks[idx];
    if (prevId === nextId) return false;

    chunk.blocks[idx] = nextId;
    chunk.dirty = true;

    // 境界ブロック変更時は隣接チャンクの露出面も再構築させる
    if (lx === 0) {
      const nb = this.chunks.get(chunkKey(cx - 1, cz));
      if (nb) nb.dirty = true;
    } else if (lx === this.chunkSize - 1) {
      const nb = this.chunks.get(chunkKey(cx + 1, cz));
      if (nb) nb.dirty = true;
    }
    if (lz === 0) {
      const nb = this.chunks.get(chunkKey(cx, cz - 1));
      if (nb) nb.dirty = true;
    } else if (lz === this.chunkSize - 1) {
      const nb = this.chunks.get(chunkKey(cx, cz + 1));
      if (nb) nb.dirty = true;
    }

    if (recordEdit) {
      this.edits.set(editKey(ix, iy, iz), preset);
    }
    return true;
  }

  exportEdits(): Record<string, VoxelBlockPreset | null> {
    const obj: Record<string, VoxelBlockPreset | null> = {};
    for (const [k, v] of this.edits.entries()) {
      obj[k] = v;
    }
    return obj;
  }

  importEdits(edits: Record<string, VoxelBlockPreset | null>): void {
    for (const [key, preset] of Object.entries(edits)) {
      const parts = key.split(',');
      if (parts.length !== 3) continue;
      const x = Number(parts[0]);
      const y = Number(parts[1]);
      const z = Number(parts[2]);
      if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z)) continue;
      this.edits.set(key, preset);
      const { cx, cz } = this.worldToChunk(x, z);
      if (this.chunks.has(chunkKey(cx, cz))) {
        this.setBlock(x, y, z, preset, false);
      }
    }
  }

  /**
   * 3D Amanatides-Woo DDA による高速ボクセルレイキャスト（Entity 走査不要・O(maxDist)）。
   */
  raycastVoxel(
    origin: { x: number; y: number; z: number },
    dir: { x: number; y: number; z: number },
    maxDist = 8
  ): VoxelRaycastHit | null {
    const len = Math.hypot(dir.x, dir.y, dir.z);
    if (len < 1e-6 || maxDist <= 0) return null;
    const dx = dir.x / len;
    const dy = dir.y / len;
    const dz = dir.z / len;

    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);

    const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
    const stepY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
    const stepZ = dz > 0 ? 1 : dz < 0 ? -1 : 0;

    const tDeltaX = stepX !== 0 ? Math.abs(1 / dx) : Infinity;
    const tDeltaY = stepY !== 0 ? Math.abs(1 / dy) : Infinity;
    const tDeltaZ = stepZ !== 0 ? Math.abs(1 / dz) : Infinity;

    let tMaxX =
      stepX > 0
        ? (x + 1 - origin.x) * tDeltaX
        : stepX < 0
          ? (origin.x - x) * tDeltaX
          : Infinity;
    let tMaxY =
      stepY > 0
        ? (y + 1 - origin.y) * tDeltaY
        : stepY < 0
          ? (origin.y - y) * tDeltaY
          : Infinity;
    let tMaxZ =
      stepZ > 0
        ? (z + 1 - origin.z) * tDeltaZ
        : stepZ < 0
          ? (origin.z - z) * tDeltaZ
          : Infinity;

    let dist = 0;
    let normalX = 0;
    let normalY = 0;
    let normalZ = 0;

    const maxSteps = Math.ceil(maxDist * 3) + 4;
    for (let i = 0; i < maxSteps && dist <= maxDist; i++) {
      const hitPreset = this.getBlock(x, y, z);
      if (hitPreset) {
        return {
          x,
          y,
          z,
          nx: x + normalX,
          ny: y + normalY,
          nz: z + normalZ,
          normalX,
          normalY,
          normalZ,
          distance: dist,
          preset: hitPreset,
        };
      }

      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        x += stepX;
        dist = tMaxX;
        tMaxX += tDeltaX;
        normalX = -stepX;
        normalY = 0;
        normalZ = 0;
      } else if (tMaxY < tMaxZ) {
        y += stepY;
        dist = tMaxY;
        tMaxY += tDeltaY;
        normalX = 0;
        normalY = -stepY;
        normalZ = 0;
      } else {
        z += stepZ;
        dist = tMaxZ;
        tMaxZ += tDeltaZ;
        normalX = 0;
        normalY = 0;
        normalZ = -stepZ;
      }
    }
    return null;
  }

  /**
   * 移動する AABB（プレイヤーや敵）とボクセルチャンクの O(1) 近傍衝突解決。
   */
  resolveAABBCollision(
    pos: { x: number; y: number; z: number },
    half: { x: number; y: number; z: number },
    vel: { x: number; y: number; z: number },
    dt: number
  ): VoxelAABBCollisionResult {
    let x = pos.x;
    let y = pos.y;
    let z = pos.z;
    let vx = vel.x;
    let vy = vel.y;
    let vz = vel.z;
    let hitX = false;
    let hitY = false;
    let hitZ = false;
    let grounded = false;
    const eps = 1e-4;

    const overlapsSolid = (cx: number, cy: number, cz: number): boolean => {
      const minBX = Math.floor(cx - half.x + eps);
      const maxBX = Math.floor(cx + half.x - eps);
      const minBY = Math.floor(cy - half.y + eps);
      const maxBY = Math.floor(cy + half.y - eps);
      const minBZ = Math.floor(cz - half.z + eps);
      const maxBZ = Math.floor(cz + half.z - eps);
      for (let by = minBY; by <= maxBY; by++) {
        for (let bz = minBZ; bz <= maxBZ; bz++) {
          for (let bx = minBX; bx <= maxBX; bx++) {
            if (this.getBlockId(bx, by, bz) !== 0) return true;
          }
        }
      }
      return false;
    };

    // Y 軸解決（着地・天井）
    const nextY = y + vy * dt;
    if (overlapsSolid(x, nextY, z)) {
      hitY = true;
      if (vy < 0) {
        const feetBlockY = Math.floor(nextY - half.y + eps);
        y = feetBlockY + 1 + half.y;
        grounded = true;
      } else if (vy > 0) {
        const headBlockY = Math.floor(nextY + half.y - eps);
        y = headBlockY - half.y;
      }
      vy = 0;
    } else {
      y = nextY;
    }

    // X 軸解決
    const nextX = x + vx * dt;
    if (overlapsSolid(nextX, y, z)) {
      hitX = true;
      if (vx > 0) {
        const wallX = Math.floor(nextX + half.x - eps);
        x = wallX - half.x;
      } else if (vx < 0) {
        const wallX = Math.floor(nextX - half.x + eps);
        x = wallX + 1 + half.x;
      }
      vx = 0;
    } else {
      x = nextX;
    }

    // Z 軸解決
    const nextZ = z + vz * dt;
    if (overlapsSolid(x, y, nextZ)) {
      hitZ = true;
      if (vz > 0) {
        const wallZ = Math.floor(nextZ + half.z - eps);
        z = wallZ - half.z;
      } else if (vz < 0) {
        const wallZ = Math.floor(nextZ - half.z + eps);
        z = wallZ + 1 + half.z;
      }
      vz = 0;
    } else {
      z = nextZ;
    }

    return { x, y, z, vx, vy, vz, grounded, hitX, hitY, hitZ };
  }
}
