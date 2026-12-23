import { getComponent } from '../../Entity';
import type { BehaviorPlugin, JumpPadBehavior, PlayerControlBehavior } from '../types';

export function createJumpPadPlugin(): BehaviorPlugin {
  return {
    key: 'jumpPad',
    phase: 'damage_cleanup',
    update(ctx, _dt, collisions): void {
      for (const ev of collisions) {
        const aIsPlayer = Boolean(getComponent<PlayerControlBehavior>(ev.entityA, 'playerControl'));
        const bIsPlayer = Boolean(getComponent<PlayerControlBehavior>(ev.entityB, 'playerControl'));
        if (!aIsPlayer && !bIsPlayer) continue;

        const player = aIsPlayer ? ev.entityA : ev.entityB;
        const other = aIsPlayer ? ev.entityB : ev.entityA;
        const pad = getComponent<JumpPadBehavior>(other, 'jumpPad');
        if (!pad) continue;

        player.vy = pad.bounceForce;
        player.grounded = false;
        ctx.sound.playJump();
        ctx.particles.emit({
          x: other.transform.x,
          y: other.transform.y + 0.3,
          z: other.transform.z,
          color: '#22d3ee',
          count: 12,
          speedMax: 6,
        });
      }
    },
  };
}
