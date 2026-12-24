import React, { useState } from 'react';
import type { UIExperienceMode } from './editor/editorStyles';

export type OnboardingStep = 'welcome' | 'try_play' | 'try_edit' | 'done';

export type OnboardingGoalId = 'adventure' | 'native-blockacraft' | 'kart-grand-prix' | 'sandbox';

export interface OnboardingStartChoice {
  difficulty: UIExperienceMode;
  goal: OnboardingGoalId;
}

export interface OnboardingOverlayProps {
  step: OnboardingStep;
  isMobile: boolean;
  mode: 'edit' | 'play';
  initialDifficulty?: UIExperienceMode;
  onStartPlayStep: (choice?: OnboardingStartChoice) => void;
  onStopToEditStep: () => void;
  onOpenEditorStep: () => void;
  onFinish: () => void;
  onSkip: () => void;
  onLoadSample?: (tutorialId: string) => void;
}

const TOTAL_STEPS = 4;

const DIFFICULTY_OPTIONS: ReadonlyArray<{
  id: UIExperienceMode;
  label: string;
  desc: string;
}> = [
  { id: 'beginner', label: '🌱 入門', desc: 'シンプル表示で基本から' },
  { id: 'standard', label: '🧭 標準', desc: 'パーツ・ワールドを編集' },
  { id: 'engineer', label: '🛠️ エンジニア', desc: 'コード・物理もフル操作' },
];

const GOAL_OPTIONS: ReadonlyArray<{
  id: OnboardingGoalId;
  label: string;
  levelTag: string;
  desc: string;
}> = [
  {
    id: 'adventure',
    label: '🗺️ 冒険ゲームで基本を体験',
    levelTag: '★☆☆ 入門',
    desc: '移動・ジャンプ・コイン集めから始める',
  },
  {
    id: 'native-blockacraft',
    label: '⛏️ マイクラ風で建築・破壊',
    levelTag: '★★☆ 標準',
    desc: 'ブロックを壊す・置く・積み上げる',
  },
  {
    id: 'kart-grand-prix',
    label: '🏎️ カート風レースを遊ぶ・改造',
    levelTag: '★★★ 応用',
    desc: '12台レース＋Pythonスクリプト改造',
  },
  {
    id: 'sandbox',
    label: '🧪 空の世界でゼロから作る',
    levelTag: '★★☆ 自由',
    desc: '好きなパーツを置いて自由に試す',
  },
];

function stepNumber(step: OnboardingStep): number {
  switch (step) {
    case 'welcome':
      return 1;
    case 'try_play':
      return 2;
    case 'try_edit':
      return 3;
    case 'done':
      return 4;
  }
}

