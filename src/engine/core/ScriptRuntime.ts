import { SoundManager } from '../audio/SoundManager';
import { ParticleSystem } from '../fx/ParticleSystem';
import type { CollisionEvent } from '../physics/Collision';
import { raycastScene } from '../physics/Raycast';
import { cloneEntity, createEntity, type Entity, type EntityComponentData } from './Entity';
import { applyDamage } from './behaviors/health';
import type { ConsoleLogEntry, ConsoleLogLevel, GameContext } from './GameContext';
import { InputManager } from './InputManager';
import { basisToEulerXYZ, SplinePath } from './Path';
import { Scene, type VariableValue } from './Scene';

export interface ScriptBehavior extends EntityComponentData {
  code: string;
  enabled: boolean;
  language?: 'python';
  lastError?: string;
}

export interface ScriptTemplateItem {
  key: string;
  label: string;
  code: string;
}

export interface PythonSyntaxCheckResult {
  valid: boolean;
  error?: string;
  errorLine?: number;
  errorOffset?: number;
}

export interface PythonSafetyIssue {
  code:
    | 'syntax_error'
    | 'forbidden_import'
    | 'forbidden_call'
    | 'forbidden_attribute'
    | 'forbidden_name'
    | 'infinite_loop'
    | 'runtime_not_ready';
  message: string;
  line?: number;
}

/** 1 回のフック呼び出し（on_start / on_update / on_collide）あたりの最大ループ反復数 */
export const MAX_PYTHON_LOOP_ITERATIONS = 100_000;

export interface PythonSafetyResult {
  safe: boolean;
  checkedByAst: boolean;
  issues: PythonSafetyIssue[];
}

/**
 * 全組み込みスクリプトテンプレート（CPython 3.14 / Pyodide・snake_case API 統一）
 */
export const SCRIPT_TEMPLATES: readonly ScriptTemplateItem[] = [
  {
    key: 'floating',
    label: '浮遊 & 回転 (Floating)',
    code: `import math

def on_start(self, ctx, state):
    state.base_y = self.transform.y
    state.t = 0.0

def on_update(self, ctx, dt, collisions, state):
    state.t += dt
    self.transform.y = state.base_y + math.sin(state.t * 3.0) * 0.45
    self.transform.rotationY += dt * 1.8
`,
  },
  {
    key: 'kartRacer',
    label: 'カート走行 + ドリフト + 追従カメラ (Kart Racer)',
    code: `import math

def on_start(self, ctx, state):
    state.speed = 0.0
    state.drift = 0.0
    state.boost_t = 0.0
    state.score = 0
    state.track = None
    state.road_half = 8.0
    state.yaw = self.transform.rotationY or 0.0
    state.up = {"x": 0.0, "y": 1.0, "z": 0.0}

    road = next(
        (
            e
            for e in ctx.scene.get_all()
            if e.renderable.type == "splineRoad3d"
            and e.renderable.splineRoad is not None
            and len(e.renderable.splineRoad.controlPoints) >= 2
        ),
        None,
    )
    if road is not None:
        cfg = road.renderable.splineRoad
        state.track = SplinePath(
            cfg.controlPoints,
            closed=cfg.closed is not False,
            segments=cfg.segments or 160,
        )
        state.road_half = (cfg.roadWidth or 16.0) * 0.5
        proj = state.track.projectPosition(
            self.transform.x, self.transform.y, self.transform.z
        )
        state.last_s = proj.s
        state.yaw = math.atan2(-proj.sample.tx, -proj.sample.tz)

    state.cam = {
        "x": self.transform.x + math.sin(state.yaw) * 10.0,
        "y": self.transform.y + 4.5,
        "z": self.transform.z + math.cos(state.yaw) * 10.0,
    }

def on_update(self, ctx, dt, collisions, state):
    brake = 1.0 if ctx.input.is_any_down(["KeyS", "ArrowDown"]) else 0.0
    manual_throttle = 1.0 if ctx.input.is_any_down(["KeyW", "ArrowUp"]) else 0.0
    auto_throttle = 1.0 if ctx.input.get_axis("auto_accel") > 0.5 else 0.0
    throttle = 0.0 if brake > 0.0 else max(manual_throttle, auto_throttle)
    raw_steer = max(
        -1.0,
        min(
            1.0,
            (1.0 if ctx.input.is_any_down(["KeyD", "ArrowRight"]) else 0.0)
            - (1.0 if ctx.input.is_any_down(["KeyA", "ArrowLeft"]) else 0.0)
            + ctx.input.get_axis("steer"),
        ),
    )
    steer = (1.0 if raw_steer >= 0.0 else -1.0) * (abs(raw_steer) ** 1.25)
    drift_hold = ctx.input.is_down("Space")

    if state.boost_t > 0.0:
        state.boost_t = max(0.0, state.boost_t - dt)

    max_speed = 46.0 if state.boost_t > 0.0 else 32.0
    if throttle > 0.0:
        state.speed = min(max_speed, state.speed + 24.0 * dt)
    elif brake > 0.0:
        state.speed = max(-10.0, state.speed - 30.0 * dt)
    else:
        state.speed *= max(0.0, 1.0 - 2.4 * dt)

    if drift_hold and state.speed > 10.0 and steer != 0.0:
        state.drift += dt
    else:
        if state.drift > 0.65:
            state.boost_t = 1.1
            state.speed = min(46.0, state.speed + 10.0)
            ctx.sound.play_tone(340, 880, 0.2, "sawtooth", 0.14)
        state.drift = 0.0

    turn_rate = 2.6 if drift_hold else 1.9
    speed_factor = min(1.0, abs(state.speed) / 8.0)
    state.yaw -= steer * turn_rate * speed_factor * dt

    fx = -math.sin(state.yaw)
    fz = -math.cos(state.yaw)
    nx = self.transform.x + fx * state.speed * dt
    nz = self.transform.z + fz * state.speed * dt
    ny = self.transform.y

    if state.track is not None:
        proj = state.track.projectPosition(nx, ny, nz, state.last_s)
        state.last_s = proj.s
        s = proj.sample
        lim = state.road_half - 1.1
        lat = max(-lim, min(lim, proj.lateral))
        nx = s.x + s.rx * lat + s.ux * 0.6
        ny = s.y + s.ry * lat + s.uy * 0.6
        nz = s.z + s.rz * lat + s.uz * 0.6
        dot = fx * s.ux + fz * s.uz
        pfx, pfy, pfz = fx - dot * s.ux, -dot * s.uy, fz - dot * s.uz
        pl = math.hypot(pfx, pfy, pfz) or 1.0
        rx = s.uy * (pfz / pl) - s.uz * (pfy / pl)
        ry = s.uz * (pfx / pl) - s.ux * (pfz / pl)
        rz = s.ux * (pfy / pl) - s.uy * (pfx / pl)
        rl = math.hypot(rx, ry, rz) or 1.0
        eul = basis_to_euler_xyz(
            rx / rl, ry / rl, rz / rl,
            s.ux, s.uy, s.uz,
            pfx / pl, pfy / pl, pfz / pl,
        )
        self.transform.rotationX = eul.rotation_x
        self.transform.rotationY = eul.rotation_y
        self.transform.rotationZ = eul.rotation_z
        state.up = {"x": s.ux, "y": s.uy, "z": s.uz}
    else:
        self.transform.rotationY = state.yaw

    self.transform.x = nx
    self.transform.y = ny
    self.transform.z = nz
    self.vx = fx * state.speed
    self.vz = fz * state.speed

    up = state.up
    dist = 10.5
    alpha = min(1.0, dt * 8.0)
    state.cam["x"] += (nx - fx * dist + up["x"] * 4.2 - state.cam["x"]) * alpha
    state.cam["y"] += (ny + up["y"] * 4.2 - state.cam["y"]) * alpha
    state.cam["z"] += (nz - fz * dist + up["z"] * 4.2 - state.cam["z"]) * alpha
    ctx.set_camera_pose({
        "x": state.cam["x"],
        "y": state.cam["y"],
        "z": state.cam["z"],
        "lookAtX": nx + fx * 8.0 + up["x"] * 1.1,
        "lookAtY": ny + up["y"] * 1.1,
        "lookAtZ": nz + fz * 8.0 + up["z"] * 1.1,
        "upX": up["x"],
        "upY": up["y"],
        "upZ": up["z"],
        "fov": 66.0 if state.boost_t > 0.0 else 56.0,
    })
    ctx.set_variable("kart_speed", f"{round(max(0.0, state.speed) * 3.6)} km/h")
`,
  },
  {
    key: 'vehicle',
    label: '簡易カー操作 + Raycast接地 (Vehicle)',
    code: `import math

def on_start(self, ctx, state):
    state.yaw = self.transform.rotationY
    state.speed = 0.0

def on_update(self, ctx, dt, collisions, state):
    throttle = ctx.input.is_any_down(["KeyW", "ArrowUp"])
    brake = ctx.input.is_any_down(["KeyS", "ArrowDown"])
    steer = (
        (1.0 if ctx.input.is_any_down(["KeyD", "ArrowRight"]) else 0.0)
        - (1.0 if ctx.input.is_any_down(["KeyA", "ArrowLeft"]) else 0.0)
    )

    if throttle:
        state.speed = min(28.0, state.speed + 22.0 * dt)
    elif brake:
        state.speed = max(-8.0, state.speed - 28.0 * dt)
    else:
        state.speed *= max(0.0, 1.0 - 3.0 * dt)

    state.yaw -= steer * 2.1 * min(1.0, abs(state.speed) / 8.0) * dt
    self.transform.rotationY = state.yaw
    self.vx = -math.sin(state.yaw) * state.speed
    self.vz = -math.cos(state.yaw) * state.speed

    # 汎用 Raycast で足元の地面を検知し、Space でジャンプ
    hit = ctx.raycast(
        {"x": self.transform.x, "y": self.transform.y, "z": self.transform.z},
        {"x": 0.0, "y": -1.0, "z": 0.0},
        {"maxDistance": 1.0, "excludeIds": [self.id]},
    )
    if hit is not None and ctx.input.was_pressed("Space"):
        self.vy = 11.0
        ctx.sound.play_jump()
`,
  },
  {
    key: 'turret',
    label: 'Raycast 索敵タレット (Turret)',
    code: `import math

def on_start(self, ctx, state):
    state.cd = 0.0

def on_update(self, ctx, dt, collisions, state):
    state.cd = max(0.0, state.cd - dt)
    player = ctx.scene.find_one_by_tag("player")
    if player is None:
        return

    dx = player.transform.x - self.transform.x
    dz = player.transform.z - self.transform.z
    self.transform.rotationY = math.atan2(-dx, -dz)

    hit = ctx.raycast(
        {"x": self.transform.x, "y": self.transform.y, "z": self.transform.z},
        {"x": dx, "y": 0.0, "z": dz},
        {"maxDistance": 18.0, "excludeIds": [self.id], "excludeTriggers": True},
    )

    if hit is not None and hit.entity.id == player.id and state.cd <= 0.0:
        state.cd = 1.1
        length = math.hypot(dx, dz) or 1.0
        ctx.scene.add(
            create_entity({
                "name": "TurretShot",
                "tag": "bullet",
                "transform": {
                    "x": self.transform.x + (dx / length) * 1.2,
                    "y": self.transform.y,
                    "z": self.transform.z + (dz / length) * 1.2,
                    "width": 0.4,
                    "height": 0.4,
                    "depth": 0.4,
                },
                "renderable": {
                    "type": "sphere3d",
                    "color": "#f43f5e",
                    "emissive": "#e11d48",
                    "emissiveIntensity": 1.6,
                },
                "vx": (dx / length) * 14.0,
                "vz": (dz / length) * 14.0,
                "isTrigger": True,
                "components": {
                    "projectile": {
                        "lifetime": 2.2,
                        "destroyOnHit": True,
                        "destroyTargetTag": "player",
                        "score": 0,
                    }
                },
            })
        )
`,
  },
  {
    key: 'breakoutBall',
    label: 'ブロック崩しボール (Breakout Ball)',
    code: `import math

def on_start(self, ctx, state):
    state.total_bricks = len(ctx.scene.find_by_tag("brick"))
    state.score = 0

def on_update(self, ctx, dt, collisions, state):
    if self.transform.y < -6.2:
        ctx.sound.play_game_over()
        ctx.set_hud({"phase": "gameover", "message": "ボールが落下しました！"})
        return
    speed = 9.0
    length = math.hypot(self.vx, self.vy) or 1.0
    self.vx = (self.vx / length) * speed
    self.vy = (self.vy / length) * speed

def on_collide(self, other, ctx, state):
    if other.tag == "paddle":
        half_w = max(0.5, other.transform.width * 0.5)
        offset = (self.transform.x - other.transform.x) / half_w
        self.vx = offset * 7.5
        self.vy = abs(self.vy)
        ctx.sound.play_jump()
    elif other.tag == "brick":
        ctx.scene.remove(other.id)
        ctx.sound.play_coin()
        ctx.particles.emit({
            "x": other.transform.x,
            "y": other.transform.y,
            "z": other.transform.z,
            "count": 14,
            "color": other.renderable.color,
        })
        state.score = state.get("score", 0) + 100
        ctx.set_hud({"score": state.score})
        if len(ctx.scene.find_by_tag("brick")) == 0:
            ctx.sound.play_clear()
            ctx.set_hud({"phase": "clear", "message": "全ブロック破壊クリア！"})
`,
  },
  {
    key: 'patrol',
    label: '往復パトロール (Patrol)',
    code: `def on_start(self, ctx, state):
    state.origin_x = self.transform.x
    state.dir = 1
    state.bounces = 0

def on_update(self, ctx, dt, collisions, state):
    self.transform.x += state.dir * 4.0 * dt
    if self.transform.x > state.origin_x + 5.0 and state.dir > 0:
        state.dir = -1
        state.bounces += 1
        print(f"Turn left! bounces = {state.bounces}")
    elif self.transform.x < state.origin_x - 5.0 and state.dir < 0:
        state.dir = 1
        state.bounces += 1
        print(f"Turn right! bounces = {state.bounces}")
`,
  },
];

