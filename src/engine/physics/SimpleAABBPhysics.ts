import type { Scene } from '../core/Scene';
import { type CollisionEvent, type StepPhysicsOptions, stepPhysics } from './Collision';
import type { IPhysicsEngine } from './IPhysicsEngine';

export class SimpleAABBPhysics implements IPhysicsEngine {
  readonly name = 'SimpleAABBPhysics';
  private readonly options: StepPhysicsOptions;

  constructor(gravityOrOptions: number | StepPhysicsOptions = -24) {
    this.options =
      typeof gravityOrOptions === 'number'
        ? { gravity: gravityOrOptions }
        : gravityOrOptions;
  }

  async init(): Promise<void> {
    // 初期化不要
  }

  step(scene: Scene, dt: number): CollisionEvent[] {
    return stepPhysics(scene.getAll(), dt, this.options);
  }
}
