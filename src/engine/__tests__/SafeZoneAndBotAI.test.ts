import { describe, expect, it } from 'vitest';
import { SoundManager } from '../audio/SoundManager';
import {
  BehaviorSystem,
  applyDamage,
  createBotAIPlugin,
  type BotAIBehavior,
  type HealthBehavior,
  type SafeZoneBehavior,
} from '../core/Behaviors';
import { createEntity, getComponent } from '../core/Entity';
import type { GameContext, HudState } from '../core/GameContext';
import { InputManager } from '../core/InputManager';
import { Scene } from '../core/Scene';
import { ParticleSystem } from '../fx/ParticleSystem';
import { raycastScene } from '../physics/Raycast';

function createTestCtx(): { ctx: GameContext; getHud: () => HudState } {
  const scene = new Scene();
  const input = new InputManager();
  const sound = new SoundManager();
  sound.setMuted(true);
  let hud: HudState = { phase: 'playing', score: 0, timeLeft: 0, message: '' };

  const ctx: GameContext = {
    scene,
    input,
    particles: new ParticleSystem(),
    sound,
    setHud: (partial) => {
      hud = { ...hud, ...partial };
    },
    getHud: () => ({ ...hud }),
    shakeCamera: () => {},
    setCameraTarget: () => {},
    setCameraPose: () => {},
    setCameraMode: () => {},
    getCameraYaw: () => 0,
    getVariable: (name) => scene.getVariable(name),
    setVariable: (name, value) => scene.setVariable(name, value),
    loadLevel: () => false,
    recordHistory: () => {},
    raycast: (origin, dir, opts) => raycastScene(scene, origin, dir, opts),
  };

  return { ctx, getHud: () => hud };
}

