import React from 'react';
import type { EngineSnapshot } from '../engine';

export type Stage7StepId =
  | 'overview_mcp'
  | 'inspect_scene_json'
  | 'ai_spawn_demo'
  | 'review_commands'
  | 'completed';

export interface Stage7TutorialProps {
  step: Stage7StepId;
  snapshot: EngineSnapshot;
  isMobile: boolean;
  onCopySceneJson: () => void;
  onSpawnAiDemoObject: () => void;
  onAdvance: (next: Stage7StepId) => void;
  onOpenObjectStudio?: () => void;
  onFinish: () => void;
  onSkip: () => void;
}

const ORDERED_STEPS: readonly Stage7StepId[] = [
  'overview_mcp',
  'inspect_scene_json',
  'ai_spawn_demo',
  'review_commands',
];

export const Stage7Tutorial: React.FC<Stage7TutorialProps> = React.memo(
  ({
    step,
    snapshot,
    isMobile,
    onCopySceneJson,
    onSpawnAiDemoObject,
    onAdvance,
    onOpenObjectStudio,
    onFinish,
    onSkip,
  }) => {
    if (step === 'completed') {
      return (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Stage 7 クリア"
          style={{
            position: 'fixed',
            top: isMobile ? 'calc(max(8px, env(safe-area-inset-top)) + 52px)' : 64,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 45,
            width: isMobile ? 'calc(100% - 20px)' : 'min(440px, calc(100% - 24px))',
            borderRadius: 14,
            background: 'rgba(15, 23, 42, 0.95)',
            border: '1.5px solid rgba(129, 140, 248, 0.82)',
            boxShadow: '0 12px 34px rgba(0,0,0,0.5)',
            backdropFilter: 'blur(8px)',
            padding: '15px 16px',
            color: '#f1f5f9',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ fontSize: 16.5, fontWeight: 800, color: '#a5b4fc' }}>
            🏆 Stage 1〜7 完走！おめでとうございます
          </div>
          <div style={{ fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.55 }}>
            広場での基本操作から、配置・カメラ・光/影・VFX・Python スクリプト・MCP/AI 連携まで
            一通りマスターできました！ここからは自由制作タイムです。
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {onOpenObjectStudio && (
              <button
                type="button"
                onClick={onOpenObjectStudio}
                style={{
                  flex: 1,
                  padding: '9px 13px',
                  borderRadius: 9,
                  border: 'none',
                  background: 'linear-gradient(135deg, #10b981, #0ea5e9)',
                  color: '#fff',
                  fontSize: 13,
                  fontWeight: 800,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                🧊 Object Studio を開く
              </button>
            )}
            <button
              type="button"
              onClick={onFinish}
              style={{
                flex: onOpenObjectStudio ? 0 : 1,
                padding: '9px 13px',
                borderRadius: 9,
                border: onOpenObjectStudio ? '1px solid rgba(148,163,184,0.35)' : 'none',
                background: onOpenObjectStudio ? 'rgba(30, 41, 59, 0.7)' : '#4f46e5',
                color: '#fff',
                fontSize: 13,
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {onOpenObjectStudio ? '自由に作る' : '完了して自由に作る'}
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

    if (step === 'overview_mcp') {
      title = 'Clarity は JSON × MCP で AI と繋がる';
      desc = `現在のシーンには ${snapshot.entities.length} 個のオブジェクトがあり、すべて軽量な JSON データで表現されています。外部 AI はこの JSON を読んで安全にステージを改造できます。`;
      actionArea = (
        <button
          type="button"
          onClick={() => onAdvance('inspect_scene_json')}
          style={primaryBtn('#6366f1')}
        >
          次へ（シーン JSON を確認） →
        </button>
      );
    } else if (step === 'inspect_scene_json') {
      title = 'シーン全体を JSON でコピーしてみよう';
      desc = 'コピーした JSON はバックアップや AI への相談（「このステージを難しくして」等）にそのまま使えます。';
      actionArea = (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => {
              onCopySceneJson();
              onAdvance('ai_spawn_demo');
            }}
            style={primaryBtn('#4f46e5')}
          >
            📋 シーン JSON をコピー
          </button>
          <button
            type="button"
            onClick={() => onAdvance('ai_spawn_demo')}
            style={secondaryBtn}
          >
            スキップして次へ
          </button>
        </div>
      );
    } else if (step === 'ai_spawn_demo') {
      title = 'AI 操作イメージを体験してみよう';
      desc = 'MCP サーバー（npm run mcp）を使うと、AI がこんなふうにオブジェクトを自動で追加・調整できます。';
      actionArea = (
        <button
          type="button"
          onClick={() => {
            onSpawnAiDemoObject();
            onAdvance('review_commands');
          }}
          style={primaryBtn('#8b5cf6')}
        >
          🤖 AI による自動配置を体験する
        </button>
      );
    } else if (step === 'review_commands') {
      title = 'ローカルでの MCP 接続コマンド';
      desc = 'PC でリポジトリを開き、`npm run mcp` で MCP サーバーを起動すると、対応 AI ツールから Clarity を直接操作できます。';
      actionArea = (
        <button
          type="button"
          onClick={() => onAdvance('completed')}
          style={primaryBtn('#10b981')}
        >
          🏆 Stage 7 を完了する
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
          width: isMobile ? 'calc(100% - 20px)' : 'min(490px, calc(100% - 24px))',
          borderRadius: 13,
          background: 'rgba(15, 23, 42, 0.94)',
          border: '1.5px solid rgba(129, 140, 248, 0.72)',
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
                background: '#a5b4fc',
                borderRadius: 999,
                padding: '2px 8px',
              }}
            >
              Stage 7 · {stepIndex}/{total}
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
              background: 'linear-gradient(90deg, #818cf8, #22d3ee)',
              transition: 'width 0.25s ease',
            }}
          />
        </div>
        <div style={{ fontSize: isMobile ? 12 : 12.5, color: '#cbd5e1', lineHeight: 1.45 }}>{desc}</div>
        <div>{actionArea}</div>
      </div>
    );
  }
);

Stage7Tutorial.displayName = 'Stage7Tutorial';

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
