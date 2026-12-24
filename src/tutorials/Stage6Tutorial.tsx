import React, { useEffect, useRef } from 'react';
import type { EngineSnapshot } from '../engine';

export type Stage6StepId =
  | 'place_script_obj'
  | 'inspect_script'
  | 'tweak_script'
  | 'play_script'
  | 'stop_script_test'
  | 'completed';

export interface Stage6TutorialProps {
  step: Stage6StepId;
  snapshot: EngineSnapshot;
  isMobile: boolean;
  onPlaceScriptCube: () => void;
  onSelectScriptCube: () => void;
  onQuickTweakScript: () => void;
  onStartPlay: () => void;
  onStopPlay: () => void;
  onAdvance: (next: Stage6StepId) => void;
  onStartStage7?: () => void;
  onFinish: () => void;
  onSkip: () => void;
}

const ORDERED_STEPS: readonly Stage6StepId[] = [
  'place_script_obj',
  'inspect_script',
  'tweak_script',
  'play_script',
  'stop_script_test',
];

function getFirstScriptCode(snapshot: EngineSnapshot): string | null {
  const ent = snapshot.entities.find((e) => Boolean(e.components?.script));
  if (!ent) return null;
  const sc = ent.components?.script as { code?: unknown } | undefined;
  return typeof sc?.code === 'string' ? sc.code : null;
}

export const Stage6Tutorial: React.FC<Stage6TutorialProps> = React.memo(
  ({
    step,
    snapshot,
    isMobile,
    onPlaceScriptCube,
    onSelectScriptCube,
    onQuickTweakScript,
    onStartPlay,
    onStopPlay,
    onAdvance,
    onStartStage7,
    onFinish,
    onSkip,
  }) => {
    const codeBaselineRef = useRef<string | null>(null);
    const scriptCode = getFirstScriptCode(snapshot);
    const hasScript = scriptCode !== null;

    useEffect(() => {
      if (step === 'place_script_obj' && hasScript) {
        onAdvance('inspect_script');
      } else if (step === 'tweak_script') {
        if (codeBaselineRef.current === null && scriptCode !== null) {
          codeBaselineRef.current = scriptCode;
          return;
        }
        if (codeBaselineRef.current !== null && scriptCode !== codeBaselineRef.current) {
          onAdvance('play_script');
        }
      } else if (step === 'play_script' && snapshot.mode === 'play') {
        onAdvance('stop_script_test');
      } else if (step === 'stop_script_test' && snapshot.mode === 'edit') {
        onAdvance('completed');
      }
    }, [step, hasScript, scriptCode, snapshot.mode, onAdvance]);

    if (step === 'completed') {
      return (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Stage 6 クリア"
          style={{
            position: 'fixed',
            top: isMobile ? 'calc(max(8px, env(safe-area-inset-top)) + 52px)' : 64,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 45,
            width: isMobile ? 'calc(100% - 20px)' : 'min(430px, calc(100% - 24px))',
            borderRadius: 14,
            background: 'rgba(15, 23, 42, 0.94)',
            border: '1.5px solid rgba(34, 211, 238, 0.78)',
            boxShadow: '0 10px 30px rgba(0,0,0,0.45)',
            backdropFilter: 'blur(8px)',
            padding: '14px 16px',
            color: '#f1f5f9',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ fontSize: 16, fontWeight: 800, color: '#22d3ee' }}>
            🎉 Stage 6 クリア！Python スクリプト入門完了
          </div>
          <div style={{ fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.5 }}>
            Python コードでオブジェクトを動かし、書き換えて結果が変わるところまで体験できました！
            次は最終章「MCP・AI 連携（Stage 7）」で AI と一緒にゲームを作る流れを体験できます。
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {onStartStage7 && (
              <button
                type="button"
                onClick={onStartStage7}
                style={{
                  flex: 1,
                  padding: '9px 13px',
                  borderRadius: 9,
                  border: 'none',
                  background: 'linear-gradient(135deg, #06b6d4, #6366f1)',
                  color: '#fff',
                  fontSize: 13,
                  fontWeight: 800,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                Stage 7（MCP・AI）へ進む →
              </button>
            )}
            <button
              type="button"
              onClick={onFinish}
              style={{
                flex: onStartStage7 ? 0 : 1,
                padding: '9px 13px',
                borderRadius: 9,
                border: onStartStage7 ? '1px solid rgba(148,163,184,0.35)' : 'none',
                background: onStartStage7 ? 'rgba(30, 41, 59, 0.7)' : '#0891b2',
                color: '#fff',
                fontSize: 13,
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {onStartStage7 ? '自由に作る' : 'このまま自由に編集する'}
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

    if (step === 'place_script_obj') {
      title = 'Python スクリプト付きキューブを置こう';
      desc = 'くるくる回って上下に浮かぶ「Script Cube」を広場に追加します。';
      actionArea = (
        <button type="button" onClick={onPlaceScriptCube} style={primaryBtn('#0891b2')}>
          ＋ Script Cube を置く
        </button>
      );
    } else if (step === 'inspect_script') {
      title = 'コードの中身を確認してみよう';
      desc = 'キューブを選択して、Python スクリプトがどこに入っているか見てみます。';
      actionArea = (
        <button
          type="button"
          onClick={() => {
            onSelectScriptCube();
            codeBaselineRef.current = scriptCode;
            onAdvance('tweak_script');
          }}
          style={primaryBtn('#0284c7')}
        >
          📜 Script を開いて確認する
        </button>
      );
    } else if (step === 'tweak_script') {
      title = 'コードを 1 か所書き換えてみよう';
      desc = 'Inspector で直接編集しても、下のボタンで高速回転版に書き換えても OK です。';
      actionArea = (
        <button type="button" onClick={onQuickTweakScript} style={primaryBtn('#6366f1')}>
          ⚡ 回転スピードを 3 倍にする
        </button>
      );
    } else if (step === 'play_script') {
      title = '▶ PLAY で Python を実行しよう！';
      desc = '初回は Pyodide（Python 実行環境）の読込で数秒かかることがあります。';
      actionArea = (
        <button type="button" onClick={onStartPlay} style={primaryBtn('#10b981')}>
          ▶ PLAY で実行する
        </button>
      );
    } else if (step === 'stop_script_test') {
      title = '動きを見たら ■ STOP で戻ろう';
      desc = '書き換えたとおりに速く回っていたら大成功です！';
      actionArea = (
        <button type="button" onClick={onStopPlay} style={primaryBtn('#ef4444')}>
          ■ STOP で編集に戻る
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
          border: '1.5px solid rgba(34, 211, 238, 0.72)',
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
                background: '#22d3ee',
                borderRadius: 999,
                padding: '2px 8px',
              }}
            >
              Stage 6 · {stepIndex}/{total}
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
              background: 'linear-gradient(90deg, #22d3ee, #818cf8)',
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

Stage6Tutorial.displayName = 'Stage6Tutorial';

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
