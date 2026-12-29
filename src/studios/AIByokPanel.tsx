import React, { useState } from 'react';
import {
  AI_BYOK_PROVIDERS,
  AI_BYOK_PROVIDER_ORDER,
  clampPlaytestFrames,
  clearByokApiKey,
  isByokReady,
  isReasoningModel,
  saveByokConfig,
  testByokConnection,
  type AIByokConfig,
  type AIByokProvider,
  type ByokConnectionTestResult,
} from '../utils/aiByokClient';

export interface AIByokPanelProps {
  config: AIByokConfig;
  expanded: boolean;
  autoApply: boolean;
  busy: boolean;
  isMobile: boolean;
  onToggleExpanded: () => void;
  onChangeConfig: (next: AIByokConfig) => void;
  onChangeAutoApply: (autoApply: boolean) => void;
}

export const AIByokPanel: React.FC<AIByokPanelProps> = ({
  config,
  expanded,
  autoApply,
  busy,
  isMobile,
  onToggleExpanded,
  onChangeConfig,
  onChangeAutoApply,
}) => {
  const meta = AI_BYOK_PROVIDERS[config.provider];
  const ready = isByokReady(config);
  const enforceJson = config.enforceJson !== false;
  const enablePlaytest = config.enableRuntimePlaytest !== false;
  const enableStreaming = config.enableStreaming !== false;
  const enableVisualInspect = config.enableVisualInspect !== false;
  const enableTwoStageArchitect = config.enableTwoStageArchitect !== false;
  const playtestFrames = clampPlaytestFrames(config.playtestFrames);

  const [testingConn, setTestingConn] = useState(false);
  const [connResult, setConnResult] = useState<ByokConnectionTestResult | null>(null);

  const updateConfig = (patch: Partial<AIByokConfig>): void => {
    const next: AIByokConfig = { ...config, ...patch };
    saveByokConfig(next);
    onChangeConfig(next);
    setConnResult(null);
  };

  const handleSelectProvider = (provider: AIByokProvider): void => {
    const nextMeta = AI_BYOK_PROVIDERS[provider];
    updateConfig({
      provider,
      model: nextMeta.defaultModel,
      customBaseUrl: nextMeta.defaultBaseUrl ?? '',
    });
  };

  const handleClearKey = (): void => {
    clearByokApiKey();
    updateConfig({ apiKey: '' });
  };

  const handleTestConnection = async (): Promise<void> => {
    setTestingConn(true);
    setConnResult(null);
    try {
      const res = await testByokConnection(config);
      setConnResult(res);
    } finally {
      setTestingConn(false);
    }
  };

  return (
    <div
      style={{
        background: 'rgba(15, 23, 42, 0.78)',
        border: `1px solid ${ready ? 'rgba(52, 211, 153, 0.4)' : 'rgba(148, 163, 184, 0.25)'}`,
        borderRadius: 12,
        padding: isMobile ? 10 : 12,
      }}
    >
      <button
        type="button"
        onClick={onToggleExpanded}
        aria-expanded={expanded}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          background: 'transparent',
          border: 'none',
          color: '#f8fafc',
          padding: 0,
          cursor: 'pointer',
          textAlign: 'left',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: '#c4b5fd' }}>
            🔑 BYOK 直接生成設定（APIキー持参 / 接続テスト / 自動プレイ修復）
          </span>
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 700,
              padding: '1px 7px',
              borderRadius: 999,
              background: ready ? 'rgba(16, 185, 129, 0.2)' : 'rgba(51, 65, 85, 0.7)',
              border: `1px solid ${ready ? 'rgba(52, 211, 153, 0.45)' : '#475569'}`,
              color: ready ? '#6ee7b7' : '#cbd5e1',
            }}
          >
            {ready ? `準備完了: ${meta.shortLabel} / ${config.model}` : '未設定（コピー運用も可）'}
          </span>
          {ready && enforceJson && (
            <span
              style={{
                fontSize: 10,
                fontWeight: 700,
                padding: '1px 6px',
                borderRadius: 999,
                background: 'rgba(56, 189, 248, 0.16)',
                border: '1px solid rgba(56, 189, 248, 0.35)',
                color: '#7dd3fc',
              }}
            >
              JSON強制
            </span>
          )}
          {ready && enablePlaytest && (
            <span
              style={{
                fontSize: 10,
                fontWeight: 700,
                padding: '1px 6px',
                borderRadius: 999,
                background: 'rgba(168, 85, 247, 0.18)',
                border: '1px solid rgba(168, 85, 247, 0.4)',
                color: '#d8b4fe',
              }}
            >
              ▶ {playtestFrames}f自動検証
            </span>
          )}
          {ready && enableStreaming && (
            <span
              style={{
                fontSize: 10,
                fontWeight: 700,
                padding: '1px 6px',
                borderRadius: 999,
                background: 'rgba(14, 165, 233, 0.16)',
                border: '1px solid rgba(56, 189, 248, 0.35)',
                color: '#7dd3fc',
              }}
            >
              ⚡ストリーム
            </span>
          )}
          {ready && enableVisualInspect && (
            <span
              style={{
                fontSize: 10,
                fontWeight: 700,
                padding: '1px 6px',
                borderRadius: 999,
                background: 'rgba(16, 185, 129, 0.18)',
                border: '1px solid rgba(52, 211, 153, 0.4)',
                color: '#6ee7b7',
              }}
            >
              👁️視覚QA
            </span>
          )}
        </div>
        <span style={{ fontSize: 11.5, color: '#94a3b8', flexShrink: 0 }}>
          {expanded ? '▲ 閉じる' : '▼ 開く'}
        </span>
      </button>

      {expanded && (
        <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 9 }}>
          {/* Provider Buttons */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {AI_BYOK_PROVIDER_ORDER.map((pid) => {
              const p = AI_BYOK_PROVIDERS[pid];
              const active = config.provider === pid;
              return (
                <button
                  key={pid}
                  type="button"
                  disabled={busy || testingConn}
                  onClick={() => handleSelectProvider(pid)}
                  style={{
                    padding: '5px 10px',
                    borderRadius: 8,
                    border: `1px solid ${active ? '#a78bfa' : '#334155'}`,
                    background: active ? 'rgba(91, 33, 182, 0.75)' : 'rgba(2, 6, 23, 0.75)',
                    color: active ? '#f5f3ff' : '#cbd5e1',
                    fontSize: 11.5,
                    fontWeight: 700,
                    cursor: busy || testingConn ? 'wait' : 'pointer',
                  }}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          {/* Model + quick pills */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
                fontSize: 11.5,
                color: '#cbd5e1',
              }}
            >
              <span style={{ minWidth: 86, fontWeight: 700 }}>モデル名:</span>
              <input
                type="text"
                value={config.model}
                disabled={busy || testingConn}
                onChange={(e) => updateConfig({ model: e.target.value })}
                placeholder={meta.defaultModel}
                style={{
                  flex: '1 1 180px',
                  padding: '6px 9px',
                  borderRadius: 7,
                  border: '1px solid #334155',
                  background: 'rgba(2, 6, 23, 0.9)',
                  color: '#f8fafc',
                  fontSize: 11.5,
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                }}
              />
            </label>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', paddingLeft: isMobile ? 0 : 94, alignItems: 'center' }}>
              {meta.suggestedModels.map((m) => {
                const active = config.model === m;
                return (
                  <button
                    key={m}
                    type="button"
                    disabled={busy || testingConn}
                    onClick={() => updateConfig({ model: m })}
                    style={{
                      padding: '2px 8px',
                      borderRadius: 999,
                      border: `1px solid ${active ? '#38bdf8' : '#334155'}`,
                      background: active ? 'rgba(2, 132, 199, 0.3)' : 'rgba(15, 23, 42, 0.7)',
                      color: active ? '#7dd3fc' : '#94a3b8',
                      fontSize: 10.5,
                      cursor: 'pointer',
                    }}
                  >
                    {m}
                  </button>
                );
              })}
              {isReasoningModel(config.model) && (
                <span style={{ fontSize: 10, color: '#fde047' }}>
                  ※ 推論モデルのため temperature は自動省略されます
                </span>
              )}
            </div>
          </div>

          {/* API Key + Connection Test */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flex: '1 1 240px',
                fontSize: 11.5,
                color: '#cbd5e1',
              }}
            >
              <span style={{ minWidth: 86, fontWeight: 700 }}>API キー:</span>
              <input
                type="password"
                autoComplete="off"
                value={config.apiKey}
                disabled={busy || testingConn}
                onChange={(e) => updateConfig({ apiKey: e.target.value })}
                placeholder={meta.keyPlaceholder}
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: '6px 9px',
                  borderRadius: 7,
                  border: '1px solid #334155',
                  background: 'rgba(2, 6, 23, 0.9)',
                  color: '#f8fafc',
                  fontSize: 11.5,
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                }}
              />
            </label>
            <button
              type="button"
              disabled={!ready || busy || testingConn}
              onClick={() => void handleTestConnection()}
              style={{
                padding: '6px 10px',
                borderRadius: 7,
                border: `1px solid ${ready ? '#38bdf8' : '#334155'}`,
                background: ready ? 'rgba(12, 74, 110, 0.85)' : 'rgba(30, 41, 59, 0.5)',
                color: ready ? '#e0f2fe' : '#64748b',
                fontSize: 11,
                fontWeight: 700,
                cursor: !ready || busy || testingConn ? 'not-allowed' : 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {testingConn ? '⏳ 接続確認中...' : '🔌 実機接続テスト'}
            </button>
            {config.apiKey && (
              <button
                type="button"
                disabled={busy || testingConn}
                onClick={handleClearKey}
                style={{
                  padding: '6px 10px',
                  borderRadius: 7,
                  border: '1px solid rgba(248, 113, 113, 0.45)',
                  background: 'rgba(127, 29, 29, 0.45)',
                  color: '#fecaca',
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                キー消去
              </button>
            )}
          </div>

          {connResult && (
            <div
              role="status"
              style={{
                fontSize: 11,
                padding: '6px 9px',
                borderRadius: 8,
                border: `1px solid ${connResult.ok ? 'rgba(52, 211, 153, 0.5)' : 'rgba(248, 113, 113, 0.5)'}`,
                background: connResult.ok ? 'rgba(6, 78, 59, 0.38)' : 'rgba(127, 29, 29, 0.35)',
                color: connResult.ok ? '#a7f3d0' : '#fecaca',
                lineHeight: 1.4,
              }}
            >
              <div>{connResult.message}</div>
              {connResult.corsHint && (
                <div style={{ marginTop: 3, color: '#fde68a' }}>{connResult.corsHint}</div>
              )}
            </div>
          )}

          {/* Custom Endpoint for OpenAI compatible */}
          {config.provider === 'openai_compatible' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  flexWrap: 'wrap',
                  fontSize: 11.5,
                  color: '#cbd5e1',
                }}
              >
                <span style={{ minWidth: 86, fontWeight: 700 }}>エンドポイント:</span>
                <input
                  type="url"
                  value={config.customBaseUrl}
                  disabled={busy || testingConn}
                  onChange={(e) => updateConfig({ customBaseUrl: e.target.value })}
                  placeholder={meta.defaultBaseUrl}
                  style={{
                    flex: '1 1 220px',
                    padding: '6px 9px',
                    borderRadius: 7,
                    border: '1px solid #334155',
                    background: 'rgba(2, 6, 23, 0.9)',
                    color: '#f8fafc',
                    fontSize: 11.5,
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                  }}
                />
              </label>
              <div style={{ fontSize: 10.5, color: '#fde68a', paddingLeft: isMobile ? 0 : 94 }}>
                💡 ローカル Ollama をブラウザから呼ぶ場合は{' '}
                <code style={{ color: '#fef08a' }}>OLLAMA_ORIGINS=* ollama serve</code>{' '}
                で起動してから「実機接続テスト」を押してください。
              </div>
            </div>
          )}

          {/* Generation quality & safety gates */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              fontSize: 11.5,
              color: '#cbd5e1',
              paddingTop: 2,
              borderTop: '1px solid rgba(148, 163, 184, 0.14)',
            }}
          >
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={enforceJson}
                disabled={busy}
                onChange={(e) => updateConfig({ enforceJson: e.target.checked })}
              />
              JSON 出力をモデル側で強制（パース失敗を削減）
            </label>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={enablePlaytest}
                  disabled={busy}
                  onChange={(e) => updateConfig({ enableRuntimePlaytest: e.target.checked })}
                />
                生成直後に裏で実動作プレイテストして合格判定
              </label>
              {enablePlaytest && (
                <select
                  aria-label="自動プレイテストフレーム数"
                  value={playtestFrames}
                  disabled={busy}
                  onChange={(e) => updateConfig({ playtestFrames: Number(e.target.value) })}
                  style={{
                    padding: '3px 7px',
                    borderRadius: 6,
                    border: '1px solid #334155',
                    background: 'rgba(2, 6, 23, 0.9)',
                    color: '#d8b4fe',
                    fontSize: 11,
                  }}
                >
                  <option value={60}>60f (1秒・高速)</option>
                  <option value={90}>90f (1.5秒・推奨)</option>
                  <option value={120}>120f (2秒)</option>
                  <option value={180}>180f (3秒・厳密)</option>
                </select>
              )}
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={enableStreaming}
                disabled={busy}
                onChange={(e) => updateConfig({ enableStreaming: e.target.checked })}
              />
              ⚡ ストリーミング受信（生成途中の文字数・進捗をリアルタイム表示）
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={enableVisualInspect}
                disabled={busy}
                onChange={(e) => updateConfig({ enableVisualInspect: e.target.checked })}
              />
              👁️ 生成後にビューポート画像を AI 視覚チェック＆自動修復
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={enableTwoStageArchitect}
                disabled={busy}
                onChange={(e) => updateConfig({ enableTwoStageArchitect: e.target.checked })}
              />
              📐 2段階生成（設計ブループリント立案 → シーン構築）
            </label>
          </div>

          {/* Repair attempts & auto-apply */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              fontSize: 11.5,
              color: '#cbd5e1',
            }}
          >
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontWeight: 700 }}>自動修復回数:</span>
              <select
                value={config.maxRepairAttempts}
                disabled={busy}
                onChange={(e) => updateConfig({ maxRepairAttempts: Number(e.target.value) })}
                style={{
                  padding: '4px 8px',
                  borderRadius: 7,
                  border: '1px solid #334155',
                  background: 'rgba(2, 6, 23, 0.9)',
                  color: '#f8fafc',
                  fontSize: 11.5,
                }}
              >
                <option value={0}>0回（自動修復なし）</option>
                <option value={1}>最大 1 回</option>
                <option value={2}>最大 2 回（推奨）</option>
                <option value={3}>最大 3 回</option>
              </select>
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={autoApply}
                disabled={busy}
                onChange={(e) => onChangeAutoApply(e.target.checked)}
              />
              検証 OK 時に自動でシーンへ反映
            </label>
          </div>

          {/* Privacy notice */}
          <div
            style={{
              fontSize: 10.5,
              color: '#94a3b8',
              background: 'rgba(2, 6, 23, 0.6)',
              border: '1px solid rgba(148, 163, 184, 0.16)',
              borderRadius: 8,
              padding: '6px 9px',
              lineHeight: 1.4,
            }}
          >
            🔒 API キーはブラウザのタブ内 <code style={{ color: '#e2e8f0' }}>sessionStorage</code> のみ保持され、
            <code style={{ color: '#e2e8f0' }}>localStorage</code> や外部サーバーには保存されません（タブを閉じると消去されます）。
          </div>
        </div>
      )}
    </div>
  );
};
