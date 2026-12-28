import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AI_MCP_TOOL_CATALOG,
  CHARACTER_PRESETS,
  VISUAL_PRESET_CATALOG,
  type AIBridgeStateSnapshot,
  type BehaviorPackId,
  type CharacterAppearance,
  type GameEngine,
  type ParsedAIPayload,
  type PythonWorkerStateSnapshot,
  type SceneDiagnosticsResult,
  type SceneDiffReport,
  type SceneJSON,
  type ScopedBatchViolation,
  type SerializedEntityV2,
  buildAISelfRepairPrompt,
  buildWebAIBuilderPrompt,
  diagnoseSceneAsync,
  diffScenes,
  executeAIBridgeTool,
  explainPythonError,
  extractAIJsonPayload,
  generateAISpecMarkdown,
  getPythonWorkerSnapshot,
  getSceneSummary,
  onPythonWorkerStatusChange,
  preloadPythonWorker,
  previewBatchOpsOnScene,
  serializeEntity,
  setPythonWorkerPlayMode,
  validateScopedBatchOps,
} from '../engine';
import { ASSET_CATALOG, getAssetById } from '../games/AssetCatalog';
import {
  TIME_OF_DAY_PRESETS,
  WORLD_BIOME_PRESETS,
  type TimeOfDayKey,
  type WorldBiomeKey,
} from '../games/WorldPresets';
import {
  isByokReady,
  loadByokConfig,
  runByokGenerateWithSelfRepair,
  type AIByokConfig,
} from '../utils/aiByokClient';
import { AIByokPanel } from './AIByokPanel';
import type { AIStudioLaunchIntent, AIStudioRepairContext } from './aiStudioLaunch';
import { AI_STUDIO_BLUEPRINTS, type AIStudioBlueprint } from './aiStudioPresets';

type AIStudioTab = 'builder' | 'mcp' | 'spec';

const SCOPED_REMIX_QUICK_CHIPS: ReadonlyArray<{ label: string; prompt: string }> = [
  {
    label: '✨ 見た目・色を豪華に',
    prompt: 'このエンティティの見た目・色・マテリアルをより立体感と存在感のあるスタイルにアップグレードして',
  },
  {
    label: '🐍 Python で浮遊/回転演出',
    prompt: 'このエンティティに Python スクリプトを追加し、滑らかに上下浮遊しながらゆっくり回転させて',
  },
  {
    label: '🦖 恐竜(trex)に差し替え',
    prompt: 'このエンティティの見た目を characterPreset: "trex" に変更し、存在感のあるサイズに調整して',
  },
  {
    label: '⚡ 移動・ジャンプを強化',
    prompt: 'このエンティティの移動速度・ジャンプ力・当たり判定をキビキビ操作しやすい値に調整して',
  },
];

export interface AIStudioModalProps {
  isMobile: boolean;
  engineRef: React.MutableRefObject<GameEngine | null>;
  selectedEntityId?: string | null;
  selectedEntityIds?: readonly string[];
  launchIntent?: AIStudioLaunchIntent | null;
  aiBridgeState: AIBridgeStateSnapshot;
  mcpRequireConfirm: boolean;
  onConnectAIBridge: (url: string, token: string, requireConfirm: boolean) => void;
  onDisconnectAIBridge: () => void;
  onSetAIBridgeConfirm: (requireConfirm: boolean) => void;
  onSpawnPresetCharacter: (name: string, appearance: CharacterAppearance) => void;
  onLoadWorldPreset: (biome: WorldBiomeKey, timeOfDay: TimeOfDayKey) => void;
  onPlayNow: () => void;
  onClose: () => void;
}

const MCP_CAPABILITY_BADGES = AI_MCP_TOOL_CATALOG.map((item) => {
  if (item.name === 'list_character_presets') {
    return { ...item, label: `${CHARACTER_PRESETS.length}キャラ一覧` };
  }
  if (item.name === 'list_visual_presets') {
    return { ...item, label: `${VISUAL_PRESET_CATALOG.length}モデル一覧` };
  }
  if (item.name === 'load_world_preset') {
    return { ...item, label: `${WORLD_BIOME_PRESETS.length}地形読込` };
  }
  return item;
});

const DEFAULT_MCP_URL = 'ws://127.0.0.1:4175';

function readInitialMcpField(key: 'url' | 'token'): string {
  try {
    if (typeof window === 'undefined') return key === 'url' ? DEFAULT_MCP_URL : '';
    const raw = window.sessionStorage.getItem('clarity_mcp_session_v1');
    if (!raw) return key === 'url' ? DEFAULT_MCP_URL : '';
    const parsed = JSON.parse(raw) as { url?: unknown; token?: unknown };
    if (key === 'url' && typeof parsed.url === 'string' && parsed.url.trim()) {
      return parsed.url.trim();
    }
    if (key === 'token' && typeof parsed.token === 'string') {
      return parsed.token;
    }
  } catch {
    // ignore storage errors
  }
  return key === 'url' ? DEFAULT_MCP_URL : '';
}

function writeClipboardOrFallback(text: string, onDone: (ok: boolean) => void): void {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(
      () => onDone(true),
      () => onDone(false)
    );
  } else {
    onDone(false);
  }
}

