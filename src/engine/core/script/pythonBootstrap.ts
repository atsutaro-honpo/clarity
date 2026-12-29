export const CLARITY_PYTHON_BOOTSTRAP = `
import ast
import json
import math
import sys
import types
import traceback
from pyodide.ffi import to_js, JsProxy, jsnull
import js

_NUM_INT_PREFIX = "\\x00__INT__:"
_NUM_FLT_PREFIX = "\\x00__FLT__:"
_PROP_MISSING = "\\x00__MISSING__"

def _is_js_nil(v):
    return v is None or v is jsnull

def _sanitize_json_val(v):
    if isinstance(v, float):
        return v if math.isfinite(v) else 0.0
    if isinstance(v, _SafeJsProxy):
        return None
    if isinstance(v, dict):
        return {str(k): _sanitize_json_val(val) for k, val in v.items()}
    if isinstance(v, (list, tuple)):
        return [_sanitize_json_val(item) for item in v]
    return v

def _safe_json_dumps(v):
    try:
        return json.dumps(v, allow_nan=False)
    except (ValueError, TypeError):
        return json.dumps(_sanitize_json_val(v), allow_nan=False)

def _unwrap_js(val):
    if isinstance(val, _SafeJsProxy):
        return val._raw
    return val

def _to_js_val(val):
    if isinstance(val, _SafeJsProxy):
        return val._raw
    if val is None or isinstance(val, (bool, str, JsProxy)):
        return val
    if isinstance(val, (int, float)):
        return val
    try:
        return _js_parse_json(_safe_json_dumps(val))
    except Exception:
        return to_js(val, dict_converter=js.Object.fromEntries)

def _to_py_dict(val):
    if _is_js_nil(val):
        return None
    if isinstance(val, dict):
        return val
    if isinstance(val, _SafeJsProxy):
        val = val._raw
    if isinstance(val, JsProxy):
        raw_json = _js_stringify_val(val)
        if isinstance(raw_json, str):
            return json.loads(raw_json)
        return val.to_py()
    return dict(val)

def _decode_safe_val(val):
    if _is_js_nil(val):
        return None
    if isinstance(val, str):
        if val and val[0] == "\\x00":
            if val.startswith(_NUM_INT_PREFIX):
                return int(val[len(_NUM_INT_PREFIX):])
            if val.startswith(_NUM_FLT_PREFIX):
                return float(val[len(_NUM_FLT_PREFIX):])
        return val
    if isinstance(val, _SafeJsProxy):
        return val
    if isinstance(val, JsProxy) and not callable(val):
        return _SafeJsProxy(val)
    return val

def _wrap_js_list(arr):
    if _is_js_nil(arr):
        return []
    n = int(_js_get_len_str(_unwrap_js(arr)))
    raw = _unwrap_js(arr)
    return [_decode_safe_val(_js_get_index_safe(raw, str(i))) for i in range(n)]

class _SafeJsProxy:
    """iOS/iPadOS/macOS Safari WebKit の Wasm externref 数値破損 (pyodide#6651) を回避する JS オブジェクトプロキシ。
    数値は常に文字列/JSON 経由で受け渡し、bare JS double が Wasm externref 境界を通過しないようにする。"""
    __slots__ = ("_raw",)

    def __init__(self, raw):
        object.__setattr__(self, "_raw", raw)

    def __getattr__(self, name):
        raw = object.__getattribute__(self, "_raw")
        val = _js_get_prop_safe(raw, name)
        if val == _PROP_MISSING:
            raise AttributeError(name)
        return _decode_safe_val(val)

    def __setattr__(self, name, value):
        if name == "_raw":
            object.__setattr__(self, name, value)
            return
        raw = object.__getattribute__(self, "_raw")
        if isinstance(value, bool) or value is None or isinstance(value, str):
            _js_set_prop_safe(raw, name, value)
        elif isinstance(value, (int, float)):
            _js_set_num_str(raw, name, repr(value))
        elif isinstance(value, _SafeJsProxy):
            _js_set_prop_safe(raw, name, object.__getattribute__(value, "_raw"))
        else:
            _js_set_prop_safe(raw, name, _to_js_val(value))

    def __len__(self):
        raw = object.__getattribute__(self, "_raw")
        return int(_js_get_len_str(raw))

    def __getitem__(self, key):
        raw = object.__getattribute__(self, "_raw")
        if isinstance(key, int):
            n = int(_js_get_len_str(raw))
            idx = key + n if key < 0 else key
            if idx < 0 or idx >= n:
                raise IndexError(key)
            val = _js_get_index_safe(raw, str(idx))
        else:
            val = _js_get_prop_safe(raw, str(key))
            if val == _PROP_MISSING:
                raise KeyError(key)
        return _decode_safe_val(val)

    def __setitem__(self, key, value):
        raw = object.__getattribute__(self, "_raw")
        k = str(key)
        if isinstance(value, bool) or value is None or isinstance(value, str):
            _js_set_prop_safe(raw, k, value)
        elif isinstance(value, (int, float)):
            _js_set_num_str(raw, k, repr(value))
        elif isinstance(value, _SafeJsProxy):
            _js_set_prop_safe(raw, k, object.__getattribute__(value, "_raw"))
        else:
            _js_set_prop_safe(raw, k, _to_js_val(value))

    def __iter__(self):
        raw = object.__getattribute__(self, "_raw")
        n = int(_js_get_len_str(raw))
        for i in range(n):
            yield _decode_safe_val(_js_get_index_safe(raw, str(i)))

    def __eq__(self, other):
        raw = object.__getattribute__(self, "_raw")
        if isinstance(other, _SafeJsProxy):
            return raw == object.__getattribute__(other, "_raw")
        return raw == other

    def __bool__(self):
        raw = object.__getattribute__(self, "_raw")
        return bool(raw)

    def __repr__(self):
        raw = object.__getattribute__(self, "_raw")
        try:
            return repr(raw)
        except Exception:
            return "<JsObject>"

    def to_py(self):
        raw = object.__getattribute__(self, "_raw")
        raw_json = _js_stringify_val(raw)
        if isinstance(raw_json, str):
            return json.loads(raw_json)
        return raw.to_py()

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
        return float(_js_input_get_axis_str(self._raw, str(name)))

class _SceneProxy:
    def __init__(self, raw):
        self._raw = raw
    def get_all(self):
        return _wrap_js_list(self._raw.getAll())
    def find_by_tag(self, tag):
        return _wrap_js_list(self._raw.findByTag(str(tag)))
    def find_one_by_tag(self, tag):
        res = self._raw.findOneByTag(str(tag))
        return _decode_safe_val(res)
    def find_by_component(self, key):
        return _wrap_js_list(self._raw.findByComponent(str(key)))
    def get(self, entity_id):
        res = self._raw.get(str(entity_id))
        return _decode_safe_val(res)
    def has(self, entity_id):
        return bool(self._raw.has(str(entity_id)))
    def add(self, entity):
        res = self._raw.add(_unwrap_js(entity))
        return _decode_safe_val(res)
    def remove(self, entity_id):
        return bool(self._raw.remove(str(entity_id)))
    def get_children(self, parent_id):
        return _wrap_js_list(self._raw.getChildren(str(parent_id)))
    def get_descendants(self, parent_id):
        return _wrap_js_list(self._raw.getDescendants(str(parent_id)))
    def get_variable(self, name):
        raw_json = _js_get_variable_json(self._raw, str(name))
        if not isinstance(raw_json, str):
            return None
        return json.loads(raw_json)
    def set_variable(self, name, value):
        _js_set_variable_json(self._raw, str(name), _safe_json_dumps(value))
    def get_environment(self):
        raw_json = _js_scene_get_environment_json(self._raw)
        if not isinstance(raw_json, str):
            return {}
        return json.loads(raw_json)
    def set_environment(self, patch):
        _js_scene_set_environment_json(self._raw, _safe_json_dumps(patch))

class _ParticlesProxy:
    def __init__(self, raw):
        self._raw = raw
    def emit(self, options):
        _js_particles_emit_json(self._raw, _safe_json_dumps(options))

class _SoundProxy:
    def __init__(self, raw):
        self._raw = raw
    def play_tone(self, freq_start, freq_end, duration, wave_type="sine", volume=0.14, delay=0.0, pan=0.0):
        _js_sound_play_tone_json(
            self._raw,
            _safe_json_dumps([
                float(freq_start),
                float(freq_end),
                float(duration),
                str(wave_type),
                float(volume),
                float(delay),
                float(pan),
            ]),
        )
    def play_spatial_tone(self, source_pos, listener_pos, options=None):
        opts_json = _safe_json_dumps(options) if options is not None else ""
        _js_sound_play_spatial_tone_json(
            self._raw,
            _safe_json_dumps(source_pos),
            _safe_json_dumps(listener_pos),
            opts_json,
        )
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
        _js_sound_set_bgm_tempo_json(self._raw, _safe_json_dumps([float(tempo), float(pitch)]))
    def get_bgm_tempo(self):
        return float(_js_sound_get_bgm_tempo_str(self._raw))
    def start_bgm(self, preset):
        self._raw.startBgm(str(preset))
    def stop_bgm(self):
        self._raw.stopBgm()
    def set_muted(self, muted):
        self._raw.setMuted(bool(muted))
    def set_master_volume(self, volume):
        _js_sound_set_master_volume_str(self._raw, repr(float(volume)))

_clarity_dialogue_seq = 0

class _ContextProxy:
    def __init__(self, raw):
        self._raw = raw
        self.scene = _SceneProxy(raw.scene)
        self.input = _InputProxy(raw.input)
        self.particles = _ParticlesProxy(raw.particles)
        self.sound = _SoundProxy(raw.sound)
    def set_hud(self, partial):
        _js_ctx_set_hud_json(self._raw, _safe_json_dumps(partial))
    def get_hud(self):
        raw_json = _js_ctx_get_hud_json(self._raw)
        return json.loads(raw_json) if isinstance(raw_json, str) else {}
    def shake_camera(self, intensity, duration=0.2):
        _js_ctx_shake_camera_json(self._raw, _safe_json_dumps([float(intensity), float(duration)]))
    def set_camera_target(self, x, y, z=0.0):
        _js_ctx_set_camera_target_json(self._raw, _safe_json_dumps([float(x), float(y), float(z)]))
    def set_camera_pose(self, pose):
        _js_ctx_set_camera_pose_json(self._raw, _safe_json_dumps(pose))
    def set_camera_mode(self, mode):
        self._raw.setCameraMode(str(mode))
    def get_camera_yaw(self):
        return float(_js_ctx_get_camera_yaw_str(self._raw))
    def get_camera_aim_ray(self):
        raw_json = _js_ctx_get_camera_aim_ray_json(self._raw)
        return json.loads(raw_json) if isinstance(raw_json, str) else None
    def get_variable(self, name):
        raw_json = _js_get_variable_json(self._raw, str(name))
        if not isinstance(raw_json, str):
            return None
        return json.loads(raw_json)
    def set_variable(self, name, value):
        _js_set_variable_json(self._raw, str(name), _safe_json_dumps(value))
    def load_level(self, name_or_id):
        return bool(self._raw.loadLevel(str(name_or_id)))
    def record_history(self):
        self._raw.recordHistory()
    def raycast(self, origin, direction, options=None):
        opts_json = _safe_json_dumps(options) if options is not None else ""
        res = _js_ctx_raycast_json(
            self._raw,
            _safe_json_dumps(origin),
            _safe_json_dumps(direction),
            opts_json,
        )
        if _is_js_nil(res):
            return None
        meta = json.loads(res.metaJson)
        return State(
            entity=_decode_safe_val(res.entity),
            point=State(**meta["point"]),
            normal=State(**meta["normal"]),
            distance=float(meta["distance"]),
        )
    def get_terrain_height(self, x, z, terrain_id=None):
        val = _js_ctx_get_terrain_height(
            self._raw,
            float(x),
            float(z),
            "" if terrain_id is None else str(terrain_id),
        )
        if _is_js_nil(val):
            return None
        return float(val)
    def show_dialogue(self, lines, mode="modal", dialogue_id=None):
        if isinstance(lines, dict):
            seq = [lines]
        else:
            seq = list(lines)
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
        global _clarity_dialogue_seq
        _clarity_dialogue_seq += 1
        payload = {
            "id": str(dialogue_id) if dialogue_id is not None else f"dlg_{_clarity_dialogue_seq}",
            "mode": "comms" if mode == "comms" else "modal",
            "lines": clean,
            "startedAt": _clarity_dialogue_seq,
        }
        self.set_variable("clarity_dialogue", _safe_json_dumps(payload))
    def clear_dialogue(self):
        self.set_variable("clarity_dialogue", "")
    def set_result(self, payload):
        if isinstance(payload, dict):
            self.set_variable("clarity_result", _safe_json_dumps(payload))
    def unlock_achievement(self, achievement, game_id=None):
        if isinstance(achievement, dict):
            global _clarity_dialogue_seq
            _clarity_dialogue_seq += 1
            data = dict(achievement)
            data.setdefault("timestamp", _clarity_dialogue_seq)
            if game_id is not None:
                data["gameId"] = str(game_id)
            self.set_variable("clarity_achievement_toast", _safe_json_dumps(data))
    def log(self, message, level="info", source="Script", entity_id=None):
        fn = getattr(self._raw, "log", None)
        if fn is not None:
            fn(str(message), str(level), str(source), entity_id)

def _clarity_create_entity(options=None):
    if options is None:
        return _decode_safe_val(_js_create_entity_json(""))
    return _decode_safe_val(_js_create_entity_json(_safe_json_dumps(options)))

def _clarity_apply_damage(target, amount, attacker_team, ctx, options=None):
    raw_ctx = ctx._raw if isinstance(ctx, _ContextProxy) else _unwrap_js(ctx)
    opts_json = _safe_json_dumps(options) if options is not None else ""
    res_json = _js_apply_damage_json(
        _unwrap_js(target),
        repr(float(amount)),
        str(attacker_team),
        raw_ctx,
        opts_json,
    )
    return json.loads(res_json) if isinstance(res_json, str) else {}

def _py_normalize3(x, y, z):
    length = math.hypot(x, y, z)
    if length < 1e-8:
        return (0.0, 1.0, 0.0)
    return (x / length, y / length, z / length)

def _py_cross3(ax, ay, az, bx, by, bz):
    return (ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx)

class _PySplinePath:
    """JS SplinePath からサンプル列を JSON 文字列で 1 回だけ受け取り、
    以降は純粋 Python で演算する高速・Safari externref 安全なスプラインパス。"""
    def __init__(self, data):
        self.closed = bool(data.get("closed", True))
        self.totalLength = float(data.get("totalLength", 1.0))
        self.total_length = self.totalLength
        samples = []
        for s in data.get("samples", []):
            meta = s.get("meta")
            if isinstance(meta, dict):
                meta = State(**meta)
            samples.append(State(
                s=float(s["s"]),
                x=float(s["x"]),
                y=float(s["y"]),
                z=float(s["z"]),
                tx=float(s["tx"]),
                ty=float(s["ty"]),
                tz=float(s["tz"]),
                rx=float(s["rx"]),
                ry=float(s["ry"]),
                rz=float(s["rz"]),
                ux=float(s["ux"]),
                uy=float(s["uy"]),
                uz=float(s["uz"]),
                bankRad=float(s["bankRad"]),
                meta=meta,
            ))
        self.samples = samples

    def normalizeS(self, s):
        s = float(s)
        if not math.isfinite(s):
            return 0.0
        L = self.totalLength
        if not self.closed:
            return max(0.0, min(L, s))
        res = s % L
        return 0.0 if res >= L else res

    normalize_s = normalizeS

    def wrappedDeltaS(self, from_s, to_s):
        if not self.closed:
            return self.normalizeS(to_s) - self.normalizeS(from_s)
        L = self.totalLength
        d = self.normalizeS(to_s) - self.normalizeS(from_s)
        if d > L * 0.5:
            d -= L
        if d < -L * 0.5:
            d += L
        return d

    wrapped_delta_s = wrappedDeltaS

    def sampleAt(self, s):
        norm_s = self.normalizeS(s)
        samples = self.samples
        n = len(samples)
        if n <= 1:
            return samples[0]
        step = self.totalLength / (n if self.closed else (n - 1))
        f_idx = norm_s / step
        fl = math.floor(f_idx)
        if self.closed:
            i0 = fl % n
            i1 = (i0 + 1) % n
        else:
            i0 = min(n - 2, max(0, fl))
            i1 = min(n - 1, i0 + 1)
        alpha = max(0.0, min(1.0, f_idx - fl))
        a = samples[i0]
        b = samples[i1]
        tx, ty, tz = _py_normalize3(
            a.tx + (b.tx - a.tx) * alpha,
            a.ty + (b.ty - a.ty) * alpha,
            a.tz + (b.tz - a.tz) * alpha,
        )
        ux, uy, uz = _py_normalize3(
            a.ux + (b.ux - a.ux) * alpha,
            a.uy + (b.uy - a.uy) * alpha,
            a.uz + (b.uz - a.uz) * alpha,
        )
        cx, cy, cz = _py_cross3(tx, ty, tz, ux, uy, uz)
        rx, ry, rz = _py_normalize3(cx, cy, cz)
        return State(
            s=norm_s,
            x=a.x + (b.x - a.x) * alpha,
            y=a.y + (b.y - a.y) * alpha,
            z=a.z + (b.z - a.z) * alpha,
            tx=tx, ty=ty, tz=tz,
            rx=rx, ry=ry, rz=rz,
            ux=ux, uy=uy, uz=uz,
            bankRad=a.bankRad + (b.bankRad - a.bankRad) * alpha,
            meta=a.meta if alpha < 0.5 else b.meta,
        )

    sample_at = sampleAt

    def samplePointOffset(self, s, lateral=0.0, height=0.0):
        lat = float(lateral)
        h = float(height)
        sample = self.sampleAt(s)
        return State(
            x=sample.x + sample.rx * lat + sample.ux * h,
            y=sample.y + sample.ry * lat + sample.uy * h,
            z=sample.z + sample.rz * lat + sample.uz * h,
            sample=sample,
        )

    sample_point_offset = samplePointOffset

    def projectPosition(self, x, y, z, hint_s=None):
        x = float(x)
        y = float(y)
        z = float(z)
        samples = self.samples
        n = len(samples)
        if n <= 1:
            return State(sample=samples[0], s=0.0, lateral=0.0, heightDiff=0.0)
        step = self.totalLength / (n if self.closed else max(1, n - 1))
        best_idx = 0
        best_dist_sq = float("inf")

        if hint_s is not None and math.isfinite(float(hint_s)):
            center_idx = int(math.floor(self.normalizeS(hint_s) / step)) % n
            for off in range(-14, 15):
                if self.closed:
                    idx = (center_idx + off) % n
                else:
                    idx = max(0, min(n - 1, center_idx + off))
                smp = samples[idx]
                dx = x - smp.x
                dy = y - smp.y
                dz = z - smp.z
                d_sq = dx * dx + dy * dy + dz * dz
                if d_sq < best_dist_sq:
                    best_dist_sq = d_sq
                    best_idx = idx

        if best_dist_sq > 900.0:
            best_dist_sq = float("inf")
            for idx in range(n):
                smp = samples[idx]
                dx = x - smp.x
                dy = y - smp.y
                dz = z - smp.z
                d_sq = dx * dx + dy * dy + dz * dz
                if d_sq < best_dist_sq:
                    best_dist_sq = d_sq
                    best_idx = idx

        refined_s = samples[best_idx].s
        refined_dist_sq = float("inf")
        for off in range(-2, 2):
            if self.closed:
                i0 = (best_idx + off) % n
                i1 = (i0 + 1) % n
            else:
                i0 = best_idx + off
                if i0 < 0 or i0 >= n - 1:
                    continue
                i1 = i0 + 1
            a = samples[i0]
            b = samples[i1]
            vx = b.x - a.x
            vy = b.y - a.y
            vz = b.z - a.z
            len_sq = vx * vx + vy * vy + vz * vz
            if len_sq > 1e-8:
                alpha = max(0.0, min(1.0, ((x - a.x) * vx + (y - a.y) * vy + (z - a.z) * vz) / len_sq))
            else:
                alpha = 0.0
            dx = x - (a.x + vx * alpha)
            dy = y - (a.y + vy * alpha)
            dz = z - (a.z + vz * alpha)
            d_sq = dx * dx + dy * dy + dz * dz
            if d_sq < refined_dist_sq:
                refined_dist_sq = d_sq
                refined_s = self.normalizeS(a.s + alpha * step)

        sample = self.sampleAt(refined_s)
        rx = x - sample.x
        ry = y - sample.y
        rz = z - sample.z
        lateral = rx * sample.rx + ry * sample.ry + rz * sample.rz
        height_diff = rx * sample.ux + ry * sample.uy + rz * sample.uz
        return State(
            sample=sample,
            s=refined_s,
            lateral=lateral,
            heightDiff=height_diff,
        )

    project_position = projectPosition

def _clarity_spline_path(points, options=None, **kwargs):
    opts = {}
    if options is not None:
        opts.update(_to_py_dict(options) or {})
    if kwargs:
        opts.update(kwargs)
    opts_json = _safe_json_dumps(opts)
    if isinstance(points, (_SafeJsProxy, JsProxy)):
        raw_json = _js_create_spline_path_json_from_js(_unwrap_js(points), opts_json)
    else:
        raw_json = _js_create_spline_path_json(_safe_json_dumps(list(points)), opts_json)
    return _PySplinePath(json.loads(raw_json))

def _clarity_basis_to_euler_xyz(rx, ry, rz, ux, uy, uz, fx, fy, fz):
    """Path.ts の basisToEulerXYZ と完全同一の純粋 Python 実装（FFI ゼロ・Safari 安全）。"""
    rx = float(rx)
    ux = float(ux)
    uy = float(uy)
    uz = float(uz)
    bx = -float(fx)
    by = -float(fy)
    bz = -float(fz)

    sy = max(-1.0, min(1.0, bx))
    ry_o = math.asin(sy)

    if abs(bx) < 0.999999:
        rx_o = math.atan2(-by, bz)
        rz_o = math.atan2(-ux, rx)
    else:
        rx_o = math.atan2(uz, uy)
        rz_o = 0.0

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

def _call_on_start(fn, entity, py_ctx, state_obj):
    _reset_loop_guard()
    fn(_decode_safe_val(entity), py_ctx, state_obj)

def _call_on_update(fn, entity, py_ctx, dt_str, collisions, state_obj):
    _reset_loop_guard()
    fn(_decode_safe_val(entity), py_ctx, float(dt_str), _wrap_js_list(collisions), state_obj)

def _call_on_collide(fn, entity, other, py_ctx, state_obj):
    _reset_loop_guard()
    fn(_decode_safe_val(entity), _decode_safe_val(other), py_ctx, state_obj)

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
    if isinstance(val, (_SafeJsProxy, JsProxy)):
        wrapped = _decode_safe_val(val)
        try:
            name = getattr(wrapped, "name", None)
            tr = getattr(wrapped, "transform", None)
            if name is not None and tr is not None:
                return f"<Entity {name} ({round(float(tr.x), 2)}, {round(float(tr.y), 2)}, {round(float(tr.z), 2)})>"
        except Exception:
            pass
        try:
            arr_len = getattr(wrapped, "length", None)
            if isinstance(arr_len, int) and not isinstance(wrapped, str):
                if arr_len == 0:
                    return "[]"
                if depth >= 1:
                    return f"<list len={arr_len}>"
                items = list(wrapped)[:8]
                inner = ", ".join(_safe_repr(item, depth + 1) for item in items)
                suffix = ", ..." if arr_len > 8 else ""
                return "[" + inner + suffix + "]"
        except Exception:
            pass
        try:
            s = str(wrapped)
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
        ent = _decode_safe_val(entity)
        t = ent.transform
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
                "vx": round(float(ent.vx), 3),
                "vy": round(float(ent.vy), 3),
                "vz": round(float(ent.vz), 3),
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
    dt_str_or_other,
    collisions,
    state_obj,
    frame_number_str,
    max_events_str,
    event_offset_str,
    call_id_offset_str,
    get_log_count_str,
):
    events = []
    call_history = []
    active_frames = []
    truncated = False
    frame_number = int(frame_number_str)
    event_offset = int(event_offset_str)
    next_call_id = int(call_id_offset_str)
    error_msg = None
    error_line = None
    max_ev = max(1, int(max_events_str))
    safe_entity = _decode_safe_val(entity)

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
        tr, vel = _snapshot_entity_kinematics(safe_entity)
        try:
            st = _state_safe_obj(state_obj)
        except Exception:
            st = {}
        try:
            log_cnt = int(get_log_count_str())
        except Exception:
            log_cnt = 0
        ev = {
            "seq": event_offset + len(events),
            "frameNumber": frame_number,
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
        idx = event_offset + len(events)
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
                "frameNumber": frame_number,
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
            fn(safe_entity, py_ctx, state_obj)
        elif hook_kind == "on_update":
            fn(safe_entity, py_ctx, float(dt_str_or_other), _wrap_js_list(collisions), state_obj)
        elif hook_kind == "on_collide":
            fn(safe_entity, _decode_safe_val(dt_str_or_other), py_ctx, state_obj)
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

_DICT_METHODS = {
    "get", "keys", "values", "items", "copy", "update", "pop",
    "popitem", "setdefault", "clear", "fromkeys",
}

_CAMELCASE_HOOKS = {
    "onStart": "on_start",
    "onUpdate": "on_update",
    "onCollide": "on_collide",
}

_CAMELCASE_CTX_METHODS = {
    "setVariable": "set_variable",
    "getVariable": "get_variable",
    "setHud": "set_hud",
    "getHud": "get_hud",
    "loadLevel": "load_level",
    "getTerrainHeight": "get_terrain_height",
    "setCameraPose": "set_camera_pose",
    "setCameraTarget": "set_camera_target",
    "shakeCamera": "shake_camera",
    "getCameraAimRay": "get_camera_aim_ray",
    "getCameraYaw": "get_camera_yaw",
}

_CAMELCASE_SUB_METHODS = {
    "input": {
        "isDown": "is_down",
        "isAnyDown": "is_any_down",
        "wasPressed": "was_pressed",
        "wasReleased": "was_released",
        "getAxis": "get_axis",
    },
    "scene": {
        "findByTag": "find_by_tag",
        "findOneByTag": "find_one_by_tag",
        "getAll": "get_all",
        "findByComponent": "find_by_component",
    },
    "sound": {
        "playCoin": "play_coin",
        "playJump": "play_jump",
        "playHit": "play_hit",
        "playClear": "play_clear",
        "playGameOver": "play_game_over",
        "playTone": "play_tone",
        "playSpatialTone": "play_spatial_tone",
        "setBgmTempo": "set_bgm_tempo",
        "getBgmTempo": "get_bgm_tempo",
        "setMasterVolume": "set_master_volume",
    },
}

_CAMELCASE_GLOBAL_FUNCS = {
    "applyDamage": "apply_damage",
    "createEntity": "create_entity",
    "basisToEulerXYZ": "basis_to_euler_xyz",
}

def _classify_dict_call(node):
    if not isinstance(node, ast.Call):
        return None
    fn = node.func
    if isinstance(fn, ast.Attribute) and isinstance(fn.value, ast.Name) and fn.value.id == "ctx":
        if fn.attr == "get_hud":
            return "hud"
        if fn.attr == "get_camera_aim_ray":
            return "aim_ray"
    return None

def _diagnose_python_api(code):
    empty = {
        "checkedByAst": True,
        "issues": [],
        "sceneGetIds": [],
        "createdEntityIds": [],
        "getVariables": [],
        "setVariables": [],
    }
    if not code or not code.strip():
        return json.dumps(empty)
    try:
        tree = ast.parse(code, filename="<script>")
    except SyntaxError:
        return json.dumps(empty)

    issues = []
    seen_issues = set()
    scene_get_ids = []
    created_entity_ids = set()
    get_variables = []
    set_variables = set()

    def add_issue(code_key, line, message):
        sig = (code_key, line, message)
        if sig in seen_issues:
            return
        seen_issues.add(sig)
        issues.append({
            "code": code_key,
            "line": line,
            "message": message,
        })

    # 1. Top-level camelCase hooks
    for stmt in tree.body:
        if isinstance(stmt, ast.FunctionDef) and stmt.name in _CAMELCASE_HOOKS:
            expected = _CAMELCASE_HOOKS[stmt.name]
            add_issue(
                "python_camelcase_hook",
                getattr(stmt, "lineno", None),
                f'フック名 "{stmt.name}" は Python ランタイムから呼ばれません。"{expected}" に変更してください。',
            )

    # 2. Scope-aware dict-return variable tracking (e.g. hud = ctx.get_hud(); hud.phase)
    def scan_block(stmts, dict_vars):
        for st in stmts:
            # Inspect expressions inside statement before assignment updates
            if isinstance(st, ast.Assign):
                scan_expr(st.value, dict_vars)
                kind = _classify_dict_call(st.value)
                for tgt in st.targets:
                    if isinstance(tgt, ast.Name):
                        if kind is not None:
                            dict_vars[tgt.id] = kind
                        elif tgt.id in dict_vars:
                            del dict_vars[tgt.id]
                    else:
                        scan_expr(tgt, dict_vars)
            elif isinstance(st, ast.AnnAssign):
                if st.value is not None:
                    scan_expr(st.value, dict_vars)
                kind = _classify_dict_call(st.value) if st.value is not None else None
                if isinstance(st.target, ast.Name):
                    if kind is not None:
                        dict_vars[st.target.id] = kind
                    elif st.target.id in dict_vars:
                        del dict_vars[st.target.id]
            elif isinstance(st, (ast.FunctionDef, ast.AsyncFunctionDef)):
                # New local scope per function
                scan_block(st.body, {})
            elif isinstance(st, ast.ClassDef):
                scan_block(st.body, {})
            elif isinstance(st, ast.If):
                scan_expr(st.test, dict_vars)
                scan_block(st.body, dict(dict_vars))
                scan_block(st.orelse, dict(dict_vars))
            elif isinstance(st, (ast.For, ast.AsyncFor)):
                scan_expr(st.iter, dict_vars)
                body_vars = dict(dict_vars)
                if isinstance(st.target, ast.Name) and st.target.id in body_vars:
                    del body_vars[st.target.id]
                scan_block(st.body, body_vars)
                scan_block(st.orelse, dict(dict_vars))
            elif isinstance(st, ast.While):
                scan_expr(st.test, dict_vars)
                scan_block(st.body, dict(dict_vars))
                scan_block(st.orelse, dict(dict_vars))
            elif isinstance(st, ast.With):
                body_vars = dict(dict_vars)
                for item in st.items:
                    scan_expr(item.context_expr, dict_vars)
                    if isinstance(item.optional_vars, ast.Name) and item.optional_vars.id in body_vars:
                        del body_vars[item.optional_vars.id]
                scan_block(st.body, body_vars)
            elif isinstance(st, ast.Try):
                scan_block(st.body, dict(dict_vars))
                for h in st.handlers:
                    scan_block(h.body, dict(dict_vars))
                scan_block(st.orelse, dict(dict_vars))
                scan_block(st.finalbody, dict(dict_vars))
            else:
                for child in ast.iter_child_nodes(st):
                    scan_expr(child, dict_vars)

    def scan_expr(node, dict_vars):
        if node is None:
            return
        if isinstance(node, ast.Attribute):
            # Direct call attribute access: ctx.get_hud().phase / ctx.get_camera_aim_ray().origin
            direct_kind = _classify_dict_call(node.value)
            if direct_kind is not None and node.attr not in _DICT_METHODS:
                api_label = "ctx.get_hud()" if direct_kind == "hud" else "ctx.get_camera_aim_ray()"
                add_issue(
                    "python_dict_attr_access",
                    getattr(node, "lineno", None),
                    f'{api_label} は dict を返すため ".{node.attr}" は AttributeError になります。{api_label}.get("{node.attr}") または ["{node.attr}"] を使ってください。',
                )
            elif isinstance(node.value, ast.Name) and node.value.id in dict_vars and node.attr not in _DICT_METHODS:
                var_name = node.value.id
                kind = dict_vars[var_name]
                api_label = "ctx.get_hud()" if kind == "hud" else "ctx.get_camera_aim_ray()"
                add_issue(
                    "python_dict_attr_access",
                    getattr(node, "lineno", None),
                    f'"{var_name}" は {api_label} が返す dict のため "{var_name}.{node.attr}" は AttributeError になります。{var_name}.get("{node.attr}") または {var_name}["{node.attr}"] を使ってください。',
                )
        elif isinstance(node, ast.Call):
            fn = node.func
            lineno = getattr(node, "lineno", None)
            if isinstance(fn, ast.Name):
                if fn.id in _CAMELCASE_GLOBAL_FUNCS:
                    expected = _CAMELCASE_GLOBAL_FUNCS[fn.id]
                    add_issue(
                        "python_camelcase_api",
                        lineno,
                        f'"{fn.id}()" は旧 camelCase 名です。Python API では "{expected}()" を使ってください。',
                    )
                elif fn.id == "create_entity" and len(node.args) >= 1 and isinstance(node.args[0], ast.Dict):
                    d = node.args[0]
                    for k, v in zip(d.keys, d.values):
                        if isinstance(k, ast.Constant) and k.value == "id" and isinstance(v, ast.Constant) and isinstance(v.value, str):
                            created_entity_ids.add(v.value)
            elif isinstance(fn, ast.Attribute):
                # ctx.<method>(...)
                if isinstance(fn.value, ast.Name) and fn.value.id == "ctx":
                    if fn.attr in _CAMELCASE_CTX_METHODS:
                        expected = _CAMELCASE_CTX_METHODS[fn.attr]
                        add_issue(
                            "python_camelcase_api",
                            lineno,
                            f'"ctx.{fn.attr}()" は旧 camelCase 名です。"ctx.{expected}()" を使ってください。',
                        )
                    elif fn.attr == "get_variable" and len(node.args) >= 1:
                        arg0 = node.args[0]
                        if isinstance(arg0, ast.Constant) and isinstance(arg0.value, str) and arg0.value.strip():
                            get_variables.append({"name": arg0.value, "line": lineno})
                    elif fn.attr == "set_variable" and len(node.args) >= 1:
                        arg0 = node.args[0]
                        if isinstance(arg0, ast.Constant) and isinstance(arg0.value, str) and arg0.value.strip():
                            set_variables.add(arg0.value)
                # ctx.<subobj>.<method>(...)
                elif (
                    isinstance(fn.value, ast.Attribute)
                    and isinstance(fn.value.value, ast.Name)
                    and fn.value.value.id == "ctx"
                ):
                    sub_name = fn.value.attr
                    sub_map = _CAMELCASE_SUB_METHODS.get(sub_name)
                    if sub_map and fn.attr in sub_map:
                        expected = sub_map[fn.attr]
                        add_issue(
                            "python_camelcase_api",
                            lineno,
                            f'"ctx.{sub_name}.{fn.attr}()" は旧 camelCase 名です。"ctx.{sub_name}.{expected}()" を使ってください。',
                        )
                    elif sub_name == "scene" and fn.attr == "get" and len(node.args) >= 1:
                        arg0 = node.args[0]
                        if isinstance(arg0, ast.Constant) and isinstance(arg0.value, str) and arg0.value.strip():
                            scene_get_ids.append({"id": arg0.value, "line": lineno})

        for child in ast.iter_child_nodes(node):
            scan_expr(child, dict_vars)

    scan_block(tree.body, {})

    return json.dumps({
        "checkedByAst": True,
        "issues": issues,
        "sceneGetIds": scene_get_ids,
        "createdEntityIds": sorted(created_entity_ids),
        "getVariables": get_variables,
        "setVariables": sorted(set_variables),
    }, ensure_ascii=False)

def _destroy_handle(obj):
    pass
`;
