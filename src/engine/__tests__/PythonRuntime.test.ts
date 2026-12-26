import { beforeAll, describe, expect, it } from 'vitest';
import { SoundManager } from '../audio/SoundManager';
import { BehaviorSystem } from '../core/Behaviors';
import { createEntity, getComponent } from '../core/Entity';
import type { HealthBehavior } from '../core/behaviors/health';
import type { GameContext, HudState } from '../core/GameContext';
import { InputManager } from '../core/InputManager';
import { Scene } from '../core/Scene';
import {
  createScriptDebugSession,
  isPythonRuntimeReady,
  MAX_PYTHON_LOOP_ITERATIONS,
  preloadPythonRuntime,
  SCRIPT_TEMPLATES,
  ScriptRuntime,
  validatePythonSyntax,
  type ScriptBehavior,
} from '../core/ScriptRuntime';
import { explainPythonError } from '../core/pythonCoach';
import { ParticleSystem } from '../fx/ParticleSystem';
import { raycastScene } from '../physics/Raycast';
import { BreakoutSampleGame } from '../../games/BreakoutSampleGame';
import { createKartGrandPrixScene } from '../../games/KartSampleGame';
import { SHOOTING_RANGE_RIFLE_SCRIPT } from '../../games/TutorialScenes';

function createPythonTestCtx(): {
  ctx: GameContext;
  logs: Array<{ level: string; message: string }>;
} {
  const scene = new Scene();
  const input = new InputManager();
  const particles = new ParticleSystem();
  const sound = new SoundManager();
  sound.setMuted(true);
  let hud: HudState = { phase: 'playing', score: 0, timeLeft: 0, message: '' };
  const logs: Array<{ level: string; message: string }> = [];

  const ctx: GameContext = {
    scene,
    input,
    particles,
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
    getCameraAimRay: () => ({
      origin: { x: 0, y: 1, z: 5 },
      direction: { x: 0, y: 0, z: -1 },
    }),
    getVariable: (name) => scene.getVariable(name),
    setVariable: (name, value) => scene.setVariable(name, value),
    loadLevel: () => false,
    recordHistory: () => {},
    raycast: (origin, dir, opts) => raycastScene(scene, origin, dir, opts),
    log: (message, level = 'info') => {
      logs.push({ level, message });
    },
  };

  return { ctx, logs };
}

