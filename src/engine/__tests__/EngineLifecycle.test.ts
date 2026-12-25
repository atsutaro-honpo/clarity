import { beforeAll, describe, expect, it, vi } from 'vitest';
import { GameEngine } from '../core/Engine';
import { createDefaultSplineRoadConfig, createEntity } from '../core/Entity';
import { preloadPythonRuntime, ScriptRuntime } from '../core/ScriptRuntime';
import { Scene } from '../core/Scene';
import { SimpleAABBPhysics } from '../physics/SimpleAABBPhysics';
import type { CameraMode, GizmoMode, IRenderer } from '../renderer/IRenderer';
import { computeFocusCameraPosition } from '../renderer/PrimitiveGeometries';
import { SandboxGame } from '../../games/SandboxGame';

function createMockRenderer(): {
  renderer: IRenderer;
  setCameraTarget: ReturnType<typeof vi.fn>;
  setCameraPose: ReturnType<typeof vi.fn>;
  focusOnEntity: ReturnType<typeof vi.fn>;
} {
  let cameraMode: CameraMode = '3d';
  let gizmoMode: GizmoMode = 'translate';
  let bloom = true;

  const setCameraTarget = vi.fn();
  const setCameraPose = vi.fn();
  const focusOnEntity = vi.fn();

  const renderer: IRenderer = {
    init: () => {},
    render: () => {},
    resize: () => {},
    setCameraMode: (mode) => {
      cameraMode = mode;
    },
    getCameraMode: () => cameraMode,
    setCameraTarget,
    setCameraPose,
    getCameraYaw: () => 0,
    setFpsActive: () => {},
    focusOnEntity,
    shakeCamera: () => {},
    setBloomEnabled: (enabled) => {
      bloom = enabled;
    },
    isBloomEnabled: () => bloom,
    setDebugCollidersVisible: () => {},
    isDebugCollidersVisible: () => false,
    getRenderStats: () => ({ fps: 60, drawCalls: 0, triangles: 0, geometries: 0 }),
    setGizmoMode: (mode) => {
      gizmoMode = mode;
    },
    getGizmoMode: () => gizmoMode,
    setSnap: () => {},
    getSnap: () => null,
    attachGizmo: () => {},
    setSelectedEntityId: () => {},
    setSelectedEntityIds: () => {},
    dispose: () => {},
  };

  return { renderer, setCameraTarget, setCameraPose, focusOnEntity };
}

