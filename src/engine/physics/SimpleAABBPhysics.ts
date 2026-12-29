import type { Scene } from '../core/Scene';
import { getOrCreateVoxelChunkWorld } from '../packs/voxel/VoxelWorldRegistry';
import {
  type CollisionEvent,
  StaticBroadphaseCache,
  type StaticBroadphaseStats,
  type StepPhysicsOptions,
  stepPhysics,
} from './Collision';
import type { IPhysicsEngine } from './IPhysicsEngine';

export class SimpleAABBPhysics implements IPhysicsEngine {
  readonly name = 'SimpleAABBPhysics';
  private readonly options: StepPhysicsOptions;
  private readonly staticCache: StaticBroadphaseCache;

  constructor(gravityOrOptions: number | StepPhysicsOptions = -24) {
    this.options =
      typeof gravityOrOptions === 'number'
        ? { gravity: gravityOrOptions }
        : { ...gravityOrOptions };
    this.staticCache = new StaticBroadphaseCache(this.options.cellSize ?? 4);
  }

  async init(): Promise<void> {
    // 初期化不要
  }

  reset(): void {
    this.staticCache.clear();
  }

  syncBodies(): void {
    this.staticCache.clear();
  }

  getStaticCacheStats(): StaticBroadphaseStats {
    return this.staticCache.getStats();
  }

  step(scene: Scene, dt: number): CollisionEvent[] {
    const entities = scene.getAll();

    // voxelWorld チャンクが存在する場合のみ、stepPhysics 前の動的 Entity 座標を記録
    const voxelWorlds: Array<{
      entity: (typeof entities)[number];
      world: NonNullable<ReturnType<typeof getOrCreateVoxelChunkWorld>>;
    }> = [];
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      if (e.renderable.type === 'voxelWorld' && !e.isTrigger) {
        const w = getOrCreateVoxelChunkWorld(e);
        if (w) voxelWorlds.push({ entity: e, world: w });
      }
    }

    const prevPos =
      voxelWorlds.length > 0
        ? new Map<string, { x: number; y: number; z: number }>()
        : null;
    if (prevPos) {
      for (let i = 0; i < entities.length; i++) {
        const dyn = entities[i];
        if (dyn.isStatic || dyn.isTrigger || dyn.renderable.type === 'voxelWorld') continue;
        prevPos.set(dyn.id, {
          x: dyn.transform.x,
          y: dyn.transform.y,
          z: dyn.transform.z,
        });
      }
    }

    const events = stepPhysics(entities, dt, {
      ...this.options,
      staticCache: this.staticCache,
    });

    // stepPhysics で移動した差分 (prev -> cur) だけに対して voxelWorld の O(1) グリッド衝突を適用（二重移動防止）
    if (voxelWorlds.length > 0 && prevPos && dt > 1e-6) {
      for (let i = 0; i < entities.length; i++) {
        const dyn = entities[i];
        if (dyn.isStatic || dyn.isTrigger || dyn.renderable.type === 'voxelWorld') continue;
        const before = prevPos.get(dyn.id);
        if (!before) continue;
        const dispVx = (dyn.transform.x - before.x) / dt;
        const dispVy = (dyn.transform.y - before.y) / dt;
        const dispVz = (dyn.transform.z - before.z) / dt;
        const half = {
          x: Math.abs(dyn.transform.width * dyn.transform.scaleX) * 0.5,
          y: Math.abs(dyn.transform.height * dyn.transform.scaleY) * 0.5,
          z: Math.abs(dyn.transform.depth * dyn.transform.scaleZ) * 0.5,
        };
        for (let v = 0; v < voxelWorlds.length; v++) {
          const res = voxelWorlds[v].world.resolveAABBCollision(
            before,
            half,
            { x: dispVx, y: dispVy, z: dispVz },
            dt
          );
          if (res.hitX || res.hitY || res.hitZ) {
            dyn.transform.x = res.x;
            dyn.transform.y = res.y;
            dyn.transform.z = res.z;
            if (res.hitX) dyn.vx = 0;
            if (res.hitY) dyn.vy = 0;
            if (res.hitZ) dyn.vz = 0;
            if (res.grounded) dyn.grounded = true;
          }
        }
      }
    }

    return events;
  }
}