describe('PythonRuntime (CPython 3.14 via Pyodide)', () => {
  beforeAll(async () => {
    await preloadPythonRuntime();
  });

  it('loads real CPython runtime and validates all built-in templates and game scripts', () => {
    expect(isPythonRuntimeReady()).toBe(true);

    for (const tpl of SCRIPT_TEMPLATES) {
      const check = validatePythonSyntax(tpl.code);
      expect(check.valid, `template ${tpl.key}: ${check.error}`).toBe(true);
    }

    expect(validatePythonSyntax(SHOOTING_RANGE_RIFLE_SCRIPT).valid).toBe(true);

    const kartScene = createKartGrandPrixScene();
    const kartController = kartScene.entities.find((e) => e.name === 'KartRaceController');
    const kartScript = kartController?.components?.script as
      | { code?: string; language?: string }
      | undefined;
    expect(kartScript?.language).toBe('python');
    expect(validatePythonSyntax(kartScript?.code ?? '').valid).toBe(true);

    const { ctx } = createPythonTestCtx();
    new BreakoutSampleGame().init(ctx);
    for (const e of ctx.scene.findByComponent('script')) {
      const s = e.components.script as { code: string; language?: string };
      expect(s.language).toBe('python');
      expect(validatePythonSyntax(s.code).valid, `breakout ${e.name}`).toBe(true);
    }
  });

  it('supports spec-compliant Python 3.14 syntax, OOP, pattern matching, generators, and stdlib', () => {
    const { ctx, logs } = createPythonTestCtx();
    const runtime = new ScriptRuntime();
    const actor = ctx.scene.add(createEntity({ name: 'SpecTester', tag: 'player' }));

    const code = `
import math
import json
import random
from collections import Counter
from dataclasses import dataclass

@dataclass
class Stats:
    hp: int
    label: str

class Base:
    def kind(self):
        return "base"

class Hero(Base):
    def __init__(self, stats):
        self.stats = stats
    def kind(self):
        return f"{super().kind()}->{self.stats.label}"

def gen_squares(n):
    for i in range(n):
        yield i * i

class DummyCtx:
    def __enter__(self):
        return 10
    def __exit__(self, exc_type, exc, tb):
        return False

def classify(v):
    match v:
        case 0:
            return "zero"
        case {"cmd": cmd, "n": n} if n > 1:
            return f"{cmd}:{n}"
        case _:
            return "other"

def make_counter():
    c = 0
    def inc(*args, step=1, **kwargs):
        nonlocal c
        c += sum(args) + step + kwargs.get("bonus", 0)
        return c
    return inc

def on_start(self, ctx, state):
    hero = Hero(Stats(100, "knight"))
    squares = list(gen_squares(5))
    evens = [x for x in squares if x % 2 == 0]
    rev = squares[::-1]
    d = {k: v for k, v in [("a", 1), ("b", 2)]}
    s = {1, 2, 2, 3}
    inc = make_counter()
    count_val = inc(2, 3, step=4, bonus=1)

    with DummyCtx() as base_val:
        total = base_val + (7 // 2) + (2 ** 3)

    random.seed(42)
    rnd = random.randint(1, 10)
    freq = Counter("ababa")

    caught = False
    try:
        raise ValueError("expected")
    except ValueError as e:
        caught = str(e) == "expected"
    finally:
        fin_ok = True

    summary = {
        "kind": hero.kind(),
        "evens": evens,
        "last": rev[0],
        "dict_b": d["b"],
        "set_len": len(s),
        "count_val": count_val,
        "total": total,
        "truthy_empty_list": bool([]),
        "truthy_empty_dict": bool({}),
        "match_res": classify({"cmd": "jump", "n": 3}),
        "pi_floor": math.floor(math.pi),
        "counter_a": freq["a"],
        "rnd_ok": 1 <= rnd <= 10,
        "caught": caught,
        "fin_ok": fin_ok,
    }
    encoded = json.dumps(summary)
    ctx.set_variable("py_summary", encoded)
    print("spec ok", total)
`;

    runtime.stepEntity(actor, { enabled: true, language: 'python', code }, ctx, 1 / 60, [], []);
    const parsed = JSON.parse(String(ctx.getVariable('py_summary')));
    expect(parsed).toEqual({
      kind: 'base->knight',
      evens: [0, 4, 16],
      last: 16,
      dict_b: 2,
      set_len: 3,
      count_val: 10,
      total: 21,
      truthy_empty_list: false,
      truthy_empty_dict: false,
      match_res: 'jump:3',
      pi_floor: 3,
      counter_a: 3,
      rnd_ok: true,
      caught: true,
      fin_ok: true,
    });
    expect(logs.some((l) => l.message === 'spec ok 21')).toBe(true);
  });

  it('exposes clarity virtual module, create_entity, apply_damage, raycast, and get_camera_aim_ray', () => {
    const { ctx } = createPythonTestCtx();
    const behaviors = new BehaviorSystem();

    const target = ctx.scene.add(
      createEntity({
        id: 'py_target',
        name: 'EnemyTarget',
        tag: 'enemy',
        transform: { x: 0, y: 1, z: -4, width: 2, height: 2, depth: 2 },
        components: {
          health: {
            maxHp: 100,
            hp: 100,
            team: 'enemy',
            invincibleTime: 0,
            destroyOnZero: false,
            showWorldHpBar: true,
          },
        },
      })
    );

    const scriptEntity = ctx.scene.add(
      createEntity({
        name: 'ClarityApiUser',
        tag: 'player',
        components: {
          script: {
            enabled: true,
            language: 'python',
            code: `
from clarity import apply_damage, basis_to_euler_xyz, create_entity, SplinePath

def on_start(self, ctx, state):
    ray = ctx.get_camera_aim_ray()
    hit = ctx.raycast(ray["origin"], ray["direction"], {"maxDistance": 20.0, "excludeIds": [self.id]})
    if hit is not None:
        dmg = apply_damage(hit.entity, 35, "player", ctx)
        ctx.set_variable("py_remaining_hp", dmg["remainingHp"])
        ctx.set_variable("py_hit_id", hit.entity.id)

    spawned = create_entity({
        "name": "SpawnedFromPy",
        "tag": "prop",
        "transform": {"x": 2, "y": 3, "z": 4},
    })
    ctx.scene.add(spawned)

    path = SplinePath(
        [{"x": 0, "y": 0, "z": 0}, {"x": 0, "y": 0, "z": -10}],
        closed=False,
        segments=16,
    )
    ctx.set_variable("py_path_len", path.totalLength)

    eul = basis_to_euler_xyz(1, 0, 0, 0, 1, 0, 0, 0, -1)
    ctx.set_variable("py_euler_y", eul.rotation_y)
`,
          },
        },
      })
    );

    behaviors.update(ctx, 1 / 60, []);
    expect(scriptEntity.components.script.lastError).toBeUndefined();
    expect(ctx.getVariable('py_hit_id')).toBe(target.id);
    expect(ctx.getVariable('py_remaining_hp')).toBe(65);
    expect(getComponent<HealthBehavior>(target, 'health')?.hp).toBe(65);
    expect(ctx.scene.getAll().some((e) => e.name === 'SpawnedFromPy')).toBe(true);
    expect(Number(ctx.getVariable('py_path_len'))).toBeCloseTo(10, 1);
    expect(Number(ctx.getVariable('py_euler_y'))).toBeCloseTo(0, 5);
  });

  it('reports SyntaxError line numbers, evicts LRU cache at 64, and steps ScriptDebugSession', () => {
    const syntaxErr = validatePythonSyntax('x = 1\ndef broken(:\n    pass\n');
    expect(syntaxErr.valid).toBe(false);
    expect(syntaxErr.errorLine).toBe(2);

    const { ctx } = createPythonTestCtx();
    const runtime = new ScriptRuntime();
    for (let i = 0; i < 70; i++) {
      runtime.stepEntity(
        createEntity({ id: `lru_${i}`, name: `LRU_${i}` }),
        { enabled: true, language: 'python', code: `def on_start(self, ctx, state):\n    ctx.set_variable("lru", ${i})\n` },
        ctx,
        1 / 60,
        [],
        []
      );
    }
    expect(runtime.getCompiledCacheSize()).toBe(64);
    expect(ctx.getVariable('lru')).toBe(69);

    const session = createScriptDebugSession({
      code: `def on_start(self, ctx, state):\n    state.ticks = 0\n    log("debug boot")\n\ndef on_update(self, ctx, dt, collisions, state):\n    state.ticks += 1\n    self.transform.x += 1.0\n`,
    });
    const res = session.step(3);
    expect(res.error).toBeUndefined();
    expect(res.frameCount).toBe(3);
    expect(res.transform.x).toBe(3);
    expect(res.state.ticks).toBe(3);
    expect(res.logs.some((l) => l.message === 'debug boot')).toBe(true);
  });

  it('supports breakpoints, stepInto/stepOver/stepOut/stepBack, callStack, and callHistory', () => {
    const code = `def double(n):
    out = n * 2
    return out

def compute(x):
    d = double(x)
    return d + 1

def on_start(self, ctx, state):
    a = 3
    b = compute(a)
    state.answer = b
    log(f"ans={b}")

def on_update(self, ctx, dt, collisions, state):
    state.ticks = state.get("ticks", 0) + 1
    self.transform.x = float(state.ticks)
`;

    // 1. Breakpoint inside nested function + callStack / locals inspection + jumpToEvent
    const bpSession = createScriptDebugSession({ code });
    bpSession.setBreakpoints([2, 12]);
    const hit1 = bpSession.runToBreakpoint();
    expect(hit1.paused).toBe(true);
    expect(hit1.pauseReason).toBe('breakpoint');
    expect(hit1.currentLine).toBe(2);
    expect(hit1.currentFunc).toBe('double');
    expect(hit1.callStack.map((f) => f.func)).toEqual(['on_start', 'compute', 'double']);
    expect(hit1.callStack[2].locals.n).toBe('3');
    expect(hit1.callStack[1].locals.x).toBe('3');
    expect(hit1.callStack[0].locals.a).toBe('3');

    const hit2 = bpSession.runToBreakpoint();
    expect(hit2.paused).toBe(true);
    expect(hit2.pauseReason).toBe('breakpoint');
    expect(hit2.currentLine).toBe(12);
    expect(hit2.currentFunc).toBe('on_start');
    expect(hit2.callStack[0].locals.b).toBe('7');

    // Call hierarchy history captures caller/depth/args/return
    const doubleEntry = hit2.callHistory.find((h) => h.func === 'double');
    const computeEntry = hit2.callHistory.find((h) => h.func === 'compute');
    expect(computeEntry).toBeDefined();
    expect(computeEntry?.depth).toBe(1);
    expect(computeEntry?.callerFunc).toBe('on_start');
    expect(computeEntry?.callerLine).toBe(11);
    expect(computeEntry?.argsPreview).toContain('x=3');
    expect(computeEntry?.returnPreview).toBe('7');
    expect(doubleEntry).toBeDefined();
    expect(doubleEntry?.depth).toBe(2);
    expect(doubleEntry?.callerFunc).toBe('compute');
    expect(doubleEntry?.callerLine).toBe(6);
    expect(doubleEntry?.returnPreview).toBe('6');

    const jumped = bpSession.jumpToEvent(doubleEntry!.firstLineEventIndex!);
    expect(jumped.currentFunc).toBe('double');
    expect(jumped.currentLine).toBe(2);

    // 2. StepInto / StepOver / StepOut / StepBack
    const stepSession = createScriptDebugSession({ code });
    const s1 = stepSession.stepInto(); // line 10: a = 3
    expect(s1.currentLine).toBe(10);
    const s2 = stepSession.stepInto(); // line 11: b = compute(a)
    expect(s2.currentLine).toBe(11);
    const s3 = stepSession.stepOver(); // skips compute/double -> line 12: state.answer = b
    expect(s3.currentLine).toBe(12);
    expect(s3.callStack.map((f) => f.func)).toEqual(['on_start']);
    const back = stepSession.stepBack(); // immediately previous executed line is compute's return (line 7)
    expect(back.currentFunc).toBe('compute');
    expect(back.currentLine).toBe(7);
    expect(back.canStepBack).toBe(true);

    // Jump back to line 11 and step into compute -> double -> stepOut back to compute
    const stepSession2 = createScriptDebugSession({ code });
    expect(stepSession2.stepInto().currentLine).toBe(10);
    expect(stepSession2.stepInto().currentLine).toBe(11);
    const intoCompute = stepSession2.stepInto(); // enters compute (line 6)
    expect(intoCompute.currentFunc).toBe('compute');
    expect(intoCompute.currentLine).toBe(6);
    const intoDouble = stepSession2.stepInto(); // enters double (line 2)
    expect(intoDouble.currentFunc).toBe('double');
    expect(intoDouble.currentLine).toBe(2);
    const outToCompute = stepSession2.stepOut(); // exits double back to compute (line 7)
    expect(outToCompute.currentFunc).toBe('compute');
    expect(outToCompute.currentLine).toBe(7);

    // 3. Multi-frame breakpoint hit in on_update
    const multiSession = createScriptDebugSession({ code });
    multiSession.setBreakpoints([17]);
    const f1 = multiSession.runToBreakpoint();
    expect(f1.frameCount).toBe(1);
    expect(f1.currentLine).toBe(17);
    expect(f1.state.ticks).toBe(1);
    const f2 = multiSession.runToBreakpoint();
    expect(f2.frameCount).toBe(2);
    expect(f2.currentLine).toBe(17);
    expect(f2.state.ticks).toBe(2);
    expect(f2.callHistory.some((h) => h.frameNumber === 1 && h.func === 'on_start')).toBe(true);
    expect(f2.callHistory.some((h) => h.frameNumber === 2 && h.func === 'on_update')).toBe(true);
  });

  it('captures call stack on uncaught exceptions and ignores caught try/except errors', () => {
    const code = `def boom():
    return 1 / 0

def safe_div():
    try:
        return 1 / 0
    except ZeroDivisionError:
        return -1

def on_start(self, ctx, state):
    state.safe = safe_div()
    state.bad = boom()
`;
    const session = createScriptDebugSession({ code });
    const res = session.runToBreakpoint();
    expect(res.pauseReason).toBe('exception');
    expect(res.error).toContain('ZeroDivisionError');
    expect(res.errorLine).toBe(2);
    expect(res.state.safe).toBe(-1);
    expect(res.callStack.map((f) => f.func)).toEqual(['on_start', 'boom']);
  });

  it('aborts runaway loops via AST iteration guard without shifting line numbers and explains TimeoutError', () => {
    const { ctx } = createPythonTestCtx();
    const runtime = new ScriptRuntime();
    const entity = createEntity({ id: 'loop_bot', name: 'LoopBot' });

    const runawayFor: ScriptBehavior = {
      enabled: true,
      language: 'python',
      code: `def on_start(self, ctx, state):
    total = 0
    for i in range(${MAX_PYTHON_LOOP_ITERATIONS + 50}):
        total += i
`,
    };
    runtime.stepEntity(entity, runawayFor, ctx, 1 / 60, [], []);
    expect(runawayFor.lastError).toContain('TimeoutError');
    expect(runawayFor.lastError).toContain('Loop iteration limit exceeded');
    expect(runawayFor.lastError).toContain('line 4');

    const runawayWhile: ScriptBehavior = {
      enabled: true,
      language: 'python',
      code: `def on_start(self, ctx, state):
    while True:
        if False:
            break
`,
    };
    runtime.stepEntity(entity, runawayWhile, ctx, 1 / 60, [], []);
    expect(runawayWhile.lastError).toContain('TimeoutError');

    const advice = explainPythonError(runawayWhile.lastError ?? '');
    expect(advice).not.toBeNull();
    expect(advice?.errorType).toBe('TimeoutError');
    expect(advice?.summaryJa).toContain('無限ループ');

    const recAdvice = explainPythonError('RecursionError: maximum recursion depth exceeded (line 3)');
    expect(recAdvice).not.toBeNull();
    expect(recAdvice?.errorType).toBe('RecursionError');
    expect(recAdvice?.line).toBe(3);

    // ガード導入後もループ内エラーの行番号が一致することを確認
    const lineCheck: ScriptBehavior = {
      enabled: true,
      language: 'python',
      code: `def on_start(self, ctx, state):
    for i in range(3):
        if i == 2:
            x = 1 / 0
`,
    };
    runtime.stepEntity(entity, lineCheck, ctx, 1 / 60, [], []);
    expect(lineCheck.lastError).toContain('ZeroDivisionError');
    expect(lineCheck.lastError).toContain('(line 4)');
  });

  it('preserves exact IEEE-754 doubles across the JS-Python bridge and matches TS SplinePath & basisToEulerXYZ', async () => {
    const { basisToEulerXYZ, SplinePath } = await import('../core/Path');
    const { ctx } = createPythonTestCtx();
    const runtime = new ScriptRuntime();

    const road = ctx.scene.add(
      createEntity({
        name: 'TestSplineRoad',
        tag: 'road',
        renderable: {
          type: 'splineRoad3d',
          color: '#334155',
          splineRoad: {
            controlPoints: [
              { x: 0, y: 0, z: 0, bankDeg: 0, meta: { antiGravity: false } },
              { x: 0, y: 2, z: -20, bankDeg: 12, meta: { antiGravity: true } },
              { x: 20, y: 4, z: -20, bankDeg: 24, meta: { antiGravity: true } },
              { x: 20, y: 0, z: 0, bankDeg: 0, meta: { antiGravity: false } },
            ],
            closed: true,
            segments: 64,
            roadWidth: 16,
          },
        },
      })
    );

    const trickyVal = 1 / 3;
    const actor = ctx.scene.add(
      createEntity({
        name: 'FloatTester',
        tag: 'player',
        transform: { x: trickyVal, y: 67.3, z: 2147483648.5, rotationY: -0.123456789 },
      })
    );
    ctx.setVariable('tricky_num', 67.3);

    const script: ScriptBehavior = {
      enabled: true,
      language: 'python',
      code: `
import json, math
from clarity import SplinePath, basis_to_euler_xyz

def on_update(self, ctx, dt, collisions, state):
    road = ctx.scene.find_one_by_tag("road")
    cfg = road.renderable.splineRoad
    track = SplinePath(cfg.controlPoints, closed=cfg.closed is not False, segments=cfg.segments)
    pt = track.samplePointOffset(track.totalLength * 0.35, 3.25, 0.55)
    proj = track.projectPosition(pt.x, pt.y, pt.z, pt.sample.s)
    meta = getattr(proj.sample, "meta", None)
    eul = basis_to_euler_xyz(
        proj.sample.rx, proj.sample.ry, proj.sample.rz,
        proj.sample.ux, proj.sample.uy, proj.sample.uz,
        proj.sample.tx, proj.sample.ty, proj.sample.tz,
    )
    out = {
        "dt": dt,
        "tx": self.transform.x,
        "ty": self.transform.y,
        "tz": self.transform.z,
        "ry": self.transform.rotationY,
        "var": ctx.get_variable("tricky_num"),
        "totalLength": track.totalLength,
        "proj_s": proj.s,
        "proj_lat": proj.lateral,
        "proj_h": proj.heightDiff,
        "anti_grav": bool(meta and getattr(meta, "antiGravity", False)),
        "eul": [eul.rotation_x, eul.rotation_y, eul.rotation_z],
    }
    self.transform.x = dt
    self.transform.rotationY = eul.rotation_y
    ctx.set_variable("bridge_check", json.dumps(out))
`,
    };

    const testDt = 1 / 60;
    runtime.stepEntity(actor, script, ctx, testDt, [], []);
    expect(script.lastError).toBeUndefined();

    const parsed = JSON.parse(String(ctx.getVariable('bridge_check'))) as {
      dt: number;
      tx: number;
      ty: number;
      tz: number;
      ry: number;
      var: number;
      totalLength: number;
      proj_s: number;
      proj_lat: number;
      proj_h: number;
      anti_grav: boolean;
      eul: [number, number, number];
    };

    expect(parsed.dt).toBeCloseTo(testDt, 12);
    expect(parsed.tx).toBeCloseTo(trickyVal, 12);
    expect(parsed.ty).toBeCloseTo(67.3, 12);
    expect(parsed.tz).toBeCloseTo(2147483648.5, 6);
    expect(parsed.ry).toBeCloseTo(-0.123456789, 12);
    expect(parsed.var).toBeCloseTo(67.3, 12);
    expect(actor.transform.x).toBeCloseTo(testDt, 12);

    const tsTrack = new SplinePath(road.renderable.splineRoad!.controlPoints, {
      closed: true,
      segments: 64,
    });
    const tsPt = tsTrack.samplePointOffset(tsTrack.totalLength * 0.35, 3.25, 0.55);
    const tsProj = tsTrack.projectPosition(tsPt.x, tsPt.y, tsPt.z, tsPt.sample.s);
    const tsEul = basisToEulerXYZ(
      tsProj.sample.rx,
      tsProj.sample.ry,
      tsProj.sample.rz,
      tsProj.sample.ux,
      tsProj.sample.uy,
      tsProj.sample.uz,
      tsProj.sample.tx,
      tsProj.sample.ty,
      tsProj.sample.tz
    );

    expect(parsed.totalLength).toBeCloseTo(tsTrack.totalLength, 6);
    expect(parsed.proj_s).toBeCloseTo(tsProj.s, 4);
    expect(parsed.proj_lat).toBeCloseTo(tsProj.lateral, 4);
    expect(parsed.proj_h).toBeCloseTo(tsProj.heightDiff, 4);
    expect(parsed.anti_grav).toBe(Boolean(tsProj.sample.meta?.antiGravity));
    expect(parsed.eul[0]).toBeCloseTo(tsEul.rotationX, 6);
    expect(parsed.eul[1]).toBeCloseTo(tsEul.rotationY, 6);
    expect(parsed.eul[2]).toBeCloseTo(tsEul.rotationZ, 6);
    expect(actor.transform.rotationY).toBeCloseTo(tsEul.rotationY, 6);
  });

  it('round-trips printable ASCII sentinels, preserves literal __CLARITY_ strings, and ignores non-finite numeric writes', () => {
    const { ctx } = createPythonTestCtx();
    const runtime = new ScriptRuntime();
    const actor = ctx.scene.add(
      createEntity({
        name: 'SentinelActor',
        tag: 'player',
        transform: {
          x: 1 / 3,
          y: -0,
          z: 67.3,
          rotationY: 2.5,
          scaleX: 9007199254740991,
        },
        components: {
          custom: {
            literal: '__CLARITY_CUSTOM__',
          },
        },
      })
    );

    const script: ScriptBehavior = {
      enabled: true,
      language: 'python',
      code: `
import json, math

def on_start(self, ctx, state):
    out = {
        "x": self.transform.x,
        "y": self.transform.y,
        "y_neg_zero": math.copysign(1.0, self.transform.y) < 0.0,
        "z": self.transform.z,
        "big_int": self.transform.scaleX,
        "literal": self.components.custom.literal,
    }
    self.transform.x = float("nan")
    self.transform.y = float("inf")
    self.transform.z = float("-inf")
    ctx.set_variable("sentinel_check", json.dumps(out))
`,
    };

    runtime.stepEntity(actor, script, ctx, 1 / 60, [], []);
    expect(script.lastError).toBeUndefined();

    const parsed = JSON.parse(String(ctx.getVariable('sentinel_check'))) as {
      x: number;
      y: number;
      y_neg_zero: boolean;
      z: number;
      big_int: number;
      literal: string;
    };

    expect(parsed.x).toBeCloseTo(1 / 3, 12);
    expect(Object.is(parsed.y, -0)).toBe(true);
    expect(parsed.y_neg_zero).toBe(true);
    expect(parsed.z).toBeCloseTo(67.3, 12);
    expect(parsed.big_int).toBe(9007199254740991);
    expect(parsed.literal).toBe('__CLARITY_CUSTOM__');

    // Non-finite writes from Python must be ignored, preserving prior finite transform values
    expect(actor.transform.x).toBeCloseTo(1 / 3, 12);
    expect(Object.is(actor.transform.y, -0)).toBe(true);
    expect(actor.transform.z).toBeCloseTo(67.3, 12);
  });
});
