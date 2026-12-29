import React from 'react';
import {
  formatProgressTime,
  type GameRank,
  type GameResultPayload,
  type HudState,
} from '../engine';
import type { RecordGameResultSummary } from '../utils/gameProgress';

export interface GameResultOverlayProps {
  hud: HudState;
  result: GameResultPayload | null;
  summary: RecordGameResultSummary | null;
  isMobile?: boolean;
  onRestartGame: () => void;
  onStopPlay: () => void;
}

const RANK_STYLE: Record<GameRank, { bg: string; border: string; text: string; glow: string }> = {
  S: {
    bg: 'linear-gradient(145deg, #fef08a, #f59e0b)',
    border: '#fef9c3',
    text: '#451a03',
    glow: '0 0 36px rgba(250, 204, 21, 0.7)',
  },
  A: {
    bg: 'linear-gradient(145deg, #6ee7b7, #10b981)',
    border: '#d1fae5',
    text: '#022c22',
    glow: '0 0 28px rgba(16, 185, 129, 0.55)',
  },
  B: {
    bg: 'linear-gradient(145deg, #7dd3fc, #0284c7)',
    border: '#e0f2fe',
    text: '#082f49',
    glow: '0 0 24px rgba(56, 189, 248, 0.45)',
  },
  C: {
    bg: 'linear-gradient(145deg, #cbd5e1, #64748b)',
    border: '#e2e8f0',
    text: '#0f172a',
    glow: '0 0 18px rgba(148, 163, 184, 0.35)',
  },
};

