import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { SoundManager } from '../audio/SoundManager';
import {
  BehaviorSystem,
  applyDamage,
  computeBuildSnap,
  type BuildGridBehavior,
  type HealthBehavior,
} from '../core/Behaviors';
import { createEntity, getComponent } from '../core/Entity';
import type { GameContext, HudState } from '../core/GameContext';
import { InputManager } from '../core/InputManager';
import { Scene } from '../core/Scene';
import { ParticleSystem } from '../fx/ParticleSystem';
import { raycastScene } from '../physics/Raycast';

function createBuildTestHarness(initialYaw = 0): {
  ctx: GameContext;
  press: (code: string) => void;
  setYaw: (yaw: number) => void;
  setAim: (origin: { x: number; y: number; z: number }, direction: { x: number; y: number; z: number }) => void;
  toneSpy: ReturnType<typeof vi.spyOn>;
} {
  const scene = new Scene();
  const down = new Set<string>();
  const pressed = new Set<string>();
  const released = new Set<string>();
  let cameraYaw = initialYaw;
  let aimRay: { origin: { x: number; y: number; z: number }; direction: { x: number; y: number; z: number } } | null = null;

  const input = {
    isDown: (code: string) => down.has(code),
    isAnyDown: (codes: readonly string[]) => codes.some((c) => down.has(c)),
    wasPressed: (code: string) => pressed.has(code),
    wasAnyPressed: (codes: readonly string[]) => codes.some((c) => pressed.has(c)),
    wasReleased: (code: string) => released.has(code),
    attach: () => {},
    detach: () => {},
    endFrame: () => {
      pressed.clear();
      released.clear();
    },
    reset: () => {
      down.clear();
      pressed.clear();
      released.clear();
    },
  } as unknown as InputManager;

  const sound = new SoundManager();
  sound.setMuted(true);
  const toneSpy = vi.spyOn(sound, 'playTone');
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
    getCameraYaw: () => cameraYaw,
    getCameraAimRay: () => aimRay,
    getVariable: (name) => scene.getVariable(name),
    setVariable: (name, value) => scene.setVariable(name, value),
    loadLevel: () => false,
    recordHistory: () => {},
    raycast: (origin, dir, opts) => raycastScene(scene, origin, dir, opts),
  };

  return {
    ctx,
    press: (code: string) => {
      pressed.add(code);
      down.add(code);
    },
    setYaw: (yaw: number) => {
      cameraYaw = yaw;
    },
    setAim: (origin, direction) => {
      aimRay = { origin, direction };
    },
    toneSpy,
  };
}

