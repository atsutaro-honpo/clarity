import type { CollisionEvent } from '../../physics/Collision';
import { type Entity, type EntityComponentData, getComponent, setComponent } from '../Entity';
import type { GameContext } from '../GameContext';
import type { BehaviorPlugin, BehaviorStepSharedState } from './types';

export type HealthTeam = 'player' | 'enemy' | 'neutral' | (string & {});

export type HurtDirection = 'front' | 'back' | 'left' | 'right' | 'all';

export function computeHurtDirection(
  targetPos: { x: number; z: number },
  attackerPos: { x: number; z: number } | undefined,
  cameraYaw: number
): HurtDirection {
  if (!attackerPos) return 'all';
  const dx = attackerPos.x - targetPos.x;
  const dz = attackerPos.z - targetPos.z;
  if (Math.hypot(dx, dz) < 0.01) return 'all';
  const fwdX = -Math.sin(cameraYaw);
  const fwdZ = -Math.cos(cameraYaw);
  const rightX = Math.cos(cameraYaw);
  const rightZ = -Math.sin(cameraYaw);
  const dotFwd = dx * fwdX + dz * fwdZ;
  const dotRight = dx * rightX + dz * rightZ;
  if (Math.abs(dotFwd) >= Math.abs(dotRight)) {
    return dotFwd >= 0 ? 'front' : 'back';
  }
  return dotRight >= 0 ? 'right' : 'left';
}

export interface HealthBehavior extends EntityComponentData {
  maxHp: number;
  hp: number;
  maxShield?: number;
  shield?: number;
  team: HealthTeam;
  invincibleTime: number;
  destroyOnZero: boolean;
  onZeroEvent?: string;
  damageParticle?: string;
  showWorldHpBar: boolean;
  invincibleTimer?: number;
  lastDamagedAt?: number;
  lastAttackerPos?: { x: number; y: number; z: number };
}

export type HealthConfig = HealthBehavior;

export interface ApplyDamageOptions {
  ignoreShield?: boolean;
  attackerPos?: { x: number; y: number; z: number };
}

export interface ApplyDamageResult {
  applied: boolean;
  reason?: 'no_health' | 'friendly_fire' | 'invincible' | 'already_dead' | 'zero_amount';
  shieldDamage: number;
  hpDamage: number;
  remainingShield: number;
  remainingHp: number;
  defeated: boolean;
}

function executeOnZeroEvent(onZeroEvent: string | undefined, ctx: GameContext): void {
  if (!onZeroEvent) return;
  const tokens = onZeroEvent
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  for (const token of tokens) {
    if (token === 'gameOver') {
      ctx.sound.playGameOver();
      ctx.setHud({ phase: 'gameover', message: 'ELIMINATED' });
      continue;
    }

    if (token === 'dropWood' || token.startsWith('dropWood:')) {
      const rawAmount = token.includes(':') ? Number(token.split(':')[1]) : 20;
      const amount = Number.isFinite(rawAmount) ? rawAmount : 20;
      const currentWood = Number(ctx.getVariable('wood') ?? 0);
      ctx.setVariable('wood', (Number.isFinite(currentWood) ? currentWood : 0) + amount);
      continue;
    }

    if (token === 'dropStone' || token.startsWith('dropStone:')) {
      const rawAmount = token.includes(':') ? Number(token.split(':')[1]) : 20;
      const amount = Number.isFinite(rawAmount) ? rawAmount : 20;
      const currentStone = Number(ctx.getVariable('stone') ?? 0);
      ctx.setVariable('stone', (Number.isFinite(currentStone) ? currentStone : 0) + amount);
      continue;
    }

    if (token === 'dropMetal' || token.startsWith('dropMetal:')) {
      const rawAmount = token.includes(':') ? Number(token.split(':')[1]) : 20;
      const amount = Number.isFinite(rawAmount) ? rawAmount : 20;
      const currentMetal = Number(ctx.getVariable('metal') ?? 0);
      ctx.setVariable('metal', (Number.isFinite(currentMetal) ? currentMetal : 0) + amount);
      continue;
    }

    if (token.startsWith('score+')) {
      const rawAmount = Number(token.slice('score+'.length));
      if (Number.isFinite(rawAmount) && rawAmount !== 0) {
        ctx.setHud({ score: ctx.getHud().score + rawAmount });
      }
      continue;
    }

    if (token.startsWith('var:')) {
      const expr = token.slice('var:'.length);
      const plusEqIdx = expr.indexOf('+=');
      if (plusEqIdx > 0) {
        const varName = expr.slice(0, plusEqIdx).trim();
        const rawAmount = Number(expr.slice(plusEqIdx + 2).trim());
        if (varName && Number.isFinite(rawAmount)) {
          const currentVal = Number(ctx.getVariable(varName) ?? 0);
          ctx.setVariable(varName, (Number.isFinite(currentVal) ? currentVal : 0) + rawAmount);
        }
      }
    }
  }
}

