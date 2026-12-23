import { getComponent } from '../../Entity';
import type { BehaviorPlugin, SoundSourceBehavior } from '../types';

export function createSoundSourcePlugin(): BehaviorPlugin {
  const soundTimers = new Map<string, number>();

  return {
    key: 'soundSource',
    phase: 'movement_physics',
    reset(): void {
      soundTimers.clear();
    },
    update(ctx, dt, _collisions, shared): void {
      const primaryPlayer = shared.primaryPlayer;
      if (!primaryPlayer) return;

      for (const ent of ctx.scene.findByComponent('soundSource')) {
        const src = getComponent<SoundSourceBehavior>(ent, 'soundSource');
        if (!src || !src.active) continue;
        const timer = (soundTimers.get(ent.id) ?? 0) + dt;
        const interval = Math.max(0.15, src.interval);
        if (timer >= interval) {
          soundTimers.set(ent.id, timer - interval);
          ctx.sound.playSpatialTone(ent.transform, primaryPlayer.transform, {
            frequency: src.frequency,
            maxDistance: src.maxDistance,
          });
        } else {
          soundTimers.set(ent.id, timer);
        }
      }
    },
  };
}
