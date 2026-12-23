import { getComponent } from '../../Entity';
import type { BehaviorPlugin, ParticleEmitterBehavior } from '../types';

export function createParticleEmitterPlugin(): BehaviorPlugin {
  const emitterAccum = new Map<string, number>();

  return {
    key: 'particleEmitter',
    phase: 'movement_physics',
    reset(): void {
      emitterAccum.clear();
    },
    update(ctx, dt): void {
      for (const ent of ctx.scene.findByComponent('particleEmitter')) {
        const em = getComponent<ParticleEmitterBehavior>(ent, 'particleEmitter');
        if (!em || !em.active || em.rate <= 0) continue;

        const prev = emitterAccum.get(ent.id) ?? 0;
        const next = prev + em.rate * dt;
        const emitCount = Math.floor(next);
        emitterAccum.set(ent.id, next - emitCount);

        if (emitCount > 0) {
          ctx.particles.emit({
            x: ent.transform.x,
            y: ent.transform.y,
            z: ent.transform.z,
            count: Math.min(emitCount, 10),
            color: em.color,
            speedMin: em.speed * 0.4,
            speedMax: em.speed,
            size: em.size,
            life: em.life,
            spreadZ: em.spreadZ,
          });
        }
      }
    },
  };
}
