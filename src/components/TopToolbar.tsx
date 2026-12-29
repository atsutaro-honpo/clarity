import React from 'react';
import {
  AI_MCP_TOOL_CATALOG,
  CHARACTER_PRESETS,
  DEFAULT_WORLD_PRESET_ENTRIES,
  ENGINE_VERSION,
  type CameraMode,
  type EngineSnapshot,
  type GameEngine,
  type HudState,
} from '../engine';
import {
  UI_EXPERIENCE_MODES,
  type UIExperienceMode,
} from './editor/editorStyles';
import { formatAutosaveTime } from '../utils/autosave';
import { PerfStatsPill } from './PerfOverlay';

export interface TopToolbarProps {
  isMobile: boolean;
  isTouch: boolean;
  playOnlyMode: boolean;
  hud: HudState;
  mode: EngineSnapshot['mode'];
  cameraMode: CameraMode;
  isPaused: boolean;
  timeScale: number;
  xrayEnabled: boolean;
  uiMode: UIExperienceMode;
  lastAutosaveAt: number | null;
  showObjectBrowser: boolean;
  showAssetBrowser: boolean;
  showEditorPanel: boolean;
  engineRef: React.MutableRefObject<GameEngine | null>;
  onExitPlayOnly: () => void;
  onEnterPlayOnly?: () => void;
  onPlay: () => void;
  onStopPlay: () => void;
  onTogglePause: () => void;
  onStepOneFrame: () => void;
  onChangeTimeScale: (scale: number) => void;
  onToggleXRay: () => void;
  onOpenSampleGallery: () => void;
  onOpenMyProjects: () => void;
  onOpenLearningHub?: () => void;
  onOpenAIStudio?: () => void;
  aiConnected?: boolean;
  onToggleObjectBrowser: () => void;
  onToggleAssetBrowser: () => void;
  onOpenCharacterStudio: () => void;
  onOpenVfxStudio: () => void;
  onOpenObjectStudio: () => void;
  onOpenBackgroundStudio: () => void;
  onChangeUIMode: (mode: UIExperienceMode) => void;
  onToggleEditorPanel: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onOpenCommandPalette?: () => void;
  belowLeft?: React.ReactNode;
}

interface ToolbarButtonProps {
  onClick: () => void;
  style: React.CSSProperties;
  blurOnClick?: boolean;
  title?: string;
  ariaLabel?: string;
  helpTitle?: string;
  helpText?: string;
  children: React.ReactNode;
}

const ToolbarButton: React.FC<ToolbarButtonProps> = ({
  onClick,
  style,
  blurOnClick = false,
  title,
  ariaLabel,
  helpTitle,
  helpText,
  children,
}) => (
  <button
    type="button"
    title={title}
    aria-label={ariaLabel}
    data-help-title={helpTitle}
    data-help={helpText}
    onClick={(e) => {
      if (blurOnClick) {
        e.currentTarget.blur();
      }
      onClick();
    }}
    style={{
      cursor: 'pointer',
      whiteSpace: 'nowrap',
      ...style,
    }}
  >
    {children}
  </button>
);

interface ToolButtonDef {
  key: string;
  label: React.ReactNode;
  helpTitle: string;
  helpText: string;
  onClick: () => void;
  border: string;
  background: string;
  color: string;
  fontWeight: number;
}

