import type { Entity } from './Entity';

export interface ChunkCoord {
  cx: number;
  cz: number;
}

export type ChunkKey = `${number},${number}`;

export type ChunkActivityState = 'active' | 'throttled' | 'sleeping';

export interface ChunkStreamerConfig {
  /** 1 チャンクの XZ 辺長（メートル、既定 32） */
  chunkSize?: number;
  /** フル更新（60Hz）するチェビシェフ半径（チャンク数、既定 2） */
  activeRadius?: number;
  /** 間引き更新するチェビシェフ半径（チャンク数、既定 4。外側は sleeping） */
  throttledRadius?: number;
  /** 進行方向へ先読みシフトする距離（メートル、既定 0。レースや高速移動向け） */
  lookAheadDistance?: number;
}

export interface ChunkFocusInput {
  x: number;
  z: number;
  /** 正規化不要の進行方向ベクトル（lookAheadDistance > 0 時に使用） */
  dirX?: number;
  dirZ?: number;
}

export interface ChunkStreamDiff {
  center: ChunkCoord;
  entered: ChunkCoord[];
  exited: ChunkCoord[];
  activeCount: number;
  loadedCount: number;
}

export interface EntityActivityResult {
  state: ChunkActivityState;
  shouldUpdate: boolean;
  chunkDistance: number;
}

export interface FilterActiveEntitiesOptions {
  frameIndex: number;
  throttleInterval?: number;
  alwaysActiveTags?: ReadonlySet<string>;
}

const DEFAULT_ALWAYS_ACTIVE_TAGS = new Set<string>(['player', 'terrain', 'keep', 'goal']);

export function makeChunkKey(cx: number, cz: number): ChunkKey {
  return `${cx},${cz}`;
}

export function parseChunkKey(key: string): ChunkCoord | null {
  const sep = key.indexOf(',');
  if (sep <= 0) return null;
  const cx = Number(key.slice(0, sep));
  const cz = Number(key.slice(sep + 1));
  if (!Number.isInteger(cx) || !Number.isInteger(cz)) return null;
  return { cx, cz };
}

/**
 * 全ジャンル共通（オデッセイ・バトロワ・カート・無双・ボクセル）で使える
 * 空間チャンク・ストリーミング＆距離アクティベーション管理クラス。
 *
 * - カメラ/プレイヤー座標（＋進行方向先読み）を中心に active / throttled / sleeping を O(1) 判定
 * - ロード集合の entered / exited 差分を返すため、動的チャンク生成/解放のトリガーにそのまま使える
 */
export class ChunkStreamer {
  readonly chunkSize: number;
  readonly activeRadius: number;
  readonly throttledRadius: number;
  readonly lookAheadDistance: number;

  private center: ChunkCoord = { cx: 0, cz: 0 };
  private hasFocus = false;
  private readonly loadedKeys = new Set<ChunkKey>();
  private readonly activeKeys = new Set<ChunkKey>();

  constructor(config: ChunkStreamerConfig = {}) {
    this.chunkSize = Math.max(4, Math.floor(config.chunkSize ?? 32));
    this.activeRadius = Math.max(0, Math.floor(config.activeRadius ?? 2));
    this.throttledRadius = Math.max(
      this.activeRadius,
      Math.floor(config.throttledRadius ?? 4)
    );
    this.lookAheadDistance = Math.max(0, config.lookAheadDistance ?? 0);
  }

  getChunkCoord(x: number, z: number): ChunkCoord {
    return {
      cx: Math.floor(x / this.chunkSize),
      cz: Math.floor(z / this.chunkSize),
    };
  }

  getCenter(): ChunkCoord {
    return { ...this.center };
  }

  getLoadedKeys(): ReadonlySet<ChunkKey> {
    return this.loadedKeys;
  }

  getActiveKeys(): ReadonlySet<ChunkKey> {
    return this.activeKeys;
  }

  reset(): void {
    this.hasFocus = false;
    this.loadedKeys.clear();
    this.activeKeys.clear();
  }

