export const CLARITY_PYTHON_BOOTSTRAP = `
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
