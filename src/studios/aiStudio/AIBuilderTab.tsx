import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  autoFixPythonApiCode,
  autoFixSceneIssues,
  buildAISelfRepairPrompt,
  buildArchitectPrompt,
  buildWebAIBuilderPrompt,
  detectGameGenre,
  diagnoseSceneAsync,
  diffScenes,
  executeAIBridgeTool,
  explainPythonError,
  extractAIJsonPayload,
  getGenreGoldenGuide,
  getSceneSummary,
  parseArchitectBlueprint,
  previewBatchOpsOnScene,
  serializeEntity,
  validateScopedBatchOps,
  verifySceneRuntimePlaytest,
  type AIGameBlueprint,
  type AISpecAssetEntry,
  type AISpecWorldPresetEntry,
  type BehaviorPackId,
  type GameEngine,
  type ParsedAIPayload,
  type RuntimePlaytestResult,
  type SceneDiagnosticsResult,
  type SceneDiffReport,
  type SceneJSON,
  type ScopedBatchViolation,
  type SerializedEntityV2,
} from '../../engine';
import { getAssetById } from '../../games/AssetCatalog';
import {
  VISUAL_CATEGORY_LABEL_JA,
  buildVisualRepairPrompt,
  callByokProvider,
  clampPlaytestFrames,
  estimateByokPromptCost,
  estimatePromptTokens,
  inspectViewportScreenshotWithByok,
  isByokReady,
  loadByokConfig,
  runByokGenerateWithSelfRepair,
  type AIByokConfig,
  type AIByokMessage,
  type AIByokStreamStats,
  type VisualInspectionResult,
} from '../../utils/aiByokClient';
import { AIByokPanel } from '../AIByokPanel';
import type { AIStudioLaunchIntent, AIStudioRepairContext } from '../aiStudioLaunch';
import { AI_STUDIO_BLUEPRINTS, type AIStudioBlueprint } from '../aiStudioPresets';
import { AIChatTimeline } from './AIChatTimeline';
import {
  SCOPED_REMIX_QUICK_CHIPS,
  applyVisualsToEngine,
  createActionBtnStyle,
  createCardStyle,
  writeClipboardOrFallback,
  type AIBuilderMode,
  type AIChatTurn,
} from './shared';

export interface AIBuilderTabProps {
  isMobile: boolean;
  engineRef: React.MutableRefObject<GameEngine | null>;
  selectedEntityId?: string | null;
  selectedEntityIds?: readonly string[];
  launchIntent?: AIStudioLaunchIntent | null;
  assetEntries: readonly AISpecAssetEntry[];
  worldPresetEntries: readonly AISpecWorldPresetEntry[];
  onPlayNow: () => void;
  onOpenScriptBlankDrill?: (entityId: string) => void;
}

