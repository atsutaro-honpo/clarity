import React, { useMemo, useState } from 'react';
import {
  AI_MCP_TOOL_CATALOG,
  CHARACTER_PRESETS,
  VISUAL_PRESET_CATALOG,
  type AIBridgeStateSnapshot,
} from '../../engine';
import { WORLD_BIOME_PRESETS } from '../../games/WorldPresets';
import {
  createActionBtnStyle,
  createCardStyle,
  readInitialMcpField,
  writeClipboardOrFallback,
} from './shared';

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

export interface AIMcpTabProps {
  isMobile: boolean;
  aiBridgeState: AIBridgeStateSnapshot;
  mcpRequireConfirm: boolean;
  onConnectAIBridge: (url: string, token: string, requireConfirm: boolean) => void;
  onDisconnectAIBridge: () => void;
  onSetAIBridgeConfirm: (requireConfirm: boolean) => void;
}

export const AIMcpTab: React.FC<AIMcpTabProps> = ({
  isMobile,
  aiBridgeState,
  mcpRequireConfirm,
  onConnectAIBridge,
  onDisconnectAIBridge,
  onSetAIBridgeConfirm,
}) => {
  const [mcpUrl, setMcpUrl] = useState(() => readInitialMcpField('url'));
  const [mcpToken, setMcpToken] = useState(() => readInitialMcpField('token'));
  const [mcpCopied, setMcpCopied] = useState<string | null>(null);

  const cardStyle = createCardStyle(isMobile);
  const actionBtn = (bg: string, border: string, color = '#ffffff') =>
    createActionBtnStyle(isMobile, false, bg, border, color);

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

  return (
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

      {/* Tools capability grid */}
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
  );
};