export function applyDamage(
  targetEntity: Entity,
  amount: number,
  attackerTeam: string,
  ctx: GameContext,
  options?: ApplyDamageOptions
): ApplyDamageResult {
  const health = getComponent<HealthBehavior>(targetEntity, 'health');
  if (!health) {
    return {
      applied: false,
      reason: 'no_health',
      shieldDamage: 0,
      hpDamage: 0,
      remainingShield: 0,
      remainingHp: 0,
      defeated: false,
    };
  }

  const currentShield = Math.max(0, health.shield ?? 0);
  const currentHp = Math.max(0, health.hp);

  if (!Number.isFinite(amount) || amount <= 0) {
    return {
      applied: false,
      reason: 'zero_amount',
      shieldDamage: 0,
      hpDamage: 0,
      remainingShield: currentShield,
      remainingHp: currentHp,
      defeated: false,
    };
  }

  if (health.team !== 'neutral' && attackerTeam !== 'neutral' && health.team === attackerTeam) {
    return {
      applied: false,
      reason: 'friendly_fire',
      shieldDamage: 0,
      hpDamage: 0,
      remainingShield: currentShield,
      remainingHp: currentHp,
      defeated: false,
    };
  }

  if (currentHp <= 0) {
    return {
      applied: false,
      reason: 'already_dead',
      shieldDamage: 0,
      hpDamage: 0,
      remainingShield: currentShield,
      remainingHp: 0,
      defeated: false,
    };
  }

  if ((health.invincibleTimer ?? 0) > 0) {
    return {
      applied: false,
      reason: 'invincible',
      shieldDamage: 0,
      hpDamage: 0,
      remainingShield: currentShield,
      remainingHp: currentHp,
      defeated: false,
    };
  }

  let shieldDamage = 0;
  let hpDamage: number;
  let nextShield = currentShield;
  let nextHp: number;

  if (options?.ignoreShield) {
    hpDamage = Math.min(currentHp, amount);
    nextHp = Math.max(0, currentHp - amount);
  } else {
    shieldDamage = Math.min(currentShield, amount);
    nextShield = Math.max(0, currentShield - shieldDamage);
    const overflow = Math.max(0, amount - shieldDamage);
    hpDamage = Math.min(currentHp, overflow);
    nextHp = Math.max(0, currentHp - overflow);
  }

  setComponent<HealthBehavior>(targetEntity, 'health', {
    ...health,
    hp: nextHp,
    shield: nextShield,
    invincibleTimer: health.invincibleTime > 0 ? health.invincibleTime : 0,
    lastDamagedAt: Date.now(),
    ...(options?.attackerPos ? { lastAttackerPos: { ...options.attackerPos } } : {}),
  });

  if (targetEntity.tag === 'player') {
    ctx.setVariable('player_hp', Math.ceil(nextHp));
    if ((health.maxShield ?? 0) > 0) {
      ctx.setVariable('player_shield', Math.ceil(nextShield));
    }
    const dir = computeHurtDirection(targetEntity.transform, options?.attackerPos, ctx.getCameraYaw());
    ctx.setVariable('player_hurt_at', Date.now());
    ctx.setVariable('player_hurt_dir', dir);
  }
  if (attackerTeam === 'player' && targetEntity.tag !== 'player') {
    ctx.setVariable('hitmarker_at', Date.now());
    ctx.setVariable('hit_damage', Math.max(1, Math.round(shieldDamage + hpDamage)));
    ctx.setVariable('hit_damage_shield', shieldDamage > 0 && hpDamage === 0);
    ctx.setVariable('hit_damage_defeated', nextHp <= 0);
    if (nextHp <= 0) {
      ctx.sound.playTone(1680, 2240, 0.055, 'triangle', 0.15);
    }
  }

  const shieldAbsorbedAll = shieldDamage > 0 && hpDamage === 0;
  const particleColor =
    health.damageParticle && health.damageParticle.trim().length > 0
      ? health.damageParticle.trim()
      : shieldAbsorbedAll
        ? '#38bdf8'
        : '#f87171';

  ctx.particles.emit({
    x: targetEntity.transform.x,
    y: targetEntity.transform.y,
    z: targetEntity.transform.z,
    color: particleColor,
    count: nextHp <= 0 ? 16 : 8,
    spreadZ: 2,
  });

  if (shieldAbsorbedAll) {
    ctx.sound.playTone(980, 1480, 0.08, 'sine', 0.12);
  } else if (currentShield > 0 && nextShield === 0 && hpDamage > 0) {
    ctx.sound.playTone(720, 220, 0.14, 'triangle', 0.16);
    ctx.sound.playHit();
  } else {
    ctx.sound.playHit();
  }

  const defeated = nextHp <= 0;
  if (defeated) {
    executeOnZeroEvent(health.onZeroEvent, ctx);
    if (health.destroyOnZero) {
      ctx.scene.remove(targetEntity.id);
    }
  }

  return {
    applied: true,
    shieldDamage,
    hpDamage,
    remainingShield: nextShield,
    remainingHp: nextHp,
    defeated,
  };
}

export function createHealthPlugin(): BehaviorPlugin {
  const initializedIds = new Set<string>();

  return {
    key: 'health',
    phase: 'input_ai',
    reset(): void {
      initializedIds.clear();
    },
    update(
      ctx: GameContext,
      dt: number,
      _collisions: CollisionEvent[],
      _shared: BehaviorStepSharedState
    ): void {
      for (const ent of ctx.scene.findByComponent('health')) {
        const health = getComponent<HealthBehavior>(ent, 'health');
        if (!health) continue;

        if (!initializedIds.has(ent.id)) {
          initializedIds.add(ent.id);
          const initHp = Math.max(0, health.maxHp);
          const initShield = Math.max(0, health.maxShield ?? health.shield ?? 0);
          setComponent<HealthBehavior>(ent, 'health', {
            ...health,
            hp: initHp,
            shield: initShield,
            invincibleTimer: 0,
          });
          if (ent.tag === 'player') {
            ctx.setVariable('player_hp', Math.ceil(initHp));
            if ((health.maxShield ?? 0) > 0) {
              ctx.setVariable('player_shield', Math.ceil(initShield));
            }
          }
          continue;
        }

        const currentTimer = health.invincibleTimer ?? 0;
        if (currentTimer > 0) {
          setComponent<HealthBehavior>(ent, 'health', {
            ...health,
            invincibleTimer: Math.max(0, currentTimer - dt),
          });
        }
      }
    },
  };
}
