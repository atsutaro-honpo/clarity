import React, { useEffect, useMemo, useState } from 'react';
import {
  AI_MCP_TOOL_CATALOG,
  CHARACTER_PRESETS,
  getPythonWorkerSnapshot,
  onPythonWorkerStatusChange,
  preloadPythonWorker,
  setPythonWorkerPlayMode,
  type AIBridgeStateSnapshot,
  type CharacterAppearance,
  type GameEngine,
  type PythonWorkerStateSnapshot,
} from '../engine';
import { ASSET_CATALOG } from '../games/AssetCatalog';
import {
  WORLD_BIOME_PRESETS,
  type TimeOfDayKey,
  type WorldBiomeKey,
} from '../games/WorldPresets';
import type { AIStudioLaunchIntent } from './aiStudioLaunch';
import { AIBuilderTab } from './aiStudio/AIBuilderTab';
import { AIMcpTab } from './aiStudio/AIMcpTab';
import { AISpecTab } from './aiStudio/AISpecTab';
import type { AIStudioTab } from './aiStudio/shared';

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
  onOpenScriptBlankDrill?: (entityId: string) => void;
  onPlayNow: () => void;
  onClose: () => void;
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
  onOpenScriptBlankDrill,
  onPlayNow,
  onClose,
}) => {
  const [tab, setTab] = useState<AIStudioTab>('builder');
  const [workerSnap, setWorkerSnap] = useState<PythonWorkerStateSnapshot>(() =>
    getPythonWorkerSnapshot()
  );

  useEffect(() => {
    const unsub = onPythonWorkerStatusChange((next) => setWorkerSnap(next));
    if (getPythonWorkerSnapshot().supported) {
      void preloadPythonWorker();
    }
    return () => {
      unsub();
    };
  }, []);

  useEffect(() => {
    if (launchIntent) {
      setTab('builder');
    }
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
              実動作テスト＆自動修復・継続チャット・変更ごと Diff / Undo 対応の AI ゲーム制作スタジオ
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
              Play 中の Python も Worker 分離（既定 ON・地形/スプライン対応・描画を止めない）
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
            <AIBuilderTab
              isMobile={isMobile}
              engineRef={engineRef}
              selectedEntityId={selectedEntityId}
              selectedEntityIds={selectedEntityIds}
              launchIntent={launchIntent}
              assetEntries={assetEntries}
              worldPresetEntries={worldPresetEntries}
              onPlayNow={onPlayNow}
              onOpenScriptBlankDrill={onOpenScriptBlankDrill}
            />
          )}

          {tab === 'mcp' && (
            <AIMcpTab
              isMobile={isMobile}
              aiBridgeState={aiBridgeState}
              mcpRequireConfirm={mcpRequireConfirm}
              onConnectAIBridge={onConnectAIBridge}
              onDisconnectAIBridge={onDisconnectAIBridge}
              onSetAIBridgeConfirm={onSetAIBridgeConfirm}
            />
          )}

          {tab === 'spec' && (
            <AISpecTab
              isMobile={isMobile}
              assetEntries={assetEntries}
              worldPresetEntries={worldPresetEntries}
              onSpawnPresetCharacter={onSpawnPresetCharacter}
              onLoadWorldPreset={onLoadWorldPreset}
            />
          )}
        </div>
      </div>
    </div>
  );
};
