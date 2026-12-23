import type { Scene } from '../core/Scene';
import type { CollisionEvent } from './Collision';

export interface IPhysicsEngine {
  readonly name: string;
  init(): Promise<void>;
  step(scene: Scene, dt: number): CollisionEvent[];
  syncBodies?(scene: Scene): void;
  reset?(): void;
  dispose?(): void;
}