interface PyodideInstance {
  runPython: (code: string, options?: { globals?: unknown }) => unknown;
  globals: {
    get: (name: string) => unknown;
    set: (name: string, value: unknown) => void;
  };
}

export interface ScriptTraceFrame {
  func: string;
  line: number;
  locals: Record<string, string>;
}

export interface ScriptCallHistoryEntry {
  id: number;
  frameNumber: number;
  depth: number;
  func: string;
  line: number;
  callerFunc: string | null;
  callerLine: number | null;
  argsPreview: string;
  returnPreview?: string;
  exception?: string;
  eventIndex: number;
  firstLineEventIndex: number | null;
}

export interface ScriptTraceEvent {
  seq: number;
  frameNumber: number;
  kind: 'call' | 'line' | 'return' | 'exception';
  func: string;
  line: number;
  depth: number;
  stack: ScriptTraceFrame[];
  state: Record<string, unknown>;
  transform: {
    x: number;
    y: number;
    z: number;
    rotationX: number;
    rotationY: number;
    rotationZ: number;
  };
  velocity: { vx: number; vy: number; vz: number };
  logCount: number;
  returnPreview?: string;
  exception?: string;
}

export interface PythonFrameTrace {
  events: ScriptTraceEvent[];
  callHistory: ScriptCallHistoryEntry[];
  truncated: boolean;
  error?: string;
  errorLine?: number;
}

export interface ScriptTraceOptions {
  frameNumber: number;
  maxEvents?: number;
  getLogCount?: () => number;
  onTrace?: (trace: PythonFrameTrace) => void;
}

interface PyBootstrapApi {
  compile_script: (code: string, filename: string) => unknown;
  create_namespace: (
    compiledCode: unknown,
    logFn: (...args: unknown[]) => void,
    warnFn: (...args: unknown[]) => void,
    errorFn: (...args: unknown[]) => void
  ) => {
    ns: { destroy?: () => void };
    on_start: ((self: Entity, ctx: unknown, state: unknown) => void) | null;
    on_update: ((self: Entity, ctx: unknown, dt: number, collisions: CollisionEvent[], state: unknown) => void) | null;
    on_collide: ((self: Entity, other: Entity, ctx: unknown, state: unknown) => void) | null;
    destroy?: () => void;
  };
  create_state: () => { destroy?: () => void };
  wrap_context: (rawCtx: GameContext) => { destroy?: () => void };
  state_to_json: (stateObj: unknown) => string;
  run_with_trace: (
    fn: unknown,
    hookKind: 'on_start' | 'on_update' | 'on_collide',
    entity: Entity,
    pyCtx: unknown,
    dtOrOther: unknown,
    collisions: CollisionEvent[] | null,
    stateObj: unknown,
    frameNumber: number,
    maxEvents: number,
    eventOffset: number,
    callIdOffset: number,
    getLogCount: () => number
  ) => string;
  validate_syntax: (code: string) => string;
  validate_safety: (code: string) => string;
  reset_loop_guard: () => void;
  destroy_handle: (obj: unknown) => void;
}

