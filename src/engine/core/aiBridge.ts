import { diffScenes, type SceneDiffReport } from './aiEducation';
import type { GameEngine, EntityUpdatePatch } from './Engine';
import type { CreateEntityOptions } from './Entity';
import { explainPythonError } from './pythonCoach';
import { getSceneSummary, validateSceneJSON } from './sceneSchema';
import { preloadPythonRuntime, validatePythonSafety } from './ScriptRuntime';
import type { CreateUIWidgetOptions } from './UIWidget';

export type AIBridgeConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface AIBridgeToolResult {
  ok: boolean;
  data?: unknown;
  imageBase64?: string;
  imageMimeType?: string;
  error?: string;
}

export interface AIBridgeActivityEntry {
  id: number;
  timestamp: number;
  toolName: string;
  ok: boolean;
  summaryJa: string;
  diff?: SceneDiffReport;
}

export interface AIBridgeStateSnapshot {
  status: AIBridgeConnectionStatus;
  url: string;
  lastError: string | null;
  lastToolName: string | null;
  lastToolAt: number | null;
  toolCallCount: number;
  lastDiff: SceneDiffReport | null;
  recentActivities: readonly AIBridgeActivityEntry[];
}

export interface AIBridgeToolOptions {
  resolveAsset?: (assetId: string, x: number, y: number, z: number) => CreateEntityOptions[] | null;
  requireConfirm?: boolean;
  confirmAction?: (toolName: string, summaryJa: string) => boolean;
}

const MUTATING_TOOLS = new Set([
  'spawn_entities',
  'update_entity',
  'set_entity_script',
  'set_ui_widget',
  'undo_last_action',
]);

export function isLocalhostWebSocketUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:') return false;
    return parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';
  } catch {
    return false;
  }
}

/**
 * 外部 AI (MCP) から受け取った 8 種の最小ツール要求を、
 * 安全ゲート（Python AST / Scene スキーマ / Undo 記録 / 任意確認）経由で実行する。
 */
