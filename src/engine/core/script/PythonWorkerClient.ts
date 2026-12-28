import {
  diagnosePythonApiUsage,
  preloadPythonRuntime,
  validatePythonSafety,
  validatePythonSyntax,
  type PythonApiDiagnosticResult,
  type PythonSafetyResult,
  type PythonSyntaxCheckResult,
} from '../ScriptRuntime';
import type {
  PythonWorkerRequest,
  PythonWorkerRequestPayload,
  PythonWorkerResponse,
  WorkerScriptAnalysisEntry,
  WorkerScriptAnalysisItem,
  WorkerScriptStepResult,
  WorkerWorldSnapshot,
} from './pyodideWorkerProtocol';

export type PythonWorkerStatus = 'unsupported' | 'idle' | 'loading' | 'ready' | 'error';

export interface PythonWorkerLike {
  postMessage: (message: unknown) => void;
  terminate: () => void;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onerror: ((ev: { message?: string }) => void) | null;
}

export interface PythonWorkerStateSnapshot {
  supported: boolean;
  enabled: boolean;
  playModeEnabled: boolean;
  status: PythonWorkerStatus;
  lastError: string | null;
  watchdogTerminations: number;
  lastTickMs: number;
}

export class PythonWorkerTimeoutError extends Error {
  readonly code = 'worker_timeout';
  readonly timeoutMs: number;
  constructor(timeoutMs: number, message?: string) {
    super(
      message ??
        `Python WebWorker 実行が ${timeoutMs}ms を超えたため安全停止しました（重いループまたは無限処理）。`
    );
    this.name = 'PythonWorkerTimeoutError';
    this.timeoutMs = timeoutMs;
  }
}

interface PendingRpc {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout> | null;
}

const WORKER_PLAY_MODE_STORAGE_KEY = 'clarity_python_worker_play_v1';

function readInitialWorkerPlayMode(): boolean {
  try {
    if (typeof window === 'undefined') return true;
    const stored = window.localStorage.getItem(WORKER_PLAY_MODE_STORAGE_KEY);
    if (stored === '0') return false;
    return true;
  } catch {
    return true;
  }
}

let workerFactory: (() => PythonWorkerLike) | null = null;
let workerInstance: PythonWorkerLike | null = null;
let workerEnabled = true;
let workerPlayModeEnabled = readInitialWorkerPlayMode();
let workerStatus: PythonWorkerStatus = 'unsupported';
let workerLastError: string | null = null;
let workerIndexURL: string | null = null;
let workerInitPromise: Promise<void> | null = null;
let watchdogTerminations = 0;
let lastTickMs = 0;
let nextRpcId = 1;

const pendingRpcs = new Map<number, PendingRpc>();
const listeners = new Set<(snap: PythonWorkerStateSnapshot) => void>();

function resolveBrowserPyodideIndexUrl(): string | null {
  if (workerIndexURL) return workerIndexURL;
  if (typeof window !== 'undefined' && window.location?.href) {
    try {
      return new URL('./pyodide/', window.location.href).href;
    } catch {
      return './pyodide/';
    }
  }
  return null;
}

function getSnapshotInternal(): PythonWorkerStateSnapshot {
  return {
    supported: workerFactory !== null,
    enabled: workerEnabled,
    playModeEnabled: workerPlayModeEnabled,
    status: workerFactory === null ? 'unsupported' : workerStatus,
    lastError: workerLastError,
    watchdogTerminations,
    lastTickMs,
  };
}

function notifyListeners(): void {
  const snap = getSnapshotInternal();
  for (const fn of listeners) {
    fn(snap);
  }
}

function rejectAllPending(err: Error): void {
  for (const [id, pending] of pendingRpcs.entries()) {
    if (pending.timer !== null) clearTimeout(pending.timer);
    pending.reject(err);
    pendingRpcs.delete(id);
  }
}

/**
 * アプリ層（src/main.tsx 等）から Vite Module Worker ファクトリを登録する。
 * テスト時はモック/インプロセス Worker ファクトリを差し込んで検証できる。
 */
export function registerPythonWorkerFactory(factory: (() => PythonWorkerLike) | null): void {
  terminatePythonWorker();
  workerFactory = factory;
  workerStatus = factory ? 'idle' : 'unsupported';
  workerLastError = null;
  notifyListeners();
}

export function setPythonWorkerIndexURL(url: string | null): void {
  workerIndexURL = url;
}

export function setPythonWorkerEnabled(enabled: boolean): void {
  workerEnabled = enabled;
  if (!enabled) {
    terminatePythonWorker();
  }
  notifyListeners();
}

