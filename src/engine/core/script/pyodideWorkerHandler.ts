import { SplinePath } from '../Path';
import {
  normalizeTerrainConfig,
  sampleTerrainLocalHeight,
  type NormalizedTerrainConfig,
} from '../Terrain';
import { CLARITY_PYTHON_BOOTSTRAP } from './pythonBootstrap';
import type {
  PythonWorkerRequest,
  PythonWorkerResponse,
  WorkerScriptAnalysisEntry,
  WorkerScriptStepResult,
  WorkerWorldSnapshot,
} from './pyodideWorkerProtocol';
import type {
  PythonApiDiagnosticResult,
  PythonSafetyResult,
  PythonSyntaxCheckResult,
} from '../ScriptRuntime';

interface WorkerPyodide {
  runPython: (code: string) => unknown;
  globals: {
    get: (name: string) => unknown;
    set: (name: string, value: unknown) => void;
  };
}

interface WorkerTerrainEntry {
  id: string;
  x: number;
  y: number;
  z: number;
  terrain: NormalizedTerrainConfig;
}

/**
 * Pyodide WebWorker 内で実行する純 Python スナップショット・ランタイムアダプタ。
 * JS/Wasm 間の externref を一切経由せず、JSON 文字列でスナップショットを受け取り、
 * ミューテーション差分 JSON を返すため、iOS WebKit でも数値破損せず安全かつ高速に動作する。
 */
