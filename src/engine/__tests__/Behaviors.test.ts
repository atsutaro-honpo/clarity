import { describe, expect, it } from 'vitest';
import { SoundManager } from '../audio/SoundManager';
import { BehaviorSystem, createDefaultBehavior } from '../core/Behaviors';
import { createEntity } from '../core/Entity';
import type { GameContext, HudState } from '../core/GameContext';
import { InputManager } from '../core/InputManager';
import { Scene } from '../core/Scene';
import { ParticleSystem } from '../fx/ParticleSystem';
import { stepPhysics } from '../physics/Collision';

function createMockContext(scene: Scene): { ctx: GameContext; hud: HudState } {
  const hud: HudState = {
    phase: 'playing',
    score: 0,
    timeLeft: 0,
    message: '',
  };

  const ctx: GameContext = {
    scene,
    input: new InputManager(),
    particles: new ParticleSystem(),
    sound: new SoundManager(),
    setHud: (partial) => Object.assign(hud, partial),
    getHud: () => ({ ...hud }),
    shakeCamera: () => {},
    setCameraTarget: () => {},
    setCameraMode: () => {},
    getCameraYaw: () => 0,
    getVariable: (name) => scene.getVariable(name),
    setVariable: (name, value) => scene.setVariable(name, value),
    loadLevel: () => false,
    recordHistory: () => {},
  };

  return { ctx, hud };
}

