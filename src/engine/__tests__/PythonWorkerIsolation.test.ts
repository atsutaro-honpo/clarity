import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  InputManager,
  ParticleSystem,
  PythonWorkerTimeoutError,
  Scene,
  SoundManager,
  applyWorkerScriptResult,
  buildWorkerWorldSnapshot,
  checkWorkerScriptCompatibility,
  createEntity,
  createPyodideWorkerSession,
  diagnosePythonApiUsageAsync,
  diagnoseSceneAsync,
  getPythonWorkerSnapshot,
  preloadPythonRuntime,
  preloadPythonWorker,
  registerPythonWorkerFactory,
  resetPythonWorkerScripts,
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
    setPythonWorkerPlayMode(false);
    setPythonWorkerEnabled(true);
    terminatePythonWorker();
    registerPythonWorkerFactory(null);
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

    const compatNo = checkWorkerScriptCompatibility(`
from clarity import SplinePath
def on_update(self, ctx, dt, collisions, state):
    y = ctx.get_terrain_height(0, 0)
    ctx.record_history()
`);
    expect(compatNo.compatible).toBe(false);
    expect(compatNo.unsupportedApis).toEqual(['SplinePath', 'get_terrain_height', 'record_history']);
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
});