export const OnboardingOverlay: React.FC<OnboardingOverlayProps> = React.memo(
  ({
    step,
    isMobile,
    mode,
    initialDifficulty = 'standard',
    onStartPlayStep,
    onStopToEditStep,
    onOpenEditorStep,
    onFinish,
    onSkip,
    onLoadSample,
  }) => {
    const [selectedDifficulty, setSelectedDifficulty] = useState<UIExperienceMode>(
      initialDifficulty
    );
    const [selectedGoal, setSelectedGoal] = useState<OnboardingGoalId>('adventure');
    const idx = stepNumber(step);

    // ステップ2で実際に Play 中は、操作の邪魔にならない上部コンパクトバナーに切り替える
    if (step === 'try_play' && mode === 'play') {
      return (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            top: isMobile ? 'calc(max(8px, env(safe-area-inset-top)) + 48px)' : 62,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 40,
            width: isMobile ? 'calc(100% - 20px)' : 'min(480px, calc(100% - 24px))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: isMobile ? '8px 11px' : '10px 14px',
            borderRadius: 12,
            background: 'rgba(15, 23, 42, 0.92)',
            border: '1.5px solid rgba(56, 189, 248, 0.65)',
            boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
            backdropFilter: 'blur(8px)',
            color: '#f1f5f9',
          }}
        >
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#38bdf8' }}>
              STEP {idx} / {TOTAL_STEPS} · まずは動かしてみよう
            </div>
            <div style={{ fontSize: isMobile ? 12 : 13, color: '#e2e8f0', lineHeight: 1.35 }}>
              {isMobile
                ? '画面下の操作パッドで動かしてみましょう！終わったら「■ STOP」を押します。'
                : 'WASD / 矢印キーで移動・Space でジャンプして試してみましょう！'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
            <button
              type="button"
              onClick={onStopToEditStep}
              style={{
                padding: '6px 10px',
                borderRadius: 8,
                border: '1px solid #38bdf8',
                background: 'rgba(2, 132, 199, 0.78)',
                color: '#fff',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              次へ →
            </button>
            <button
              type="button"
              onClick={onSkip}
              style={{
                padding: '6px 8px',
                borderRadius: 8,
                border: '1px solid rgba(148, 163, 184, 0.4)',
                background: 'transparent',
                color: '#cbd5e1',
                fontSize: 11,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              スキップ
            </button>
          </div>
        </div>
      );
    }

    // モーダル型オンボーディング（初回のみ表示・背景薄暗くして誘導）
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="はじめてのチュートリアル"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 60,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 14,
          background: 'rgba(2, 6, 23, 0.72)',
          backdropFilter: 'blur(4px)',
          overflowY: 'auto',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: 440,
            maxHeight: 'calc(100vh - 28px)',
            overflowY: 'auto',
            borderRadius: 16,
            background: 'linear-gradient(180deg, #0f172a 0%, #111c33 100%)',
            border: '1px solid rgba(56, 189, 248, 0.5)',
            boxShadow: '0 20px 50px rgba(0, 0, 0, 0.55)',
            padding: isMobile ? '16px 14px' : '22px 22px',
            color: '#f1f5f9',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          {/* Header: Progress + Skip */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  letterSpacing: 0.5,
                  color: '#0f172a',
                  background: '#38bdf8',
                  borderRadius: 999,
                  padding: '2px 9px',
                }}
              >
                STEP {idx} / {TOTAL_STEPS}
              </span>
              <span style={{ fontSize: 11, color: '#94a3b8' }}>はじめてガイド</span>
            </div>
            <button
              type="button"
              onClick={onSkip}
              style={{
                background: 'transparent',
                border: '1px solid rgba(148, 163, 184, 0.35)',
                color: '#cbd5e1',
                borderRadius: 8,
                padding: '4px 10px',
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              スキップ
            </button>
          </div>

          {/* Progress bar */}
          <div
            style={{
              height: 4,
              borderRadius: 999,
              background: 'rgba(148, 163, 184, 0.2)',
              overflow: 'hidden',
              flexShrink: 0,
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${(idx / TOTAL_STEPS) * 100}%`,
                background: 'linear-gradient(90deg, #38bdf8, #34d399)',
                transition: 'width 0.25s ease',
              }}
            />
          </div>

          {/* Step Content */}
          {step === 'welcome' && (
            <>
              <div style={{ fontSize: isMobile ? 17.5 : 19, fontWeight: 800, lineHeight: 1.35, color: '#f8fafc' }}>
                難易度とやりたいことを選んで始めよう！
              </div>

              {/* Difficulty selection */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#38bdf8' }}>
                  1. 難易度・表示モード
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                  {DIFFICULTY_OPTIONS.map((opt) => {
                    const active = selectedDifficulty === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSelectedDifficulty(opt.id)}
                        style={{
                          padding: isMobile ? '8px 5px' : '9px 7px',
                          borderRadius: 10,
                          border: active
                            ? '1.5px solid #38bdf8'
                            : '1px solid rgba(148, 163, 184, 0.28)',
                          background: active
                            ? 'rgba(2, 132, 199, 0.28)'
                            : 'rgba(30, 41, 59, 0.55)',
                          color: '#f8fafc',
                          cursor: 'pointer',
                          textAlign: 'center',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 2,
                        }}
                      >
                        <span style={{ fontSize: isMobile ? 12 : 12.5, fontWeight: 800 }}>
                          {opt.label}
                        </span>
                        <span style={{ fontSize: 10.5, color: active ? '#bae6fd' : '#94a3b8', lineHeight: 1.25 }}>
                          {opt.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Goal selection */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#34d399' }}>
                  2. 最初にやりたいこと
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {GOAL_OPTIONS.map((goal) => {
                    const active = selectedGoal === goal.id;
                    return (
                      <button
                        key={goal.id}
                        type="button"
                        onClick={() => setSelectedGoal(goal.id)}
                        style={{
                          width: '100%',
                          padding: isMobile ? '9px 10px' : '10px 12px',
                          borderRadius: 10,
                          border: active
                            ? '1.5px solid #34d399'
                            : '1px solid rgba(148, 163, 184, 0.25)',
                          background: active
                            ? 'rgba(16, 185, 129, 0.18)'
                            : 'rgba(30, 41, 59, 0.55)',
                          color: '#f1f5f9',
                          cursor: 'pointer',
                          textAlign: 'left',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 2,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <span style={{ fontSize: 13, fontWeight: 800 }}>{goal.label}</span>
                          <span
                            style={{
                              fontSize: 10.5,
                              fontWeight: 700,
                              color: active ? '#6ee7b7' : '#cbd5e1',
                              background: 'rgba(15, 23, 42, 0.55)',
                              borderRadius: 999,
                              padding: '1px 7px',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {goal.levelTag}
                          </span>
                        </div>
                        <span style={{ fontSize: 11.5, color: active ? '#d1fae5' : '#94a3b8' }}>
                          {goal.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  onStartPlayStep({
                    difficulty: selectedDifficulty,
                    goal: selectedGoal,
                  })
                }
                style={{
                  width: '100%',
                  padding: '12px 16px',
                  borderRadius: 10,
                  border: 'none',
                  background: 'linear-gradient(135deg, #10b981, #059669)',
                  color: '#ffffff',
                  fontSize: 15,
                  fontWeight: 800,
                  cursor: 'pointer',
                  boxShadow: '0 6px 18px rgba(16, 185, 129, 0.35)',
                }}
              >
                {selectedGoal === 'sandbox'
                  ? '▶ この設定で編集を始める'
                  : '▶ この内容で始めてみる'}
              </button>
              <button
                type="button"
                onClick={onSkip}
                style={{
                  width: '100%',
                  padding: '7px 12px',
                  borderRadius: 8,
                  border: '1px solid rgba(148, 163, 184, 0.28)',
                  background: 'transparent',
                  color: '#94a3b8',
                  fontSize: 12,
                  cursor: 'pointer',
                }}
              >
                やったことがあるのでスキップ
              </button>
            </>
          )}

          {step === 'try_play' && mode !== 'play' && (
            <>
              <div style={{ fontSize: 18, fontWeight: 800, color: '#f8fafc' }}>
                次は ▶ PLAY で実際に動かそう！
              </div>
              <div style={{ fontSize: 13.5, lineHeight: 1.6, color: '#cbd5e1' }}>
                ボタンを押すとすぐにプレイが始まります。動かして感触を確かめてみましょう。
              </div>
              <button
                type="button"
                onClick={() => onStartPlayStep()}
                style={{
                  width: '100%',
                  padding: '12px 16px',
                  borderRadius: 10,
                  border: 'none',
                  background: 'linear-gradient(135deg, #10b981, #059669)',
                  color: '#ffffff',
                  fontSize: 15,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                ▶ PLAY を押して開始する
              </button>
            </>
          )}

          {step === 'try_edit' && (
            <>
              <div style={{ fontSize: 18, fontWeight: 800, color: '#f8fafc' }}>
                ナイスプレイ！次は世界をいじってみよう
              </div>
              <div style={{ fontSize: 13.5, lineHeight: 1.6, color: '#cbd5e1' }}>
                編集メニュー（<strong>{isMobile ? '🛠️ 編集' : '右パネル'}</strong>）から、
                <strong>World タブ</strong>で時間帯を変えたり、<strong>Games タブ</strong>で別のサンプルを読み込んだりできます。
              </div>
              <button
                type="button"
                onClick={onOpenEditorStep}
                style={{
                  width: '100%',
                  padding: '12px 16px',
                  borderRadius: 10,
                  border: 'none',
                  background: 'linear-gradient(135deg, #0284c7, #2563eb)',
                  color: '#ffffff',
                  fontSize: 14.5,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                次へ（おすすめサンプルを見る） →
              </button>
            </>
          )}

          {step === 'done' && (
            <>
              <div style={{ fontSize: 19, fontWeight: 800, color: '#34d399' }}>
                準備完了！さあ作ってみよう 🎉
              </div>
              <div style={{ fontSize: 13.5, lineHeight: 1.6, color: '#cbd5e1' }}>
                そのまま今の世界を改造しても、他のサンプルゲームに切り替えても OK です。
              </div>
              {onLoadSample && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => onLoadSample('native-blockacraft')}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: 9,
                      border: '1px solid rgba(56, 189, 248, 0.45)',
                      background: 'rgba(2, 132, 199, 0.22)',
                      color: '#e0f2fe',
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    ⛏️ マイクラ風 3D ボクセル建築を試す
                  </button>
                  <button
                    type="button"
                    onClick={() => onLoadSample('kart-grand-prix')}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: 9,
                      border: '1px solid rgba(251, 191, 36, 0.45)',
                      background: 'rgba(217, 119, 6, 0.2)',
                      color: '#fef3c7',
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    🏎️ カート風レースゲームを試す
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={onFinish}
                style={{
                  width: '100%',
                  padding: '12px 16px',
                  borderRadius: 10,
                  border: 'none',
                  background: 'linear-gradient(135deg, #10b981, #059669)',
                  color: '#ffffff',
                  fontSize: 14.5,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                このまま自由に始める
              </button>
            </>
          )}
        </div>
      </div>
    );
  }
);

OnboardingOverlay.displayName = 'OnboardingOverlay';
