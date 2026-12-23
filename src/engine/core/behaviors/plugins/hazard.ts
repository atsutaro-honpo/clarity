import { getComponent } from '../../Entity';
import type { BehaviorPlugin, HazardBehavior, PlayerControlBehavior } from '../types';

export function createHazardPlugin(): BehaviorPlugin {
  return {
    key: 'hazard',
    phase: 'damage_cleanup',
    update(ctx, _dt, collisions, shared): void {
      for (const ev of collisions) {
        const aIsPlayer = Boolean(getComponent<PlayerControlBehavior>(ev.entityA, 'playerControl'));
        const bIsPlayer = Boolean(getComponent<PlayerControlBehavior>(ev.entityB, 'playerControl'));
        if (!aIsPlayer && !bIsPlayer) continue;

        const player = aIsPlayer ? ev.entityA : ev.entityB;
        const other = aIsPlayer ? ev.entityB : ev.entityA;
        const normalY = aIsPlayer ? ev.normalY : -ev.normalY;

        const hazard = getComponent<HazardBehavior>(other, 'hazard');
        if (!hazard || !ctx.scene.has(other.id)) continue;

        const stomped =
          hazard.stompToDefeat &&
          (normalY > 0.4 || (player.vy < 0 && player.transform.y > other.transform.y + 0.35));

        if (stomped) {
          ctx.scene.remove(other.id);
          player.vy = hazard.stompBounce;
          shared.score += hazard.score;
          ctx.sound.playHit();
          ctx.shakeCamera(0.25, 0.18);
          ctx.particles.emit({
            x: other.transform.x,
            y: other.transform.y,
            z: other.transform.z,
            color: '#fb7185',
            count: 18,
          });
        } else {
          ctx.sound.playGameOver();
          ctx.shakeCamera(0.5, 0.35);
          ctx.setHud({
            phase: 'gameover',
            score: shared.score,
            message: `${other.name} にぶつかってしまった！`,
          });
          shared.shouldAbortFrame = true;
          return;
        }
      }
    },
  };
}
