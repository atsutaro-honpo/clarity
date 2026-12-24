import React, { useEffect, useRef } from 'react';
import type { EngineSnapshot } from '../engine';

export type Stage5StepId =
  | 'place_enemy'
  | 'place_emitter'
  | 'test_vfx_burst'
  | 'add_ui_widget'
  | 'play_gimmick_test'
  | 'completed';

export interface Stage5TutorialProps {
  step: Stage5StepId;
  snapshot: EngineSnapshot;
  isMobile: boolean;
  onPlaceEnemy: () => void;
  onPlaceEmitter: () => void;
  onOpenVfxStudio: () => void;
  onQuickFireExplosion: () => void;
  onAddUiWidget: () => void;
  onStartPlay: () => void;
  onAdvance: (next: Stage5StepId) => void;
  onStartStage6?: () => void;
  onFinish: () => void;
  onSkip: () => void;
}

const ORDERED_STEPS: readonly Stage5StepId[] = [
  'place_enemy',
  'place_emitter',
  'test_vfx_burst',
  'add_ui_widget',
  'play_gimmick_test',
];

export const Stage5Tutorial: React.FC<Stage5TutorialProps> = React.memo(
  ({
    step,
    snapshot,
    isMobile,
    onPlaceEnemy,
    onPlaceEmitter,
    onOpenVfxStudio,
    onQuickFireExplosion,
    onAddUiWidget,
    onStartPlay,
    onAdvance,
    onStartStage6,
    onFinish,
    onSkip,
  }) => {
    const widgetBaselineRef = useRef<number | null>(null);

    const hasEnemy = snapshot.entities.some(
      (e) => e.tag === 'enemy' || Boolean(e.components?.patrol) || Boolean(e.components?.hazard)
    );
    const hasEmitter = snapshot.entities.some((e) => Boolean(e.components?.particleEmitter));

    useEffect(() => {
      if (step === 'place_enemy' && hasEnemy) {
        onAdvance('place_emitter');
      } else if (step === 'place_emitter' && hasEmitter) {
        onAdvance('test_vfx_burst');
      } else if (step === 'add_ui_widget') {
        if (widgetBaselineRef.current === null) {
          widgetBaselineRef.current = snapshot.uiWidgets.length;
          return;
        }
        if (snapshot.uiWidgets.length > widgetBaselineRef.current) {
          onAdvance('play_gimmick_test');
        }
      } else if (step === 'play_gimmick_test' && snapshot.mode === 'play') {
        onAdvance('completed');
      }
    }, [step, hasEnemy, hasEmitter, snapshot.uiWidgets.length, snapshot.mode, onAdvance]);

    if (step === 'completed') {
      return (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Stage 5 クリア"
          style={{
            position: 'fixed',
            top: isMobile ? 'calc(max(8px, env(safe-area-inset-top)) + 52px)' : 64,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 45,
            width: isMobile ? 'calc(100% - 20px)' : 'min(430px, calc(100% - 24px))',
            borderRadius: 14,
            background: 'rgba(15, 23, 42, 0.94)',
            border: '1.5px solid rgba(244, 114, 182, 0.78)',
            boxShadow: '0 10px 30px rgba(0,0,0,0.45)',
            backdropFilter: 'blur(8px)',
            padding: '14px 16px',
            color: '#f1f5f9',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ fontSize: 16, fontWeight: 800, color: '#f472b6' }}>
            🎉 Stage 5 クリア！ギミック＆演出をマスター
          </div>
          <div style={{ fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.5 }}>
            動く敵・パーティクル演出・爆発テスト・画面 UI をすべて組み込めました！
            次は「Python スクリプト入門（Stage 6）」でルールを自由にコード化しましょう。
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {onStartStage6 && (
              <button
                type="button"
                onClick={onStartStage6}
                style={{
                  flex: 1,
                  padding: '9px 13px',
                  borderRadius: 9,
                  border: 'none',
                  background: 'linear-gradient(135deg, #0891b2, #6366f1)',
                  color: '#fff',
                  fontSize: 13,
                  fontWeight: 800,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                Stage 6（Python）へ進む →
              </button>
            )}
            <button
              type="button"
              onClick={onFinish}
              style={{
                flex: onStartStage6 ? 0 : 1,
                padding: '9px 13px',
                borderRadius: 9,
                border: onStartStage6 ? '1px solid rgba(148,163,184,0.35)' : 'none',
                background: onStartStage6 ? 'rgba(30, 41, 59, 0.7)' : '#db2777',
                color: '#fff',
                fontSize: 13,
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {onStartStage6 ? '自由に作る' : 'このまま自由に編集する'}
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

    if (step === 'place_enemy') {
      title = '動く敵（パトロール）を置こう';
      desc = '左右に動いて踏める敵（Patrol + Hazard）を配置してゲーム性を足します。';
      actionArea = (
        <button type="button" onClick={onPlaceEnemy} style={primaryBtn('#ef4444')}>
          ＋ 動く敵を置く
        </button>
      );
    } else if (step === 'place_emitter') {
      title = 'パーティクル発生器（VFX）を置こう';
      desc = '炎や魔法の粒子を出し続けるギミックを配置して画面をリッチにします。';
      actionArea = (
        <button type="button" onClick={onPlaceEmitter} style={primaryBtn('#f97316')}>
          ＋ VFX エミッタを置く
        </button>
      );
    } else if (step === 'test_vfx_burst') {
      title = '爆発エフェクトを試してみよう';
      desc = 'VFX Studio で自分好みに調整するか、ワンタップでシーンに爆発を発射します。';
      actionArea = (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => {
              onQuickFireExplosion();
              onAdvance('add_ui_widget');
            }}
            style={primaryBtn('#ea580c')}
          >
            💥 テスト爆発を発射
          </button>
          <button
            type="button"
            onClick={() => {
              onOpenVfxStudio();
              onAdvance('add_ui_widget');
            }}
            style={secondaryBtn}
          >
            ✨ VFX Studio を開く
          </button>
        </div>
      );
    } else if (step === 'add_ui_widget') {
      title = '画面 UI（ラベル）を 1 つ追加しよう';
      desc = 'タイトルや操作ヒント、ステータス表示などを画面上に重ねられます。';
      actionArea = (
        <button type="button" onClick={onAddUiWidget} style={primaryBtn('#a855f7')}>
          ＋ UI ラベルを追加する
        </button>
      );
    } else if (step === 'play_gimmick_test') {
      title = '最後に ▶ PLAY で全部動かそう！';
      desc = '敵をよけたり踏んだりしながら、演出と UI を確認してみましょう。';
      actionArea = (
        <button type="button" onClick={onStartPlay} style={primaryBtn('#10b981')}>
          ▶ PLAY でテストする
        </button>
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
          border: '1.5px solid rgba(244, 114, 182, 0.72)',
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
                background: '#f472b6',
                borderRadius: 999,
                padding: '2px 8px',
              }}
            >
              Stage 5 · {stepIndex}/{total}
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
              background: 'linear-gradient(90deg, #f472b6, #fb923c)',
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

Stage5Tutorial.displayName = 'Stage5Tutorial';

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
