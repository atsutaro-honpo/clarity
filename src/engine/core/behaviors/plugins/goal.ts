import { getComponent } from '../../Entity';
import type { BehaviorPlugin, GoalBehavior, PlayerControlBehavior } from '../types';

export function createGoalPlugin(): BehaviorPlugin {
  return {
    key: 'goal',
    phase: 'damage_cleanup',
    update(ctx, _dt, collisions, shared): void {
      for (const ev of collisions) {
        const aIsPlayer = Boolean(getComponent<PlayerControlBehavior>(ev.entityA, 'playerControl'));
        const bIsPlayer = Boolean(getComponent<PlayerControlBehavior>(ev.entityB, 'playerControl'));
        if (!aIsPlayer && !bIsPlayer) continue;

        const other = aIsPlayer ? ev.entityB : ev.entityA;
        const goal = getComponent<GoalBehavior>(other, 'goal');
        if (!goal) continue;

        const remainingCollectibles = ctx.scene.findByComponent('collectible').length;
        if (!goal.requireAllCollectibles || remainingCollectibles === 0) {
          shared.score += goal.bonusScore;
          ctx.sound.playClear();
          ctx.particles.emit({
            x: other.transform.x,
            y: other.transform.y,
            z: other.transform.z,
            color: '#34d399',
            count: 30,
            speedMax: 9,
          });
          if (goal.nextLevel && ctx.loadLevel(goal.nextLevel)) {
            ctx.setHud({
              score: shared.score,
              message: `Moved to ${goal.nextLevel}`,
            });
            shared.shouldAbortFrame = true;
            return;
          }
          ctx.setHud({
            phase: 'clear',
            score: shared.score,
            message: `CLEAR! Score: ${shared.score}`,
          });
          shared.shouldAbortFrame = true;
          return;
        }
      }
    },
  };
}
