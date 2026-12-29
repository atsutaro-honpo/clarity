import type { Entity } from '../../core/Entity';
import type { VoxelBlockPreset } from '../../renderer/VoxelTextures';
import {
  VOXEL_CHUNK_SIZE,
  VOXEL_DEFAULT_HEIGHT,
  VOXEL_DEFAULT_MIN_Y,
  VoxelChunkWorld,
  type VoxelTerrainGenerator,
} from './VoxelChunkWorld';

export interface VoxelWorldExcludeBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export type VoxelWorldBiomePreset = 'default' | 'blockacraft_frontier';

/**
 * SceneJSON へシリアライズ可能なボクセルチャンクワールド設定。
 * 1 ワールド = 1 Entity でシードと変更差分（edits）だけを軽量保存する。
 */
export interface VoxelWorldData {
  seed: number;
  chunkSize?: number;
  minChunkX: number;
  maxChunkX: number;
  minChunkZ: number;
  maxChunkZ: number;
  minY?: number;
  height?: number;
  biomePreset?: VoxelWorldBiomePreset;
  /** 中央の既存エリア（例: BlockaCraft の 52x52）を空けてハイブリッド接続するための除外矩形 */
  excludeBounds?: VoxelWorldExcludeBounds;
  /** プレイヤーや AI が破壊/設置したブロックの変更差分のみ保存 */
  edits?: Record<string, VoxelBlockPreset | null>;
}

/**
 * BlockaCraft 128×128 外周フロンティア用バイオームジェネレーター。
 * 東=砂漠オアシス / 北=雪原山脈 / 西=苔むす深い森 / 南=草原と砂浜海岸
 */
function createFrontierGenerator(
  exclude?: VoxelWorldExcludeBounds
): VoxelTerrainGenerator {
  return (wx, wy, wz, seed) => {
    if (
      exclude &&
      wx >= exclude.minX &&
      wx <= exclude.maxX &&
      wz >= exclude.minZ &&
      wz <= exclude.maxZ
    ) {
      return null;
    }

    const s = seed * 0.137;
    const wave =
      Math.sin(wx * 0.065 + s) * Math.cos(wz * 0.065 - s) * 2.6 +
      Math.cos((wx - wz) * 0.035 + s * 0.5) * 1.4;

    // バイオーム別標高
    let h = Math.round(1.0 + wave * 0.7);
    let top: VoxelBlockPreset = 'grass';
    let sub: VoxelBlockPreset = 'dirt';

    if (wz < -26) {
      // 北: 雪原山脈
      const mountainBoost = Math.min(8, Math.max(0, (-wz - 26) * 0.18));
      h = Math.round(2.0 + mountainBoost + Math.abs(wave) * 1.1);
      top = h >= 6 ? 'snow' : 'stone';
      sub = 'stone';
    } else if (wx > 25) {
      // 東: 砂漠オアシス
      h = Math.round(0.5 + wave * 0.55);
      top = 'sand';
      sub = 'sand';
    } else if (wx < -26) {
      // 西: 深い森・苔の丘
      h = Math.round(1.2 + wave * 0.85);
      top = (wx + wz) % 5 === 0 ? 'mossy_cobble' : 'grass';
      sub = 'dirt';
    } else if (wz > 25) {
      // 南: 穏やかな草原＆海岸
      h = Math.round(0.2 + wave * 0.45);
      top = wz > 46 ? 'sand' : 'grass';
      sub = wz > 46 ? 'sand' : 'dirt';
    }

    // 境界（52x52 付近）は段差が急にならないよう緩やかに馴染ませる
    if (exclude) {
      const distX =
        wx < exclude.minX ? exclude.minX - wx : wx > exclude.maxX ? wx - exclude.maxX : 0;
      const distZ =
        wz < exclude.minZ ? exclude.minZ - wz : wz > exclude.maxZ ? wz - exclude.maxZ : 0;
      const borderDist = Math.max(distX, distZ);
      if (borderDist <= 4) {
        const blend = borderDist / 4;
        h = Math.round(h * blend + 1 * (1 - blend));
      }
    }

    // 岩盤〜地表のみ生成（計算量と描画負荷を最小化）
    if (wy > h) return null;
    if (wy === h) return top;
    if (wy >= h - 2) return sub;
    if (wy >= -2) return 'stone';
    return null;
  };
}

interface CachedVoxelWorldEntry {
  signature: string;
  world: VoxelChunkWorld;
}

const worldCache = new WeakMap<Entity, CachedVoxelWorldEntry>();

function computeVoxelWorldSignature(data: VoxelWorldData): string {
  const ex = data.excludeBounds;
  return [
    data.seed,
    data.chunkSize ?? VOXEL_CHUNK_SIZE,
    data.minChunkX,
    data.maxChunkX,
    data.minChunkZ,
    data.maxChunkZ,
    data.minY ?? VOXEL_DEFAULT_MIN_Y,
    data.height ?? VOXEL_DEFAULT_HEIGHT,
    data.biomePreset ?? 'default',
    ex ? `${ex.minX},${ex.maxX},${ex.minZ},${ex.maxZ}` : '',
  ].join('|');
}

/**
 * renderable.type === 'voxelWorld' の Entity に対応する VoxelChunkWorld を取得（未生成なら構築）。
 */
export function getOrCreateVoxelChunkWorld(entity: Entity): VoxelChunkWorld | null {
  if (entity.renderable.type !== 'voxelWorld') return null;
  const data = entity.renderable.voxelWorld;
  if (!data) return null;

  const sig = computeVoxelWorldSignature(data);
  const cached = worldCache.get(entity);
  if (cached && cached.signature === sig) {
    return cached.world;
  }

  const generator =
    data.biomePreset === 'blockacraft_frontier'
      ? createFrontierGenerator(data.excludeBounds)
      : undefined;

  const world = new VoxelChunkWorld({
    seed: data.seed,
    chunkSize: data.chunkSize ?? VOXEL_CHUNK_SIZE,
    minChunkX: data.minChunkX,
    maxChunkX: data.maxChunkX,
    minChunkZ: data.minChunkZ,
    maxChunkZ: data.maxChunkZ,
    minY: data.minY ?? VOXEL_DEFAULT_MIN_Y,
    height: data.height ?? VOXEL_DEFAULT_HEIGHT,
    generator,
    edits: data.edits,
  });
  world.generateAllBoundsChunks();

  worldCache.set(entity, { signature: sig, world });
  return world;
}

/**
 * ランタイムの VoxelChunkWorld の差分（edits）を Entity の renderable.voxelWorld へ同期する。
 */
export function syncVoxelWorldEditsToEntity(entity: Entity, world: VoxelChunkWorld): void {
  if (!entity.renderable.voxelWorld) return;
  entity.renderable.voxelWorld.edits = world.exportEdits();
}
