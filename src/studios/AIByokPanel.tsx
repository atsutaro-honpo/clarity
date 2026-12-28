import React from 'react';
import {
  AI_BYOK_PROVIDERS,
  AI_BYOK_PROVIDER_ORDER,
  clearByokApiKey,
  isByokReady,
  saveByokConfig,
  type AIByokConfig,
  type AIByokProvider,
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

  const updateConfig = (patch: Partial<AIByokConfig>): void => {
    const next: AIByokConfig = { ...config, ...patch };
    saveByokConfig(next);
    onChangeConfig(next);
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
            🔑 BYOK 直接生成設定（APIキー持参 / 自動修復）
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
                  disabled={busy}
                  onClick={() => handleSelectProvider(pid)}
                  style={{
                    padding: '5px 10px',
                    borderRadius: 8,
                    border: `1px solid ${active ? '#a78bfa' : '#334155'}`,
                    background: active ? 'rgba(91, 33, 182, 0.75)' : 'rgba(2, 6, 23, 0.75)',
                    color: active ? '#f5f3ff' : '#cbd5e1',
                    fontSize: 11.5,
                    fontWeight: 700,
                    cursor: busy ? 'wait' : 'pointer',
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
                disabled={busy}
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
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', paddingLeft: isMobile ? 0 : 94 }}>
              {meta.suggestedModels.map((m) => {
                const active = config.model === m;
                return (
                  <button
                    key={m}
                    type="button"
                    disabled={busy}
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
            </div>
          </div>

          {/* API Key */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flex: '1 1 260px',
                fontSize: 11.5,
                color: '#cbd5e1',
              }}
            >
              <span style={{ minWidth: 86, fontWeight: 700 }}>API キー:</span>
              <input
                type="password"
                autoComplete="off"
                value={config.apiKey}
                disabled={busy}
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
            {config.apiKey && (
              <button
                type="button"
                disabled={busy}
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

          {/* Custom Endpoint for OpenAI compatible */}
          {config.provider === 'openai_compatible' && (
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
                disabled={busy}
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
          )}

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