export function isPythonWorkerEnabled(): boolean {
  return workerEnabled && workerFactory !== null;
}

export function setPythonWorkerPlayMode(enabled: boolean): void {
  workerPlayModeEnabled = enabled;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(WORKER_PLAY_MODE_STORAGE_KEY, enabled ? '1' : '0');
    }
  } catch {
    // ignore storage errors
  }
  notifyListeners();
}

export function isPythonWorkerPlayModeEnabled(): boolean {
  return workerPlayModeEnabled && workerEnabled && workerFactory !== null;
}

export function getPythonWorkerSnapshot(): PythonWorkerStateSnapshot {
  return getSnapshotInternal();
}

export function onPythonWorkerStatusChange(
  listener: (snap: PythonWorkerStateSnapshot) => void
): () => void {
  listeners.add(listener);
  listener(getSnapshotInternal());
  return () => {
    listeners.delete(listener);
  };
}

/**
 * 稼働中の Pyodide WebWorker を即座に終了し、未完了 RPC を安全に破棄する。
 */
export function terminatePythonWorker(reason?: Error): void {
  const w = workerInstance;
  workerInstance = null;
  workerInitPromise = null;
  if (w) {
    w.onmessage = null;
    w.onerror = null;
    try {
      w.terminate();
    } catch {
      // ignore terminate errors
    }
  }
  if (pendingRpcs.size > 0) {
    rejectAllPending(reason ?? new Error('Python WebWorker が終了しました。'));
  }
  if (workerFactory) {
    if (workerStatus !== 'error') {
      workerStatus = 'idle';
    }
  } else {
    workerStatus = 'unsupported';
  }
  notifyListeners();
}

function ensureWorkerInstance(): PythonWorkerLike {
  if (workerInstance) return workerInstance;
  if (!workerFactory) {
    throw new Error('Python WebWorker ファクトリが未登録です。');
  }
  const w = workerFactory();
  w.onmessage = (ev) => {
    const resp = ev.data as PythonWorkerResponse | null;
    if (!resp || typeof resp.id !== 'number') return;
    const pending = pendingRpcs.get(resp.id);
    if (!pending) return;
    pendingRpcs.delete(resp.id);
    if (pending.timer !== null) clearTimeout(pending.timer);
    if (resp.ok) {
      pending.resolve(resp.data);
    } else {
      pending.reject(new Error(resp.error || 'Python WebWorker RPC error'));
    }
  };
  w.onerror = (ev) => {
    const msg = ev?.message || 'Python WebWorker で予期しないエラーが発生しました。';
    workerLastError = msg;
    workerStatus = 'error';
    terminatePythonWorker(new Error(msg));
  };
  workerInstance = w;
  return w;
}

