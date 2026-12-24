import { getComponent, setComponent } from '../../Entity';
import { carryPassengersOnPlatform } from '../shared';
import type { BehaviorPlugin, PatrolBehavior } from '../types';

export function createPatrolPlugin(): BehaviorPlugin {
  return {
    key: 'patrol',
    phase: 'movement_physics',
    update(ctx, dt): void {
      for (const ent of ctx.scene.findByComponent('patrol')) {
        const patrol = getComponent<PatrolBehavior>(ent, 'patrol');
        if (!patrol) continue;

        const pos = ent.transform[patrol.axis];
        const origin = patrol.origin ?? pos;
        let dir = patrol.dir ?? 1;
        const minPos = origin - Math.abs(patrol.range);
        const maxPos = origin + Math.abs(patrol.range);

        if (pos <= minPos) dir = 1;
        if (pos >= maxPos) dir = -1;

        if (patrol.origin === undefined || dir !== patrol.dir) {
          setComponent<PatrolBehavior>(ent, 'patrol', { ...patrol, origin, dir });
        }

        if (ent.isStatic) {
          const prevPos = ent.transform[patrol.axis];
          const nextPos = Math.max(minPos, Math.min(maxPos, prevPos + dir * patrol.speed * dt));
          const delta = nextPos - prevPos;
          const dx = patrol.axis === 'x' ? delta : 0;
          const dy = patrol.axis === 'y' ? delta : 0;
          const dz = patrol.axis === 'z' ? delta : 0;

          carryPassengersOnPlatform(ctx, ent, dx, dy, dz);

          ent.transform[patrol.axis] = nextPos;
          ent.physicsDirty = true;
          ctx.scene.propagateParentDelta(ent.id, dx, dy, dz);
        } else {
          if (patrol.axis === 'x') ent.vx = dir * patrol.speed;
          else if (patrol.axis === 'y') ent.vy = dir * patrol.speed;
          else ent.vz = dir * patrol.speed;
          if (
            ent.renderable.type === 'character3d' &&
            (patrol.axis === 'x' || patrol.axis === 'z')
          ) {
            ent.transform.rotationY = Math.atan2(
              patrol.axis === 'x' ? dir : 0,
              patrol.axis === 'z' ? dir : 0
            );
          }
          ctx.scene.propagateParentDelta(
            ent.id,
            patrol.axis === 'x' ? ent.vx * dt : 0,
            patrol.axis === 'y' ? ent.vy * dt : 0,
            patrol.axis === 'z' ? ent.vz * dt : 0
          );
        }
      }
    },
  };
}
