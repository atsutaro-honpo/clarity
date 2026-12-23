import { getComponent } from '../../Entity';
import type { GameContext } from '../../GameContext';
import type {
  BehaviorPlugin,
  BehaviorStepSharedState,
  BlueprintAction,
  BlueprintBehavior,
  BlueprintCondition,
  PlayerControlBehavior,
} from '../types';

interface PendingBlueprintAction {
  remainingDelay: number;
  sourceEntityId: string;
  action: BlueprintAction;
}

function evaluateCondition(ctx: GameContext, cond?: BlueprintCondition): boolean {
  if (!cond || !cond.variable) return true;
  const current = ctx.getVariable(cond.variable);
  const expected = cond.value;

  switch (cond.operator) {
    case '==':
      return current === expected || String(current) === String(expected);
    case '!=':
      return current !== expected && String(current) !== String(expected);
    case '>':
      return Number(current ?? 0) > Number(expected);
    case '>=':
      return Number(current ?? 0) >= Number(expected);
    case '<':
      return Number(current ?? 0) < Number(expected);
    case '<=':
      return Number(current ?? 0) <= Number(expected);
    default:
      return false;
  }
}

function executeBlueprintAction(
  ctx: GameContext,
  sourceEntityId: string,
  action: BlueprintAction,
  shared: BehaviorStepSharedState
): void {
  const source = ctx.scene.get(sourceEntityId);

  switch (action.type) {
    case 'setVar':
      if (action.variable && action.value !== undefined) {
        ctx.setVariable(action.variable, action.value);
      }
      break;
    case 'addVar':
      if (action.variable) {
        const prev = Number(ctx.getVariable(action.variable) ?? 0);
        ctx.setVariable(action.variable, prev + (action.amount ?? 1));
      }
      break;
    case 'moveTarget':
      if (action.targetName) {
        const amount = action.amount ?? 3;
        const targets = ctx.scene
          .getAll()
          .filter((e) => e.name === action.targetName || e.tag === action.targetName);
        for (const t of targets) {
          t.transform.y += amount;
          t.physicsDirty = true;
          ctx.scene.propagateParentDelta(t.id, 0, amount, 0);
        }
      }
      break;
    case 'destroyTarget':
      if (action.targetName) {
        const targets = ctx.scene
          .getAll()
          .filter((e) => e.name === action.targetName || e.tag === action.targetName);
        for (const t of targets) {
          ctx.scene.remove(t.id);
        }
      }
      break;
    case 'destroySelf':
      if (source) {
        ctx.particles.emit({
          x: source.transform.x,
          y: source.transform.y,
          z: source.transform.z,
          color: source.renderable.color,
          count: 14,
          spreadZ: 2,
        });
        ctx.scene.remove(source.id);
      }
      break;
    case 'spawnPrefab':
      if (action.targetName) {
        const pos = source
          ? { x: source.transform.x, y: source.transform.y + 1, z: source.transform.z }
          : { x: 0, y: 1, z: 0 };
        ctx.scene.instantiatePrefab(action.targetName, pos);
      }
      break;
    case 'playSound':
      if (action.sound === 'jump') ctx.sound.playJump();
      else if (action.sound === 'hit') ctx.sound.playHit();
      else if (action.sound === 'clear') ctx.sound.playClear();
      else if (action.sound === 'gameover') ctx.sound.playGameOver();
      else ctx.sound.playCoin();
      break;
    case 'shakeCamera':
      ctx.shakeCamera(Math.max(0.15, (action.amount ?? 2) * 0.15), 0.3);
      break;
    case 'showMessage':
      if (action.value !== undefined) {
        ctx.setHud({ message: String(action.value) });
      }
      break;
    case 'loadLevel':
      if (action.targetName) {
        ctx.loadLevel(action.targetName);
      }
      break;
    case 'winGame':
      ctx.sound.playClear();
      ctx.setHud({
        phase: 'clear',
        score: shared.score,
        message: action.value ? String(action.value) : 'CLEAR!',
      });
      break;
    case 'loseGame':
      ctx.sound.playGameOver();
      ctx.setHud({
        phase: 'gameover',
        score: shared.score,
        message: action.value ? String(action.value) : 'GAME OVER',
      });
      break;
  }
}

export function createBlueprintPlugin(): BehaviorPlugin {
  let started = false;
  const firedRules = new Set<string>();
  const ruleCooldowns = new Map<string, number>();
  let pendingActions: PendingBlueprintAction[] = [];

  return {
    key: 'blueprint',
    phase: 'combat_build',
    reset(): void {
      started = false;
      firedRules.clear();
      ruleCooldowns.clear();
      pendingActions = [];
    },
    update(ctx, dt, collisions, shared): void {
      for (const [key, rem] of ruleCooldowns.entries()) {
        const next = rem - dt;
        if (next <= 0) ruleCooldowns.delete(key);
        else ruleCooldowns.set(key, next);
      }

      const stillPending: PendingBlueprintAction[] = [];
      for (const item of pendingActions) {
        item.remainingDelay -= dt;
        if (item.remainingDelay <= 0) {
          executeBlueprintAction(ctx, item.sourceEntityId, item.action, shared);
        } else {
          stillPending.push(item);
        }
      }
      pendingActions = stillPending;

      const touchedByPlayer = new Set<string>();
      for (const ev of collisions) {
        const aPlayer = Boolean(getComponent<PlayerControlBehavior>(ev.entityA, 'playerControl'));
        const bPlayer = Boolean(getComponent<PlayerControlBehavior>(ev.entityB, 'playerControl'));
        if (aPlayer && !bPlayer) touchedByPlayer.add(ev.entityB.id);
        if (bPlayer && !aPlayer) touchedByPlayer.add(ev.entityA.id);
      }

      const isFirstFrame = !started;
      started = true;

      for (const ent of ctx.scene.findByComponent('blueprint')) {
        const bp = getComponent<BlueprintBehavior>(ent, 'blueprint');
        if (!bp || !Array.isArray(bp.rules)) continue;

        for (const rule of bp.rules) {
          const ruleKey = `${ent.id}:${rule.id}`;
          if (rule.once && firedRules.has(ruleKey)) continue;
          if (ruleCooldowns.has(ruleKey)) continue;

          let eventMatched = false;
          if (rule.event === 'onStart' && isFirstFrame) {
            eventMatched = true;
          } else if (rule.event === 'onTouchPlayer' && touchedByPlayer.has(ent.id)) {
            eventMatched = true;
          } else if (rule.event === 'onKeyPress' && rule.key && ctx.input.wasPressed(rule.key)) {
            eventMatched = true;
          } else if (rule.event === 'onVariableChange' && rule.condition) {
            eventMatched = true;
          }

          if (!eventMatched) continue;
          if (!evaluateCondition(ctx, rule.condition)) continue;

          if (rule.once) {
            firedRules.add(ruleKey);
          } else {
            ruleCooldowns.set(ruleKey, rule.cooldown ?? 0.65);
          }

          let cumulativeDelay = 0;
          for (const action of rule.actions) {
            cumulativeDelay += Math.max(0, action.delay ?? 0);
            if (cumulativeDelay <= 0) {
              executeBlueprintAction(ctx, ent.id, action, shared);
            } else {
              pendingActions.push({
                remainingDelay: cumulativeDelay,
                sourceEntityId: ent.id,
                action,
              });
            }
          }
        }
      }
    },
  };
}