export const GameResultOverlay: React.FC<GameResultOverlayProps> = ({
  hud,
  result,
  summary,
  isMobile = false,
  onRestartGame,
  onStopPlay,
}) => {
  const isClear = (result?.outcome ?? (hud.phase === 'clear' ? 'clear' : 'gameover')) === 'clear';
  const title = result?.title ?? (isClear ? 'STAGE CLEAR!' : 'GAME OVER');
  const subtitle = result?.subtitle ?? hud.message;
  const displayScore = result?.score ?? (hud.score > 0 ? hud.score : undefined);
  const rank = result?.rank ?? null;
  const rankStyle = rank ? RANK_STYLE[rank] : null;
  const stats = result?.stats ?? [];
  const saved = summary?.record ?? null;
  const achievementCount = saved ? Object.keys(saved.achievements).length : 0;

  const hasNewRecord = Boolean(
    summary?.isNewBestScore || summary?.isNewBestTime || summary?.isNewBestRank
  );

  return (
    <div
      data-testid="game-result-overlay"
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: isClear
          ? 'radial-gradient(circle at 50% 35%, rgba(250, 204, 21, 0.16), rgba(10, 15, 28, 0.72) 65%)'
          : 'radial-gradient(circle at 50% 35%, rgba(239, 68, 68, 0.18), rgba(10, 15, 28, 0.78) 65%)',
        backdropFilter: 'blur(5px)',
        padding: 16,
        pointerEvents: 'auto',
        zIndex: 17,
      }}
    >
      <div
        style={{
          width: isMobile ? '100%' : 'min(520px, 100%)',
          maxHeight: 'calc(100% - 24px)',
          overflowY: 'auto',
          borderRadius: 18,
          padding: isMobile ? '18px 16px' : '24px 26px',
          background: 'linear-gradient(165deg, rgba(15, 23, 42, 0.96), rgba(2, 6, 23, 0.95))',
          border: `1.5px solid ${isClear ? 'rgba(250, 204, 21, 0.65)' : 'rgba(248, 113, 113, 0.55)'}`,
          boxShadow: isClear
            ? '0 22px 60px rgba(0,0,0,0.6), 0 0 32px rgba(250, 204, 21, 0.16)'
            : '0 22px 60px rgba(0,0,0,0.6), 0 0 28px rgba(239, 68, 68, 0.15)',
          color: '#f8fafc',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 14,
          textAlign: 'center',
        }}
      >
        {/* Header + Optional Rank Medal */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 16,
            flexWrap: 'wrap',
          }}
        >
          {rank && rankStyle && (
            <div
              data-testid="result-rank-badge"
              style={{
                width: isMobile ? 64 : 76,
                height: isMobile ? 64 : 76,
                borderRadius: '50%',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                background: rankStyle.bg,
                border: `3px solid ${rankStyle.border}`,
                boxShadow: rankStyle.glow,
                color: rankStyle.text,
                flexShrink: 0,
              }}
            >
              <span style={{ fontSize: 9.5, fontWeight: 900, letterSpacing: 1 }}>RANK</span>
              <span style={{ fontSize: isMobile ? 32 : 38, fontWeight: 900, lineHeight: 0.95 }}>
                {rank}
              </span>
            </div>
          )}
          <div style={{ textAlign: rank ? 'left' : 'center' }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 800,
                letterSpacing: 1.4,
                color: isClear ? '#fde047' : '#f87171',
                textTransform: 'uppercase',
              }}
            >
              {isClear ? 'MISSION COMPLETE' : 'TRY AGAIN'}
            </div>
            <h1 style={{ margin: '2px 0 0', fontSize: isMobile ? 26 : 32, lineHeight: 1.1 }}>
              {title}
            </h1>
            {hasNewRecord && (
              <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                {summary?.isNewBestScore && (
                  <span
                    style={{
                      padding: '2px 8px',
                      borderRadius: 999,
                      background: 'rgba(250, 204, 21, 0.2)',
                      border: '1px solid #facc15',
                      color: '#fef08a',
                      fontSize: 10.5,
                      fontWeight: 800,
                    }}
                  >
                    ★ NEW BEST SCORE
                  </span>
                )}
                {summary?.isNewBestTime && (
                  <span
                    style={{
                      padding: '2px 8px',
                      borderRadius: 999,
                      background: 'rgba(56, 189, 248, 0.2)',
                      border: '1px solid #38bdf8',
                      color: '#bae6fd',
                      fontSize: 10.5,
                      fontWeight: 800,
                    }}
                  >
                    ⏱ NEW BEST TIME
                  </span>
                )}
                {summary?.isNewBestRank && (
                  <span
                    style={{
                      padding: '2px 8px',
                      borderRadius: 999,
                      background: 'rgba(16, 185, 129, 0.2)',
                      border: '1px solid #34d399',
                      color: '#a7f3d0',
                      fontSize: 10.5,
                      fontWeight: 800,
                    }}
                  >
                    ▲ RANK UP
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {subtitle && (
          <p style={{ margin: 0, fontSize: 14.5, color: '#cbd5e1', lineHeight: 1.5 }}>
            {subtitle}
          </p>
        )}

        {/* Score / Time / Custom Stats Grid */}
        {(displayScore !== undefined || result?.timeSeconds !== undefined || stats.length > 0) && (
          <div
            style={{
              width: '100%',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(112px, 1fr))',
              gap: 8,
            }}
          >
            {displayScore !== undefined && (
              <div
                style={{
                  padding: '9px 10px',
                  borderRadius: 10,
                  background: 'rgba(30, 41, 59, 0.85)',
                  border: '1px solid rgba(148, 163, 184, 0.25)',
                }}
              >
                <div style={{ fontSize: 10.5, color: '#94a3b8', fontWeight: 700 }}>SCORE</div>
                <div style={{ fontSize: 18, fontWeight: 900, color: '#facc15' }}>
                  {Math.round(displayScore).toLocaleString()}
                </div>
              </div>
            )}
            {result?.timeSeconds !== undefined && (
              <div
                style={{
                  padding: '9px 10px',
                  borderRadius: 10,
                  background: 'rgba(30, 41, 59, 0.85)',
                  border: '1px solid rgba(148, 163, 184, 0.25)',
                }}
              >
                <div style={{ fontSize: 10.5, color: '#94a3b8', fontWeight: 700 }}>TIME</div>
                <div style={{ fontSize: 18, fontWeight: 900, color: '#38bdf8' }}>
                  {formatProgressTime(result.timeSeconds)}
                </div>
              </div>
            )}
            {stats.map((st, idx) => (
              <div
                key={`${st.label}_${idx}`}
                style={{
                  padding: '9px 10px',
                  borderRadius: 10,
                  background: 'rgba(30, 41, 59, 0.85)',
                  border: '1px solid rgba(148, 163, 184, 0.25)',
                }}
              >
                <div style={{ fontSize: 10.5, color: '#94a3b8', fontWeight: 700 }}>
                  {st.label}
                </div>
                <div style={{ fontSize: 17, fontWeight: 800, color: '#f8fafc' }}>{st.value}</div>
              </div>
            ))}
          </div>
        )}

        {/* Newly Unlocked Achievements / Rewards */}
        {((summary?.newlyUnlockedAchievements.length ?? 0) > 0 || summary?.newlyUnlockedReward) && (
          <div
            style={{
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              padding: '10px 12px',
              borderRadius: 12,
              background: 'rgba(120, 53, 15, 0.28)',
              border: '1px solid rgba(250, 204, 21, 0.5)',
              textAlign: 'left',
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 800, color: '#facc15', letterSpacing: 0.6 }}>
              🎁 新規解放・実績獲得
            </div>
            {summary?.newlyUnlockedReward && (
              <div style={{ fontSize: 13, fontWeight: 700, color: '#fef08a' }}>
                ✨ 解放報酬: {summary.newlyUnlockedReward}
              </div>
            )}
            {summary?.newlyUnlockedAchievements.map((ach) => (
              <div
                key={ach.id}
                style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}
              >
                <span style={{ fontSize: 16 }}>{ach.icon}</span>
                <div>
                  <strong style={{ color: '#f8fafc' }}>{ach.title}</strong>
                  {ach.description && (
                    <span style={{ color: '#cbd5e1', marginLeft: 6 }}>{ach.description}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Lifetime Persistent Summary */}
        {saved && (
          <div
            style={{
              width: '100%',
              display: 'flex',
              justifyContent: 'center',
              flexWrap: 'wrap',
              gap: '6px 14px',
              fontSize: 11.5,
              color: '#94a3b8',
              paddingTop: 2,
              borderTop: '1px solid rgba(148, 163, 184, 0.18)',
            }}
          >
            <span>クリア: {saved.clearCount}回</span>
            <span>最高スコア: {Math.round(saved.bestScore).toLocaleString()}</span>
            {saved.bestRank && <span>最高ランク: {saved.bestRank}</span>}
            {saved.bestTimeSeconds !== null && (
              <span>ベスト: {formatProgressTime(saved.bestTimeSeconds)}</span>
            )}
            {achievementCount > 0 && <span>実績: {achievementCount}個</span>}
          </div>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', gap: 10, marginTop: 2 }}>
          <button
            type="button"
            onClick={onRestartGame}
            style={{
              padding: '10px 24px',
              borderRadius: 8,
              border: '1px solid #38bdf8',
              background: '#0284c7',
              color: '#ffffff',
              fontSize: 15,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            RETRY
          </button>
          <button
            type="button"
            onClick={onStopPlay}
            style={{
              padding: '10px 24px',
              borderRadius: 8,
              border: '1px solid #64748b',
              background: '#1e293b',
              color: '#f1f5f9',
              fontSize: 15,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            BACK TO EDIT
          </button>
        </div>
      </div>
    </div>
  );
};
