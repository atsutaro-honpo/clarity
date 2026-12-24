import React, { useEffect, useRef } from 'react';
import type { EngineSnapshot } from '../engine';

export type Stage2StepId =
  | 'place_box'
  | 'place_decor_or_pad'
  | 'move_or_scale'
  | 'duplicate_object'
  | 'play_test'
  | 'completed';

export interface Stage2TransformSnapshot {
  id: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
}

export interface Stage2TutorialProps {
  step: Stage2StepId;
  snapshot: EngineSnapshot;
  isMobile: boolean;
  onPlaceBox: () => void;
  onPlaceJumpPad: () => void;
  onPlaceTree: () => void;
  onQuickMoveBox: () => void;
  onQuickDuplicate: () => void;
  onStartPlay: () => void;
  onAdvance: (next: Stage2StepId) => void;
  onStartStage3?: () => void;
  onFinish: () => void;
  onSkip: () => void;
}

const ORDERED_STEPS: readonly Stage2StepId[] = [
  'place_box',
  'place_decor_or_pad',
  'move_or_scale',
  'duplicate_object',
  'play_test',
];

function captureTransforms(snapshot: EngineSnapshot): Stage2TransformSnapshot[] {
  return snapshot.entities.map((e) => ({
    id: e.id,
    x: e.transform.x,
    y: e.transform.y,
    z: e.transform.z,
    w: e.transform.width,
    h: e.transform.height,
    d: e.transform.depth,
  }));
}

function hasAnyTransformChanged(
  snapshot: EngineSnapshot,
  baseline: Stage2TransformSnapshot[] | null
): boolean {
  if (!baseline) return false;
  for (const prev of baseline) {
    const cur = snapshot.entities.find((e) => e.id === prev.id);
    if (!cur) continue;
    const t = cur.transform;
    const moved =
      Math.abs(t.x - prev.x) > 0.05 ||
      Math.abs(t.y - prev.y) > 0.05 ||
      Math.abs(t.z - prev.z) > 0.05 ||
      Math.abs(t.width - prev.w) > 0.05 ||
      Math.abs(t.height - prev.h) > 0.05 ||
      Math.abs(t.depth - prev.d) > 0.05;
    if (moved) return true;
  }
  return false;
}

