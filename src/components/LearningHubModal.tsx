import React, { useState } from 'react';
import {
  CURRICULUM_STAGES,
  ONE_LINE_CHALLENGES,
  SAMPLE_REMIX_MISSIONS,
  type CurriculumStageNumber,
  type RemixMissionDifficulty,
  type SampleRemixMission,
} from '../engine';

export type LearningHubTab = 'stages' | 'challenges' | 'remix';

export interface LearningHubModalProps {
  isMobile: boolean;
  completedStages: readonly number[];
  onStartStage: (stage: CurriculumStageNumber) => void;
  onStartOneLineChallenge: (challengeId: string) => void;
  onStartRemixMission: (mission: SampleRemixMission) => void;
  onClose: () => void;
}

const DIFFICULTY_META: Record<
  RemixMissionDifficulty,
  { label: string; color: string; bg: string; border: string }
> = {
  beginner: {
    label: '初級',
    color: '#86efac',
    bg: 'rgba(6, 78, 59, 0.45)',
    border: 'rgba(52, 211, 153, 0.5)',
  },
  intermediate: {
    label: '中級',
    color: '#fde68a',
    bg: 'rgba(120, 53, 15, 0.45)',
    border: 'rgba(250, 204, 21, 0.5)',
  },
  advanced: {
    label: '上級',
    color: '#fca5a5',
    bg: 'rgba(127, 29, 29, 0.45)',
    border: 'rgba(248, 113, 113, 0.5)',
  },
};

