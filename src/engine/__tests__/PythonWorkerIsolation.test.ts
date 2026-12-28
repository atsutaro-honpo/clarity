import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  BehaviorSystem,
  InputManager,
  ParticleSystem,
  PythonWorkerTimeoutError,
  Scene,
  SimpleAABBPhysics,
  SoundManager,
  WorkerSnapshotTracker,
  applyWorkerScriptResult,
  buildWorkerWorldSnapshot,
  checkWorkerScriptCompatibility,
  createEntity,
  createPyodideWorkerSession,
  diagnosePythonApiUsageAsync,
  diagnoseSceneAsync,
  getComponent,
  getPythonWorkerSnapshot,
  isPythonWorkerPlayModeEnabled,
  preloadPythonRuntime,
  preloadPythonWorker,
  registerPythonWorkerFactory,
  resetPythonWorkerScripts,
  sampleSceneTerrainHeight,
  setPythonWorkerEnabled,
  setPythonWorkerPlayMode,
  stepScriptsInWorkerAsync,
  terminatePythonWorker,
  validatePythonSafetyAsync,
  validatePythonSyntaxAsync,
  type GameContext,
  type PyodideWorkerRuntimeSession,
  type PythonWorkerLike,
  type PythonWorkerRequest,
  type SceneJSON,
  type ScriptBehavior,
} from '../index';
import { createKartGrandPrixScene } from '../../games/KartSampleGame';
import { createMiniBattleRoyaleScene } from '../../games/scenes/BattleRoyaleScene';
import { createNativeBlockaCraftScene } from '../../games/scenes/BlockaCraftScene';

function wrapWorkerSession(session: PyodideWorkerRuntimeSession): PythonWorkerLike {
  const worker: PythonWorkerLike = {
    onmessage: null,
    onerror: null,
    postMessage(msg: unknown) {
      const req = msg as PythonWorkerRequest;
      void session.handleRequest(req).then((resp) => {
        worker.onmessage?.({ data: resp });
      });
    },
    terminate() {
      // keep shared Pyodide session alive for faster repeated tests
    },
  };
  return worker;
}