const CLARITY_PYTHON_BOOTSTRAP = `
import ast
import json
import sys
import types
import traceback
from pyodide.ffi import to_js, JsProxy
import js

def _to_js_val(val):
    if val is None or isinstance(val, (bool, int, float, str, JsProxy)):
        return val
    return to_js(val, dict_converter=js.Object.fromEntries)

def _to_py_dict(val):
    if val is None:
        return None
    if isinstance(val, dict):
        return val
    if isinstance(val, JsProxy):
        return val.to_py()
    return dict(val)

def _fmt_args(args):
    parts = []
    for a in args:
        if isinstance(a, str):
            parts.append(a)
        elif isinstance(a, (dict, list, tuple)):
            try:
                parts.append(json.dumps(a, ensure_ascii=False, default=str))
            except Exception:
                parts.append(str(a))
        else:
            parts.append(str(a))
    return " ".join(parts)

class State(dict):
    """通常の Python dict でありつつ attribute アクセス (state.x) にも対応する状態オブジェクト。"""
    def __getattr__(self, name):
        try:
            return self[name]
        except KeyError:
            raise AttributeError(f"'State' object has no attribute '{name}'")
    def __setattr__(self, name, value):
        self[name] = value
    def __delattr__(self, name):
        try:
            del self[name]
        except KeyError:
            raise AttributeError(f"'State' object has no attribute '{name}'")

class _InputProxy:
    def __init__(self, raw):
        self._raw = raw
    def is_down(self, code):
        return bool(self._raw.isDown(code))
    def is_any_down(self, codes):
        return bool(self._raw.isAnyDown(_to_js_val(list(codes))))
    def was_pressed(self, code):
        return bool(self._raw.wasPressed(code))
    def was_any_pressed(self, codes):
        return bool(self._raw.wasAnyPressed(_to_js_val(list(codes))))
    def was_released(self, code):
        return bool(self._raw.wasReleased(code))
    def get_axis(self, name):
        fn = getattr(self._raw, "getAxis", None)
        if fn is None:
            return 0.0
        return float(fn(name))

class _SceneProxy:
    def __init__(self, raw):
        self._raw = raw
    def get_all(self):
        return list(self._raw.getAll())
    def find_by_tag(self, tag):
        return list(self._raw.findByTag(tag))
    def find_one_by_tag(self, tag):
        return self._raw.findOneByTag(tag)
    def find_by_component(self, key):
        return list(self._raw.findByComponent(key))
    def get(self, entity_id):
        return self._raw.get(entity_id)
    def has(self, entity_id):
        return bool(self._raw.has(entity_id))
    def add(self, entity):
        return self._raw.add(entity)
    def remove(self, entity_id):
        return bool(self._raw.remove(entity_id))
    def get_children(self, parent_id):
        return list(self._raw.getChildren(parent_id))
    def get_descendants(self, parent_id):
        return list(self._raw.getDescendants(parent_id))
    def get_variable(self, name):
        return self._raw.getVariable(name)
    def set_variable(self, name, value):
        self._raw.setVariable(name, _to_js_val(value))

class _ParticlesProxy:
    def __init__(self, raw):
        self._raw = raw
    def emit(self, options):
        self._raw.emit(_to_js_val(options))

class _SoundProxy:
    def __init__(self, raw):
        self._raw = raw
    def play_tone(self, freq_start, freq_end, duration, wave_type="sine", volume=0.14, delay=0.0, pan=0.0):
        self._raw.playTone(freq_start, freq_end, duration, wave_type, volume, delay, pan)
    def play_spatial_tone(self, source_pos, listener_pos, options=None):
        opts = _to_js_val(options) if options is not None else None
        self._raw.playSpatialTone(_to_js_val(source_pos), _to_js_val(listener_pos), opts)
    def play_coin(self):
        self._raw.playCoin()
    def play_jump(self):
        self._raw.playJump()
    def play_hit(self):
        self._raw.playHit()
    def play_clear(self):
        self._raw.playClear()
    def play_game_over(self):
        self._raw.playGameOver()
    def set_bgm_tempo(self, tempo, pitch=1.0):
        self._raw.setBgmTempo(tempo, pitch)
    def get_bgm_tempo(self):
        return float(self._raw.getBgmTempo())
    def start_bgm(self, preset):
        self._raw.startBgm(preset)
    def stop_bgm(self):
        self._raw.stopBgm()
    def set_muted(self, muted):
        self._raw.setMuted(bool(muted))
    def set_master_volume(self, volume):
        self._raw.setMasterVolume(float(volume))

class _ContextProxy:
    def __init__(self, raw):
        self._raw = raw
        self.scene = _SceneProxy(raw.scene)
        self.input = _InputProxy(raw.input)
        self.particles = _ParticlesProxy(raw.particles)
        self.sound = _SoundProxy(raw.sound)
    def set_hud(self, partial):
        self._raw.setHud(_to_js_val(partial))
    def get_hud(self):
        return _to_py_dict(self._raw.getHud())
    def shake_camera(self, intensity, duration=0.2):
        self._raw.shakeCamera(float(intensity), float(duration))
    def set_camera_target(self, x, y, z=0.0):
        self._raw.setCameraTarget(float(x), float(y), float(z))
    def set_camera_pose(self, pose):
        fn = getattr(self._raw, "setCameraPose", None)
        if fn is not None:
            fn(_to_js_val(pose))
    def set_camera_mode(self, mode):
        self._raw.setCameraMode(mode)
    def get_camera_yaw(self):
        return float(self._raw.getCameraYaw())
    def get_camera_aim_ray(self):
        fn = getattr(self._raw, "getCameraAimRay", None)
        if fn is None:
            return None
        res = fn()
        return _to_py_dict(res) if res is not None else None
    def get_variable(self, name):
        return self._raw.getVariable(name)
    def set_variable(self, name, value):
        self._raw.setVariable(name, _to_js_val(value))
    def load_level(self, name_or_id):
        return bool(self._raw.loadLevel(name_or_id))
    def record_history(self):
        self._raw.recordHistory()
    def raycast(self, origin, direction, options=None):
        fn = getattr(self._raw, "raycast", None)
        if fn is None:
            return None
        if options is None:
            return fn(_to_js_val(origin), _to_js_val(direction))
        return fn(_to_js_val(origin), _to_js_val(direction), _to_js_val(options))
    def log(self, message, level="info", source="Script", entity_id=None):
        fn = getattr(self._raw, "log", None)
        if fn is not None:
            fn(str(message), level, source, entity_id)

def _clarity_create_entity(options=None):
    if options is None:
        return _js_create_entity()
    return _js_create_entity(_to_js_val(options))

def _clarity_apply_damage(target, amount, attacker_team, ctx, options=None):
    raw_ctx = ctx._raw if isinstance(ctx, _ContextProxy) else ctx
    if options is None:
        res = _js_apply_damage(target, float(amount), str(attacker_team), raw_ctx)
    else:
        res = _js_apply_damage(target, float(amount), str(attacker_team), raw_ctx, _to_js_val(options))
    return _to_py_dict(res)

def _clarity_spline_path(points, options=None, **kwargs):
    opts = {}
    if options is not None:
        opts.update(_to_py_dict(options) or {})
    if kwargs:
        opts.update(kwargs)
    return _js_create_spline_path(_to_js_val(list(points)), _to_js_val(opts))

def _clarity_basis_to_euler_xyz(rx, ry, rz, ux, uy, uz, fx, fy, fz):
    res = _js_basis_to_euler_xyz(rx, ry, rz, ux, uy, uz, fx, fy, fz)
    rx_o = float(res.rotationX)
    ry_o = float(res.rotationY)
    rz_o = float(res.rotationZ)
    return State(
        rotation_x=rx_o,
        rotation_y=ry_o,
        rotation_z=rz_o,
        rotationX=rx_o,
        rotationY=ry_o,
        rotationZ=rz_o,
    )

# from clarity import ... でも利用可能な仮想モジュール登録
_clarity_mod = types.ModuleType("clarity")
_clarity_mod.create_entity = _clarity_create_entity
_clarity_mod.apply_damage = _clarity_apply_damage
_clarity_mod.SplinePath = _clarity_spline_path
_clarity_mod.basis_to_euler_xyz = _clarity_basis_to_euler_xyz
_clarity_mod.State = State
sys.modules["clarity"] = _clarity_mod

_MAX_LOOP_ITERATIONS = 100000
_loop_counter = 0

def _reset_loop_guard():
    global _loop_counter
    _loop_counter = 0

def _clarity_loop_tick():
    global _loop_counter
    _loop_counter += 1
    if _loop_counter > _MAX_LOOP_ITERATIONS:
        raise TimeoutError(
            f"Loop iteration limit exceeded ({_MAX_LOOP_ITERATIONS}): 無限ループの可能性があります"
        )

class _LoopGuardTransformer(ast.NodeTransformer):
    def _wrap_body(self, node):
        self.generic_visit(node)
        if node.body:
            ref = node.body[0]
            tick_stmt = ast.Expr(
                value=ast.Call(
                    func=ast.Name(id="__clarity_loop_tick__", ctx=ast.Load()),
                    args=[],
                    keywords=[],
                )
            )
            ast.copy_location(tick_stmt, ref)
            ast.copy_location(tick_stmt.value, ref)
            ast.copy_location(tick_stmt.value.func, ref)
            node.body.insert(0, tick_stmt)
        return node

    def visit_While(self, node):
        return self._wrap_body(node)

    def visit_For(self, node):
        return self._wrap_body(node)

    def visit_AsyncFor(self, node):
        return self._wrap_body(node)

def _compile_script(code, filename="<script>"):
    tree = ast.parse(code, filename=filename)
    tree = _LoopGuardTransformer().visit(tree)
    ast.fix_missing_locations(tree)
    return compile(tree, filename, "exec")

def _create_namespace(compiled_code, log_fn, warn_fn, error_fn):
    def _log(*args):
        log_fn(_fmt_args(args))
    def _warn(*args):
        warn_fn(_fmt_args(args))
    def _error(*args):
        error_fn(_fmt_args(args))
    def _print(*args, sep=" ", end="\\n", **kwargs):
        log_fn(sep.join(str(a) for a in args))

    _reset_loop_guard()
    ns = {
        "__name__": "__clarity_script__",
        "__clarity_loop_tick__": _clarity_loop_tick,
        "create_entity": _clarity_create_entity,
        "apply_damage": _clarity_apply_damage,
        "SplinePath": _clarity_spline_path,
        "basis_to_euler_xyz": _clarity_basis_to_euler_xyz,
        "State": State,
        "print": _print,
        "log": _log,
        "warn": _warn,
        "error": _error,
    }
    exec(compiled_code, ns)
    return to_js(
        {
            "ns": ns,
            "on_start": ns.get("on_start") if callable(ns.get("on_start")) else None,
            "on_update": ns.get("on_update") if callable(ns.get("on_update")) else None,
            "on_collide": ns.get("on_collide") if callable(ns.get("on_collide")) else None,
        },
        depth=1,
        dict_converter=js.Object.fromEntries,
    )

def _create_state():
    return State()

def _wrap_context(raw_ctx):
    return _ContextProxy(raw_ctx)

def _state_safe_obj(state_obj):
    def _safe(v, depth=0):
        if depth > 4:
            return str(v)
        if v is None or isinstance(v, (bool, int, float, str)):
            return v
        if isinstance(v, dict):
            return {str(k): _safe(val, depth + 1) for k, val in list(v.items())[:50]}
        if isinstance(v, (list, tuple)):
            return [_safe(item, depth + 1) for item in list(v)[:30]]
        if isinstance(v, set):
            return [_safe(item, depth + 1) for item in list(v)[:30]]
        return f"<{type(v).__name__}>"
    return _safe(state_obj)

def _state_to_json(state_obj):
    try:
        return json.dumps(_state_safe_obj(state_obj), ensure_ascii=False)
    except Exception:
        return "{}"

def _safe_repr(val, depth=0):
    if val is None or isinstance(val, (bool, int)):
        return repr(val)
    if isinstance(val, float):
        if val != val or val == float("inf") or val == float("-inf"):
            return str(val)
        return str(round(val, 4))
    if isinstance(val, str):
        s = repr(val)
        return s if len(s) <= 80 else s[:77] + "..."
    if isinstance(val, JsProxy):
        try:
            name = getattr(val, "name", None)
            tr = getattr(val, "transform", None)
            if name is not None and tr is not None:
                return f"<Entity {name} ({round(float(tr.x), 2)}, {round(float(tr.y), 2)}, {round(float(tr.z), 2)})>"
        except Exception:
            pass
        try:
            arr_len = getattr(val, "length", None)
            if isinstance(arr_len, int) and not isinstance(val, str):
                if arr_len == 0:
                    return "[]"
                if depth >= 1:
                    return f"<list len={arr_len}>"
                items = list(val)[:8]
                inner = ", ".join(_safe_repr(item, depth + 1) for item in items)
                suffix = ", ..." if arr_len > 8 else ""
                return "[" + inner + suffix + "]"
        except Exception:
            pass
        try:
            s = str(val)
            return s if len(s) <= 80 else s[:77] + "..."
        except Exception:
            return "<JsProxy>"
    if isinstance(val, _ContextProxy):
        return "<GameContext>"
    if isinstance(val, _SceneProxy):
        return "<Scene>"
    if isinstance(val, _InputProxy):
        return "<Input>"
    if isinstance(val, _ParticlesProxy):
        return "<Particles>"
    if isinstance(val, _SoundProxy):
        return "<Sound>"
    if depth >= 1:
        return f"<{type(val).__name__}>"
    if isinstance(val, dict):
        items = list(val.items())[:8]
        inner = ", ".join(f"{k}: {_safe_repr(v, depth + 1)}" for k, v in items)
        suffix = ", ..." if len(val) > 8 else ""
        return "{" + inner + suffix + "}"
    if isinstance(val, (list, tuple)):
        items = list(val)[:8]
        inner = ", ".join(_safe_repr(v, depth + 1) for v in items)
        suffix = ", ..." if len(val) > 8 else ""
        lbr, rbr = ("[", "]") if isinstance(val, list) else ("(", ")")
        return lbr + inner + suffix + rbr
    if isinstance(val, set):
        items = list(val)[:8]
        inner = ", ".join(_safe_repr(v, depth + 1) for v in items)
        suffix = ", ..." if len(val) > 8 else ""
        return "{" + inner + suffix + "}"
    try:
        s = repr(val)
        return s if len(s) <= 96 else s[:93] + "..."
    except Exception:
        return f"<{type(val).__name__}>"

def _snapshot_locals(frame_locals):
    out = {}
    count = 0
    for k, v in frame_locals.items():
        if count >= 24:
            break
        if str(k).startswith("__"):
            continue
        out[str(k)] = _safe_repr(v)
        count += 1
    return out

def _snapshot_entity_kinematics(entity):
    try:
        t = entity.transform
        return (
            {
                "x": round(float(t.x), 3),
                "y": round(float(t.y), 3),
                "z": round(float(t.z), 3),
                "rotationX": round(float(t.rotationX), 3),
                "rotationY": round(float(t.rotationY), 3),
                "rotationZ": round(float(t.rotationZ), 3),
            },
            {
                "vx": round(float(entity.vx), 3),
                "vy": round(float(entity.vy), 3),
                "vz": round(float(entity.vz), 3),
            },
        )
    except Exception:
        return (
            {"x": 0.0, "y": 0.0, "z": 0.0, "rotationX": 0.0, "rotationY": 0.0, "rotationZ": 0.0},
            {"vx": 0.0, "vy": 0.0, "vz": 0.0},
        )

def _run_with_trace(
    fn,
    hook_kind,
    entity,
    py_ctx,
    dt_or_other,
    collisions,
    state_obj,
    frame_number,
    max_events,
    event_offset,
    call_id_offset,
    get_log_count,
):
    events = []
    call_history = []
    active_frames = []
    truncated = False
    next_call_id = int(call_id_offset)
    error_msg = None
    error_line = None
    max_ev = max(1, int(max_events))

    def _build_stack(curr_frame):
        frames = []
        f = curr_frame
        while f is not None and len(frames) < 16:
            if f.f_code.co_filename == "<script>":
                frames.append({
                    "func": f.f_code.co_name,
                    "line": int(f.f_lineno),
                    "locals": _snapshot_locals(f.f_locals),
                })
            f = f.f_back
        frames.reverse()
        return frames

    def _record_event(kind, frame, extra=None):
        nonlocal truncated
        if len(events) >= max_ev:
            truncated = True
            return None
        tr, vel = _snapshot_entity_kinematics(entity)
        try:
            st = _state_safe_obj(state_obj)
        except Exception:
            st = {}
        try:
            log_cnt = int(get_log_count())
        except Exception:
            log_cnt = 0
        ev = {
            "seq": int(event_offset) + len(events),
            "frameNumber": int(frame_number),
            "kind": kind,
            "func": frame.f_code.co_name,
            "line": int(frame.f_lineno),
            "depth": max(0, len(active_frames) - 1),
            "stack": _build_stack(frame),
            "state": st,
            "transform": tr,
            "velocity": vel,
            "logCount": log_cnt,
        }
        if extra:
            ev.update(extra)
        idx = int(event_offset) + len(events)
        events.append(ev)
        return idx

    def _tracer(frame, event, arg):
        nonlocal next_call_id, truncated
        if truncated:
            return None
        if frame.f_code.co_filename != "<script>":
            return None
        if event == "call":
            caller = active_frames[-1] if active_frames else None
            arg_names = frame.f_code.co_varnames[:frame.f_code.co_argcount]
            arg_parts = []
            for aname in arg_names[:5]:
                if aname in frame.f_locals:
                    arg_parts.append(f"{aname}={_safe_repr(frame.f_locals[aname], 1)}")
            if len(arg_names) > 5:
                arg_parts.append("...")
            depth = len(active_frames)
            hist_idx = len(call_history)
            ev_idx = _record_event("call", frame)
            if ev_idx is None:
                return None
            entry = {
                "id": next_call_id,
                "frameNumber": int(frame_number),
                "depth": depth,
                "func": frame.f_code.co_name,
                "line": int(frame.f_lineno),
                "callerFunc": caller["func"] if caller else None,
                "callerLine": caller["last_line"] if caller else None,
                "argsPreview": ", ".join(arg_parts),
                "eventIndex": ev_idx,
                "firstLineEventIndex": None,
            }
            next_call_id += 1
            call_history.append(entry)
            active_frames.append({
                "func": frame.f_code.co_name,
                "last_line": int(frame.f_lineno),
                "hist_idx": hist_idx,
            })
            return _tracer
        if event == "line":
            if active_frames:
                active_frames[-1]["last_line"] = int(frame.f_lineno)
            ev_idx = _record_event("line", frame)
            if ev_idx is None:
                return None
            if active_frames:
                hist_entry = call_history[active_frames[-1]["hist_idx"]]
                if hist_entry["firstLineEventIndex"] is None:
                    hist_entry["firstLineEventIndex"] = ev_idx
            return _tracer
        if event == "return":
            ret_str = _safe_repr(arg)
            _record_event("return", frame, {"returnPreview": ret_str})
            if active_frames:
                popped = active_frames.pop()
                call_history[popped["hist_idx"]]["returnPreview"] = ret_str
            return _tracer
        if event == "exception":
            exc_type, exc_val, _tb = arg
            exc_str = f"{exc_type.__name__}: {exc_val}"
            _record_event("exception", frame, {"exception": exc_str})
            if active_frames:
                call_history[active_frames[-1]["hist_idx"]]["exception"] = exc_str
            return _tracer
        return _tracer

    prev_trace = sys.gettrace()
    _reset_loop_guard()
    sys.settrace(_tracer)
    try:
        if hook_kind == "on_start":
            fn(entity, py_ctx, state_obj)
        elif hook_kind == "on_update":
            fn(entity, py_ctx, dt_or_other, collisions, state_obj)
        elif hook_kind == "on_collide":
            fn(entity, dt_or_other, py_ctx, state_obj)
    except Exception as e:
        tb_lines = traceback.extract_tb(e.__traceback__)
        for tb in reversed(tb_lines):
            if tb.filename == "<script>":
                error_line = int(tb.lineno)
                break
        last = f"{type(e).__name__}: {e}"
        error_msg = f"{last} (line {error_line})" if error_line else last
    finally:
        sys.settrace(prev_trace)

    return json.dumps(
        {
            "events": events,
            "callHistory": call_history,
            "truncated": truncated,
            "error": error_msg,
            "errorLine": error_line,
        },
        ensure_ascii=False,
    )

def _validate_syntax(code):
    if not code or not code.strip():
        return json.dumps({"valid": True})
    try:
        ast.parse(code, filename="<script>")
        return json.dumps({"valid": True})
    except SyntaxError as e:
        return json.dumps({
            "valid": False,
            "error": f"{type(e).__name__}: {e.msg}",
            "errorLine": e.lineno,
            "errorOffset": e.offset,
        }, ensure_ascii=False)

_FORBIDDEN_IMPORTS = {
    "js", "pyodide", "pyodide_js", "os", "sys", "subprocess", "socket",
    "ctypes", "shutil", "pathlib", "urllib", "http", "ftplib", "ssl",
    "importlib", "builtins", "io", "signal", "multiprocessing", "threading",
    "pickle", "marshal", "code", "codeop", "gc", "inspect", "webbrowser",
}
_FORBIDDEN_CALLS = {
    "eval", "exec", "compile", "__import__", "open", "input",
    "globals", "locals", "vars", "breakpoint",
}
_FORBIDDEN_DUNDER_ATTRS = {
    "__builtins__", "__globals__", "__locals__", "__subclasses__", "__class__",
    "__bases__", "__mro__", "__code__", "__closure__", "__dict__",
    "__loader__", "__spec__", "__import__", "__getattribute__",
    "__reduce__", "__reduce_ex__",
}
_FORBIDDEN_NAMES = {"__builtins__", "__import__", "__loader__", "__clarity_loop_tick__"}

def _has_loop_exit(stmts):
    stack = list(stmts)
    while stack:
        cur = stack.pop()
        if isinstance(cur, (ast.Break, ast.Return, ast.Raise)):
            return True
        if isinstance(cur, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef, ast.Lambda)):
            continue
        stack.extend(ast.iter_child_nodes(cur))
    return False

def _validate_safety(code):
    if not code or not code.strip():
        return json.dumps({"safe": True, "checkedByAst": True, "issues": []})
    try:
        tree = ast.parse(code, filename="<script>")
    except SyntaxError as e:
        return json.dumps({
            "safe": False,
            "checkedByAst": True,
            "issues": [{
                "code": "syntax_error",
                "message": f"{type(e).__name__}: {e.msg}",
                "line": e.lineno,
            }],
        }, ensure_ascii=False)

    issues = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                root = alias.name.split(".")[0]
                if root in _FORBIDDEN_IMPORTS:
                    issues.append({
                        "code": "forbidden_import",
                        "message": f"禁止されているモジュール import です: {alias.name}",
                        "line": getattr(node, "lineno", None),
                    })
        elif isinstance(node, ast.ImportFrom):
            if node.module:
                root = node.module.split(".")[0]
                if root in _FORBIDDEN_IMPORTS:
                    issues.append({
                        "code": "forbidden_import",
                        "message": f"禁止されているモジュール import です: {node.module}",
                        "line": getattr(node, "lineno", None),
                    })
        elif isinstance(node, ast.Call):
            if isinstance(node.func, ast.Name):
                fname = node.func.id
                if fname in _FORBIDDEN_CALLS:
                    issues.append({
                        "code": "forbidden_call",
                        "message": f"禁止されている関数呼び出しです: {fname}()",
                        "line": getattr(node, "lineno", None),
                    })
                elif fname in ("getattr", "setattr", "delattr", "hasattr") and len(node.args) >= 2:
                    arg1 = node.args[1]
                    if isinstance(arg1, ast.Constant) and isinstance(arg1.value, str):
                        if arg1.value in _FORBIDDEN_DUNDER_ATTRS or (arg1.value.startswith("__") and arg1.value.endswith("__")):
                            issues.append({
                                "code": "forbidden_attribute",
                                "message": f"禁止されている dunder 属性操作です: {fname}(..., {arg1.value!r})",
                                "line": getattr(node, "lineno", None),
                            })
        elif isinstance(node, ast.Attribute):
            if node.attr in _FORBIDDEN_DUNDER_ATTRS:
                issues.append({
                    "code": "forbidden_attribute",
                    "message": f"禁止されている属性アクセスです: .{node.attr}",
                    "line": getattr(node, "lineno", None),
                })
        elif isinstance(node, ast.Name):
            if node.id in _FORBIDDEN_NAMES:
                issues.append({
                    "code": "forbidden_name",
                    "message": f"禁止されている組み込み名です: {node.id}",
                    "line": getattr(node, "lineno", None),
                })
        elif isinstance(node, ast.While):
            if isinstance(node.test, ast.Constant) and bool(node.test.value):
                if not _has_loop_exit(node.body):
                    issues.append({
                        "code": "infinite_loop",
                        "message": "break / return / raise のない無限ループ（while True 等）は禁止されています。",
                        "line": getattr(node, "lineno", None),
                    })

    return json.dumps({
        "safe": len(issues) == 0,
        "checkedByAst": True,
        "issues": issues,
    }, ensure_ascii=False)

def _destroy_handle(obj):
    pass
`;

