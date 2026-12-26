import { beforeAll, describe, expect, it } from 'vitest';
import { ENGINE_AUTHOR, ENGINE_NAME, ENGINE_VERSION } from '../version';
import { SoundManager } from '../audio/SoundManager';
import { BehaviorSystem } from '../core/Behaviors';
import { createEntity } from '../core/Entity';
import type { GameContext, HudState } from '../core/GameContext';
import { InputManager } from '../core/InputManager';
import { basisToEulerXYZ, SplinePath } from '../core/Path';
import { Scene } from '../core/Scene';
import {
  createScriptDebugSession,
  preloadPythonRuntime,
  SCRIPT_TEMPLATES,
  ScriptRuntime,
} from '../core/ScriptRuntime';
import { createUIWidget } from '../core/UIWidget';
import { ParticleSystem } from '../fx/ParticleSystem';
import { stepPhysics } from '../physics/Collision';
import { raycastScene } from '../physics/Raycast';
import type { CameraPose } from '../renderer/IRenderer';
import { sanitizeCameraPose } from '../renderer/ThreeRenderer';
import { BreakoutSampleGame } from '../../games/BreakoutSampleGame';
import { DemoGame } from '../../games/DemoGame';
import { PlatformerGame } from '../../games/PlatformerGame';

function createTestCtx(): {
  ctx: GameContext;
  getHud: () => HudState;
  getLastPose: () => CameraPose | null;
} {
  const scene = new Scene();
  const input = new InputManager();
  const particles = new ParticleSystem();
  const sound = new SoundManager();
  let hud: HudState = { phase: 'title', score: 0, timeLeft: 0, message: '' };
  let lastPose: CameraPose | null = null;

  const ctx: GameContext = {
    scene,
    input,
    particles,
    sound,
    setHud: (partial) => {
      hud = { ...hud, ...partial };
    },
    getHud: () => hud,
    shakeCamera: () => {},
    setCameraTarget: () => {},
    setCameraPose: (pose) => {
      lastPose = pose;
    },
    setCameraMode: () => {},
    getCameraYaw: () => 0,
    getVariable: (name) => scene.getVariable(name),
    setVariable: (name, value) => scene.setVariable(name, value),
    loadLevel: () => false,
    recordHistory: () => {},
    raycast: (origin, dir, opts) => raycastScene(scene, origin, dir, opts),
  };

  return { ctx, getHud: () => hud, getLastPose: () => lastPose };
}