const CLARITY_WORKER_PYTHON_ADAPTER = `
import json as _w_json
import math as _w_math

class _WAttrDict(dict):
    def __getattr__(self, name):
        if name.startswith("_"):
            raise AttributeError(name)
        if name in self:
            return self[name]
        raise AttributeError(name)

    def __setattr__(self, name, value):
        self[name] = value

def _w_to_plain(obj):
    if isinstance(obj, dict):
        return {str(k): _w_to_plain(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [_w_to_plain(item) for item in obj]
    if isinstance(obj, float):
        return obj if _w_math.isfinite(obj) else 0.0
    return obj

class _WTrackedDict(dict):
    def __init__(self, initial, on_mutate):
        super().__init__()
        object.__setattr__(self, "_on_mutate", on_mutate)
        for k, v in initial.items():
            dict.__setitem__(self, k, _w_wrap_tracked(v, on_mutate))

    def _notify(self):
        cb = object.__getattribute__(self, "_on_mutate")
        if cb is not None:
            cb()

    def __getattr__(self, name):
        if name.startswith("_"):
            raise AttributeError(name)
        if name in self:
            return self[name]
        raise AttributeError(name)

    def __setattr__(self, name, value):
        if name.startswith("_"):
            object.__setattr__(self, name, value)
            return
        self[name] = value

    def __setitem__(self, key, value):
        cb = object.__getattribute__(self, "_on_mutate")
        dict.__setitem__(self, key, _w_wrap_tracked(value, cb))
        self._notify()

    def __delitem__(self, key):
        dict.__delitem__(self, key)
        self._notify()

    def update(self, *args, **kwargs):
        cb = object.__getattribute__(self, "_on_mutate")
        other = dict(*args, **kwargs)
        for k, v in other.items():
            dict.__setitem__(self, k, _w_wrap_tracked(v, cb))
        self._notify()

    def pop(self, *args):
        res = dict.pop(self, *args)
        self._notify()
        return res

    def clear(self):
        dict.clear(self)
        self._notify()

def _w_wrap_tracked(obj, on_mutate):
    if isinstance(obj, dict):
        return _WTrackedDict(obj, on_mutate)
    if isinstance(obj, list):
        return [_w_wrap_tracked(item, on_mutate) for item in obj]
    return obj

class _WComponentsDict(dict):
    def __init__(self, initial, owner):
        super().__init__()
        object.__setattr__(self, "_owner", owner)
        self._replace_all(initial)

    def _replace_all(self, initial):
        dict.clear(self)
        owner = object.__getattribute__(self, "_owner")
        if isinstance(initial, dict):
            for k, v in initial.items():
                key = str(k)
                def _make_cb(comp_key=key):
                    def _cb():
                        val = dict.get(self, comp_key)
                        owner._record_component(comp_key, _w_to_plain(val))
                    return _cb
                dict.__setitem__(self, key, _w_wrap_tracked(v, _make_cb()))

    def __getattr__(self, name):
        if name.startswith("_"):
            raise AttributeError(name)
        if name in self:
            return self[name]
        raise AttributeError(name)

    def __setattr__(self, name, value):
        if name.startswith("_"):
            object.__setattr__(self, name, value)
            return
        self[name] = value

    def __setitem__(self, key, value):
        k = str(key)
        owner = object.__getattribute__(self, "_owner")
        def _cb(comp_key=k):
            val = dict.get(self, comp_key)
            owner._record_component(comp_key, _w_to_plain(val))
        dict.__setitem__(self, k, _w_wrap_tracked(value, _cb))
        owner._record_component(k, _w_to_plain(value))

class _WTransform:
    def __init__(self, data, owner):
        object.__setattr__(self, "_data", dict(data))
        object.__setattr__(self, "_owner", owner)

    def _refresh(self, data):
        d = object.__getattribute__(self, "_data")
        d.clear()
        if isinstance(data, dict):
            d.update(data)

    def __getattr__(self, name):
        d = object.__getattribute__(self, "_data")
        if name in d:
            return d[name]
        raise AttributeError(name)

    def __setattr__(self, name, value):
        d = object.__getattribute__(self, "_data")
        if isinstance(value, (int, float)) and _w_math.isfinite(value):
            val = float(value)
            if d.get(name) == val:
                return
            d[name] = val
            object.__getattribute__(self, "_owner")._record_transform(name, val)

_W_RENDERABLE_DEFAULTS = {
    "type": "box3d",
    "color": "#ffffff",
    "visible": True,
    "emissive": None,
    "emissiveIntensity": 0.0,
    "opacity": 1.0,
    "metalness": 0.0,
    "roughness": 0.5,
    "visualPreset": None,
    "blockPreset": None,
    "castShadow": True,
    "receiveShadow": True,
    "modelUrl": None,
    "textureUrl": None,
}

_W_RENDERABLE_BOOL_KEYS = {"visible", "castShadow", "receiveShadow"}
_W_RENDERABLE_NUM_KEYS = {"emissiveIntensity", "opacity", "metalness", "roughness"}

class _WRenderable:
    def __init__(self, data, owner):
        object.__setattr__(self, "_data", dict(data))
        object.__setattr__(self, "_owner", owner)

    def _refresh(self, data):
        d = object.__getattribute__(self, "_data")
        d.clear()
        if isinstance(data, dict):
            d.update(data)

    def __getattr__(self, name):
        d = object.__getattribute__(self, "_data")
        if name in d:
            return d[name]
        if name in _W_RENDERABLE_DEFAULTS:
            return _W_RENDERABLE_DEFAULTS[name]
        raise AttributeError(name)

    def __setattr__(self, name, value):
        d = object.__getattribute__(self, "_data")
        owner = object.__getattribute__(self, "_owner")
        if name in _W_RENDERABLE_BOOL_KEYS:
            val = bool(value)
        elif name in _W_RENDERABLE_NUM_KEYS:
            if not isinstance(value, (int, float)) or not _w_math.isfinite(value):
                return
            val = float(value)
        elif value is None:
            val = None
        elif isinstance(value, (bool, int, float)):
            val = value
        else:
            val = str(value)
        d[name] = val
        owner._record_renderable(name, val)

def _w_extract_renderable_dict(snap):
    r = snap.get("renderable")
    if isinstance(r, dict):
        out = dict(r)
        out.setdefault("type", snap.get("renderType", "box3d"))
        out.setdefault("color", snap.get("color", "#ffffff"))
        out.setdefault("visible", bool(snap.get("visible", True)))
        return out
    return {
        "type": snap.get("renderType", "box3d"),
        "color": snap.get("color", "#ffffff"),
        "visible": bool(snap.get("visible", True)),
    }

class _WEntity:
    def __init__(self, snap, is_spawned=False, spawn_opts=None):
        object.__setattr__(self, "_snap", dict(snap))
        object.__setattr__(self, "_is_spawned", bool(is_spawned))
        object.__setattr__(self, "_spawn_opts", spawn_opts)
        object.__setattr__(self, "_transform", _WTransform(snap.get("transform", {}), self))
        object.__setattr__(self, "_renderable", _WRenderable(_w_extract_renderable_dict(snap), self))
        object.__setattr__(self, "_components", _WComponentsDict(snap.get("components", {}), self))

    def _refresh(self, snap):
        s = object.__getattribute__(self, "_snap")
        s.clear()
        s.update(snap)
        object.__setattr__(self, "_is_spawned", False)
        object.__setattr__(self, "_spawn_opts", None)
        object.__getattribute__(self, "_transform")._refresh(snap.get("transform", {}))
        object.__getattribute__(self, "_renderable")._refresh(_w_extract_renderable_dict(snap))
        object.__getattribute__(self, "_components")._replace_all(snap.get("components", {}))

    def _record_transform(self, key, val):
        if object.__getattribute__(self, "_is_spawned"):
            opts = object.__getattribute__(self, "_spawn_opts")
            if opts is not None:
                opts.setdefault("transform", {})[key] = val
                return
        eid = object.__getattribute__(self, "_snap")["id"]
        _w_active_mutations.setdefault(eid, {}).setdefault("transform", {})[key] = val

    def _record_renderable(self, key, val):
        if object.__getattribute__(self, "_is_spawned"):
            opts = object.__getattribute__(self, "_spawn_opts")
            if opts is not None:
                opts.setdefault("renderable", {})[key] = val
                return
        eid = object.__getattribute__(self, "_snap")["id"]
        m = _w_active_mutations.setdefault(eid, {})
        m.setdefault("renderable", {})[key] = val
        if key == "color" and isinstance(val, str):
            m["color"] = val
        elif key == "visible":
            m["visible"] = bool(val)

    def _record_component(self, comp_key, val):
        if comp_key == "script":
            return
        if object.__getattribute__(self, "_is_spawned"):
            opts = object.__getattribute__(self, "_spawn_opts")
            if opts is not None:
                opts.setdefault("components", {})[comp_key] = val
                return
        eid = object.__getattribute__(self, "_snap")["id"]
        _w_active_mutations.setdefault(eid, {}).setdefault("components", {})[comp_key] = val

    def __getattr__(self, name):
        if name == "transform":
            return object.__getattribute__(self, "_transform")
        if name == "renderable":
            return object.__getattribute__(self, "_renderable")
        if name == "components":
            return object.__getattribute__(self, "_components")
        snap = object.__getattribute__(self, "_snap")
        if name in snap:
            return snap[name]
        if name == "physicsDirty":
            return False
        if name == "colliderShape":
            return "box"
        raise AttributeError(name)

    def __setattr__(self, name, value):
        snap = object.__getattribute__(self, "_snap")
        is_spawned = object.__getattribute__(self, "_is_spawned")
        spawn_opts = object.__getattribute__(self, "_spawn_opts")
        eid = snap["id"]
        if name in ("vx", "vy", "vz", "gravityScale"):
            if isinstance(value, (int, float)) and _w_math.isfinite(value):
                val = float(value)
                snap[name] = val
                if is_spawned and spawn_opts is not None:
                    spawn_opts[name] = val
                else:
                    _w_active_mutations.setdefault(eid, {})[name] = val
        elif name in ("name", "tag"):
            val = str(value)
            snap[name] = val
            if is_spawned and spawn_opts is not None:
                spawn_opts[name] = val
            else:
                _w_active_mutations.setdefault(eid, {})[name] = val
        elif name in ("isStatic", "isTrigger", "physicsDirty"):
            val = bool(value)
            snap[name] = val
            if is_spawned and spawn_opts is not None:
                spawn_opts[name] = val
            else:
                _w_active_mutations.setdefault(eid, {})[name] = val

class _WInput:
    def __init__(self, snap):
        self._down = set(snap.get("downKeys", []))
        self._pressed = set(snap.get("pressedKeys", []))
        self._released = set(snap.get("releasedKeys", []))
        self._axes = dict(snap.get("axes", {}))

    def is_down(self, code):
        return str(code) in self._down

    def is_any_down(self, codes):
        return any(str(c) in self._down for c in codes)

    def was_pressed(self, code):
        return str(code) in self._pressed

    def was_any_pressed(self, codes):
        return any(str(c) in self._pressed for c in codes)

    def was_released(self, code):
        return str(code) in self._released

    def get_axis(self, name):
        v = self._axes.get(str(name), 0.0)
        return float(v) if isinstance(v, (int, float)) else 0.0

class _WScene:
    def __init__(self, entities_by_id, env, variables, spawned_list, removed_list, env_patch, var_updates):
        self._entities = entities_by_id
        self._env = dict(env)
        self._vars = dict(variables)
        self._spawned = spawned_list
        self._removed = removed_list
        self._env_patch = env_patch
        self._var_updates = var_updates

    def get(self, entity_id):
        return self._entities.get(str(entity_id))

    def has(self, entity_id):
        return str(entity_id) in self._entities

    def get_all(self):
        return list(self._entities.values())

    def find_by_tag(self, tag):
        t = str(tag)
        return [e for e in self._entities.values() if e.tag == t]

    def find_one_by_tag(self, tag):
        t = str(tag)
        for e in self._entities.values():
            if e.tag == t:
                return e
        return None

    def find_by_component(self, key):
        k = str(key)
        return [e for e in self._entities.values() if k in e.components]

    def add(self, entity):
        if isinstance(entity, _WEntity):
            opts = object.__getattribute__(entity, "_spawn_opts")
            if opts is not None:
                self._spawned.append(opts)
            self._entities[entity.id] = entity
            return entity
        if isinstance(entity, dict):
            self._spawned.append(dict(entity))
            return entity
        return entity

    def remove(self, entity_id):
        eid = str(entity_id)
        if eid in self._entities:
            del self._entities[eid]
            self._removed.append(eid)
            return True
        return False

    def get_children(self, parent_id):
        pid = str(parent_id)
        return [e for e in self._entities.values() if getattr(e, "parentId", None) == pid]

    def get_descendants(self, parent_id):
        out = []
        queue = list(self.get_children(parent_id))
        seen = set()
        while queue:
            cur = queue.pop(0)
            if cur.id in seen:
                continue
            seen.add(cur.id)
            out.append(cur)
            queue.extend(self.get_children(cur.id))
        return out

    def get_variable(self, name):
        return self._vars.get(str(name))

    def set_variable(self, name, value):
        k = str(name)
        self._vars[k] = value
        self._var_updates[k] = value

    def get_environment(self):
        return dict(self._env)

    def set_environment(self, patch):
        if isinstance(patch, dict):
            self._env.update(patch)
            self._env_patch.update(patch)

class _WSound:
    def __init__(self, calls):
        self._calls = calls

    def play_jump(self):
        self._calls.append({"method": "play_jump", "args": []})

    def play_coin(self):
        self._calls.append({"method": "play_coin", "args": []})

    def play_hit(self):
        self._calls.append({"method": "play_hit", "args": []})

    def play_clear(self):
        self._calls.append({"method": "play_clear", "args": []})

    def play_gameover(self):
        self._calls.append({"method": "play_gameover", "args": []})

    def play_game_over(self):
        self.play_gameover()

    def play_bounce(self):
        self._calls.append({"method": "play_bounce", "args": []})

    def play_tone(self, freq_start, freq_end=None, duration=0.1, wave_type="sine", volume=0.15, delay=0.0, pan=0.0):
        self._calls.append({
            "method": "play_tone",
            "args": [float(freq_start), float(freq_start if freq_end is None else freq_end), float(duration), str(wave_type), float(volume), float(delay), float(pan)],
        })

    def play_spatial_tone(self, src, listener, opts=None):
        sx, sy, sz = _w_vec3_xyz(src, (0.0, 0.0, 0.0))
        lx, ly, lz = _w_vec3_xyz(listener, (0.0, 0.0, 0.0))
        self._calls.append({
            "method": "play_spatial_tone",
            "args": [
                {"x": sx, "y": sy, "z": sz},
                {"x": lx, "y": ly, "z": lz},
                dict(opts) if isinstance(opts, dict) else {},
            ],
        })

    def play_bgm(self, preset="adventure"):
        self._calls.append({"method": "play_bgm", "args": [str(preset)]})

    def start_bgm(self, preset="adventure"):
        self.play_bgm(preset)

    def stop_bgm(self):
        self._calls.append({"method": "stop_bgm", "args": []})

    def set_bgm_tempo(self, tempo, pitch=1.0):
        self._calls.append({"method": "set_bgm_tempo", "args": [float(tempo), float(pitch)]})

    def set_master_volume(self, vol):
        self._calls.append({"method": "set_master_volume", "args": [float(vol)]})

class _WParticles:
    def __init__(self, emits):
        self._emits = emits

    def emit(self, opts):
        if isinstance(opts, dict):
            self._emits.append(dict(opts))

def _w_vec3_xyz(v, default=(0.0, 0.0, 0.0)):
    if isinstance(v, dict):
        return (
            float(v.get("x", default[0])),
            float(v.get("y", default[1])),
            float(v.get("z", default[2])),
        )
    if isinstance(v, (list, tuple)) and len(v) >= 3:
        return (float(v[0]), float(v[1]), float(v[2]))
    try:
        return (float(v.x), float(v.y), float(v.z))
    except Exception:
        return default

def _w_ray_aabb(ox, oy, oz, dx, dy, dz, min_x, max_x, min_y, max_y, min_z, max_z, max_dist):
    tmin = 0.0
    tmax = max_dist
    nx = 0.0
    ny = 0.0
    nz = 0.0
    axes = (
        (ox, dx, min_x, max_x, 1.0, 0.0, 0.0),
        (oy, dy, min_y, max_y, 0.0, 1.0, 0.0),
        (oz, dz, min_z, max_z, 0.0, 0.0, 1.0),
    )
    for o, d, min_v, max_v, ax, ay, az in axes:
        if abs(d) < 1e-8:
            if o < min_v or o > max_v:
                return None
            continue
        inv_d = 1.0 / d
        t1 = (min_v - o) * inv_d
        t2 = (max_v - o) * inv_d
        sign = -1.0
        if t1 > t2:
            t1, t2 = t2, t1
            sign = 1.0
        if t1 > tmin:
            tmin = t1
            nx = ax * sign
            ny = ay * sign
            nz = az * sign
        if t2 < tmax:
            tmax = t2
        if tmin > tmax:
            return None
    if tmin < 0.0 or tmin > max_dist:
        return None
    return (tmin, nx, ny, nz)

def _w_ray_sphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, radius, max_dist):
    mx = ox - cx
    my = oy - cy
    mz = oz - cz
    b = mx * dx + my * dy + mz * dz
    c = mx * mx + my * my + mz * mz - radius * radius
    if c > 0.0 and b > 0.0:
        return None
    discr = b * b - c
    if discr < 0.0:
        return None
    t = -b - _w_math.sqrt(discr)
    if t < 0.0:
        t = 0.0
    if t > max_dist:
        return None
    hx = ox + dx * t - cx
    hy = oy + dy * t - cy
    hz = oz + dz * t - cz
    ln = _w_math.hypot(hx, hy, hz) or 1.0
    return (t, hx / ln, hy / ln, hz / ln)

def _w_ray_obb(ox, oy, oz, dx, dy, dz, t, max_dist):
    cx = _w_math.cos(float(t.rotationX))
    sx = _w_math.sin(float(t.rotationX))
    cy = _w_math.cos(float(t.rotationY))
    sy = _w_math.sin(float(t.rotationY))
    cz = _w_math.cos(float(t.rotationZ))
    sz = _w_math.sin(float(t.rotationZ))
    r00 = cy * cz
    r01 = -cy * sz
    r02 = sy
    r10 = cx * sz + cz * sx * sy
    r11 = cx * cz - sx * sy * sz
    r12 = -cy * sx
    r20 = sx * sz - cx * cz * sy
    r21 = cz * sx + cx * sy * sz
    r22 = cx * cy
    rx = ox - float(t.x)
    ry = oy - float(t.y)
    rz = oz - float(t.z)
    lox = r00 * rx + r10 * ry + r20 * rz
    loy = r01 * rx + r11 * ry + r21 * rz
    loz = r02 * rx + r12 * ry + r22 * rz
    ldx = r00 * dx + r10 * dy + r20 * dz
    ldy = r01 * dx + r11 * dy + r21 * dz
    ldz = r02 * dx + r12 * dy + r22 * dz
    hx = max(0.001, abs(float(t.width) * float(t.scaleX)) * 0.5)
    hy = max(0.001, abs(float(t.height) * float(t.scaleY)) * 0.5)
    hz = max(0.001, abs(float(t.depth) * float(t.scaleZ)) * 0.5)
    hit = _w_ray_aabb(lox, loy, loz, ldx, ldy, ldz, -hx, hx, -hy, hy, -hz, hz, max_dist)
    if hit is None:
        return None
    dist, lnx, lny, lnz = hit
    return (
        dist,
        r00 * lnx + r01 * lny + r02 * lnz,
        r10 * lnx + r11 * lny + r12 * lnz,
        r20 * lnx + r21 * lny + r22 * lnz,
    )

_w_dialogue_seq = 0

class _WContext:
    def __init__(self, scene, inp, sound, particles, hud, camera_yaw, hud_patch, camera_calls, logs, active_ref, camera_aim_ray, damage_calls, load_level_ref, record_history_ref):
        self.scene = scene
        self.input = inp
        self.sound = sound
        self.particles = particles
        self._hud = dict(hud)
        self._camera_yaw = float(camera_yaw)
        self._hud_patch = hud_patch
        self._camera_calls = camera_calls
        self._logs = logs
        self._active_ref = active_ref
        self._camera_aim_ray = camera_aim_ray
        self._damage_calls = damage_calls
        self._load_level_ref = load_level_ref
        self._record_history_ref = record_history_ref

    def get_hud(self):
        return dict(self._hud)

    def set_hud(self, partial):
        if isinstance(partial, dict):
            self._hud.update(partial)
            self._hud_patch.update(partial)

    def get_variable(self, name):
        return self.scene.get_variable(name)

    def set_variable(self, name, value):
        self.scene.set_variable(name, value)

    def shake_camera(self, intensity=0.25, duration=0.15):
        self._camera_calls.append({"method": "shake", "args": [float(intensity), float(duration)]})

    def set_camera_target(self, x, y, z):
        self._camera_calls.append({"method": "target", "args": [float(x), float(y), float(z)]})

    def set_camera_pose(self, pose):
        if isinstance(pose, dict):
            self._camera_calls.append({"method": "pose", "args": [dict(pose)]})

    def set_camera_mode(self, mode):
        self._camera_calls.append({"method": "mode", "args": [str(mode)]})

    def get_camera_yaw(self):
        return self._camera_yaw

    def get_camera_aim_ray(self):
        if not isinstance(self._camera_aim_ray, dict):
            return None
        origin = self._camera_aim_ray.get("origin")
        direction = self._camera_aim_ray.get("direction")
        if not isinstance(origin, dict) or not isinstance(direction, dict):
            return None
        return {
            "origin": dict(origin),
            "direction": dict(direction),
        }

    def load_level(self, target, carry_variables=False):
        self._load_level_ref[0] = {
            "target": str(target),
            "carryVariables": bool(carry_variables),
        }
        return True

    def record_history(self):
        self._record_history_ref[0] += 1

    def get_terrain_height(self, x, z, terrain_id=None):
        res = _js_worker_get_terrain_height(
            repr(float(x)),
            repr(float(z)),
            "" if terrain_id is None else str(terrain_id),
        )
        if not res:
            return None
        return float(res)

    def raycast(self, origin, direction, opts=None):
        ox, oy, oz = _w_vec3_xyz(origin, (0.0, 0.0, 0.0))
        dx, dy, dz = _w_vec3_xyz(direction, (0.0, 0.0, -1.0))
        dlen = _w_math.sqrt(dx * dx + dy * dy + dz * dz)
        if dlen < 1e-8:
            return None
        dx /= dlen
        dy /= dlen
        dz /= dlen

        options = opts if isinstance(opts, dict) else {}
        max_dist = float(options.get("maxDistance", 200.0))
        exclude_ids = set(str(x) for x in (options.get("excludeIds") or []))
        include_tags = set(str(x) for x in (options.get("includeTags") or []))
        exclude_triggers = bool(options.get("excludeTriggers", False))

        best = None
        for ent in self.scene._entities.values():
            if ent.id in exclude_ids:
                continue
            r_type = ent.renderable.type
            if r_type == "pointLight" or r_type == "empty":
                continue
            if not ent.renderable.visible:
                continue
            if exclude_triggers and ent.isTrigger:
                continue
            if include_tags and ent.tag not in include_tags:
                continue
            t = ent.transform
            limit = max_dist if best is None else best[0]
            if ent.colliderShape == "sphere":
                rad = max(
                    abs(float(t.width) * float(t.scaleX)),
                    abs(float(t.height) * float(t.scaleY)),
                    abs(float(t.depth) * float(t.scaleZ)),
                ) * 0.5
                hit = _w_ray_sphere(ox, oy, oz, dx, dy, dz, float(t.x), float(t.y), float(t.z), rad, limit)
            elif abs(float(t.rotationX)) > 1e-4 or abs(float(t.rotationY)) > 1e-4 or abs(float(t.rotationZ)) > 1e-4:
                hit = _w_ray_obb(ox, oy, oz, dx, dy, dz, t, limit)
            else:
                hw = abs(float(t.width) * float(t.scaleX)) * 0.5
                hh = abs(float(t.height) * float(t.scaleY)) * 0.5
                hd = abs(float(t.depth) * float(t.scaleZ)) * 0.5
                hit = _w_ray_aabb(
                    ox, oy, oz, dx, dy, dz,
                    float(t.x) - hw, float(t.x) + hw,
                    float(t.y) - hh, float(t.y) + hh,
                    float(t.z) - hd, float(t.z) + hd,
                    limit,
                )
            if hit is not None:
                dist, nx, ny, nz = hit
                if best is None or dist < best[0]:
                    best = (dist, ent, nx, ny, nz)

        if best is None:
            return None
        dist, hit_ent, nx, ny, nz = best
        return _WAttrDict({
            "entity": hit_ent,
            "distance": dist,
            "point": _WAttrDict({
                "x": ox + dx * dist,
                "y": oy + dy * dist,
                "z": oz + dz * dist,
            }),
            "normal": _WAttrDict({
                "x": nx,
                "y": ny,
                "z": nz,
            }),
        })

    def show_dialogue(self, lines, mode="modal", dialogue_id=None):
        seq = [lines] if isinstance(lines, dict) else list(lines)
        clean = []
        for item in seq:
            if not isinstance(item, dict):
                continue
            text = str(item.get("text", "")).strip()
            if not text:
                continue
            clean.append({
                "speaker": str(item.get("speaker", "???")),
                "text": text,
                "portrait": str(item["portrait"]) if item.get("portrait") is not None else None,
                "accentColor": str(item.get("accentColor", item.get("accent_color", "#38bdf8"))),
                "side": "right" if item.get("side") == "right" else "left",
                "mood": str(item.get("mood", "neutral")),
                "duration": float(item["duration"]) if item.get("duration") is not None else None,
            })
        if not clean:
            return
        global _w_dialogue_seq
        _w_dialogue_seq += 1
        payload = {
            "id": str(dialogue_id) if dialogue_id is not None else f"dlg_{_w_dialogue_seq}",
            "mode": "comms" if mode == "comms" else "modal",
            "lines": clean,
            "startedAt": _w_dialogue_seq,
        }
        self.set_variable("clarity_dialogue", _w_json.dumps(payload, allow_nan=False))

    def clear_dialogue(self):
        self.set_variable("clarity_dialogue", "")

    def set_result(self, payload):
        if isinstance(payload, dict):
            self.set_variable("clarity_result", _w_json.dumps(_w_to_plain(payload), allow_nan=False))

    def unlock_achievement(self, achievement, game_id=None):
        if isinstance(achievement, dict):
            global _w_dialogue_seq
            _w_dialogue_seq += 1
            data = _w_to_plain(achievement)
            data.setdefault("timestamp", _w_dialogue_seq)
            if game_id is not None:
                data["gameId"] = str(game_id)
            self.set_variable("clarity_achievement_toast", _w_json.dumps(data, allow_nan=False))

    def log(self, message, level="info"):
        ent_id, ent_name = self._active_ref[0], self._active_ref[1]
        self._logs.append({
            "level": str(level),
            "message": str(message),
            "source": ent_name,
            "entityId": ent_id,
        })

_w_compiled_cache = {}
_w_instances = {}
_w_entity_pool = {}
_w_terrains_by_id = {}
_w_terrains_dirty = True
_w_spawn_seq = 0
_w_active_mutations = {}
_w_active_damage_calls = []

def _w_create_entity(opts=None):
    global _w_spawn_seq
    _w_spawn_seq += 1
    raw = dict(opts) if isinstance(opts, dict) else {}
    eid = str(raw.get("id") or f"worker_spawn_{_w_spawn_seq}")
    raw["id"] = eid
    raw_renderable = dict(raw.get("renderable")) if isinstance(raw.get("renderable"), dict) else {}
    raw_renderable.setdefault("type", "box3d")
    raw_renderable.setdefault("color", "#ffffff")
    raw_renderable.setdefault("visible", True)
    snap = {
        "id": eid,
        "name": str(raw.get("name", "Entity")),
        "tag": str(raw.get("tag", "prop")),
        "parentId": raw.get("parentId"),
        "colliderShape": str(raw.get("colliderShape", "box")),
        "renderType": str(raw_renderable.get("type", "box3d")),
        "isStatic": bool(raw.get("isStatic", False)),
        "isTrigger": bool(raw.get("isTrigger", False)),
        "vx": float(raw.get("vx", 0.0)),
        "vy": float(raw.get("vy", 0.0)),
        "vz": float(raw.get("vz", 0.0)),
        "grounded": False,
        "gravityScale": float(raw.get("gravityScale", 1.0)),
        "transform": {
            "x": 0.0, "y": 0.0, "z": 0.0,
            "rotationX": 0.0, "rotationY": 0.0, "rotationZ": 0.0,
            "scaleX": 1.0, "scaleY": 1.0, "scaleZ": 1.0,
            "width": 1.0, "height": 1.0, "depth": 1.0,
            **(raw.get("transform") if isinstance(raw.get("transform"), dict) else {}),
        },
        "color": raw_renderable.get("color", "#ffffff"),
        "visible": bool(raw_renderable.get("visible", True)),
        "renderable": raw_renderable,
        "components": dict(raw.get("components") or {}) if isinstance(raw.get("components"), dict) else {},
    }
    return _WEntity(snap, is_spawned=True, spawn_opts=raw)

def _w_apply_damage(target, amount, attacker_team="neutral", ctx=None, opts=None):
    target_id = target.id if isinstance(target, _WEntity) else str(target)
    amt = float(amount)
    if amt <= 0.0 or not _w_math.isfinite(amt):
        return {
            "applied": False,
            "reason": "zero_amount",
            "shieldDamage": 0.0,
            "hpDamage": 0.0,
            "remainingShield": 0.0,
            "remainingHp": 0.0,
            "defeated": False,
        }

    opt_dict = dict(opts) if isinstance(opts, dict) else None
    ignore_shield = bool(opt_dict.get("ignoreShield", False)) if opt_dict else False
    shield_dmg = 0.0
    hp_dmg = amt
    rem_shield = 0.0
    rem_hp = 0.0
    defeated = False

    if isinstance(target, _WEntity):
        h = target.components.get("health")
        if not isinstance(h, dict):
            return {
                "applied": False,
                "reason": "no_health",
                "shieldDamage": 0.0,
                "hpDamage": 0.0,
                "remainingShield": 0.0,
                "remainingHp": 0.0,
                "defeated": False,
            }
        team = str(h.get("team", "neutral"))
        if team == str(attacker_team) and str(attacker_team) != "neutral":
            return {
                "applied": False,
                "reason": "friendly_fire",
                "shieldDamage": 0.0,
                "hpDamage": 0.0,
                "remainingShield": float(h.get("shield", 0.0)),
                "remainingHp": float(h.get("hp", 0.0)),
                "defeated": False,
            }
        cur_hp = float(h.get("hp", 0.0))
        cur_shield = float(h.get("shield", 0.0))
        if cur_hp <= 0.0:
            return {
                "applied": False,
                "reason": "already_dead",
                "shieldDamage": 0.0,
                "hpDamage": 0.0,
                "remainingShield": cur_shield,
                "remainingHp": cur_hp,
                "defeated": False,
            }
        remaining = amt
        if not ignore_shield and cur_shield > 0.0:
            shield_dmg = min(cur_shield, remaining)
            cur_shield -= shield_dmg
            remaining -= shield_dmg
        hp_dmg = min(cur_hp, remaining)
        cur_hp -= hp_dmg
        rem_shield = cur_shield
        rem_hp = cur_hp
        defeated = cur_hp <= 0.0
        # Update local Python view without emitting a duplicate components.health mutation;
        # the authoritative applyDamage() replay on main thread applies damage + onZeroEvent once.
        dict.__setitem__(h, "shield", cur_shield)
        dict.__setitem__(h, "hp", cur_hp)

    _w_active_damage_calls.append({
        "targetId": target_id,
        "amount": amt,
        "attackerTeam": str(attacker_team),
        **({"opts": opt_dict} if opt_dict is not None else {}),
    })
    return {
        "applied": True,
        "shieldDamage": shield_dmg,
        "hpDamage": hp_dmg,
        "remainingShield": rem_shield,
        "remainingHp": rem_hp,
        "defeated": defeated,
    }

def _w_spline_path(points, options=None, **kwargs):
    pts = []
    for p in points:
        if isinstance(p, dict):
            item = {
                "x": float(p.get("x", 0.0)),
                "y": float(p.get("y", 0.0)),
                "z": float(p.get("z", 0.0)),
            }
            if "bankDeg" in p and p["bankDeg"] is not None:
                item["bankDeg"] = float(p["bankDeg"])
            elif "bank_deg" in p and p["bank_deg"] is not None:
                item["bankDeg"] = float(p["bank_deg"])
            if isinstance(p.get("meta"), dict):
                item["meta"] = dict(p["meta"])
            pts.append(item)
        elif isinstance(p, (list, tuple)) and len(p) >= 3:
            pts.append({"x": float(p[0]), "y": float(p[1]), "z": float(p[2])})
        else:
            pts.append({
                "x": float(getattr(p, "x", 0.0)),
                "y": float(getattr(p, "y", 0.0)),
                "z": float(getattr(p, "z", 0.0)),
            })
    opts = {}
    if isinstance(options, dict):
        opts.update(options)
    if kwargs:
        opts.update(kwargs)
    raw_json = _js_create_spline_path_json(_w_json.dumps(pts), _w_json.dumps(opts))
    return _PySplinePath(_w_json.loads(raw_json))

_clarity_mod.create_entity = _w_create_entity
_clarity_mod.apply_damage = _w_apply_damage
_clarity_mod.SplinePath = _w_spline_path

def _w_reset_scripts():
    global _w_spawn_seq, _w_terrains_dirty
    _w_instances.clear()
    _w_entity_pool.clear()
    _w_terrains_by_id.clear()
    _w_terrains_dirty = True
    _w_spawn_seq = 0

def _w_format_err(exc):
    tb_lines = traceback.format_exception(type(exc), exc, exc.__traceback__)
    flat = [ln.strip() for ln in "".join(tb_lines).splitlines() if ln.strip()]
    last = flat[-1] if flat else str(exc)
    line_no = None
    for ln in reversed(flat):
        if 'File "<script>", line ' in ln:
            try:
                part = ln.split('File "<script>", line ', 1)[1]
                line_no = int(part.split(",", 1)[0].strip())
                break
            except Exception:
                pass
    return f"{last} (line {line_no})" if line_no else last

def _w_step_scripts(snapshot_json):
    global _w_active_mutations, _w_active_damage_calls, _w_terrains_dirty
    snap = _w_json.loads(snapshot_json)
    if snap.get("resetBeforeStep"):
        _w_reset_scripts()

    dt = float(snap.get("dt", 1.0 / 60.0))
    mutations = {}
    _w_active_mutations = mutations
    damage_calls = []
    _w_active_damage_calls = damage_calls
    load_level_ref = [None]
    record_history_ref = [0]
    spawned_list = []
    removed_list = []
    hud_patch = {}
    var_updates = {}
    env_patch = {}
    sound_calls = []
    particle_emits = []
    camera_calls = []
    logs = []
    script_errors = {}

    is_incremental = bool(snap.get("incremental", False))
    incoming_entities = snap.get("entities", [])

    if is_incremental:
        for rem_id in snap.get("removedEntityIds", []):
            rid = str(rem_id)
            _w_entity_pool.pop(rid, None)
            if rid in _w_terrains_by_id:
                del _w_terrains_by_id[rid]
                _w_terrains_dirty = True
    else:
        incoming_ids = {es["id"] for es in incoming_entities}
        for old_id in list(_w_entity_pool.keys()):
            if old_id not in incoming_ids:
                del _w_entity_pool[old_id]
                if old_id in _w_terrains_by_id:
                    del _w_terrains_by_id[old_id]
                    _w_terrains_dirty = True

    for es in incoming_entities:
        eid = es["id"]
        existing = _w_entity_pool.get(eid)
        if existing is not None:
            existing._refresh(es)
        else:
            _w_entity_pool[eid] = _WEntity(es)
        if es.get("renderType") == "terrain3d" and isinstance(es.get("terrain"), dict):
            tr = es.get("transform") or {}
            _w_terrains_by_id[eid] = {
                "id": eid,
                "x": float(tr.get("x", 0.0)),
                "y": float(tr.get("y", 0.0)),
                "z": float(tr.get("z", 0.0)),
                "terrain": es["terrain"],
            }
            _w_terrains_dirty = True
        elif eid in _w_terrains_by_id:
            del _w_terrains_by_id[eid]
            _w_terrains_dirty = True

    if _w_terrains_dirty:
        _js_worker_set_terrains_json(_w_json.dumps(list(_w_terrains_by_id.values())))
        _w_terrains_dirty = False

    active_ref = ["", "Script"]
    scene = _WScene(
        _w_entity_pool,
        snap.get("environment", {}),
        snap.get("variables", {}),
        spawned_list,
        removed_list,
        env_patch,
        var_updates,
    )
    inp = _WInput(snap.get("input", {}))
    sound = _WSound(sound_calls)
    particles = _WParticles(particle_emits)
    ctx = _WContext(
        scene,
        inp,
        sound,
        particles,
        snap.get("hud", {}),
        snap.get("cameraYaw", 0.0),
        hud_patch,
        camera_calls,
        logs,
        active_ref,
        snap.get("cameraAimRay"),
        damage_calls,
        load_level_ref,
        record_history_ref,
    )

    col_map = {}
    col_events = []
    for c in snap.get("collisions", []):
        ea = _w_entity_pool.get(c["aId"])
        eb = _w_entity_pool.get(c["bId"])
        if ea is not None and eb is not None:
            ev = _WAttrDict({
                "entityA": ea,
                "entityB": eb,
                "normalX": float(c.get("normalX", 0.0)),
                "normalY": float(c.get("normalY", 0.0)),
                "normalZ": float(c.get("normalZ", 0.0)),
                "penetration": float(c.get("penetration", 0.0)),
                "isTrigger": bool(c.get("isTrigger", False)),
            })
            col_events.append(ev)
            col_map.setdefault(ea.id, []).append(eb)
            col_map.setdefault(eb.id, []).append(ea)

    for target in snap.get("targets", []):
        eid = target["entityId"]
        code = target.get("code", "")
        ent = _w_entity_pool.get(eid)
        if ent is None or not str(code).strip():
            continue
        active_ref[0] = eid
        active_ref[1] = ent.name

        try:
            compiled = _w_compiled_cache.get(code)
            if compiled is None:
                compiled = _compile_script(code, "<script>")
                if len(_w_compiled_cache) >= 64:
                    _w_compiled_cache.pop(next(iter(_w_compiled_cache)))
                _w_compiled_cache[code] = compiled

            inst = _w_instances.get(eid)
            if inst is None or inst["code"] != code:
                def _make_logger(level, cur_id=eid, cur_name=ent.name):
                    def _fn(*args):
                        logs.append({
                            "level": level,
                            "message": " ".join(str(a) for a in args),
                            "source": cur_name,
                            "entityId": cur_id,
                        })
                    return _fn

                _log_fn = _make_logger("info")
                _warn_fn = _make_logger("warn")
                _err_fn = _make_logger("error")

                def _print_fn(*args, sep=" ", end="\\n", **kwargs):
                    _log_fn(sep.join(str(a) for a in args))

                _reset_loop_guard()
                ns = {
                    "__name__": "__clarity_script__",
                    "__clarity_loop_tick__": _clarity_loop_tick,
                    "create_entity": _w_create_entity,
                    "apply_damage": _w_apply_damage,
                    "SplinePath": _w_spline_path,
                    "basis_to_euler_xyz": _clarity_basis_to_euler_xyz,
                    "State": State,
                    "print": _print_fn,
                    "log": _log_fn,
                    "warn": _warn_fn,
                    "error": _err_fn,
                }
                exec(compiled, ns)
                inst = {
                    "code": code,
                    "ns": ns,
                    "on_start": ns.get("on_start") if callable(ns.get("on_start")) else None,
                    "on_update": ns.get("on_update") if callable(ns.get("on_update")) else None,
                    "on_collide": ns.get("on_collide") if callable(ns.get("on_collide")) else None,
                    "state": State(),
                    "started": False,
                }
                _w_instances[eid] = inst

            if not inst["started"]:
                inst["started"] = True
                if inst["on_start"] is not None:
                    _reset_loop_guard()
                    inst["on_start"](ent, ctx, inst["state"])

            if inst["on_update"] is not None:
                _reset_loop_guard()
                inst["on_update"](ent, ctx, dt, col_events, inst["state"])

            if inst["on_collide"] is not None:
                for other in col_map.get(eid, []):
                    _reset_loop_guard()
                    inst["on_collide"](ent, other, ctx, inst["state"])

            script_errors[eid] = None
        except Exception as exc:
            script_errors[eid] = _w_format_err(exc)

    return _w_json.dumps({
        "entityUpdates": mutations,
        "spawnedEntities": spawned_list,
        "removedEntityIds": removed_list,
        "damageCalls": damage_calls,
        "loadLevelCall": load_level_ref[0],
        "recordHistoryCount": record_history_ref[0],
        "hudPatch": hud_patch if hud_patch else None,
        "variableUpdates": var_updates,
        "environmentPatch": env_patch if env_patch else None,
        "soundCalls": sound_calls,
        "particleEmits": particle_emits,
        "cameraCalls": camera_calls,
        "logs": logs,
        "scriptErrors": script_errors,
    })
`;

