import { createEntity, type Entity, getComponent, setComponent } from '../../Entity';
import type { BehaviorPlugin, PlayerControlBehavior, SpawnerBehavior } from '../types';

export function createSpawnerPlugin(): BehaviorPlugin {
  return {
    key: 'spawner',
    phase: 'combat_build',
    update(ctx, dt): void {
      for (const ent of ctx.scene.findByComponent('spawner')) {
        const spawner = getComponent<SpawnerBehavior>(ent, 'spawner');
        if (!spawner) continue;

        const nextTimer = Math.max(0, (spawner.cooldownTimer ?? 0) - dt);
        if (nextTimer <= 0 && ctx.input.isDown(spawner.key)) {
          let vx = spawner.speedX;
          let vy = spawner.speedY;
          let vz = spawner.speedZ;
          let dirX = Math.sign(vx);
          let dirZ = Math.sign(vz);

          if (spawner.aimMode === 'facing') {
            const baseSpeed = Math.hypot(spawner.speedX, spawner.speedZ) || 16;
            const pCtrl = getComponent<PlayerControlBehavior>(ent, 'playerControl');
            if (pCtrl?.mode === 'fps') {
              const camYaw = ctx.getCameraYaw();
              dirX = -Math.sin(camYaw);
              dirZ = -Math.cos(camYaw);
            } else {
              dirX = Math.sin(ent.transform.rotationY);
              dirZ = Math.cos(ent.transform.rotationY);
            }
            if (Math.hypot(dirX, dirZ) < 1e-4) {
              dirX = 1;
              dirZ = 0;
            }
            vx = dirX * baseSpeed;
            vz = dirZ * baseSpeed;
          } else if (dirX === 0 && dirZ === 0) {
            dirX = 1;
          }

          const spawnX = ent.transform.x + dirX * (ent.transform.width * 0.8 + 0.25);
          const spawnY = ent.transform.y;
          const spawnZ = ent.transform.z + dirZ * (ent.transform.depth * 0.8 + 0.25);

          let spawned: Entity | null = null;
          if (spawner.prefabName && ctx.scene.getPrefab(spawner.prefabName)) {
            spawned = ctx.scene.instantiatePrefab(spawner.prefabName, {
              x: spawnX,
              y: spawnY,
              z: spawnZ,
            });
            if (spawned) {
              spawned.vx = vx;
              spawned.vy = vy;
              spawned.vz = vz;
              spawned.physicsDirty = true;
            }
          } else {
            spawned = ctx.scene.add(
              createEntity({
                name: 'Projectile',
                tag: 'projectile',
                transform: { x: spawnX, y: spawnY, z: spawnZ, width: 0.4, height: 0.4, depth: 0.4 },
                renderable: {
                  type: 'sphere3d',
                  color: '#38bdf8',
                  emissive: '#0ea5e9',
                  emissiveIntensity: 1.8,
                },
                vx,
                vy,
                vz,
                gravityScale: 0,
                isStatic: false,
                isTrigger: true,
                components: {
                  projectile: {
                    lifetime: spawner.lifetime,
                    destroyOnHit: true,
                    destroyTargetTag: spawner.destroyTargetTag,
                    score: 150,
                  },
                },
              })
            );
          }

          if (spawned) {
            ctx.sound.playJump();
            setComponent<SpawnerBehavior>(ent, 'spawner', {
              ...spawner,
              cooldownTimer: spawner.cooldown,
            });
          }
        } else if (nextTimer !== spawner.cooldownTimer) {
          setComponent<SpawnerBehavior>(ent, 'spawner', {
            ...spawner,
            cooldownTimer: nextTimer,
          });
        }
      }
    },
  };
}
