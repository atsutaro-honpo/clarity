import React, { useEffect, useRef } from 'react';
import type { EngineSnapshot, SkyPreset } from '../engine';

export type Stage1StepId =
  | 'choose_mode'
  | 'place_player'
  | 'first_play'
  | 'stop_play'
  | 'place_goal_coin'
  | 'tweak_rule'
  | 'final_play'
  | 'completed';

export interface Stage1Baseline {
  skyPreset: SkyPreset;
  playerColor: string | null;
  playerSpeed: number | null;
}

export interface Stage1TutorialProps {
  step: Stage1StepId;
  snapshot: EngineSnapshot;
  isMobile: boolean;
  onSelectDifficulty: (mode: 'beginner' | 'standard' | 'engineer') => void;
  onPlacePlayer: () => void;
  onStartPlay: () => void;
  onStopPlay: () => void;
  onPlaceCoin: () => void;
  onPlaceGoal: () => void;
  onQuickTweakSpeed: () => void;
  onQuickTweakSunset: () => void;
  onAdvance: (next: Stage1StepId) => void;
  onStartStage2?: () => void;
  onFinish: () => void;
  onSkip: () => void;
}

const ORDERED_GATE_STEPS: readonly Stage1StepId[] = [
  'place_player',
  'first_play',
  'stop_play',
  'place_goal_coin',
  'tweak_rule',
  'final_play',
];

export function hasPlayerEntity(snapshot: EngineSnapshot): boolean {
  return snapshot.entities.some(
    (e) => e.tag === 'player' || Boolean(e.components?.playerControl)
  );
}

export function hasCoinEntity(snapshot: EngineSnapshot): boolean {
  return snapshot.entities.some((e) => e.tag === 'coin');
}

export function hasGoalEntity(snapshot: EngineSnapshot): boolean {
  return snapshot.entities.some((e) => e.tag === 'goal');
}

export function captureStage1Baseline(snapshot: EngineSnapshot): Stage1Baseline {
  const player = snapshot.entities.find(
    (e) => e.tag === 'player' || Boolean(e.components?.playerControl)
  );
  const pc = player?.components?.playerControl as { moveSpeed?: number } | undefined;
  return {
    skyPreset: snapshot.environment.skyPreset ?? 'day',
    playerColor: player?.renderable.color ?? null,
    playerSpeed: typeof pc?.moveSpeed === 'number' ? pc.moveSpeed : null,
  };
}

export function hasTweakedRule(snapshot: EngineSnapshot, baseline: Stage1Baseline | null): boolean {
  if (!baseline) return false;
  const skyNow = snapshot.environment.skyPreset ?? 'day';
  if (skyNow !== baseline.skyPreset) return true;
  const player = snapshot.entities.find(
    (e) => e.tag === 'player' || Boolean(e.components?.playerControl)
  );
  if (!player) return false;
  if (baseline.playerColor !== null && player.renderable.color !== baseline.playerColor) {
    return true;
  }
  const pc = player.components?.playerControl as { moveSpeed?: number } | undefined;
  if (
    baseline.playerSpeed !== null &&
    typeof pc?.moveSpeed === 'number' &&
    Math.abs(pc.moveSpeed - baseline.playerSpeed) > 0.01
  ) {
    return true;
  }
  return false;
}

