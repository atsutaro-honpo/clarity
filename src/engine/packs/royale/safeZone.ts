import type { CollisionEvent } from '../../physics/Collision';
import { type EntityComponentData, getComponent, setComponent } from '../../core/Entity';
import type { GameContext } from '../../core/GameContext';
import { applyDamage } from '../../core/behaviors/health';
import type { BehaviorPlugin, BehaviorStepSharedState } from '../../core/behaviors/types';

export type SafeZonePhase = 'waiting' | 'shrinking' | 'final';

export interface SafeZoneBehavior extends EntityComponentData {
  centerX: number;
  centerZ: number;
  startRadius: number;
  endRadius: number;
  waitSeconds: number;
  shrinkSeconds: number;
  damagePerSecond: number;
  targetTags: string[];
  visualColor: string;
  currentRadius?: number;
  elapsed?: number;
  phase?: SafeZonePhase;
}

export type SafeZoneConfig = SafeZoneBehavior;

export function createSafeZonePlugin(): BehaviorPlugin {
  const initializedIds = new Set<string>();
  const outsideAccumMap = new Map<string, number>();
  let lastStormStatus: string | null = null;

  return {
    key: 'safeZone',
    phase: 'damage_cleanup',
    reset(): void {
      initializedIds.clear();
      outsideAccumMap.clear();
      lastStormStatus = null;
    },
    update(
      ctx: GameContext,
      dt: number,
      _collisions: CollisionEvent[],
      _shared: BehaviorStepSharedState
    ): void {
      const zones = ctx.scene.findByComponent('safeZone');
      if (zones.length === 0) return;

      const aliveTargets = new Set<string>();

      for (const zoneEnt of zones) {
        const cfg = getComponent<SafeZoneBehavior>(zoneEnt, 'safeZone');
        if (!cfg) continue;

        const startRadius = Math.max(0.5, cfg.startRadius ?? 80);
        const endRadius = Math.max(0.5, Math.min(startRadius, cfg.endRadius ?? 10));
        const waitSeconds = Math.max(0, cfg.waitSeconds ?? 10);
        const shrinkSeconds = Math.max(0, cfg.shrinkSeconds ?? 60);
        const dps = Math.max(0, cfg.damagePerSecond ?? 5);

        let elapsed = cfg.elapsed ?? 0;
        if (!initializedIds.has(zoneEnt.id)) {
          initializedIds.add(zoneEnt.id);
          elapsed = 0;
        } else {
          elapsed += dt;
        }

        let phase: SafeZonePhase;
        let currentRadius: number;
        let statusText: string;

        if (elapsed < waitSeconds) {
          phase = 'waiting';
          currentRadius = startRadius;
          statusText = `ZONE WAIT ${Math.ceil(waitSeconds - elapsed)}s`;
        } else if (shrinkSeconds > 0 && elapsed < waitSeconds + shrinkSeconds) {
          phase = 'shrinking';
          const t = (elapsed - waitSeconds) / shrinkSeconds;
          currentRadius = startRadius + (endRadius - startRadius) * t;
          statusText = `STORM SHRINKING (${Math.round(currentRadius)}m)`;
        } else {
          phase = 'final';
          currentRadius = endRadius;
          statusText = `FINAL ZONE (${Math.round(currentRadius)}m)`;
        }

        setComponent<SafeZoneBehavior>(zoneEnt, 'safeZone', {
          ...cfg,
          elapsed,
          phase,
          currentRadius,
        });

        if (lastStormStatus !== statusText) {
          lastStormStatus = statusText;
          ctx.setVariable('storm_status', statusText);
        }

        if (dps <= 0) continue;

        const tags = Array.isArray(cfg.targetTags) && cfg.targetTags.length > 0
          ? cfg.targetTags
          : ['player', 'enemy'];

        for (const ent of ctx.scene.getAll()) {
          if (!tags.includes(ent.tag)) continue;
          const key = `${zoneEnt.id}:${ent.id}`;
          aliveTargets.add(key);

          const dist = Math.hypot(ent.transform.x - cfg.centerX, ent.transform.z - cfg.centerZ);
          if (dist <= currentRadius) {
            outsideAccumMap.delete(key);
            continue;
          }

          const nextAcc = (outsideAccumMap.get(key) ?? 0) + dt;
          if (nextAcc >= 1.0) {
            outsideAccumMap.set(key, 0);
            applyDamage(ent, dps * nextAcc, 'neutral', ctx, { ignoreShield: true });
          } else {
            outsideAccumMap.set(key, nextAcc);
          }
        }
      }

      for (const key of Array.from(outsideAccumMap.keys())) {
        if (!aliveTargets.has(key)) {
          outsideAccumMap.delete(key);
        }
      }
    },
  };
}
