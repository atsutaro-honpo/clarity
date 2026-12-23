import { getComponent } from '../../Entity';
import type { BehaviorPlugin, ChaseBehavior } from '../types';

export function createChasePlugin(): BehaviorPlugin {
  return {
    key: 'chase',
    phase: 'input_ai',
    update(ctx): void {
      for (const ent of ctx.scene.findByComponent('chase')) {
        const chase = getComponent<ChaseBehavior>(ent, 'chase');
        if (!chase || ent.isStatic) continue;

        const target = ctx.scene.findOneByTag(chase.targetTag);
        if (!target) continue;

        const dx = target.transform.x - ent.transform.x;
        const dz = chase.chase3D ? target.transform.z - ent.transform.z : 0;
        const dist = Math.hypot(dx, dz);

        if (dist <= chase.detectRange && dist > chase.stopDistance) {
          const nx = dx / dist;
          const nz = dz / dist;
          ent.vx = nx * chase.speed;
          if (chase.chase3D) {
            ent.vz = nz * chase.speed;
            ent.transform.rotationY = Math.atan2(nx, nz);
          }
        } else {
          ent.vx = 0;
          if (chase.chase3D) ent.vz = 0;
        }
      }
    },
  };
}