export const LearningHubModal: React.FC<LearningHubModalProps> = ({
  isMobile,
  completedStages,
  onStartStage,
  onStartOneLineChallenge,
  onStartRemixMission,
  onClose,
}) => {
  const [tab, setTab] = useState<LearningHubTab>('stages');
  const completedSet = new Set(completedStages);
  const completedCount = CURRICULUM_STAGES.filter((s) => completedSet.has(s.stage)).length;
  const progressPct = Math.round((completedCount / CURRICULUM_STAGES.length) * 100);

  const tabBtnStyle = (active: boolean): React.CSSProperties => ({
    flex: isMobile ? 1 : '0 0 auto',
    padding: isMobile ? '9px 8px' : '9px 14px',
    borderRadius: 9,
    border: `1px solid ${active ? '#34d399' : 'rgba(148, 163, 184, 0.25)'}`,
    background: active
      ? 'linear-gradient(135deg, rgba(5, 150, 105, 0.9), rgba(14, 116, 144, 0.85))'
      : 'rgba(15, 23, 42, 0.7)',
    color: active ? '#ffffff' : '#cbd5e1',
    fontSize: isMobile ? 11.5 : 13,
    fontWeight: 700,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  });

  const cardStyle: React.CSSProperties = {
    padding: isMobile ? 12 : 14,
    borderRadius: 12,
    border: '1px solid rgba(148, 163, 184, 0.22)',
    background: 'rgba(15, 23, 42, 0.82)',
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Clarity ラーニングハブ"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1400,
        background: 'rgba(2, 6, 23, 0.78)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: isMobile ? 8 : 20,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          width: isMobile ? '100%' : 'min(920px, 95vw)',
          maxHeight: isMobile ? '94dvh' : '88vh',
          borderRadius: isMobile ? 14 : 18,
          border: '1px solid rgba(52, 211, 153, 0.4)',
          background: 'linear-gradient(160deg, #0f172a 0%, #0b1120 100%)',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.65)',
          color: '#f1f5f9',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* ヘッダー */}
        <div
          style={{
            padding: isMobile ? '12px 14px' : '16px 20px',
            borderBottom: '1px solid rgba(148, 163, 184, 0.18)',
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
              gap: 10,
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: isMobile ? 16 : 19, fontWeight: 800, color: '#a7f3d0' }}>
                🎓 Clarity ラーニングハブ
              </div>
              <div style={{ fontSize: isMobile ? 11.5 : 12.5, color: '#94a3b8', marginTop: 2 }}>
                遊びながら 3D ゲーム開発と Python をステップアップしよう
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="ラーニングハブを閉じる"
              style={{
                padding: '6px 11px',
                borderRadius: 8,
                border: '1px solid rgba(148, 163, 184, 0.35)',
                background: 'rgba(30, 41, 59, 0.9)',
                color: '#e2e8f0',
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              ✕
            </button>
          </div>

          {/* 進捗バー */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                flex: 1,
                height: 8,
                borderRadius: 999,
                background: 'rgba(30, 41, 59, 0.9)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${progressPct}%`,
                  height: '100%',
                  borderRadius: 999,
                  background: 'linear-gradient(90deg, #10b981, #38bdf8)',
                  transition: 'width 0.25s ease',
                }}
              />
            </div>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#6ee7b7', whiteSpace: 'nowrap' }}>
              クリア {completedCount} / {CURRICULUM_STAGES.length} ({progressPct}%)
            </span>
          </div>

          {/* タブ */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" style={tabBtnStyle(tab === 'stages')} onClick={() => setTab('stages')}>
              📚 ステップ学習 (1〜7)
            </button>
            <button type="button" style={tabBtnStyle(tab === 'challenges')} onClick={() => setTab('challenges')}>
              ⚡ 1行改造チャレンジ
            </button>
            <button type="button" style={tabBtnStyle(tab === 'remix')} onClick={() => setTab('remix')}>
              🛠️ サンプル改造ミッション
            </button>
          </div>
        </div>

        {/* 本文 */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: isMobile ? 12 : 18,
          }}
        >
          {tab === 'stages' && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))',
                gap: 12,
              }}
            >
              {CURRICULUM_STAGES.map((stage) => {
                const done = completedSet.has(stage.stage);
                return (
                  <div
                    key={stage.stage}
                    style={{
                      ...cardStyle,
                      borderColor: done
                        ? 'rgba(52, 211, 153, 0.5)'
                        : 'rgba(148, 163, 184, 0.22)',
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
                      <div style={{ fontSize: 14, fontWeight: 800, color: '#f8fafc' }}>
                        {stage.badgeIcon} {stage.titleJa}
                      </div>
                      <span
                        style={{
                          fontSize: 10.5,
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: 999,
                          background: done ? 'rgba(6, 78, 59, 0.7)' : 'rgba(30, 41, 59, 0.85)',
                          border: `1px solid ${done ? '#34d399' : '#475569'}`,
                          color: done ? '#86efac' : '#cbd5e1',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {done ? '✅ クリア' : `約 ${stage.estimatedMinutes} 分`}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: '#7dd3fc', fontWeight: 600 }}>
                      {stage.subtitleJa}
                    </div>
                    <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.45, flex: 1 }}>
                      {stage.goalJa}
                    </div>
                    <button
                      type="button"
                      onClick={() => onStartStage(stage.stage)}
                      style={{
                        marginTop: 2,
                        padding: '8px 12px',
                        borderRadius: 8,
                        border: `1px solid ${done ? '#34d399' : '#38bdf8'}`,
                        background: done
                          ? 'rgba(6, 78, 59, 0.72)'
                          : 'linear-gradient(135deg, rgba(2, 132, 199, 0.88), rgba(16, 185, 129, 0.78))',
                        color: '#ffffff',
                        fontSize: 12.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {done ? '↻ もう一度やる' : '▶ このステージを始める'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'challenges' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ fontSize: 12.5, color: '#94a3b8', lineHeight: 1.5 }}>
                たった 1〜2 行の Python を書き換えてゲームの変化をすぐ体感できるミニ課題です。エディタの「🎯 1行課題」タブで自動採点もできます。
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))',
                  gap: 12,
                }}
              >
                {ONE_LINE_CHALLENGES.map((challenge) => (
                  <div key={challenge.id} style={cardStyle}>
                    <div style={{ fontSize: 14, fontWeight: 800, color: '#fde68a' }}>
                      ⚡ {challenge.title}
                    </div>
                    <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.45, flex: 1 }}>
                      {challenge.goal}
                    </div>
                    <div
                      style={{
                        fontSize: 11.5,
                        color: '#93c5fd',
                        background: 'rgba(15, 23, 42, 0.9)',
                        border: '1px solid rgba(56, 189, 248, 0.25)',
                        borderRadius: 7,
                        padding: '6px 8px',
                        lineHeight: 1.4,
                      }}
                    >
                      💡 {challenge.hint}
                    </div>
                    <button
                      type="button"
                      onClick={() => onStartOneLineChallenge(challenge.id)}
                      style={{
                        padding: '8px 12px',
                        borderRadius: 8,
                        border: '1px solid #f59e0b',
                        background: 'linear-gradient(135deg, rgba(180, 83, 9, 0.88), rgba(217, 119, 6, 0.82))',
                        color: '#fffbeb',
                        fontSize: 12.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      ⚡ エディタで挑戦
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'remix' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ fontSize: 12.5, color: '#94a3b8', lineHeight: 1.5 }}>
                本格的なサンプルゲームを読み込んで、改造したい Python コードの該当行へ一気にジャンプします！
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))',
                  gap: 12,
                }}
              >
                {SAMPLE_REMIX_MISSIONS.map((mission) => {
                  const diff = DIFFICULTY_META[mission.difficulty];
                  return (
                    <div key={mission.id} style={cardStyle}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                        }}
                      >
                        <span style={{ fontSize: 11, fontWeight: 700, color: '#7dd3fc' }}>
                          🎮 {mission.gameLabelJa}
                        </span>
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: 999,
                            background: diff.bg,
                            border: `1px solid ${diff.border}`,
                            color: diff.color,
                          }}
                        >
                          {diff.label}
                        </span>
                      </div>
                      <div style={{ fontSize: 14, fontWeight: 800, color: '#f8fafc' }}>
                        🛠️ {mission.titleJa}
                      </div>
                      <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.45, flex: 1 }}>
                        {mission.descriptionJa}
                      </div>
                      <div
                        style={{
                          fontSize: 11.5,
                          color: '#a7f3d0',
                          background: 'rgba(6, 78, 59, 0.25)',
                          border: '1px solid rgba(52, 211, 153, 0.28)',
                          borderRadius: 7,
                          padding: '6px 8px',
                          lineHeight: 1.4,
                        }}
                      >
                        💡 {mission.hintJa}
                      </div>
                      <button
                        type="button"
                        onClick={() => onStartRemixMission(mission)}
                        style={{
                          padding: '8px 12px',
                          borderRadius: 8,
                          border: '1px solid #818cf8',
                          background: 'linear-gradient(135deg, rgba(67, 56, 202, 0.9), rgba(14, 116, 144, 0.85))',
                          color: '#eef2ff',
                          fontSize: 12.5,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        🛠️ コードを開いて改造
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
