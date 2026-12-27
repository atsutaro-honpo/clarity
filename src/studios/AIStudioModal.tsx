import React, { useMemo, useState } from 'react';
import {
  CHARACTER_PRESETS,
  type AIBridgeStateSnapshot,
  type BehaviorPackId,
  type CharacterAppearance,
  type GameEngine,
  type SceneDiagnosticsResult,
  type SceneDiffReport,
  type SceneJSON,
  buildAISelfRepairPrompt,
  buildWebAIBuilderPrompt,
  diagnoseScene,
  diffScenes,
  executeAIBridgeTool,
  extractAIJsonPayload,
  generateAISpecMarkdown,
  getSceneSummary,
  preloadPythonRuntime,
} from '../engine';
import { ASSET_CATALOG, getAssetById } from '../games/AssetCatalog';
import {
  TIME_OF_DAY_PRESETS,
  WORLD_BIOME_PRESETS,
  type TimeOfDayKey,
  type WorldBiomeKey,
} from '../games/WorldPresets';
import { AI_STUDIO_BLUEPRINTS, type AIStudioBlueprint } from './aiStudioPresets';

type AIStudioTab = 'builder' | 'mcp' | 'spec';

export interface AIStudioModalProps {
  isMobile: boolean;
  engineRef: React.MutableRefObject<GameEngine | null>;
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

const MCP_CAPABILITY_BADGES: ReadonlyArray<{ name: string; label: string; kind: 'read' | 'write' | 'run' }> = [
  { name: 'get_ai_spec', label: '仕様書取得', kind: 'read' },
  { name: 'list_assets', label: 'アセット検索', kind: 'read' },
  { name: 'list_character_presets', label: `${CHARACTER_PRESETS.length}キャラ一覧`, kind: 'read' },
  { name: 'get_scene_summary', label: '軽量要約', kind: 'read' },
  { name: 'validate_scene', label: 'AST・診断', kind: 'read' },
  { name: 'export_scene', label: 'JSON書出', kind: 'read' },
  { name: 'get_entity', label: '個体詳細', kind: 'read' },
  { name: 'spawn_entities', label: '一括配置', kind: 'write' },
  { name: 'update_entity', label: '個体更新', kind: 'write' },
  { name: 'delete_entity', label: '削除', kind: 'write' },
  { name: 'set_entity_script', label: 'Python書込', kind: 'write' },
  { name: 'set_variables', label: 'グローバル変数', kind: 'write' },
  { name: 'set_ui_widget', label: 'UI追加/更新', kind: 'write' },
  { name: 'delete_ui_widget', label: 'UI削除', kind: 'write' },
  { name: 'clear_scene', label: 'シーン消去', kind: 'write' },
  { name: 'load_sample', label: 'サンプル読込', kind: 'write' },
  { name: 'load_world_preset', label: '9地形読込', kind: 'write' },
  { name: 'sample_terrain_height', label: '地形標高取得', kind: 'read' },
  { name: 'scatter_on_terrain', label: '地形自動配置', kind: 'write' },
  { name: 'set_environment', label: '環境/シェーダー', kind: 'write' },
  { name: 'manage_levels', label: 'ステージ管理', kind: 'write' },
  { name: 'apply_batch', label: '一括Undo適用', kind: 'write' },
  { name: 'play_and_inspect', label: '自動プレイ検証', kind: 'run' },
  { name: 'stop_play', label: 'Play終了', kind: 'run' },
  { name: 'capture_viewport', label: '視点撮影', kind: 'run' },
  { name: 'undo_last_action', label: 'Undo', kind: 'write' },
];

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
    '夕焼けの遺跡とオアシスがあり、恐竜(trex)から逃げながらコイン5枚を集めてゴールする 3D ゲームを作って'
  );
  const [builderMode, setBuilderMode] = useState<'new' | 'remix'>('new');
  const [selectedPacks, setSelectedPacks] = useState<BehaviorPackId[]>(['core']);
  const [rawPaste, setRawPaste] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusKind, setStatusKind] = useState<'idle' | 'ok' | 'warn' | 'error'>('idle');
  const [lastDiagnostics, setLastDiagnostics] = useState<SceneDiagnosticsResult | null>(null);
  const [lastDiff, setLastDiff] = useState<SceneDiffReport | null>(null);
  const [appliedOnce, setAppliedOnce] = useState(false);

  // Local MCP state
  const [mcpUrl, setMcpUrl] = useState(() => readInitialMcpField('url'));
  const [mcpToken, setMcpToken] = useState(() => readInitialMcpField('token'));
  const [mcpCopied, setMcpCopied] = useState<string | null>(null);

  // Spec & Presets state
  const [specFullPacks, setSpecFullPacks] = useState(false);
  const [selectedTimeOfDay, setSelectedTimeOfDay] = useState<TimeOfDayKey>('day');
  const [specStatus, setSpecStatus] = useState<string | null>(null);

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

  const handleCopyBuilderPrompt = (): void => {
    const engine = engineRef.current;
    const prompt = buildWebAIBuilderPrompt({
      goalJa: ideaJa,
      mode: builderMode,
      includePacks: selectedPacks,
      includeAssets: true,
      assets: assetEntries,
      worldPresets: worldPresetEntries,
      currentSummary: builderMode === 'remix' && engine ? getSceneSummary(engine.scene) : undefined,
    });
    writeClipboardOrFallback(prompt, (ok) => {
      setStatusKind(ok ? 'ok' : 'warn');
      setStatusMsg(
        ok
          ? '📋 AI プロンプトをコピーしました！ChatGPT / Claude / Gemini へ貼り付け、返ってきた JSON を下欄へ貼ってください。'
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
    setLastDiff(null);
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
      await preloadPythonRuntime();
      if (engine.getSnapshot().mode === 'play') {
        engine.stopPlay();
      }
      const report = diagnoseScene(bp.scene, { checkPythonSafety: true });
      setLastDiagnostics(report);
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
      return;
    }

    setBusy(true);
    setStatusKind('idle');
    setStatusMsg('Python 安全検証（Pyodide AST）とスキーマ診断を実行中...');
    try {
      await preloadPythonRuntime();
      if (extracted.payload.kind === 'scene') {
        const report = diagnoseScene(extracted.payload.scene, { checkPythonSafety: true });
        setLastDiagnostics(report);
        if (!report.valid) {
          setStatusKind('error');
          setStatusMsg(`検証エラー ${report.errors.length} 件。修正依頼プロンプトをコピーして AI に修復させられます。`);
        } else if (report.diagnostics.length > 0 || report.warnings.length > 0) {
          setStatusKind('warn');
          setStatusMsg(
            `✅ AST/スキーマ検証 OK！（改善提案 ${report.diagnostics.length + report.warnings.length} 件）`
          );
        } else {
          setStatusKind('ok');
          setStatusMsg('✅ AST 安全検証・スキーマ検証・空間診断すべて問題なし！');
        }
      } else {
        setLastDiagnostics(null);
        setStatusKind('ok');
        setStatusMsg(
          `✅ バッチ操作 JSON（${extracted.payload.ops.length} 件）を検出しました。「反映」時にアトミック検証＆Undo 適用されます。`
        );
      }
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
      return;
    }

    setBusy(true);
    setStatusKind('idle');
    setStatusMsg('Pyodide 安全ゲートとシーン検証を実行中...');
    try {
      await preloadPythonRuntime();
      if (engine.getSnapshot().mode === 'play') {
        engine.stopPlay();
      }
      const beforeSnap: SceneJSON = engine.scene.toJSON();

      if (extracted.payload.kind === 'scene') {
        const report = diagnoseScene(extracted.payload.scene, { checkPythonSafety: true });
        setLastDiagnostics(report);
        if (!report.valid) {
          setStatusKind('error');
          setStatusMsg(
            `安全/スキーマエラー ${report.errors.length} 件のため反映を中止しました。下の修正依頼プロンプトを AI に渡せます。`
          );
          return;
        }
        engine.importSceneJSON(JSON.stringify(extracted.payload.scene));
        applyVisualsObj(engine, extracted.payload.visuals);
        engine.setCameraMode('3d');
        const afterSnap = engine.scene.toJSON();
        const diff = diffScenes(beforeSnap, afterSnap);
        setLastDiff(diff);
        setAppliedOnce(true);
        setStatusKind(report.diagnostics.length > 0 ? 'warn' : 'ok');
        setStatusMsg(`🚀 シーンへ反映しました！（${afterSnap.entities.length} Entity）`);
      } else {
        const res = await executeAIBridgeTool(
          engine,
          'apply_batch',
          { ops: extracted.payload.ops },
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
          return;
        }
        const afterSnap = engine.scene.toJSON();
        const diff = diffScenes(beforeSnap, afterSnap);
        const report = diagnoseScene(engine.scene, { checkPythonSafety: true });
        setLastDiagnostics(report);
        setLastDiff(diff);
        setAppliedOnce(true);
        setStatusKind('ok');
        setStatusMsg(`🚀 バッチ操作 ${extracted.payload.ops.length} 件をアトミック反映しました！`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCopyRepairPrompt = (): void => {
    const engine = engineRef.current;
    const repair = buildAISelfRepairPrompt({
      diagnostics: lastDiagnostics ?? undefined,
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
                26 MCP Tools · {CHARACTER_PRESETS.length} キャラ · 9 地形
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
                  </div>
                </div>

                <textarea
                  value={ideaJa}
                  onChange={(e) => setIdeaJa(e.target.value)}
                  rows={2}
                  placeholder="作りたいゲームや改造アイデアを日本語で入力..."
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
                  <button
                    type="button"
                    onClick={handleCopyBuilderPrompt}
                    style={actionBtn('linear-gradient(135deg, #0284c7, #4f46e5)', '#38bdf8')}
                  >
                    📋 AI プロンプトをコピー
                  </button>
                </div>
              </div>

              {/* Step 2: Paste & Apply */}
              <div style={cardStyle}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#e2e8f0', marginBottom: 6 }}>
                  ② AI の回答（JSON または Markdown <code>```json</code>）を貼り付けて反映
                </div>
                <textarea
                  value={rawPaste}
                  onChange={(e) => setRawPaste(e.target.value)}
                  rows={isMobile ? 6 : 8}
                  placeholder='{ "version": 2, "entities": [...] } または { "ops": [...] } や ```json ... ``` 付きの回答全文をそのまま貼り付け...'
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
                    🚀 検証してシーンへ反映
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
              {(statusMsg || lastDiagnostics || lastDiff) && (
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
                        marginBottom: lastDiagnostics || lastDiff ? 8 : 0,
                      }}
                    >
                      {statusMsg}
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
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#7dd3fc' }}>
                        🔍 日本語 Diff: {lastDiff.summaryJa}
                      </div>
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
                  🛠️ 利用可能な MCP ツール一覧（全 24 種）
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

              {/* 6 World Biome Presets */}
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
                    🌄 ワールド地形プリセット（6 バイオーム × 4 時間帯）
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