describe('Generic Engine Primitives (Raycast, SplinePath, ScriptRuntime, Behaviors)', () => {
  beforeAll(async () => {
    await preloadPythonRuntime();
  });

  it('raycastScene detects nearest AABB/Sphere and respects filter options', () => {
    const scene = new Scene();
    const nearBox = scene.add(
      createEntity({
        id: 'near_box',
        tag: 'wall',
        transform: { x: 0, y: 0, z: -5, width: 2, height: 2, depth: 2 },
      })
    );
    const triggerZone = scene.add(
      createEntity({
        id: 'trig',
        tag: 'trigger',
        transform: { x: 0, y: 0, z: -3, width: 2, height: 2, depth: 2 },
        isTrigger: true,
      })
    );
    const farSphere = scene.add(
      createEntity({
        id: 'far_sphere',
        tag: 'target',
        transform: { x: 0, y: 0, z: -10, width: 2, height: 2, depth: 2 },
        renderable: { type: 'sphere3d', color: '#facc15' },
        colliderShape: 'sphere',
      })
    );

    const hitAny = raycastScene(scene, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 });
    expect(hitAny?.entity.id).toBe(triggerZone.id);
    expect(hitAny?.distance).toBeCloseTo(2, 2);

    const hitSolid = raycastScene(
      scene,
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: -1 },
      { excludeTriggers: true }
    );
    expect(hitSolid?.entity.id).toBe(nearBox.id);
    expect(hitSolid?.normal.z).toBeCloseTo(1, 2);

    const hitTarget = raycastScene(
      scene,
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: -1 },
      { includeTags: ['target'] }
    );
    expect(hitTarget?.entity.id).toBe(farSphere.id);
    expect(hitTarget?.distance).toBeCloseTo(9, 2);
  });

  it('SplinePath samples, projects positions, and converts basis to Euler XYZ', () => {
    const path = new SplinePath(
      [
        { x: 0, y: 0, z: 10 },
        { x: 10, y: 2, z: 0, bankDeg: 20 },
        { x: 0, y: 0, z: -10 },
        { x: -10, y: 0, z: 0 },
      ],
      { closed: true, segments: 64 }
    );

    expect(path.totalLength).toBeGreaterThan(40);
    const s0 = path.sampleAt(0);
    const proj = path.projectPosition(s0.x, s0.y, s0.z, 0);
    expect(Math.abs(proj.lateral)).toBeLessThan(0.2);

    const euler = basisToEulerXYZ(1, 0, 0, 0, 1, 0, 0, 0, -1);
    expect(euler.rotationX).toBeCloseTo(0, 5);
    expect(euler.rotationY).toBeCloseTo(0, 5);
    expect(euler.rotationZ).toBeCloseTo(0, 5);
  });

  it('runs Custom Script hooks, catches script errors safely, and updates ChaseCamera / PathFollower', () => {
    const { ctx, getLastPose } = createTestCtx();
    const behaviors = new BehaviorSystem();

    const actor = ctx.scene.add(
      createEntity({
        name: 'Actor',
        tag: 'player',
        transform: { x: 0, y: 0, z: 0 },
        components: {
          script: {
            enabled: true,
            language: 'python',
            code: `
def on_start(self, ctx, state):
    state.started = True

def on_update(self, ctx, dt, collisions, state):
    self.vx = 10.0
    ctx.set_variable("scriptRan", bool(state.started))

def on_collide(self, other, ctx, state):
    ctx.set_variable("hitOther", other.name)
`,
          },
          chaseCamera: {
            distance: 8,
            height: 4,
            lookAhead: 6,
            baseFov: 52,
            maxFov: 70,
            stiffness: 12,
          },
        },
      })
    );

    const broken = ctx.scene.add(
      createEntity({
        name: 'Broken',
        components: {
          script: {
            enabled: true,
            language: 'python',
            code: `def on_update(self, ctx, dt, collisions, state):\n    raise RuntimeError("boom")\n`,
          },
        },
      })
    );

    const drone = ctx.scene.add(
      createEntity({
        name: 'Drone',
        isStatic: true,
        components: {
          pathFollower: {
            points: [
              { x: 0, y: 0, z: 0 },
              { x: 10, y: 0, z: 0 },
              { x: 10, y: 0, z: -10 },
            ],
            speed: 8,
            loop: true,
            orientToPath: true,
          },
        },
      })
    );

    const target = ctx.scene.add(
      createEntity({
        name: 'TargetBlock',
        transform: { x: 0.2, y: 0, z: 0 },
        isStatic: true,
      })
    );

    const collisions = stepPhysics(ctx.scene.getAll(), 1 / 60);
    behaviors.update(ctx, 1 / 60, collisions);

    expect(ctx.getVariable('scriptRan')).toBe(true);
    expect(ctx.getVariable('hitOther')).toBe(target.name);
    expect(actor.vx).toBe(10);
    expect(broken.components.script.lastError).toContain('RuntimeError: boom');
    expect(getLastPose()).not.toBeNull();
    expect(drone.transform.x).toBeGreaterThan(0);
  });

  it('runs refactored DemoGame, PlatformerGame, and BreakoutSampleGame cleanly', () => {
    for (const game of [new DemoGame(), new PlatformerGame(), new BreakoutSampleGame()]) {
      const { ctx } = createTestCtx();
      game.init(ctx);
      expect(ctx.scene.getAll().length).toBeGreaterThan(3);

      for (let i = 0; i < 10; i++) {
        const cols = stepPhysics(ctx.scene.getAll(), 1 / 60);
        game.update(ctx, 1 / 60, cols);
      }

      game.onRestart?.(ctx);
      expect(ctx.getHud().score).toBe(0);
    }
  });

  it('supports SoundManager tone/tempo API, SplinePath inside ScriptRuntime, and minimap UIWidget round-trip', () => {
    const sound = new SoundManager();
    expect(() => sound.playTone(440, 880, 0.12, 'triangle', 0.2)).not.toThrow();
    sound.setBgmTempo(1.25, 1.1);
    expect(sound.getBgmTempo()).toBeCloseTo(1.25, 4);
    sound.startBgm('adventure');
    sound.stopBgm();

    const { ctx } = createTestCtx();
    const scriptEntity = ctx.scene.add(
      createEntity({
        name: 'SplineTester',
        components: {
          script: {
            enabled: true,
            language: 'python',
            code: `
def on_start(self, ctx, state):
    sp = SplinePath([
        {"x": 0, "y": 0, "z": 0},
        {"x": 10, "y": 0, "z": 0},
        {"x": 10, "y": 0, "z": 10},
        {"x": 0, "y": 0, "z": 10},
    ], closed=True, segments=64)
    s = sp.sampleAt(sp.totalLength * 0.25)
    euler = basis_to_euler_xyz(s.rx, s.ry, s.rz, s.ux, s.uy, s.uz, -s.tx, -s.ty, -s.tz)
    ctx.set_variable("splineLen", sp.totalLength)
    ctx.set_variable("eulerY", euler.rotation_y)
`,
          },
        },
      })
    );

    const behaviors = new BehaviorSystem();
    behaviors.update(ctx, 1 / 60, []);
    expect(scriptEntity.components.script.lastError).toBeUndefined();
    expect(Number(ctx.getVariable('splineLen'))).toBeGreaterThan(20);
    expect(Number.isFinite(Number(ctx.getVariable('eulerY')))).toBe(true);

    const mini = createUIWidget({
      type: 'minimap',
      label: 'Track',
      trackTag: 'road',
      playerTag: 'player',
      markerTag: 'ai_kart',
      fontSize: 16,
    });
    ctx.scene.addUIWidget(mini);
    const exported = ctx.scene.toJSON();
    const restored = new Scene();
    restored.fromJSON(exported);
    const restoredWidgets = restored.getUIWidgets();
    expect(restoredWidgets).toHaveLength(1);
    expect(restoredWidgets[0].type).toBe('minimap');
    expect(restoredWidgets[0].trackTag).toBe('road');
    expect(restoredWidgets[0].playerTag).toBe('player');
    expect(restoredWidgets[0].markerTag).toBe('ai_kart');
    expect(restoredWidgets[0].fontSize).toBe(16);
  });

  it('bounds ScriptRuntime compiledCache with LRU eviction', () => {
    const { ctx } = createTestCtx();
    const runtime = new ScriptRuntime();
    for (let i = 0; i < 80; i++) {
      const entity = createEntity({
        id: `e_${i}`,
        name: `Script_${i}`,
      });
      runtime.stepEntity(
        entity,
        {
          enabled: true,
          language: 'python',
          code: `def on_start(self, ctx, state):\n    ctx.set_variable("n", ${i})\n`,
        },
        ctx,
        1 / 60,
        [],
        []
      );
    }
    expect(runtime.getCompiledCacheSize()).toBe(64);
    expect(ctx.getVariable('n')).toBe(79);
  });

  it('exports engine brand and semantic version metadata', () => {
    expect(ENGINE_NAME).toBe('Clarity Engine');
    expect(ENGINE_AUTHOR).toBe('atsutaro');
    expect(ENGINE_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('executes Python 3 scripts and supports live ScriptDebugSession stepping', () => {
    // 1. Built-in Python floating template execution
    const pyTpl = SCRIPT_TEMPLATES.find((t) => t.key === 'floating')!;
    const tplSession = createScriptDebugSession({
      code: pyTpl.code,
      entityTemplate: createEntity({ name: 'PyFloatActor', transform: { x: 0, y: 2, z: 0 } }),
    });
    const tplRes = tplSession.step(10, { dt: 1 / 60 });
    expect(tplRes.error).toBeUndefined();
    expect(tplRes.frameCount).toBe(10);
    expect(tplRes.transform.rotationY).toBeGreaterThan(0.2);
    expect((tplRes.state as { t: number }).t).toBeGreaterThan(0.1);

    // 2. Python script (def on_start/on_update, if/elif/else, range, print, math, string protection)
    const pyCode = `
import math

# test script
def on_start(self, ctx, state):
    state.total = 0
    for i in range(4):
        state.total = state.total + i
    print("hello and not changed")

def on_update(self, ctx, dt, collisions, state):
    if ctx.input.is_down("KeyW") and not False:
        self.transform.z = self.transform.z - 6.0 * dt
    elif ctx.input.is_down("KeyS"):
        self.transform.z = self.transform.z + 6.0 * dt
    else:
        self.transform.y = 1.0 + math.sin(0.5)
    if ctx.input.was_pressed("Space"):
        self.vy = 9.0
`;
    const pySession = createScriptDebugSession({
      code: pyCode,
      entityTemplate: createEntity({ name: 'PyActor', transform: { x: 0, y: 0, z: 0 } }),
    });
    const pyStep1 = pySession.step(10, { dt: 1 / 60, pressedKeys: ['KeyW', 'Space'] });
    expect(pyStep1.error).toBeUndefined();
    expect((pyStep1.state as { total: number }).total).toBe(6);
    expect(pyStep1.transform.z).toBeLessThan(-0.5);
    expect(pyStep1.velocity.vy).toBe(9);
    expect(pyStep1.logs[0]?.message).toBe('hello and not changed');

    pySession.reset();
    const pyReset = pySession.step(1, { dt: 1 / 60 });
    expect(pyReset.frameCount).toBe(1);
    expect(pyReset.transform.z).toBe(0);
    expect(pyReset.transform.y).toBeGreaterThan(1.4);

    // 3. Python indentation error line reporting via real CPython ast.parse
    const badPy = createScriptDebugSession({
      code: `def on_update(self):\nprint("oops")`,
    });
    const badRes = badPy.step(1);
    expect(badRes.error).toBeTruthy();
    expect(badRes.errorLine).toBe(2);
  });

  it('sanitizeCameraPose rejects non-finite coordinates, normalizes degenerate up vectors, and clamps fov', () => {
    const valid = sanitizeCameraPose({
      x: 1,
      y: 2,
      z: 3,
      lookAtX: 4,
      lookAtY: 5,
      lookAtZ: 6,
      upX: 0,
      upY: 0,
      upZ: 1,
      fov: 65,
    });
    expect(valid).toEqual({
      x: 1,
      y: 2,
      z: 3,
      lookAtX: 4,
      lookAtY: 5,
      lookAtZ: 6,
      upX: 0,
      upY: 0,
      upZ: 1,
      fov: 65,
    });

    expect(
      sanitizeCameraPose({
        x: Number.NaN,
        y: 0,
        z: 0,
        lookAtX: 0,
        lookAtY: 0,
        lookAtZ: 0,
      })
    ).toBeNull();
    expect(
      sanitizeCameraPose({
        x: 0,
        y: 0,
        z: 0,
        lookAtX: Number.POSITIVE_INFINITY,
        lookAtY: 0,
        lookAtZ: 0,
      })
    ).toBeNull();

    const zeroUp = sanitizeCameraPose({
      x: 0,
      y: 5,
      z: 10,
      lookAtX: 0,
      lookAtY: 0,
      lookAtZ: 0,
      upX: 0,
      upY: 0,
      upZ: 0,
      fov: 200,
    });
    expect(zeroUp?.upX).toBe(0);
    expect(zeroUp?.upY).toBe(1);
    expect(zeroUp?.upZ).toBe(0);
    expect(zeroUp?.fov).toBe(120);

    const nanUpLowFov = sanitizeCameraPose({
      x: 0,
      y: 5,
      z: 10,
      lookAtX: 0,
      lookAtY: 0,
      lookAtZ: 0,
      upX: Number.NaN,
      upY: 1,
      upZ: 0,
      fov: 2,
    });
    expect(nanUpLowFov?.upY).toBe(1);
    expect(nanUpLowFov?.fov).toBe(10);

    const nanFov = sanitizeCameraPose({
      x: 0,
      y: 5,
      z: 10,
      lookAtX: 0,
      lookAtY: 0,
      lookAtZ: 0,
      fov: Number.NaN,
    });
    expect(nanFov?.fov).toBeUndefined();
  });
});