let customIndexURL: string | null = null;
let pyodideInstance: PyodideInstance | null = null;
let bootstrapApi: PyBootstrapApi | null = null;
let loadPromise: Promise<void> | null = null;
let loadError: string | null = null;
const statusListeners = new Set<() => void>();

function notifyPythonStatus(): void {
  for (const fn of statusListeners) {
    fn();
  }
}

export function setPyodideIndexURL(url: string | null): void {
  customIndexURL = url;
}

export function isPythonRuntimeReady(): boolean {
  return bootstrapApi !== null;
}

export function isPythonRuntimeLoading(): boolean {
  return loadPromise !== null && bootstrapApi === null && loadError === null;
}

export function getPythonRuntimeError(): string | null {
  return loadError;
}

export function onPythonRuntimeStatusChange(listener: () => void): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}

function isNodeRuntime(): boolean {
  const proc = (globalThis as { process?: { versions?: { node?: string } } }).process;
  return Boolean(proc?.versions?.node);
}

export async function preloadPythonRuntime(): Promise<void> {
  if (bootstrapApi) return;
  if (loadPromise) return loadPromise;

  loadError = null;
  notifyPythonStatus();

  loadPromise = (async () => {
    try {
      const pyodideMod = await import('pyodide');
      const loadOptions = isNodeRuntime()
        ? customIndexURL
          ? { indexURL: customIndexURL }
          : undefined
        : { indexURL: customIndexURL ?? './pyodide/' };

      const py = (await pyodideMod.loadPyodide(loadOptions)) as unknown as PyodideInstance;
      py.globals.set('_js_create_entity', (opts?: Parameters<typeof createEntity>[0]) =>
        createEntity(opts)
      );
      py.globals.set(
        '_js_apply_damage',
        (
          target: Entity,
          amount: number,
          attackerTeam: string,
          ctx: GameContext,
          opts?: Parameters<typeof applyDamage>[4]
        ) => applyDamage(target, amount, attackerTeam, ctx, opts)
      );
      py.globals.set(
        '_js_create_spline_path',
        (
          points: ConstructorParameters<typeof SplinePath>[0],
          opts?: ConstructorParameters<typeof SplinePath>[1]
        ) => new SplinePath(points, opts)
      );
      py.globals.set('_js_basis_to_euler_xyz', basisToEulerXYZ);

      py.runPython(CLARITY_PYTHON_BOOTSTRAP);

      pyodideInstance = py;
      bootstrapApi = {
        compile_script: py.globals.get('_compile_script') as PyBootstrapApi['compile_script'],
        create_namespace: py.globals.get('_create_namespace') as PyBootstrapApi['create_namespace'],
        create_state: py.globals.get('_create_state') as PyBootstrapApi['create_state'],
        wrap_context: py.globals.get('_wrap_context') as PyBootstrapApi['wrap_context'],
        state_to_json: py.globals.get('_state_to_json') as PyBootstrapApi['state_to_json'],
        run_with_trace: py.globals.get('_run_with_trace') as PyBootstrapApi['run_with_trace'],
        validate_syntax: py.globals.get('_validate_syntax') as PyBootstrapApi['validate_syntax'],
        validate_safety: py.globals.get('_validate_safety') as PyBootstrapApi['validate_safety'],
        reset_loop_guard: py.globals.get('_reset_loop_guard') as PyBootstrapApi['reset_loop_guard'],
        destroy_handle: py.globals.get('_destroy_handle') as PyBootstrapApi['destroy_handle'],
      };
      notifyPythonStatus();
    } catch (err) {
      loadError = err instanceof Error ? err.message : String(err);
      loadPromise = null;
      notifyPythonStatus();
      throw err;
    }
  })();

  return loadPromise;
}