describe('GameEngine lifecycle & notification batching', () => {
  beforeAll(async () => {
    await preloadPythonRuntime();
  });

  it('auto-focuses camera on player entity after importSceneJSON()', () => {
    const { renderer, setCameraTarget } = createMockRenderer();
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer,
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
    });

    const scene = new Scene();
    scene.add(
      createEntity({
        name: 'Player',
        tag: 'player',
        transform: { x: 12, y: 3, z: -24 },
      })
    );

    engine.importSceneJSON(JSON.stringify(scene.toJSON()));
    expect(setCameraTarget).toHaveBeenCalledWith(12, 4.2, -24);
  });

  it('batches variable notifications during play without firing heavy snapshot clones', () => {
    const { renderer } = createMockRenderer();
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer,
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
    });

    const snapListener = vi.fn();
    const varListener = vi.fn();
    engine.onSnapshotChange(snapListener);
    engine.onVariablesChange(varListener);
    snapListener.mockClear();
    varListener.mockClear();

    // Edit mode notifies both snapshot and variable listeners
    engine.setVariable('edit_var', 'ok');
    expect(snapListener).toHaveBeenCalledTimes(1);
    expect(varListener).toHaveBeenCalledTimes(1);
    expect(varListener).toHaveBeenLastCalledWith({ edit_var: 'ok' });

    snapListener.mockClear();
    varListener.mockClear();

    // In play mode variables are flushed in batches without cloning snapshots
    engine.play();
    snapListener.mockClear();
    varListener.mockClear();

    engine.setVariable('kart_lap', 'LAP 2 / 3');
    engine.setVariable('kart_speed', '85 km/h');
    engine.setVariable('kart_rank', '1st / 12');

    expect(snapListener).not.toHaveBeenCalled();
    expect(varListener).not.toHaveBeenCalled();

    engine.flushVariableNotifications();
    expect(snapListener).not.toHaveBeenCalled();
    expect(varListener).toHaveBeenCalledTimes(1);
    expect(varListener).toHaveBeenLastCalledWith({
      edit_var: 'ok',
      kart_lap: 'LAP 2 / 3',
      kart_speed: '85 km/h',
      kart_rank: '1st / 12',
    });

    engine.stopPlay();
    expect(engine.scene.getVariable('kart_lap')).toBeUndefined();
    expect(engine.scene.getVariable('edit_var')).toBe('ok');
  });

  it('resets BGM tempo and camera pose on restartGame() and stopPlay()', () => {
    const { renderer, setCameraPose } = createMockRenderer();
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer,
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
    });

    engine.play();
    engine.sound.setBgmTempo(1.28, 1.15);
    expect(engine.sound.getBgmTempo()).toBeCloseTo(1.28, 4);

    engine.restartGame();
    expect(engine.sound.getBgmTempo()).toBeCloseTo(1.0, 4);
    expect(setCameraPose).toHaveBeenCalledWith(null);

    engine.sound.setBgmTempo(1.2, 1.1);
    engine.stopPlay();
    expect(engine.sound.getBgmTempo()).toBeCloseTo(1.0, 4);
  });

  it('restores pre-play camera via setFpsActive(false) after onRestart() in stopPlay()', () => {
    const callOrder: string[] = [];
    const { renderer } = createMockRenderer();
    renderer.setCameraTarget = vi.fn(() => {
      callOrder.push('setCameraTarget');
    });
    renderer.setFpsActive = vi.fn((active: boolean) => {
      callOrder.push(`setFpsActive:${active}`);
    });
    renderer.setCameraPose = vi.fn((pose) => {
      if (pose === null) {
        callOrder.push('setCameraPose:null');
      }
    });

    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer,
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
    });

    engine.play();
    callOrder.length = 0;

    engine.stopPlay();
    const onRestartCamIdx = callOrder.indexOf('setCameraTarget');
    const restoreFpsIdx = callOrder.indexOf('setFpsActive:false');
    const restorePoseIdx = callOrder.indexOf('setCameraPose:null');
    expect(onRestartCamIdx).toBeGreaterThanOrEqual(0);
    expect(restoreFpsIdx).toBeGreaterThan(onRestartCamIdx);
    expect(restorePoseIdx).toBeGreaterThan(onRestartCamIdx);
  });

  it('supports Undo/Redo across addEntity and updateEntity operations', () => {
    const { renderer } = createMockRenderer();
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer,
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
    });
    engine.setGame(new SandboxGame());
    const initialCount = engine.scene.getAll().length;

    const added = engine.addEntity({
      name: 'UndoBox',
      tag: 'box',
      transform: { x: 1, y: 2, z: 3 },
    });
    expect(engine.scene.getAll()).toHaveLength(initialCount + 1);

    engine.updateEntity(added.id, { transform: { x: 9 } });
    expect(engine.scene.get(added.id)?.transform.x).toBe(9);

    expect(engine.undo()).toBe(true);
    expect(engine.scene.get(added.id)?.transform.x).toBe(1);

    expect(engine.undo()).toBe(true);
    expect(engine.scene.get(added.id)).toBeUndefined();
    expect(engine.scene.getAll()).toHaveLength(initialCount);

    expect(engine.redo()).toBe(true);
    expect(engine.scene.get(added.id)?.transform.x).toBe(1);

    expect(engine.redo()).toBe(true);
    expect(engine.scene.get(added.id)?.transform.x).toBe(9);
  });

  it('manages multi-stage levels independently and switches/deletes cleanly', () => {
    const { renderer } = createMockRenderer();
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer,
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
    });
    engine.setGame(new SandboxGame());
    engine.addEntity({ name: 'Stage1Marker', tag: 's1' });

    const stage2 = engine.addLevel('Stage 2');
    expect(engine.scene.findOneByTag('s1')).toBeUndefined();
    engine.addEntity({ name: 'Stage2Marker', tag: 's2' });

    expect(engine.switchLevel('level_1')).toBe(true);
    expect(engine.scene.findOneByTag('s1')?.name).toBe('Stage1Marker');
    expect(engine.scene.findOneByTag('s2')).toBeUndefined();

    expect(engine.switchLevel(stage2.id)).toBe(true);
    expect(engine.scene.findOneByTag('s2')?.name).toBe('Stage2Marker');

    expect(engine.deleteLevel(stage2.id)).toBe(true);
    expect(engine.getSnapshot().levels).toHaveLength(1);
    expect(engine.scene.findOneByTag('s1')?.name).toBe('Stage1Marker');
  });

  it('handles registerPrefab/spawnPrefab, multi-selection batch ops, and focusEntity', () => {
    const { renderer, focusOnEntity } = createMockRenderer();
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer,
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
    });
    engine.setGame(new SandboxGame());

    const tpl = createEntity({ name: 'Crate', tag: 'crate', renderable: { color: '#f59e0b' } });
    engine.registerPrefab('CratePrefab', tpl);

    const a = engine.spawnPrefab('CratePrefab');
    const b = engine.spawnPrefab('CratePrefab');
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();

    engine.selectEntities([a!.id, b!.id]);
    expect(engine.getSnapshot().selectedEntityIds).toEqual([a!.id, b!.id]);

    const copies = engine.duplicateSelectedEntities();
    expect(copies).toHaveLength(2);
    expect(engine.scene.findByTag('crate')).toHaveLength(4);

    expect(engine.removeSelectedEntities()).toBe(2);
    expect(engine.scene.findByTag('crate')).toHaveLength(2);

    engine.focusEntity(a!.id);
    expect(focusOnEntity).toHaveBeenCalledWith(a!.id);
  });

  it('updates splineRoad3d control points immutably via renderer callback and supports Undo', () => {
    const { renderer } = createMockRenderer();
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer,
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
    });
    (engine as unknown as { bindRendererCallbacks: () => void }).bindRendererCallbacks();

    const road = engine.addEntity({
      name: 'TestRoad',
      tag: 'road',
      renderable: {
        type: 'splineRoad3d',
        color: '#334155',
        splineRoad: createDefaultSplineRoadConfig(0, 0, 0),
      },
      isStatic: true,
    });
    const origPts = road.renderable.splineRoad!.controlPoints;
    const origX = origPts[0].x;

    renderer.onSplinePointDragStart?.(road.id);
    renderer.onSplinePointChange?.({
      entityId: road.id,
      pointIndex: 0,
      x: 12.345,
      y: 3.5,
      z: 40.0,
    });

    const updated = engine.scene.get(road.id)!.renderable.splineRoad!.controlPoints;
    expect(updated).not.toBe(origPts);
    expect(updated[0].x).toBe(12.35);
    expect(updated[0].y).toBe(3.5);
    expect(origPts[0].x).toBe(origX);

    expect(engine.undo()).toBe(true);
    const undone = engine.scene.get(road.id)!.renderable.splineRoad!.controlPoints;
    expect(undone[0].x).toBe(origX);
  });

  it('groups selected entities into an empty node, bulk-updates them, and captures script logs', () => {
    const { renderer } = createMockRenderer();
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer,
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
    });
    engine.setGame(new SandboxGame());

    const a = engine.addEntity({ name: 'PartA', tag: 'prop', transform: { x: 0, y: 0, z: 0 } });
    const b = engine.addEntity({ name: 'PartB', tag: 'prop', transform: { x: 4, y: 2, z: 0 } });

    engine.selectEntities([a.id, b.id]);
    const count = engine.updateEntitiesBulk([a.id, b.id], {
      deltaX: 2,
      tag: 'house',
      color: '#ff0000',
      visible: false,
    });
    expect(count).toBe(2);
    expect(engine.scene.get(a.id)!.transform.x).toBe(2);
    expect(engine.scene.get(b.id)!.transform.x).toBe(6);
    expect(engine.scene.get(a.id)!.tag).toBe('house');
    expect(engine.scene.get(b.id)!.renderable.color).toBe('#ff0000');
    expect(engine.scene.get(a.id)!.renderable.visible).toBe(false);

    // Undo bulk update
    expect(engine.undo()).toBe(true);
    expect(engine.scene.get(a.id)!.transform.x).toBe(0);
    expect(engine.scene.get(a.id)!.tag).toBe('prop');

    // Group selected into empty node at centroid (2, 1, 0)
    engine.selectEntities([a.id, b.id]);
    const group = engine.groupSelectedEntities('MyHouse');
    expect(group).not.toBeNull();
    expect(group!.renderable.type).toBe('empty');
    expect(group!.transform.x).toBe(2);
    expect(group!.transform.y).toBe(1);
    expect(engine.scene.get(a.id)!.parentId).toBe(group!.id);
    expect(engine.scene.get(b.id)!.parentId).toBe(group!.id);

    // Undo group creation
    expect(engine.undo()).toBe(true);
    expect(engine.scene.get(group!.id)).toBeUndefined();
    expect(engine.scene.get(a.id)!.parentId ?? null).toBeNull();

    // ScriptRuntime logs & deduplicated runtime error capture
    const runtime = new ScriptRuntime();
    const scriptEnt = engine.addEntity({ name: 'LoggerBot', tag: 'bot' });
    const scriptData = {
      enabled: true,
      language: 'python' as const,
      code: `def on_start(self, ctx, state):
    log("boot ok")
    warn("careful")

def on_update(self, ctx, dt, collisions, state):
    raise RuntimeError("boom")
`,
    };
    const ctx = {
      scene: engine.scene,
      input: engine.input,
      particles: engine.particles,
      sound: engine.sound,
      setHud: () => {},
      getHud: () => ({ phase: 'playing' as const, score: 0, timeLeft: 0, message: '' }),
      shakeCamera: () => {},
      setCameraTarget: () => {},
      setCameraMode: () => {},
      getCameraYaw: () => 0,
      getVariable: () => undefined,
      setVariable: () => {},
      loadLevel: () => false,
      recordHistory: () => {},
      log: (msg: string, lvl?: 'info' | 'warn' | 'error', src?: string, eid?: string) =>
        engine.appendConsoleLog(msg, lvl, src, eid),
    };
    runtime.stepEntity(scriptEnt, scriptData, ctx, 1 / 60, [], []);
    runtime.stepEntity(scriptEnt, scriptData, ctx, 1 / 60, [], []);

    const logs = engine.getConsoleLogs();
    expect(logs.some((l) => l.level === 'info' && l.message === 'boot ok')).toBe(true);
    expect(logs.some((l) => l.level === 'warn' && l.message === 'careful')).toBe(true);
    // Consecutive identical errors are de-duplicated into one
    const boomLogs = logs.filter((l) => l.level === 'error' && l.message.includes('RuntimeError: boom'));
    expect(boomLogs).toHaveLength(1);
    expect(boomLogs[0].entityId).toBe(scriptEnt.id);

    engine.clearConsoleLogs();
    expect(engine.getConsoleLogs()).toHaveLength(0);
  });

  it('tracks prevCameraTarget and prevCameraPose in render interpolation and resets on stop/restart', () => {
    const renderSpy = vi.fn();
    const { renderer } = createMockRenderer();
    renderer.render = renderSpy;

    let stepCount = 0;
    const game = {
      name: 'Camera Interp Test',
      init(ctx: Parameters<SandboxGame['init']>[0]) {
        ctx.scene.add(
          createEntity({
            name: 'Runner',
            tag: 'player',
            transform: { x: 0, y: 0, z: 0 },
          })
        );
      },
      update(ctx: Parameters<SandboxGame['update']>[0]) {
        stepCount += 1;
        ctx.setCameraTarget(stepCount * 2, 1, -stepCount);
        ctx.setCameraPose?.({
          x: stepCount * 2,
          y: 5,
          z: 10,
          lookAtX: stepCount * 2,
          lookAtY: 1,
          lookAtZ: -stepCount,
          fov: 55 + stepCount,
        });
      },
    };

    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer,
      physics: new SimpleAABBPhysics(),
      fixedTimeStep: 1 / 60,
    });
    engine.setGame(game);

    const originalRaf = globalThis.requestAnimationFrame;
    globalThis.requestAnimationFrame = () => 1;

    try {
      const internal = engine as unknown as {
        running: boolean;
        lastTimestamp: number;
        loop: (ts: number) => void;
      };
      internal.running = true;
      internal.lastTimestamp = 0;

      engine.play();

      // Frame 1 (20ms = 1 fixed step + remainder)
      internal.loop(20);
      expect(stepCount).toBe(1);
      const firstInterp = renderSpy.mock.calls.at(-1)?.[3];
      expect(firstInterp).toBeDefined();
      expect(firstInterp.alpha).toBeGreaterThan(0);
      expect(firstInterp.alpha).toBeLessThan(1);
      expect(firstInterp.prevCameraTarget).toBeNull();
      expect(firstInterp.prevCameraPose).toBeNull();

      // Frame 2 (prev camera snapshot taken before the fixed step)
      internal.loop(40);
      expect(stepCount).toBe(2);
      const secondInterp = renderSpy.mock.calls.at(-1)?.[3];
      expect(secondInterp.prevCameraTarget).toEqual({ x: 2, y: 1, z: -1 });
      expect(secondInterp.prevCameraPose).toMatchObject({
        x: 2,
        y: 5,
        z: 10,
        lookAtX: 2,
        lookAtY: 1,
        lookAtZ: -1,
        fov: 56,
      });

      // restartGame() resets interpolation snapshots
      engine.restartGame();
      renderSpy.mockClear();
      internal.lastTimestamp = 40;
      internal.loop(60);
      expect(stepCount).toBe(3);
      const afterRestartInterp = renderSpy.mock.calls.at(-1)?.[3];
      expect(afterRestartInterp.prevCameraTarget).toBeNull();
      expect(afterRestartInterp.prevCameraPose).toBeNull();

      // In play mode variables are flushed in batches without cloning snapshots
      engine.stopPlay();
      renderSpy.mockClear();
      internal.loop(80);
      expect(renderSpy.mock.calls.at(-1)?.[3]).toBeUndefined();
    } finally {
      globalThis.requestAnimationFrame = originalRaf;
    }
  });

  it('clears profile/console listeners on dispose and detects entity mutations via numeric signature', () => {
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer: createMockRenderer().renderer,
      physics: new SimpleAABBPhysics(),
    });
    const onProfile = vi.fn();
    const onConsole = vi.fn();
    engine.onProfileChange(onProfile);
    engine.onConsoleChange(onConsole);
    onProfile.mockClear();
    onConsole.mockClear();

    const sigOf = (): number =>
      (engine as unknown as { computeEntitySignature: () => number }).computeEntitySignature();

    const s0 = sigOf();
    const ent = engine.addEntity({ name: 'ab', tag: 'c' });
    const s1 = sigOf();
    expect(s1).not.toBe(s0);

    // フィールド境界区切りにより name/tag 境界をずらしても衝突しないこと
    ent.name = 'a';
    ent.tag = 'bc';
    const s2 = sigOf();
    expect(s2).not.toBe(s1);

    engine.dispose();
    // dispose 後はリスナーがすべて解放されているため追加通知が発生しない
    (engine as unknown as { notifyProfile: () => void }).notifyProfile();
    (engine as unknown as { appendConsoleLog: (m: string) => void }).appendConsoleLog('after');
    expect(onProfile).not.toHaveBeenCalled();
    expect(onConsole).not.toHaveBeenCalled();
  });
});

