import { getComponent } from '../../Entity';
import { snapshotTransform, type TransformTracker } from '../shared';
import type { BehaviorPlugin, SpinnerBehavior } from '../types';

export function createSpinnerPlugin(tracker: TransformTracker): BehaviorPlugin {
  return {
    key: 'spinner',
    phase: 'movement_physics',
    update(ctx, dt): void {
      for (const ent of ctx.scene.findByComponent('spinner')) {
        const spin = getComponent<SpinnerBehavior>(ent, 'spinner');
        if (!spin) continue;
        const prev = snapshotTransform(ent.transform);
        ent.transform.rotationX += spin.speedX * dt;
        ent.transform.rotationY += spin.speedY * dt;
        ent.transform.rotationZ += spin.speedZ * dt;
        ctx.scene.propagateParentTransformDelta(ent.id, prev, ent.transform);
        if (!ent.isStatic) {
          tracker.record(ent);
        }
      }
    },
  };
}
