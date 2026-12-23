import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  BEHAVIOR_PYTHON_EQUIVALENTS,
  ENGINE_CONCEPT_GLOSSARY,
  ONE_LINE_CHALLENGES,
  PHYSICS_FEEL_PRESETS,
  WATER_DEBUG_LAYERS,
  analyzePythonCodeSmells,
  explainPythonError,
  preloadPythonRuntime,
  validatePythonSyntax,
} from '../index';
import { GameEngine } from '../core/Engine';
import { createEntity } from '../core/Entity';
import { SimpleAABBPhysics } from '../physics/SimpleAABBPhysics';
import type { IRenderer } from '../renderer/IRenderer';
import { SandboxGame } from '../../games/SandboxGame';

function createXRayMockRenderer() {
  const recordDebugRay = vi.fn();
  const setXRayEnabled = vi.fn();
  const setDebugCollidersVisible = vi.fn();
  let xray = false;
  let colliders = false;

  const renderer: IRenderer = {
    init: () => {},
    render: () => {},
    resize: () => {},
    setCameraMode: () => {},
    getCameraMode: () => '3d',
    setCameraTarget: () => {},
    setCameraPose: () => {},
    getCameraYaw: () => 0,
    setFpsActive: () => {},
    focusOnEntity: () => {},
    shakeCamera: () => {},
    setBloomEnabled: () => {},
    isBloomEnabled: () => true,
    setDebugCollidersVisible: (v) => {
      colliders = v;
      setDebugCollidersVisible(v);
    },
    isDebugCollidersVisible: () => colliders,
    setXRayEnabled: (v) => {
      xray = v;
      setXRayEnabled(v);
    },
    isXRayEnabled: () => xray,
    recordDebugRay,
    getRenderStats: () => ({ fps: 60, drawCalls: 10, triangles: 120, geometries: 5 }),
    setGizmoMode: () => {},
    getGizmoMode: () => 'translate',
    setSnap: () => {},
    getSnap: () => null,
    attachGizmo: () => {},
    setSelectedEntityId: () => {},
    setSelectedEntityIds: () => {},
    dispose: () => {},
  };

  return { renderer, recordDebugRay, setXRayEnabled, setDebugCollidersVisible };
}

describe('Phase 3 Step 3-1: Time Control, Frame Profiler, and X-Ray', () => {
  it('supports setTimeScale clamping, stepOneFrame pausing & exact 1/60s advance, and profiler updates', () => {
    const { renderer } = createXRayMockRenderer();
    const updateSpy = vi.fn();
    const game = {
      name: 'Step Test',
      init(ctx: Parameters<SandboxGame['init']>[0]) {
        ctx.scene.add(createEntity({ name: 'Mover', isStatic: false, gravityScale: 1 }));
      },
      update(ctx: Parameters<SandboxGame['update']>[0], dt: number) {
        updateSpy(dt);
        const mover = ctx.scene.getAll()[0];
        if (mover) mover.transform.x += 6.0 * dt;
      },
    };

    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer,
      physics: new SimpleAABBPhysics(),
      game,
    });
    engine.setGame(game);

    const profileListener = vi.fn();
    engine.onProfileChange(profileListener);
    expect(profileListener).toHaveBeenCalledTimes(1);

    engine.setTimeScale(0.2);
    expect(engine.getTimeScale()).toBe(0.2);
    engine.setTimeScale(99);
    expect(engine.getTimeScale()).toBe(2.0);
    engine.setTimeScale(0.01);
    expect(engine.getTimeScale()).toBe(0.1);

    engine.play();
    engine.stepOneFrame();
    expect(engine.getSnapshot().isPaused).toBe(true);
    expect(updateSpy).toHaveBeenCalledTimes(1);
    expect(updateSpy).toHaveBeenCalledWith(1 / 60);
    expect(engine.scene.getAll()[0].transform.x).toBeCloseTo(0.1, 4);
    expect(profileListener.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(engine.getFrameProfile().totalMs).toBeGreaterThanOrEqual(0);

    engine.stopPlay();
    engine.dispose();
  });

  it('toggles X-Ray mode and enables collider wireframes alongside debug ray recording', () => {
    const { renderer, setXRayEnabled, setDebugCollidersVisible } = createXRayMockRenderer();
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer,
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
    });

    expect(engine.isXRayEnabled()).toBe(false);
    engine.setXRayEnabled(true);
    expect(engine.isXRayEnabled()).toBe(true);
    expect(setXRayEnabled).toHaveBeenCalledWith(true);
    expect(setDebugCollidersVisible).toHaveBeenCalledWith(true);
    expect(engine.isDebugCollidersVisible()).toBe(true);

    // X-Ray を切ったら、X-Ray が自動で ON にしたコライダー枠も元の OFF へ戻る
    engine.setXRayEnabled(false);
    expect(engine.isXRayEnabled()).toBe(false);
    expect(setXRayEnabled).toHaveBeenCalledWith(false);
    expect(engine.isDebugCollidersVisible()).toBe(false);

    // ユーザーが手動でコライダー枠を ON にしていた場合は X-Ray 終了後も ON を維持する
    engine.setDebugCollidersVisible(true);
    engine.setXRayEnabled(true);
    engine.setXRayEnabled(false);
    expect(engine.isDebugCollidersVisible()).toBe(true);
    engine.dispose();
  });
});