function sendWorkerRpc<T>(
  payload: PythonWorkerRequestPayload,
  timeoutMs: number
): Promise<T> {
  const w = ensureWorkerInstance();
  const id = nextRpcId++;
  const req = { ...payload, id } as PythonWorkerRequest;

  return new Promise<T>((resolve, reject) => {
    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            if (!pendingRpcs.has(id)) return;
            watchdogTerminations++;
            const timeoutErr = new PythonWorkerTimeoutError(timeoutMs);
            workerLastError = timeoutErr.message;
            workerStatus = 'idle';
            terminatePythonWorker(timeoutErr);
          }, timeoutMs)
        : null;

    pendingRpcs.set(id, {
      resolve: (val) => resolve(val as T),
      reject,
      timer,
    });

    try {
      w.postMessage(req);
    } catch (err) {
      pendingRpcs.delete(id);
      if (timer !== null) clearTimeout(timer);
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

/**
 * Pyodide WebWorker をバックグラウンドで初期化する（メインスレッドをブロックしない）。
 * Worker が利用できない環境（Node / 非対応ブラウザ / 無効化時）は false を返す。
 */
export async function preloadPythonWorker(timeoutMs = 45_000): Promise<boolean> {
  if (!workerEnabled || !workerFactory) {
    return false;
  }
  if (workerStatus === 'ready' && workerInstance) {
    return true;
  }
  if (workerInitPromise) {
    try {
      await workerInitPromise;
      return workerStatus === 'ready';
    } catch {
      return false;
    }
  }

  workerStatus = 'loading';
  workerLastError = null;
  notifyListeners();

  workerInitPromise = (async () => {
    try {
      await sendWorkerRpc<{ ready: boolean }>(
        { type: 'init', indexURL: resolveBrowserPyodideIndexUrl() },
        timeoutMs
      );
      workerStatus = 'ready';
      workerLastError = null;
      notifyListeners();
    } catch (err) {
      workerLastError = err instanceof Error ? err.message : String(err);
      workerStatus = 'error';
      workerInitPromise = null;
      notifyListeners();
      throw err;
    }
  })();

  try {
    await workerInitPromise;
    return true;
  } catch {
    return false;
  }
}

export async function validatePythonSyntaxAsync(
  code: string,
  options: { timeoutMs?: number } = {}
): Promise<PythonSyntaxCheckResult> {
  if (!code.trim()) return { valid: true };
  if (isPythonWorkerEnabled()) {
    const ready = await preloadPythonWorker();
    if (ready) {
      return sendWorkerRpc<PythonSyntaxCheckResult>(
        { type: 'validate_syntax', code },
        options.timeoutMs ?? 4_000
      );
    }
  }
  await preloadPythonRuntime();
  return validatePythonSyntax(code);
}

export async function validatePythonSafetyAsync(
  code: string,
  options: { timeoutMs?: number } = {}
): Promise<PythonSafetyResult> {
  if (!code.trim()) return { safe: true, checkedByAst: true, issues: [] };
  if (isPythonWorkerEnabled()) {
    const ready = await preloadPythonWorker();
    if (ready) {
      return sendWorkerRpc<PythonSafetyResult>(
        { type: 'validate_safety', code },
        options.timeoutMs ?? 4_000
      );
    }
  }
  await preloadPythonRuntime();
  return validatePythonSafety(code);
}

export async function diagnosePythonApiUsageAsync(
  code: string,
  options: { timeoutMs?: number } = {}
): Promise<PythonApiDiagnosticResult> {
  if (!code.trim()) {
    return {
      checkedByAst: true,
      issues: [],
      sceneGetIds: [],
      createdEntityIds: [],
      getVariables: [],
      setVariables: [],
    };
  }
  if (isPythonWorkerEnabled()) {
    const ready = await preloadPythonWorker();
    if (ready) {
      return sendWorkerRpc<PythonApiDiagnosticResult>(
        { type: 'diagnose_api', code },
        options.timeoutMs ?? 4_000
      );
    }
  }
  await preloadPythonRuntime();
  return diagnosePythonApiUsage(code);
}

/**
 * 複数スクリプトの構文・AST安全・API誤用診断を 1 回の Worker RPC でまとめて実行する。
 * Worker 非対応/無効環境ではメインスレッド Pyodide へ安全にフォールバックする。
 */
export async function analyzePythonScriptsBatchAsync(
  items: readonly WorkerScriptAnalysisItem[],
  options: { timeoutMs?: number } = {}
): Promise<WorkerScriptAnalysisEntry[]> {
  if (items.length === 0) return [];
  if (isPythonWorkerEnabled()) {
    const ready = await preloadPythonWorker();
    if (ready) {
      return sendWorkerRpc<WorkerScriptAnalysisEntry[]>(
        { type: 'analyze_batch', items: [...items] },
        options.timeoutMs ?? 6_000
      );
    }
  }
  await preloadPythonRuntime();
  return items.map((item) => ({
    key: item.key,
    syntax: validatePythonSyntax(item.code),
    safety: validatePythonSafety(item.code),
    apiDiag: diagnosePythonApiUsage(item.code),
  }));
}

export async function resetPythonWorkerScripts(): Promise<void> {
  if (!workerInstance || workerStatus !== 'ready') return;
  try {
    await sendWorkerRpc<{ reset: boolean }>({ type: 'reset_scripts' }, 2_000);
  } catch {
    // ignore reset failures when worker is restarting
  }
}

/**
 * Play モード 1 フレーム分のスクリプト実行を Pyodide WebWorker で非同期実行する。
 * タイムアウト時は Worker を強制終了し、次回呼び出し時にクリーンな Worker を自動再起動する。
 */
export async function stepScriptsInWorkerAsync(
  snapshot: WorkerWorldSnapshot,
  options: { timeoutMs?: number } = {}
): Promise<WorkerScriptStepResult> {
  const ready = await preloadPythonWorker();
  if (!ready) {
    throw new Error(workerLastError || 'Python WebWorker を起動できませんでした。');
  }
  const result = await sendWorkerRpc<WorkerScriptStepResult>(
    { type: 'step_scripts', snapshot },
    options.timeoutMs ?? 500
  );
  lastTickMs = result.durationMs;
  return result;
}