describe('SafeZone & BotAI behaviors (Phase 2 Step 2-3)', () => {
  it('waits, shrinks radius linearly, reaches final zone, and applies ignoreShield damage outside', () => {
    const { ctx } = createTestCtx();
    const behaviors = new BehaviorSystem();

    const zone = ctx.scene.add(
      createEntity({
        name: 'StormZone',
        tag: 'zone',
        components: {
          safeZone: {
            centerX: 0,
            centerZ: 0,
            startRadius: 50,
            endRadius: 10,
            waitSeconds: 5,
            shrinkSeconds: 20,
            damagePerSecond: 10,
            targetTags: ['player', 'enemy'],
            visualColor: '#38bdf8',
          },
        },
      })
    );

    const player = ctx.scene.add(
      createEntity({
        name: 'Player',
        tag: 'player',
        transform: { x: 40, y: 1, z: 0 },
        components: {
          health: {
            maxHp: 100,
            hp: 100,
            maxShield: 100,
            shield: 100,
            team: 'player',
            invincibleTime: 0,
            destroyOnZero: false,
            showWorldHpBar: false,
          },
        },
      })
    );

    // Frame 1 initializes safeZone & player health
    behaviors.update(ctx, 0.016, []);
    let zCfg = getComponent<SafeZoneBehavior>(zone, 'safeZone')!;
    expect(zCfg.phase).toBe('waiting');
    expect(zCfg.currentRadius).toBe(50);

    // Advance 5s -> end of wait phase (still inside 50m radius -> no damage)
    behaviors.update(ctx, 5.0, []);
    expect(getComponent<HealthBehavior>(player, 'health')!.hp).toBe(100);
    expect(getComponent<HealthBehavior>(player, 'health')!.shield).toBe(100);

    // Advance 10s into shrink phase -> radius = 30m, player at 40m takes 100? Wait: 10 * 10 = 100! Use 5s instead:
    behaviors.update(ctx, 5.0, []);
    zCfg = getComponent<SafeZoneBehavior>(zone, 'safeZone')!;
    expect(zCfg.phase).toBe('shrinking');
    expect(zCfg.currentRadius).toBeCloseTo(40, 0);

    // Advance 1s -> radius drops to 38m, player at 40m is now outside and takes 10 HP bypassing shield!
    behaviors.update(ctx, 1.0, []);
    const hpAfter = getComponent<HealthBehavior>(player, 'health')!;
    expect(hpAfter.shield).toBe(100);
    expect(hpAfter.hp).toBeCloseTo(90, 0);

    // Advance 20s -> reaches final zone
    behaviors.update(ctx, 20.0, []);
    zCfg = getComponent<SafeZoneBehavior>(zone, 'safeZone')!;
    expect(zCfg.phase).toBe('final');
    expect(zCfg.currentRadius).toBe(10);
  });

  it('supports dropStone and dropMetal harvest tokens in Health onZeroEvent', () => {
    const { ctx } = createTestCtx();
    const rock = ctx.scene.add(
      createEntity({
        name: 'StoneRock',
        tag: 'prop',
        components: {
          health: {
            maxHp: 50,
            hp: 50,
            team: 'neutral',
            invincibleTime: 0,
            destroyOnZero: true,
            onZeroEvent: 'dropStone:30',
            showWorldHpBar: true,
          },
        },
      })
    );
    const barrel = ctx.scene.add(
      createEntity({
        name: 'MetalBarrel',
        tag: 'prop',
        components: {
          health: {
            maxHp: 40,
            hp: 40,
            team: 'neutral',
            invincibleTime: 0,
            destroyOnZero: true,
            onZeroEvent: 'dropMetal:15',
            showWorldHpBar: true,
          },
        },
      })
    );

    applyDamage(rock, 50, 'player', ctx);
    applyDamage(barrel, 40, 'player', ctx);
    expect(ctx.scene.getVariable('stone')).toBe(30);
    expect(ctx.scene.getVariable('metal')).toBe(15);
  });

  it('drives BotAI through priority FSM: ROAM -> COMBAT -> ROTATE -> DEFEND', () => {
    const { ctx } = createTestCtx();
    const behaviors = new BehaviorSystem();
    // Deterministic rng returning 0.1 so buildOnHitChance triggers and aim spread is predictable
    behaviors.registerPlugin(createBotAIPlugin(() => 0.1));

    const zone = ctx.scene.add(
      createEntity({
        name: 'Zone',
        tag: 'zone',
        components: {
          safeZone: {
            centerX: 0,
            centerZ: 0,
            startRadius: 40,
            endRadius: 10,
            waitSeconds: 60,
            shrinkSeconds: 60,
            damagePerSecond: 0,
            targetTags: ['player', 'enemy'],
            visualColor: '#38bdf8',
          },
        },
      })
    );

    const bot = ctx.scene.add(
      createEntity({
        name: 'TestBot',
        tag: 'enemy',
        transform: { x: 0, y: 1, z: 0, width: 1, height: 2, depth: 1 },
        components: {
          health: {
            maxHp: 100,
            hp: 100,
            team: 'enemy',
            invincibleTime: 0,
            destroyOnZero: false,
            showWorldHpBar: true,
          },
          botAI: {
            skillPreset: 'pro',
            moveSpeed: 6,
            sightRange: 30,
            attackRange: 25,
            fireInterval: 0.2,
            aimSpreadDeg: 0,
            buildOnHitChance: 1.0,
            buildCooldown: 6.0,
            damage: 20,
            targetTags: ['player'],
            showThoughtBubble: true,
          },
        },
      })
    );

    const player = ctx.scene.add(
      createEntity({
        name: 'Player',
        tag: 'player',
        transform: { x: 0, y: 1, z: -12, width: 1, height: 2, depth: 1 },
        components: {
          health: {
            maxHp: 100,
            hp: 100,
            maxShield: 0,
            shield: 0,
            team: 'player',
            invincibleTime: 0,
            destroyOnZero: false,
            showWorldHpBar: false,
          },
        },
      })
    );

    // 1. COMBAT: bot sees player at 12m, enters COMBAT, and damages player after fireInterval
    behaviors.update(ctx, 0.016, []);
    expect(getComponent<BotAIBehavior>(bot, 'botAI')?.state).toBe('COMBAT');

    behaviors.update(ctx, 0.5, []);
    expect(getComponent<HealthBehavior>(player, 'health')!.hp).toBeLessThan(100);

    // 2. ROAM: hide player far beyond sightRange -> bot enters ROAM
    player.transform.z = -100;
    behaviors.update(ctx, 0.1, []);
    expect(getComponent<BotAIBehavior>(bot, 'botAI')?.state).toBe('ROAM');

    // 3. ROTATE: move bot outside 85% of safeZone radius -> bot moves toward center
    bot.transform.x = 38;
    behaviors.update(ctx, 0.1, []);
    expect(getComponent<BotAIBehavior>(bot, 'botAI')?.state).toBe('ROTATE');
    expect(bot.vx).toBeLessThan(0);

    // 4. DEFEND: hitting the bot makes it immediately build 1 wood wall and enter DEFEND
    const zCfg = getComponent<SafeZoneBehavior>(zone, 'safeZone')!;
    expect(zCfg.currentRadius).toBe(40);
    applyDamage(bot, 15, 'player', ctx, { attackerPos: { x: 38, y: 1, z: -10 } });
    behaviors.update(ctx, 0.1, []);
    expect(getComponent<BotAIBehavior>(bot, 'botAI')?.state).toBe('DEFEND');
    expect(ctx.scene.findByTag('build_piece')).toHaveLength(1);
    expect(ctx.scene.findByTag('build_piece')[0].name).toBe('BuildWall_wood');

    // 1.5s later DEFEND expires back to ROTATE
    behaviors.update(ctx, 1.6, []);
    expect(getComponent<BotAIBehavior>(bot, 'botAI')?.state).toBe('ROTATE');
  });
});