export const AIStudioModal: React.FC<AIStudioModalProps> = ({
  isMobile,
  engineRef,
  selectedEntityId = null,
  selectedEntityIds = [],
  launchIntent = null,
  aiBridgeState,
  mcpRequireConfirm,
  onConnectAIBridge,
  onDisconnectAIBridge,
  onSetAIBridgeConfirm,
  onSpawnPresetCharacter,
  onLoadWorldPreset,
  onPlayNow,
  onClose,
}) => {
  const [tab, setTab] = useState<AIStudioTab>('builder');

  // Web AI Builder state
  const [ideaJa, setIdeaJa] = useState(
    () =>
      launchIntent?.initialIdeaJa ??
      '夕焼けの遺跡とオアシスがあり、恐竜(trex)から逃げながらコイン5枚を集めてゴールする 3D ゲームを作って'
  );
  const [builderMode, setBuilderMode] = useState<'new' | 'remix' | 'scoped_remix'>(
    () => launchIntent?.mode ?? 'new'
  );
  const [scopedEntityId, setScopedEntityId] = useState<string>(
    () => launchIntent?.targetEntityId ?? selectedEntityId ?? ''
  );
  const [scopedIncludeChildren, setScopedIncludeChildren] = useState(true);
  const [scopedAllowSpawn, setScopedAllowSpawn] = useState(false);
  const [pendingRepairContext, setPendingRepairContext] = useState<AIStudioRepairContext | null>(
    () => launchIntent?.repairContext ?? null
  );
  const [selectedPacks, setSelectedPacks] = useState<BehaviorPackId[]>(['core']);
  const [rawPaste, setRawPaste] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusKind, setStatusKind] = useState<'idle' | 'ok' | 'warn' | 'error'>('idle');
  const [lastDiagnostics, setLastDiagnostics] = useState<SceneDiagnosticsResult | null>(null);
  const [lastScopedViolations, setLastScopedViolations] = useState<ScopedBatchViolation[] | null>(null);
  const [lastDiff, setLastDiff] = useState<SceneDiffReport | null>(null);
  const [diffMode, setDiffMode] = useState<'preview' | 'applied'>('applied');
  const [appliedOnce, setAppliedOnce] = useState(false);

  // Local MCP state
  const [mcpUrl, setMcpUrl] = useState(() => readInitialMcpField('url'));
  const [mcpToken, setMcpToken] = useState(() => readInitialMcpField('token'));
  const [mcpCopied, setMcpCopied] = useState<string | null>(null);

  // Spec & Presets state
  const [specFullPacks, setSpecFullPacks] = useState(false);
  const [selectedTimeOfDay, setSelectedTimeOfDay] = useState<TimeOfDayKey>('day');
  const [specStatus, setSpecStatus] = useState<string | null>(null);
  const [workerSnap, setWorkerSnap] = useState<PythonWorkerStateSnapshot>(() =>
    getPythonWorkerSnapshot()
  );

  // BYOK direct generation state
  const [byokConfig, setByokConfig] = useState<AIByokConfig>(() => loadByokConfig());
  const [byokExpanded, setByokExpanded] = useState(false);
  const [byokAutoApply, setByokAutoApply] = useState(false);
  const [byokProgress, setByokProgress] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const unsub = onPythonWorkerStatusChange((next) => setWorkerSnap(next));
    if (getPythonWorkerSnapshot().supported) {
      void preloadPythonWorker();
    }
    return () => {
      unsub();
      abortControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!launchIntent) return;
    setTab('builder');
    if (launchIntent.mode) {
      setBuilderMode(launchIntent.mode);
    }
    if (launchIntent.targetEntityId !== undefined) {
      setScopedEntityId(launchIntent.targetEntityId);
    }
    if (launchIntent.initialIdeaJa !== undefined) {
      setIdeaJa(launchIntent.initialIdeaJa);
    }
    setPendingRepairContext(launchIntent.repairContext ?? null);
  }, [launchIntent]);

  const assetEntries = useMemo(
    () =>
      ASSET_CATALOG.map((a) => ({
        id: a.id,
        name: a.name,
        category: a.category,
        description: a.description,
      })),
    []
  );

  const worldPresetEntries = useMemo(
    () =>
      WORLD_BIOME_PRESETS.map(({ key, label, description }) => ({
        key,
        label,
        description,
      })),
    []
  );

  const specMarkdown = useMemo(
    () =>
      generateAISpecMarkdown({
        includePacks: specFullPacks ? ['core', 'voxel', 'royale'] : ['core'],
        assets: specFullPacks ? assetEntries : undefined,
        worldPresets: worldPresetEntries,
      }),
    [assetEntries, specFullPacks, worldPresetEntries]
  );

  const togglePack = (pack: BehaviorPackId): void => {
    if (pack === 'core') return;
    setSelectedPacks((prev) =>
      prev.includes(pack) ? prev.filter((p) => p !== pack) : [...prev, pack]
    );
  };

  const applyVisualsObj = (engine: GameEngine, visuals?: Record<string, unknown>): void => {
    if (!visuals) return;
    if (typeof visuals.bloomEnabled === 'boolean') {
      engine.setBloomEnabled(visuals.bloomEnabled);
    }
    if (typeof visuals.realisticWater === 'boolean') {
      engine.setRealisticWater(visuals.realisticWater);
    }
    if (typeof visuals.realisticEnvironment === 'boolean') {
      engine.setRealisticEnvironment(visuals.realisticEnvironment);
    }
    const skyPatch: { cloudScale?: number; sunGlowScale?: number } = {};
    if (typeof visuals.cloudScale === 'number' && Number.isFinite(visuals.cloudScale)) {
      skyPatch.cloudScale = Math.max(0, Math.min(3, visuals.cloudScale));
    }
    if (typeof visuals.sunGlowScale === 'number' && Number.isFinite(visuals.sunGlowScale)) {
      skyPatch.sunGlowScale = Math.max(0, Math.min(3, visuals.sunGlowScale));
    }
    if (Object.keys(skyPatch).length > 0) {
      engine.setSkyShaderLab(skyPatch);
    }
    const waterPatch: { waveScale?: number; fresnelScale?: number } = {};
    if (typeof visuals.waveScale === 'number' && Number.isFinite(visuals.waveScale)) {
      waterPatch.waveScale = Math.max(0, Math.min(3, visuals.waveScale));
    }
    if (typeof visuals.fresnelScale === 'number' && Number.isFinite(visuals.fresnelScale)) {
      waterPatch.fresnelScale = Math.max(0, Math.min(3, visuals.fresnelScale));
    }
    if (Object.keys(waterPatch).length > 0) {
      engine.setWaterShaderLab(waterPatch);
    }
  };

  const sceneEntityList = engineRef.current ? engineRef.current.scene.getAll() : [];

  const resolveScopedTargets = (): {
    targetEntities: SerializedEntityV2[];
    allowedEntityIds: string[];
  } => {
    const engine = engineRef.current;
    if (!engine) return { targetEntities: [], allowedEntityIds: [] };

    const rawRootIds: string[] = [];
    if (scopedEntityId && engine.scene.has(scopedEntityId)) {
      rawRootIds.push(scopedEntityId);
    } else if (selectedEntityIds.length > 0) {
      for (const sid of selectedEntityIds) {
        if (engine.scene.has(sid)) rawRootIds.push(sid);
      }
    } else if (selectedEntityId && engine.scene.has(selectedEntityId)) {
      rawRootIds.push(selectedEntityId);
    }

    if (rawRootIds.length === 0) {
      return { targetEntities: [], allowedEntityIds: [] };
    }

    const collectedIds = new Set<string>();
    const queue = [...rawRootIds];
    while (queue.length > 0) {
      const id = queue.shift()!;
      if (collectedIds.has(id)) continue;
      if (!engine.scene.has(id)) continue;
      collectedIds.add(id);
      if (scopedIncludeChildren) {
        for (const child of engine.scene.getChildren(id)) {
          if (!collectedIds.has(child.id)) {
            queue.push(child.id);
          }
        }
      }
    }

    const targetEntities: SerializedEntityV2[] = [];
    for (const id of collectedIds) {
      const ent = engine.scene.get(id);
      if (ent) targetEntities.push(serializeEntity(ent));
    }
    return {
      targetEntities,
      allowedEntityIds: targetEntities.map((e) => e.id),
    };
  };

  const scopedTargets = resolveScopedTargets();

  const handleCopyBuilderPrompt = (): void => {
    const engine = engineRef.current;
    if (builderMode === 'scoped_remix' && scopedTargets.targetEntities.length === 0) {
      setStatusKind('error');
      setStatusMsg('選択エンティティ限定モードでは、対象エンティティを 1 つ以上選択してください。');
      return;
    }
    const prompt = buildWebAIBuilderPrompt({
      goalJa: ideaJa,
      mode: builderMode,
      includePacks: selectedPacks,
      includeAssets: true,
      assets: assetEntries,
      worldPresets: worldPresetEntries,
      currentSummary:
        (builderMode === 'remix' || builderMode === 'scoped_remix') && engine
          ? getSceneSummary(engine.scene)
          : undefined,
      ...(builderMode === 'scoped_remix'
        ? {
            targetEntities: scopedTargets.targetEntities,
            allowSpawn: scopedAllowSpawn,
          }
        : {}),
    });
    writeClipboardOrFallback(prompt, (ok) => {
      setStatusKind(ok ? 'ok' : 'warn');
      setStatusMsg(
        ok
          ? builderMode === 'scoped_remix'
            ? `📋 選択エンティティ限定プロンプト（対象 ${scopedTargets.allowedEntityIds.length} 件）をコピーしました！返ってきた { "ops": [...] } を下欄へ貼ってください。`
            : '📋 AI プロンプトをコピーしました！ChatGPT / Claude / Gemini へ貼り付け、返ってきた JSON を下欄へ貼ってください。'
          : 'クリップボードへの自動コピーが制限されたため、テキストを選択してコピーしてください。'
      );
    });
  };

  const handleLoadBlueprint = (bp: AIStudioBlueprint): void => {
    setIdeaJa(bp.promptHintJa);
    setBuilderMode('new');
    const payload = bp.visuals
      ? { ...bp.scene, visuals: bp.visuals }
      : bp.scene;
    setRawPaste(JSON.stringify(payload, null, 2));
    setStatusKind('ok');
    setStatusMsg(`「${bp.title}」の設計図を読み込みました。「🚀 検証してシーンへ反映」で即プレイできます！`);
    setLastDiagnostics(null);
    setLastScopedViolations(null);
    setLastDiff(null);
  };

  const computePreApplyDiff = (
    engine: GameEngine,
    payload: ParsedAIPayload
  ): { ok: true; diff: SceneDiffReport } | { ok: false; error: string } => {
    const before = engine.scene.toJSON();
    if (payload.kind === 'scene') {
      return { ok: true, diff: diffScenes(before, payload.scene) };
    }
    const previewRes = previewBatchOpsOnScene(before, payload.ops, {
      resolveAsset: (assetId, x, y, z) =>
        getAssetById(assetId)?.buildEntities(x, y, z) ?? null,
    });
    if (!previewRes.ok) {
      return previewRes;
    }
    return { ok: true, diff: diffScenes(before, previewRes.previewScene) };
  };

  const buildRepairPromptFromPending = (ctx: AIStudioRepairContext): string => {
    const engine = engineRef.current;
    const advice = explainPythonError(ctx.error);
    const targetIds =
      builderMode === 'scoped_remix' && scopedTargets.allowedEntityIds.length > 0
        ? scopedTargets.allowedEntityIds
        : ctx.entityId
          ? [ctx.entityId]
          : undefined;
    const basePrompt = buildAISelfRepairPrompt({
      scriptErrors: [
        {
          entityName: ctx.entityName,
          error: ctx.error,
          teacherAdvice: advice,
        },
      ],
      scopedTargetIds: targetIds,
      allowSpawn: builderMode === 'scoped_remix' ? scopedAllowSpawn : undefined,
      currentSummary: engine ? getSceneSummary(engine.scene) : undefined,
    });
    if (ctx.code && ctx.code.trim()) {
      return `${basePrompt}\n\n## 対象スクリプト（現在コード）\n\`\`\`python\n${ctx.code}\n\`\`\``;
    }
    return basePrompt;
  };

  const handleCopyPendingRepairPrompt = (): void => {
    if (!pendingRepairContext) return;
    const prompt = buildRepairPromptFromPending(pendingRepairContext);
    writeClipboardOrFallback(prompt, (ok) => {
      setStatusKind(ok ? 'ok' : 'warn');
      setStatusMsg(
        ok
          ? '📋 エラー修復プロンプトをコピーしました！外部 AI に貼って修正パッチを受け取ってください。'
          : 'クリップボードへの自動コピーが制限されたため、テキストを選択してコピーしてください。'
      );
    });
  };

  const handleQuickPlayBlueprint = async (bp: AIStudioBlueprint): Promise<void> => {
    const engine = engineRef.current;
    if (!engine) {
      setStatusKind('error');
      setStatusMsg('エンジン初期化中です。少し待ってからお試しください。');
      return;
    }
    setIdeaJa(bp.promptHintJa);
    setBuilderMode('new');
    const payload = bp.visuals ? { ...bp.scene, visuals: bp.visuals } : bp.scene;
    setRawPaste(JSON.stringify(payload, null, 2));
    setBusy(true);
    setStatusKind('idle');
    setStatusMsg(`「${bp.title}」を安全検証してシーンへ反映中...`);
    try {
      if (engine.getSnapshot().mode === 'play') {
        engine.stopPlay();
      }
      const report = await diagnoseSceneAsync(bp.scene, { checkPythonSafety: true });
      setLastDiagnostics(report);
      setLastScopedViolations(null);
      if (!report.valid) {
        setStatusKind('error');
        setStatusMsg(`設計図の検証エラーが ${report.errors.length} 件見つかりました。`);
        return;
      }
      const beforeSnap: SceneJSON = engine.scene.toJSON();
      engine.importSceneJSON(JSON.stringify(bp.scene));
      applyVisualsObj(engine, bp.visuals);
      engine.setCameraMode('3d');
      setLastDiff(diffScenes(beforeSnap, engine.scene.toJSON()));
      setDiffMode('applied');
      setAppliedOnce(true);
      setStatusKind('ok');
      setStatusMsg(`🚀「${bp.title}」を反映しました！`);
      onPlayNow();
    } finally {
      setBusy(false);
    }
  };

  const mcpClientConfigJson = useMemo(() => {
    let port = '4175';
    try {
      const parsed = new URL(mcpUrl.trim());
      if (parsed.port) port = parsed.port;
    } catch {
      // keep default port
    }
    const tokenVal = mcpToken.trim() || 'my-local-clarity-token';
    return JSON.stringify(
      {
        mcpServers: {
          'clarity-engine': {
            command: 'node',
            args: ['scripts/clarity-mcp-server.mjs', '--port', port],
            env: {
              CLARITY_MCP_TOKEN: tokenVal,
            },
          },
        },
      },
      null,
      2
    );
  }, [mcpUrl, mcpToken]);

  const handleValidateOnly = async (): Promise<void> => {
    const extracted = extractAIJsonPayload(rawPaste);
    if (!extracted.ok) {
      setStatusKind('error');
      setStatusMsg(extracted.error);
      setLastDiagnostics(null);
      setLastScopedViolations(null);
      return;
    }

    const engine = engineRef.current;
    setBusy(true);
    setStatusKind('idle');
    setStatusMsg('Python 安全検証（Pyodide WebWorker AST）と適用前 Diff 計算を実行中...');
    try {
      if (builderMode === 'scoped_remix') {
        if (scopedTargets.allowedEntityIds.length === 0) {
          setLastDiagnostics(null);
          setLastScopedViolations(null);
          setStatusKind('error');
          setStatusMsg('選択エンティティ限定モードでは、対象エンティティを選択してください。');
          return;
        }
        if (extracted.payload.kind !== 'batch') {
          setLastDiagnostics(null);
          setLastScopedViolations([
            {
              index: 0,
              op: 'import_scene',
              reason:
                '選択エンティティ限定モードでは SceneJSON 全体置換は禁止です。`{ "ops": [...] }` 形式で出力させてください。',
            },
          ]);
          setStatusKind('error');
          setStatusMsg(
            '🛡️ スコープガード: SceneJSON 全体置換をブロックしました。修正依頼プロンプトで { "ops": [...] } に直せます。'
          );
          return;
        }
        const scopeCheck = validateScopedBatchOps(extracted.payload.ops, {
          allowedEntityIds: scopedTargets.allowedEntityIds,
          allowSpawn: scopedAllowSpawn,
        });
        setLastDiagnostics(null);
        if (!scopeCheck.allowed) {
          setLastScopedViolations(scopeCheck.violations);
          setStatusKind('error');
          setStatusMsg(
            `🛡️ スコープガード違反が ${scopeCheck.violations.length} 件見つかりました（他エンティティやシーン全体への変更をブロック）。`
          );
          return;
        }
        setLastScopedViolations(null);
        if (engine) {
          const previewRes = computePreApplyDiff(engine, extracted.payload);
          if (!previewRes.ok) {
            setStatusKind('error');
            setStatusMsg(`パッチ検証エラー: ${previewRes.error}`);
            return;
          }
          setLastDiff(previewRes.diff);
          setDiffMode('preview');
        }
        setStatusKind('ok');
        setStatusMsg(
          `✅ 選択エンティティ限定チェック OK！（${extracted.payload.ops.length} 件の差分パッチ / 対象: ${scopeCheck.touchedEntityIds.join(', ') || 'spawn'}）下の適用前 Diff を確認して反映してください。`
        );
        return;
      }

      setLastScopedViolations(null);
      if (extracted.payload.kind === 'scene') {
        const report = await diagnoseSceneAsync(extracted.payload.scene, { checkPythonSafety: true });
        setLastDiagnostics(report);
        if (engine) {
          const previewRes = computePreApplyDiff(engine, extracted.payload);
          if (previewRes.ok) {
            setLastDiff(previewRes.diff);
            setDiffMode('preview');
          }
        }
        if (!report.valid) {
          setStatusKind('error');
          setStatusMsg(`検証エラー ${report.errors.length} 件。修正依頼プロンプトをコピーして AI に修復させられます。`);
        } else if (report.diagnostics.length > 0 || report.warnings.length > 0) {
          setStatusKind('warn');
          setStatusMsg(
            `✅ AST/スキーマ検証 OK！（改善提案 ${report.diagnostics.length + report.warnings.length} 件）下の適用前 Diff を確認して反映できます。`
          );
        } else {
          setStatusKind('ok');
          setStatusMsg('✅ AST 安全検証・スキーマ検証・空間診断すべて問題なし！下の適用前 Diff を確認して反映できます。');
        }
      } else {
        setLastDiagnostics(null);
        if (engine) {
          const previewRes = previewBatchOpsOnScene(engine.scene.toJSON(), extracted.payload.ops, {
            resolveAsset: (assetId, x, y, z) =>
              getAssetById(assetId)?.buildEntities(x, y, z) ?? null,
          });
          if (!previewRes.ok) {
            setStatusKind('error');
            setStatusMsg(`バッチ事前検証エラー: ${previewRes.error}`);
            return;
          }
          const report = await diagnoseSceneAsync(previewRes.previewScene, { checkPythonSafety: true });
          setLastDiagnostics(report);
          setLastDiff(diffScenes(engine.scene.toJSON(), previewRes.previewScene));
          setDiffMode('preview');
          if (!report.valid) {
            setStatusKind('error');
            setStatusMsg(`バッチ適用後にエラー ${report.errors.length} 件が検出されました。修正依頼プロンプトで修復できます。`);
            return;
          }
        }
        setStatusKind('ok');
        setStatusMsg(
          `✅ バッチ操作 JSON（${extracted.payload.ops.length} 件）を検証しました！下の適用前 Diff を確認して反映してください。`
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const applyValidatedPayload = async (
    engine: GameEngine,
    payload: ParsedAIPayload,
    prefixMsg?: string
  ): Promise<boolean> => {
    if (engine.getSnapshot().mode === 'play') {
      engine.stopPlay();
    }
    const beforeSnap: SceneJSON = engine.scene.toJSON();

    if (payload.kind === 'scene') {
      const report = await diagnoseSceneAsync(payload.scene, { checkPythonSafety: true });
      setLastDiagnostics(report);
      if (!report.valid) {
        setStatusKind('error');
        setStatusMsg(
          `安全/スキーマエラー ${report.errors.length} 件のため反映を中止しました。下の修正依頼プロンプトを AI に渡せます。`
        );
        return false;
      }
      engine.importSceneJSON(JSON.stringify(payload.scene));
      applyVisualsObj(engine, payload.visuals);
      engine.setCameraMode('3d');
      const afterSnap = engine.scene.toJSON();
      const diff = diffScenes(beforeSnap, afterSnap);
      setLastDiff(diff);
      setDiffMode('applied');
      setAppliedOnce(true);
      setStatusKind(report.diagnostics.length > 0 ? 'warn' : 'ok');
      setStatusMsg(
        `${prefixMsg ? `${prefixMsg} ` : ''}🚀 シーンへ反映しました！（${afterSnap.entities.length} Entity）`
      );
      return true;
    }

    const res = await executeAIBridgeTool(
      engine,
      'apply_batch',
      { ops: payload.ops },
      {
        resolveAsset: (assetId, x, y, z) =>
          getAssetById(assetId)?.buildEntities(x, y, z) ?? null,
        listAssets: () => assetEntries,
        listWorldPresets: () => worldPresetEntries,
        requireConfirm: false,
      }
    );
    if (!res.ok) {
      setStatusKind('error');
      setStatusMsg(`バッチ反映ロールバック: ${res.error ?? 'エラー'}`);
      return false;
    }
    const afterSnap = engine.scene.toJSON();
    const diff = diffScenes(beforeSnap, afterSnap);
    const report = await diagnoseSceneAsync(engine.scene, { checkPythonSafety: true });
    setLastDiagnostics(report);
    setLastDiff(diff);
    setDiffMode('applied');
    setAppliedOnce(true);
    setStatusKind('ok');
    setStatusMsg(
      `${prefixMsg ? `${prefixMsg} ` : ''}${
        builderMode === 'scoped_remix'
          ? `🎯 選択エンティティ限定パッチ ${payload.ops.length} 件を安全反映しました！（他エンティティ保護済み）`
          : `🚀 バッチ操作 ${payload.ops.length} 件をアトミック反映しました！`
      }`
    );
    return true;
  };

  const handleApplyPayload = async (): Promise<void> => {
    const engine = engineRef.current;
    if (!engine) {
      setStatusKind('error');
      setStatusMsg('エンジン初期化中です。少し待ってからお試しください。');
      return;
    }

    const extracted = extractAIJsonPayload(rawPaste);
    if (!extracted.ok) {
      setStatusKind('error');
      setStatusMsg(extracted.error);
      setLastDiagnostics(null);
      setLastScopedViolations(null);
      return;
    }

    if (builderMode === 'scoped_remix') {
      if (scopedTargets.allowedEntityIds.length === 0) {
        setStatusKind('error');
        setStatusMsg('選択エンティティ限定モードでは、対象エンティティを選択してください。');
        return;
      }
      if (extracted.payload.kind !== 'batch') {
        setLastDiagnostics(null);
        setLastScopedViolations([
          {
            index: 0,
            op: 'import_scene',
            reason:
              '選択エンティティ限定モードでは SceneJSON 全体置換は禁止です。`{ "ops": [...] }` 形式で出力させてください。',
          },
        ]);
        setStatusKind('error');
        setStatusMsg(
          '🛡️ スコープガード: 既存シーン保護のため SceneJSON 全体置換を中止しました。'
        );
        return;
      }
      const scopeCheck = validateScopedBatchOps(extracted.payload.ops, {
        allowedEntityIds: scopedTargets.allowedEntityIds,
        allowSpawn: scopedAllowSpawn,
      });
      if (!scopeCheck.allowed) {
        setLastDiagnostics(null);
        setLastScopedViolations(scopeCheck.violations);
        setStatusKind('error');
        setStatusMsg(
          `🛡️ スコープガード違反（${scopeCheck.violations.length} 件）のため反映を中止しました。下の修正依頼プロンプトで対象 ID のみに絞れます。`
        );
        return;
      }
      setLastScopedViolations(null);
    } else {
      setLastScopedViolations(null);
    }

    setBusy(true);
    setStatusKind('idle');
    setStatusMsg('Pyodide WebWorker 安全ゲートとシーン検証を実行中...');
    try {
      await applyValidatedPayload(engine, extracted.payload);
    } finally {
      setBusy(false);
    }
  };

  const handleCancelByok = (): void => {
    abortControllerRef.current?.abort();
  };

  const handleDirectByokRun = async (overridePrompt?: string): Promise<void> => {
    if (!isByokReady(byokConfig)) {
      setByokExpanded(true);
      setStatusKind('warn');
      setStatusMsg(
        '🔑 直接生成を使うには、上の「BYOK 直接生成設定」で API キー（または Ollama 互換エンドポイント）を設定してください。'
      );
      return;
    }

    const engine = engineRef.current;
    if (!overridePrompt && builderMode === 'scoped_remix' && scopedTargets.targetEntities.length === 0) {
      setStatusKind('error');
      setStatusMsg('選択エンティティ限定モードでは、対象エンティティを 1 つ以上選択してください。');
      return;
    }

    const initialPrompt =
      overridePrompt ??
      buildWebAIBuilderPrompt({
        goalJa: ideaJa,
        mode: builderMode,
        includePacks: selectedPacks,
        includeAssets: true,
        assets: assetEntries,
        worldPresets: worldPresetEntries,
        currentSummary:
          (builderMode === 'remix' || builderMode === 'scoped_remix') && engine
            ? getSceneSummary(engine.scene)
            : undefined,
        ...(builderMode === 'scoped_remix'
          ? {
              targetEntities: scopedTargets.targetEntities,
              allowSpawn: scopedAllowSpawn,
            }
          : {}),
      });

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setBusy(true);
    setStatusKind('idle');
    setLastScopedViolations(null);
    setByokProgress('🤖 AI 直接生成を開始します...');
    setStatusMsg('BYOK 直接生成と Pyodide AST 自動検証・修復ループを実行中...');

    try {
      const result = await runByokGenerateWithSelfRepair<ParsedAIPayload>({
        config: byokConfig,
        initialPrompt,
        signal: controller.signal,
        onProgress: (msg) => {
          setByokProgress(msg);
        },
        validateCandidate: async (rawText) => {
          const extracted = extractAIJsonPayload(rawText);
          if (!extracted.ok) {
            return {
              ok: false,
              error: extracted.error,
              repairPrompt:
                '前回の出力から有効な JSON を抽出できませんでした。説明文を省き、`SceneJSON (version: 2)` または `{ "ops": [...] }` を **1 つの ```json コードブロックだけ** で出力してください。',
            };
          }

          const currentSummary = engine ? getSceneSummary(engine.scene) : undefined;
          const scopedIds =
            builderMode === 'scoped_remix' ? scopedTargets.allowedEntityIds : undefined;

          if (builderMode === 'scoped_remix') {
            if (extracted.payload.kind !== 'batch') {
              const violations: ScopedBatchViolation[] = [
                {
                  index: 0,
                  op: 'import_scene',
                  reason:
                    '選択エンティティ限定モードでは SceneJSON 全体置換は禁止です。`{ "ops": [...] }` 形式で出力してください。',
                },
              ];
              return {
                ok: false,
                error: violations[0].reason,
                scopedViolations: violations,
                repairPrompt: buildAISelfRepairPrompt({
                  scopedViolations: violations,
                  scopedTargetIds: scopedIds,
                  allowSpawn: scopedAllowSpawn,
                  currentSummary,
                }),
              };
            }
            const scopeCheck = validateScopedBatchOps(extracted.payload.ops, {
              allowedEntityIds: scopedTargets.allowedEntityIds,
              allowSpawn: scopedAllowSpawn,
            });
            if (!scopeCheck.allowed) {
              return {
                ok: false,
                error: `スコープガード違反 ${scopeCheck.violations.length} 件`,
                scopedViolations: scopeCheck.violations,
                repairPrompt: buildAISelfRepairPrompt({
                  scopedViolations: scopeCheck.violations,
                  scopedTargetIds: scopedIds,
                  allowSpawn: scopedAllowSpawn,
                  currentSummary,
                }),
              };
            }
          }

          if (extracted.payload.kind === 'scene') {
            const report = await diagnoseSceneAsync(extracted.payload.scene, {
              checkPythonSafety: true,
            });
            if (!report.valid) {
              return {
                ok: false,
                error: `スキーマ/安全検証エラー ${report.errors.length} 件`,
                diagnostics: report,
                repairPrompt: buildAISelfRepairPrompt({
                  diagnostics: report,
                  currentSummary,
                }),
              };
            }
            return { ok: true, payload: extracted.payload, diagnostics: report };
          }

          if (engine) {
            const previewRes = previewBatchOpsOnScene(
              engine.scene.toJSON(),
              extracted.payload.ops,
              {
                resolveAsset: (assetId, x, y, z) =>
                  getAssetById(assetId)?.buildEntities(x, y, z) ?? null,
              }
            );
            if (!previewRes.ok) {
              return {
                ok: false,
                error: previewRes.error,
                repairPrompt: `前回のバッチパッチは仮適用エラーで失敗しました: ${previewRes.error}\n修正した \`{ "ops": [...] }\` を 1 つの \`\`\`json コードブロックだけで出力してください。`,
              };
            }
            const report = await diagnoseSceneAsync(previewRes.previewScene, {
              checkPythonSafety: true,
            });
            if (!report.valid) {
              return {
                ok: false,
                error: `バッチ適用後の検証エラー ${report.errors.length} 件`,
                diagnostics: report,
                repairPrompt: buildAISelfRepairPrompt({
                  diagnostics: report,
                  scopedTargetIds: scopedIds,
                  allowSpawn: builderMode === 'scoped_remix' ? scopedAllowSpawn : undefined,
                  currentSummary,
                }),
              };
            }
            return { ok: true, payload: extracted.payload, diagnostics: report };
          }

          return { ok: true, payload: extracted.payload };
        },
      });

      if (result.rawText) {
        setRawPaste(result.rawText);
      }
      setLastDiagnostics(result.diagnostics ?? null);
      setLastScopedViolations(result.scopedViolations ?? null);

      if (!result.ok || !result.payload) {
        setStatusKind('error');
        setStatusMsg(result.error ?? 'AI 直接生成に失敗しました。');
        return;
      }

      if (engine) {
        const previewDiff = computePreApplyDiff(engine, result.payload);
        if (previewDiff.ok) {
          setLastDiff(previewDiff.diff);
          setDiffMode('preview');
        }
        if (byokAutoApply) {
          await applyValidatedPayload(
            engine,
            result.payload,
            `✅ ${result.attempts} 回目で検証通過！`
          );
          return;
        }
      }

      const diagCount =
        (result.diagnostics?.diagnostics.length ?? 0) + (result.diagnostics?.warnings.length ?? 0);
      setStatusKind(diagCount > 0 ? 'warn' : 'ok');
      setStatusMsg(
        `✅ ${result.attempts} 回目で AST/スキーマ検証を通過しました！${
          diagCount > 0 ? `（改善提案 ${diagCount} 件）` : ''
        }下の適用前 Diff を確認し「検証してシーンへ反映」を押してください。`
      );
    } catch (err) {
      if (
        (err instanceof DOMException && err.name === 'AbortError') ||
        (err instanceof Error && err.name === 'AbortError')
      ) {
        setStatusKind('warn');
        setStatusMsg('⏹ AI 直接生成を中止しました。');
      } else {
        setStatusKind('error');
        setStatusMsg(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setByokProgress(null);
      setBusy(false);
    }
  };

  const handleCopyRepairPrompt = (): void => {
    const engine = engineRef.current;
    const repair = buildAISelfRepairPrompt({
      diagnostics: lastDiagnostics ?? undefined,
      scopedViolations: lastScopedViolations ?? undefined,
      scopedTargetIds:
        builderMode === 'scoped_remix' ? scopedTargets.allowedEntityIds : undefined,
      allowSpawn: builderMode === 'scoped_remix' ? scopedAllowSpawn : undefined,
      currentSummary: engine ? getSceneSummary(engine.scene) : undefined,
    });
    writeClipboardOrFallback(repair, (ok) => {
      setStatusKind(ok ? 'ok' : 'warn');
      setStatusMsg(
        ok
          ? '📋 修正依頼プロンプトをコピーしました！外部 AI に貼って修正 JSON を受け取れます。'
          : 'クリップボードコピーに失敗しました。'
      );
    });
  };

  const handleUndo = (): void => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.undo();
    setStatusKind('idle');
    setStatusMsg('↩ 直前のシーン変更を Undo で戻しました。');
  };

  const mcpStatusMeta = (() => {
    switch (aiBridgeState.status) {
      case 'connected':
        return { label: '接続中', color: '#4ade80', bg: 'rgba(20, 83, 45, 0.55)', border: '#22c55e' };
      case 'connecting':
        return { label: '接続中...', color: '#fde047', bg: 'rgba(113, 63, 18, 0.55)', border: '#eab308' };
      case 'error':
        return { label: 'エラー', color: '#fca5a5', bg: 'rgba(127, 29, 29, 0.55)', border: '#ef4444' };
      default:
        return { label: '未接続', color: '#94a3b8', bg: 'rgba(30, 41, 59, 0.7)', border: '#475569' };
    }
  })();

  const cardStyle: React.CSSProperties = {
    background: 'rgba(15, 23, 42, 0.78)',
    border: '1px solid rgba(148, 163, 184, 0.22)',
    borderRadius: 12,
    padding: isMobile ? 11 : 14,
  };

  const tabButtonStyle = (active: boolean): React.CSSProperties => ({
    flex: isMobile ? 1 : '0 0 auto',
    padding: isMobile ? '9px 6px' : '9px 14px',
    borderRadius: 9,
    border: `1px solid ${active ? '#38bdf8' : 'rgba(148, 163, 184, 0.25)'}`,
    background: active
      ? 'linear-gradient(135deg, rgba(2, 132, 199, 0.9), rgba(79, 70, 229, 0.85))'
      : 'rgba(15, 23, 42, 0.7)',
    color: active ? '#ffffff' : '#cbd5e1',
    fontSize: isMobile ? 11.5 : 13,
    fontWeight: 700,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  });

  const actionBtn = (bg: string, border: string, color = '#ffffff'): React.CSSProperties => ({
    padding: isMobile ? '9px 11px' : '9px 14px',
    borderRadius: 9,
    border: `1px solid ${border}`,
    background: bg,
    color,
    fontSize: isMobile ? 12 : 13,
    fontWeight: 700,
    cursor: busy ? 'wait' : 'pointer',
    opacity: busy ? 0.65 : 1,
    whiteSpace: 'nowrap',
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Clarity AI Studio"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 72,
        background: 'rgba(2, 6, 23, 0.78)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: isMobile ? 'stretch' : 'center',
        justifyContent: 'center',
        padding: isMobile ? 0 : 18,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          width: isMobile ? '100%' : 'min(1040px, 96vw)',
          height: isMobile ? '100%' : 'min(820px, 92vh)',
          background: 'linear-gradient(180deg, rgba(15, 23, 42, 0.97), rgba(2, 6, 23, 0.98))',
          border: isMobile ? 'none' : '1px solid rgba(56, 189, 248, 0.35)',
          borderRadius: isMobile ? 0 : 16,
          boxShadow: '0 24px 72px rgba(0, 0, 0, 0.65)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          color: '#f8fafc',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: isMobile ? '12px 12px 10px' : '14px 18px',
            borderBottom: '1px solid rgba(148, 163, 184, 0.2)',
            background: 'linear-gradient(90deg, rgba(14, 165, 233, 0.16), rgba(168, 85, 247, 0.14))',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: isMobile ? 16 : 19, fontWeight: 800 }}>
                🤖 Clarity AI Studio
              </span>
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  padding: '2px 7px',
                  borderRadius: 999,
                  background: 'rgba(16, 185, 129, 0.18)',
                  border: '1px solid rgba(16, 185, 129, 0.45)',
                  color: '#6ee7b7',
                }}
              >
                {AI_MCP_TOOL_CATALOG.length} MCP Tools · {CHARACTER_PRESETS.length} キャラ · {WORLD_BIOME_PRESETS.length} 地形
              </span>
            </div>
            <div style={{ fontSize: 11.5, color: '#cbd5e1', marginTop: 2 }}>
              Web 版からそのまま AI 制作を体験・検証（Pyodide AST 安全ゲート＆日本語 Diff 付き）
            </div>
          </div>
          <button
            type="button"
            aria-label="AI Studio を閉じる"
            onClick={onClose}
            style={{
              minWidth: 36,
              minHeight: 36,
              borderRadius: 9,
              border: '1px solid rgba(148, 163, 184, 0.35)',
              background: 'rgba(30, 41, 59, 0.85)',
              color: '#f8fafc',
              fontSize: 15,
              fontWeight: 700,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            ✕
          </button>
        </div>

        {/* Tabs */}
        <div
          style={{
            display: 'flex',
            gap: 6,
            padding: isMobile ? '8px 10px' : '10px 18px',
            borderBottom: '1px solid rgba(148, 163, 184, 0.16)',
            overflowX: 'auto',
          }}
        >
          <button type="button" style={tabButtonStyle(tab === 'builder')} onClick={() => setTab('builder')}>
            ✨ Web AI ビルダー
          </button>
          <button type="button" style={tabButtonStyle(tab === 'mcp')} onClick={() => setTab('mcp')}>
            🔌 ローカル MCP
          </button>
          <button type="button" style={tabButtonStyle(tab === 'spec')} onClick={() => setTab('spec')}>
            📖 仕様書 & プリセット
          </button>
        </div>

        {/* Pyodide WebWorker Isolation Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            padding: isMobile ? '6px 10px' : '7px 18px',
            borderBottom: '1px solid rgba(148, 163, 184, 0.14)',
            background: 'rgba(15, 23, 42, 0.65)',
            fontSize: 11,
            color: '#cbd5e1',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 700, color: '#7dd3fc' }}>🧵 Pyodide WebWorker 分離:</span>
            <span
              style={{
                padding: '1px 7px',
                borderRadius: 999,
                fontWeight: 700,
                fontSize: 10.5,
                background:
                  workerSnap.status === 'ready'
                    ? 'rgba(16, 185, 129, 0.2)'
                    : workerSnap.status === 'loading'
                      ? 'rgba(234, 179, 8, 0.2)'
                      : workerSnap.status === 'error'
                        ? 'rgba(239, 68, 68, 0.2)'
                        : 'rgba(51, 65, 85, 0.6)',
                color:
                  workerSnap.status === 'ready'
                    ? '#6ee7b7'
                    : workerSnap.status === 'loading'
                      ? '#fde047'
                      : workerSnap.status === 'error'
                        ? '#fca5a5'
                        : '#cbd5e1',
              }}
            >
              {workerSnap.status === 'ready'
                ? '稼働中（AST検証オフロード有効）'
                : workerSnap.status === 'loading'
                  ? 'バックグラウンド読込中...'
                  : workerSnap.status === 'idle'
                    ? '待機中'
                    : workerSnap.status === 'error'
                      ? 'メインスレッドにフォールバック'
                      : 'メインスレッド実行'}
            </span>
            {workerSnap.watchdogTerminations > 0 && (
              <span style={{ color: '#fdba74', fontSize: 10.5 }}>
                🛡️ Watchdog 保護発動: {workerSnap.watchdogTerminations} 回
              </span>
            )}
          </div>
          {workerSnap.supported && (
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                cursor: 'pointer',
                color: workerSnap.playModeEnabled ? '#86efac' : '#94a3b8',
                fontWeight: 600,
              }}
            >
              <input
                type="checkbox"
                checked={workerSnap.playModeEnabled}
                onChange={(e) => {
                  const next = e.target.checked;
                  setPythonWorkerPlayMode(next);
                  if (next) void preloadPythonWorker();
                }}
              />
              Play 中の Python も Worker 分離（重いスクリプトでも描画を止めない）
            </label>
          )}
        </div>

        {/* Scrollable Content */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: isMobile ? 11 : 18,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          {tab === 'builder' && (
            <>
              {/* Quick Blueprints */}
              <div style={cardStyle}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#7dd3fc', marginBottom: 8 }}>
                  ⚡ まず 1 クリックで AI 生成ゲーム設計図を試す
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, minmax(0, 1fr))',
                    gap: 8,
                  }}
                >
                  {AI_STUDIO_BLUEPRINTS.map((bp) => (
                    <div
                      key={bp.id}
                      style={{
                        textAlign: 'left',
                        padding: 10,
                        borderRadius: 10,
                        border: '1px solid rgba(56, 189, 248, 0.28)',
                        background: 'rgba(30, 41, 59, 0.72)',
                        color: '#f8fafc',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: 6,
                      }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                          <span style={{ fontSize: 13.5, fontWeight: 700 }}>
                            {bp.emoji} {bp.title}
                          </span>
                        </div>
                        <span style={{ fontSize: 11, color: '#cbd5e1', lineHeight: 1.35 }}>
                          {bp.subtitle}
                        </span>
                        <span
                          style={{
                            alignSelf: 'flex-start',
                            marginTop: 2,
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '1px 6px',
                            borderRadius: 999,
                            background: 'rgba(56, 189, 248, 0.14)',
                            color: '#7dd3fc',
                          }}
                        >
                          {bp.badge}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleQuickPlayBlueprint(bp)}
                          style={{
                            flex: 1,
                            padding: '6px 8px',
                            borderRadius: 7,
                            border: '1px solid #34d399',
                            background: 'linear-gradient(135deg, #059669, #0284c7)',
                            color: '#ffffff',
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: busy ? 'wait' : 'pointer',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          ▶ 即反映して遊ぶ
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleLoadBlueprint(bp)}
                          style={{
                            padding: '6px 8px',
                            borderRadius: 7,
                            border: '1px solid #475569',
                            background: 'rgba(15, 23, 42, 0.85)',
                            color: '#cbd5e1',
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: busy ? 'wait' : 'pointer',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          JSONを見る
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Error Repair Banner (opened from Inspector / ScriptEditor / Console) */}
              {pendingRepairContext && (
                <div
                  style={{
                    ...cardStyle,
                    borderColor: 'rgba(245, 158, 11, 0.65)',
                    background: 'rgba(69, 26, 3, 0.45)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <span style={{ fontSize: 12.5, fontWeight: 700, color: '#fde68a' }}>
                      🩹 エラー修復モード: {pendingRepairContext.entityName}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPendingRepairContext(null)}
                      style={{
                        border: '1px solid rgba(251, 191, 36, 0.4)',
                        background: 'rgba(15, 23, 42, 0.7)',
                        color: '#fef3c7',
                        borderRadius: 6,
                        padding: '2px 7px',
                        fontSize: 11,
                        cursor: 'pointer',
                      }}
                    >
                      ✕ 解除
                    </button>
                  </div>
                  <div
                    style={{
                      fontSize: 11.5,
                      color: '#fecaca',
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                      wordBreak: 'break-word',
                    }}
                  >
                    {pendingRepairContext.error}
                  </div>
                  {(() => {
                    const advice = explainPythonError(pendingRepairContext.error);
                    if (!advice) return null;
                    return (
                      <div style={{ fontSize: 11, color: '#fef3c7' }}>
                        💡 {advice.summaryJa}
                      </div>
                    );
                  })()}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleDirectByokRun(
                          buildRepairPromptFromPending(pendingRepairContext)
                        )
                      }
                      style={actionBtn(
                        'linear-gradient(135deg, #7c3aed, #0284c7)',
                        '#a78bfa',
                        '#ffffff'
                      )}
                    >
                      🩹 AI で直接エラー修復
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyPendingRepairPrompt}
                      style={actionBtn('rgba(180, 83, 9, 0.9)', '#f59e0b', '#fef3c7')}
                    >
                      📋 修復プロンプトをコピー
                    </button>
                  </div>
                </div>
              )}

              {/* BYOK Direct Generation Settings */}
              <AIByokPanel
                config={byokConfig}
                expanded={byokExpanded}
                autoApply={byokAutoApply}
                busy={busy}
                isMobile={isMobile}
                onToggleExpanded={() => setByokExpanded((v) => !v)}
                onChangeConfig={setByokConfig}
                onChangeAutoApply={setByokAutoApply}
              />

              {/* Step 1: Prompt builder */}
              <div style={cardStyle}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 8,
                    marginBottom: 8,
                  }}
                >
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: '#e2e8f0' }}>
                    ① 外部 AI（ChatGPT / Claude / Gemini）へ渡すプロンプトを作成
                  </span>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => setBuilderMode('new')}
                      style={{
                        padding: '4px 9px',
                        borderRadius: 7,
                        border: `1px solid ${builderMode === 'new' ? '#38bdf8' : '#334155'}`,
                        background: builderMode === 'new' ? '#0c4a6e' : 'rgba(15, 23, 42, 0.8)',
                        color: builderMode === 'new' ? '#e0f2fe' : '#94a3b8',
                        fontSize: 11.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      新規ゲーム生成
                    </button>
                    <button
                      type="button"
                      onClick={() => setBuilderMode('remix')}
                      style={{
                        padding: '4px 9px',
                        borderRadius: 7,
                        border: `1px solid ${builderMode === 'remix' ? '#a855f7' : '#334155'}`,
                        background: builderMode === 'remix' ? '#581c87' : 'rgba(15, 23, 42, 0.8)',
                        color: builderMode === 'remix' ? '#f3e8ff' : '#94a3b8',
                        fontSize: 11.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      現在のシーンを改造
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBuilderMode('scoped_remix');
                        if (!scopedEntityId) {
                          const fallback =
                            selectedEntityId ||
                            selectedEntityIds[0] ||
                            sceneEntityList.find((e) => e.tag === 'player')?.id ||
                            sceneEntityList[0]?.id ||
                            '';
                          if (fallback) setScopedEntityId(fallback);
                        }
                      }}
                      style={{
                        padding: '4px 9px',
                        borderRadius: 7,
                        border: `1px solid ${builderMode === 'scoped_remix' ? '#10b981' : '#334155'}`,
                        background: builderMode === 'scoped_remix' ? '#065f46' : 'rgba(15, 23, 42, 0.8)',
                        color: builderMode === 'scoped_remix' ? '#d1fae5' : '#94a3b8',
                        fontSize: 11.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      🎯 選択エンティティ限定
                    </button>
                  </div>
                </div>

                {builderMode === 'scoped_remix' && (
                  <div
                    style={{
                      marginBottom: 8,
                      padding: '9px 10px',
                      borderRadius: 9,
                      border: '1px solid rgba(16, 185, 129, 0.4)',
                      background: 'rgba(6, 78, 59, 0.22)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 7,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 8,
                      }}
                    >
                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          fontSize: 11.5,
                          fontWeight: 700,
                          color: '#a7f3d0',
                          flex: '1 1 240px',
                        }}
                      >
                        <span style={{ whiteSpace: 'nowrap' }}>🎯 改修対象:</span>
                        <select
                          aria-label="改修対象エンティティ"
                          value={
                            scopedEntityId && sceneEntityList.some((e) => e.id === scopedEntityId)
                              ? scopedEntityId
                              : selectedEntityId ?? ''
                          }
                          onChange={(e) => setScopedEntityId(e.target.value)}
                          style={{
                            flex: 1,
                            minWidth: 0,
                            padding: '5px 8px',
                            borderRadius: 7,
                            border: '1px solid rgba(52, 211, 153, 0.45)',
                            background: 'rgba(2, 6, 23, 0.9)',
                            color: '#f8fafc',
                            fontSize: 11.5,
                          }}
                        >
                          {sceneEntityList.length === 0 && (
                            <option value="">（シーンにエンティティがありません）</option>
                          )}
                          {sceneEntityList.map((ent) => (
                            <option key={ent.id} value={ent.id}>
                              [{ent.tag}] {ent.name} ({ent.id})
                            </option>
                          ))}
                        </select>
                      </label>
                      <span
                        style={{
                          fontSize: 10.5,
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: 999,
                          background: 'rgba(16, 185, 129, 0.18)',
                          border: '1px solid rgba(52, 211, 153, 0.45)',
                          color: '#6ee7b7',
                        }}
                      >
                        🛡️ 許可 ID: {scopedTargets.allowedEntityIds.length} 件（他エンティティ保護）
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', fontSize: 11, color: '#cbd5e1' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={scopedIncludeChildren}
                          onChange={(e) => setScopedIncludeChildren(e.target.checked)}
                        />
                        子パーツも対象に含める
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={scopedAllowSpawn}
                          onChange={(e) => setScopedAllowSpawn(e.target.checked)}
                        />
                        新規エンティティ追加 (spawn_entities) も許可
                      </label>
                    </div>

                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      {SCOPED_REMIX_QUICK_CHIPS.map((chip) => (
                        <button
                          key={chip.label}
                          type="button"
                          onClick={() => setIdeaJa(chip.prompt)}
                          style={{
                            padding: '3px 8px',
                            borderRadius: 999,
                            border: '1px solid rgba(52, 211, 153, 0.35)',
                            background: 'rgba(15, 23, 42, 0.72)',
                            color: '#a7f3d0',
                            fontSize: 10.5,
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <textarea
                  value={ideaJa}
                  onChange={(e) => setIdeaJa(e.target.value)}
                  rows={2}
                  placeholder={
                    builderMode === 'scoped_remix'
                      ? '選択エンティティへの局所改修アイデアを入力（例: 見た目を変えて Python で上下浮遊させて）...'
                      : '作りたいゲームや改造アイデアを日本語で入力...'
                  }
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    borderRadius: 9,
                    border: '1px solid #334155',
                    background: 'rgba(2, 6, 23, 0.85)',
                    color: '#f8fafc',
                    padding: '9px 11px',
                    fontSize: 12.5,
                    resize: 'vertical',
                    fontFamily: 'inherit',
                  }}
                />

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 8,
                    marginTop: 8,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 11, color: '#94a3b8' }}>仕様パック:</span>
                    {(['core', 'voxel', 'royale'] as const).map((pack) => {
                      const active = selectedPacks.includes(pack);
                      return (
                        <button
                          key={pack}
                          type="button"
                          onClick={() => togglePack(pack)}
                          style={{
                            padding: '3px 8px',
                            borderRadius: 999,
                            border: `1px solid ${active ? '#10b981' : '#334155'}`,
                            background: active ? 'rgba(6, 78, 59, 0.75)' : 'rgba(15, 23, 42, 0.6)',
                            color: active ? '#a7f3d0' : '#94a3b8',
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: pack === 'core' ? 'default' : 'pointer',
                          }}
                        >
                          {pack === 'core' ? 'Core (必須)' : pack === 'voxel' ? 'Voxel' : 'Royale'}
                        </button>
                      );
                    })}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    {byokProgress ? (
                      <button
                        type="button"
                        onClick={handleCancelByok}
                        style={{
                          ...actionBtn('rgba(153, 27, 27, 0.9)', '#ef4444', '#fee2e2'),
                          cursor: 'pointer',
                          opacity: 1,
                        }}
                      >
                        ⏹ 中止
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDirectByokRun()}
                        style={actionBtn(
                          'linear-gradient(135deg, #7c3aed, #0284c7)',
                          '#a78bfa'
                        )}
                      >
                        ✨ AI で直接生成（自動修復付き）
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleCopyBuilderPrompt}
                      style={actionBtn(
                        builderMode === 'scoped_remix'
                          ? 'linear-gradient(135deg, #059669, #0284c7)'
                          : 'linear-gradient(135deg, #0284c7, #4f46e5)',
                        builderMode === 'scoped_remix' ? '#34d399' : '#38bdf8'
                      )}
                    >
                      {builderMode === 'scoped_remix'
                        ? '📋 選択限定プロンプトをコピー'
                        : '📋 AI プロンプトをコピー'}
                    </button>
                  </div>
                </div>
                {byokProgress && (
                  <div
                    role="status"
                    aria-live="polite"
                    style={{
                      marginTop: 8,
                      padding: '7px 10px',
                      borderRadius: 8,
                      border: '1px solid rgba(167, 139, 250, 0.55)',
                      background: 'rgba(76, 29, 149, 0.35)',
                      fontSize: 11.5,
                      color: '#ede9fe',
                      fontWeight: 600,
                    }}
                  >
                    {byokProgress}
                  </div>
                )}
              </div>

              {/* Step 2: Paste & Apply */}
              <div style={cardStyle}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#e2e8f0', marginBottom: 6 }}>
                  {builderMode === 'scoped_remix'
                    ? '② AI の差分パッチ（{ "ops": [...] }）を貼り付けて安全反映'
                    : '② AI の回答（JSON または Markdown ```json）を貼り付けて反映'}
                </div>
                <textarea
                  value={rawPaste}
                  onChange={(e) => setRawPaste(e.target.value)}
                  rows={isMobile ? 6 : 8}
                  placeholder={
                    builderMode === 'scoped_remix'
                      ? '{ "ops": [ { "op": "update_entity", "id": "...", "patch": { ... } } ] } の差分パッチを貼り付け...'
                      : '{ "version": 2, "entities": [...] } または { "ops": [...] } や ```json ... ``` 付きの回答全文をそのまま貼り付け...'
                  }
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    borderRadius: 9,
                    border: '1px solid #334155',
                    background: 'rgba(2, 6, 23, 0.9)',
                    color: '#a5f3fc',
                    padding: '9px 11px',
                    fontSize: 11.5,
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                    resize: 'vertical',
                  }}
                />
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    flexWrap: 'wrap',
                    marginTop: 9,
                  }}
                >
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleValidateOnly()}
                    style={actionBtn('rgba(30, 41, 59, 0.9)', '#64748b')}
                  >
                    🔍 検証・診断
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleApplyPayload()}
                    style={actionBtn('linear-gradient(135deg, #059669, #0284c7)', '#34d399')}
                  >
                    {builderMode === 'scoped_remix'
                      ? '🎯 スコープ検証して安全反映'
                      : '🚀 検証してシーンへ反映'}
                  </button>
                  {appliedOnce && (
                    <>
                      <button
                        type="button"
                        onClick={onPlayNow}
                        style={actionBtn('#047857', '#10b981')}
                      >
                        ▶ 今すぐ遊ぶ
                      </button>
                      <button
                        type="button"
                        onClick={handleUndo}
                        style={actionBtn('rgba(51, 65, 85, 0.85)', '#94a3b8')}
                      >
                        ↩ Undo
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Status / Diagnostics / Diff */}
              {(statusMsg || lastDiagnostics || lastScopedViolations || lastDiff) && (
                <div
                  style={{
                    ...cardStyle,
                    borderColor:
                      statusKind === 'error'
                        ? 'rgba(248, 113, 113, 0.55)'
                        : statusKind === 'warn'
                          ? 'rgba(250, 204, 21, 0.5)'
                          : statusKind === 'ok'
                            ? 'rgba(52, 211, 153, 0.5)'
                            : 'rgba(148, 163, 184, 0.25)',
                  }}
                >
                  {statusMsg && (
                    <div
                      style={{
                        fontSize: 12.5,
                        fontWeight: 700,
                        color:
                          statusKind === 'error'
                            ? '#fca5a5'
                            : statusKind === 'warn'
                              ? '#fde047'
                              : statusKind === 'ok'
                                ? '#86efac'
                                : '#e2e8f0',
                        marginBottom:
                          lastDiagnostics || lastScopedViolations || lastDiff ? 8 : 0,
                      }}
                    >
                      {statusMsg}
                    </div>
                  )}

                  {lastScopedViolations && lastScopedViolations.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 8 }}>
                      {lastScopedViolations.map((v, i) => (
                        <div key={`sv-${i}`} style={{ fontSize: 11.5, color: '#fca5a5' }}>
                          🛡️ [ops[{v.index}] {v.op || 'unknown'}] {v.reason}
                        </div>
                      ))}
                      <div style={{ marginTop: 4 }}>
                        <button
                          type="button"
                          onClick={handleCopyRepairPrompt}
                          style={actionBtn('rgba(124, 45, 18, 0.8)', '#fb923c', '#ffedd5')}
                        >
                          📋 スコープ修正プロンプトをコピー
                        </button>
                      </div>
                    </div>
                  )}

                  {lastDiagnostics && (lastDiagnostics.errors.length > 0 || lastDiagnostics.warnings.length > 0 || lastDiagnostics.diagnostics.length > 0) && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 8 }}>
                      {lastDiagnostics.errors.map((err, i) => (
                        <div key={`e-${i}`} style={{ fontSize: 11.5, color: '#fca5a5' }}>
                          ❌ [{err.code}] {err.path}{err.line ? ` (L${err.line})` : ''}: {err.message}
                        </div>
                      ))}
                      {lastDiagnostics.warnings.map((w, i) => (
                        <div key={`w-${i}`} style={{ fontSize: 11.5, color: '#fde047' }}>
                          ⚠️ [{w.code}] {w.path}: {w.message}
                        </div>
                      ))}
                      {lastDiagnostics.diagnostics.map((d, i) => (
                        <div key={`d-${i}`} style={{ fontSize: 11.5, color: '#fcd34d' }}>
                          💡 [{d.code}] {d.path}: {d.message}
                        </div>
                      ))}
                      <div style={{ marginTop: 4 }}>
                        <button
                          type="button"
                          onClick={handleCopyRepairPrompt}
                          style={actionBtn('rgba(124, 45, 18, 0.8)', '#fb923c', '#ffedd5')}
                        >
                          📋 修正依頼プロンプトをコピー
                        </button>
                      </div>
                    </div>
                  )}

                  {lastDiff && lastDiff.hasChanges && (
                    <div
                      style={{
                        borderTop: '1px solid rgba(148, 163, 184, 0.2)',
                        paddingTop: 8,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 700,
                            padding: '1px 7px',
                            borderRadius: 999,
                            background:
                              diffMode === 'preview'
                                ? 'rgba(14, 165, 233, 0.22)'
                                : 'rgba(16, 185, 129, 0.22)',
                            border: `1px solid ${
                              diffMode === 'preview'
                                ? 'rgba(56, 189, 248, 0.55)'
                                : 'rgba(52, 211, 153, 0.55)'
                            }`,
                            color: diffMode === 'preview' ? '#7dd3fc' : '#6ee7b7',
                          }}
                        >
                          {diffMode === 'preview'
                            ? '👀 適用前プレビュー Diff（未反映）'
                            : '✅ 反映済み Diff'}
                        </span>
                        <span style={{ fontSize: 12, fontWeight: 700, color: '#7dd3fc' }}>
                          {lastDiff.summaryJa}
                        </span>
                      </div>
                      {diffMode === 'preview' && lastDiff.removedEntities.length > 0 && (
                        <div
                          style={{
                            marginTop: 2,
                            marginBottom: 2,
                            padding: '6px 9px',
                            borderRadius: 7,
                            border: '1px solid rgba(245, 158, 11, 0.6)',
                            background: 'rgba(120, 53, 15, 0.42)',
                            fontSize: 11.5,
                            color: '#fde68a',
                            fontWeight: 700,
                          }}
                        >
                          ⚠️ 削除予定 Entity ({lastDiff.removedEntities.length}件):{' '}
                          {lastDiff.removedEntities
                            .slice(0, 8)
                            .map((e) => `${e.name} (${e.id})`)
                            .join(', ')}
                          {lastDiff.removedEntities.length > 8
                            ? ` ...ほか ${lastDiff.removedEntities.length - 8} 件`
                            : ''}
                        </div>
                      )}
                      {lastDiff.explanationsJa.slice(0, 12).map((line, idx) => (
                        <div key={`exp-${idx}`} style={{ fontSize: 11, color: '#cbd5e1' }}>
                          ・{line}
                        </div>
                      ))}
                      {lastDiff.explanationsJa.length > 12 && (
                        <div style={{ fontSize: 11, color: '#94a3b8' }}>
                          ...ほか {lastDiff.explanationsJa.length - 12} 件
                        </div>
                      )}
                      {lastDiff.updatedEntities
                        .filter((ent) => ent.codeDiff && ent.codeDiff.lines.length > 0)
                        .map((ent) => (
                          <div key={`cd-${ent.id}`} style={{ marginTop: 4 }}>
                            <div style={{ fontSize: 11, fontWeight: 700, color: '#bae6fd' }}>
                              📝 スクリプト差分: {ent.name} (+{ent.codeDiff!.addedCount} / -{ent.codeDiff!.removedCount})
                            </div>
                            <pre
                              style={{
                                margin: '3px 0 0',
                                padding: '6px 8px',
                                borderRadius: 6,
                                background: 'rgba(2, 6, 23, 0.9)',
                                border: '1px solid #334155',
                                fontSize: 10.5,
                                lineHeight: 1.4,
                                maxHeight: 140,
                                overflow: 'auto',
                              }}
                            >
                              {ent.codeDiff!.lines.map((dl, li) => (
                                <div
                                  key={li}
                                  style={{
                                    color:
                                      dl.kind === 'add'
                                        ? '#86efac'
                                        : dl.kind === 'remove'
                                          ? '#fca5a5'
                                          : '#94a3b8',
                                  }}
                                >
                                  {dl.kind === 'add' ? '+ ' : dl.kind === 'remove' ? '- ' : '  '}
                                  {dl.text}
                                </div>
                              ))}
                            </pre>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {tab === 'mcp' && (
            <>
              <div style={cardStyle}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 8,
                    marginBottom: 10,
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: 700 }}>
                    🔌 ローカル AI (MCP) ライブ接続
                  </div>
                  <span
                    style={{
                      fontSize: 11.5,
                      fontWeight: 700,
                      padding: '3px 9px',
                      borderRadius: 999,
                      color: mcpStatusMeta.color,
                      background: mcpStatusMeta.bg,
                      border: `1px solid ${mcpStatusMeta.border}`,
                    }}
                  >
                    ● {mcpStatusMeta.label}
                  </span>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '8px 10px',
                    borderRadius: 8,
                    background: 'rgba(2, 6, 23, 0.85)',
                    border: '1px solid #334155',
                    marginBottom: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <code style={{ fontSize: 12, color: '#7dd3fc' }}>npm run mcp</code>
                  <button
                    type="button"
                    onClick={() =>
                      writeClipboardOrFallback('npm run mcp', (ok) =>
                        setMcpCopied(ok ? 'コマンドをコピーしました' : 'コピーに失敗しました')
                      )
                    }
                    style={actionBtn('rgba(30, 41, 59, 0.9)', '#475569')}
                  >
                    📋 起動コマンドコピー
                  </button>
                </div>
                {mcpCopied && (
                  <div style={{ fontSize: 11, color: '#86efac', marginBottom: 8 }}>{mcpCopied}</div>
                )}

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
                    gap: 8,
                    marginBottom: 8,
                  }}
                >
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, color: '#cbd5e1' }}>
                    WebSocket URL (localhost 限定)
                    <input
                      type="text"
                      value={mcpUrl}
                      onChange={(e) => setMcpUrl(e.target.value)}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 8,
                        border: '1px solid #334155',
                        background: 'rgba(2, 6, 23, 0.88)',
                        color: '#f8fafc',
                        fontSize: 12,
                      }}
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, color: '#cbd5e1' }}>
                    セッショントークン
                    <input
                      type="password"
                      value={mcpToken}
                      onChange={(e) => setMcpToken(e.target.value)}
                      placeholder="npm run mcp の出力トークン"
                      style={{
                        padding: '8px 10px',
                        borderRadius: 8,
                        border: '1px solid #334155',
                        background: 'rgba(2, 6, 23, 0.88)',
                        color: '#f8fafc',
                        fontSize: 12,
                      }}
                    />
                  </label>
                </div>

                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 7,
                    fontSize: 12,
                    color: '#cbd5e1',
                    marginBottom: 10,
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={mcpRequireConfirm}
                    onChange={(e) => onSetAIBridgeConfirm(e.target.checked)}
                  />
                  変更系ツールの実行前に確認ダイアログを表示する（安全ゲート）
                </label>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {aiBridgeState.status === 'connected' ? (
                    <button
                      type="button"
                      onClick={onDisconnectAIBridge}
                      style={actionBtn('#991b1b', '#f87171')}
                    >
                      切断
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onConnectAIBridge(mcpUrl, mcpToken, mcpRequireConfirm)}
                      style={actionBtn('linear-gradient(135deg, #059669, #0284c7)', '#34d399')}
                    >
                      🔌 接続
                    </button>
                  )}
                </div>

                {aiBridgeState.lastError && (
                  <div style={{ fontSize: 11.5, color: '#fca5a5', marginTop: 8 }}>
                    {aiBridgeState.lastError}
                  </div>
                )}
              </div>

              {/* MCP Client Config JSON Helper */}
              <div style={cardStyle}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 8,
                    marginBottom: 8,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: '#7dd3fc' }}>
                      ⚙️ MCP クライアント設定 JSON（Claude Desktop / Cursor / Antigravity 向け）
                    </div>
                    <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
                      固定トークン（<code>CLARITY_MCP_TOKEN</code>）を設定しておくと、毎回ログからトークンを転記せずに再接続できます。
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      writeClipboardOrFallback(mcpClientConfigJson, (ok) =>
                        setMcpCopied(
                          ok
                            ? 'MCP クライアント設定 JSON をコピーしました！（cwd はプロジェクトルートに設定してください）'
                            : 'コピーに失敗しました'
                        )
                      )
                    }
                    style={actionBtn('linear-gradient(135deg, #0284c7, #4f46e5)', '#38bdf8')}
                  >
                    📋 設定 JSON コピー
                  </button>
                </div>
                <pre
                  style={{
                    margin: 0,
                    padding: '8px 10px',
                    borderRadius: 8,
                    background: 'rgba(2, 6, 23, 0.9)',
                    border: '1px solid #334155',
                    fontSize: 11,
                    lineHeight: 1.4,
                    color: '#a5f3fc',
                    overflow: 'auto',
                  }}
                >
                  {mcpClientConfigJson}
                </pre>
              </div>

              {/* 24 Tools capability grid */}
              <div style={cardStyle}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#7dd3fc', marginBottom: 8 }}>
                  🛠️ 利用可能な MCP ツール一覧（全 {AI_MCP_TOOL_CATALOG.length} 種）
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: isMobile ? 'repeat(2, minmax(0, 1fr))' : 'repeat(4, minmax(0, 1fr))',
                    gap: 6,
                  }}
                >
                  {MCP_CAPABILITY_BADGES.map((tool) => (
                    <div
                      key={tool.name}
                      style={{
                        padding: '6px 8px',
                        borderRadius: 8,
                        border:
                          tool.kind === 'read'
                            ? '1px solid rgba(56, 189, 248, 0.3)'
                            : tool.kind === 'run'
                              ? '1px solid rgba(168, 85, 247, 0.35)'
                              : '1px solid rgba(16, 185, 129, 0.32)',
                        background: 'rgba(15, 23, 42, 0.72)',
                      }}
                    >
                      <div
                        style={{
                          fontSize: 10.5,
                          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                          color:
                            tool.kind === 'read'
                              ? '#7dd3fc'
                              : tool.kind === 'run'
                                ? '#d8b4fe'
                                : '#6ee7b7',
                          wordBreak: 'break-all',
                        }}
                      >
                        {tool.name}
                      </div>
                      <div style={{ fontSize: 10.5, color: '#cbd5e1', marginTop: 2 }}>
                        {tool.label}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Recent MCP Activities */}
              <div style={cardStyle}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#e2e8f0', marginBottom: 6 }}>
                  📜 最近の MCP 操作ログ ({aiBridgeState.recentActivities.length})
                </div>
                {aiBridgeState.recentActivities.length === 0 ? (
                  <div style={{ fontSize: 11.5, color: '#94a3b8' }}>
                    まだ操作ログはありません。Antigravity / Claude Desktop からローカル接続すると、ここに日本語 Diff 付きで表示されます。
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    {aiBridgeState.recentActivities.slice(0, 10).map((act) => (
                      <div
                        key={act.id}
                        style={{
                          fontSize: 11.5,
                          padding: '6px 8px',
                          borderRadius: 7,
                          background: 'rgba(2, 6, 23, 0.65)',
                          border: `1px solid ${act.ok ? 'rgba(52, 211, 153, 0.25)' : 'rgba(248, 113, 113, 0.35)'}`,
                        }}
                      >
                        <strong style={{ color: act.ok ? '#86efac' : '#fca5a5' }}>
                          {act.toolName}
                        </strong>
                        <span style={{ color: '#cbd5e1' }}> — {act.summaryJa}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'spec' && (
            <>
              {/* Live AI Spec */}
              <div style={cardStyle}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 8,
                    marginBottom: 8,
                  }}
                >
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: '#7dd3fc' }}>
                    📖 リアルタイム AI 仕様書（コードから自動生成）
                  </span>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => setSpecFullPacks(false)}
                      style={{
                        padding: '4px 9px',
                        borderRadius: 7,
                        border: `1px solid ${!specFullPacks ? '#38bdf8' : '#334155'}`,
                        background: !specFullPacks ? '#0c4a6e' : 'rgba(15, 23, 42, 0.7)',
                        color: !specFullPacks ? '#e0f2fe' : '#94a3b8',
                        fontSize: 11.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Core のみ
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpecFullPacks(true)}
                      style={{
                        padding: '4px 9px',
                        borderRadius: 7,
                        border: `1px solid ${specFullPacks ? '#10b981' : '#334155'}`,
                        background: specFullPacks ? '#064e3b' : 'rgba(15, 23, 42, 0.7)',
                        color: specFullPacks ? '#a7f3d0' : '#94a3b8',
                        fontSize: 11.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      全パック + Assets
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        writeClipboardOrFallback(specMarkdown, (ok) =>
                          setSpecStatus(ok ? '仕様書 Markdown をコピーしました！' : 'コピーに失敗しました')
                        )
                      }
                      style={actionBtn('linear-gradient(135deg, #0284c7, #4f46e5)', '#38bdf8')}
                    >
                      📋 仕様書コピー
                    </button>
                  </div>
                </div>
                {specStatus && (
                  <div style={{ fontSize: 11.5, color: '#86efac', marginBottom: 6 }}>{specStatus}</div>
                )}
                <pre
                  style={{
                    margin: 0,
                    maxHeight: 220,
                    overflow: 'auto',
                    padding: 10,
                    borderRadius: 8,
                    background: 'rgba(2, 6, 23, 0.92)',
                    border: '1px solid #334155',
                    fontSize: 11,
                    lineHeight: 1.45,
                    color: '#cbd5e1',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {specMarkdown}
                </pre>
              </div>

              {/* 15 Character Presets */}
              <div style={cardStyle}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#e2e8f0', marginBottom: 8 }}>
                  🧑 Character Studio プリセット一覧（全 {CHARACTER_PRESETS.length} 種）
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, minmax(0, 1fr))',
                    gap: 8,
                  }}
                >
                  {CHARACTER_PRESETS.map((preset) => {
                    const prop = preset.appearance.proportions ?? 'blocky';
                    return (
                      <div
                        key={preset.id}
                        style={{
                          padding: 9,
                          borderRadius: 9,
                          border: '1px solid rgba(148, 163, 184, 0.22)',
                          background: 'rgba(30, 41, 59, 0.62)',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: 6,
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                            <span style={{ fontSize: 12.5, fontWeight: 700 }}>
                              {preset.emoji} {preset.label}
                            </span>
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 700,
                                padding: '1px 6px',
                                borderRadius: 999,
                                background:
                                  prop === 'beast'
                                    ? 'rgba(239, 68, 68, 0.22)'
                                    : prop === 'chibi'
                                      ? 'rgba(245, 158, 11, 0.24)'
                                      : prop === 'animal'
                                        ? 'rgba(16, 185, 129, 0.22)'
                                        : prop === 'heroic'
                                          ? 'rgba(56, 189, 248, 0.22)'
                                          : 'rgba(148, 163, 184, 0.2)',
                                color:
                                  prop === 'beast'
                                    ? '#fca5a5'
                                    : prop === 'chibi'
                                      ? '#fde047'
                                      : prop === 'animal'
                                        ? '#6ee7b7'
                                        : prop === 'heroic'
                                          ? '#7dd3fc'
                                          : '#e2e8f0',
                              }}
                            >
                              {prop}
                            </span>
                          </div>
                          <div style={{ fontSize: 10.5, color: '#94a3b8', fontFamily: 'ui-monospace, monospace', marginTop: 2 }}>
                            id: {preset.id}
                          </div>
                          <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 2 }}>
                            {preset.description}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onSpawnPresetCharacter(preset.label, preset.appearance);
                            setSpecStatus(`「${preset.label}」(${preset.id}) をシーンに配置しました！`);
                          }}
                          style={{
                            padding: '5px 8px',
                            borderRadius: 7,
                            border: '1px solid #38bdf8',
                            background: 'rgba(12, 74, 110, 0.72)',
                            color: '#e0f2fe',
                            fontSize: 11.5,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          ＋ シーンに配置
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* World Biome Presets */}
              <div style={cardStyle}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 8,
                    marginBottom: 8,
                  }}
                >
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: '#e2e8f0' }}>
                    🌄 ワールド地形プリセット（{WORLD_BIOME_PRESETS.length} バイオーム × {TIME_OF_DAY_PRESETS.length} 時間帯）
                  </span>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    {TIME_OF_DAY_PRESETS.map((tod) => (
                      <button
                        key={tod.key}
                        type="button"
                        onClick={() => setSelectedTimeOfDay(tod.key)}
                        style={{
                          padding: '3px 8px',
                          borderRadius: 999,
                          border: `1px solid ${selectedTimeOfDay === tod.key ? '#f59e0b' : '#334155'}`,
                          background:
                            selectedTimeOfDay === tod.key
                              ? 'rgba(146, 64, 14, 0.75)'
                              : 'rgba(15, 23, 42, 0.65)',
                          color: selectedTimeOfDay === tod.key ? '#fef3c7' : '#cbd5e1',
                          fontSize: 11,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {tod.emoji} {tod.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, minmax(0, 1fr))',
                    gap: 8,
                  }}
                >
                  {WORLD_BIOME_PRESETS.map((biome) => (
                    <div
                      key={biome.key}
                      style={{
                        padding: 9,
                        borderRadius: 9,
                        border: '1px solid rgba(148, 163, 184, 0.22)',
                        background: 'rgba(30, 41, 59, 0.62)',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: 6,
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 12.5, fontWeight: 700 }}>
                          {biome.emoji} {biome.label}
                        </div>
                        <div style={{ fontSize: 10.5, color: '#94a3b8', fontFamily: 'ui-monospace, monospace' }}>
                          biome: {biome.key}
                        </div>
                        <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 2 }}>
                          {biome.description}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onLoadWorldPreset(biome.key, selectedTimeOfDay);
                          setSpecStatus(
                            `ワールド「${biome.label}」(${selectedTimeOfDay}) を読み込みました！`
                          );
                        }}
                        style={{
                          padding: '5px 8px',
                          borderRadius: 7,
                          border: '1px solid #10b981',
                          background: 'rgba(6, 78, 59, 0.72)',
                          color: '#d1fae5',
                          fontSize: 11.5,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        🌄 ワールド読込
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