export const TopToolbar: React.FC<TopToolbarProps> = ({
  isMobile,
  isTouch,
  playOnlyMode,
  hud,
  mode,
  cameraMode,
  isPaused,
  timeScale,
  xrayEnabled,
  uiMode,
  lastAutosaveAt,
  showObjectBrowser,
  showAssetBrowser,
  showEditorPanel,
  engineRef,
  onExitPlayOnly,
  onEnterPlayOnly,
  onPlay,
  onStopPlay,
  onTogglePause,
  onStepOneFrame,
  onChangeTimeScale,
  onToggleXRay,
  onOpenSampleGallery,
  onOpenMyProjects,
  onOpenLearningHub,
  onOpenAIStudio,
  aiConnected = false,
  onToggleObjectBrowser,
  onToggleAssetBrowser,
  onOpenCharacterStudio,
  onOpenVfxStudio,
  onOpenObjectStudio,
  onOpenBackgroundStudio,
  onChangeUIMode,
  onToggleEditorPanel,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  onOpenCommandPalette,
  belowLeft,
}) => {
  const playButton = (
    <ToolbarButton
      onClick={onPlay}
      blurOnClick
      helpTitle={isMobile ? undefined : 'テストプレイ開始'}
      helpText={
        isMobile
          ? undefined
          : 'ゲームを実行してテストプレイを開始します。■ STOP で編集前の状態に自動復元されます。'
      }
      style={
        isMobile
          ? {
              minHeight: 38,
              padding: '0 14px',
              borderRadius: 9,
              border: '1px solid #10b981',
              background: '#047857',
              color: '#ffffff',
              fontSize: 13,
              fontWeight: 700,
            }
          : {
              padding: '7px 13px',
              borderRadius: 8,
              border: '1px solid #10b981',
              background: '#047857',
              color: '#ffffff',
              fontSize: 14,
              fontWeight: 700,
            }
      }
    >
      ▶ PLAY
    </ToolbarButton>
  );

  const playOnlyButton = onEnterPlayOnly ? (
    <ToolbarButton
      onClick={onEnterPlayOnly}
      blurOnClick
      ariaLabel="Play専用モード"
      title="編集UIを隠してフルスクリーンで遊ぶ"
      helpTitle={isMobile ? undefined : 'Play専用モード（編集なし）'}
      helpText={
        isMobile
          ? undefined
          : 'すべての編集パネルを隠して、ゲーム画面だけで快適に遊べます。'
      }
      style={
        isMobile
          ? {
              minHeight: 38,
              padding: '0 10px',
              borderRadius: 9,
              border: '1px solid #38bdf8',
              background: 'rgba(2, 132, 199, 0.85)',
              color: '#ffffff',
              fontSize: 12.5,
              fontWeight: 700,
            }
          : {
              padding: '7px 12px',
              borderRadius: 8,
              border: '1px solid #38bdf8',
              background: 'rgba(2, 132, 199, 0.85)',
              color: '#ffffff',
              fontSize: 13.5,
              fontWeight: 700,
            }
      }
    >
      {isMobile ? '🎮 Play' : '🎮 Play専用'}
    </ToolbarButton>
  ) : null;

  const stopButton = (
    <ToolbarButton
      onClick={onStopPlay}
      helpTitle={isMobile ? undefined : '編集モードへ戻る'}
      helpText={
        isMobile
          ? undefined
          : 'テストプレイを終了し、PLAY 開始前の編集状態へ戻します。'
      }
      style={
        isMobile
          ? {
              minHeight: 38,
              padding: '0 12px',
              borderRadius: 9,
              border: '1px solid #f87171',
              background: '#991b1b',
              color: '#ffffff',
              fontSize: 12.5,
              fontWeight: 700,
            }
          : {
              padding: '7px 12px',
              borderRadius: 8,
              border: '1px solid #f87171',
              background: '#991b1b',
              color: '#ffffff',
              fontSize: 13.5,
              fontWeight: 700,
            }
      }
    >
      ■ STOP
    </ToolbarButton>
  );

  const pauseButton = (
    <ToolbarButton
      onClick={onTogglePause}
      blurOnClick
      ariaLabel={isMobile ? (isPaused ? '再開' : '一時停止') : undefined}
      helpTitle={isMobile ? undefined : '一時停止 / 再開'}
      helpText={
        isMobile ? undefined : 'Play 中の時間を止めたり再開したりします。'
      }
      style={
        isMobile
          ? {
              minHeight: 38,
              minWidth: 38,
              padding: '0 9px',
              borderRadius: 9,
              border: `1px solid ${isPaused ? '#facc15' : '#334155'}`,
              background: isPaused
                ? 'rgba(161, 98, 7, 0.88)'
                : 'rgba(15, 23, 42, 0.88)',
              color: '#f8fafc',
              fontSize: 13,
              fontWeight: 700,
            }
          : {
              padding: '7px 10px',
              borderRadius: 8,
              border: `1px solid ${isPaused ? '#facc15' : '#334155'}`,
              background: isPaused
                ? 'rgba(161, 98, 7, 0.85)'
                : 'rgba(15, 23, 42, 0.85)',
              color: '#f8fafc',
              fontSize: 13,
              fontWeight: 700,
            }
      }
    >
      {isMobile ? (isPaused ? '▶' : '⏸') : isPaused ? '▶ 再開' : '⏸ 停止'}
    </ToolbarButton>
  );

  const exitPlayOnlyButton = (
    <ToolbarButton
      onClick={onExitPlayOnly}
      helpTitle={isMobile ? undefined : 'エディタを開く'}
      helpText={
        isMobile
          ? undefined
          : 'プレイ専用モードを終了し、エディタを開いてこのゲームを自由に編集・改造します。'
      }
      style={
        isMobile
          ? {
              minHeight: 38,
              padding: '0 12px',
              borderRadius: 9,
              border: '1px solid #38bdf8',
              background: 'rgba(15, 23, 42, 0.88)',
              color: '#38bdf8',
              fontSize: 12.5,
              fontWeight: 700,
            }
          : {
              padding: '7px 13px',
              borderRadius: 8,
              border: '1px solid #38bdf8',
              background: 'rgba(15, 23, 42, 0.85)',
              color: '#38bdf8',
              fontSize: 14,
              fontWeight: 700,
            }
      }
    >
      {isMobile ? 'Edit' : '🛠️ Edit / Remix'}
    </ToolbarButton>
  );

  if (isMobile) {
    return (
      <div
        style={{
          position: 'absolute',
          top: 'max(8px, env(safe-area-inset-top))',
          left: 'max(8px, env(safe-area-inset-left))',
          right: 'max(8px, env(safe-area-inset-right))',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 6,
          pointerEvents: 'none',
          zIndex: 7,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            minWidth: 0,
            background: 'rgba(15, 23, 42, 0.82)',
            border: '1px solid rgba(148, 163, 184, 0.28)',
            backdropFilter: 'blur(6px)',
            borderRadius: 10,
            padding: '6px 10px',
            fontSize: 12.5,
            fontWeight: 600,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          <img
            src="./atsutaro-logo.png"
            alt="atsutaro"
            style={{
              height: 15,
              width: 'auto',
              display: 'block',
              objectFit: 'contain',
              flexShrink: 0,
            }}
          />
          <span style={{ whiteSpace: 'nowrap' }}>{hud.score} pt</span>
          <span style={{ color: '#94a3b8' }}>·</span>
          <span style={{ whiteSpace: 'nowrap' }}>{hud.timeLeft.toFixed(1)}s</span>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            pointerEvents: 'auto',
            flexShrink: 0,
          }}
        >
          {playOnlyMode ? (
            exitPlayOnlyButton
          ) : mode === 'edit' ? (
            <>
              <ToolbarButton
                onClick={onOpenSampleGallery}
                ariaLabel="サンプルギャラリー"
                title="サンプル"
                style={{
                  minHeight: 38,
                  minWidth: 38,
                  padding: '0 8px',
                  borderRadius: 9,
                  border: '1px solid #818cf8',
                  background: 'rgba(49, 46, 129, 0.82)',
                  color: '#e0e7ff',
                  fontSize: 16,
                  fontWeight: 700,
                }}
              >
                🎮
              </ToolbarButton>
              <ToolbarButton
                onClick={onOpenMyProjects}
                ariaLabel="マイプロジェクト"
                title="作品保存"
                style={{
                  minHeight: 38,
                  minWidth: 38,
                  padding: '0 8px',
                  borderRadius: 9,
                  border: '1px solid #38bdf8',
                  background: 'rgba(12, 74, 110, 0.82)',
                  color: '#e0f2fe',
                  fontSize: 16,
                  fontWeight: 700,
                }}
              >
                💾
              </ToolbarButton>
              {onOpenLearningHub && (
                <ToolbarButton
                  onClick={onOpenLearningHub}
                  ariaLabel="学ぶ（ラーニングハブ）"
                  title="学ぶ"
                  style={{
                    minHeight: 38,
                    minWidth: 38,
                    padding: '0 8px',
                    borderRadius: 9,
                    border: '1px solid #34d399',
                    background: 'rgba(6, 78, 59, 0.85)',
                    color: '#d1fae5',
                    fontSize: 16,
                    fontWeight: 700,
                  }}
                >
                  🎓
                </ToolbarButton>
              )}
              {onOpenAIStudio && (
                <ToolbarButton
                  onClick={onOpenAIStudio}
                  ariaLabel="AI スタジオ"
                  title="AIで作る"
                  style={{
                    position: 'relative',
                    minHeight: 38,
                    minWidth: 38,
                    padding: '0 8px',
                    borderRadius: 9,
                    border: `1px solid ${aiConnected ? '#34d399' : '#38bdf8'}`,
                    background: aiConnected
                      ? 'rgba(6, 78, 59, 0.88)'
                      : 'rgba(12, 74, 110, 0.88)',
                    color: '#e0f2fe',
                    fontSize: 16,
                    fontWeight: 700,
                  }}
                >
                  🤖
                  {aiConnected && (
                    <span
                      style={{
                        position: 'absolute',
                        top: 3,
                        right: 3,
                        width: 7,
                        height: 7,
                        borderRadius: '50%',
                        background: '#4ade80',
                      }}
                    />
                  )}
                </ToolbarButton>
              )}
              {playButton}
              {playOnlyButton}
            </>
          ) : (
            <>
              {stopButton}
              {pauseButton}
              {playOnlyButton}
            </>
          )}
        </div>
      </div>
    );
  }

  const toolButtons: readonly ToolButtonDef[] = [
    {
      key: 'samples',
      label: '🎮 サンプル',
      helpTitle: 'ゲーム・サンプル一覧',
      helpText:
        'マイクラ風・フォートナイト風・カートレースなど全 24 種のサンプルを開いて、すぐ遊ぶか編集できます。',
      onClick: onOpenSampleGallery,
      border: '#818cf8',
      background: 'rgba(49, 46, 129, 0.78)',
      color: '#e0e7ff',
      fontWeight: 700,
    },
    {
      key: 'my-projects',
      label: '💾 作品',
      helpTitle: 'マイプロジェクト保存・一覧',
      helpText:
        '改造したワールドをサムネイル付きで名前を付けて複数保存し、いつでも開いて遊んだり編集できます。',
      onClick: onOpenMyProjects,
      border: '#38bdf8',
      background: 'rgba(12, 74, 110, 0.78)',
      color: '#e0f2fe',
      fontWeight: 700,
    },
    ...(onOpenLearningHub
      ? [
          {
            key: 'learning-hub',
            label: '🎓 学ぶ',
            helpTitle: 'Clarity ラーニングハブ',
            helpText:
              'ステップ学習（Stage 1〜7）・1行 Python 改造チャレンジ・サンプル改造ミッションを 1 か所から開けます。',
            onClick: onOpenLearningHub,
            border: '#34d399',
            background: 'rgba(6, 78, 59, 0.82)',
            color: '#d1fae5',
            fontWeight: 700,
          } satisfies ToolButtonDef,
        ]
      : []),
    ...(onOpenAIStudio
      ? [
          {
            key: 'ai-studio',
            label: (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span>🤖 AIで作る</span>
                {aiConnected && (
                  <span
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: '50%',
                      background: '#4ade80',
                      display: 'inline-block',
                    }}
                  />
                )}
              </span>
            ),
            helpTitle: 'Clarity AI Studio',
            helpText: `ブラウザ上で Web AI プロンプト作成・JSON 検証・日本語 Diff 反映・${CHARACTER_PRESETS.length}キャラ/${DEFAULT_WORLD_PRESET_ENTRIES.length}地形プリセット・ローカル MCP (${AI_MCP_TOOL_CATALOG.length}ツール) 連携を体験できます。`,
            onClick: onOpenAIStudio,
            border: aiConnected ? '#34d399' : '#38bdf8',
            background: aiConnected
              ? 'rgba(6, 78, 59, 0.82)'
              : 'linear-gradient(135deg, rgba(2, 132, 199, 0.82), rgba(79, 70, 229, 0.78))',
            color: '#f0f9ff',
            fontWeight: 700,
          } satisfies ToolButtonDef,
        ]
      : []),
    {
      key: 'hierarchy',
      label: '🌳 Hierarchy',
      helpTitle: 'Hierarchy（オブジェクトブラウザ）',
      helpText:
        '画面左側に全高の Hierarchy パネルを開閉し、シーン内の全アイテムをツリーやタグ別フォルダで俯瞰します。',
      onClick: onToggleObjectBrowser,
      border: showObjectBrowser ? '#38bdf8' : '#334155',
      background: showObjectBrowser ? '#0c4a6e' : 'rgba(15, 23, 42, 0.85)',
      color: showObjectBrowser ? '#e0f2fe' : '#e2e8f0',
      fontWeight: 600,
    },
    {
      key: 'assets',
      label: '📦 Assets',
      helpTitle: 'Project / Assets ブラウザ',
      helpText:
        '画面下部に内蔵アセット（自然・建築・キャラ/敵・ギミック）と自作 Prefab の一覧を開閉します。地面クリックで連続配置もできます。',
      onClick: onToggleAssetBrowser,
      border: showAssetBrowser ? '#fb923c' : '#334155',
      background: showAssetBrowser ? '#7c2d12' : 'rgba(15, 23, 42, 0.85)',
      color: showAssetBrowser ? '#ffedd5' : '#e2e8f0',
      fontWeight: 600,
    },
    {
      key: 'character',
      label: '🧑 Character',
      helpTitle: 'Character Studio',
      helpText:
        '3D ブロック人形キャラクターをカスタマイズして、プレイヤー・NPC・Prefab としてシーンに追加できます。',
      onClick: onOpenCharacterStudio,
      border: '#a855f7',
      background: 'rgba(88, 28, 135, 0.72)',
      color: '#f3e8ff',
      fontWeight: 600,
    },
    {
      key: 'vfx',
      label: '✨ VFX',
      helpTitle: 'VFX Studio',
      helpText:
        '爆発・火花・煙・魔法などのエフェクトをデザインして、シーンにテスト発射できます。',
      onClick: onOpenVfxStudio,
      border: '#f97316',
      background: 'rgba(154, 52, 18, 0.72)',
      color: '#ffedd5',
      fontWeight: 600,
    },
    {
      key: 'object',
      label: '🧊 Object',
      helpTitle: 'Object Studio',
      helpText:
        '形・サイズ・色・質感（金属 / 発光）をデザインして自分だけのオブジェクトを配置できます。',
      onClick: onOpenObjectStudio,
      border: '#10b981',
      background: 'rgba(6, 78, 59, 0.72)',
      color: '#d1fae5',
      fontWeight: 600,
    },
    {
      key: 'background',
      label: '🌄 背景',
      helpTitle: 'Background Studio',
      helpText:
        '空・光・霧・地面の色やワールド地形をデザインしてシーンへ適用できます。',
      onClick: onOpenBackgroundStudio,
      border: '#38bdf8',
      background: 'rgba(12, 74, 110, 0.72)',
      color: '#e0f2fe',
      fontWeight: 600,
    },
  ];

  return (
    <div
      style={{
        position: 'absolute',
        top: 12,
        left: 12,
        right: 12,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        gap: 8,
        pointerEvents: 'none',
        zIndex: 7,
      }}
    >
      <div
        style={{
          width: '100%',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 12,
          background: 'rgba(15, 23, 42, 0.78)',
          border: '1px solid rgba(148, 163, 184, 0.25)',
          backdropFilter: 'blur(6px)',
          borderRadius: 8,
          padding: '7px 14px',
          fontSize: 14,
          fontWeight: 600,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 7,
            paddingRight: 10,
            borderRight: '1px solid rgba(148, 163, 184, 0.28)',
          }}
          title={`Clarity Engine v${ENGINE_VERSION} by atsutaro`}
        >
          <img
            src="./atsutaro-logo.png"
            alt="atsutaro"
            style={{
              height: 18,
              width: 'auto',
              display: 'block',
              objectFit: 'contain',
            }}
          />
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              padding: '1px 6px',
              borderRadius: 999,
              background: 'rgba(56, 189, 248, 0.16)',
              border: '1px solid rgba(56, 189, 248, 0.45)',
              color: '#7dd3fc',
              letterSpacing: 0.3,
            }}
          >
            Clarity v{ENGINE_VERSION}
          </span>
        </div>
        <span>SCORE: {hud.score}</span>
        <span>TIME: {hud.timeLeft.toFixed(1)}s</span>
        <span style={{ color: '#38bdf8' }}>
          {mode.toUpperCase()} / {cameraMode.toUpperCase()}
        </span>
        {uiMode !== 'beginner' && <PerfStatsPill engineRef={engineRef} />}
        {lastAutosaveAt !== null && mode === 'edit' && !playOnlyMode && (
          <span
            style={{
              fontSize: 11.5,
              color: '#86efac',
              fontWeight: 500,
            }}
            title="ブラウザの localStorage へ自動保存されています"
          >
            💾 {formatAutosaveTime(lastAutosaveAt)}
          </span>
        )}
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          justifyContent: 'flex-end',
          gap: 6,
          pointerEvents: 'auto',
        }}
      >
        {playOnlyMode ? (
          exitPlayOnlyButton
        ) : (
          <>
            {mode === 'edit' ? (
              <>
                {playButton}
                {playOnlyButton}
                {onUndo && onRedo && (
                  <div style={{ display: 'inline-flex', gap: 3 }}>
                    <ToolbarButton
                      onClick={() => {
                        if (canUndo) onUndo();
                      }}
                      helpTitle="元に戻す (Undo)"
                      helpText="直前の編集操作を取り消します (Ctrl+Z)。"
                      style={{
                        padding: '7px 9px',
                        borderRadius: 8,
                        border: '1px solid #334155',
                        background: 'rgba(15, 23, 42, 0.85)',
                        color: canUndo ? '#e2e8f0' : '#475569',
                        opacity: canUndo ? 1 : 0.65,
                        cursor: canUndo ? 'pointer' : 'not-allowed',
                        fontSize: 13.5,
                        fontWeight: 700,
                      }}
                    >
                      ↶
                    </ToolbarButton>
                    <ToolbarButton
                      onClick={() => {
                        if (canRedo) onRedo();
                      }}
                      helpTitle="やり直す (Redo)"
                      helpText="取り消した操作をやり直します (Ctrl+Y)。"
                      style={{
                        padding: '7px 9px',
                        borderRadius: 8,
                        border: '1px solid #334155',
                        background: 'rgba(15, 23, 42, 0.85)',
                        color: canRedo ? '#e2e8f0' : '#475569',
                        opacity: canRedo ? 1 : 0.65,
                        cursor: canRedo ? 'pointer' : 'not-allowed',
                        fontSize: 13.5,
                        fontWeight: 700,
                      }}
                    >
                      ↷
                    </ToolbarButton>
                  </div>
                )}
                {onOpenCommandPalette && (
                  <ToolbarButton
                    onClick={onOpenCommandPalette}
                    helpTitle="コマンドパレット (Ctrl+K)"
                    helpText="オブジェクト検索・エディタ操作・パーツ配置をキーボードから素早く実行できます。"
                    style={{
                      padding: '7px 10px',
                      borderRadius: 8,
                      border: '1px solid #38bdf8',
                      background: 'rgba(14, 116, 144, 0.28)',
                      color: '#bae6fd',
                      fontSize: 12.5,
                      fontWeight: 700,
                    }}
                  >
                    ⌘K 検索
                  </ToolbarButton>
                )}
              </>
            ) : (
              <>
                {stopButton}
                {pauseButton}
                {playOnlyButton}
                <ToolbarButton
                  onClick={onStepOneFrame}
                  blurOnClick
                  helpTitle="1フレーム実行 (1/60s)"
                  helpText="一時停止して正確に 1 固定フレーム（1/60 秒）だけ進めます。"
                  style={{
                    padding: '7px 9px',
                    borderRadius: 8,
                    border: '1px solid #334155',
                    background: 'rgba(15, 23, 42, 0.85)',
                    color: '#7dd3fc',
                    fontSize: 12.5,
                    fontWeight: 700,
                  }}
                >
                  ⏭ 1f
                </ToolbarButton>
                <select
                  aria-label="再生速度"
                  title="スローモーション速度切替"
                  value={String(timeScale)}
                  onChange={(e) => {
                    e.currentTarget.blur();
                    onChangeTimeScale(Number(e.target.value));
                  }}
                  style={{
                    padding: '6px 6px',
                    borderRadius: 8,
                    border: '1px solid #334155',
                    background: 'rgba(15, 23, 42, 0.9)',
                    color: timeScale < 1 ? '#fde047' : '#e2e8f0',
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <option value="1">1.0×</option>
                  <option value="0.5">0.5×</option>
                  <option value="0.2">0.2×</option>
                </select>
              </>
            )}
            {uiMode !== 'beginner' && (
              <ToolbarButton
                onClick={onToggleXRay}
                blurOnClick
                helpTitle="X線デバッグビュー (X-Ray)"
                helpText="コライダー枠・速度/重力ベクトル矢印・Raycast 光線・SpatialHashGrid をゼロアロケーションで可視化します。"
                style={{
                  padding: '7px 10px',
                  borderRadius: 8,
                  border: `1px solid ${xrayEnabled ? '#22d3ee' : '#334155'}`,
                  background: xrayEnabled
                    ? 'rgba(8, 145, 178, 0.4)'
                    : 'rgba(15, 23, 42, 0.85)',
                  color: xrayEnabled ? '#a5f3fc' : '#e2e8f0',
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                🦴 X-Ray
              </ToolbarButton>
            )}
            {!(isTouch && mode === 'play') &&
              toolButtons.map((btn) => (
                <ToolbarButton
                  key={btn.key}
                  onClick={btn.onClick}
                  helpTitle={btn.helpTitle}
                  helpText={btn.helpText}
                  style={{
                    padding: '7px 11px',
                    borderRadius: 8,
                    border: `1px solid ${btn.border}`,
                    background: btn.background,
                    color: btn.color,
                    fontSize: 13.5,
                    fontWeight: btn.fontWeight,
                  }}
                >
                  {btn.label}
                </ToolbarButton>
              ))}
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                background: 'rgba(15, 23, 42, 0.9)',
                border: '1px solid #334155',
                borderRadius: 8,
                padding: 2,
                gap: 2,
              }}
            >
              {UI_EXPERIENCE_MODES.map((m) => (
                <ToolbarButton
                  key={m.key}
                  onClick={() => onChangeUIMode(m.key)}
                  helpTitle={`UIモード: ${m.label}`}
                  helpText={m.help}
                  style={{
                    padding: '4px 8px',
                    borderRadius: 6,
                    border: 'none',
                    background: uiMode === m.key ? '#0284c7' : 'transparent',
                    color: uiMode === m.key ? '#ffffff' : '#94a3b8',
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  {m.emoji} {m.label}
                </ToolbarButton>
              ))}
            </div>
            <ToolbarButton
              onClick={onToggleEditorPanel}
              helpTitle="エディタパネル開閉"
              helpText="右側のエディタパネルを表示／非表示にして画面を広く使えます。"
              style={{
                padding: '7px 13px',
                borderRadius: 8,
                border: '1px solid #334155',
                background: 'rgba(15, 23, 42, 0.85)',
                color: '#e2e8f0',
                fontSize: 14,
                fontWeight: 600,
              }}
            >
              {showEditorPanel ? 'Editor ▶' : '◀ Editor'}
            </ToolbarButton>
          </>
        )}
      </div>
      </div>
      {belowLeft}
    </div>
  );
};