export async function executeAIBridgeTool(
  engine: GameEngine,
  name: string,
  args: Record<string, unknown> = {},
  options: AIBridgeToolOptions = {}
): Promise<AIBridgeToolResult> {
  if (options.requireConfirm && MUTATING_TOOLS.has(name) && options.confirmAction) {
    const allowed = options.confirmAction(
      name,
      `外部 AI がツール「${name}」でシーンまたはスクリプトを変更しようとしています。実行しますか？（Undo で戻せます）`
    );
    if (!allowed) {
      return { ok: false, error: 'ユーザーによって変更がキャンセルされました。' };
    }
  }

  switch (name) {
    case 'get_scene_summary': {
      return { ok: true, data: getSceneSummary(engine.scene) };
    }

    case 'spawn_entities': {
      let toSpawn: CreateEntityOptions[] = [];
      if (typeof args.assetId === 'string' && args.assetId.trim()) {
        if (!options.resolveAsset) {
          return { ok: false, error: 'AssetCatalog リゾルバが未設定です。' };
        }
        const x = Number.isFinite(Number(args.x)) ? Number(args.x) : 0;
        const y = Number.isFinite(Number(args.y)) ? Number(args.y) : 0;
        const z = Number.isFinite(Number(args.z)) ? Number(args.z) : 0;
        const resolved = options.resolveAsset(args.assetId.trim(), x, y, z);
        if (!resolved || resolved.length === 0) {
          return { ok: false, error: `未知の assetId です: "${args.assetId}"` };
        }
        toSpawn = resolved;
      } else if (Array.isArray(args.entities)) {
        toSpawn = args.entities as CreateEntityOptions[];
      } else {
        return { ok: false, error: 'assetId または entities 配列を指定してください。' };
      }

      // 配置候補に script が含まれる場合は Python AST 安全検証を通す
      const hasScript = toSpawn.some((e) => Boolean(e.components?.script));
      if (hasScript) {
        await preloadPythonRuntime();
      }
      const previewCheck = validateSceneJSON({
        version: 2,
        entities: toSpawn.map((e, i) => ({
          id: e.id ?? `ai_spawn_${i}`,
          name: e.name ?? `Entity_${i}`,
          tag: e.tag ?? 'prop',
          ...(e.parentId !== undefined ? { parentId: e.parentId } : {}),
          ...(e.transform ? { transform: e.transform } : {}),
          ...(e.renderable ? { renderable: e.renderable } : {}),
          ...(e.colliderShape ? { colliderShape: e.colliderShape } : {}),
          ...(e.friction !== undefined ? { friction: e.friction } : {}),
          ...(e.restitution !== undefined ? { restitution: e.restitution } : {}),
          ...(e.gravityScale !== undefined ? { gravityScale: e.gravityScale } : {}),
          ...(e.components ? { components: e.components } : {}),
        })),
      });
      if (!previewCheck.valid) {
        return {
          ok: false,
          error: `スキーマ検証エラー: ${previewCheck.errors.map((e) => `${e.path}: ${e.message}`).join('; ')}`,
          data: { errors: previewCheck.errors },
        };
      }

      const created = engine.spawnEntitiesBatch(toSpawn);
      return {
        ok: true,
        data: {
          spawnedIds: created.map((e) => e.id),
          count: created.length,
          summary: getSceneSummary(engine.scene),
        },
      };
    }

    case 'update_entity': {
      const id = typeof args.id === 'string' ? args.id.trim() : '';
      if (!id || !engine.scene.has(id)) {
        return { ok: false, error: `対象 Entity が見つかりません: "${id}"` };
      }
      const patch =
        args.patch && typeof args.patch === 'object' ? (args.patch as EntityUpdatePatch) : null;
      if (!patch) {
        return { ok: false, error: 'patch オブジェクトを指定してください。' };
      }
      engine.updateEntity(id, patch);
      return { ok: true, data: { updatedId: id, summary: getSceneSummary(engine.scene) } };
    }

    case 'set_entity_script': {
      const id = typeof args.id === 'string' ? args.id.trim() : '';
      if (!id || !engine.scene.has(id)) {
        return { ok: false, error: `対象 Entity が見つかりません: "${id}"` };
      }
      if (typeof args.code !== 'string') {
        return { ok: false, error: 'code (Python 文字列) を指定してください。' };
      }
      await preloadPythonRuntime();
      const safety = validatePythonSafety(args.code);
      if (!safety.safe) {
        const first = safety.issues[0];
        const teacher = explainPythonError(first?.message, first?.line);
        return {
          ok: false,
          error: `Python 安全/構文エラー: ${safety.issues.map((i) => `${i.line ? `L${i.line} ` : ''}${i.message}`).join('; ')}`,
          data: { issues: safety.issues, teacherAdvice: teacher },
        };
      }
      engine.setEntityComponent(id, 'script', {
        enabled: args.enabled !== false,
        language: 'python',
        code: args.code,
      });
      return { ok: true, data: { entityId: id, safety } };
    }

    case 'set_ui_widget': {
      const raw =
        args.widget && typeof args.widget === 'object'
          ? (args.widget as CreateUIWidgetOptions)
          : null;
      if (!raw) {
        return { ok: false, error: 'widget オブジェクトを指定してください。' };
      }
      const existing = raw.id
        ? engine.scene.getUIWidgets().find((w) => w.id === raw.id)
        : undefined;
      if (existing) {
        engine.updateUIWidget(existing.id, raw);
        return { ok: true, data: { widgetId: existing.id, action: 'updated' } };
      }
      const created = engine.addUIWidget(raw);
      return { ok: true, data: { widgetId: created.id, action: 'added' } };
    }

    case 'play_and_inspect': {
      const frames = Math.max(1, Math.min(180, Math.floor(Number(args.frames ?? 30) || 30)));
      const stopAfter = Boolean(args.stopAfter);
      const wasEdit = engine.getSnapshot().mode === 'edit';

      if (wasEdit) {
        engine.play();
      }
      if (engine.scene.findByComponent('script').length > 0) {
        await preloadPythonRuntime();
      }

      for (let i = 0; i < frames; i++) {
        if (engine.getHud().phase !== 'playing') break;
        engine.stepOneFrame();
      }

      const scriptErrors = engine.scene
        .findByComponent('script')
        .map((e) => {
          const s = e.components.script as { lastError?: string } | undefined;
          if (!s?.lastError) return null;
          return {
            entityId: e.id,
            entityName: e.name,
            error: s.lastError,
            teacherAdvice: explainPythonError(s.lastError),
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      const report = {
        framesExecuted: frames,
        hud: engine.getHud(),
        variables: engine.scene.getVariables(),
        profile: engine.getFrameProfile(),
        scriptErrors,
        consoleLogs: engine.getConsoleLogs().slice(-25),
        summary: getSceneSummary(engine.scene),
      };

      if (stopAfter && wasEdit) {
        engine.stopPlay();
      }
      return { ok: true, data: report };
    }

    case 'capture_viewport': {
      const mimeType =
        typeof args.mimeType === 'string' && args.mimeType.startsWith('image/')
          ? args.mimeType
          : 'image/jpeg';
      const dataUrl = engine.captureViewport(mimeType);
      if (!dataUrl) {
        return { ok: false, error: 'ビューポート画像を取得できませんでした（WebGL 未初期化等）。' };
      }
      const commaIdx = dataUrl.indexOf(',');
      const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      const detectedMime =
        dataUrl.startsWith('data:image/png') ? 'image/png' : mimeType;
      return {
        ok: true,
        imageBase64: base64,
        imageMimeType: detectedMime,
        data: { mimeType: detectedMime, bytesApprox: Math.round(base64.length * 0.75) },
      };
    }

    case 'undo_last_action': {
      const undone = engine.undo();
      return {
        ok: true,
        data: {
          undone,
          summary: getSceneSummary(engine.scene),
        },
      };
    }

    default:
      return { ok: false, error: `未知の MCP ツールです: "${name}"` };
  }
}

/**
 * ブラウザ側オプトイン接続クライアント（127.0.0.1 / localhost のみ許可）。
 */
export class ClarityAIBridgeClient {
  private ws: WebSocket | null = null;
  private status: AIBridgeConnectionStatus = 'disconnected';
  private url = 'ws://127.0.0.1:4175';
  private lastError: string | null = null;
  private lastToolName: string | null = null;
  private lastToolAt: number | null = null;
  private toolCallCount = 0;
  private requireConfirm = true;
  private nextActivityId = 1;
  private lastDiff: SceneDiffReport | null = null;
  private recentActivities: AIBridgeActivityEntry[] = [];
  private readonly listeners = new Set<(snap: AIBridgeStateSnapshot) => void>();

  constructor(
    private readonly engine: GameEngine,
    private readonly options: Omit<AIBridgeToolOptions, 'requireConfirm'> = {}
  ) {}

  setRequireConfirm(requireConfirm: boolean): void {
    this.requireConfirm = requireConfirm;
  }

  getSnapshot(): AIBridgeStateSnapshot {
    return {
      status: this.status,
      url: this.url,
      lastError: this.lastError,
      lastToolName: this.lastToolName,
      lastToolAt: this.lastToolAt,
      toolCallCount: this.toolCallCount,
      lastDiff: this.lastDiff,
      recentActivities: [...this.recentActivities],
    };
  }

  onChange(listener: (snap: AIBridgeStateSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  connect(rawUrl: string, token: string): void {
    this.disconnect();
    const trimmedUrl = rawUrl.trim();
    const trimmedToken = token.trim();

    if (!isLocalhostWebSocketUrl(trimmedUrl)) {
      this.status = 'error';
      this.lastError = 'セキュリティ制限により ws://127.0.0.1 または ws://localhost のみ接続できます。';
      this.emit();
      return;
    }
    if (!trimmedToken) {
      this.status = 'error';
      this.lastError = 'npm run mcp が表示したセッショントークンを入力してください。';
      this.emit();
      return;
    }

    const connectUrl = new URL(trimmedUrl);
    connectUrl.searchParams.set('token', trimmedToken);
    this.url = trimmedUrl;
    this.status = 'connecting';
    this.lastError = null;
    this.emit();

    const ws = new WebSocket(connectUrl.toString());
    this.ws = ws;

    ws.onopen = () => {
      this.status = 'connected';
      this.lastError = null;
      this.emit();
    };

    ws.onerror = () => {
      this.status = 'error';
      this.lastError = 'ローカル MCP ブリッジへの接続に失敗しました（URL・ポート・トークンを確認）。';
      this.emit();
    };

    ws.onclose = () => {
      if (this.ws === ws) {
        this.ws = null;
        if (this.status !== 'error') {
          this.status = 'disconnected';
        }
        this.emit();
      }
    };

    ws.onmessage = (event) => {
      void this.handleMessage(ws, String(event.data));
    };
  }

  private async handleMessage(ws: WebSocket, raw: string): Promise<void> {
    let msg: { id?: string | number; type?: string; tool?: string; args?: Record<string, unknown> };
    try {
      msg = JSON.parse(raw) as typeof msg;
    } catch {
      return;
    }
    if (msg.type !== 'tool_call' || !msg.tool || msg.id === undefined) return;

    this.lastToolName = msg.tool;
    this.lastToolAt = Date.now();
    this.toolCallCount++;
    this.emit();

    const isMutating = MUTATING_TOOLS.has(msg.tool);
    const beforeSnap = isMutating ? this.engine.scene.toJSON() : null;

    const result = await executeAIBridgeTool(this.engine, msg.tool, msg.args ?? {}, {
      resolveAsset: this.options.resolveAsset,
      requireConfirm: this.requireConfirm,
      confirmAction: this.options.confirmAction,
    });

    if (isMutating && beforeSnap) {
      const afterSnap = this.engine.scene.toJSON();
      const diff = diffScenes(beforeSnap, afterSnap);
      if (result.ok && diff.hasChanges) {
        this.lastDiff = diff;
      }
      this.recentActivities = [
        {
          id: this.nextActivityId++,
          timestamp: Date.now(),
          toolName: msg.tool,
          ok: result.ok,
          summaryJa: result.ok
            ? diff.summaryJa
            : result.error ?? 'ツール実行に失敗しました',
          ...(diff.hasChanges ? { diff } : {}),
        },
        ...this.recentActivities,
      ].slice(0, 30);
      this.emit();
    }

    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ id: msg.id, type: 'tool_result', result }));
    }
  }

  disconnect(): void {
    const prev = this.ws;
    this.ws = null;
    if (prev) {
      try {
        prev.close();
      } catch {
        // ignore
      }
    }
    this.status = 'disconnected';
    this.emit();
  }
}
