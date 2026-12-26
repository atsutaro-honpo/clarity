import type { Scene } from '../core/Scene';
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
    return stepPhysics(scene.getAll(), dt, {
      ...this.options,
      staticCache: this.staticCache,
    });
  }
}