interface WorkerBootstrapFns {
  validate_syntax: (code: string) => string;
  validate_safety: (code: string) => string;
  diagnose_api: (code: string) => string;
  reset_scripts: () => void;
  step_scripts: (snapshotJson: string) => string;
}

export interface PyodideWorkerRuntimeSession {
  handleRequest: (req: PythonWorkerRequest) => Promise<PythonWorkerResponse>;
  isReady: () => boolean;
}

function isNodeEnv(): boolean {
  const proc = (globalThis as { process?: { versions?: { node?: string } } }).process;
  return Boolean(proc?.versions?.node);
}

function resolveDefaultWorkerIndexURL(): string {
  try {
    const loc = (globalThis as { location?: { href?: string; origin?: string } }).location;
    if (loc?.origin && loc.origin !== 'null') {
      return new URL('/pyodide/', loc.origin).href;
    }
    if (loc?.href) {
      return new URL('/pyodide/', loc.href).href;
    }
  } catch {
    // ignore URL resolution failure
  }
  return './pyodide/';
}

/**
 * Pyodide WebWorker のメッセージハンドラ（Worker 内・インプロセス試験の双方で利用可能）。
 */
export function createPyodideWorkerSession(): PyodideWorkerRuntimeSession {
  let fns: WorkerBootstrapFns | null = null;
  let initPromise: Promise<void> | null = null;

  const ensureLoaded = async (indexURL: string | null): Promise<WorkerBootstrapFns> => {
    if (fns) return fns;
    if (!initPromise) {
      initPromise = (async () => {
        const pyodideMod = await import('pyodide');
        const loadOptions = isNodeEnv()
          ? indexURL
            ? { indexURL }
            : undefined
          : { indexURL: indexURL ?? resolveDefaultWorkerIndexURL() };
        const py = (await pyodideMod.loadPyodide(loadOptions)) as unknown as WorkerPyodide;
        let activeTerrains: WorkerTerrainEntry[] = [];
        py.globals.set(
          '_js_create_spline_path_json',
          (pointsJson: string, optsJson: string): string => {
            const pts = JSON.parse(pointsJson) as ConstructorParameters<typeof SplinePath>[0];
            const opts = optsJson
              ? (JSON.parse(optsJson) as ConstructorParameters<typeof SplinePath>[1])
              : undefined;
            const sp = new SplinePath(pts, opts);
            return JSON.stringify({
              closed: sp.closed,
              totalLength: sp.totalLength,
              samples: sp.samples,
            });
          }
        );
        py.globals.set('_js_worker_set_terrains_json', (terrainsJson: string): void => {
          try {
            const parsed = JSON.parse(terrainsJson) as Array<{
              id: string;
              x: number;
              y: number;
              z: number;
              terrain: NormalizedTerrainConfig;
            }>;
            activeTerrains = parsed.map((t) => ({
              id: t.id,
              x: t.x,
              y: t.y,
              z: t.z,
              terrain: normalizeTerrainConfig(t.terrain),
            }));
          } catch {
            activeTerrains = [];
          }
        });
        py.globals.set(
          '_js_worker_get_terrain_height',
          (xStr: string, zStr: string, terrainId: string): string => {
            const worldX = Number(xStr);
            const worldZ = Number(zStr);
            if (!Number.isFinite(worldX) || !Number.isFinite(worldZ)) return '';
            let bestY: number | null = null;
            for (let i = 0; i < activeTerrains.length; i++) {
              const t = activeTerrains[i];
              if (terrainId && t.id !== terrainId) continue;
              const localX = worldX - t.x;
              const localZ = worldZ - t.z;
              const halfW = t.terrain.width * 0.5;
              const halfD = t.terrain.depth * 0.5;
              if (localX < -halfW || localX > halfW || localZ < -halfD || localZ > halfD) {
                continue;
              }
              const h = t.y + sampleTerrainLocalHeight(t.terrain, localX, localZ);
              if (bestY === null || h > bestY) {
                bestY = h;
              }
            }
            return bestY === null ? '' : String(bestY);
          }
        );
        py.runPython(CLARITY_PYTHON_BOOTSTRAP);
        py.runPython(CLARITY_WORKER_PYTHON_ADAPTER);
        fns = {
          validate_syntax: py.globals.get('_validate_syntax') as (code: string) => string,
          validate_safety: py.globals.get('_validate_safety') as (code: string) => string,
          diagnose_api: py.globals.get('_diagnose_python_api') as (code: string) => string,
          reset_scripts: py.globals.get('_w_reset_scripts') as () => void,
          step_scripts: py.globals.get('_w_step_scripts') as (snapshotJson: string) => string,
        };
      })().catch((err) => {
        initPromise = null;
        throw err;
      });
    }
    await initPromise;
    return fns!;
  };

  const handleRequest = async (req: PythonWorkerRequest): Promise<PythonWorkerResponse> => {
    try {
      switch (req.type) {
        case 'init': {
          await ensureLoaded(req.indexURL);
          return { id: req.id, ok: true, data: { ready: true } };
        }
        case 'validate_syntax': {
          const api = await ensureLoaded(null);
          const result = JSON.parse(api.validate_syntax(req.code)) as PythonSyntaxCheckResult;
          return { id: req.id, ok: true, data: result };
        }
        case 'validate_safety': {
          const api = await ensureLoaded(null);
          const result = JSON.parse(api.validate_safety(req.code)) as PythonSafetyResult;
          return { id: req.id, ok: true, data: result };
        }
        case 'diagnose_api': {
          const api = await ensureLoaded(null);
          const result = JSON.parse(api.diagnose_api(req.code)) as PythonApiDiagnosticResult;
          return { id: req.id, ok: true, data: result };
        }
        case 'analyze_batch': {
          const api = await ensureLoaded(null);
          const entries: WorkerScriptAnalysisEntry[] = req.items.map((item) => {
            if (!item.code.trim()) {
              return {
                key: item.key,
                syntax: { valid: true },
                safety: { safe: true, checkedByAst: true, issues: [] },
                apiDiag: {
                  checkedByAst: true,
                  issues: [],
                  sceneGetIds: [],
                  createdEntityIds: [],
                  getVariables: [],
                  setVariables: [],
                },
              };
            }
            const syntax = JSON.parse(api.validate_syntax(item.code)) as PythonSyntaxCheckResult;
            const safety = JSON.parse(api.validate_safety(item.code)) as PythonSafetyResult;
            const apiDiag = JSON.parse(api.diagnose_api(item.code)) as PythonApiDiagnosticResult;
            return { key: item.key, syntax, safety, apiDiag };
          });
          return { id: req.id, ok: true, data: entries };
        }
        case 'reset_scripts': {
          if (fns) {
            fns.reset_scripts();
          }
          return { id: req.id, ok: true, data: { reset: true } };
        }
        case 'step_scripts': {
          const api = await ensureLoaded(null);
          const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
          const rawOut = api.step_scripts(JSON.stringify(req.snapshot as WorkerWorldSnapshot));
          const parsed = JSON.parse(rawOut) as Omit<WorkerScriptStepResult, 'durationMs'>;
          const durationMs =
            Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0) * 100) /
            100;
          return {
            id: req.id,
            ok: true,
            data: { ...parsed, durationMs } satisfies WorkerScriptStepResult,
          };
        }
      }
    } catch (err) {
      return {
        id: req.id,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  };

  return {
    handleRequest,
    isReady: () => fns !== null,
  };
}