export const AIBuilderTab: React.FC<AIBuilderTabProps> = ({
  isMobile,
  engineRef,
  selectedEntityId = null,
  selectedEntityIds = [],
  launchIntent = null,
  assetEntries,
  worldPresetEntries,
  onPlayNow,
  onOpenScriptBlankDrill,
}) => {
  const [ideaJa, setIdeaJa] = useState(
    () =>
      launchIntent?.initialIdeaJa ??
      '夕焼けの遺跡とオアシスがあり、恐竜(trex)から逃げながらコイン5枚を集めてゴールする 3D ゲームを作って'
  );
  const [builderMode, setBuilderMode] = useState<AIBuilderMode>(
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
  const [compactRemixSpec, setCompactRemixSpec] = useState(true);
  const [rawPaste, setRawPaste] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusKind, setStatusKind] = useState<'idle' | 'ok' | 'warn' | 'error'>('idle');
  const [lastDiagnostics, setLastDiagnostics] = useState<SceneDiagnosticsResult | null>(null);
  const [lastPlaytest, setLastPlaytest] = useState<RuntimePlaytestResult | null>(null);
  const [lastScopedViolations, setLastScopedViolations] = useState<ScopedBatchViolation[] | null>(null);
  const [lastDiff, setLastDiff] = useState<SceneDiffReport | null>(null);
  const [diffMode, setDiffMode] = useState<'preview' | 'applied'>('applied');
  const [appliedOnce, setAppliedOnce] = useState(false);

  // BYOK direct generation state
  const [byokConfig, setByokConfig] = useState<AIByokConfig>(() => loadByokConfig());
  const [byokExpanded, setByokExpanded] = useState(false);
  const [byokAutoApply, setByokAutoApply] = useState(true);
  const [byokProgress, setByokProgress] = useState<string | null>(null);
  const [streamStats, setStreamStats] = useState<AIByokStreamStats | null>(null);
  const [lastVisualInspection, setLastVisualInspection] = useState<VisualInspectionResult | null>(
    null
  );
  const [lastBlueprint, setLastBlueprint] = useState<AIGameBlueprint | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Multi-turn iterative chat history with per-turn diff & undo snapshots
  const [chatTurns, setChatTurns] = useState<AIChatTurn[]>([]);
  const nextTurnNumRef = useRef(1);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!launchIntent) return;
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

  const cardStyle = createCardStyle(isMobile);
  const actionBtn = (bg: string, border: string, color = '#ffffff') =>
    createActionBtnStyle(isMobile, busy, bg, border, color);

  const togglePack = (pack: BehaviorPackId): void => {
    if (pack === 'core') return;
    setSelectedPacks((prev) =>
      prev.includes(pack) ? prev.filter((p) => p !== pack) : [...prev, pack]
    );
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
      if (collectedIds.has(id) || !engine.scene.has(id)) continue;
      collectedIds.add(id);
      if (scopedIncludeChildren) {
        for (const child of engine.scene.getChildren(id)) {
          if (!collectedIds.has(child.id)) queue.push(child.id);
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

  const buildCurrentPrompt = (
    overrideGoal?: string,
    overrideMode?: AIBuilderMode,
    jsonOnly = false,
    blueprint?: AIGameBlueprint | null
  ): string => {
    const engine = engineRef.current;
    const activeMode = overrideMode ?? builderMode;
    const isRemix = activeMode === 'remix' || activeMode === 'scoped_remix';
    return buildWebAIBuilderPrompt({
      goalJa: overrideGoal ?? ideaJa,
      mode: activeMode,
      includePacks: selectedPacks,
      includeAssets: !isRemix || !compactRemixSpec,
      assets: assetEntries,
      worldPresets: worldPresetEntries,
      compactSpec: isRemix ? compactRemixSpec : false,
      jsonOnlyOutput: jsonOnly,
      blueprint: blueprint ?? undefined,
      currentSummary: isRemix && engine ? getSceneSummary(engine.scene) : undefined,
      ...(activeMode === 'scoped_remix'
        ? {
            targetEntities: scopedTargets.targetEntities,
            allowSpawn: scopedAllowSpawn,
          }
        : {}),
    });
  };

  // 送信前トークン数・概算コスト・軽量化節約率をリアルタイム算出
  const promptPreviewMetrics = useMemo(() => {
    const engine = engineRef.current;
    const isRemix = builderMode === 'remix' || builderMode === 'scoped_remix';
    const currentPrompt = buildWebAIBuilderPrompt({
      goalJa: ideaJa,
      mode: builderMode,
      includePacks: selectedPacks,
      includeAssets: !isRemix || !compactRemixSpec,
      assets: assetEntries,
      worldPresets: worldPresetEntries,
      compactSpec: isRemix ? compactRemixSpec : false,
      jsonOnlyOutput: byokConfig.enforceJson !== false,
      currentSummary: isRemix && engine ? getSceneSummary(engine.scene) : undefined,
      ...(builderMode === 'scoped_remix'
        ? {
            targetEntities: scopedTargets.targetEntities,
            allowSpawn: scopedAllowSpawn,
          }
        : {}),
    });
    const estimate = estimateByokPromptCost(byokConfig, currentPrompt);

    let savedPercent = 0;
    if (isRemix && compactRemixSpec) {
      const fullPrompt = buildWebAIBuilderPrompt({
        goalJa: ideaJa,
        mode: builderMode,
        includePacks: selectedPacks,
        includeAssets: true,
        assets: assetEntries,
        worldPresets: worldPresetEntries,
        compactSpec: false,
        currentSummary: engine ? getSceneSummary(engine.scene) : undefined,
        ...(builderMode === 'scoped_remix'
          ? {
              targetEntities: scopedTargets.targetEntities,
              allowSpawn: scopedAllowSpawn,
            }
          : {}),
      });
      const fullTokens = estimatePromptTokens(fullPrompt);
      if (fullTokens > estimate.inputTokens) {
        savedPercent = Math.round(((fullTokens - estimate.inputTokens) / fullTokens) * 100);
      }
    }
    return { estimate, savedPercent };
  }, [
    assetEntries,
    builderMode,
    byokConfig,
    compactRemixSpec,
    engineRef,
    ideaJa,
    scopedAllowSpawn,
    scopedTargets.targetEntities,
    selectedPacks,
    worldPresetEntries,
  ]);

  const appendChatTurn = (entry: Omit<AIChatTurn, 'id' | 'turnNumber' | 'timestamp'>): string => {
    const num = nextTurnNumRef.current++;
    const id = `turn_${Date.now()}_${num}`;
    const turn: AIChatTurn = {
      ...entry,
      id,
      turnNumber: num,
      timestamp: Date.now(),
    };
    setChatTurns((prev) => [...prev, turn]);
    return id;
  };

  const attachVisualInspectionToTurn = (
    turnId: string | undefined,
    inspection: VisualInspectionResult
  ): void => {
    if (!turnId) return;
    setChatTurns((prev) =>
      prev.map((t) => (t.id === turnId ? { ...t, visualInspection: inspection } : t))
    );
  };

  const captureSceneScreenshot = async (engine: GameEngine): Promise<string | null> => {
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      await new Promise<void>((resolve) =>
        window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve()))
      );
    }
    try {
      return engine.captureViewport('image/jpeg');
    } catch {
      return null;
    }
  };

  /**
   * 3D→2D 連動ビジュアル QA 向けに、メイン視点に加えて
   * 斜め俯瞰（Overview）および問題 Entity / プレイヤーのフォーカス視点（Focus）を撮影する。
   */
  const captureMultiAngleContext = async (
    engine: GameEngine
  ): Promise<{
    main: string | null;
    extras: Array<{ label: string; dataUrl: string }>;
    diagnosticHints: string[];
  }> => {
    const main = await captureSceneScreenshot(engine);
    if (!main) return { main: null, extras: [], diagnosticHints: [] };

    const extras: Array<{ label: string; dataUrl: string }> = [];
    const diagnosticHints: string[] = [];

    try {
      const diag = await diagnoseSceneAsync(engine.scene.toJSON(), { checkPythonSafety: false });
      const all = engine.scene.getAll();
      let focusTarget = all.find(
        (e) => e.tag.toLowerCase() === 'player' || Boolean(e.components?.playerControl)
      );

      for (const d of diag.diagnostics.slice(0, 4)) {
        const match = d.path.match(/entities\[(\d+)\]/);
        const ent = match ? engine.scene.toJSON().entities[Number(match[1])] : undefined;
        if (ent) {
          diagnosticHints.push(
            `[${d.code}] ${ent.name} (id=${ent.id}, pos=[${Math.round(ent.transform.x * 10) / 10}, ${Math.round(ent.transform.y * 10) / 10}, ${Math.round(ent.transform.z * 10) / 10}]): ${d.message}`
          );
          if (!focusTarget || d.severity === 'warning') {
            const liveEnt = engine.scene.get(ent.id);
            if (liveEnt) focusTarget = liveEnt;
          }
        } else {
          diagnosticHints.push(`[${d.code}] ${d.message}`);
        }
      }

      const cx = focusTarget ? focusTarget.transform.x : 0;
      const cy = focusTarget ? focusTarget.transform.y : 1;
      const cz = focusTarget ? focusTarget.transform.z : 0;

      const overview = engine.captureViewport('image/jpeg', {
        x: cx + 16,
        y: cy + 14,
        z: cz + 18,
        lookAtX: cx,
        lookAtY: cy,
        lookAtZ: cz,
      });
      if (overview) {
        extras.push({ label: '斜め俯瞰（Overview）', dataUrl: overview });
      }

      if (focusTarget) {
        const dist = Math.max(
          5,
          Math.max(focusTarget.transform.width, focusTarget.transform.height, focusTarget.transform.depth) * 3.2
        );
        const focusShot = engine.captureViewport('image/jpeg', {
          x: cx + dist * 0.7,
          y: cy + dist * 0.35,
          z: cz + dist,
          lookAtX: cx,
          lookAtY: cy,
          lookAtZ: cz,
        });
        if (focusShot) {
          extras.push({
            label: `注目対象フォーカス（${focusTarget.name} / id=${focusTarget.id}）`,
            dataUrl: focusShot,
          });
        }
      }
    } catch {
      // ignore optional multi-angle capture errors
    }

    return { main, extras, diagnosticHints };
  };

  const buildCompactConversationHistory = (turns: readonly AIChatTurn[]): AIByokMessage[] => {
    const recent = turns.filter((t) => t.status !== 'error').slice(-6);
    const messages: AIByokMessage[] = [];
    for (const t of recent) {
      messages.push({ role: 'user', content: t.userPrompt });
      const diffLine = t.diff?.hasChanges ? t.diff.summaryJa : t.summaryJa;
      messages.push({
        role: 'assistant',
        content: `適用済みサマリー: ${diffLine}`,
      });
    }
    return messages;
  };

  const computePreApplyDiff = (
    engine: GameEngine,
    payload: ParsedAIPayload
  ): { ok: true; diff: SceneDiffReport; previewScene: SceneJSON } | { ok: false; error: string } => {
    const before = engine.scene.toJSON();
    if (payload.kind === 'scene') {
      return { ok: true, diff: diffScenes(before, payload.scene), previewScene: payload.scene };
    }
    const previewRes = previewBatchOpsOnScene(before, payload.ops, {
      resolveAsset: (assetId, x, y, z) =>
        getAssetById(assetId)?.buildEntities(x, y, z) ?? null,
    });
    if (!previewRes.ok) {
      return previewRes;
    }
    return {
      ok: true,
      diff: diffScenes(before, previewRes.previewScene),
      previewScene: previewRes.previewScene,
    };
  };

  const handleCopyBuilderPrompt = (overrideGoal?: string, overrideMode?: AIBuilderMode): void => {
    const activeMode = overrideMode ?? builderMode;
    if (activeMode === 'scoped_remix' && scopedTargets.targetEntities.length === 0) {
      setStatusKind('error');
      setStatusMsg('選択エンティティ限定モードでは、対象エンティティを 1 つ以上選択してください。');
      return;
    }
    const prompt = buildCurrentPrompt(overrideGoal, activeMode, false);
    writeClipboardOrFallback(prompt, (ok) => {
      setStatusKind(ok ? 'ok' : 'warn');
      setStatusMsg(
        ok
          ? activeMode === 'scoped_remix'
            ? `📋 選択エンティティ限定プロンプト（対象 ${scopedTargets.allowedEntityIds.length} 件 / 約 ${estimatePromptTokens(prompt).toLocaleString()} トークン）をコピーしました！`
            : `📋 AI プロンプト（約 ${estimatePromptTokens(prompt).toLocaleString()} トークン）をコピーしました！外部 AI へ貼り付け、返ってきた JSON を下欄へ貼ってください。`
          : 'クリップボードへの自動コピーが制限されたため、テキストを選択してコピーしてください。'
      );
    });
  };

  const handleLoadBlueprint = (bp: AIStudioBlueprint): void => {
    setIdeaJa(bp.promptHintJa);
    setBuilderMode('new');
    const payload = bp.visuals ? { ...bp.scene, visuals: bp.visuals } : bp.scene;
    setRawPaste(JSON.stringify(payload, null, 2));
    setStatusKind('ok');
    setStatusMsg(`「${bp.title}」の設計図を読み込みました。「🚀 検証してシーンへ反映」で即プレイできます！`);
    setLastDiagnostics(null);
    setLastPlaytest(null);
    setLastScopedViolations(null);
    setLastDiff(null);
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
    const payloadText = JSON.stringify(payload, null, 2);
    setRawPaste(payloadText);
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
      const beforeSnap: SceneJSON = structuredClone(engine.scene.toJSON());
      engine.importSceneJSON(JSON.stringify(bp.scene));
      applyVisualsToEngine(engine, bp.visuals);
      engine.setCameraMode('3d');
      const afterSnap: SceneJSON = structuredClone(engine.scene.toJSON());
      const diff = diffScenes(beforeSnap, afterSnap);
      setLastDiff(diff);
      setDiffMode('applied');
      setAppliedOnce(true);
      setStatusKind('ok');
      setStatusMsg(`🚀「${bp.title}」を反映しました！`);
      appendChatTurn({
        userPrompt: `設計図読込: ${bp.title}`,
        mode: 'new',
        status: 'applied',
        attempts: 1,
        summaryJa: `「${bp.title}」を反映（${afterSnap.entities.length} Entity）`,
        diff,
        beforeScene: beforeSnap,
        afterScene: afterSnap,
        rawJson: payloadText,
      });
      onPlayNow();
    } finally {
      setBusy(false);
    }
  };

  const applyValidatedPayload = async (
    engine: GameEngine,
    payload: ParsedAIPayload,
    options?: {
      prefixMsg?: string;
      userPrompt?: string;
      mode?: AIBuilderMode;
      attempts?: number;
      playtest?: RuntimePlaytestResult;
      rawJson?: string;
      recordTurn?: boolean;
    }
  ): Promise<{
    ok: boolean;
    diff?: SceneDiffReport;
    beforeScene?: SceneJSON;
    afterScene?: SceneJSON;
    turnId?: string;
  }> => {
    if (engine.getSnapshot().mode === 'play') {
      engine.stopPlay();
    }
    const beforeSnap: SceneJSON = structuredClone(engine.scene.toJSON());
    const activeMode = options?.mode ?? builderMode;

    if (payload.kind === 'scene') {
      const report = await diagnoseSceneAsync(payload.scene, { checkPythonSafety: true });
      setLastDiagnostics(report);
      if (!report.valid) {
        setStatusKind('error');
        setStatusMsg(
          `安全/スキーマエラー ${report.errors.length} 件のため反映を中止しました。下の修正依頼プロンプトを AI に渡せます。`
        );
        return { ok: false };
      }
      engine.importSceneJSON(JSON.stringify(payload.scene));
      applyVisualsToEngine(engine, payload.visuals);
      engine.setCameraMode('3d');
      const afterSnap: SceneJSON = structuredClone(engine.scene.toJSON());
      const diff = diffScenes(beforeSnap, afterSnap);
      setLastDiff(diff);
      setDiffMode('applied');
      setAppliedOnce(true);
      setStatusKind(report.diagnostics.length > 0 ? 'warn' : 'ok');
      const summaryJa = `${options?.prefixMsg ? `${options.prefixMsg} ` : ''}🚀 シーンへ反映しました！（${afterSnap.entities.length} Entity）`;
      setStatusMsg(summaryJa);
      let turnId: string | undefined;
      if (options?.recordTurn !== false) {
        turnId = appendChatTurn({
          userPrompt: options?.userPrompt ?? ideaJa,
          mode: activeMode,
          status: 'applied',
          attempts: options?.attempts ?? 1,
          summaryJa,
          diff,
          playtest: options?.playtest,
          beforeScene: beforeSnap,
          afterScene: afterSnap,
          rawJson: options?.rawJson,
        });
      }
      return { ok: true, diff, beforeScene: beforeSnap, afterScene: afterSnap, turnId };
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
      return { ok: false };
    }
    const afterSnap: SceneJSON = structuredClone(engine.scene.toJSON());
    const diff = diffScenes(beforeSnap, afterSnap);
    const report = await diagnoseSceneAsync(engine.scene, { checkPythonSafety: true });
    setLastDiagnostics(report);
    setLastDiff(diff);
    setDiffMode('applied');
    setAppliedOnce(true);
    setStatusKind('ok');
    const summaryJa = `${options?.prefixMsg ? `${options.prefixMsg} ` : ''}${
      activeMode === 'scoped_remix'
        ? `🎯 選択エンティティ限定パッチ ${payload.ops.length} 件を安全反映しました！（他エンティティ保護済み）`
        : `🚀 バッチ操作 ${payload.ops.length} 件をアトミック反映しました！`
    }`;
    setStatusMsg(summaryJa);
    let turnId: string | undefined;
    if (options?.recordTurn !== false) {
      turnId = appendChatTurn({
        userPrompt: options?.userPrompt ?? ideaJa,
        mode: activeMode,
        status: 'applied',
        attempts: options?.attempts ?? 1,
        summaryJa,
        diff,
        playtest: options?.playtest,
        beforeScene: beforeSnap,
        afterScene: afterSnap,
        rawJson: options?.rawJson,
      });
    }
    return { ok: true, diff, beforeScene: beforeSnap, afterScene: afterSnap, turnId };
  };

  const handleValidateOnly = async (): Promise<void> => {
    const extracted = extractAIJsonPayload(rawPaste);
    if (!extracted.ok) {
      setStatusKind('error');
      setStatusMsg(extracted.error);
      setLastDiagnostics(null);
      setLastPlaytest(null);
      setLastScopedViolations(null);
      return;
    }

    const engine = engineRef.current;
    const runPlaytest = byokConfig.enableRuntimePlaytest !== false;
    const playtestFrames = clampPlaytestFrames(byokConfig.playtestFrames);

    setBusy(true);
    setStatusKind('idle');
    setStatusMsg(
      runPlaytest
        ? `Python AST 安全検証と ${playtestFrames} フレーム自動プレイテストを実行中...`
        : 'Python 安全検証（Pyodide WebWorker AST）と適用前 Diff 計算を実行中...'
    );
    try {
      let candidateScene: SceneJSON | null = null;

      if (builderMode === 'scoped_remix') {
        if (scopedTargets.allowedEntityIds.length === 0) {
          setLastDiagnostics(null);
          setLastPlaytest(null);
          setLastScopedViolations(null);
          setStatusKind('error');
          setStatusMsg('選択エンティティ限定モードでは、対象エンティティを選択してください。');
          return;
        }
        if (extracted.payload.kind !== 'batch') {
          setLastDiagnostics(null);
          setLastPlaytest(null);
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
          setLastPlaytest(null);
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
          candidateScene = previewRes.previewScene;
          setLastDiff(previewRes.diff);
          setDiffMode('preview');
        }
      } else {
        setLastScopedViolations(null);
        if (extracted.payload.kind === 'scene') {
          candidateScene = extracted.payload.scene;
          const report = await diagnoseSceneAsync(candidateScene, { checkPythonSafety: true });
          setLastDiagnostics(report);
          if (engine) {
            const previewRes = computePreApplyDiff(engine, extracted.payload);
            if (previewRes.ok) {
              setLastDiff(previewRes.diff);
              setDiffMode('preview');
            }
          }
          if (!report.valid) {
            setLastPlaytest(null);
            setStatusKind('error');
            setStatusMsg(`検証エラー ${report.errors.length} 件。修正依頼プロンプトをコピーして AI に修復させられます。`);
            return;
          }
        } else if (engine) {
          const previewRes = previewBatchOpsOnScene(engine.scene.toJSON(), extracted.payload.ops, {
            resolveAsset: (assetId, x, y, z) =>
              getAssetById(assetId)?.buildEntities(x, y, z) ?? null,
          });
          if (!previewRes.ok) {
            setLastPlaytest(null);
            setStatusKind('error');
            setStatusMsg(`バッチ事前検証エラー: ${previewRes.error}`);
            return;
          }
          candidateScene = previewRes.previewScene;
          const report = await diagnoseSceneAsync(candidateScene, { checkPythonSafety: true });
          setLastDiagnostics(report);
          setLastDiff(diffScenes(engine.scene.toJSON(), candidateScene));
          setDiffMode('preview');
          if (!report.valid) {
            setLastPlaytest(null);
            setStatusKind('error');
            setStatusMsg(`バッチ適用後にエラー ${report.errors.length} 件が検出されました。修正依頼プロンプトで修復できます。`);
            return;
          }
        }
      }

      if (runPlaytest && candidateScene) {
        const pt = await verifySceneRuntimePlaytest(candidateScene, { frames: playtestFrames });
        setLastPlaytest(pt);
        if (!pt.ok) {
          setStatusKind('error');
          setStatusMsg(`${pt.summaryJa} — 修正依頼プロンプトで自動修復できます。`);
          return;
        }
        setStatusKind('ok');
        setStatusMsg(`${pt.summaryJa} 下の適用前 Diff を確認して反映できます。`);
        return;
      }

      setLastPlaytest(null);
      setStatusKind('ok');
      setStatusMsg('✅ AST 安全検証・スキーマ検証を通過しました！下の適用前 Diff を確認して反映できます。');
    } finally {
      setBusy(false);
    }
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
        setStatusMsg('🛡️ スコープガード: 既存シーン保護のため SceneJSON 全体置換を中止しました。');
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
      await applyValidatedPayload(engine, extracted.payload, {
        userPrompt: ideaJa,
        mode: builderMode,
        playtest: lastPlaytest ?? undefined,
        rawJson: rawPaste,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCancelByok = (): void => {
    abortControllerRef.current?.abort();
  };

  const runVisualCheckAndOptionalRepair = async (
    engine: GameEngine,
    opts: {
      goalJa?: string;
      autoRepair: boolean;
      signal?: AbortSignal;
      attachToTurnId?: string;
    }
  ): Promise<VisualInspectionResult | null> => {
    setStreamStats(null);
    setByokProgress('📸 複数アングル画像を撮影して AI 視覚チェック中...');
    const shotCtx = await captureMultiAngleContext(engine);
    const screenshot = shotCtx.main;
    if (!screenshot) {
      return null;
    }
    const summaryText = JSON.stringify(getSceneSummary(engine.scene));
    const inspection = await inspectViewportScreenshotWithByok({
      config: byokConfig,
      screenshotDataUrl: screenshot,
      additionalScreenshots: shotCtx.extras,
      diagnosticHints: shotCtx.diagnosticHints,
      sceneSummary: summaryText,
      goalJa: opts.goalJa,
      signal: opts.signal,
    });
    setLastVisualInspection(inspection);
    attachVisualInspectionToTurn(opts.attachToTurnId, inspection);

    if (inspection.ok || !opts.autoRepair || byokConfig.maxRepairAttempts <= 0) {
      setStatusKind(inspection.ok ? 'ok' : 'warn');
      setStatusMsg(
        inspection.ok
          ? `👁️ AI 視覚チェック合格（${inspection.score}点）: ${inspection.summaryJa}`
          : `👁️ 視覚チェックで見た目の課題 ${inspection.issues.length} 件を検出（${inspection.score}点）: ${inspection.summaryJa}`
      );
      return inspection;
    }

    const repairPrompt = buildVisualRepairPrompt(
      inspection,
      summaryText,
      opts.goalJa,
      shotCtx.diagnosticHints
    );
    const enablePlaytest = byokConfig.enableRuntimePlaytest !== false;
    const playtestFrames = clampPlaytestFrames(byokConfig.playtestFrames);
    setByokProgress(
      `🩹 視覚エラー（${inspection.issues.length} 件 / ${inspection.score}点）を自動修復中...`
    );

    const repairResult = await runByokGenerateWithSelfRepair<ParsedAIPayload>({
      config: { ...byokConfig, maxRepairAttempts: Math.min(1, byokConfig.maxRepairAttempts) },
      initialPrompt: repairPrompt,
      images: [{ dataUrl: screenshot }],
      signal: opts.signal,
      onProgress: (msg) => {
        setStreamStats(null);
        setByokProgress(`👁️ 視覚修復: ${msg}`);
      },
      onStreamProgress: (stats) => {
        setStreamStats(stats);
      },
      validateCandidate: async (rawText) => {
        const extracted = extractAIJsonPayload(rawText);
        if (!extracted.ok) {
          return {
            ok: false,
            error: extracted.error,
            repairPrompt:
              '有効な `{ "ops": [...] }` JSON オブジェクトのみを出力してください。',
          };
        }
        let candidateScene: SceneJSON | null;
        let diagnostics: SceneDiagnosticsResult | undefined;
        let effectivePayload: ParsedAIPayload = extracted.payload;
        let autoFixSummary: string | undefined;
        if (extracted.payload.kind === 'scene') {
          const autoFix = autoFixSceneIssues(extracted.payload.scene);
          if (autoFix.fixed) {
            autoFixSummary = autoFix.changes.map((c) => `- ${c.summaryJa}`).join('\n');
            effectivePayload = { ...extracted.payload, scene: autoFix.scene };
            setByokProgress(`🛠️ 決定論的オートフィクス ${autoFix.changes.length}件を適用して検証中...`);
          }
          candidateScene = autoFix.scene;
          diagnostics = await diagnoseSceneAsync(candidateScene, { checkPythonSafety: true });
        } else {
          const fixedOps = extracted.payload.ops.map((op) => {
            if (
              (op.op === 'set_script' || op.op === 'set_entity_script') &&
              typeof op.code === 'string'
            ) {
              const pyFix = autoFixPythonApiCode(op.code);
              if (pyFix.changed) {
                return { ...op, code: pyFix.code };
              }
            }
            return op;
          });
          effectivePayload = { ...extracted.payload, ops: fixedOps };
          const previewRes = previewBatchOpsOnScene(engine.scene.toJSON(), fixedOps, {
            resolveAsset: (assetId, x, y, z) =>
              getAssetById(assetId)?.buildEntities(x, y, z) ?? null,
          });
          if (!previewRes.ok) {
            return {
              ok: false,
              error: previewRes.error,
              repairPrompt: `パッチ適用エラー: ${previewRes.error}\n修正した \`{ "ops": [...] }\` JSON のみを返してください。`,
            };
          }
          candidateScene = previewRes.previewScene;
          diagnostics = await diagnoseSceneAsync(candidateScene, { checkPythonSafety: true });
        }
        if (diagnostics && !diagnostics.valid) {
          return {
            ok: false,
            error: `視覚修復パッチの検証エラー ${diagnostics.errors.length} 件`,
            diagnostics,
            repairPrompt: buildAISelfRepairPrompt({
              diagnostics,
              autoFixSummary,
              currentSummary: getSceneSummary(engine.scene),
            }),
          };
        }
        let playtest: RuntimePlaytestResult | undefined;
        if (enablePlaytest && candidateScene) {
          playtest = await verifySceneRuntimePlaytest(candidateScene, {
            frames: playtestFrames,
            playtestPlan: effectivePayload.playtestPlan,
          });
          if (!playtest.ok) {
            return {
              ok: false,
              error: playtest.summaryJa,
              diagnostics,
              playtest,
              repairPrompt: buildAISelfRepairPrompt({
                diagnostics,
                scriptErrors: playtest.scriptErrors,
                runtimeIssues: playtest.issues,
                assertionResults: playtest.assertionResults,
                autoFixSummary,
                currentSummary: getSceneSummary(engine.scene),
              }),
            };
          }
        }
        return { ok: true, payload: effectivePayload, diagnostics, playtest };
      },
    });

    if (!repairResult.ok || !repairResult.payload) {
      setStatusKind('warn');
      setStatusMsg(
        `👁️ 視覚チェックで課題を検出（${inspection.score}点）しましたが自動修復はスキップしました: ${repairResult.error ?? ''}`
      );
      return inspection;
    }

    if (repairResult.rawText) {
      setRawPaste(repairResult.rawText);
    }
    const applied = await applyValidatedPayload(engine, repairResult.payload, {
      prefixMsg: `👁️ 視覚エラー（${inspection.score}点→修復済）を自動修復！`,
      userPrompt: '👁️ 視覚チェック自動修復',
      mode: 'remix',
      attempts: repairResult.attempts,
      playtest: repairResult.playtest,
      rawJson: repairResult.rawText,
      recordTurn: true,
    });

    if (applied.ok) {
      setStreamStats(null);
      setByokProgress('📸 修復後のビューポートを再チェック中...');
      const afterShot = await captureSceneScreenshot(engine);
      if (afterShot) {
        const recheck = await inspectViewportScreenshotWithByok({
          config: byokConfig,
          screenshotDataUrl: afterShot,
          sceneSummary: JSON.stringify(getSceneSummary(engine.scene)),
          goalJa: opts.goalJa,
          signal: opts.signal,
        });
        setLastVisualInspection(recheck);
        attachVisualInspectionToTurn(applied.turnId ?? opts.attachToTurnId, recheck);
        setStatusKind(recheck.ok ? 'ok' : 'warn');
        setStatusMsg(
          `👁️ 視覚チェック自動修復完了（${inspection.score}点 → ${recheck.score}点）: ${recheck.summaryJa}`
        );
        return recheck;
      }
    }
    return inspection;
  };

  const handleManualVisualInspect = async (autoRepair: boolean): Promise<void> => {
    if (!isByokReady(byokConfig)) {
      setByokExpanded(true);
      setStatusKind('warn');
      setStatusMsg(
        '🔑 視覚チェックを使うには、上の「BYOK 直接生成設定」で API キーまたは互換エンドポイントを設定してください。'
      );
      return;
    }
    const engine = engineRef.current;
    if (!engine) {
      setStatusKind('error');
      setStatusMsg('エンジン初期化中です。少し待ってからお試しください。');
      return;
    }
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setBusy(true);
    setStatusKind('idle');
    setStreamStats(null);
    setByokProgress('📸 現在の 3D ビューポートを撮影して AI 視覚チェック中...');
    try {
      const res = await runVisualCheckAndOptionalRepair(engine, {
        goalJa: ideaJa,
        autoRepair,
        signal: controller.signal,
      });
      if (!res) {
        setStatusKind('warn');
        setStatusMsg('ビューポート画像のキャプチャに失敗しました（3D 画面表示後に再度お試しください）。');
      }
    } catch (err) {
      if (
        (err instanceof DOMException && err.name === 'AbortError') ||
        (err instanceof Error && err.name === 'AbortError')
      ) {
        setStatusKind('warn');
        setStatusMsg('⏹ 視覚チェックを中止しました。');
      } else {
        setStatusKind('error');
        setStatusMsg(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setByokProgress(null);
      setStreamStats(null);
      setBusy(false);
    }
  };

  const handleDirectByokRun = async (options?: {
    overridePrompt?: string;
    followUpGoal?: string;
    forceMode?: AIBuilderMode;
    forceAutoApply?: boolean;
  }): Promise<void> => {
    if (!isByokReady(byokConfig)) {
      setByokExpanded(true);
      setStatusKind('warn');
      setStatusMsg(
        '🔑 直接生成を使うには、上の「BYOK 直接生成設定」で API キー（または Ollama 互換エンドポイント）を設定してください。'
      );
      return;
    }

    const engine = engineRef.current;
    const activeMode: AIBuilderMode = options?.forceMode ?? builderMode;
    const displayGoal = options?.followUpGoal ?? ideaJa;

    if (
      !options?.overridePrompt &&
      activeMode === 'scoped_remix' &&
      scopedTargets.targetEntities.length === 0
    ) {
      setStatusKind('error');
      setStatusMsg('選択エンティティ限定モードでは、対象エンティティを 1 つ以上選択してください。');
      return;
    }

    const conversationHistory =
      options?.followUpGoal && chatTurns.length > 0
        ? buildCompactConversationHistory(chatTurns)
        : undefined;

    const enablePlaytest = byokConfig.enableRuntimePlaytest !== false;
    const playtestFrames = clampPlaytestFrames(byokConfig.playtestFrames);

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setBusy(true);
    setStatusKind('idle');
    setLastScopedViolations(null);
    setLastBlueprint(null);
    setStreamStats(null);
    setByokProgress('🤖 AI 直接生成を開始します...');
    setStatusMsg(
      enablePlaytest
        ? `BYOK 直接生成＋AST検証＋${playtestFrames}f実動作プレイテスト自動修復ループを実行中...`
        : 'BYOK 直接生成と Pyodide AST 自動検証・修復ループを実行中...'
    );

    try {
      let architectBlueprint: AIGameBlueprint | null = null;
      const shouldRunArchitect =
        activeMode === 'new' &&
        !options?.overridePrompt &&
        byokConfig.enableTwoStageArchitect !== false;

      if (shouldRunArchitect) {
        const detectedGenre = detectGameGenre(displayGoal);
        setByokProgress('📐 Stage 1/2: 設計ブループリントを立案中...');
        try {
          const rawArch = await callByokProvider(
            byokConfig,
            buildArchitectPrompt(displayGoal, detectedGenre),
            {
              enforceJson: true,
              maxOutputTokens: 1200,
              signal: controller.signal,
            }
          );
          const parsedBp = parseArchitectBlueprint(rawArch, detectedGenre);
          if (parsedBp) {
            architectBlueprint = parsedBp;
            setLastBlueprint(parsedBp);
          }
        } catch (archErr) {
          if (
            (archErr instanceof DOMException && archErr.name === 'AbortError') ||
            (archErr instanceof Error && archErr.name === 'AbortError')
          ) {
            throw archErr;
          }
          // Architect stage is best-effort; gracefully fall back to Stage 2 Builder.
          architectBlueprint = null;
        }
        setByokProgress('🛠️ Stage 2/2: 設計ブループリントに沿ってシーンを構築中...');
      }

      const stage2Prompt =
        options?.overridePrompt ??
        buildCurrentPrompt(
          displayGoal,
          activeMode,
          byokConfig.enforceJson !== false,
          architectBlueprint
        );

      const result = await runByokGenerateWithSelfRepair<ParsedAIPayload>({
        config: byokConfig,
        initialPrompt: stage2Prompt,
        conversationHistory,
        signal: controller.signal,
        onProgress: (msg) => {
          setStreamStats(null);
          setByokProgress(msg);
        },
        onStreamProgress: (stats) => {
          setStreamStats(stats);
        },
        validateCandidate: async (rawText) => {
          const extracted = extractAIJsonPayload(rawText);
          if (!extracted.ok) {
            return {
              ok: false,
              error: extracted.error,
              repairPrompt:
                '前回の出力から有効な JSON を抽出できませんでした。説明文を省き、`SceneJSON (version: 2)` または `{ "ops": [...] }` の有効な JSON オブジェクトのみを出力してください。',
            };
          }

          const currentSummary = engine ? getSceneSummary(engine.scene) : undefined;
          const scopedIds =
            activeMode === 'scoped_remix' ? scopedTargets.allowedEntityIds : undefined;

          if (activeMode === 'scoped_remix') {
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

          let candidateScene: SceneJSON | null = null;
          let diagnostics: SceneDiagnosticsResult | undefined;
          let effectivePayload: ParsedAIPayload = extracted.payload;
          let autoFixSummary: string | undefined;

          if (extracted.payload.kind === 'scene') {
            const autoFix = autoFixSceneIssues(extracted.payload.scene);
            if (autoFix.fixed) {
              autoFixSummary = autoFix.changes.map((c) => `- ${c.summaryJa}`).join('\n');
              effectivePayload = { ...extracted.payload, scene: autoFix.scene };
              setByokProgress(
                `🛠️ 決定論的オートフィクス ${autoFix.changes.length}件を自動適用して検証中...`
              );
            }
            candidateScene = autoFix.scene;
            diagnostics = await diagnoseSceneAsync(candidateScene, { checkPythonSafety: true });
            if (!diagnostics.valid) {
              return {
                ok: false,
                error: `スキーマ/安全検証エラー ${diagnostics.errors.length} 件`,
                diagnostics,
                repairPrompt: buildAISelfRepairPrompt({
                  diagnostics,
                  autoFixSummary,
                  currentSummary,
                }),
              };
            }
          } else if (engine) {
            const pyFixLogs: string[] = [];
            const fixedOps = extracted.payload.ops.map((op) => {
              if (
                (op.op === 'set_script' || op.op === 'set_entity_script') &&
                typeof op.code === 'string'
              ) {
                const pyFix = autoFixPythonApiCode(op.code);
                if (pyFix.changed) {
                  for (const ch of pyFix.changes) {
                    pyFixLogs.push(`- Python "${ch.from}" → "${ch.to}" (${ch.count}箇所)`);
                  }
                  return { ...op, code: pyFix.code };
                }
              }
              return op;
            });
            if (pyFixLogs.length > 0) {
              autoFixSummary = pyFixLogs.join('\n');
              setByokProgress(
                `🛠️ Python camelCase API ${pyFixLogs.length}件を自動修正して検証中...`
              );
            }
            effectivePayload = { ...extracted.payload, ops: fixedOps };
            const previewRes = previewBatchOpsOnScene(engine.scene.toJSON(), fixedOps, {
              resolveAsset: (assetId, x, y, z) =>
                getAssetById(assetId)?.buildEntities(x, y, z) ?? null,
            });
            if (!previewRes.ok) {
              return {
                ok: false,
                error: previewRes.error,
                repairPrompt: `前回のバッチパッチは仮適用エラーで失敗しました: ${previewRes.error}\n修正した \`{ "ops": [...] }\` の JSON オブジェクトのみを出力してください。`,
              };
            }
            candidateScene = previewRes.previewScene;
            diagnostics = await diagnoseSceneAsync(candidateScene, { checkPythonSafety: true });
            if (!diagnostics.valid) {
              return {
                ok: false,
                error: `バッチ適用後の検証エラー ${diagnostics.errors.length} 件`,
                diagnostics,
                repairPrompt: buildAISelfRepairPrompt({
                  diagnostics,
                  autoFixSummary,
                  scopedTargetIds: scopedIds,
                  allowSpawn: activeMode === 'scoped_remix' ? scopedAllowSpawn : undefined,
                  currentSummary,
                }),
              };
            }
          }

          // 項目1: 裏での 60〜180 フレーム自動プレイ検証ゲート（Goal Contract playtestPlan 対応）
          let playtest: RuntimePlaytestResult | undefined;
          if (enablePlaytest && candidateScene) {
            playtest = await verifySceneRuntimePlaytest(candidateScene, {
              frames: playtestFrames,
              playtestPlan: effectivePayload.playtestPlan,
            });
            if (!playtest.ok) {
              return {
                ok: false,
                error: playtest.summaryJa,
                diagnostics,
                playtest,
                repairPrompt: buildAISelfRepairPrompt({
                  diagnostics,
                  scriptErrors: playtest.scriptErrors,
                  runtimeIssues: playtest.issues,
                  assertionResults: playtest.assertionResults,
                  autoFixSummary,
                  scopedTargetIds: scopedIds,
                  allowSpawn: activeMode === 'scoped_remix' ? scopedAllowSpawn : undefined,
                  currentSummary,
                }),
              };
            }
          }

          return { ok: true, payload: effectivePayload, diagnostics, playtest };
        },
      });

      if (result.rawText) {
        setRawPaste(result.rawText);
      }
      setLastDiagnostics(result.diagnostics ?? null);
      setLastPlaytest(result.playtest ?? null);
      setLastScopedViolations(result.scopedViolations ?? null);

      if (!result.ok || !result.payload) {
        const errText = result.error ?? 'AI 直接生成に失敗しました。';
        setStatusKind('error');
        setStatusMsg(errText);
        appendChatTurn({
          userPrompt: displayGoal,
          mode: activeMode,
          status: 'error',
          attempts: result.attempts,
          summaryJa: '検証・自動修復に失敗',
          playtest: result.playtest,
          rawJson: result.rawText || undefined,
          error: errText,
        });
        return;
      }

      if (engine) {
        const previewDiff = computePreApplyDiff(engine, result.payload);
        if (previewDiff.ok) {
          setLastDiff(previewDiff.diff);
          setDiffMode('preview');
        }
        const shouldAutoApply = options?.forceAutoApply ?? byokAutoApply;
        if (shouldAutoApply) {
          const playBadge = result.playtest
            ? `（▶ ${result.playtest.framesRun}f実動作合格）`
            : '';
          const applied = await applyValidatedPayload(engine, result.payload, {
            prefixMsg: `✅ ${result.attempts} 回目で合格${playBadge}！`,
            userPrompt: displayGoal,
            mode: activeMode,
            attempts: result.attempts,
            playtest: result.playtest,
            rawJson: result.rawText,
            recordTurn: true,
          });
          // 項目4: 生成後にビューポートのスクリーンショットを AI 視覚チェック＆自動修復
          if (applied.ok && byokConfig.enableVisualInspect !== false) {
            try {
              await runVisualCheckAndOptionalRepair(engine, {
                goalJa: displayGoal,
                autoRepair: byokConfig.maxRepairAttempts > 0,
                signal: controller.signal,
                attachToTurnId: applied.turnId,
              });
            } catch (visErr) {
              if (
                (visErr instanceof DOMException && visErr.name === 'AbortError') ||
                (visErr instanceof Error && visErr.name === 'AbortError')
              ) {
                throw visErr;
              }
              // 視覚チェック失敗はシーン適用成功を壊さず警告表示にとどめる
              setStatusKind('warn');
              setStatusMsg(
                `✅ シーン反映済み（視覚チェックはスキップ: ${visErr instanceof Error ? visErr.message : String(visErr)}）`
              );
            }
          }
          return;
        }

        appendChatTurn({
          userPrompt: displayGoal,
          mode: activeMode,
          status: 'preview',
          attempts: result.attempts,
          summaryJa: result.playtest?.summaryJa ?? `${result.attempts} 回目で検証合格（未反映）`,
          diff: previewDiff.ok ? previewDiff.diff : undefined,
          playtest: result.playtest,
          rawJson: result.rawText,
        });
      }

      const diagCount =
        (result.diagnostics?.diagnostics.length ?? 0) + (result.diagnostics?.warnings.length ?? 0);
      setStatusKind(diagCount > 0 ? 'warn' : 'ok');
      setStatusMsg(
        `✅ ${result.attempts} 回目で全検証${
          result.playtest ? `（${result.playtest.framesRun}f実動作テスト含む）` : ''
        }を通過しました！${
          diagCount > 0 ? `（改善提案 ${diagCount} 件）` : ''
        }下の Diff を確認して「反映」を押してください。`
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
      setStreamStats(null);
      setBusy(false);
    }
  };

  const handleSendChatFollowUp = (instructionJa: string): void => {
    const followMode: AIBuilderMode =
      builderMode === 'scoped_remix' && scopedTargets.allowedEntityIds.length > 0
        ? 'scoped_remix'
        : 'remix';
    if (builderMode === 'new') {
      setBuilderMode('remix');
    }
    void handleDirectByokRun({
      followUpGoal: instructionJa,
      forceMode: followMode,
      forceAutoApply: byokAutoApply,
    });
  };

  const handleApplyTurnPreview = async (turn: AIChatTurn): Promise<void> => {
    const engine = engineRef.current;
    if (!engine || !turn.rawJson) return;
    const extracted = extractAIJsonPayload(turn.rawJson);
    if (!extracted.ok) {
      setStatusKind('error');
      setStatusMsg(extracted.error);
      return;
    }
    setBusy(true);
    try {
      const applied = await applyValidatedPayload(engine, extracted.payload, {
        userPrompt: turn.userPrompt,
        mode: turn.mode,
        attempts: turn.attempts,
        playtest: turn.playtest,
        rawJson: turn.rawJson,
        recordTurn: false,
      });
      if (applied.ok) {
        setChatTurns((prev) =>
          prev.map((t) =>
            t.id === turn.id
              ? {
                  ...t,
                  status: 'applied',
                  diff: applied.diff ?? t.diff,
                  beforeScene: applied.beforeScene,
                  afterScene: applied.afterScene,
                }
              : t
          )
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreBeforeTurn = (turn: AIChatTurn): void => {
    const engine = engineRef.current;
    if (!engine || !turn.beforeScene) return;
    if (engine.getSnapshot().mode === 'play') {
      engine.stopPlay();
    }
    engine.importSceneJSON(JSON.stringify(turn.beforeScene));
    setStatusKind('ok');
    setStatusMsg(`↩ ターン #${turn.turnNumber}（「${turn.userPrompt.slice(0, 28)}」）の適用前の状態へ戻しました。`);
  };

  const handleCopyRepairPrompt = (): void => {
    const engine = engineRef.current;
    const repair = buildAISelfRepairPrompt({
      diagnostics: lastDiagnostics ?? undefined,
      scriptErrors: lastPlaytest?.scriptErrors,
      runtimeIssues: lastPlaytest?.issues,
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

  const isRemixMode = builderMode === 'remix' || builderMode === 'scoped_remix';

  return (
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

      {/* Error Repair Banner */}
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
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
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
                void handleDirectByokRun({
                  overridePrompt: buildRepairPromptFromPending(pendingRepairContext),
                  followUpGoal: `エラー修復: ${pendingRepairContext.entityName}`,
                })
              }
              style={actionBtn('linear-gradient(135deg, #7c3aed, #0284c7)', '#a78bfa', '#ffffff')}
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
            ① AI へ渡すプロンプトを作成（直接生成 / コピー両対応）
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

        {/* Token & Cost estimator + Compact Spec toggle */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            marginTop: 7,
            padding: '6px 9px',
            borderRadius: 8,
            background: 'rgba(2, 6, 23, 0.65)',
            border: '1px solid rgba(148, 163, 184, 0.16)',
            fontSize: 11,
            color: '#cbd5e1',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
            <span style={{ color: '#7dd3fc', fontWeight: 700 }}>
              📊 送信見積り: {promptPreviewMetrics.estimate.summaryJa}
            </span>
            {promptPreviewMetrics.savedPercent > 0 && (
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  padding: '1px 6px',
                  borderRadius: 999,
                  background: 'rgba(16, 185, 129, 0.2)',
                  color: '#6ee7b7',
                }}
              >
                仕様抜粋で -{promptPreviewMetrics.savedPercent}% 軽量化
              </span>
            )}
          </div>
          {isRemixMode && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer', color: '#a7f3d0' }}>
              <input
                type="checkbox"
                checked={compactRemixSpec}
                onChange={(e) => setCompactRemixSpec(e.target.checked)}
              />
              改造モードで関連仕様だけを抜粋（軽量・高速）
            </label>
          )}
        </div>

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
                style={actionBtn('linear-gradient(135deg, #7c3aed, #0284c7)', '#a78bfa')}
              >
                ✨ AI で直接生成（実動作テスト＋自動修復）
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => handleCopyBuilderPrompt()}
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
        {lastBlueprint && (
          <div
            data-testid="ai-architect-blueprint-card"
            style={{
              marginTop: 8,
              padding: '9px 11px',
              borderRadius: 9,
              border: '1px solid rgba(56, 189, 248, 0.45)',
              background: 'rgba(12, 74, 110, 0.25)',
              fontSize: 11.5,
              color: '#e0f2fe',
              display: 'flex',
              flexDirection: 'column',
              gap: 5,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
              <strong style={{ color: '#7dd3fc' }}>
                📐 設計ブループリント: {lastBlueprint.titleJa}
              </strong>
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  padding: '1px 7px',
                  borderRadius: 999,
                  background: 'rgba(56, 189, 248, 0.2)',
                  border: '1px solid rgba(125, 211, 252, 0.45)',
                  color: '#bae6fd',
                }}
              >
                {getGenreGoldenGuide(lastBlueprint.genre).labelJa}
              </span>
            </div>
            <div style={{ fontSize: 11, color: '#cbd5e1' }}>
              クリア条件: {lastBlueprint.winConditionJa}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
              {lastBlueprint.recommendedPresets.map((p) => (
                <span
                  key={p}
                  style={{
                    fontSize: 10,
                    padding: '1px 6px',
                    borderRadius: 999,
                    background: 'rgba(15, 23, 42, 0.8)',
                    border: '1px solid rgba(148, 163, 184, 0.35)',
                    color: '#e2e8f0',
                  }}
                >
                  {p}
                </span>
              ))}
              {lastBlueprint.dialogueBeats.length > 0 && (
                <span style={{ fontSize: 10, color: '#fde68a', marginLeft: 4 }}>
                  💬 会話 {lastBlueprint.dialogueBeats.length}件
                </span>
              )}
              {lastBlueprint.achievements.length > 0 && (
                <span style={{ fontSize: 10, color: '#86efac', marginLeft: 4 }}>
                  🏆 実績 {lastBlueprint.achievements.length}件
                </span>
              )}
            </div>
          </div>
        )}
        {byokProgress && (
          <div
            role="status"
            aria-live="polite"
            style={{
              marginTop: 8,
              padding: '8px 10px',
              borderRadius: 8,
              border: '1px solid rgba(167, 139, 250, 0.55)',
              background: 'rgba(76, 29, 149, 0.35)',
              fontSize: 11.5,
              color: '#ede9fe',
              fontWeight: 600,
              display: 'flex',
              flexDirection: 'column',
              gap: 5,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <span>{byokProgress}</span>
              {streamStats && (
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 700,
                    padding: '1px 7px',
                    borderRadius: 999,
                    background: 'rgba(14, 165, 233, 0.25)',
                    border: '1px solid rgba(56, 189, 248, 0.5)',
                    color: '#7dd3fc',
                  }}
                >
                  ⚡ 受信中: {streamStats.charsReceived.toLocaleString()} 文字（
                  {(streamStats.elapsedMs / 1000).toFixed(1)}秒 / {streamStats.chunksReceived}チャンク）
                </span>
              )}
            </div>
            {streamStats && streamStats.previewTail && (
              <div
                style={{
                  fontSize: 10.5,
                  fontWeight: 400,
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                  color: '#bae6fd',
                  background: 'rgba(2, 6, 23, 0.72)',
                  border: '1px solid rgba(56, 189, 248, 0.28)',
                  borderRadius: 6,
                  padding: '5px 7px',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {streamStats.previewTail}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Multi-turn Chat Timeline with Per-Turn Diff & Undo */}
      <AIChatTimeline
        turns={chatTurns}
        busy={busy}
        byokReady={isByokReady(byokConfig)}
        isMobile={isMobile}
        onSendFollowUp={handleSendChatFollowUp}
        onCopyFollowUpPrompt={(instruction) => {
          const followMode: AIBuilderMode =
            builderMode === 'scoped_remix' && scopedTargets.allowedEntityIds.length > 0
              ? 'scoped_remix'
              : 'remix';
          handleCopyBuilderPrompt(instruction, followMode);
        }}
        onApplyTurnPreview={(turn) => void handleApplyTurnPreview(turn)}
        onRestoreBeforeTurn={handleRestoreBeforeTurn}
        onClearHistory={() => {
          setChatTurns([]);
          nextTurnNumRef.current = 1;
          setStatusKind('idle');
          setStatusMsg('🆕 会話履歴をリセットしました。');
        }}
      />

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
          rows={isMobile ? 5 : 7}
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 9 }}>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleValidateOnly()}
            style={actionBtn('rgba(30, 41, 59, 0.9)', '#64748b')}
          >
            🔍 検証・実動作テスト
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
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleManualVisualInspect(true)}
            style={actionBtn('rgba(6, 78, 59, 0.85)', '#34d399', '#d1fae5')}
          >
            📸 画面を視覚チェック＆修復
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
              {onOpenScriptBlankDrill && (() => {
                const entities = engineRef.current?.getSnapshot().entities ?? [];
                const preferredIds = new Set<string>([
                  ...(lastDiff?.updatedEntities.map((e) => e.id) ?? []),
                  ...(lastDiff?.addedEntities.map((e) => e.id) ?? []),
                ]);
                const target =
                  entities.find((e) => preferredIds.has(e.id) && Boolean(e.components.script)) ??
                  entities.find((e) => Boolean(e.components.script));
                if (!target) return null;
                return (
                  <button
                    type="button"
                    onClick={() => onOpenScriptBlankDrill(target.id)}
                    style={actionBtn('#5b21b6', '#a78bfa', '#f5f3ff')}
                  >
                    📝 穴埋め問題で学ぶ
                  </button>
                );
              })()}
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
        {appliedOnce && lastDiff && lastDiff.explanationsJa.length > 0 && (() => {
          const entities = engineRef.current?.getSnapshot().entities ?? [];
          const preferredIds = new Set<string>([
            ...lastDiff.updatedEntities.map((e) => e.id),
            ...lastDiff.addedEntities.map((e) => e.id),
          ]);
          const drillTarget =
            entities.find((e) => preferredIds.has(e.id) && Boolean(e.components.script)) ??
            entities.find((e) => Boolean(e.components.script));
          return (
            <div
              style={{
                marginTop: 8,
                padding: '9px 11px',
                borderRadius: 10,
                border: '1px solid rgba(167, 139, 250, 0.45)',
                background: 'linear-gradient(135deg, rgba(76, 29, 149, 0.25), rgba(14, 116, 144, 0.18))',
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 700, color: '#ddd6fe' }}>
                💡 AIが作ったポイント（日本語解説）
              </div>
              {lastDiff.explanationsJa.slice(0, 3).map((line, idx) => (
                <div key={`learn-exp-${idx}`} style={{ fontSize: 11.5, color: '#e2e8f0', lineHeight: 1.4 }}>
                  ・{line}
                </div>
              ))}
              {onOpenScriptBlankDrill && drillTarget && (
                <button
                  type="button"
                  onClick={() => onOpenScriptBlankDrill(drillTarget.id)}
                  style={{
                    ...actionBtn('#6d28d9', '#c4b5fd', '#ffffff'),
                    alignSelf: 'flex-start',
                    marginTop: 3,
                  }}
                >
                  📝 「{drillTarget.name}」のスクリプトを穴埋め問題にして挑戦
                </button>
              )}
            </div>
          );
        })()}
      </div>

      {/* Status / Visual QA / Playtest / Diagnostics / Diff */}
      {(statusMsg ||
        lastVisualInspection ||
        lastPlaytest ||
        lastDiagnostics ||
        lastScopedViolations ||
        lastDiff) && (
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
                  lastVisualInspection ||
                  lastPlaytest ||
                  lastDiagnostics ||
                  lastScopedViolations ||
                  lastDiff
                    ? 8
                    : 0,
              }}
            >
              {statusMsg}
            </div>
          )}

          {lastVisualInspection && (
            <div
              style={{
                marginBottom: 8,
                padding: '8px 10px',
                borderRadius: 9,
                border: `1px solid ${
                  lastVisualInspection.ok
                    ? 'rgba(52, 211, 153, 0.45)'
                    : 'rgba(245, 158, 11, 0.55)'
                }`,
                background: lastVisualInspection.ok
                  ? 'rgba(6, 78, 59, 0.28)'
                  : 'rgba(120, 53, 15, 0.28)',
                display: 'flex',
                gap: 10,
                flexWrap: 'wrap',
                alignItems: 'flex-start',
              }}
            >
              {lastVisualInspection.screenshotDataUrl && (
                <img
                  src={lastVisualInspection.screenshotDataUrl}
                  alt="AI 視覚チェック対象ビューポート"
                  style={{
                    width: isMobile ? 120 : 176,
                    height: isMobile ? 76 : 108,
                    objectFit: 'cover',
                    borderRadius: 7,
                    border: '1px solid rgba(148, 163, 184, 0.35)',
                    flexShrink: 0,
                  }}
                />
              )}
              <div style={{ flex: '1 1 220px', display: 'flex', flexDirection: 'column', gap: 5 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                  <span
                    style={{
                      fontSize: 11.5,
                      fontWeight: 700,
                      color: lastVisualInspection.ok ? '#6ee7b7' : '#fde68a',
                    }}
                  >
                    👁️ AI 視覚チェック結果（{lastVisualInspection.score}点 / 100点）
                  </span>
                  {lastVisualInspection.providerLabel && (
                    <span
                      style={{
                        fontSize: 10,
                        padding: '1px 6px',
                        borderRadius: 999,
                        background: 'rgba(15, 23, 42, 0.7)',
                        border: '1px solid #334155',
                        color: '#cbd5e1',
                      }}
                    >
                      {lastVisualInspection.providerLabel}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 11.5, color: '#e2e8f0', lineHeight: 1.4 }}>
                  {lastVisualInspection.summaryJa}
                </div>
                {lastVisualInspection.issues.map((issue, idx) => (
                  <div
                    key={`vis-${idx}`}
                    style={{
                      fontSize: 11,
                      color: issue.severity === 'error' ? '#fca5a5' : '#fde68a',
                      lineHeight: 1.4,
                    }}
                  >
                    {issue.severity === 'error' ? '❌' : '⚠️'} [
                    {VISUAL_CATEGORY_LABEL_JA[issue.category] ?? issue.category}
                    {issue.entityHint ? ` / ${issue.entityHint}` : ''}] {issue.messageJa}
                    {issue.suggestedFixJa ? ` → ${issue.suggestedFixJa}` : ''}
                  </div>
                ))}
                {(!lastVisualInspection.ok || lastVisualInspection.issues.length > 0) && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleManualVisualInspect(true)}
                      style={actionBtn('linear-gradient(135deg, #059669, #0284c7)', '#34d399')}
                    >
                      🩹 視覚エラーを AI 自動修復
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {lastPlaytest && (
            <div
              style={{
                marginBottom: 8,
                padding: '7px 9px',
                borderRadius: 8,
                border: `1px solid ${lastPlaytest.ok ? 'rgba(168, 85, 247, 0.45)' : 'rgba(248, 113, 113, 0.5)'}`,
                background: lastPlaytest.ok ? 'rgba(76, 29, 149, 0.25)' : 'rgba(127, 29, 29, 0.3)',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              <div style={{ fontSize: 11.5, fontWeight: 700, color: lastPlaytest.ok ? '#d8b4fe' : '#fca5a5' }}>
                🎮 自動プレイテスト結果: {lastPlaytest.summaryJa}
              </div>
              {lastPlaytest.issues.map((issue, idx) => (
                <div
                  key={`pt-${idx}`}
                  style={{
                    fontSize: 11,
                    color: issue.severity === 'error' ? '#fca5a5' : '#fde68a',
                  }}
                >
                  {issue.severity === 'error' ? '❌' : '⚠️'} [{issue.code}] {issue.message}
                </div>
              ))}
              {!lastPlaytest.ok && (
                <div style={{ marginTop: 3 }}>
                  <button
                    type="button"
                    onClick={handleCopyRepairPrompt}
                    style={actionBtn('rgba(124, 45, 18, 0.8)', '#fb923c', '#ffedd5')}
                  >
                    📋 実動作エラー修復プロンプトをコピー
                  </button>
                </div>
              )}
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

          {lastDiagnostics &&
            (lastDiagnostics.errors.length > 0 ||
              lastDiagnostics.warnings.length > 0 ||
              lastDiagnostics.diagnostics.length > 0) && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 8 }}>
                {lastDiagnostics.errors.map((err, i) => (
                  <div key={`e-${i}`} style={{ fontSize: 11.5, color: '#fca5a5' }}>
                    ❌ [{err.code}] {err.path}
                    {err.line ? ` (L${err.line})` : ''}: {err.message}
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
  );
};
