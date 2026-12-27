import { SoundManager } from '../audio/SoundManager';
import { ParticleSystem } from '../fx/ParticleSystem';
import type { CollisionEvent } from '../physics/Collision';
import { raycastScene } from '../physics/Raycast';
import { cloneEntity, createEntity, type Entity, type EntityComponentData } from './Entity';
import { applyDamage } from './behaviors/health';
import type { ConsoleLogEntry, ConsoleLogLevel, GameContext } from './GameContext';
import { InputManager } from './InputManager';
import { SplinePath } from './Path';
import { Scene, type VariableValue } from './Scene';
import { CLARITY_PYTHON_BOOTSTRAP } from './script/pythonBootstrap';
import { SCRIPT_TEMPLATES, type ScriptTemplateItem } from './script/scriptTemplates';
export { SCRIPT_TEMPLATES, type ScriptTemplateItem };

export interface ScriptBehavior extends EntityComponentData {
  code: string;
  enabled: boolean;
  language?: 'python';
  lastError?: string;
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

export interface PythonApiDiagnosticIssue {
  code: 'python_dict_attr_access' | 'python_camelcase_hook' | 'python_camelcase_api';
  message: string;
  line?: number | null;
}

export interface PythonApiDiagnosticResult {
  checkedByAst: boolean;
  issues: PythonApiDiagnosticIssue[];
  sceneGetIds: Array<{ id: string; line?: number | null }>;
  createdEntityIds: string[];
  getVariables: Array<{ name: string; line?: number | null }>;
  setVariables: string[];
}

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
  call_on_start: (fn: unknown, entity: Entity, pyCtx: unknown, stateObj: unknown) => void;
  call_on_update: (
    fn: unknown,
    entity: Entity,
    pyCtx: unknown,
    dtStr: string,
    collisions: CollisionEvent[],
    stateObj: unknown
  ) => void;
  call_on_collide: (
    fn: unknown,
    entity: Entity,
    other: Entity,
    pyCtx: unknown,
    stateObj: unknown
  ) => void;
  run_with_trace: (
    fn: unknown,
    hookKind: 'on_start' | 'on_update' | 'on_collide',
    entity: Entity,
    pyCtx: unknown,
    dtStrOrOther: unknown,
    collisions: CollisionEvent[] | null,
    stateObj: unknown,
    frameNumberStr: string,
    maxEventsStr: string,
    eventOffsetStr: string,
    callIdOffsetStr: string,
    getLogCountStr: () => string
  ) => string;
  validate_syntax: (code: string) => string;
  validate_safety: (code: string) => string;
  diagnose_api: (code: string) => string;
  reset_loop_guard: () => void;
  destroy_handle: (obj: unknown) => void;
}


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
      const NUM_INT_PREFIX = '\x00__INT__:';
      const NUM_FLT_PREFIX = '\x00__FLT__:';
      const PROP_MISSING = '\x00__MISSING__';

      const encodeSafeJsVal = (val: unknown): unknown => {
        if (typeof val === 'number') {
          if (Number.isSafeInteger(val) && !Object.is(val, -0)) {
            return `${NUM_INT_PREFIX}${val}`;
          }
          return `${NUM_FLT_PREFIX}${Object.is(val, -0) ? '-0' : String(val)}`;
        }
        return val;
      };

      const serializeSplinePath = (
        points: ConstructorParameters<typeof SplinePath>[0],
        opts?: ConstructorParameters<typeof SplinePath>[1]
      ): string => {
        const sp = new SplinePath(points, opts);
        return JSON.stringify({
          closed: sp.closed,
          totalLength: sp.totalLength,
          samples: sp.samples,
        });
      };

      py.globals.set('_js_parse_json', (jsonStr: string): unknown => JSON.parse(jsonStr));
      py.globals.set('_js_stringify_val', (val: unknown): string | undefined => {
        try {
          const out = JSON.stringify(val);
          return out === undefined ? undefined : out;
        } catch {
          return undefined;
        }
      });
      py.globals.set('_js_get_len_str', (arr: { length?: number } | null | undefined): string =>
        String(arr && typeof arr.length === 'number' ? arr.length : 0)
      );
      py.globals.set('_js_get_index_safe', (arr: Record<number, unknown>, idxStr: string): unknown =>
        encodeSafeJsVal(arr[Number(idxStr)])
      );
      py.globals.set(
        '_js_get_prop_safe',
        (obj: Record<string, unknown> | null | undefined, key: string): unknown => {
          if (obj === null || obj === undefined) return PROP_MISSING;
          const val = obj[key];
          if (val === undefined && !(key in obj)) return PROP_MISSING;
          if (typeof val === 'function') {
            return (val as (...args: unknown[]) => unknown).bind(obj);
          }
          return encodeSafeJsVal(val);
        }
      );
      py.globals.set(
        '_js_set_prop_safe',
        (obj: Record<string, unknown>, key: string, val: unknown): void => {
          obj[key] = val;
        }
      );
      py.globals.set(
        '_js_set_num_str',
        (obj: Record<string, unknown>, key: string, numStr: string): void => {
          obj[key] = Number(numStr);
        }
      );
      py.globals.set(
        '_js_input_get_axis_str',
        (rawInput: { getAxis?: (name: string) => number }, name: string): string => {
          const v = typeof rawInput?.getAxis === 'function' ? rawInput.getAxis(name) : 0;
          return String(Number.isFinite(v) ? v : 0);
        }
      );
      py.globals.set(
        '_js_get_variable_json',
        (
          rawOwner: { getVariable: (name: string) => VariableValue | undefined },
          name: string
        ): string | undefined => {
          const v = rawOwner.getVariable(name);
          return v === undefined ? undefined : JSON.stringify(v);
        }
      );
      py.globals.set(
        '_js_set_variable_json',
        (rawOwner: { setVariable: (name: string, value: VariableValue) => void }, name: string, valJson: string): void => {
          rawOwner.setVariable(name, JSON.parse(valJson) as VariableValue);
        }
      );
      py.globals.set(
        '_js_scene_get_environment_json',
        (rawScene: { getEnvironment?: () => unknown }): string =>
          JSON.stringify(rawScene.getEnvironment ? rawScene.getEnvironment() : {})
      );
      py.globals.set(
        '_js_scene_set_environment_json',
        (rawScene: { setEnvironment?: (patch: Record<string, unknown>) => void }, patchJson: string): void => {
          if (typeof rawScene.setEnvironment === 'function') {
            rawScene.setEnvironment(JSON.parse(patchJson) as Record<string, unknown>);
          }
        }
      );
      py.globals.set(
        '_js_particles_emit_json',
        (rawParticles: ParticleSystem, optsJson: string): void => {
          rawParticles.emit(JSON.parse(optsJson) as Parameters<ParticleSystem['emit']>[0]);
        }
      );
      py.globals.set(
        '_js_sound_play_tone_json',
        (rawSound: SoundManager, argsJson: string): void => {
          const [freqStart, freqEnd, duration, waveType, volume, delay, pan] = JSON.parse(
            argsJson
          ) as Parameters<SoundManager['playTone']>;
          rawSound.playTone(freqStart, freqEnd, duration, waveType, volume, delay, pan);
        }
      );
      py.globals.set(
        '_js_sound_play_spatial_tone_json',
        (rawSound: SoundManager, srcJson: string, listenerJson: string, optsJson: string): void => {
          const src = JSON.parse(srcJson) as Parameters<SoundManager['playSpatialTone']>[0];
          const listener = JSON.parse(listenerJson) as Parameters<SoundManager['playSpatialTone']>[1];
          const opts = optsJson
            ? (JSON.parse(optsJson) as Parameters<SoundManager['playSpatialTone']>[2])
            : undefined;
          rawSound.playSpatialTone(src, listener, opts);
        }
      );
      py.globals.set(
        '_js_sound_set_bgm_tempo_json',
        (rawSound: SoundManager, argsJson: string): void => {
          const [tempo, pitch] = JSON.parse(argsJson) as [number, number];
          rawSound.setBgmTempo(tempo, pitch);
        }
      );
      py.globals.set('_js_sound_get_bgm_tempo_str', (rawSound: SoundManager): string =>
        String(rawSound.getBgmTempo())
      );
      py.globals.set(
        '_js_sound_set_master_volume_str',
        (rawSound: SoundManager, volStr: string): void => {
          rawSound.setMasterVolume(Number(volStr));
        }
      );
      py.globals.set('_js_ctx_set_hud_json', (rawCtx: GameContext, partialJson: string): void => {
        rawCtx.setHud(JSON.parse(partialJson) as Parameters<GameContext['setHud']>[0]);
      });
      py.globals.set('_js_ctx_get_hud_json', (rawCtx: GameContext): string =>
        JSON.stringify(rawCtx.getHud())
      );
      py.globals.set(
        '_js_ctx_shake_camera_json',
        (rawCtx: GameContext, argsJson: string): void => {
          const [intensity, duration] = JSON.parse(argsJson) as [number, number];
          rawCtx.shakeCamera(intensity, duration);
        }
      );
      py.globals.set(
        '_js_ctx_set_camera_target_json',
        (rawCtx: GameContext, argsJson: string): void => {
          const [x, y, z] = JSON.parse(argsJson) as [number, number, number];
          rawCtx.setCameraTarget(x, y, z);
        }
      );
      py.globals.set(
        '_js_ctx_set_camera_pose_json',
        (rawCtx: GameContext, poseJson: string): void => {
          rawCtx.setCameraPose?.(
            JSON.parse(poseJson) as Parameters<NonNullable<GameContext['setCameraPose']>>[0]
          );
        }
      );
      py.globals.set('_js_ctx_get_camera_yaw_str', (rawCtx: GameContext): string =>
        String(rawCtx.getCameraYaw())
      );
      py.globals.set(
        '_js_ctx_get_camera_aim_ray_json',
        (rawCtx: GameContext): string | undefined => {
          const res = rawCtx.getCameraAimRay?.();
          return res ? JSON.stringify(res) : undefined;
        }
      );
      py.globals.set(
        '_js_ctx_raycast_json',
        (
          rawCtx: GameContext,
          originJson: string,
          dirJson: string,
          optsJson: string
        ): { entity: Entity; metaJson: string } | undefined => {
          if (!rawCtx.raycast) return undefined;
          const origin = JSON.parse(originJson) as Parameters<NonNullable<GameContext['raycast']>>[0];
          const dir = JSON.parse(dirJson) as Parameters<NonNullable<GameContext['raycast']>>[1];
          const opts = optsJson
            ? (JSON.parse(optsJson) as Parameters<NonNullable<GameContext['raycast']>>[2])
            : undefined;
          const hit = rawCtx.raycast(origin, dir, opts);
          if (!hit) return undefined;
          return {
            entity: hit.entity,
            metaJson: JSON.stringify({
              point: hit.point,
              normal: hit.normal,
              distance: hit.distance,
            }),
          };
        }
      );
      py.globals.set(
        '_js_ctx_get_terrain_height',
        (rawCtx: GameContext, x: number, z: number, terrainId: string): number | undefined => {
          const val = rawCtx.getTerrainHeight?.(x, z, terrainId || undefined);
          return typeof val === 'number' && Number.isFinite(val) ? val : undefined;
        }
      );
      py.globals.set('_js_create_entity_json', (optsJson: string): Entity =>
        optsJson
          ? createEntity(JSON.parse(optsJson) as Parameters<typeof createEntity>[0])
          : createEntity()
      );
      py.globals.set(
        '_js_apply_damage_json',
        (
          target: Entity,
          amountStr: string,
          attackerTeam: string,
          ctx: GameContext,
          optsJson: string
        ): string => {
          const opts = optsJson
            ? (JSON.parse(optsJson) as Parameters<typeof applyDamage>[4])
            : undefined;
          return JSON.stringify(applyDamage(target, Number(amountStr), attackerTeam, ctx, opts));
        }
      );
      py.globals.set(
        '_js_create_spline_path_json',
        (pointsJson: string, optsJson: string): string =>
          serializeSplinePath(
            JSON.parse(pointsJson) as ConstructorParameters<typeof SplinePath>[0],
            optsJson
              ? (JSON.parse(optsJson) as ConstructorParameters<typeof SplinePath>[1])
              : undefined
          )
      );
      py.globals.set(
        '_js_create_spline_path_json_from_js',
        (points: ConstructorParameters<typeof SplinePath>[0], optsJson: string): string =>
          serializeSplinePath(
            points,
            optsJson
              ? (JSON.parse(optsJson) as ConstructorParameters<typeof SplinePath>[1])
              : undefined
          )
      );

      py.runPython(CLARITY_PYTHON_BOOTSTRAP);

      pyodideInstance = py;
      bootstrapApi = {
        compile_script: py.globals.get('_compile_script') as PyBootstrapApi['compile_script'],
        create_namespace: py.globals.get('_create_namespace') as PyBootstrapApi['create_namespace'],
        create_state: py.globals.get('_create_state') as PyBootstrapApi['create_state'],
        wrap_context: py.globals.get('_wrap_context') as PyBootstrapApi['wrap_context'],
        state_to_json: py.globals.get('_state_to_json') as PyBootstrapApi['state_to_json'],
        call_on_start: py.globals.get('_call_on_start') as PyBootstrapApi['call_on_start'],
        call_on_update: py.globals.get('_call_on_update') as PyBootstrapApi['call_on_update'],
        call_on_collide: py.globals.get('_call_on_collide') as PyBootstrapApi['call_on_collide'],
        run_with_trace: py.globals.get('_run_with_trace') as PyBootstrapApi['run_with_trace'],
        validate_syntax: py.globals.get('_validate_syntax') as PyBootstrapApi['validate_syntax'],
        validate_safety: py.globals.get('_validate_safety') as PyBootstrapApi['validate_safety'],
        diagnose_api: py.globals.get('_diagnose_python_api') as PyBootstrapApi['diagnose_api'],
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

/**
 * CPython AST を用いて、Clarity Python API のよくある誤用
 * （dict 戻り値への属性アクセス、旧 camelCase フック/API、シーン横断 ID/変数参照）を静的抽出する。
 */
export function diagnosePythonApiUsage(code: string): PythonApiDiagnosticResult {
  const empty: PythonApiDiagnosticResult = {
    checkedByAst: false,
    issues: [],
    sceneGetIds: [],
    createdEntityIds: [],
    getVariables: [],
    setVariables: [],
  };
  if (!code.trim()) {
    return { ...empty, checkedByAst: true };
  }
  if (!bootstrapApi) {
    return empty;
  }
  try {
    const raw = bootstrapApi.diagnose_api(code);
    return JSON.parse(raw) as PythonApiDiagnosticResult;
  } catch {
    return empty;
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
          if (hookKind === 'on_start') {
            bootstrapApi!.call_on_start(fn, entity, pyCtx, inst!.state);
          } else if (hookKind === 'on_update') {
            bootstrapApi!.call_on_update(
              fn,
              entity,
              pyCtx,
              String(dtOrOther as number),
              colsArg ?? [],
              inst!.state
            );
          } else {
            bootstrapApi!.call_on_collide(fn, entity, dtOrOther as Entity, pyCtx, inst!.state);
          }
          return true;
        }
        const maxEvents = traceOptions.maxEvents ?? 4000;
        const remaining = Math.max(1, maxEvents - mergedTrace.events.length);
        if (mergedTrace.events.length >= maxEvents) {
          mergedTrace.truncated = true;
          return true;
        }
        const getLogCountFn = traceOptions.getLogCount ?? (() => 0);
        const rawJson = bootstrapApi!.run_with_trace(
          fn,
          hookKind,
          entity,
          pyCtx,
          hookKind === 'on_update' ? String(dtOrOther as number) : dtOrOther,
          colsArg,
          inst!.state,
          String(traceOptions.frameNumber),
          String(remaining),
          String(mergedTrace.events.length),
          String(mergedTrace.callHistory.length + 1),
          () => String(getLogCountFn())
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