describe('BehaviorSystem', () => {
  it('collects collectible items, launches player on jumpPad, and triggers goal clear', () => {
    const scene = new Scene();
    const { ctx, hud } = createMockContext(scene);
    const behaviors = new BehaviorSystem();

    const player = scene.add(
      createEntity({
        name: 'Player',
        transform: { x: 0, y: 0, z: 0 },
        components: { playerControl: createDefaultBehavior('playerControl') },
      })
    );
    const coin = scene.add(
      createEntity({
        name: 'Coin',
        transform: { x: 0.2, y: 0, z: 0 },
        isStatic: true,
        isTrigger: true,
        components: { collectible: { score: 150, destroyOnCollect: true } },
      })
    );
    scene.add(
      createEntity({
        name: 'Pad',
        transform: { x: 0, y: 0.1, z: 0 },
        isStatic: true,
        isTrigger: true,
        components: { jumpPad: { bounceForce: 18 } },
      })
    );

    const collisions = stepPhysics(scene.getAll(), 1 / 60, 0);
    behaviors.update(ctx, 1 / 60, collisions);

    expect(scene.has(coin.id)).toBe(false);
    expect(behaviors.getScore()).toBe(150);
    expect(player.vy).toBe(18);
    expect(hud.score).toBe(150);

    // Now place a Goal overlapping the player
    scene.add(
      createEntity({
        name: 'Goal',
        transform: { x: player.transform.x, y: player.transform.y, z: 0 },
        isStatic: true,
        isTrigger: true,
        components: { goal: { requireAllCollectibles: true, bonusScore: 500 } },
      })
    );
    const goalCols = stepPhysics(scene.getAll(), 1 / 60, 0);
    behaviors.update(ctx, 1 / 60, goalCols);

    expect(hud.phase).toBe('clear');
    expect(hud.score).toBe(650);
  });

  it('executes TriggerAction to move a named target entity when player touches switch', () => {
    const scene = new Scene();
    const { ctx } = createMockContext(scene);
    const behaviors = new BehaviorSystem();

    scene.add(
      createEntity({
        name: 'Player',
        transform: { x: 0, y: 0, z: 0 },
        components: { playerControl: createDefaultBehavior('playerControl') },
      })
    );
    const door = scene.add(
      createEntity({
        name: 'Door',
        transform: { x: 5, y: 0, z: 0 },
        isStatic: true,
      })
    );
    scene.add(
      createEntity({
        name: 'Switch',
        transform: { x: 0, y: 0, z: 0 },
        isStatic: true,
        isTrigger: true,
        components: {
          triggerAction: {
            targetName: 'Door',
            action: 'moveUp',
            amount: 4,
            once: true,
          },
        },
      })
    );

    const cols = stepPhysics(scene.getAll(), 1 / 60, 0);
    behaviors.update(ctx, 1 / 60, cols);

    expect(door.transform.y).toBe(4);
  });

  it('destroys enemy when projectile hits matching destroyTargetTag and expires after lifetime', () => {
    const scene = new Scene();
    const { ctx } = createMockContext(scene);
    const behaviors = new BehaviorSystem();

    const enemy = scene.add(
      createEntity({
        name: 'Slime',
        tag: 'enemy',
        transform: { x: 0.2, y: 0, z: 0 },
      })
    );
    const bullet = scene.add(
      createEntity({
        name: 'Bullet',
        tag: 'projectile',
        transform: { x: 0, y: 0, z: 0 },
        isTrigger: true,
        components: {
          projectile: {
            lifetime: 1.0,
            destroyOnHit: true,
            destroyTargetTag: 'enemy',
            score: 200,
          },
        },
      })
    );

    const cols = stepPhysics(scene.getAll(), 1 / 60, 0);
    behaviors.update(ctx, 1 / 60, cols);

    expect(scene.has(enemy.id)).toBe(false);
    expect(scene.has(bullet.id)).toBe(false);
    expect(behaviors.getScore()).toBe(200);
  });

  it('moves enemy toward player with Chase AI within detectRange', () => {
    const scene = new Scene();
    const { ctx } = createMockContext(scene);
    const behaviors = new BehaviorSystem();

    scene.add(
      createEntity({
        name: 'Player',
        tag: 'player',
        transform: { x: 5, y: 0, z: 0 },
        components: { playerControl: createDefaultBehavior('playerControl') },
      })
    );
    const ghost = scene.add(
      createEntity({
        name: 'Ghost',
        tag: 'enemy',
        transform: { x: 0, y: 0, z: 0 },
        components: {
          chase: { targetTag: 'player', detectRange: 10, stopDistance: 0.5, speed: 4, chase3D: true },
        },
      })
    );

    behaviors.update(ctx, 1 / 60, []);
    expect(ghost.vx).toBeCloseTo(4, 3);
  });

  it('evaluates Mini-Blueprint IF conditions, mutates variables, and runs delayed actions', () => {
    const scene = new Scene();
    scene.setVariable('keys', 2);
    const { ctx } = createMockContext(scene);
    const behaviors = new BehaviorSystem();

    scene.add(
      createEntity({
        name: 'Player',
        tag: 'player',
        transform: { x: 0, y: 0, z: 0 },
        components: { playerControl: createDefaultBehavior('playerControl') },
      })
    );
    const door = scene.add(
      createEntity({
        name: 'BossDoor',
        transform: { x: 8, y: 0, z: 0 },
        isStatic: true,
      })
    );
    scene.add(
      createEntity({
        name: 'Seal',
        transform: { x: 0, y: 0, z: 0 },
        isStatic: true,
        isTrigger: true,
        components: {
          blueprint: {
            rules: [
              {
                id: 'r1',
                event: 'onTouchPlayer',
                once: true,
                condition: { variable: 'keys', operator: '>=', value: 3 },
                actions: [{ type: 'moveTarget', targetName: 'BossDoor', amount: 5, delay: 0.2 }],
              },
            ],
          },
        },
      })
    );

    // keys=2 なので条件未達（扉は動かない）
    let cols = stepPhysics(scene.getAll(), 1 / 60, 0);
    behaviors.update(ctx, 1 / 60, cols);
    expect(door.transform.y).toBe(0);

    // keys=3 にすると条件成立し、0.2 秒後に扉が上がる
    scene.setVariable('keys', 3);
    cols = stepPhysics(scene.getAll(), 1 / 60, 0);
    behaviors.update(ctx, 0.05, cols);
    expect(door.transform.y).toBe(0);

    behaviors.update(ctx, 0.25, []);
    expect(door.transform.y).toBe(5);
  });

  it('triggers ctx.loadLevel when player touches Goal with nextLevel configured', () => {
    const scene = new Scene();
    let loadedTarget = '';
    const { ctx } = createMockContext(scene);
    ctx.loadLevel = (nameOrId) => {
      loadedTarget = nameOrId;
      return true;
    };

    const behaviors = new BehaviorSystem();
    scene.add(
      createEntity({
        name: 'Player',
        transform: { x: 0, y: 0, z: 0 },
        components: { playerControl: createDefaultBehavior('playerControl') },
      })
    );
    scene.add(
      createEntity({
        name: 'Portal',
        transform: { x: 0, y: 0, z: 0 },
        isStatic: true,
        isTrigger: true,
        components: {
          goal: { requireAllCollectibles: false, bonusScore: 100, nextLevel: 'Stage 2' },
        },
      })
    );

    const cols = stepPhysics(scene.getAll(), 1 / 60, 0);
    behaviors.update(ctx, 1 / 60, cols);

    expect(loadedTarget).toBe('Stage 2');
  });

  it('rotates entity with LookAt AI and emits particles with ParticleEmitter', () => {
    const scene = new Scene();
    const { ctx } = createMockContext(scene);
    const behaviors = new BehaviorSystem();

    scene.add(
      createEntity({
        name: 'Player',
        tag: 'player',
        transform: { x: 10, y: 0, z: 0 },
      })
    );
    const turret = scene.add(
      createEntity({
        name: 'Turret',
        transform: { x: 0, y: 0, z: 0 },
        components: {
          lookAt: { targetTag: 'player', speed: 60, lockPitch: true },
          particleEmitter: {
            color: '#fb923c',
            rate: 60,
            speed: 3,
            size: 0.2,
            life: 0.5,
            spreadZ: 1,
            active: true,
          },
        },
      })
    );

    behaviors.update(ctx, 1 / 60, []);

    expect(turret.transform.rotationY).toBeCloseTo(Math.PI / 2, 2);
    expect(ctx.particles.getParticles().length).toBeGreaterThan(0);
  });

  it('carries dynamic passenger standing on top of a static patrolling platform', () => {
    const scene = new Scene();
    const { ctx } = createMockContext(scene);
    const behaviors = new BehaviorSystem();

    const platform = scene.add(
      createEntity({
        name: 'MovingBridge',
        transform: { x: 0, y: 0, z: 0, width: 4, height: 1, depth: 4 },
        isStatic: true,
        components: {
          patrol: { axis: 'x', range: 5, speed: 6, dir: 1 },
        },
      })
    );
    const rider = scene.add(
      createEntity({
        name: 'Rider',
        transform: { x: 0, y: 1.0, z: 0, width: 1, height: 1, depth: 1 },
        isStatic: false,
      })
    );

    behaviors.update(ctx, 0.1, []);

    expect(platform.transform.x).toBeCloseTo(0.6, 3);
    expect(rider.transform.x).toBeCloseTo(0.6, 3);
  });

  it('moves 3d playerControl relative to camera yaw with arrow keys and normalizes diagonals', () => {
    const scene = new Scene();
    const { ctx } = createMockContext(scene);
    const behaviors = new BehaviorSystem();

    let camYaw = 0;
    ctx.getCameraYaw = () => camYaw;

    const player = scene.add(
      createEntity({
        name: 'Hero3D',
        tag: 'player',
        transform: { x: 0, y: 1, z: 0 },
        components: {
          playerControl: { mode: '3d', moveSpeed: 10, jumpForce: 12, flyMode: false },
        },
      })
    );
    player.grounded = true;

    // yaw = 0 (camera looking toward -Z): ArrowUp moves -Z, ArrowRight moves +X, does not jump
    ctx.input.setVirtualKey('ArrowUp', true);
    behaviors.update(ctx, 1 / 60, []);
    expect(player.vx).toBeCloseTo(0, 5);
    expect(player.vz).toBeCloseTo(-10, 5);
    expect(player.vy).toBe(0);

    // Diagonal ArrowUp + ArrowRight normalized to speed 10
    ctx.input.setVirtualKey('ArrowRight', true);
    behaviors.update(ctx, 1 / 60, []);
    expect(Math.hypot(player.vx, player.vz)).toBeCloseTo(10, 4);
    expect(player.vx).toBeGreaterThan(0);
    expect(player.vz).toBeLessThan(0);
    ctx.input.setVirtualKey('ArrowRight', false);

    // yaw = +PI/2 (camera looking toward -X): ArrowUp moves -X, ArrowRight moves -Z
    camYaw = Math.PI / 2;
    behaviors.update(ctx, 1 / 60, []);
    expect(player.vx).toBeCloseTo(-10, 5);
    expect(player.vz).toBeCloseTo(0, 5);

    ctx.input.setVirtualKey('ArrowUp', false);
    ctx.input.setVirtualKey('ArrowRight', true);
    behaviors.update(ctx, 1 / 60, []);
    expect(player.vx).toBeCloseTo(0, 5);
    expect(player.vz).toBeCloseTo(-10, 5);

    // yaw = PI (camera looking toward +Z): ArrowUp moves +Z, ArrowDown moves -Z
    camYaw = Math.PI;
    ctx.input.setVirtualKey('ArrowRight', false);
    ctx.input.setVirtualKey('ArrowUp', true);
    behaviors.update(ctx, 1 / 60, []);
    expect(player.vx).toBeCloseTo(0, 5);
    expect(player.vz).toBeCloseTo(10, 5);

    ctx.input.setVirtualKey('ArrowUp', false);
    ctx.input.setVirtualKey('ArrowDown', true);
    behaviors.update(ctx, 1 / 60, []);
    expect(player.vx).toBeCloseTo(0, 5);
    expect(player.vz).toBeCloseTo(-10, 5);
  });
});