describe('BuildGrid behavior (grid snap, ghost state, material cost, shielding)', () => {
  it('snaps wall, floor, and ramp placements accurately including normalized wall edges and 4-way ramp Euler XYZ', () => {
    const floorSnap = computeBuildSnap(
      { x: 5.7, y: 0.0, z: -9.2 },
      0,
      { cellSize: 4, wallHeight: 3, mode: 'floor' }
    );
    expect(floorSnap.gx).toBe(4);
    expect(floorSnap.gy).toBe(0);
    expect(floorSnap.gz).toBe(-8);
    expect(floorSnap.width).toBe(4);
    expect(floorSnap.depth).toBe(4);
    expect(floorSnap.y).toBeCloseTo(0.15, 5);

    // Opposite-side wall queries pointing at the same edge produce the same slotKey
    const wallNorth = computeBuildSnap(
      { x: 0, y: 0, z: 0 },
      0, // facing -Z -> edge at z = -2
      { cellSize: 4, wallHeight: 3, mode: 'wall' }
    );
    const wallSouth = computeBuildSnap(
      { x: 0, y: 0, z: -4 },
      Math.PI, // facing +Z -> edge at z = -2
      { cellSize: 4, wallHeight: 3, mode: 'wall' }
    );
    expect(wallNorth.z).toBeCloseTo(-2, 5);
    expect(wallSouth.z).toBeCloseTo(-2, 5);
    expect(wallNorth.slotKey).toBe(wallSouth.slotKey);

    // Ramp has 3-4-5 slope length and local -Z points upward along every cardinal direction
    for (let step = 0; step < 4; step++) {
      const yaw = step * Math.PI * 0.5;
      const ramp = computeBuildSnap(
        { x: 0, y: 0, z: 0 },
        yaw,
        { cellSize: 4, wallHeight: 3, mode: 'ramp' }
      );
      expect(ramp.depth).toBeCloseTo(5, 5);
      expect(ramp.y).toBeCloseTo(1.5, 5);
      const fwd = new THREE.Vector3(0, 0, -1).applyEuler(
        new THREE.Euler(ramp.rotationX, ramp.rotationY, ramp.rotationZ, 'XYZ')
      );
      expect(fwd.y).toBeCloseTo(3 / 5, 4);
      expect(fwd.x).toBeCloseTo(-Math.sin(yaw) * (4 / 5), 4);
      expect(fwd.z).toBeCloseTo(-Math.cos(yaw) * (4 / 5), 4);
    }
  });

  it('consumes materials, blocks duplicates and insufficient resources, and handles Q/Z/X/C/R keys', () => {
    const { ctx, press, setYaw, toneSpy } = createBuildTestHarness(0);
    const behaviors = new BehaviorSystem();

    ctx.scene.setVariable('wood', 20);
    const player = ctx.scene.add(
      createEntity({
        name: 'Player',
        tag: 'player',
        transform: { x: 0, y: 1, z: 0, width: 1, height: 2, depth: 1 },
        components: {
          buildGrid: {
            enabled: true,
            active: true,
            cellSize: 4,
            wallHeight: 3,
            maxDistance: 8,
            mode: 'wall',
            materialTag: 'wood',
            costVariable: 'wood',
            costAmount: 10,
            buildKey: 'MouseRight',
            rotateKey: 'KeyR',
            toggleKey: 'KeyQ',
            showGridOverlay: true,
          },
        },
      })
    );

    // 1. Place first wall: wood 20 -> 10
    press('MouseRight');
    behaviors.update(ctx, 1 / 60, []);
    ctx.input.endFrame();
    expect(ctx.scene.getVariable('wood')).toBe(10);
    expect(ctx.scene.findByTag('build_piece')).toHaveLength(1);
    const afterFirst = getComponent<BuildGridBehavior>(player, 'buildGrid')!;
    expect(afterFirst.previewReason).toBe('occupied');
    expect(afterFirst.previewValid).toBe(false);

    // 2. Duplicate wall at same slot is blocked and does not consume wood
    press('MouseRight');
    behaviors.update(ctx, 1 / 60, []);
    ctx.input.endFrame();
    expect(ctx.scene.getVariable('wood')).toBe(10);
    expect(ctx.scene.findByTag('build_piece')).toHaveLength(1);

    // 3. Switch to floor (KeyX), place -> wood 10 -> 0
    press('KeyX');
    behaviors.update(ctx, 1 / 60, []);
    ctx.input.endFrame();
    expect(getComponent<BuildGridBehavior>(player, 'buildGrid')!.mode).toBe('floor');

    press('MouseRight');
    behaviors.update(ctx, 1 / 60, []);
    ctx.input.endFrame();
    expect(ctx.scene.getVariable('wood')).toBe(0);
    expect(ctx.scene.findByTag('build_piece')).toHaveLength(2);

    // 4. Switch to ramp (KeyC) & rotate (KeyR): insufficient wood blocks placement with warning sound
    press('KeyC');
    press('KeyR');
    behaviors.update(ctx, 1 / 60, []);
    ctx.input.endFrame();
    const rampState = getComponent<BuildGridBehavior>(player, 'buildGrid')!;
    expect(rampState.mode).toBe('ramp');
    expect(rampState.rotateSteps).toBe(1);
    expect(rampState.previewReason).toBe('insufficient_material');

    toneSpy.mockClear();
    press('MouseRight');
    behaviors.update(ctx, 1 / 60, []);
    ctx.input.endFrame();
    expect(ctx.scene.findByTag('build_piece')).toHaveLength(2);
    expect(toneSpy).toHaveBeenCalledTimes(1);
    expect(String(ctx.scene.getVariable('build_status'))).toContain('資材不足');

    // 5. Toggle build mode off/on with KeyQ
    setYaw(Math.PI * 0.5);
    press('KeyQ');
    behaviors.update(ctx, 1 / 60, []);
    ctx.input.endFrame();
    expect(ctx.scene.getVariable('build_mode')).toBe('combat');
    expect(getComponent<BuildGridBehavior>(player, 'buildGrid')!.previewPlacement).toBeUndefined();

    press('KeyQ');
    behaviors.update(ctx, 1 / 60, []);
    ctx.input.endFrame();
    expect(ctx.scene.getVariable('build_mode')).toBe('ramp');
  });

  it('blocks raycast bullets until destroyed by applyDamage and frees the grid slot', () => {
    const { ctx, press, setAim } = createBuildTestHarness(0);
    const behaviors = new BehaviorSystem();

    ctx.scene.setVariable('wood', 30);
    const player = ctx.scene.add(
      createEntity({
        name: 'Player',
        tag: 'player',
        transform: { x: 0, y: 1, z: 0, width: 1, height: 2, depth: 1 },
        components: {
          buildGrid: {
            enabled: true,
            active: true,
            cellSize: 4,
            wallHeight: 3,
            maxDistance: 8,
            mode: 'wall',
            materialTag: 'wood',
            costVariable: 'wood',
            costAmount: 10,
            buildKey: 'KeyB',
            rotateKey: 'KeyR',
            showGridOverlay: true,
          },
        },
      })
    );

    const enemy = ctx.scene.add(
      createEntity({
        name: 'Enemy',
        tag: 'enemy',
        transform: { x: 0, y: 1.5, z: -14, width: 2, height: 3, depth: 2 },
        components: {
          health: {
            maxHp: 100,
            hp: 100,
            team: 'enemy',
            invincibleTime: 0,
            destroyOnZero: true,
            showWorldHpBar: true,
          },
        },
      })
    );

    setAim({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 });
    press('KeyB');
    behaviors.update(ctx, 1 / 60, []);
    ctx.input.endFrame();

    const wall = ctx.scene.findByTag('build_piece')[0];
    expect(wall).toBeDefined();
    expect(getComponent<HealthBehavior>(wall, 'health')?.maxHp).toBe(150);

    // Raycast from player toward enemy is intercepted by the built wall
    const hitBefore = raycastScene(
      ctx.scene,
      { x: 0, y: 1.5, z: 0 },
      { x: 0, y: 0, z: -1 },
      { excludeIds: [player.id] }
    );
    expect(hitBefore?.entity.id).toBe(wall.id);

    // Destroy the wall via applyDamage (150 HP)
    const dmg = applyDamage(wall, 150, 'player', ctx);
    expect(dmg.defeated).toBe(true);
    expect(ctx.scene.findByTag('build_piece')).toHaveLength(0);

    // Raycast now reaches the enemy, and the slot is free to rebuild
    const hitAfter = raycastScene(
      ctx.scene,
      { x: 0, y: 1.5, z: 0 },
      { x: 0, y: 0, z: -1 },
      { excludeIds: [player.id] }
    );
    expect(hitAfter?.entity.id).toBe(enemy.id);

    behaviors.update(ctx, 1 / 60, []);
    expect(getComponent<BuildGridBehavior>(player, 'buildGrid')!.previewValid).toBe(true);
  });
});
