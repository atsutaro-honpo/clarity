import React from 'react';

export type OnboardingStep = 'welcome' | 'try_play' | 'try_edit' | 'done';

export interface OnboardingOverlayProps {
  step: OnboardingStep;
  isMobile: boolean;
  mode: 'edit' | 'play';
  onStartPlayStep: () => void;
  onStopToEditStep: () => void;
  onOpenEditorStep: () => void;
  onFinish: () => void;
  onSkip: () => void;
  onLoadSample?: (tutorialId: string) => void;
}

const TOTAL_STEPS = 4;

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
    onStartPlayStep,
    onStopToEditStep,
    onOpenEditorStep,
    onFinish,
    onSkip,
    onLoadSample,
  }) => {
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
                ? '左パッドで移動・JUMPで跳んでコインを取ってみましょう！終わったら「■ STOP」を押します。'
                : 'WASD / 矢印キーで移動・Space でジャンプしてコインを取ってみましょう！'}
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
          padding: 16,
          background: 'rgba(2, 6, 23, 0.68)',
          backdropFilter: 'blur(4px)',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: 420,
            borderRadius: 16,
            background: 'linear-gradient(180deg, #0f172a 0%, #111c33 100%)',
            border: '1px solid rgba(56, 189, 248, 0.5)',
            boxShadow: '0 20px 50px rgba(0, 0, 0, 0.55)',
            padding: isMobile ? '18px 16px' : '22px 22px',
            color: '#f1f5f9',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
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
              <div style={{ fontSize: 19, fontWeight: 800, lineHeight: 1.35, color: '#f8fafc' }}>
                まずは 1 分だけ、最初のゲームを動かしてみよう！
              </div>
              <div style={{ fontSize: 13.5, lineHeight: 1.6, color: '#cbd5e1' }}>
                Clarity Studio は、ブラウザ上で 3D ゲームをそのまま<strong>遊んで・改造して・作れる</strong>エディタです。
                まずは画面の冒険ゲームで、<strong>① 遊ぶ → ② 編集する</strong> を体験してみましょう。
              </div>
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: 'rgba(30, 41, 59, 0.65)',
                  border: '1px solid rgba(148, 163, 184, 0.2)',
                  fontSize: 12.5,
                  color: '#e2e8f0',
                }}
              >
                <div>1. ▶ PLAY を押してキャラを動かす</div>
                <div>2. ■ STOP で編集画面に戻る</div>
                <div>3. パーツやサンプルゲームを試す</div>
              </div>
              <button
                type="button"
                onClick={onStartPlayStep}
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
                ▶ はじめる（すぐ動かしてみる）
              </button>
              <button
                type="button"
                onClick={onSkip}
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: 8,
                  border: '1px solid rgba(148, 163, 184, 0.28)',
                  background: 'transparent',
                  color: '#94a3b8',
                  fontSize: 12.5,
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
                ボタンを押すとすぐにプレイが始まります。コインを集めてゴールを目指してみてください。
              </div>
              <button
                type="button"
                onClick={onStartPlayStep}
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
                <strong>World タブ</strong>で時間帯を変えたり、<strong>Games タブ</strong>でカート風やマイクラ風のサンプルを読み込んだりできます。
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
                そのままこの世界を改造しても、人気のサンプルゲームから始めても OK です。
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
