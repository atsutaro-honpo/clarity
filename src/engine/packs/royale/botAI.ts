import type { CollisionEvent } from '../../physics/Collision';
import { type Entity, type EntityComponentData, getComponent, setComponent } from '../../core/Entity';
import type { GameContext } from '../../core/GameContext';
import { computeBuildSnap, spawnBuildPiece } from './buildGrid';
import { applyDamage, type HealthBehavior } from '../../core/behaviors/health';
import type { SafeZoneBehavior } from './safeZone';
import type { BehaviorPlugin, BehaviorStepSharedState } from '../../core/behaviors/types';

export type BotSkillPreset = 'beginner' | 'normal' | 'pro';
export type BotAIState = 'DEFEND' | 'ROTATE' | 'COMBAT' | 'ROAM';

export const BOT_SKILL_PRESETS: Readonly<
  Record<BotSkillPreset, { fireInterval: number; aimSpreadDeg: number; moveSpeed: number }>
> = {
  beginner: { fireInterval: 1.2, aimSpreadDeg: 12, moveSpeed: 4.5 },
  normal: { fireInterval: 0.7, aimSpreadDeg: 6, moveSpeed: 5.5 },
  pro: { fireInterval: 0.35, aimSpreadDeg: 2, moveSpeed: 6.5 },
};

export interface BotAIBehavior extends EntityComponentData {
  skillPreset: BotSkillPreset;
  moveSpeed: number;
  sightRange: number;
  attackRange: number;
  fireInterval: number;
  aimSpreadDeg: number;
  buildOnHitChance: number;
  buildCooldown: number;
  damage?: number;
  targetTags?: string[];
  showThoughtBubble: boolean;
  state?: BotAIState;
  stateReason?: string;
}

export type BotAIConfig = BotAIBehavior;

interface BotRuntimeState {
  defendTimer: number;
  buildCooldownTimer: number;
  fireTimer: number;
  strafeTimer: number;
  strafeDir: number;
  roamTimer: number;
  roamTarget: { x: number; z: number } | null;
  spawnPos: { x: number; z: number };
  lastHandledDamageAt: number;
  lastPos: { x: number; z: number };
  stuckTimer: number;
}

function getActiveSafeZone(ctx: GameContext): SafeZoneBehavior | null {
  for (const ent of ctx.scene.findByComponent('safeZone')) {
    const z = getComponent<SafeZoneBehavior>(ent, 'safeZone');
    if (z) return z;
  }
  return null;
}

function findVisibleTarget(
  bot: Entity,
  cfg: BotAIBehavior,
  botTeam: string,
  ctx: GameContext
): Entity | null {
  const tags =
    Array.isArray(cfg.targetTags) && cfg.targetTags.length > 0 ? cfg.targetTags : ['player'];
  const sightRange = Math.max(1, cfg.sightRange ?? 35);
  let bestTarget: Entity | null = null;
  let bestDist = sightRange;

  for (const ent of ctx.scene.getAll()) {
    if (ent.id === bot.id) continue;
    if (!tags.includes(ent.tag)) continue;
    const h = getComponent<HealthBehavior>(ent, 'health');
    if (h) {
      if (h.hp <= 0) continue;
      if (h.team !== 'neutral' && botTeam !== 'neutral' && h.team === botTeam) continue;
    }

    const dx = ent.transform.x - bot.transform.x;
    const dy = ent.transform.y - bot.transform.y;
    const dz = ent.transform.z - bot.transform.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > bestDist) continue;

    if (ctx.raycast) {
      const hit = ctx.raycast(
        { x: bot.transform.x, y: bot.transform.y + bot.transform.height * 0.25, z: bot.transform.z },
        { x: dx, y: dy, z: dz },
        { maxDistance: dist + 0.5, excludeIds: [bot.id], excludeTriggers: true }
      );
      if (hit && hit.entity.id !== ent.id) {
        continue;
      }
    }

    bestDist = dist;
    bestTarget = ent;
  }

  return bestTarget;
}

function moveBotToward(
  bot: Entity,
  tx: number,
  tz: number,
  speed: number,
  dt: number,
  rt: BotRuntimeState
): void {
  const dx = tx - bot.transform.x;
  const dz = tz - bot.transform.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.05) {
    bot.vx = 0;
    bot.vz = 0;
    return;
  }

  const nx = dx / len;
  const nz = dz / len;
  bot.vx = nx * speed;
  bot.vz = nz * speed;
  bot.transform.rotationY = Math.atan2(nx, nz);

  // 壁・障害物で止まっていたらジャンプで乗り越える
  const moved = Math.hypot(bot.transform.x - rt.lastPos.x, bot.transform.z - rt.lastPos.z);
  if (moved < 0.02 * Math.max(1, speed) * dt * 10) {
    rt.stuckTimer += dt;
    if (rt.stuckTimer > 0.35 && bot.grounded) {
      bot.vy = 9.5;
      rt.stuckTimer = 0;
    }
  } else {
    rt.stuckTimer = 0;
  }
}