export const Stage2Tutorial: React.FC<Stage2TutorialProps> = React.memo(
  ({
    step,
    snapshot,
    isMobile,
    onPlaceBox,
    onPlaceJumpPad,
    onPlaceTree,
    onQuickMoveBox,
    onQuickDuplicate,
    onStartPlay,
    onAdvance,
    onStartStage3,
    onFinish,
    onSkip,
  }) => {
    const boxBaselineRef = useRef<number | null>(null);
    const decorBaselineRef = useRef<number | null>(null);
    const transformBaselineRef = useRef<Stage2TransformSnapshot[] | null>(null);
    const dupBaselineRef = useRef<number | null>(null);

    useEffect(() => {
      const count = snapshot.entities.length;

      if (step === 'place_box') {
        if (boxBaselineRef.current === null) {
          boxBaselineRef.current = count;
          return;
        }
        if (count > boxBaselineRef.current) {
          decorBaselineRef.current = count;
          onAdvance('place_decor_or_pad');
        }
      } else if (step === 'place_decor_or_pad') {
        if (decorBaselineRef.current === null) {
          decorBaselineRef.current = count;
          return;
        }
        if (count > decorBaselineRef.current) {
          transformBaselineRef.current = captureTransforms(snapshot);
          onAdvance('move_or_scale');
        }
      } else if (step === 'move_or_scale') {
        if (!transformBaselineRef.current) {
          transformBaselineRef.current = captureTransforms(snapshot);
          return;
        }
        if (hasAnyTransformChanged(snapshot, transformBaselineRef.current)) {
          dupBaselineRef.current = count;
          onAdvance('duplicate_object');
        }
      } else if (step === 'duplicate_object') {
        if (dupBaselineRef.current === null) {
          dupBaselineRef.current = count;
          return;
        }
        if (count > dupBaselineRef.current) {
          onAdvance('play_test');
        }
      } else if (step === 'play_test' && snapshot.mode === 'play') {
        onAdvance('completed');
      }
    }, [step, snapshot, onAdvance]);

    if (step === 'completed') {
      return (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Stage 2 クリア"
          style={{
            position: 'fixed',
            top: isMobile ? 'calc(max(8px, env(safe-area-inset-top)) + 52px)' : 64,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 45,
            width: isMobile ? 'calc(100% - 20px)' : 'min(430px, calc(100% - 24px))',
            borderRadius: 14,
            background: 'rgba(15, 23, 42, 0.94)',
            border: '1.5px solid rgba(52, 211, 153, 0.75)',
            boxShadow: '0 10px 30px rgba(0,0,0,0.45)',
            backdropFilter: 'blur(8px)',
            padding: '14px 16px',
            color: '#f1f5f9',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ fontSize: 16, fontWeight: 800, color: '#34d399' }}>
            🎉 Stage 2 クリア！ステージ作りの基本をマスター
          </div>
          <div style={{ fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.5 }}>
            配置・装飾・移動・複製を組み合わせて自分だけのステージが作れました。
            次の候補は「カメラと視点（Stage 3）」や「8頭身キャラ」です！
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {onStartStage3 && (
              <button
                type="button"
                onClick={onStartStage3}
                style={{
                  flex: 1,
                  padding: '9px 13px',
                  borderRadius: 9,
                  border: 'none',
                  background: 'linear-gradient(135deg, #0284c7, #2563eb)',
                  color: '#fff',
                  fontSize: 13,
                  fontWeight: 800,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                Stage 3（カメラ）へ進む →
              </button>
            )}
            <button
              type="button"
              onClick={onFinish}
              style={{
                flex: onStartStage3 ? 0 : 1,
                padding: '9px 13px',
                borderRadius: 9,
                border: onStartStage3 ? '1px solid rgba(148,163,184,0.35)' : 'none',
                background: onStartStage3 ? 'rgba(30, 41, 59, 0.7)' : '#10b981',
                color: '#fff',
                fontSize: 13,
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {onStartStage3 ? '自由に作る' : 'このまま自由に編集する'}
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

    if (step === 'place_box') {
      title = 'ブロック（障害物）を 1 個置こう';
      desc = '下のボタンか、編集パネルの Part Palette から「+ Box」を追加します。';
      actionArea = (
        <button type="button" onClick={onPlaceBox} style={primaryBtn('#f97316')}>
          ＋ ブロックを置く
        </button>
      );
    } else if (step === 'place_decor_or_pad') {
      title = 'ジャンプ台か木を置いてみよう';
      desc = 'ギミックや自然パーツを足すと、ステージに一気にメリハリが出ます。';
      actionArea = (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" onClick={onPlaceJumpPad} style={primaryBtn('#0284c7')}>
            ＋ ジャンプ台を置く
          </button>
          <button type="button" onClick={onPlaceTree} style={primaryBtn('#16a34a')}>
            ＋ 木を置く
          </button>
        </div>
      );
    } else if (step === 'move_or_scale') {
      title = '置いたオブジェクトを動かそう / 変えよう';
      desc = isMobile
        ? '下のボタンで位置を動かしたり、オブジェクトを選んでサイズ調整できます。'
        : 'オブジェクトを選んで W/E/R ギズモで動かすか、下のボタンで移動を試します。';
      actionArea = (
        <button type="button" onClick={onQuickMoveBox} style={primaryBtn('#8b5cf6')}>
          ↔ ブロックを少し動かす・大きくする
        </button>
      );
    } else if (step === 'duplicate_object') {
      title = '複製して数を増やしてみよう';
      desc = '同じパーツを複製すれば、壁・足場・並木道があっという間に作れます。';
      actionArea = (
        <button type="button" onClick={onQuickDuplicate} style={primaryBtn('#0ea5e9')}>
          📋 オブジェクトを複製する
        </button>
      );
    } else if (step === 'play_test') {
      title = '最後に ▶ PLAY でステージを走ろう！';
      desc = '配置したブロックやジャンプ台がゲームに反映されているか試します。';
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
          border: '1.5px solid rgba(251, 146, 60, 0.72)',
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
                background: '#fb923c',
                borderRadius: 999,
                padding: '2px 8px',
              }}
            >
              Stage 2 · {stepIndex}/{total}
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
              background: 'linear-gradient(90deg, #fb923c, #facc15)',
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

Stage2Tutorial.displayName = 'Stage2Tutorial';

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
