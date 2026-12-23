import { type Entity, getComponent, setComponent } from '../../Entity';
import type { GameContext } from '../../GameContext';
import type {
  BehaviorPlugin,
  PlayerControlBehavior,
  TriggerActionBehavior,
} from '../types';

function executeTriggerAction(
  ctx: GameContext,
  triggerEntity: Entity,
  trigger: TriggerActionBehavior
): void {
  setComponent<TriggerActionBehavior>(triggerEntity, 'triggerAction', {
    ...trigger,
    triggered: true,
  });

  if (trigger.action === 'shake') {
    ctx.shakeCamera(Math.max(0.1, trigger.amount * 0.15), 0.3);
    ctx.sound.playHit();
    return;
  }

  const targets = ctx.scene
    .getAll()
    .filter((e) => e.name === trigger.targetName || e.tag === trigger.targetName);

  for (const target of targets) {
    if (trigger.action === 'destroy') {
      ctx.scene.remove(target.id);
    } else if (trigger.action === 'moveUp') {
      target.transform.y += trigger.amount;
      target.physicsDirty = true;
      ctx.scene.propagateParentDelta(target.id, 0, trigger.amount, 0);
    } else if (trigger.action === 'moveDown') {
      target.transform.y -= trigger.amount;
      target.physicsDirty = true;
      ctx.scene.propagateParentDelta(target.id, 0, -trigger.amount, 0);
    } else if (trigger.action === 'toggleVisible') {
      target.renderable.visible = !(target.renderable.visible ?? true);
    }
  }

  ctx.sound.playCoin();
  ctx.particles.emit({
    x: triggerEntity.transform.x,
    y: triggerEntity.transform.y + 0.3,
    z: triggerEntity.transform.z,
    color: '#fb923c',
    count: 12,
  });
}

export function createTriggerActionPlugin(): BehaviorPlugin {
  return {
    key: 'triggerAction',
    phase: 'damage_cleanup',
    update(ctx, _dt, collisions): void {
      for (const ev of collisions) {
        const aIsPlayer = Boolean(getComponent<PlayerControlBehavior>(ev.entityA, 'playerControl'));
        const bIsPlayer = Boolean(getComponent<PlayerControlBehavior>(ev.entityB, 'playerControl'));
        if (!aIsPlayer && !bIsPlayer) continue;

        const other = aIsPlayer ? ev.entityB : ev.entityA;
        const trigger = getComponent<TriggerActionBehavior>(other, 'triggerAction');
        if (trigger && (!trigger.once || !trigger.triggered)) {
          executeTriggerAction(ctx, other, trigger);
        }
      }
    },
  };
}
