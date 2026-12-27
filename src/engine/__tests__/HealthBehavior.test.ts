import { beforeAll, describe, expect, it, vi } from 'vitest';
import { SHOOTING_RANGE_RIFLE_SCRIPT } from '../../games/TutorialScenes';
import { SoundManager } from '../audio/SoundManager';
import {
  BehaviorSystem,
  applyDamage,
  type HealthBehavior,
} from '../core/Behaviors';
import { createEntity, getComponent } from '../core/Entity';
import type { GameContext, HudState } from '../core/GameContext';
import { InputManager } from '../core/InputManager';
import { Scene } from '../core/Scene';
import { preloadPythonRuntime, validatePythonSyntax } from '../core/ScriptRuntime';
import { ParticleSystem } from '../fx/ParticleSystem';
import type { CollisionEvent } from '../physics/Collision';
import { raycastScene } from '../physics/Raycast';

function makeContext(scene: Scene): { ctx: GameContext; getHud: () => HudState } {
  let hud: HudState = { phase: 'playing', score: 0, timeLeft: 0, message: '' };
  const sound = new SoundManager();
  sound.setMuted(true);
  const ctx: GameContext = {
    scene,
    input: new InputManager(),
    particles: new ParticleSystem(),
    sound,
    setHud: (partial) => {
      hud = { ...hud, ...partial };
    },
    getHud: () => ({ ...hud }),
    shakeCamera: () => {},
    setCameraTarget: () => {},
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

describe('Health behavior & applyDamage', () => {
  beforeAll(async () => {
    await preloadPythonRuntime();
  });

  it('absorbs damage with shield first, overflows into HP, and supports ignoreShield', () => {
    const scene = new Scene();
    const { ctx } = makeContext(scene);
    const dummy = scene.add(
      createEntity({
        name: 'Dummy',
        tag: 'enemy',
        components: {
          health: {
            maxHp: 100,
            hp: 100,
            maxShield: 50,
            shield: 50,
            team: 'enemy',
            invincibleTime: 0,
            destroyOnZero: true,
            showWorldHpBar: true,
          },
        },
      })
    );

    const hit1 = applyDamage(dummy, 30, 'player', ctx);
    expect(hit1).toMatchObject({
      applied: true,
      shieldDamage: 30,
      hpDamage: 0,
      remainingShield: 20,
      remainingHp: 100,
      defeated: false,
    });

    const hit2 = applyDamage(dummy, 45, 'player', ctx);
    expect(hit2).toMatchObject({
      applied: true,
      shieldDamage: 20,
      hpDamage: 25,
      remainingShield: 0,
      remainingHp: 75,
      defeated: false,
    });

    // ignoreShield bypasses remaining shield directly to HP
    const player = scene.add(
      createEntity({
        name: 'Player',
        tag: 'player',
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
    const stormHit = applyDamage(player, 15, 'neutral', ctx, { ignoreShield: true });
    expect(stormHit).toMatchObject({
      applied: true,
      shieldDamage: 0,
      hpDamage: 15,
      remainingShield: 100,
      remainingHp: 85,
      defeated: false,
    });
    expect(scene.getVariable('player_hp')).toBe(85);
    expect(scene.getVariable('player_shield')).toBe(100);
  });

  it('prevents friendly fire while allowing neutral entities to take damage from any team', () => {
    const scene = new Scene();
    const { ctx } = makeContext(scene);

    const ally = scene.add(
      createEntity({
        name: 'Ally',
        tag: 'player',
        components: {
          health: {
            maxHp: 100,
            hp: 100,
            team: 'player',
            invincibleTime: 0,
            destroyOnZero: false,
            showWorldHpBar: false,
          },
        },
      })
    );
    const crate = scene.add(
      createEntity({
        name: 'Crate',
        tag: 'prop',
        components: {
          health: {
            maxHp: 50,
            hp: 50,
            team: 'neutral',
            invincibleTime: 0,
            destroyOnZero: true,
            showWorldHpBar: true,
          },
        },
      })
    );

    const ff = applyDamage(ally, 25, 'player', ctx);
    expect(ff.applied).toBe(false);
    expect(ff.reason).toBe('friendly_fire');
    expect(getComponent<HealthBehavior>(ally, 'health')!.hp).toBe(100);

    const neutralHit = applyDamage(crate, 20, 'neutral', ctx);
    expect(neutralHit.applied).toBe(true);
    expect(neutralHit.remainingHp).toBe(30);
  });

  it('enforces invincibleTime until BehaviorSystem ticks it down', () => {
    const scene = new Scene();
    const { ctx } = makeContext(scene);
    const system = new BehaviorSystem();

    const target = scene.add(
      createEntity({
        name: 'Target',
        tag: 'enemy',
        components: {
          health: {
            maxHp: 100,
            hp: 100,
            team: 'enemy',
            invincibleTime: 0.5,
            destroyOnZero: true,
            showWorldHpBar: true,
          },
        },
      })
    );

    // First frame initializes health from maxHp
    system.update(ctx, 0.016, []);

    const hit1 = applyDamage(target, 20, 'player', ctx);
    expect(hit1.applied).toBe(true);
    expect(hit1.remainingHp).toBe(80);

    const blocked = applyDamage(target, 20, 'player', ctx);
    expect(blocked.applied).toBe(false);
    expect(blocked.reason).toBe('invincible');

    system.update(ctx, 0.3, []);
    expect(applyDamage(target, 20, 'player', ctx).reason).toBe('invincible');

    system.update(ctx, 0.25, []);
    const hit2 = applyDamage(target, 20, 'player', ctx);
    expect(hit2.applied).toBe(true);
    expect(hit2.remainingHp).toBe(60);
  });

  it('executes onZeroEvent tokens (score+, dropWood, var:+=, gameOver) and destroyOnZero', () => {
    const scene = new Scene();
    const { ctx, getHud } = makeContext(scene);

    const crate = scene.add(
      createEntity({
        name: 'WoodCrate',
        tag: 'target',
        components: {
          health: {
            maxHp: 50,
            hp: 50,
            team: 'enemy',
            invincibleTime: 0,
            destroyOnZero: true,
            onZeroEvent: 'score+100,dropWood,var:kills+=1',
            showWorldHpBar: true,
          },
        },
      })
    );

    const res = applyDamage(crate, 50, 'player', ctx);
    expect(res.defeated).toBe(true);
    expect(scene.has(crate.id)).toBe(false);
    expect(getHud().score).toBe(100);
    expect(scene.getVariable('wood')).toBe(20);
    expect(scene.getVariable('kills')).toBe(1);

    const player = scene.add(
      createEntity({
        name: 'Player',
        tag: 'player',
        components: {
          health: {
            maxHp: 100,
            hp: 20,
            team: 'player',
            invincibleTime: 0,
            destroyOnZero: false,
            onZeroEvent: 'gameOver',
            showWorldHpBar: false,
          },
        },
      })
    );

    const fatal = applyDamage(player, 30, 'enemy', ctx);
    expect(fatal.defeated).toBe(true);
    expect(scene.has(player.id)).toBe(true);
    expect(getHud().phase).toBe('gameover');
    expect(getHud().message).toBe('ELIMINATED');
  });

  it('reduces HP on Projectile collision instead of instant-destroying', () => {
    const scene = new Scene();
    const { ctx } = makeContext(scene);
    const system = new BehaviorSystem();

    const target = scene.add(
      createEntity({
        name: 'ArmoredEnemy',
        tag: 'enemy',
        components: {
          health: {
            maxHp: 50,
            hp: 50,
            team: 'enemy',
            invincibleTime: 0,
            destroyOnZero: true,
            showWorldHpBar: true,
          },
        },
      })
    );

    const makeProj = (id: string) =>
      scene.add(
        createEntity({
          id,
          name: 'Bullet',
          tag: 'projectile',
          isTrigger: true,
          components: {
            projectile: {
              lifetime: 2,
              destroyOnHit: true,
              destroyTargetTag: 'enemy',
              score: 150,
              damage: 25,
              attackerTeam: 'player',
            },
          },
        })
      );

    // Initialize Health plugin
    system.update(ctx, 0.016, []);

    const p1 = makeProj('proj_1');
    const col1: CollisionEvent = {
      entityA: p1,
      entityB: target,
      normalX: 0,
      normalY: 0,
      normalZ: 1,
      penetration: 0.1,
      isTrigger: true,
    };
    system.update(ctx, 0.016, [col1]);
    expect(scene.has(p1.id)).toBe(false);
    expect(scene.has(target.id)).toBe(true);
    expect(getComponent<HealthBehavior>(target, 'health')!.hp).toBe(25);
    expect(system.getScore()).toBe(0);

    const p2 = makeProj('proj_2');
    const col2: CollisionEvent = {
      entityA: p2,
      entityB: target,
      normalX: 0,
      normalY: 0,
      normalZ: 1,
      penetration: 0.1,
      isTrigger: true,
    };
    system.update(ctx, 0.016, [col2]);
    expect(scene.has(target.id)).toBe(false);
    expect(system.getScore()).toBe(150);
  });

  it('exposes applyDamage inside ScriptRuntime user scripts', () => {
    const scene = new Scene();
    const { ctx } = makeContext(scene);
    const system = new BehaviorSystem();

    const target = scene.add(
      createEntity({
        id: 'script_target',
        name: 'Target',
        tag: 'enemy',
        components: {
          health: {
            maxHp: 50,
            hp: 50,
            team: 'enemy',
            invincibleTime: 0,
            destroyOnZero: true,
            showWorldHpBar: true,
          },
        },
      })
    );

    scene.add(
      createEntity({
        name: 'Shooter',
        tag: 'player',
        components: {
          script: {
            enabled: true,
            language: 'python',
            code: `def on_start(self, ctx, state):
    t = ctx.scene.get("script_target")
    if t is not None:
        apply_damage(t, 20, "player", ctx)
`,
          },
        },
      })
    );

    system.update(ctx, 0.016, []);
    expect(getComponent<HealthBehavior>(target, 'health')!.hp).toBe(30);
  });

  it('destroys a wooden crate via raycast + applyDamage and awards wood + score', () => {
    const scene = new Scene();
    scene.setVariable('wood', 0);
    scene.add(
      createEntity({
        id: 'sr_crate_2',
        name: 'Wooden Crate',
        tag: 'target',
        transform: { x: -2, y: 1.0, z: 0, width: 2, height: 2, depth: 2 },
        renderable: { type: 'box3d', color: '#b45309' },
        isStatic: true,
        components: {
          health: {
            maxHp: 50,
            hp: 50,
            team: 'neutral',
            invincibleTime: 0,
            destroyOnZero: true,
            onZeroEvent: 'dropWood:20,score+100',
            showWorldHpBar: true,
          },
        },
      })
    );
    const { ctx, getHud } = makeContext(scene);

    const hit1 = raycastScene(scene, { x: -2, y: 1.0, z: 10 }, { x: 0, y: 0, z: -1 });
    expect(hit1).not.toBeNull();
    expect(hit1!.entity.id).toBe('sr_crate_2');

    const r1 = applyDamage(hit1!.entity, 25, 'player', ctx);
    expect(r1.applied).toBe(true);
    expect(r1.remainingHp).toBe(25);
    expect(scene.has('sr_crate_2')).toBe(true);

    const r2 = applyDamage(hit1!.entity, 25, 'player', ctx);
    expect(r2.defeated).toBe(true);
    expect(scene.has('sr_crate_2')).toBe(false);
    expect(scene.getVariable('wood')).toBe(20);
    expect(getHud().score).toBe(100);
  });

  it('initializes health in input_ai so frame-1 onStart edits are preserved and differentiates shield hit sound', () => {
    const scene = new Scene();
    const { ctx } = makeContext(scene);
    const toneSpy = vi.spyOn(ctx.sound, 'playTone');
    const hitSpy = vi.spyOn(ctx.sound, 'playHit');
    const system = new BehaviorSystem();

    const target = scene.add(
      createEntity({
        id: 'direct_hp_target',
        name: 'Target',
        tag: 'enemy',
        components: {
          health: {
            maxHp: 100,
            hp: 100,
            maxShield: 40,
            shield: 40,
            team: 'enemy',
            invincibleTime: 0,
            destroyOnZero: false,
            showWorldHpBar: true,
          },
        },
      })
    );
    scene.add(
      createEntity({
        name: 'DirectSetter',
        tag: 'player',
        components: {
          script: {
            enabled: true,
            language: 'python',
            code: `def on_start(self, ctx, state):
    t = ctx.scene.get("direct_hp_target")
    if t is not None and t.components.health is not None:
        t.components.health.hp = 60
`,
          },
        },
      })
    );

    system.update(ctx, 0.016, []);
    expect(getComponent<HealthBehavior>(target, 'health')!.hp).toBe(60);

    // シールドのみで吸収 -> playTone のみ（playHit は呼ばれない）
    applyDamage(target, 20, 'player', ctx);
    expect(toneSpy).toHaveBeenCalledTimes(1);
    expect(hitSpy).toHaveBeenCalledTimes(0);

    // シールドブレイク -> クラック音 (playTone) + playHit (内部でも playTone を1回呼ぶため計3回)
    applyDamage(target, 30, 'player', ctx);
    expect(toneSpy).toHaveBeenCalledTimes(3);
    expect(hitSpy).toHaveBeenCalledTimes(1);

    // HP のみ -> playHit のみ (内部 playTone が +1 回で計4回)
    applyDamage(target, 10, 'player', ctx);
    expect(toneSpy).toHaveBeenCalledTimes(4);
    expect(hitSpy).toHaveBeenCalledTimes(2);
  });

  it('validates SHOOTING_RANGE_RIFLE_SCRIPT as real CPython 3.14 syntax and compiles cleanly', () => {
    const res = validatePythonSyntax(SHOOTING_RANGE_RIFLE_SCRIPT);
    expect(res.valid).toBe(true);
    expect(res.error).toBeUndefined();

    const scene = new Scene();
    const { ctx } = makeContext(scene);
    const system = new BehaviorSystem();
    const shooter = scene.add(
      createEntity({
        name: 'Shooter',
        tag: 'player',
        components: {
          script: {
            enabled: true,
            language: 'python',
            code: SHOOTING_RANGE_RIFLE_SCRIPT,
          },
        },
      })
    );
    system.update(ctx, 1 / 60, []);
    expect(shooter.components.script.lastError).toBeUndefined();
  });
});