export function validatePythonSyntax(code: string): PythonSyntaxCheckResult {
  if (!code.trim()) {
    return { valid: true };
  }
  if (!bootstrapApi) {
    return { valid: true };
  }
  const raw = bootstrapApi.validate_syntax(code);
  try {
    return JSON.parse(raw) as PythonSyntaxCheckResult;
  } catch {
    return { valid: true };
  }
}

/**
 * 外部 AI 生成コード等を受け入れる前に、CPython ast.walk() で
 * 危険な import / 呼び出し / dunder 脱出を静的ブロックする（未読込時は fail-closed）。
 */
export function validatePythonSafety(code: string): PythonSafetyResult {
  if (!code.trim()) {
    return { safe: true, checkedByAst: true, issues: [] };
  }
  if (!bootstrapApi) {
    return {
      safe: false,
      checkedByAst: false,
      issues: [
        {
          code: 'runtime_not_ready',
          message: 'Pyodide 未読込のため AST 安全検証が実行できません。',
        },
      ],
    };
  }
  const raw = bootstrapApi.validate_safety(code);
  try {
    return JSON.parse(raw) as PythonSafetyResult;
  } catch {
    return {
      safe: false,
      checkedByAst: true,
      issues: [{ code: 'syntax_error', message: 'AST 安全検証結果の解析に失敗しました。' }],
    };
  }
}

function formatPythonError(err: unknown): { message: string; errorLine?: number } {
  const raw = err instanceof Error ? err.message : String(err);
  const lines = raw.trim().split(/\r?\n/).filter(Boolean);
  const lastLine = lines[lines.length - 1] ?? raw;

  let errorLine: number | undefined;
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = lines[i].match(/File "<script>", line (\d+)/);
    if (m) {
      errorLine = Number(m[1]);
      break;
    }
  }

  return {
    message: errorLine ? `${lastLine} (line ${errorLine})` : lastLine,
    errorLine,
  };
}