describe('Pyodide WebWorker isolation layer', () => {
  const sharedSession = createPyodideWorkerSession();

  beforeAll(async () => {
    await sharedSession.handleRequest({ id: 0, type: 'init', indexURL: null });
    await preloadPythonRuntime();
  }, 30_000);

  afterEach(() => {
    setPythonWorkerPlayMode(true);
    setPythonWorkerEnabled(true);
    terminatePythonWorker();
    registerPythonWorkerFactory(null);
  });

  it('enables Play-mode Python Worker isolation by default when a Worker factory is registered', () => {
    expect(isPythonWorkerPlayModeEnabled()).toBe(false);
    registerPythonWorkerFactory(() => wrapWorkerSession(sharedSession));
    expect(isPythonWorkerPlayModeEnabled()).toBe(true);
    setPythonWorkerPlayMode(false);
    expect(isPythonWorkerPlayModeEnabled()).toBe(false);
  });

  it('runs syntax, AST safety, API diagnostics, and diagnoseSceneAsync through the Worker transport', async () => {
    let factoryCalls = 0;
    registerPythonWorkerFactory(() => {
      factoryCalls++;
      return wrapWorkerSession(sharedSession);
    });

    const ready = await preloadPythonWorker();
    expect(ready).toBe(true);
    expect(factoryCalls).toBe(1);
    expect(getPythonWorkerSnapshot().status).toBe('ready');

    const syntaxOk = await validatePythonSyntaxAsync('def on_start(self, ctx, state):\n    pass\n');
    expect(syntaxOk.valid).toBe(true);

    const syntaxBad = await validatePythonSyntaxAsync('def broken(:\n    pass\n');
    expect(syntaxBad.valid).toBe(false);

    const unsafeRes = await validatePythonSafetyAsync('import os\ndef on_start(self, ctx, state):\n    pass\n');
    expect(unsafeRes.safe).toBe(false);
    expect(unsafeRes.issues.some((i) => i.code === 'forbidden_import')).toBe(true);

    const apiDiag = await diagnosePythonApiUsageAsync(
      'def on_update(self, ctx, dt, collisions, state):\n    if ctx.get_hud().phase == "playing":\n        pass\n'
    );
    expect(apiDiag.checkedByAst).toBe(true);
    expect(apiDiag.issues.some((i) => i.code === 'python_dict_attr_access')).toBe(true);

    const scene: SceneJSON = {
      version: 2,
      entities: [
        {
          id: 'w_ground',
          name: 'Ground',
          tag: 'ground',
          transform: {
            x: 0,
            y: -0.5,
            z: 0,
            rotationX: 0,
            rotationY: 0,
            rotationZ: 0,
            scaleX: 1,
            scaleY: 1,
            scaleZ: 1,
            width: 20,
            height: 1,
            depth: 20,
          },
          renderable: { type: 'box3d', color: '#4ade80' },
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 0,
          isStatic: true,
          isTrigger: false,
        },
        {
          id: 'w_player',
          name: 'Player',
          tag: 'player',
          transform: {
            x: 0,
            y: 1,
            z: 0,
            rotationX: 0,
            rotationY: 0,
            rotationZ: 0,
            scaleX: 1,
            scaleY: 1,
            scaleZ: 1,
            width: 1,
            height: 1.8,
            depth: 1,
          },
          renderable: { type: 'box3d', color: '#38bdf8' },
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 1,
          isStatic: false,
          isTrigger: false,
          components: {
            script: {
              enabled: true,
              language: 'python',
              code: 'def on_update(self, ctx, dt, collisions, state):\n    if ctx.get_hud().phase == "playing":\n        pass\n',
            },
          },
        },
      ],
    };

    const diag = await diagnoseSceneAsync(scene, { checkPythonSafety: true });
    expect(diag.valid).toBe(true);
    expect(diag.diagnostics.some((d) => d.code === 'python_dict_attr_access')).toBe(true);
  });

  it('steps Python entity scripts inside Worker and applies mutation deltas back to Scene', async () => {
    registerPythonWorkerFactory(() => wrapWorkerSession(sharedSession));
    await preloadPythonWorker();

    const scene = new Scene();
    const player = scene.add(
      createEntity({
        id: 'worker_hero',
        name: 'WorkerHero',
        tag: 'player',
        transform: { x: 0, y: 1, z: 0, width: 1, height: 1.8, depth: 1 },
      })
    );
    const script: ScriptBehavior = {
      enabled: true,
      language: 'python',
      code: `from clarity import create_entity

def on_start(self, ctx, state):
    state["ticks"] = 0
    ctx.set_variable("worker_booted", True)
    orb = create_entity({"id": "spawned_orb", "name": "Orb", "tag": "fx", "transform": {"x": 2, "y": 2, "z": 0}})
    ctx.scene.add(orb)

def on_update(self, ctx, dt, collisions, state):
    state["ticks"] += 1
    self.transform.x += 1.5
    ctx.set_variable("worker_ticks", state["ticks"])
    ctx.set_hud({"score": state["ticks"] * 10})
    if ctx.input.is_down("KeyW"):
        self.vx = 5.0
`,
    };
    player.components.script = script;

    const input = new InputManager();
    input.setVirtualKey('KeyW', true);
    const sound = new SoundManager();
    sound.setMuted(true);
    const particles = new ParticleSystem();
    let hud = { phase: 'playing' as const, score: 0, timeLeft: 60, message: '' };
    const ctx: GameContext = {
      scene,
      input,
      particles,
      sound,
      setHud: (partial) => {
        hud = { ...hud, ...partial } as typeof hud;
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
    };

    await resetPythonWorkerScripts();
    const scriptMap = new Map<string, ScriptBehavior>([[player.id, script]]);

    // Frame 1
    const snap1 = buildWorkerWorldSnapshot(ctx, 1 / 60, [], [{ entity: player, script }]);
    const res1 = await stepScriptsInWorkerAsync(snap1, { timeoutMs: 2000 });
    applyWorkerScriptResult(ctx, res1, scriptMap);

    expect(scene.getVariable('worker_booted')).toBe(true);
    expect(scene.getVariable('worker_ticks')).toBe(1);
    expect(player.transform.x).toBeCloseTo(1.5, 4);
    expect(player.vx).toBeCloseTo(5.0, 4);
    expect(hud.score).toBe(10);
    expect(scene.has('spawned_orb')).toBe(true);
    expect(script.lastError).toBeUndefined();

    // Frame 2 (verifies persistent Worker `state["ticks"]` across frames)
    const snap2 = buildWorkerWorldSnapshot(ctx, 1 / 60, [], [{ entity: player, script }]);
    const res2 = await stepScriptsInWorkerAsync(snap2, { timeoutMs: 2000 });
    applyWorkerScriptResult(ctx, res2, scriptMap);

    expect(scene.getVariable('worker_ticks')).toBe(2);
    expect(player.transform.x).toBeCloseTo(3.0, 4);
    expect(hud.score).toBe(20);
  });

  it('terminates a hung Worker via watchdog timeout and respawns cleanly on next call', async () => {
    let spawnCount = 0;
    let terminatedCount = 0;

    registerPythonWorkerFactory(() => {
      spawnCount++;
      const currentSpawn = spawnCount;
      const worker: PythonWorkerLike = {
        onmessage: null,
        onerror: null,
        postMessage(msg: unknown) {
          const req = msg as PythonWorkerRequest;
          if (req.type === 'init') {
            setTimeout(() => worker.onmessage?.({ data: { id: req.id, ok: true, data: { ready: true } } }), 5);
            return;
          }
          if (currentSpawn === 1 && req.type === 'validate_syntax') {
            // Simulate hung/infinite loop in Worker #1: never respond!
            return;
          }
          setTimeout(
            () => worker.onmessage?.({ data: { id: req.id, ok: true, data: { valid: true } } }),
            5
          );
        },
        terminate() {
          terminatedCount++;
        },
      };
      return worker;
    });

    await preloadPythonWorker();
    expect(spawnCount).toBe(1);

    await expect(validatePythonSyntaxAsync('while True:\n    pass\n', { timeoutMs: 40 })).rejects.toThrow(
      PythonWorkerTimeoutError
    );
    expect(terminatedCount).toBe(1);
    expect(getPythonWorkerSnapshot().watchdogTerminations).toBeGreaterThanOrEqual(1);

    // Next call must cleanly respawn Worker #2 and succeed
    const recovered = await validatePythonSyntaxAsync('x = 1\n', { timeoutMs: 500 });
    expect(recovered.valid).toBe(true);
    expect(spawnCount).toBe(2);
  });

  it('falls back seamlessly to main-thread Pyodide when Worker is unsupported', async () => {
    registerPythonWorkerFactory(null);
    expect(await preloadPythonWorker()).toBe(false);
    expect(getPythonWorkerSnapshot().status).toBe('unsupported');

    const res = await validatePythonSafetyAsync('import subprocess\n');
    expect(res.safe).toBe(false);
    expect(res.issues.some((i) => i.code === 'forbidden_import')).toBe(true);
  });

  it('classifies Worker script compatibility accurately for hybrid auto-routing', () => {
    const compatOk = checkWorkerScriptCompatibility(`
# SplinePath and get_terrain_height in comments should be ignored
# record_history()
def on_update(self, ctx, dt, collisions, state):
    ray = ctx.get_camera_aim_ray()
    if ray is not None:
        hit = ctx.raycast(ray["origin"], ray["direction"], {"maxDistance": 50})
        if hit is not None:
            apply_damage(hit.entity, 20, "player", ctx)
            ctx.sound.play_spatial_tone(self.transform, hit.entity.transform, {"frequency": 520})
            ctx.load_level("Stage 2")
`);
    expect(compatOk.compatible).toBe(true);
    expect(compatOk.unsupportedApis).toEqual([]);

    const compatFull = checkWorkerScriptCompatibility(`
from clarity import SplinePath
def on_update(self, ctx, dt, collisions, state):
    y = ctx.get_terrain_height(0, 0)
    ctx.record_history()
`);
    expect(compatFull.compatible).toBe(true);
    expect(compatFull.unsupportedApis).toEqual([]);
  });

  it('supports raycast, apply_damage, get_camera_aim_ray, play_spatial_tone, and load_level parity inside Worker', async () => {
    registerPythonWorkerFactory(() => wrapWorkerSession(sharedSession));
    await preloadPythonWorker();

    const scene = new Scene();
    const shooter = scene.add(
      createEntity({
        id: 'w_shooter',
        name: 'Shooter',
        tag: 'player',
        transform: { x: 0, y: 1, z: 0, width: 1, height: 1.8, depth: 1 },
      })
    );
    const enemy = scene.add(
      createEntity({
        id: 'w_enemy',
        name: 'TargetEnemy',
        tag: 'enemy',
        transform: { x: 0, y: 1, z: -10, width: 2, height: 2, depth: 2 },
        components: {
          health: {
            maxHp: 50,
            hp: 50,
            shield: 10,
            team: 'enemy',
            onZeroEvent: 'score+1000',
          },
        },
      })
    );

    const script: ScriptBehavior = {
      enabled: true,
      language: 'python',
      code: `from clarity import apply_damage

def on_update(self, ctx, dt, collisions, state):
    ray = ctx.get_camera_aim_ray()
    if ray is None:
        return
    hit = ctx.raycast(ray["origin"], ray["direction"], {"excludeIds": [self.id], "maxDistance": 50})
    if hit is not None:
        res = apply_damage(hit.entity, 60, "player", ctx)
        ctx.sound.play_spatial_tone(self.transform, hit.entity.transform, {"frequency": 520})
        if res.get("defeated"):
            ctx.load_level("Stage 2")
`,
    };
    shooter.components.script = script;

    const input = new InputManager();
    const sound = new SoundManager();
    sound.setMuted(true);
    let spatialToneCalls = 0;
    const origPlaySpatial = sound.playSpatialTone.bind(sound);
    sound.playSpatialTone = (...args) => {
      spatialToneCalls++;
      return origPlaySpatial(...args);
    };
    const particles = new ParticleSystem();
    const loadedLevels: string[] = [];
    let hud = { phase: 'playing' as const, score: 0, timeLeft: 60, message: '' };
    const ctx: GameContext = {
      scene,
      input,
      particles,
      sound,
      setHud: (partial) => {
        hud = { ...hud, ...partial } as typeof hud;
      },
      getHud: () => ({ ...hud }),
      shakeCamera: () => {},
      setCameraTarget: () => {},
      setCameraMode: () => {},
      getCameraYaw: () => 0,
      getCameraAimRay: () => ({
        origin: { x: 0, y: 1, z: 0 },
        direction: { x: 0, y: 0, z: -1 },
      }),
      getVariable: (name) => scene.getVariable(name),
      setVariable: (name, value) => scene.setVariable(name, value),
      loadLevel: (target) => {
        loadedLevels.push(target);
        return true;
      },
      recordHistory: () => {},
    };

    await resetPythonWorkerScripts();
    const scriptMap = new Map<string, ScriptBehavior>([[shooter.id, script]]);
    const snap = buildWorkerWorldSnapshot(ctx, 1 / 60, [], [{ entity: shooter, script }]);
    const res = await stepScriptsInWorkerAsync(snap, { timeoutMs: 2000 });
    applyWorkerScriptResult(ctx, res, scriptMap);

    const enemyHealth = enemy.components.health as { hp: number; shield?: number };
    expect(script.lastError).toBeUndefined();
    expect(enemyHealth.shield ?? 0).toBe(0);
    expect(enemyHealth.hp).toBe(0);
    expect(hud.score).toBe(1000);
    expect(spatialToneCalls).toBe(1);
    expect(loadedLevels).toEqual(['Stage 2']);
  });

  it('supports get_terrain_height, SplinePath, record_history, and scene.get_children natively inside Worker', async () => {
    registerPythonWorkerFactory(() => wrapWorkerSession(sharedSession));
    await preloadPythonWorker();

    const scene = new Scene();
    scene.add(
      createEntity({
        id: 'w_terrain',
        name: 'Highland',
        tag: 'terrain',
        transform: { x: 0, y: 0, z: 0, width: 120, height: 2, depth: 120 },
        renderable: {
          type: 'terrain3d',
          color: '#4ade80',
          terrain: {
            seed: 42,
            width: 120,
            depth: 120,
            heightScale: 8,
            frequency: 0.04,
            octaves: 3,
            segments: 32,
            flatCenterRadius: 6,
          },
        },
      })
    );
    const parent = scene.add(
      createEntity({
        id: 'w_car',
        name: 'Kart',
        tag: 'player',
        transform: { x: 12, y: 1, z: -18, width: 1.4, height: 1.2, depth: 2.2 },
      })
    );
    scene.add(
      createEntity({
        id: 'w_wheel_fl',
        name: 'WheelFL',
        tag: 'prop',
        parentId: 'w_car',
        transform: { x: -0.7, y: 0.3, z: 0.8, width: 0.4, height: 0.4, depth: 0.4 },
      })
    );

    const script: ScriptBehavior = {
      enabled: true,
      language: 'python',
      code: `from clarity import SplinePath

def on_start(self, ctx, state):
    path = SplinePath(
        [{"x": 0, "y": 0, "z": 0}, {"x": 20, "y": 0, "z": 0}, {"x": 20, "y": 0, "z": 20}, {"x": 0, "y": 0, "z": 20}],
        {"closed": True, "sampleCount": 64},
    )
    mid = path.sample_at(20.0)
    proj = path.project_position(10, 0, 0)
    h_any = ctx.get_terrain_height(12, -18)
    h_id = ctx.get_terrain_height(12, -18, "w_terrain")
    kids = ctx.scene.get_children("w_car")
    ctx.set_variable("worker_terrain_h", h_any)
    ctx.set_variable("worker_terrain_h_id", h_id)
    ctx.set_variable("worker_spline_len", path.total_length)
    ctx.set_variable("worker_spline_x", mid.x)
    ctx.set_variable("worker_proj_s", proj.s)
    ctx.set_variable("worker_children_count", len(kids))
    ctx.record_history()
`,
    };
    parent.components.script = script;

    const input = new InputManager();
    const sound = new SoundManager();
    sound.setMuted(true);
    const particles = new ParticleSystem();
    let historyCalls = 0;
    const hud = { phase: 'playing' as const, score: 0, timeLeft: 60, message: '' };
    const ctx: GameContext = {
      scene,
      input,
      particles,
      sound,
      setHud: () => {},
      getHud: () => ({ ...hud }),
      shakeCamera: () => {},
      setCameraTarget: () => {},
      setCameraMode: () => {},
      getCameraYaw: () => 0,
      getVariable: (name) => scene.getVariable(name),
      setVariable: (name, value) => scene.setVariable(name, value),
      loadLevel: () => false,
      recordHistory: () => {
        historyCalls++;
      },
    };

    await resetPythonWorkerScripts();
    const scriptMap = new Map<string, ScriptBehavior>([[parent.id, script]]);
    const snap = buildWorkerWorldSnapshot(ctx, 1 / 60, [], [{ entity: parent, script }]);
    const res = await stepScriptsInWorkerAsync(snap, { timeoutMs: 2000 });
    applyWorkerScriptResult(ctx, res, scriptMap);

    const expectedSample = sampleSceneTerrainHeight(scene.getAll(), 12, -18);
    expect(script.lastError).toBeUndefined();
    expect(expectedSample).not.toBeNull();
    expect(Number(scene.getVariable('worker_terrain_h'))).toBeCloseTo(expectedSample!.y, 4);
    expect(Number(scene.getVariable('worker_terrain_h_id'))).toBeCloseTo(expectedSample!.y, 4);
    expect(Number(scene.getVariable('worker_spline_len'))).toBeGreaterThan(60);
    expect(Number(scene.getVariable('worker_spline_x'))).toBeGreaterThan(10);
    expect(Number(scene.getVariable('worker_proj_s'))).toBeGreaterThanOrEqual(0);
    expect(scene.getVariable('worker_children_count')).toBe(1);
    expect(historyCalls).toBe(1);
  });

  it('persists cached entity proxies, renderable fields, and component mutations across frames (Kart GP & Battle Royale)', async () => {
    registerPythonWorkerFactory(() => wrapWorkerSession(sharedSession));
    await preloadPythonWorker();

    // 1) Blocka Kart GP: caches kart/box/coin entity references in `state` during on_start
    const kartScene = new Scene();
    kartScene.fromJSON(createKartGrandPrixScene());
    const kartInput = new InputManager();
    const kartSound = new SoundManager();
    kartSound.setMuted(true);
    const kartParticles = new ParticleSystem();
    let kartHud = { phase: 'playing' as const, score: 0, timeLeft: 60, message: '' };
    const kartCtx: GameContext = {
      scene: kartScene,
      input: kartInput,
      particles: kartParticles,
      sound: kartSound,
      setHud: (partial) => {
        kartHud = { ...kartHud, ...partial } as typeof kartHud;
      },
      getHud: () => ({ ...kartHud }),
      shakeCamera: () => {},
      setCameraTarget: () => {},
      setCameraMode: () => {},
      getCameraYaw: () => 0,
      getVariable: (name) => kartScene.getVariable(name),
      setVariable: (name, value) => kartScene.setVariable(name, value),
      loadLevel: () => false,
      recordHistory: () => {},
    };

    const kartTargets = kartScene
      .findByComponent('script')
      .map((entity) => ({ entity, script: getComponent<ScriptBehavior>(entity, 'script')! }));
    const kartScriptMap = new Map(kartTargets.map((t) => [t.entity.id, t.script]));
    const kartTracker = new WorkerSnapshotTracker();
    const playerKart = kartScene.findByTag('player')[0];
    const startX = playerKart.transform.x;
    const startZ = playerKart.transform.z;

    let frame2MutationCount = 0;
    for (let f = 1; f <= 260; f++) {
      kartInput.setVirtualKey('KeyW', true);
      const snap = buildWorkerWorldSnapshot(kartCtx, 1 / 60, [], kartTargets, {
        tracker: kartTracker,
        resetBeforeStep: f === 1,
      });
      const res = await stepScriptsInWorkerAsync(snap, { timeoutMs: 4000 });
      if (f === 2) frame2MutationCount = Object.keys(res.entityUpdates).length;
      applyWorkerScriptResult(kartCtx, res, kartScriptMap);
      kartInput.endFrame();
    }

    expect(kartTargets[0].script.lastError).toBeUndefined();
    expect(frame2MutationCount).toBeGreaterThan(20);
    expect(
      Math.hypot(playerKart.transform.x - startX, playerKart.transform.z - startZ)
    ).toBeGreaterThan(0.2);

    // 2) Mini Battle Royale: Battle Bus flight -> Space drop -> health component mutation sync
    const brScene = new Scene();
    brScene.fromJSON(createMiniBattleRoyaleScene());
    const brPhysics = new SimpleAABBPhysics();
    const brInput = new InputManager();
    const brSound = new SoundManager();
    brSound.setMuted(true);
    const brParticles = new ParticleSystem();
    let brHud = { phase: 'playing' as const, score: 0, timeLeft: 60, message: '' };
    const brCtx: GameContext = {
      scene: brScene,
      input: brInput,
      particles: brParticles,
      sound: brSound,
      setHud: (partial) => {
        brHud = { ...brHud, ...partial } as typeof brHud;
      },
      getHud: () => ({ ...brHud }),
      shakeCamera: () => {},
      setCameraTarget: () => {},
      setCameraMode: () => {},
      getCameraYaw: () => 0,
      getCameraAimRay: () => ({
        origin: { x: 0, y: 2, z: 0 },
        direction: { x: 0, y: 0, z: -1 },
      }),
      getVariable: (name) => brScene.getVariable(name),
      setVariable: (name, value) => brScene.setVariable(name, value),
      loadLevel: () => false,
      recordHistory: () => {},
    };
    const brTargets = brScene
      .findByComponent('script')
      .map((entity) => ({ entity, script: getComponent<ScriptBehavior>(entity, 'script')! }));
    const brScriptMap = new Map(brTargets.map((t) => [t.entity.id, t.script]));
    const brTracker = new WorkerSnapshotTracker();
    const brPlayer = brScene.get('br_player')!;
    const brBus = brScene.get('br_battle_bus')!;

    let busX1 = 0;
    let busX8 = 0;
    for (let f = 1; f <= 35; f++) {
      if (f === 10) brInput.setVirtualKey('Space', true);
      if (f === 11) brInput.setVirtualKey('Space', false);
      const cols = brPhysics.step(brScene, 1 / 60);
      const snap = buildWorkerWorldSnapshot(brCtx, 1 / 60, cols, brTargets, {
        tracker: brTracker,
        resetBeforeStep: f === 1,
      });
      const res = await stepScriptsInWorkerAsync(snap, { timeoutMs: 4000 });
      applyWorkerScriptResult(brCtx, res, brScriptMap);
      if (f === 1) busX1 = brBus.transform.x;
      if (f === 8) busX8 = brBus.transform.x;
      brInput.endFrame();
    }

    expect(brTargets.every((t) => t.script.lastError === undefined)).toBe(true);
    expect(Math.abs(busX8 - busX1)).toBeGreaterThan(0.5);
    expect(brPlayer.transform.y).toBeLessThan(24.5);
  }, 20_000);

  it('uses WorkerSnapshotTracker incremental diffs to keep 7,000+ entity BlockaCraft scenes fast', async () => {
    registerPythonWorkerFactory(() => wrapWorkerSession(sharedSession));
    await preloadPythonWorker();

    const scene = new Scene();
    scene.fromJSON(createNativeBlockaCraftScene());
    const input = new InputManager();
    const sound = new SoundManager();
    sound.setMuted(true);
    const particles = new ParticleSystem();
    const hud = { phase: 'playing' as const, score: 0, timeLeft: 60, message: '' };
    const ctx: GameContext = {
      scene,
      input,
      particles,
      sound,
      setHud: () => {},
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
    const targets = scene
      .findByComponent('script')
      .map((entity) => ({ entity, script: getComponent<ScriptBehavior>(entity, 'script')! }));
    const scriptMap = new Map(targets.map((t) => [t.entity.id, t.script]));
    const tracker = new WorkerSnapshotTracker();

    const snap1 = buildWorkerWorldSnapshot(ctx, 1 / 60, [], targets, {
      tracker,
      resetBeforeStep: true,
    });
    expect(snap1.incremental).toBeFalsy();
    expect(snap1.entities.length).toBeGreaterThan(5000);
    const res1 = await stepScriptsInWorkerAsync(snap1, { timeoutMs: 4000 });
    applyWorkerScriptResult(ctx, res1, scriptMap);

    const snap2 = buildWorkerWorldSnapshot(ctx, 1 / 60, [], targets, { tracker });
    expect(snap2.incremental).toBe(true);
    expect(snap2.entities.length).toBeLessThan(100);
    const res2 = await stepScriptsInWorkerAsync(snap2, { timeoutMs: 1200 });
    applyWorkerScriptResult(ctx, res2, scriptMap);

    expect(targets[0].script.lastError).toBeUndefined();
    expect(res2.durationMs).toBeLessThan(250);
  }, 15_000);

  it('syncs renderable.emissive, components mutations, collision normals, and latched single-frame inputs through BehaviorSystem', async () => {
    // Wrap session with a small async delay so frame 2 occurs while frame 1 is in flight
    registerPythonWorkerFactory(() => {
      const worker: PythonWorkerLike = {
        onmessage: null,
        onerror: null,
        postMessage(msg: unknown) {
          const req = msg as PythonWorkerRequest;
          void sharedSession.handleRequest(req).then((resp) => {
            setTimeout(() => {
              worker.onmessage?.({ data: resp });
            }, 15);
          });
        },
        terminate() {},
      };
      return worker;
    });
    await preloadPythonWorker();

    const scene = new Scene();
    const hero = scene.add(
      createEntity({
        id: 'latch_hero',
        name: 'Hero',
        tag: 'player',
        transform: { x: 0, y: 1, z: 0, width: 1, height: 1, depth: 1 },
        components: {
          health: { hp: 50, maxHp: 100, shield: 10, team: 'player' },
        },
      })
    );
    const script: ScriptBehavior = {
      enabled: true,
      language: 'python',
      code: `def on_update(self, ctx, dt, collisions, state):
    if ctx.input.was_pressed("KeyE"):
        self.components.health.hp = 95
        self.components.health.shield = 50
        self.renderable.emissive = "#facc15"
        self.renderable.emissiveIntensity = 1.5
        self.physicsDirty = True
        ctx.set_variable("latched_e_received", True)
    for ev in collisions:
        ctx.set_variable("col_nx", ev.normalX)
`,
    };
    hero.components.script = script;

    const wall = scene.add(
      createEntity({
        id: 'latch_wall',
        name: 'Wall',
        tag: 'wall',
        isStatic: true,
        transform: { x: 1, y: 1, z: 0, width: 1, height: 1, depth: 1 },
      })
    );

    const behaviors = new BehaviorSystem();
    behaviors.reset();
    const input = new InputManager();
    const sound = new SoundManager();
    sound.setMuted(true);
    const particles = new ParticleSystem();
    const hud = { phase: 'playing' as const, score: 0, timeLeft: 60, message: '' };
    const ctx: GameContext = {
      scene,
      input,
      particles,
      sound,
      setHud: () => {},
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

    // Frame 1: dispatch starts (workerInFlight = true)
    behaviors.update(ctx, 1 / 60, []);
    input.endFrame();

    // Frame 2 (while Frame 1 is STILL in flight!): single-frame KeyE press + collision with normalX
    input.setVirtualKey('KeyE', true);
    behaviors.update(ctx, 1 / 60, [
      {
        entityA: hero,
        entityB: wall,
        normalX: -1,
        normalY: 0,
        normalZ: 0,
        penetration: 0.1,
        isTrigger: false,
      },
    ]);
    input.endFrame();
    input.setVirtualKey('KeyE', false);

    // Wait for Frame 1 to finish, then step Frame 3 (dispatches latched KeyE + collision) and wait for result
    await new Promise((r) => setTimeout(r, 40));
    behaviors.update(ctx, 1 / 60, []);
    input.endFrame();
    await new Promise((r) => setTimeout(r, 40));
    behaviors.update(ctx, 1 / 60, []);

    expect(script.lastError).toBeUndefined();
    expect(scene.getVariable('latched_e_received')).toBe(true);
    expect(scene.getVariable('col_nx')).toBe(-1);
    expect((hero.components.health as { hp: number; shield: number }).hp).toBe(95);
    expect((hero.components.health as { hp: number; shield: number }).shield).toBe(50);
    expect(hero.renderable.emissive).toBe('#facc15');
    expect(hero.renderable.emissiveIntensity).toBeCloseTo(1.5, 4);
  });
});