export const Stage1Tutorial: React.FC<Stage1TutorialProps> = React.memo(
  ({
    step,
    snapshot,
    isMobile,
    onSelectDifficulty,
    onPlacePlayer,
    onStartPlay,
    onStopPlay,
    onPlaceCoin,
    onPlaceGoal,
    onQuickTweakSpeed,
    onQuickTweakSunset,
    onAdvance,
    onStartStage2,
    onFinish,
    onSkip,
  }) => {
    const baselineRef = useRef<Stage1Baseline | null>(null);

    const hasPlayer = hasPlayerEntity(snapshot);
    const hasCoin = hasCoinEntity(snapshot);
    const hasGoal = hasGoalEntity(snapshot);

    // 達成ゲート判定（Engine 本体は改造せず、snapshot を外から監視する）
    useEffect(() => {
      if (step === 'place_player' && hasPlayer) {
        onAdvance('first_play');
      } else if (step === 'first_play' && snapshot.mode === 'play') {
        onAdvance('stop_play');
      } else if (step === 'stop_play' && snapshot.mode === 'edit') {
        onAdvance('place_goal_coin');
      } else if (step === 'place_goal_coin' && hasCoin && hasGoal) {
        baselineRef.current = captureStage1Baseline(snapshot);
        onAdvance('tweak_rule');
      } else if (step === 'tweak_rule') {
        if (!baselineRef.current) {
          baselineRef.current = captureStage1Baseline(snapshot);
        }
        if (hasTweakedRule(snapshot, baselineRef.current)) {
          onAdvance('final_play');
        }
      } else if (step === 'final_play' && snapshot.mode === 'play') {
        onAdvance('completed');
      }
    }, [step, snapshot, hasPlayer, hasCoin, hasGoal, onAdvance]);

    // 最初のモード選択モーダル（入門 = 達成ゲート型チュートリアル / 標準・エンジニア = 空の広場へ直行）
    if (step === 'choose_mode') {
      const options: ReadonlyArray<{
        id: 'beginner' | 'standard' | 'engineer';
        label: string;
        badge: string;
        desc: string;
        accent: string;
      }> = [
        {
          id: 'beginner',
          label: '🌱 入門（チュートリアルから始める）',
          badge: 'おすすめ · 約3分',
          desc: 'だだっ広い広場に「キャラ → 移動 → コイン/ゴール → ルール変更」を1ステップずつ体験します。',
          accent: '#10b981',
        },
        {
          id: 'standard',
          label: '🧭 標準（空の広場から自由に作る）',
          badge: '経験者向け',
          desc: 'チュートリアルをスキップして、シンプルな広場からすぐ編集を始めます。',
          accent: '#38bdf8',
        },
        {
          id: 'engineer',
          label: '🛠️ エンジニア（フル機能モード）',
          badge: '上級者向け',
          desc: 'コード・物理・詳細設定が使える状態で空の広場から始めます。',
          accent: '#a78bfa',
        },
      ];

      return (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="はじめに"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 60,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            background: 'rgba(2, 6, 23, 0.72)',
            backdropFilter: 'blur(4px)',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 440,
              borderRadius: 16,
              background: 'linear-gradient(180deg, #0f172a 0%, #111c33 100%)',
              border: '1px solid rgba(56, 189, 248, 0.45)',
              boxShadow: '0 20px 50px rgba(0,0,0,0.55)',
              padding: isMobile ? '18px 15px' : '22px 22px',
              color: '#f1f5f9',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 18, color: '#f8fafc' }}>Clarity Studio へようこそ</strong>
              <button
                type="button"
                onClick={onSkip}
                style={{
                  background: 'transparent',
                  border: '1px solid rgba(148,163,184,0.35)',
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
            <div style={{ fontSize: 13, color: '#cbd5e1', lineHeight: 1.5 }}>
              難易度と進め方を選んでください。あとからいつでも切り替えられます。
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectDifficulty(opt.id)}
                  style={{
                    width: '100%',
                    padding: '11px 12px',
                    borderRadius: 11,
                    border: `1.5px solid ${opt.accent}88`,
                    background: 'rgba(30, 41, 59, 0.65)',
                    color: '#f8fafc',
                    cursor: 'pointer',
                    textAlign: 'left',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 3,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 13.5, fontWeight: 800 }}>{opt.label}</span>
                    <span
                      style={{
                        fontSize: 10.5,
                        fontWeight: 700,
                        color: opt.accent,
                        background: 'rgba(15, 23, 42, 0.65)',
                        borderRadius: 999,
                        padding: '1px 7px',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {opt.badge}
                    </span>
                  </div>
                  <span style={{ fontSize: 11.5, color: '#cbd5e1', lineHeight: 1.35 }}>
                    {opt.desc}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      );
    }

    // 完了モーダル
    if (step === 'completed') {
      return (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Stage 1 クリア"
          style={{
            position: 'fixed',
            top: isMobile ? 'calc(max(8px, env(safe-area-inset-top)) + 52px)' : 64,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 45,
            width: isMobile ? 'calc(100% - 20px)' : 'min(420px, calc(100% - 24px))',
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
            🎉 Stage 1 クリア！最初のゲームが作れました
          </div>
          <div style={{ fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.5 }}>
            広場にキャラを置き、動かして、目標を足し、ルールまで変えられました。
            次はこの広場に自由にパーツを増やして遊んでみてください！
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {onStartStage2 && (
              <button
                type="button"
                onClick={onStartStage2}
                style={{
                  flex: 1,
                  padding: '10px 14px',
                  borderRadius: 9,
                  border: 'none',
                  background: 'linear-gradient(135deg, #f97316, #ea580c)',
                  color: '#fff',
                  fontSize: 13.5,
                  fontWeight: 800,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                Stage 2（配置）へ進む →
              </button>
            )}
            <button
              type="button"
              onClick={onFinish}
              style={{
                flex: onStartStage2 ? 0 : 1,
                padding: '10px 14px',
                borderRadius: 9,
                border: onStartStage2 ? '1px solid rgba(148,163,184,0.35)' : 'none',
                background: onStartStage2
                  ? 'rgba(30, 41, 59, 0.7)'
                  : 'linear-gradient(135deg, #10b981, #059669)',
                color: '#fff',
                fontSize: 13.5,
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {onStartStage2 ? '自由に作る' : 'このまま自由に編集する'}
            </button>
          </div>
        </div>
      );
    }

    const stepIndex = Math.max(0, ORDERED_GATE_STEPS.indexOf(step)) + 1;
    const total = ORDERED_GATE_STEPS.length;

    let title = '';
    let desc = '';
    let actionArea: React.ReactNode = null;

    if (step === 'place_player') {
      title = 'まずは主人公を広場に置こう';
      desc = '下のボタンを押すと、広場の中央にキャラクターが配置されます。';
      actionArea = (
        <button type="button" onClick={onPlacePlayer} style={primaryBtn('#10b981')}>
          ＋ 主人公を配置する
        </button>
      );
    } else if (step === 'first_play') {
      title = '▶ PLAY で動かしてみよう';
      desc = '自分が置いたキャラを動かして・ジャンプできることを確かめます。';
      actionArea = (
        <button type="button" onClick={onStartPlay} style={primaryBtn('#10b981')}>
          ▶ PLAY を押して動かす
        </button>
      );
    } else if (step === 'stop_play') {
      title = '動かせたら ■ STOP で編集に戻ろう';
      desc = isMobile
        ? '左パッドと JUMP で歩いてみて、満足したら「■ STOP」で戻ります。'
        : 'WASD / 矢印キーと Space で歩いてみて、満足したら「■ STOP」で戻ります。';
      actionArea = (
        <button type="button" onClick={onStopPlay} style={primaryBtn('#ef4444')}>
          ■ STOP で編集に戻る
        </button>
      );
    } else if (step === 'place_goal_coin') {
      title = 'コインとゴールを 1 つずつ置こう';
      desc = `達成状況: コイン ${hasCoin ? '✓' : '未'} ／ ゴール ${hasGoal ? '✓' : '未'}`;
      actionArea = (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={onPlaceCoin}
            disabled={hasCoin}
            style={hasCoin ? doneChipStyle : primaryBtn('#eab308')}
          >
            {hasCoin ? '✓ コイン配置済み' : '＋ コインを置く'}
          </button>
          <button
            type="button"
            onClick={onPlaceGoal}
            disabled={hasGoal}
            style={hasGoal ? doneChipStyle : primaryBtn('#10b981')}
          >
            {hasGoal ? '✓ ゴール配置済み' : '＋ ゴールを置く'}
          </button>
        </div>
      );
    } else if (step === 'tweak_rule') {
      title = 'ルールか雰囲気を 1 つ変えよう';
      desc = 'ゲームはいつでも中身を変えられます。どちらか 1 つ試してみましょう。';
      actionArea = (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" onClick={onQuickTweakSpeed} style={primaryBtn('#0284c7')}>
            ⚡ 走る速さをアップ
          </button>
          <button type="button" onClick={onQuickTweakSunset} style={primaryBtn('#d97706')}>
            🌇 空を夕方にする
          </button>
        </div>
      );
    } else if (step === 'final_play') {
      title = '仕上げに ▶ PLAY で確認しよう！';
      desc = '置いたコイン・ゴールと変更したルールが反映されているか試します。';
      actionArea = (
        <button type="button" onClick={onStartPlay} style={primaryBtn('#10b981')}>
          ▶ PLAY で遊んでみる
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
          border: '1.5px solid rgba(56, 189, 248, 0.65)',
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
              Stage 1 · {stepIndex}/{total}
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
              background: 'linear-gradient(90deg, #38bdf8, #34d399)',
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

Stage1Tutorial.displayName = 'Stage1Tutorial';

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

const doneChipStyle: React.CSSProperties = {
  padding: '7px 12px',
  borderRadius: 8,
  border: '1px solid rgba(52, 211, 153, 0.55)',
  background: 'rgba(16, 185, 129, 0.2)',
  color: '#6ee7b7',
  fontSize: 12.5,
  fontWeight: 700,
  cursor: 'default',
};