interface EntityInstance {
  code: string;
  ns: { destroy?: () => void };
  onStart: ((self: Entity, ctx: unknown, state: unknown) => void) | null;
  onUpdate:
    | ((self: Entity, ctx: unknown, dt: number, collisions: CollisionEvent[], state: unknown) => void)
    | null;
  onCollide: ((self: Entity, other: Entity, ctx: unknown, state: unknown) => void) | null;
  state: { destroy?: () => void };
  started: boolean;
}

interface CompiledCacheEntry {
  compiled: unknown | null;
  compileError?: string;
  errorLine?: number;
}

export class ScriptRuntime {
  private static readonly MAX_COMPILED_CACHE = 64;
  private readonly compiledCache = new Map<string, CompiledCacheEntry>();
  private readonly instances = new Map<string, EntityInstance>();
  private readonly lastReportedErrors = new Map<string, string>();
  private cachedRawCtx: GameContext | null = null;
  private cachedPyCtx: { destroy?: () => void } | null = null;
  private activeScope: { entity: Entity; ctx: GameContext } | null = null;
  private loadingLogged = false;

  private destroyPyProxy(proxy: unknown): void {
    try {
      (proxy as { destroy?: () => void } | null)?.destroy?.();
    } catch {
      // ignore
    }
  }

  reset(): void {
    for (const inst of this.instances.values()) {
      this.destroyPyProxy(inst.onStart);
      this.destroyPyProxy(inst.onUpdate);
      this.destroyPyProxy(inst.onCollide);
      inst.onStart = null;
      inst.onUpdate = null;
      inst.onCollide = null;
      this.destroyPyProxy(inst.state);
      this.destroyPyProxy(inst.ns);
    }
    this.instances.clear();
    this.lastReportedErrors.clear();
    if (this.cachedPyCtx) {
      this.destroyPyProxy(this.cachedPyCtx);
      this.cachedPyCtx = null;
    }
    this.cachedRawCtx = null;
    this.activeScope = null;
    this.loadingLogged = false;
  }

  getCompiledCacheSize(): number {
    return this.compiledCache.size;
  }

  private emitLog(level: ConsoleLogLevel, msg: string): void {
    if (!this.activeScope) return;
    this.activeScope.ctx.log?.(
      msg,
      level,
      this.activeScope.entity.name,
      this.activeScope.entity.id
    );
  }

  private reportError(entity: Entity, ctx: GameContext, message: string): void {
    if (this.lastReportedErrors.get(entity.id) === message) {
      return;
    }
    this.lastReportedErrors.set(entity.id, message);
    ctx.log?.(message, 'error', entity.name, entity.id);
  }

  private setCacheEntry(code: string, entry: CompiledCacheEntry): void {
    if (this.compiledCache.has(code)) {
      this.compiledCache.delete(code);
    } else if (this.compiledCache.size >= ScriptRuntime.MAX_COMPILED_CACHE) {
      const oldest = this.compiledCache.keys().next().value;
      if (oldest !== undefined) {
        const evicted = this.compiledCache.get(oldest);
        try {
          (evicted?.compiled as { destroy?: () => void } | null)?.destroy?.();
        } catch {
          // ignore
        }
        this.compiledCache.delete(oldest);
      }
    }
    this.compiledCache.set(code, entry);
  }

  private getOrCompile(code: string): CompiledCacheEntry {
    const cached = this.compiledCache.get(code);
    if (cached) {
      this.compiledCache.delete(code);
      this.compiledCache.set(code, cached);
      return cached;
    }

    try {
      const compiled = bootstrapApi!.compile_script(code, '<script>');
      const entry: CompiledCacheEntry = { compiled };
      this.setCacheEntry(code, entry);
      return entry;
    } catch (err) {
      const formatted = formatPythonError(err);
      const entry: CompiledCacheEntry = {
        compiled: null,
        compileError: formatted.message,
        errorLine: formatted.errorLine,
      };
      this.setCacheEntry(code, entry);
      return entry;
    }
  }

  private getPyContext(ctx: GameContext): unknown {
    if (this.cachedRawCtx === ctx && this.cachedPyCtx) {
      return this.cachedPyCtx;
    }
    if (this.cachedPyCtx) {
      try {
        this.cachedPyCtx.destroy?.();
      } catch {
        // ignore
      }
    }
    this.cachedRawCtx = ctx;
    this.cachedPyCtx = bootstrapApi!.wrap_context(ctx);
    return this.cachedPyCtx;
  }

  private destroyInstance(entityId: string): void {
    const inst = this.instances.get(entityId);
    if (!inst) return;
    this.destroyPyProxy(inst.onStart);
    this.destroyPyProxy(inst.onUpdate);
    this.destroyPyProxy(inst.onCollide);
    this.destroyPyProxy(inst.state);
    this.destroyPyProxy(inst.ns);
    this.instances.delete(entityId);
  }

  getDebugState(entityId: string): Record<string, unknown> | null {
    const inst = this.instances.get(entityId);
    if (!inst || !bootstrapApi) return null;
    try {
      const rawJson = bootstrapApi.state_to_json(inst.state);
      return JSON.parse(rawJson) as Record<string, unknown>;
    } catch {
      return null;
    }
  }

  stepEntity(
    entity: Entity,
    script: ScriptBehavior,
    ctx: GameContext,
    dt: number,
    collisions: CollisionEvent[],
    collidedEntities: readonly Entity[],
    traceOptions?: ScriptTraceOptions
  ): void {
    if (!script.enabled || !script.code.trim()) {
      return;
    }

    if (!bootstrapApi || !pyodideInstance) {
      if (loadError) {
        script.lastError = `Python runtime failed to load: ${loadError}`;
        this.reportError(entity, ctx, script.lastError);
        return;
      }
      if (!this.loadingLogged) {
        this.loadingLogged = true;
        ctx.log?.('Python runtime (Pyodide) 読み込み中...', 'info', 'Python', entity.id);
      }
      void preloadPythonRuntime().catch(() => {
        // error recorded in loadError and reported on next tick
      });
      return;
    }

    const compiledEntry = this.getOrCompile(script.code);
    if (!compiledEntry.compiled) {
      script.lastError = compiledEntry.compileError;
      if (script.lastError) {
        this.reportError(entity, ctx, script.lastError);
      }
      return;
    }

    const prevScope = this.activeScope;
    this.activeScope = { entity, ctx };
    const pyCtx = this.getPyContext(ctx);

    try {
      let inst = this.instances.get(entity.id);
      if (!inst || inst.code !== script.code) {
        this.destroyInstance(entity.id);
        const logFn = (msg: unknown) => this.emitLog('info', String(msg));
        const warnFn = (msg: unknown) => this.emitLog('warn', String(msg));
        const errorFn = (msg: unknown) => this.emitLog('error', String(msg));
        const created = bootstrapApi.create_namespace(
          compiledEntry.compiled,
          logFn,
          warnFn,
          errorFn
        );
        inst = {
          code: script.code,
          ns: created.ns,
          onStart: created.on_start,
          onUpdate: created.on_update,
          onCollide: created.on_collide,
          state: bootstrapApi.create_state(),
          started: false,
        };
        this.instances.set(entity.id, inst);
      }

      const runHook = (
        hookKind: 'on_start' | 'on_update' | 'on_collide',
        fn: unknown,
        dtOrOther: unknown,
        colsArg: CollisionEvent[] | null,
        mergedTrace?: PythonFrameTrace
      ): boolean => {
        if (!fn) return true;
        if (!traceOptions || !mergedTrace) {
          bootstrapApi!.reset_loop_guard();
          if (hookKind === 'on_start') {
            (fn as (s: Entity, c: unknown, st: unknown) => void)(entity, pyCtx, inst!.state);
          } else if (hookKind === 'on_update') {
            (fn as (s: Entity, c: unknown, d: number, col: CollisionEvent[], st: unknown) => void)(
              entity,
              pyCtx,
              dtOrOther as number,
              colsArg ?? [],
              inst!.state
            );
          } else {
            (fn as (s: Entity, o: Entity, c: unknown, st: unknown) => void)(
              entity,
              dtOrOther as Entity,
              pyCtx,
              inst!.state
            );
          }
          return true;
        }
        const maxEvents = traceOptions.maxEvents ?? 4000;
        const remaining = Math.max(1, maxEvents - mergedTrace.events.length);
        if (mergedTrace.events.length >= maxEvents) {
          mergedTrace.truncated = true;
          return true;
        }
        const rawJson = bootstrapApi!.run_with_trace(
          fn,
          hookKind,
          entity,
          pyCtx,
          dtOrOther,
          colsArg,
          inst!.state,
          traceOptions.frameNumber,
          remaining,
          mergedTrace.events.length,
          mergedTrace.callHistory.length + 1,
          traceOptions.getLogCount ?? (() => 0)
        );
        const parsed = JSON.parse(rawJson) as PythonFrameTrace;
        mergedTrace.events.push(...parsed.events);
        mergedTrace.callHistory.push(...parsed.callHistory);
        if (parsed.truncated) mergedTrace.truncated = true;
        if (parsed.error) {
          mergedTrace.error = parsed.error;
          mergedTrace.errorLine = parsed.errorLine;
          return false;
        }
        return true;
      };

      const mergedTrace: PythonFrameTrace | undefined = traceOptions
        ? { events: [], callHistory: [], truncated: false }
        : undefined;

      if (!inst.started) {
        inst.started = true;
        if (!runHook('on_start', inst.onStart, null, null, mergedTrace)) {
          script.lastError = mergedTrace?.error;
          if (script.lastError) this.reportError(entity, ctx, script.lastError);
          traceOptions?.onTrace?.(mergedTrace!);
          return;
        }
      }

      if (!runHook('on_update', inst.onUpdate, dt, collisions, mergedTrace)) {
        script.lastError = mergedTrace?.error;
        if (script.lastError) this.reportError(entity, ctx, script.lastError);
        traceOptions?.onTrace?.(mergedTrace!);
        return;
      }

      if (inst.onCollide) {
        for (const other of collidedEntities) {
          if (!runHook('on_collide', inst.onCollide, other, null, mergedTrace)) {
            script.lastError = mergedTrace?.error;
            if (script.lastError) this.reportError(entity, ctx, script.lastError);
            traceOptions?.onTrace?.(mergedTrace!);
            return;
          }
        }
      }

      if (traceOptions && mergedTrace) {
        traceOptions.onTrace?.(mergedTrace);
      }

      script.lastError = undefined;
      this.lastReportedErrors.delete(entity.id);
    } catch (err) {
      const formatted = formatPythonError(err);
      script.lastError = formatted.message;
      this.reportError(entity, ctx, formatted.message);
    } finally {
      this.activeScope = prevScope;
    }
  }
}

