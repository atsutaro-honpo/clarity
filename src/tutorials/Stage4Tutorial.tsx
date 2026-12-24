import React, { useEffect, useRef } from 'react';
import type { EngineSnapshot, WorldEnvironment } from '../engine';

export type Stage4StepId =
  | 'try_sunset'
  | 'try_night'
  | 'toggle_fog'
  | 'toggle_lighting'
  | 'play_mood_test'
  | 'completed';

export interface Stage4TutorialProps {
  step: Stage4StepId;
  snapshot: EngineSnapshot;
  isMobile: boolean;
  onUpdateEnvironment: (partial: Partial<WorldEnvironment>) => void;
  onToggleBloom: () => void;
  onToggleRealisticEnv: () => void;
  onStartPlay: () => void;
  onAdvance: (next: Stage4StepId) => void;
  onStartStage5?: () => void;
  onFinish: () => void;
  onSkip: () => void;
}

const ORDERED_STEPS: readonly Stage4StepId[] = [
  'try_sunset',
  'try_night',
  'toggle_fog',
  'toggle_lighting',
  'play_mood_test',
];

export const Stage4Tutorial: React.FC<Stage4TutorialProps> = React.memo(
  ({
    step,
    snapshot,
    isMobile,
    onUpdateEnvironment,
    onToggleBloom,
    onToggleRealisticEnv,
    onStartPlay,
    onAdvance,
    onStartStage5,
    onFinish,
    onSkip,
  }) => {
    const fogBaselineRef = useRef<boolean | null>(null);
    const lightingBaselineRef = useRef<{ bloom: boolean; realistic: boolean } | null>(null);

    const skyPreset = snapshot.environment.skyPreset ?? 'day';
    const fogEnabled = Boolean(snapshot.environment.fogEnabled);

    useEffect(() => {
      if (step === 'try_sunset' && skyPreset === 'sunset') {
        onAdvance('try_night');
      } else if (step === 'try_night' && skyPreset === 'night') {
        fogBaselineRef.current = fogEnabled;
        onAdvance('toggle_fog');
      } else if (step === 'toggle_fog') {
        if (fogBaselineRef.current === null) {
          fogBaselineRef.current = fogEnabled;
          return;
        }
        if (fogEnabled !== fogBaselineRef.current) {
          lightingBaselineRef.current = {
            bloom: snapshot.bloomEnabled,
            realistic: snapshot.realisticEnvironment,
          };
          onAdvance('toggle_lighting');
        }
      } else if (step === 'toggle_lighting') {
        if (!lightingBaselineRef.current) {
          lightingBaselineRef.current = {
            bloom: snapshot.bloomEnabled,
            realistic: snapshot.realisticEnvironment,
          };
          return;
        }
        if (
          snapshot.bloomEnabled !== lightingBaselineRef.current.bloom ||
          snapshot.realisticEnvironment !== lightingBaselineRef.current.realistic
        ) {
          onAdvance('play_mood_test');
        }
      } else if (step === 'play_mood_test' && snapshot.mode === 'play') {
        onAdvance('completed');
      }
    }, [
      step,
      skyPreset,
      fogEnabled,
      snapshot.bloomEnabled,
      snapshot.realisticEnvironment,
      snapshot.mode,
      onAdvance,
    ]);

    if (step === 'completed') {
      return (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Stage 4 クリア"
          style={{
            position: 'fixed',
            top: isMobile ? 'calc(max(8px, env(safe-area-inset-top)) + 52px)' : 64,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 45,
            width: isMobile ? 'calc(100% - 20px)' : 'min(430px, calc(100% - 24px))',
            borderRadius: 14,
            background: 'rgba(15, 23, 42, 0.94)',
            border: '1.5px solid rgba(251, 191, 36, 0.78)',
            boxShadow: '0 10px 30px rgba(0,0,0,0.45)',
            backdropFilter: 'blur(8px)',
            padding: '14px 16px',
            color: '#f1f5f9',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ fontSize: 16, fontWeight: 800, color: '#fbbf24' }}>
            🎉 Stage 4 クリア！光・影・世界観をマスター
          </div>
          <div style={{ fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.5 }}>
            時間帯・霧・Bloom・質感を変えるだけで、同じ広場でもまったく違う世界にできます。
            次は「ギミック・演出（VFX）」や「Python スクリプト」へ進んでみましょう！
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {onStartStage5 && (
              <button
                type="button"
                onClick={onStartStage5}
                style={{
                  flex: 1,
                  padding: '9px 13px',
                  borderRadius: 9,
                  border: 'none',
                  background: 'linear-gradient(135deg, #ec4899, #f97316)',
                  color: '#fff',
                  fontSize: 13,
                  fontWeight: 800,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                Stage 5（ギミック＆VFX）へ進む →
              </button>
            )}
            <button
              type="button"
              onClick={onFinish}
              style={{
                flex: onStartStage5 ? 0 : 1,
                padding: '9px 13px',
                borderRadius: 9,
                border: onStartStage5 ? '1px solid rgba(148,163,184,0.35)' : 'none',
                background: onStartStage5 ? 'rgba(30, 41, 59, 0.7)' : '#d97706',
                color: '#fff',
                fontSize: 13,
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {onStartStage5 ? '自由に作る' : 'このまま自由に編集する'}
            </button>
          </div>
        </div>
      );
    }

    const stepIndex = Math.max(0, ORDERED_STEPS.indexOf(step)) + 1;
    const total = ORDERED_STEPS.length;

    let title = '';
    let desc = '';
    let actionArea: React.ReactNode = null;

    if (step === 'try_sunset') {
      title = '空を「夕方（Sunset）」にしてみよう';
      desc = '同じステージでも空と太陽の色を変えるだけで一気にドラマチックになります。';
      actionArea = (
        <button
          type="button"
          onClick={() =>
            onUpdateEnvironment({
              skyPreset: 'sunset',
              backgroundColor: '#fb923c',
              ambientIntensity: 0.55,
              fogColor: '#fed7aa',
            })
          }
          style={primaryBtn('#ea580c')}
        >
          🌇 夕方に切り替える
        </button>
      );
    } else if (step === 'try_night') {
      title = '次は「夜（Night）」を試してみよう';
      desc = '夜にすると発光（Emissive）やライト・爆発エフェクトがさらに映えます。';
      actionArea = (
        <button
          type="button"
          onClick={() =>
            onUpdateEnvironment({
              skyPreset: 'night',
              backgroundColor: '#0f172a',
              ambientIntensity: 0.35,
              fogColor: '#1e293b',
            })
          }
          style={primaryBtn('#4f46e5')}
        >
          🌙 夜に切り替える
        </button>
      );
    } else if (step === 'toggle_fog') {
      title = 'フォグ（霧）をオン/オフしてみよう';
      desc = '遠くをぼかすフォグで、奥行き感や神秘的な空気感を演出できます。';
      actionArea = (
        <button
          type="button"
          onClick={() =>
            onUpdateEnvironment({
              fogEnabled: !fogEnabled,
              fogNear: 14,
              fogFar: 60,
            })
          }
          style={primaryBtn('#0284c7')}
        >
          🌫️ フォグを{fogEnabled ? 'オフ' : 'オン'}にする
        </button>
      );
    } else if (step === 'toggle_lighting') {
      title = 'Bloom やリアル環境を切り替えてみよう';
      desc = '光の滲み（Bloom）やリアル空/IBLを切り替えて見た目の違いを体感します。';
      actionArea = (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" onClick={onToggleBloom} style={primaryBtn('#eab308')}>
            ✨ Bloom: {snapshot.bloomEnabled ? 'ON → OFF' : 'OFF → ON'}
          </button>
          <button type="button" onClick={onToggleRealisticEnv} style={primaryBtn('#0ea5e9')}>
            🌤️ リアル環境: {snapshot.realisticEnvironment ? 'ON → OFF' : 'OFF → ON'}
          </button>
        </div>
      );
    } else if (step === 'play_mood_test') {
      title = '最後に ▶ PLAY で世界観を味わおう！';
      desc = '昼に戻して遊ぶこともできます。好きな雰囲気で歩いてみましょう！';
      actionArea = (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" onClick={onStartPlay} style={primaryBtn('#10b981')}>
            ▶ PLAY で試す
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateEnvironment({
                skyPreset: 'day',
                backgroundColor: '#7dd3fc',
                ambientIntensity: 0.7,
                fogColor: '#cfe8f7',
              })
            }
            style={secondaryBtn}
          >
            ☀️ 昼に戻す
          </button>
        </div>
      );
    }

    return (
      <div
        role="status"
        aria-live="polite"
        style={{
          position: 'fixed',
          top: isMobile ? 'calc(max(8px, env(safe-area-inset-top)) + 48px)' : 58,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 42,
          width: isMobile ? 'calc(100% - 20px)' : 'min(480px, calc(100% - 24px))',
          borderRadius: 13,
          background: 'rgba(15, 23, 42, 0.93)',
          border: '1.5px solid rgba(251, 191, 36, 0.72)',
          boxShadow: '0 10px 26px rgba(0,0,0,0.42)',
          backdropFilter: 'blur(8px)',
          padding: isMobile ? '10px 12px' : '12px 14px',
          color: '#f1f5f9',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 800,
                color: '#0f172a',
                background: '#fbbf24',
                borderRadius: 999,
                padding: '2px 8px',
              }}
            >
              Stage 4 · {stepIndex}/{total}
            </span>
            <strong style={{ fontSize: isMobile ? 13 : 14, color: '#f8fafc' }}>{title}</strong>
          </div>
          <button
            type="button"
            onClick={onSkip}
            style={{
              background: 'transparent',
              border: '1px solid rgba(148,163,184,0.35)',
              color: '#cbd5e1',
              borderRadius: 7,
              padding: '3px 8px',
              fontSize: 11,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            スキップ
          </button>
        </div>
        <div style={{ height: 3, borderRadius: 999, background: 'rgba(148,163,184,0.2)', overflow: 'hidden' }}>
          <div
            style={{
              height: '100%',
              width: `${(stepIndex / total) * 100}%`,
              background: 'linear-gradient(90deg, #fbbf24, #f97316)',
              transition: 'width 0.25s ease',
            }}
          />
        </div>
        <div style={{ fontSize: isMobile ? 12 : 12.5, color: '#cbd5e1', lineHeight: 1.4 }}>{desc}</div>
        <div>{actionArea}</div>
      </div>
    );
  }
);

Stage4Tutorial.displayName = 'Stage4Tutorial';

function primaryBtn(bg: string): React.CSSProperties {
  return {
    padding: '7px 12px',
    borderRadius: 8,
    border: 'none',
    background: bg,
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: 800,
    cursor: 'pointer',
    boxShadow: '0 3px 10px rgba(0,0,0,0.25)',
  };
}

const secondaryBtn: React.CSSProperties = {
  padding: '7px 12px',
  borderRadius: 8,
  border: '1px solid rgba(148, 163, 184, 0.45)',
  background: 'rgba(30, 41, 59, 0.72)',
  color: '#e2e8f0',
  fontSize: 12,
  fontWeight: 700,
  cursor: 'pointer',
};
