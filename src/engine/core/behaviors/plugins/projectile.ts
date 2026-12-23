import { getComponent, setComponent } from '../../Entity';
import { applyDamage, type HealthBehavior } from '../health';
import type { BehaviorPlugin, PlayerControlBehavior, ProjectileBehavior } from '../types';

export function createProjectileLifetimePlugin(): BehaviorPlugin {
  return {
    key: 'projectile',
    phase: 'combat_build',
    update(ctx, dt): void {
      for (const ent of ctx.scene.findByComponent('projectile')) {
        const proj = getComponent<ProjectileBehavior>(ent, 'projectile');
        if (!proj) continue;
        const nextLife = proj.lifetime - dt;
        if (nextLife <= 0) {
          ctx.scene.remove(ent.id);
        } else {
          setComponent<ProjectileBehavior>(ent, 'projectile', {
            ...proj,
            lifetime: nextLife,
          });
        }
      }
    },
  };
}

export function createProjectileCollisionPlugin(): BehaviorPlugin {
  return {
    key: 'projectile_collision',
    phase: 'damage_cleanup',
    update(ctx, _dt, collisions, shared): void {
      for (const ev of collisions) {
        const aProj = getComponent<ProjectileBehavior>(ev.entityA, 'projectile');
        const bProj = getComponent<ProjectileBehavior>(ev.entityB, 'projectile');
        if (!aProj && !bProj) continue;

        const projEntity = aProj ? ev.entityA : ev.entityB;
        const proj = (aProj ?? bProj)!;
        const target = aProj ? ev.entityB : ev.entityA;

        if (!ctx.scene.has(projEntity.id) || !ctx.scene.has(target.id)) continue;
        const attackerTeam = proj.attackerTeam ?? 'player';

        const targetHealth = getComponent<HealthBehavior>(target, 'health');
        if (targetHealth) {
          const result = applyDamage(target, proj.damage ?? 25, attackerTeam, ctx, {
            attackerPos: {
              x: projEntity.transform.x,
              y: projEntity.transform.y,
              z: projEntity.transform.z,
            },
          });
          if (result.applied) {
            if (result.defeated) {
              shared.score += proj.score;
              ctx.shakeCamera(0.2, 0.14);
            }
            if (proj.destroyOnHit) {
              ctx.scene.remove(projEntity.id);
            }
          }
          continue;
        }

        if (getComponent<PlayerControlBehavior>(target, 'playerControl')) continue;

        if (proj.destroyTargetTag && target.tag === proj.destroyTargetTag) {
          ctx.scene.remove(target.id);
          shared.score += proj.score;
          ctx.sound.playHit();
          ctx.shakeCamera(0.2, 0.14);
          ctx.particles.emit({
            x: target.transform.x,
            y: target.transform.y,
            z: target.transform.z,
            color: '#fb7185',
            count: 16,
            spreadZ: 2,
          });
          if (proj.destroyOnHit) {
            ctx.scene.remove(projEntity.id);
          }
        } else if (!target.isTrigger && proj.destroyOnHit) {
          ctx.scene.remove(projEntity.id);
        }
      }
    },
  };
}