export type ScriptPauseReason = 'breakpoint' | 'step' | 'exception' | 'frame_end' | 'max_frames';

export interface ScriptDebugStepResult {
  frameCount: number;
  transform: {
    x: number;
    y: number;
    z: number;
    rotationX: number;
    rotationY: number;
    rotationZ: number;
  };
  velocity: { vx: number; vy: number; vz: number };
  state: Record<string, unknown>;
  logs: ConsoleLogEntry[];
  error?: string;
  errorLine?: number;
  paused: boolean;
  pauseReason?: ScriptPauseReason;
  currentLine: number | null;
  currentFunc: string | null;
  callStack: ScriptTraceFrame[];
  callHistory: ScriptCallHistoryEntry[];
  traceIndex: number;
  traceLength: number;
  traceTruncated: boolean;
  canStepBack: boolean;
}

export interface ScriptDebugRunOptions {
  dt?: number;
  pressedKeys?: readonly string[];
  maxFrames?: number;
}

export interface ScriptDebugSession {
  step: (
    frames?: number,
    options?: { dt?: number; pressedKeys?: readonly string[] }
  ) => ScriptDebugStepResult;
  reset: () => void;
  setBreakpoints: (lines: readonly number[]) => void;
  runToBreakpoint: (options?: ScriptDebugRunOptions) => ScriptDebugStepResult;
  stepInto: (options?: { dt?: number; pressedKeys?: readonly string[] }) => ScriptDebugStepResult;
  stepOver: (options?: { dt?: number; pressedKeys?: readonly string[] }) => ScriptDebugStepResult;
  stepOut: (options?: { dt?: number; pressedKeys?: readonly string[] }) => ScriptDebugStepResult;
  stepBack: () => ScriptDebugStepResult;
  jumpToEvent: (eventIndex: number) => ScriptDebugStepResult;
}

const MAX_CALL_HISTORY_ENTRIES = 200;

/**
 * 本番シーンへ影響を与えずに Python スクリプトをブレイクポイント・ステップ実行・
 * コールスタック・呼び出し階層履歴付きでデバッグできるサンドボックスを生成する。
 */