describe('computeFocusCameraPosition', () => {
  const dist = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number =>
    Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

  it('keeps small objects close and giant objects within sky/fog range', () => {
    const t0 = { x: 0, y: 1, z: 0 };
    const small = computeFocusCameraPosition({
      target: t0,
      size: { x: 1, y: 1, z: 1 },
      currentCamPos: { x: 8, y: 7, z: 16 },
    });
    expect(small.distance).toBeGreaterThanOrEqual(4.5);
    expect(small.distance).toBeLessThan(8);

    const track = computeFocusCameraPosition({
      target: { x: 0, y: 5, z: 0 },
      size: { x: 240, y: 20, z: 170 },
      currentCamPos: { x: 8, y: 7, z: 16 },
    });
    expect(track.distance).toBeLessThanOrEqual(145);
    expect(dist(track, { x: 0, y: 5, z: 0 })).toBeLessThanOrEqual(145.01);
    expect(track.y).toBeGreaterThan(5 + 40);

    const ocean = computeFocusCameraPosition({
      target: { x: 0, y: 0, z: 0 },
      size: { x: 220, y: 1, z: 220 },
      currentCamPos: { x: 0, y: 0, z: 0 },
    });
    expect(ocean.distance).toBeLessThanOrEqual(145);
    expect(ocean.y).toBeGreaterThan(40);
  });

  it('places camera above target even when currently below ground', () => {
    const res = computeFocusCameraPosition({
      target: { x: 10, y: 0, z: 10 },
      size: { x: 4, y: 4, z: 4 },
      currentCamPos: { x: 10, y: -30, z: 40 },
    });
    expect(res.y).toBeGreaterThan(0);
  });
});
