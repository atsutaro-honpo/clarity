import { getComponent } from '../../Entity';
import type { BehaviorPlugin, CollectibleBehavior, PlayerControlBehavior } from '../types';

export function createCollectiblePlugin(): BehaviorPlugin {
  return {
    key: 'collectible',
    phase: 'damage_cleanup',
    update(ctx, _dt, collisions, shared): void {
      for (const ev of collisions) {
        const aIsPlayer = Boolean(getComponent<PlayerControlBehavior>(ev.entityA, 'playerControl'));
        const bIsPlayer = Boolean(getComponent<PlayerControlBehavior>(ev.entityB, 'playerControl'));
        if (!aIsPlayer && !bIsPlayer) continue;

        const other = aIsPlayer ? ev.entityB : ev.entityA;
        const item = getComponent<CollectibleBehavior>(other, 'collectible');
        if (!item || !ctx.scene.has(other.id)) continue;

        shared.score += item.score;
        if (item.destroyOnCollect) {
          ctx.scene.remove(other.id);
        }
        ctx.sound.playCoin();
        ctx.particles.emit({
          x: other.transform.x,
          y: other.transform.y,
          z: other.transform.z,
          color: '#fde047',
          count: 14,
        });
      }
    },
  };
}
