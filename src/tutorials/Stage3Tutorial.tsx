import React, { useEffect } from 'react';
import type { CameraMode, EngineSnapshot } from '../engine';

export type Stage3StepId =
  | 'switch_2d'
  | 'switch_3d'
  | 'focus_player'
  | 'try_fps'
  | 'play_camera_test'
  | 'completed';

export interface Stage3TutorialProps {
  step: Stage3StepId;
  snapshot: EngineSnapshot;
  isMobile: boolean;
  onSetCameraMode: (mode: CameraMode) => void;
  onFocusPlayer: () => void;
  onStartPlay: () => void;
  onAdvance: (next: Stage3StepId) => void;
  onStartStage4?: () => void;
  onFinish: () => void;
  onSkip: () => void;
}

const ORDERED_STEPS: readonly Stage3StepId[] = [
  'switch_2d',
  'switch_3d',
  'focus_player',
  'try_fps',
  'play_camera_test',
];

export const Stage3Tutorial: React.FC<Stage3TutorialProps> = React.memo(
  ({
    step,
    snapshot,
    isMobile,
    onSetCameraMode,
    onFocusPlayer,
    onStartPlay,
    onAdvance,
    onStartStage4,
    onFinish,
    onSkip,
  }) => {
    // 達成ゲート判定（Core Engine 無改造・snapshot 監視のみ）
    useEffect(() => {
      if (step === 'switch_2d' && snapshot.cameraMode === '2d') {
        onAdvance('switch_3d');
      } else if (step === 'switch_3d' && snapshot.cameraMode === '3d') {
        onAdvance('focus_player');
      } else if (step === 'try_fps' && snapshot.cameraMode === 'fps') {
        onAdvance('play_camera_test');
      } else if (step === 'play_camera_test' && snapshot.mode === 'play') {
        onAdvance('completed');
      }
    }, [step, snapshot.cameraMode, snapshot.mode, onAdvance]);

    if (step === 'completed') {
      return (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Stage 3 クリア"
          style={{
            position: 'fixed',
            top: isMobile ? 'calc(max(8px, env(safe-area-inset-top)) + 52px)' : 64,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 45,
            width: isMobile ? 'calc(100% - 20px)' : 'min(430px, calc(100% - 24px))',
            borderRadius: 14,
            background: 'rgba(15, 23, 42, 0.94)',
            border: '1.5px solid rgba(56, 189, 248, 0.78)',
            boxShadow: '0 10px 30px rgba(0,0,0,0.45)',
            backdropFilter: 'blur(8px)',
            padding: '14px 16px',
            color: '#f1f5f9',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ fontSize: 16, fontWeight: 800, color: '#38bdf8' }}>
            🎉 Stage 3 クリア！カメラと視点をマスター
          </div>
          <div style={{ fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.5 }}>
            2D・3D・フォーカス・FPS の切替ができるようになりました。
            次は「光・影・世界観（Stage 4）」に進んで雰囲気を演出しましょう！
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {onStartStage4 && (
              <button
                type="button"
                onClick={onStartStage4}
                style={{
                  flex: 1,
                  padding: '9px 13px',
                  borderRadius: 9,
                  border: 'none',
                  background: 'linear-gradient(135deg, #f59e0b, #ea580c)',
                  color: '#fff',
                  fontSize: 13,
                  fontWeight: 800,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                Stage 4（光・影）へ進む →
              </button>
            )}
            <button
              type="button"
              onClick={onFinish}
              style={{
                flex: onStartStage4 ? 0 : 1,
                padding: '9px 13px',
                borderRadius: 9,
                border: onStartStage4 ? '1px solid rgba(148,163,184,0.35)' : 'none',
                background: onStartStage4 ? 'rgba(30, 41, 59, 0.7)' : '#0284c7',
                color: '#fff',
                fontSize: 13,
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {onStartStage4 ? '自由に作る' : 'このまま自由に編集する'}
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

    if (step === 'switch_2d') {
      title = 'カメラを「2D」にしてみよう';
      desc = '2D 視点は横スクロールやパズルゲームにぴったりです。下のボタンで切り替えます。';
      actionArea = (
        <button type="button" onClick={() => onSetCameraMode('2d')} style={primaryBtn('#0284c7')}>
          📐 2D 視点に切り替える
        </button>
      );
    } else if (step === 'switch_3d') {
      title = '次は「3D」に戻してみよう';
      desc = isMobile
        ? '3D 視点ではドラッグで角度を変えて立体的にステージを確認できます。'
        : '3D 視点ではマウスドラッグで回転、ホイールでズームできます。';
      actionArea = (
        <button type="button" onClick={() => onSetCameraMode('3d')} style={primaryBtn('#2563eb')}>
          🧊 3D 視点に切り替える
        </button>
      );
    } else if (step === 'focus_player') {
      title = '主人公にカメラをフォーカスしよう';
      desc = isMobile
        ? '見失ったオブジェクトもワンタップで画面中央に呼び戻せます。'
        : '見失ったオブジェクトも「F」キーやボタンですぐ中央に合わせられます。';
      actionArea = (
        <button
          type="button"
          onClick={() => {
            onFocusPlayer();
            onAdvance('try_fps');
          }}
          style={primaryBtn('#0ea5e9')}
        >
          🎯 主人公にフォーカス (F)
        </button>
      );
    } else if (step === 'try_fps') {
      title = '「FPS（一人称）」視点も試してみよう';
      desc = 'キャラクターの目線で世界を見られるモードです。マイクラ風ゲームでも使います。';
      actionArea = (
        <button type="button" onClick={() => onSetCameraMode('fps')} style={primaryBtn('#8b5cf6')}>
          👀 FPS 視点に切り替える
        </button>
      );
    } else if (step === 'play_camera_test') {
      title = '最後に ▶ PLAY で視点を確認しよう！';
      desc = isMobile
        ? 'プレイ中は画面をなぞって見回せます。試しに動かしてみましょう！'
        : 'プレイ中はクリックで見回せます。好きな視点に切り替えて試しましょう！';
      actionArea = (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" onClick={onStartPlay} style={primaryBtn('#10b981')}>
            ▶ PLAY で試す
          </button>
          <button
            type="button"
            onClick={() => onSetCameraMode('3d')}
            style={secondaryBtn}
          >
            3D に戻して遊ぶ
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
          border: '1.5px solid rgba(56, 189, 248, 0.72)',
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
                background: '#38bdf8',
                borderRadius: 999,
                padding: '2px 8px',
              }}
            >
              Stage 3 · {stepIndex}/{total}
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
              background: 'linear-gradient(90deg, #38bdf8, #818cf8)',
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

Stage3Tutorial.displayName = 'Stage3Tutorial';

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