  /**
   * フォーカス座標（＋進行方向先読み）を更新し、ロード範囲へ入った/出たチャンク差分を返す。
   */
  updateFocus(focus: ChunkFocusInput): ChunkStreamDiff {
    let fx = focus.x;
    let fz = focus.z;
    if (this.lookAheadDistance > 0 && (focus.dirX || focus.dirZ)) {
      const len = Math.hypot(focus.dirX ?? 0, focus.dirZ ?? 0);
      if (len > 1e-4) {
        fx += ((focus.dirX ?? 0) / len) * this.lookAheadDistance;
        fz += ((focus.dirZ ?? 0) / len) * this.lookAheadDistance;
      }
    }

    const nextCenter = this.getChunkCoord(fx, fz);
    if (
      this.hasFocus &&
      nextCenter.cx === this.center.cx &&
      nextCenter.cz === this.center.cz
    ) {
      return {
        center: { ...this.center },
        entered: [],
        exited: [],
        activeCount: this.activeKeys.size,
        loadedCount: this.loadedKeys.size,
      };
    }

    this.hasFocus = true;
    this.center = nextCenter;

    const nextLoaded = new Set<ChunkKey>();
    const nextActive = new Set<ChunkKey>();
    const entered: ChunkCoord[] = [];
    const exited: ChunkCoord[] = [];

    for (let dz = -this.throttledRadius; dz <= this.throttledRadius; dz++) {
      for (let dx = -this.throttledRadius; dx <= this.throttledRadius; dx++) {
        const cx = nextCenter.cx + dx;
        const cz = nextCenter.cz + dz;
        const key = makeChunkKey(cx, cz);
        nextLoaded.add(key);
        if (Math.max(Math.abs(dx), Math.abs(dz)) <= this.activeRadius) {
          nextActive.add(key);
        }
        if (!this.loadedKeys.has(key)) {
          entered.push({ cx, cz });
        }
      }
    }

    for (const oldKey of this.loadedKeys) {
      if (!nextLoaded.has(oldKey)) {
        const parsed = parseChunkKey(oldKey);
        if (parsed) exited.push(parsed);
      }
    }

    this.loadedKeys.clear();
    for (const k of nextLoaded) this.loadedKeys.add(k);
    this.activeKeys.clear();
    for (const k of nextActive) this.activeKeys.add(k);

    return {
      center: { ...this.center },
      entered,
      exited,
      activeCount: this.activeKeys.size,
      loadedCount: this.loadedKeys.size,
    };
  }

  /**
   * 任意ワールド座標 (x, z) の現在アクティビティ状態と、このフレームで更新すべきかを O(1) 判定する。
   */
  getEntityActivity(
    x: number,
    z: number,
    frameIndex: number,
    throttleInterval = 4
  ): EntityActivityResult {
    const coord = this.getChunkCoord(x, z);
    const dist = Math.max(
      Math.abs(coord.cx - this.center.cx),
      Math.abs(coord.cz - this.center.cz)
    );
    if (dist <= this.activeRadius) {
      return { state: 'active', shouldUpdate: true, chunkDistance: dist };
    }
    if (dist <= this.throttledRadius) {
      const interval = Math.max(1, Math.floor(throttleInterval));
      const phase = ((coord.cx * 31 + coord.cz * 17) & 0x7fffffff) % interval;
      return {
        state: 'throttled',
        shouldUpdate: ((frameIndex % interval) + interval) % interval === phase,
        chunkDistance: dist,
      };
    }
    return { state: 'sleeping', shouldUpdate: false, chunkDistance: dist };
  }

  /**
   * 対象 Entity 配列から、このフレームで更新すべき Entity だけを抽出する。
   */
  filterActiveEntities(
    entities: readonly Entity[],
    opts: FilterActiveEntitiesOptions
  ): Entity[] {
    const alwaysTags = opts.alwaysActiveTags ?? DEFAULT_ALWAYS_ACTIVE_TAGS;
    const interval = opts.throttleInterval ?? 4;
    const out: Entity[] = [];
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      if (alwaysTags.has((e.tag ?? '').toLowerCase())) {
        out.push(e);
        continue;
      }
      const act = this.getEntityActivity(
        e.transform.x,
        e.transform.z,
        opts.frameIndex,
        interval
      );
      if (act.shouldUpdate) {
        out.push(e);
      }
    }
    return out;
  }
}