describe('Phase 3 Step 3-2 & 3-3: Teacher Mode, Code Smells, Challenges, Presets & Glossary', () => {
  beforeAll(async () => {
    await preloadPythonRuntime();
  });

  it('explains common Python errors in plain Japanese with line numbers', () => {
    const ind = explainPythonError('IndentationError: expected an indented block (line 3)');
    expect(ind?.errorType).toBe('IndentationError');
    expect(ind?.line).toBe(3);
    expect(ind?.summaryJa).toContain('字下げ');

    const name = explainPythonError("NameError: name 'sped' is not defined (line 5)");
    expect(name?.errorType).toBe('NameError');
    expect(name?.summaryJa).toContain('sped');

    const zero = explainPythonError('ZeroDivisionError: division by zero', 8);
    expect(zero?.errorType).toBe('ZeroDivisionError');
    expect(zero?.line).toBe(8);

    expect(explainPythonError('')).toBeNull();
  });

  it('detects Python code smells (heavy on_update scans, missing dt, legacy camelCase, security)', () => {
    const badCode = `
import js
def on_update(self, ctx, dt, collisions, state):
    objs = ctx.scene.find_by_tag("enemy")
    self.transform.x += 2.0
    ctx.setVariable("x", len(objs))
def onUpdate(self, ctx):
    while True:
        x = 1
`;
    const smells = analyzePythonCodeSmells(badCode);
    expect(smells.some((s) => s.titleJa.includes('ブラウザ内部'))).toBe(true);
    expect(smells.some((s) => s.titleJa.includes('毎フレームの全件検索'))).toBe(true);
    expect(smells.some((s) => s.titleJa.includes('dt を掛けていない'))).toBe(true);
    expect(smells.some((s) => s.titleJa.includes('camelCase'))).toBe(true);
    expect(smells.some((s) => s.titleJa.includes('while True'))).toBe(true);
  });

  it('validates all ONE_LINE_CHALLENGES and BEHAVIOR_PYTHON_EQUIVALENTS with CPython ast.parse', () => {
    expect(ONE_LINE_CHALLENGES).toHaveLength(3);
    for (const ch of ONE_LINE_CHALLENGES) {
      expect(validatePythonSyntax(ch.starterCode).valid, ch.id).toBe(true);
    }
    for (const eq of Object.values(BEHAVIOR_PYTHON_EQUIVALENTS)) {
      expect(validatePythonSyntax(eq.code).valid, eq.key).toBe(true);
    }
  });

  it('exports water debug layers, physics feel presets, and Unity/Unreal glossary', () => {
    expect(WATER_DEBUG_LAYERS.map((l) => l.value)).toEqual([0, 1, 2, 3, 4]);
    expect(PHYSICS_FEEL_PRESETS.map((p) => p.key)).toEqual([
      'rubber',
      'ice',
      'bowling',
      'styrofoam',
    ]);
    expect(ENGINE_CONCEPT_GLOSSARY.length).toBeGreaterThanOrEqual(8);
  });
});
