import React, { useState } from 'react';
import {
  CHAT_FOLLOWUP_QUICK_CHIPS,
  createActionBtnStyle,
  createCardStyle,
  type AIChatTurn,
} from './shared';

export interface AIChatTimelineProps {
  turns: readonly AIChatTurn[];
  busy: boolean;
  byokReady: boolean;
  isMobile: boolean;
  onSendFollowUp: (instructionJa: string) => void;
  onCopyFollowUpPrompt: (instructionJa: string) => void;
  onApplyTurnPreview: (turn: AIChatTurn) => void;
  onRestoreBeforeTurn: (turn: AIChatTurn) => void;
  onClearHistory: () => void;
}

export const AIChatTimeline: React.FC<AIChatTimelineProps> = ({
  turns,
  busy,
  byokReady,
  isMobile,
  onSendFollowUp,
  onCopyFollowUpPrompt,
  onApplyTurnPreview,
  onRestoreBeforeTurn,
  onClearHistory,
}) => {
  const [followUpText, setFollowUpText] = useState('');
  const [expandedDiffIds, setExpandedDiffIds] = useState<Record<string, boolean>>({});

  const cardStyle = createCardStyle(isMobile);
  const actionBtn = (bg: string, border: string, color = '#ffffff') =>
    createActionBtnStyle(isMobile, busy, bg, border, color);

  const toggleDiff = (id: string): void => {
    setExpandedDiffIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSubmit = (): void => {
    const trimmed = followUpText.trim();
    if (!trimmed || busy) return;
    if (byokReady) {
      onSendFollowUp(trimmed);
      setFollowUpText('');
    } else {
      onCopyFollowUpPrompt(trimmed);
    }
  };

  return (
    <div
      style={{
        ...cardStyle,
        borderColor: 'rgba(139, 92, 246, 0.38)',
        background: 'rgba(15, 23, 42, 0.86)',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: '#c4b5fd' }}>
            💬 会話タイムライン & 変更ごと Diff / Undo（{turns.length} ターン）
          </span>
          <span style={{ fontSize: 10.5, color: '#94a3b8' }}>
            続けて「もう少し敵を強く」「BGMを変えて」など追加修正できます
          </span>
        </div>
        {turns.length > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={onClearHistory}
            style={{
              padding: '3px 8px',
              borderRadius: 7,
              border: '1px solid #475569',
              background: 'rgba(30, 41, 59, 0.75)',
              color: '#cbd5e1',
              fontSize: 11,
              fontWeight: 600,
              cursor: busy ? 'wait' : 'pointer',
            }}
          >
            🆕 会話をリセット
          </button>
        )}
      </div>

      {/* Turn history */}
      {turns.length > 0 && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            maxHeight: 320,
            overflowY: 'auto',
            paddingRight: 2,
          }}
        >
          {turns.map((turn) => {
            const expanded = Boolean(expandedDiffIds[turn.id]);
            const modeLabel =
              turn.mode === 'new'
                ? '新規生成'
                : turn.mode === 'scoped_remix'
                  ? '選択限定'
                  : '続きの改造';
            return (
              <div
                key={turn.id}
                style={{
                  borderRadius: 10,
                  border: `1px solid ${
                    turn.status === 'error'
                      ? 'rgba(248, 113, 113, 0.45)'
                      : turn.status === 'preview'
                        ? 'rgba(56, 189, 248, 0.45)'
                        : 'rgba(52, 211, 153, 0.35)'
                  }`,
                  background: 'rgba(2, 6, 23, 0.75)',
                  padding: '8px 10px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                {/* User bubble header */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 6,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 800,
                        padding: '1px 6px',
                        borderRadius: 999,
                        background: 'rgba(99, 102, 241, 0.25)',
                        color: '#c7d2fe',
                      }}
                    >
                      #{turn.turnNumber} {modeLabel}
                    </span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#f8fafc' }}>
                      {turn.userPrompt}
                    </span>
                  </div>
                  <span style={{ fontSize: 10, color: '#64748b' }}>
                    {new Date(turn.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                </div>

                {/* Result summary & badges */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 6,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: 10.5,
                        fontWeight: 700,
                        padding: '1px 7px',
                        borderRadius: 999,
                        background:
                          turn.status === 'applied'
                            ? 'rgba(16, 185, 129, 0.22)'
                            : turn.status === 'preview'
                              ? 'rgba(14, 165, 233, 0.22)'
                              : 'rgba(239, 68, 68, 0.22)',
                        color:
                          turn.status === 'applied'
                            ? '#6ee7b7'
                            : turn.status === 'preview'
                              ? '#7dd3fc'
                              : '#fca5a5',
                      }}
                    >
                      {turn.status === 'applied'
                        ? '✅ 反映済み'
                        : turn.status === 'preview'
                          ? '👀 未反映プレビュー'
                          : '❌ 失敗'}
                    </span>
                    {turn.playtest && (
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          padding: '1px 6px',
                          borderRadius: 999,
                          background: turn.playtest.ok
                            ? 'rgba(168, 85, 247, 0.22)'
                            : 'rgba(239, 68, 68, 0.22)',
                          color: turn.playtest.ok ? '#d8b4fe' : '#fca5a5',
                        }}
                      >
                        {turn.playtest.ok
                          ? `▶ ${turn.playtest.framesRun}f 合格`
                          : `▶ ${turn.playtest.framesRun}f エラー`}
                      </span>
                    )}
                    {turn.visualInspection && (
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          padding: '1px 6px',
                          borderRadius: 999,
                          background: turn.visualInspection.ok
                            ? 'rgba(16, 185, 129, 0.22)'
                            : 'rgba(245, 158, 11, 0.24)',
                          color: turn.visualInspection.ok ? '#6ee7b7' : '#fde68a',
                        }}
                      >
                        👁️ 視覚QA {turn.visualInspection.score}点
                      </span>
                    )}
                    <span style={{ fontSize: 11, color: '#cbd5e1' }}>
                      {turn.diff?.hasChanges ? turn.diff.summaryJa : turn.summaryJa}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    {turn.diff && turn.diff.hasChanges && (
                      <button
                        type="button"
                        onClick={() => toggleDiff(turn.id)}
                        style={{
                          padding: '3px 7px',
                          borderRadius: 6,
                          border: '1px solid #334155',
                          background: 'rgba(30, 41, 59, 0.85)',
                          color: '#7dd3fc',
                          fontSize: 10.5,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {expanded ? '▲ Diff 閉じる' : '▼ Diff 詳細'}
                      </button>
                    )}
                    {turn.status === 'preview' && turn.rawJson && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onApplyTurnPreview(turn)}
                        style={{
                          padding: '3px 8px',
                          borderRadius: 6,
                          border: '1px solid #34d399',
                          background: 'rgba(6, 95, 70, 0.85)',
                          color: '#d1fae5',
                          fontSize: 10.5,
                          fontWeight: 700,
                          cursor: busy ? 'wait' : 'pointer',
                        }}
                      >
                        🚀 反映
                      </button>
                    )}
                    {turn.status === 'applied' && turn.beforeScene && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onRestoreBeforeTurn(turn)}
                        style={{
                          padding: '3px 8px',
                          borderRadius: 6,
                          border: '1px solid #94a3b8',
                          background: 'rgba(51, 65, 85, 0.85)',
                          color: '#f8fafc',
                          fontSize: 10.5,
                          fontWeight: 700,
                          cursor: busy ? 'wait' : 'pointer',
                        }}
                      >
                        ↩ この変更前に戻す
                      </button>
                    )}
                  </div>
                </div>

                {turn.error && (
                  <div style={{ fontSize: 11, color: '#fca5a5' }}>{turn.error}</div>
                )}

                {/* Expandable diff details */}
                {expanded && turn.diff && (
                  <div
                    style={{
                      borderTop: '1px solid rgba(148, 163, 184, 0.16)',
                      paddingTop: 6,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 3,
                    }}
                  >
                    {turn.diff.explanationsJa.slice(0, 10).map((line, idx) => (
                      <div key={idx} style={{ fontSize: 11, color: '#cbd5e1' }}>
                        ・{line}
                      </div>
                    ))}
                    {turn.diff.updatedEntities
                      .filter((ent) => ent.codeDiff && ent.codeDiff.lines.length > 0)
                      .map((ent) => (
                        <pre
                          key={ent.id}
                          style={{
                            margin: '3px 0 0',
                            padding: '5px 7px',
                            borderRadius: 6,
                            background: 'rgba(15, 23, 42, 0.9)',
                            border: '1px solid #334155',
                            fontSize: 10,
                            maxHeight: 110,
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
                      ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Quick follow-up chips */}
      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
        {CHAT_FOLLOWUP_QUICK_CHIPS.map((chip) => (
          <button
            key={chip.label}
            type="button"
            disabled={busy}
            onClick={() => setFollowUpText(chip.prompt)}
            style={{
              padding: '3px 8px',
              borderRadius: 999,
              border: '1px solid rgba(167, 139, 250, 0.35)',
              background: 'rgba(30, 41, 59, 0.72)',
              color: '#ddd6fe',
              fontSize: 10.5,
              fontWeight: 600,
              cursor: busy ? 'wait' : 'pointer',
            }}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* Follow-up input */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'stretch' }}>
        <input
          type="text"
          value={followUpText}
          disabled={busy}
          onChange={(e) => setFollowUpText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSubmit();
            }
          }}
          placeholder="続きの修正指示を入力（例: もう少し敵を強くして、コインを3枚増やして）..."
          style={{
            flex: '1 1 260px',
            padding: '8px 11px',
            borderRadius: 9,
            border: '1px solid #4c1d95',
            background: 'rgba(2, 6, 23, 0.9)',
            color: '#f8fafc',
            fontSize: 12,
          }}
        />
        {byokReady ? (
          <button
            type="button"
            disabled={busy || !followUpText.trim()}
            onClick={handleSubmit}
            style={actionBtn('linear-gradient(135deg, #7c3aed, #2563eb)', '#a78bfa')}
          >
            💬 続けて修正を適用
          </button>
        ) : (
          <button
            type="button"
            disabled={busy || !followUpText.trim()}
            onClick={handleSubmit}
            style={actionBtn('linear-gradient(135deg, #0284c7, #4f46e5)', '#38bdf8')}
          >
            📋 続きのプロンプトをコピー
          </button>
        )}
      </div>
    </div>
  );
};
