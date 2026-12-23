import { getComponent } from '../../Entity';
import type { BehaviorPlugin, LookAtBehavior } from '../types';

export function createLookAtPlugin(): BehaviorPlugin {
  return {
    key: 'lookAt',
    phase: 'input_ai',
    update(ctx, dt): void {
      for (const ent of ctx.scene.findByComponent('lookAt')) {
        const look = getComponent<LookAtBehavior>(ent, 'lookAt');
        if (!look) continue;
        const target = ctx.scene.findOneByTag(look.targetTag);
        if (!target) continue;

        const dx = target.transform.x - ent.transform.x;
        const dy = target.transform.y - ent.transform.y;
        const dz = target.transform.z - ent.transform.z;
        const desiredYaw = Math.atan2(dx, dz);
        const t = Math.min(1, look.speed * dt);
        let diffYaw = desiredYaw - ent.transform.rotationY;
        while (diffYaw > Math.PI) diffYaw -= Math.PI * 2;
        while (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
        ent.transform.rotationY += diffYaw * t;

        if (!look.lockPitch) {
          const horiz = Math.max(0.001, Math.hypot(dx, dz));
          const desiredPitch = -Math.atan2(dy, horiz);
          ent.transform.rotationX += (desiredPitch - ent.transform.rotationX) * t;
        }
      }
    },
  };
}