export function createBotAIPlugin(rng: () => number = Math.random): BehaviorPlugin {
  const states = new Map<string, BotRuntimeState>();

  return {
    key: 'botAI',
    phase: 'input_ai',
    reset(): void {
      states.clear();
    },
    update(
      ctx: GameContext,
      dt: number,
      _collisions: CollisionEvent[],
      _shared: BehaviorStepSharedState
    ): void {
      const zone = getActiveSafeZone(ctx);
      const aliveIds = new Set<string>();

      for (const bot of ctx.scene.findByComponent('botAI')) {
        const cfg = getComponent<BotAIBehavior>(bot, 'botAI');
        if (!cfg) continue;
        aliveIds.add(bot.id);

        let rt = states.get(bot.id);
        if (!rt) {
          rt = {
            defendTimer: 0,
            buildCooldownTimer: 0,
            fireTimer: 0.4,
            strafeTimer: 1.5,
            strafeDir: rng() < 0.5 ? -1 : 1,
            roamTimer: 0,
            roamTarget: null,
            spawnPos: { x: bot.transform.x, z: bot.transform.z },
            lastHandledDamageAt: getComponent<HealthBehavior>(bot, 'health')?.lastDamagedAt ?? 0,
            lastPos: { x: bot.transform.x, z: bot.transform.z },
            stuckTimer: 0,
          };
          states.set(bot.id, rt);
        }

        const preset = BOT_SKILL_PRESETS[cfg.skillPreset] ?? BOT_SKILL_PRESETS.normal;
        const moveSpeed = Math.max(0.5, cfg.moveSpeed ?? preset.moveSpeed);
        const fireInterval = Math.max(0.1, cfg.fireInterval ?? preset.fireInterval);
        const aimSpreadDeg = Math.max(0, cfg.aimSpreadDeg ?? preset.aimSpreadDeg);
        const buildChance = Math.max(0, Math.min(1, cfg.buildOnHitChance ?? 0.6));
        const buildCd = Math.max(0.5, cfg.buildCooldown ?? 6.0);
        const attackRange = Math.max(2, cfg.attackRange ?? 25);
        const shotDamage = Math.max(1, cfg.damage ?? 12);
        const health = getComponent<HealthBehavior>(bot, 'health');
        const botTeam = health?.team ?? 'enemy';

        rt.defendTimer = Math.max(0, rt.defendTimer - dt);
        rt.buildCooldownTimer = Math.max(0, rt.buildCooldownTimer - dt);
        rt.fireTimer = Math.max(0, rt.fireTimer - dt);
        rt.strafeTimer -= dt;
        if (rt.strafeTimer <= 0) {
          rt.strafeTimer = 1.6 + rng() * 1.2;
          rt.strafeDir = -rt.strafeDir;
        }

        // 1. DEFEND (最優先): 被弾直後にクールダウン完了していれば木壁を 1 枚建てる
        const damagedAt = health?.lastDamagedAt ?? 0;
        if (damagedAt > rt.lastHandledDamageAt) {
          rt.lastHandledDamageAt = damagedAt;
          if (rt.buildCooldownTimer <= 0 && rng() < buildChance) {
            rt.defendTimer = 1.5;
            rt.buildCooldownTimer = buildCd;

            const attPos = health?.lastAttackerPos;
            const yaw = attPos
              ? Math.atan2(-(attPos.x - bot.transform.x), -(attPos.z - bot.transform.z))
              : bot.transform.rotationY;
            const hitAhead = {
              x: bot.transform.x - Math.sin(yaw) * 2.5,
              y: Math.max(0, bot.transform.y - bot.transform.height * 0.5),
              z: bot.transform.z - Math.cos(yaw) * 2.5,
            };
            const snap = computeBuildSnap(hitAhead, yaw, {
              cellSize: 4,
              wallHeight: 3,
              mode: 'wall',
              rotateSteps: 0,
            });
            spawnBuildPiece(snap, 'wood', ctx);
          }
        }

        let nextState: BotAIState = 'ROAM';
        let reason = '巡回中';

        if (rt.defendTimer > 0) {
          nextState = 'DEFEND';
          reason = '被弾防御 (木壁建築)';
          bot.vx = 0;
          bot.vz = 0;
        } else if (
          zone &&
          Math.hypot(bot.transform.x - zone.centerX, bot.transform.z - zone.centerZ) >
            (zone.currentRadius ?? zone.startRadius) * 0.85
        ) {
          // 2. ROTATE: SafeZone 外または 85% 以遠なら中心へ移動
          nextState = 'ROTATE';
          reason = '安全地帯へ移動';
          moveBotToward(bot, zone.centerX, zone.centerZ, moveSpeed, dt, rt);
        } else {
          // 3. COMBAT: 視界内＆遮蔽物なしならストレイフ＋射撃
          const target = findVisibleTarget(bot, cfg, botTeam, ctx);
          if (target) {
            nextState = 'COMBAT';
            reason = `交戦: ${target.name}`;

            const dx = target.transform.x - bot.transform.x;
            const dy = target.transform.y - bot.transform.y;
            const dz = target.transform.z - bot.transform.z;
            const dist = Math.hypot(dx, dy, dz) || 1;
            const dirX = dx / dist;
            const dirZ = dz / dist;

            bot.transform.rotationY = Math.atan2(dirX, dirZ);

            // 適度な距離を保ちつつ横移動ストレイフ
            const radial =
              dist > attackRange * 0.82 ? 0.65 : dist < 5 ? -0.6 : 0;
            const strafeX = -dirZ * rt.strafeDir * 0.75;
            const strafeZ = dirX * rt.strafeDir * 0.75;
            const mx = dirX * radial + strafeX;
            const mz = dirZ * radial + strafeZ;
            const ml = Math.hypot(mx, mz) || 1;
            bot.vx = (mx / ml) * moveSpeed;
            bot.vz = (mz / ml) * moveSpeed;

            if (dist <= attackRange && rt.fireTimer <= 0 && ctx.raycast) {
              rt.fireTimer = fireInterval;
              const spreadRad = (aimSpreadDeg * Math.PI) / 180;
              const yawJitter = (rng() * 2 - 1) * spreadRad;
              const pitchJitter = (rng() * 2 - 1) * spreadRad * 0.5;
              const cosY = Math.cos(yawJitter);
              const sinY = Math.sin(yawJitter);
              const shotX = dirX * cosY - dirZ * sinY;
              const shotZ = dirX * sinY + dirZ * cosY;
              const shotY = dy / dist + Math.sin(pitchJitter);

              const origin = {
                x: bot.transform.x,
                y: bot.transform.y + bot.transform.height * 0.25,
                z: bot.transform.z,
              };
              const hit = ctx.raycast(
                origin,
                { x: shotX, y: shotY, z: shotZ },
                { maxDistance: attackRange + 5, excludeIds: [bot.id], excludeTriggers: true }
              );
              ctx.sound.playTone(460, 140, 0.08, 'sawtooth', 0.09);
              if (hit) {
                ctx.particles.emit({
                  x: hit.point.x,
                  y: hit.point.y,
                  z: hit.point.z,
                  color: '#fde047',
                  count: 5,
                  spreadZ: 1.5,
                });
                applyDamage(hit.entity, shotDamage, botTeam, ctx, {
                  attackerPos: { x: bot.transform.x, y: bot.transform.y, z: bot.transform.z },
                });
              }
            }
          } else {
            // 4. ROAM: 安全地帯内のランダム地点を巡回
            nextState = 'ROAM';
            reason = '索敵・巡回中';
            rt.roamTimer -= dt;
            if (
              !rt.roamTarget ||
              rt.roamTimer <= 0 ||
              Math.hypot(rt.roamTarget.x - bot.transform.x, rt.roamTarget.z - bot.transform.z) < 2.0
            ) {
              const angle = rng() * Math.PI * 2;
              const maxR = zone ? Math.max(4, (zone.currentRadius ?? zone.startRadius) * 0.7) : 18;
              const r = rng() * maxR;
              const cx = zone ? zone.centerX : rt.spawnPos.x;
              const cz = zone ? zone.centerZ : rt.spawnPos.z;
              rt.roamTarget = { x: cx + Math.cos(angle) * r, z: cz + Math.sin(angle) * r };
              rt.roamTimer = 4.0 + rng() * 3.0;
            }
            moveBotToward(bot, rt.roamTarget.x, rt.roamTarget.z, moveSpeed * 0.75, dt, rt);
          }
        }

        rt.lastPos.x = bot.transform.x;
        rt.lastPos.z = bot.transform.z;

        if (cfg.state !== nextState || cfg.stateReason !== reason) {
          setComponent<BotAIBehavior>(bot, 'botAI', {
            ...cfg,
            state: nextState,
            stateReason: reason,
          });
        }
      }

      for (const id of Array.from(states.keys())) {
        if (!aliveIds.has(id)) {
          states.delete(id);
        }
      }
    },
  };
}
