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
  };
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

def _w_wrap_dict(obj):
    if isinstance(obj, dict):
        d = _WAttrDict()
        for k, v in obj.items():
            d[k] = _w_wrap_dict(v)
        return d
    if isinstance(obj, list):
        return [_w_wrap_dict(item) for item in obj]
    return obj

class _WTransform:
    def __init__(self, data, on_change):
        object.__setattr__(self, "_data", dict(data))
        object.__setattr__(self, "_on_change", on_change)

    def __getattr__(self, name):
        d = object.__getattribute__(self, "_data")
        if name in d:
            return d[name]
        raise AttributeError(name)

    def __setattr__(self, name, value):
        d = object.__getattribute__(self, "_data")
        if isinstance(value, (int, float)) and _w_math.isfinite(value):
            val = float(value)
            d[name] = val
            object.__getattribute__(self, "_on_change")(name, val)

class _WRenderable:
    def __init__(self, color, visible, on_change):
        object.__setattr__(self, "_color", color)
        object.__setattr__(self, "_visible", bool(visible))
        object.__setattr__(self, "_on_change", on_change)

    def __getattr__(self, name):
        if name == "color":
            return object.__getattribute__(self, "_color")
        if name == "visible":
            return object.__getattribute__(self, "_visible")
        raise AttributeError(name)

    def __setattr__(self, name, value):
        if name == "color":
            object.__setattr__(self, "_color", str(value))
            object.__getattribute__(self, "_on_change")("color", str(value))
        elif name == "visible":
            object.__setattr__(self, "_visible", bool(value))
            object.__getattribute__(self, "_on_change")("visible", bool(value))

class _WEntity:
    def __init__(self, snap, mutations, is_spawned=False, spawn_opts=None):
        object.__setattr__(self, "_snap", snap)
        object.__setattr__(self, "_mutations", mutations)
        object.__setattr__(self, "_is_spawned", is_spawned)
        object.__setattr__(self, "_spawn_opts", spawn_opts)
        eid = snap["id"]

        def _on_t(k, v):
            if is_spawned and spawn_opts is not None:
                spawn_opts.setdefault("transform", {})[k] = v
                return
            m = mutations.setdefault(eid, {})
            m.setdefault("transform", {})[k] = v

        def _on_r(k, v):
            if is_spawned and spawn_opts is not None:
                spawn_opts.setdefault("renderable", {})[k] = v
                return
            m = mutations.setdefault(eid, {})
            m[k] = v

        object.__setattr__(self, "_transform", _WTransform(snap.get("transform", {}), _on_t))
        object.__setattr__(
            self,
            "_renderable",
            _WRenderable(snap.get("color", "#ffffff"), snap.get("visible", True), _on_r),
        )
        object.__setattr__(self, "_components", _w_wrap_dict(snap.get("components", {})))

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
        raise AttributeError(name)

    def __setattr__(self, name, value):
        snap = object.__getattribute__(self, "_snap")
        mutations = object.__getattribute__(self, "_mutations")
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
                    mutations.setdefault(eid, {})[name] = val
        elif name in ("name", "tag"):
            val = str(value)
            snap[name] = val
            if is_spawned and spawn_opts is not None:
                spawn_opts[name] = val
            else:
                mutations.setdefault(eid, {})[name] = val
        elif name in ("isStatic", "isTrigger"):
            val = bool(value)
            snap[name] = val
            if is_spawned and spawn_opts is not None:
                spawn_opts[name] = val
            else:
                mutations.setdefault(eid, {})[name] = val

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

    def play_bounce(self):
        self._calls.append({"method": "play_bounce", "args": []})

    def play_tone(self, freq_start, freq_end=None, duration=0.1, wave_type="sine", volume=0.15, delay=0.0, pan=0.0):
        self._calls.append({
            "method": "play_tone",
            "args": [float(freq_start), float(freq_start if freq_end is None else freq_end), float(duration), str(wave_type), float(volume), float(delay), float(pan)],
        })

    def play_bgm(self, preset="adventure"):
        self._calls.append({"method": "play_bgm", "args": [str(preset)]})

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

class _WContext:
    def __init__(self, scene, inp, sound, particles, hud, camera_yaw, hud_patch, camera_calls, logs, active_ref):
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
_w_spawn_seq = 0
_w_active_mutations = {}

def _w_create_entity(opts=None):
    global _w_spawn_seq
    _w_spawn_seq += 1
    raw = dict(opts) if isinstance(opts, dict) else {}
    eid = str(raw.get("id") or f"worker_spawn_{_w_spawn_seq}")
    raw["id"] = eid
    snap = {
        "id": eid,
        "name": str(raw.get("name", "Entity")),
        "tag": str(raw.get("tag", "prop")),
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
        "color": (raw.get("renderable") or {}).get("color", "#ffffff") if isinstance(raw.get("renderable"), dict) else "#ffffff",
        "visible": True,
        "components": dict(raw.get("components") or {}) if isinstance(raw.get("components"), dict) else {},
    }
    return _WEntity(snap, _w_active_mutations, is_spawned=True, spawn_opts=raw)

_clarity_mod.create_entity = _w_create_entity

def _w_reset_scripts():
    global _w_spawn_seq
    _w_instances.clear()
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
    global _w_active_mutations
    snap = _w_json.loads(snapshot_json)
    dt = float(snap.get("dt", 1.0 / 60.0))
    mutations = {}
    _w_active_mutations = mutations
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

    entities_by_id = {}
    for es in snap.get("entities", []):
        entities_by_id[es["id"]] = _WEntity(es, mutations)

    active_ref = ["", "Script"]
    scene = _WScene(
        entities_by_id,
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
    )

    col_map = {}
    col_events = []
    for c in snap.get("collisions", []):
        ea = entities_by_id.get(c["aId"])
        eb = entities_by_id.get(c["bId"])
        if ea is not None and eb is not None:
            ev = _WAttrDict({"entityA": ea, "entityB": eb, "isTrigger": bool(c.get("isTrigger", False))})
            col_events.append(ev)
            col_map.setdefault(ea.id, []).append(eb)
            col_map.setdefault(eb.id, []).append(ea)

    for target in snap.get("targets", []):
        eid = target["entityId"]
        code = target.get("code", "")
        ent = entities_by_id.get(eid)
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
          : { indexURL: indexURL ?? './pyodide/' };
        const py = (await pyodideMod.loadPyodide(loadOptions)) as unknown as WorkerPyodide;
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