export function createScriptDebugSession(options: {
  code: string;
  entityTemplate?: Entity;
}): ScriptDebugSession {
  const runtime = new ScriptRuntime();
  const baseEntity = options.entityTemplate
    ? cloneEntity(options.entityTemplate)
    : createEntity({ name: 'DebugEntity', tag: 'player' });

  let scene = new Scene();
  let entity = cloneEntity(baseEntity);
  let logs: ConsoleLogEntry[] = [];
  let frameCount = 0;
  let nextLogId = 1;
  let nextCallHistoryGlobalId = 1;
  let hudState = { phase: 'playing' as const, score: 0, timeLeft: 60, message: '' };
  let prevKeys = new Set<string>();
  const breakpoints = new Set<number>();
  let traceEvents: ScriptTraceEvent[] = [];
  let traceCursor = -1;
  let traceTruncated = false;
  let callHistory: ScriptCallHistoryEntry[] = [];
  let lastError: string | undefined;
  let lastErrorLine: number | undefined;

  const sound = new SoundManager();
  sound.setMuted(true);
  const particles = new ParticleSystem();
  const realInput = new InputManager();

  const initSandbox = (): void => {
    runtime.reset();
    scene = new Scene();
    entity = scene.add(cloneEntity(baseEntity));
    logs = [];
    frameCount = 0;
    nextLogId = 1;
    nextCallHistoryGlobalId = 1;
    prevKeys = new Set<string>();
    hudState = { phase: 'playing', score: 0, timeLeft: 60, message: '' };
    traceEvents = [];
    traceCursor = -1;
    traceTruncated = false;
    callHistory = [];
    lastError = undefined;
    lastErrorLine = undefined;
  };
  initSandbox();

  const makeMockCtx = (currentKeys: Set<string>, pressedNow: Set<string>): GameContext => {
    const mockInput = {
      isDown: (code: string) => currentKeys.has(code),
      isAnyDown: (codes: readonly string[]) => codes.some((c) => currentKeys.has(c)),
      wasPressed: (code: string) => pressedNow.has(code),
      wasAnyPressed: (codes: readonly string[]) => codes.some((c) => pressedNow.has(c)),
      wasReleased: (code: string) => prevKeys.has(code) && !currentKeys.has(code),
      getAxis: () => 0,
      attach: () => {},
      detach: () => {},
      endFrame: () => {},
      reset: () => {},
    } as unknown as InputManager;

    return {
      scene,
      input: mockInput ?? realInput,
      particles,
      sound,
      setHud: (partial) => {
        hudState = { ...hudState, ...partial } as typeof hudState;
      },
      getHud: () => ({ ...hudState }),
      shakeCamera: () => {},
      setCameraTarget: () => {},
      setCameraPose: () => {},
      setCameraMode: () => {},
      getCameraYaw: () => 0,
      getVariable: (name) => scene.getVariable(name),
      setVariable: (name, value: VariableValue) => scene.setVariable(name, value),
      loadLevel: () => false,
      recordHistory: () => {},
      raycast: (origin, dir, opts) => raycastScene(scene, origin, dir, opts),
      log: (
        message: string,
        level: ConsoleLogLevel = 'info',
        source = entity.name,
        entityId = entity.id
      ) => {
        logs.push({
          id: nextLogId++,
          timestamp: Date.now(),
          level,
          source,
          entityId,
          message,
        });
        if (logs.length > 100) logs.shift();
      },
    };
  };

  const hasPreviousLineEvent = (): boolean => {
    for (let i = traceCursor - 1; i >= 0; i--) {
      if (traceEvents[i].kind === 'line') return true;
    }
    return false;
  };

  const buildResult = (
    paused: boolean,
    pauseReason: ScriptPauseReason | undefined,
    overrideError?: string,
    overrideErrorLine?: number
  ): ScriptDebugStepResult => {
    const ev = traceCursor >= 0 && traceCursor < traceEvents.length ? traceEvents[traceCursor] : null;
    const t = entity.transform;
    const visibleLogs =
      ev !== null ? logs.slice(0, Math.min(logs.length, ev.logCount)) : logs.slice();
    return {
      frameCount,
      transform: ev
        ? { ...ev.transform }
        : {
            x: Number(t.x.toFixed(3)),
            y: Number(t.y.toFixed(3)),
            z: Number(t.z.toFixed(3)),
            rotationX: Number(t.rotationX.toFixed(3)),
            rotationY: Number(t.rotationY.toFixed(3)),
            rotationZ: Number(t.rotationZ.toFixed(3)),
          },
      velocity: ev
        ? { ...ev.velocity }
        : {
            vx: Number(entity.vx.toFixed(3)),
            vy: Number(entity.vy.toFixed(3)),
            vz: Number(entity.vz.toFixed(3)),
          },
      state: ev ? { ...ev.state } : (runtime.getDebugState(entity.id) ?? {}),
      logs: visibleLogs,
      error: overrideError ?? lastError,
      errorLine: overrideErrorLine ?? lastErrorLine,
      paused,
      pauseReason,
      currentLine: ev ? ev.line : null,
      currentFunc: ev ? ev.func : null,
      callStack: ev ? ev.stack.map((f) => ({ ...f, locals: { ...f.locals } })) : [],
      callHistory: callHistory.slice(),
      traceIndex: traceCursor,
      traceLength: traceEvents.length,
      traceTruncated,
      canStepBack: hasPreviousLineEvent(),
    };
  };

  const ensureReadyAndValid = (): { ok: boolean; error?: string; errorLine?: number } => {
    const syntax = validatePythonSyntax(options.code);
    if (!syntax.valid) {
      return { ok: false, error: syntax.error, errorLine: syntax.errorLine };
    }
    if (!isPythonRuntimeReady()) {
      void preloadPythonRuntime().catch(() => {});
      return {
        ok: false,
        error: getPythonRuntimeError()
          ? `Python runtime failed to load: ${getPythonRuntimeError()}`
          : 'Python runtime (Pyodide) を読み込み中です。完了後にもう一度実行してください。',
      };
    }
    return { ok: true };
  };

  const runSingleFrame = (
    dt: number,
    pressedKeys: readonly string[] | undefined,
    withTrace: boolean
  ): void => {
    const currentKeys = new Set(pressedKeys ?? []);
    const pressedNow = new Set<string>();
    for (const k of currentKeys) {
      if (!prevKeys.has(k)) pressedNow.add(k);
    }
    const ctx = makeMockCtx(currentKeys, pressedNow);
    const scriptData: ScriptBehavior = {
      enabled: true,
      code: options.code,
      language: 'python',
    };
    const nextFrameNum = frameCount + 1;
    let captured: PythonFrameTrace | null = null;
    runtime.stepEntity(
      entity,
      scriptData,
      ctx,
      dt,
      [],
      [],
      withTrace
        ? {
            frameNumber: nextFrameNum,
            maxEvents: 4000,
            getLogCount: () => logs.length,
            onTrace: (t) => {
              captured = t;
            },
          }
        : undefined
    );
    frameCount = nextFrameNum;
    prevKeys = new Set(currentKeys);
    lastError = scriptData.lastError;
    lastErrorLine = undefined;
    if (lastError) {
      const m = lastError.match(/\(line (\d+)\)/);
      if (m) lastErrorLine = Number(m[1]);
    }
    if (captured) {
      const trace = captured as PythonFrameTrace;
      traceEvents = trace.events;
      traceTruncated = trace.truncated;
      traceCursor = -1;
      for (const entry of trace.callHistory) {
        callHistory.push({
          ...entry,
          id: nextCallHistoryGlobalId++,
        });
      }
      if (callHistory.length > MAX_CALL_HISTORY_ENTRIES) {
        callHistory = callHistory.slice(callHistory.length - MAX_CALL_HISTORY_ENTRIES);
      }
      if (trace.error) {
        lastError = trace.error;
        lastErrorLine = trace.errorLine;
      }
    }
  };

  const findNextLineEvent = (
    startIdx: number,
    predicate: (ev: ScriptTraceEvent) => boolean
  ): number => {
    for (let i = Math.max(0, startIdx); i < traceEvents.length; i++) {
      const ev = traceEvents[i];
      if (ev.kind === 'line' && predicate(ev)) {
        return i;
      }
    }
    return -1;
  };

  const findUncaughtExceptionIndex = (): number => {
    for (let i = traceEvents.length - 1; i >= 0; i--) {
      const ev = traceEvents[i];
      if (ev.kind === 'exception' && (lastErrorLine === undefined || ev.line === lastErrorLine)) {
        return i;
      }
    }
    for (let i = traceEvents.length - 1; i >= 0; i--) {
      if (traceEvents[i].kind === 'exception') return i;
    }
    return -1;
  };

  const findFirstBreakpointOrEnd = (): { idx: number; reason: ScriptPauseReason } => {
    if (breakpoints.size > 0) {
      const hitIdx = findNextLineEvent(0, (ev) => breakpoints.has(ev.line));
      if (hitIdx !== -1) return { idx: hitIdx, reason: 'breakpoint' };
    }
    if (lastError) {
      const excIdx = findUncaughtExceptionIndex();
      if (excIdx !== -1) return { idx: excIdx, reason: 'exception' };
    }
    return { idx: traceEvents.length - 1, reason: lastError ? 'exception' : 'frame_end' };
  };

  const step = (
    frames = 1,
    stepOpts?: { dt?: number; pressedKeys?: readonly string[] }
  ): ScriptDebugStepResult => {
    const dt = stepOpts?.dt ?? 1 / 60;
    const runCount = Math.max(1, Math.min(120, Math.floor(frames)));
    const check = ensureReadyAndValid();
    if (!check.ok) {
      return buildResult(false, undefined, check.error, check.errorLine);
    }

    for (let i = 0; i < runCount; i++) {
      const isLast = i === runCount - 1;
      runSingleFrame(dt, stepOpts?.pressedKeys, isLast);
      if (lastError) break;
    }
    traceCursor = traceEvents.length > 0 ? traceEvents.length - 1 : -1;
    return buildResult(false, lastError ? 'exception' : 'frame_end');
  };

  const setBreakpoints = (lines: readonly number[]): void => {
    breakpoints.clear();
    for (const ln of lines) {
      if (Number.isInteger(ln) && ln >= 1) breakpoints.add(ln);
    }
  };

  const runToBreakpoint = (runOpts?: ScriptDebugRunOptions): ScriptDebugStepResult => {
    const dt = runOpts?.dt ?? 1 / 60;
    const maxFrames = Math.max(1, Math.min(120, Math.floor(runOpts?.maxFrames ?? 60)));
    const check = ensureReadyAndValid();
    if (!check.ok) {
      return buildResult(false, undefined, check.error, check.errorLine);
    }

    // 現在のフレーム内で一時停止中なら、残りのイベントからブレイクポイントを探す
    if (traceCursor >= 0 && traceCursor < traceEvents.length - 1) {
      const hitIdx =
        breakpoints.size > 0
          ? findNextLineEvent(traceCursor + 1, (ev) => breakpoints.has(ev.line))
          : -1;
      if (hitIdx !== -1) {
        traceCursor = hitIdx;
        return buildResult(true, 'breakpoint');
      }
      if (lastError) {
        traceCursor = traceEvents.length - 1;
        return buildResult(true, 'exception');
      }
    }

    for (let f = 0; f < maxFrames; f++) {
      runSingleFrame(dt, runOpts?.pressedKeys, true);
      if (breakpoints.size > 0) {
        const hitIdx = findNextLineEvent(0, (ev) => breakpoints.has(ev.line));
        if (hitIdx !== -1) {
          traceCursor = hitIdx;
          return buildResult(true, 'breakpoint');
        }
      }
      if (lastError) {
        const excIdx = findUncaughtExceptionIndex();
        traceCursor = excIdx !== -1 ? excIdx : traceEvents.length - 1;
        return buildResult(true, 'exception');
      }
      if (breakpoints.size === 0) {
        const stop = findFirstBreakpointOrEnd();
        traceCursor = stop.idx;
        return buildResult(false, stop.reason);
      }
    }

    traceCursor = traceEvents.length > 0 ? traceEvents.length - 1 : -1;
    return buildResult(false, 'max_frames');
  };

  const enterFirstLineOfNextFrame = (stepOpts?: {
    dt?: number;
    pressedKeys?: readonly string[];
  }): ScriptDebugStepResult => {
    const dt = stepOpts?.dt ?? 1 / 60;
    const check = ensureReadyAndValid();
    if (!check.ok) {
      return buildResult(false, undefined, check.error, check.errorLine);
    }
    runSingleFrame(dt, stepOpts?.pressedKeys, true);
    const firstLine = findNextLineEvent(0, () => true);
    if (firstLine !== -1) {
      traceCursor = firstLine;
      return buildResult(true, 'step');
    }
    traceCursor = traceEvents.length > 0 ? traceEvents.length - 1 : -1;
    return buildResult(Boolean(lastError), lastError ? 'exception' : 'frame_end');
  };

  const stepInto = (stepOpts?: {
    dt?: number;
    pressedKeys?: readonly string[];
  }): ScriptDebugStepResult => {
    if (traceCursor < 0 || traceCursor >= traceEvents.length - 1) {
      return enterFirstLineOfNextFrame(stepOpts);
    }
    const nextIdx = findNextLineEvent(traceCursor + 1, () => true);
    if (nextIdx !== -1) {
      traceCursor = nextIdx;
      return buildResult(true, breakpoints.has(traceEvents[nextIdx].line) ? 'breakpoint' : 'step');
    }
    return enterFirstLineOfNextFrame(stepOpts);
  };

  const stepOver = (stepOpts?: {
    dt?: number;
    pressedKeys?: readonly string[];
  }): ScriptDebugStepResult => {
    if (traceCursor < 0 || traceCursor >= traceEvents.length - 1) {
      return enterFirstLineOfNextFrame(stepOpts);
    }
    const baseDepth = traceEvents[traceCursor].depth;
    const nextIdx = findNextLineEvent(
      traceCursor + 1,
      (ev) => ev.depth <= baseDepth || breakpoints.has(ev.line)
    );
    if (nextIdx !== -1) {
      traceCursor = nextIdx;
      return buildResult(true, breakpoints.has(traceEvents[nextIdx].line) ? 'breakpoint' : 'step');
    }
    traceCursor = traceEvents.length - 1;
    return buildResult(Boolean(lastError), lastError ? 'exception' : 'frame_end');
  };

  const stepOut = (stepOpts?: {
    dt?: number;
    pressedKeys?: readonly string[];
  }): ScriptDebugStepResult => {
    if (traceCursor < 0 || traceCursor >= traceEvents.length - 1) {
      return enterFirstLineOfNextFrame(stepOpts);
    }
    const baseDepth = traceEvents[traceCursor].depth;
    const nextIdx = findNextLineEvent(
      traceCursor + 1,
      (ev) => ev.depth < baseDepth || breakpoints.has(ev.line)
    );
    if (nextIdx !== -1) {
      traceCursor = nextIdx;
      return buildResult(true, breakpoints.has(traceEvents[nextIdx].line) ? 'breakpoint' : 'step');
    }
    traceCursor = traceEvents.length - 1;
    return buildResult(Boolean(lastError), lastError ? 'exception' : 'frame_end');
  };

  const stepBack = (): ScriptDebugStepResult => {
    for (let i = traceCursor - 1; i >= 0; i--) {
      if (traceEvents[i].kind === 'line') {
        traceCursor = i;
        return buildResult(true, 'step');
      }
    }
    return buildResult(traceCursor >= 0, traceCursor >= 0 ? 'step' : undefined);
  };

  const jumpToEvent = (eventIndex: number): ScriptDebugStepResult => {
    if (traceEvents.length === 0) return buildResult(false, undefined);
    const clamped = Math.max(0, Math.min(traceEvents.length - 1, Math.floor(eventIndex)));
    traceCursor = clamped;
    return buildResult(true, 'step');
  };

  return {
    step,
    reset: initSandbox,
    setBreakpoints,
    runToBreakpoint,
    stepInto,
    stepOver,
    stepOut,
    stepBack,
    jumpToEvent,
  };
}
