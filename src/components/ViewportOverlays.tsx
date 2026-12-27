import React from 'react';
import type { EngineSnapshot, HudState } from '../engine';
import type { TutorialDefinition } from '../games/TutorialScenes';
import { getAssetById } from '../games/AssetCatalog';
import { SHOW_LEGACY_TUTORIALS } from '../tutorials/tutorialConfig';
import { formatAutosaveTime, type AutosaveRecord } from '../utils/autosave';
import type { StampTarget } from './AssetBrowserDrawer';

export interface ViewportOverlaysProps {
  isMobile: boolean;
  playOnlyMode: boolean;
  mode: EngineSnapshot['mode'];
  hud: HudState;
  stage1Active: boolean;
  activeTutorial: TutorialDefinition | null;
  loadedTutorials: readonly TutorialDefinition[];
  showTutorialGuide: boolean;
  completedSteps: Record<number, boolean>;
  pendingAutosave: AutosaveRecord | null;
  stampTarget: StampTarget;
  onToggleTutorialGuide: () => void;
  onToggleCompletedStep: (index: number) => void;
  onLoadTutorial: (tutorial: TutorialDefinition) => void;
  onRestartGame: () => void;
  onStopPlay: () => void;
  onRestoreAutosave: () => void;
  onDiscardAutosave: () => void;
  onClearStampTarget: () => void;
  showPythonLoading?: boolean;
  pythonLoadingError?: string | null;
  fpsPauseOpen?: boolean;
  fpsModeActive?: boolean;
  fpsPointerLocked?: boolean;
  hasBottomHotbar?: boolean;
  mouseSensitivity?: number;
  invertY?: boolean;
  fpsFov?: number;
  bgmVolume?: number;
  sfxVolume?: number;
  onResumeFps?: () => void;
  onResumeFpsWithoutLock?: () => void;
  onChangeMouseSensitivity?: (scale: number) => void;
  onChangeInvertY?: (invert: boolean) => void;
  onChangeFpsFov?: (fov: number) => void;
  onChangeBgmVolume?: (vol: number) => void;
  onChangeSfxVolume?: (vol: number) => void;
}

export const ViewportOverlays: React.FC<ViewportOverlaysProps> = ({
  isMobile,
  playOnlyMode,
  mode,
  hud,
  stage1Active,
  activeTutorial,
  loadedTutorials,
  showTutorialGuide,
  completedSteps,
  pendingAutosave,
  stampTarget,
  onToggleTutorialGuide,
  onToggleCompletedStep,
  onLoadTutorial,
  onRestartGame,
  onStopPlay,
  onRestoreAutosave,
  onDiscardAutosave,
  onClearStampTarget,
  showPythonLoading = false,
  pythonLoadingError = null,
  fpsPauseOpen = false,
  fpsModeActive = false,
  fpsPointerLocked = false,
  hasBottomHotbar = false,
  mouseSensitivity = 1.0,
  invertY = false,
  fpsFov = 75,
  bgmVolume = 0.35,
  sfxVolume = 1.0,
  onResumeFps,
  onResumeFpsWithoutLock,
  onChangeMouseSensitivity,
  onChangeInvertY,
  onChangeFpsFov,
  onChangeBgmVolume,
  onChangeSfxVolume,
}) => (
  <>
    {/* チュートリアル手順ガイドカード（ステップチェック＆前後チュートリアル切替付き） */}
    {SHOW_LEGACY_TUTORIALS && activeTutorial && !stage1Active && (
      <div
        style={{
          position: 'absolute',
          top: isMobile ? 'calc(max(8px, env(safe-area-inset-top)) + 48px)' : 64,
          right: isMobile ? 'max(8px, env(safe-area-inset-right))' : 12,
          left:
            isMobile && showTutorialGuide
              ? 'max(8px, env(safe-area-inset-left))'
              : undefined,
          width: isMobile
            ? 'auto'
            : showTutorialGuide
              ? 'min(420px, calc(100% - 24px))'
              : 'auto',
          maxWidth: isMobile && !showTutorialGuide ? 'calc(100% - 20px)' : undefined,
          maxHeight: isMobile ? 'calc(100% - 140px)' : 'calc(100% - 120px)',
          overflowY: 'auto',
          background: 'rgba(15, 23, 42, 0.92)',
          border: '1px solid rgba(56, 189, 248, 0.45)',
          backdropFilter: 'blur(6px)',
          borderRadius: 10,
          padding: showTutorialGuide
            ? isMobile
              ? '12px 13px'
              : '14px 16px'
            : isMobile
              ? '6px 10px'
              : '8px 12px',
          zIndex: showTutorialGuide && isMobile ? 11 : 6,
          fontSize: isMobile ? 13 : 14,
          color: '#e2e8f0',
          boxShadow: '0 6px 20px rgba(0,0,0,0.35)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <strong style={{ color: '#38bdf8', fontSize: 15 }}>
            📘 {activeTutorial.title}
          </strong>
          <button
            type="button"
            data-help-title="チュートリアルガイド表示切替"
            data-help="手順ガイドカードを折りたたんだり再表示したりします。"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleTutorialGuide();
            }}
            style={{
              background: '#1e293b',
              border: '1px solid #334155',
              color: '#cbd5e1',
              borderRadius: 5,
              padding: '4px 10px',
              fontSize: 13,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            {showTutorialGuide ? '隠す' : 'ガイド表示'}
          </button>
        </div>
        {showTutorialGuide && (
          <>
            <div
              style={{
                fontSize: 13,
                color: '#cbd5e1',
                lineHeight: 1.5,
                marginTop: 6,
              }}
            >
              {activeTutorial.controls}
            </div>
            <div
              style={{
                margin: '10px 0',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              {activeTutorial.steps.map((step, idx) => {
                const done = Boolean(completedSteps[idx]);
                return (
                  <div
                    key={idx}
                    onClick={() => onToggleCompletedStep(idx)}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 8,
                      padding: '7px 9px',
                      borderRadius: 6,
                      background: done
                        ? 'rgba(16, 185, 129, 0.14)'
                        : 'rgba(30, 41, 59, 0.55)',
                      border: `1px solid ${done ? 'rgba(16, 185, 129, 0.4)' : 'transparent'}`,
                      cursor: 'pointer',
                      fontSize: 14,
                      lineHeight: 1.55,
                      opacity: done ? 0.78 : 1,
                    }}
                    title="クリックで完了チェック"
                  >
                    <span
                      style={{
                        color: done ? '#34d399' : '#38bdf8',
                        fontWeight: 700,
                      }}
                    >
                      {done ? '✓' : `${idx + 1}.`}
                    </span>
                    <span
                      style={{ textDecoration: done ? 'line-through' : 'none' }}
                    >
                      {step}
                    </span>
                  </div>
                );
              })}
            </div>
            {(() => {
              const curIdx = loadedTutorials.findIndex(
                (t) => t.id === activeTutorial.id
              );
              const prevTut = curIdx > 0 ? loadedTutorials[curIdx - 1] : null;
              const nextTut =
                curIdx >= 0 && curIdx < loadedTutorials.length - 1
                  ? loadedTutorials[curIdx + 1]
                  : null;
              return (
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <button
                    type="button"
                    aria-disabled={!prevTut}
                    data-help-title="前のチュートリアル"
                    data-help={
                      prevTut
                        ? `「${prevTut.title}」へ切り替えます。`
                        : '最初のチュートリアルです。'
                    }
                    onClick={(e) => {
                      e.currentTarget.blur();
                      if (prevTut) onLoadTutorial(prevTut);
                    }}
                    style={{
                      background: '#1e293b',
                      border: '1px solid #334155',
                      color: prevTut ? '#e2e8f0' : '#475569',
                      borderRadius: 5,
                      padding: '5px 12px',
                      fontSize: 13,
                      cursor: prevTut ? 'pointer' : 'not-allowed',
                    }}
                  >
                    ◀ Prev
                  </button>
                  <span style={{ fontSize: 13, color: '#cbd5e1' }}>
                    {curIdx + 1} / {loadedTutorials.length}
                  </span>
                  <button
                    type="button"
                    aria-disabled={!nextTut}
                    data-help-title="次のチュートリアル"
                    data-help={
                      nextTut
                        ? `「${nextTut.title}」へ切り替えます。`
                        : '最後のチュートリアルです。'
                    }
                    onClick={(e) => {
                      e.currentTarget.blur();
                      if (nextTut) onLoadTutorial(nextTut);
                    }}
                    style={{
                      background: '#0c4a6e',
                      border: '1px solid #38bdf8',
                      color: nextTut ? '#f8fafc' : '#475569',
                      borderRadius: 5,
                      padding: '5px 12px',
                      fontSize: 13,
                      cursor: nextTut ? 'pointer' : 'not-allowed',
                    }}
                  >
                    Next ▶
                  </button>
                </div>
              );
            })()}
          </>
        )}
      </div>
    )}

    {/* Edit モード時はキャンバス操作を邪魔しない下部バナーを表示 */}
    {!isMobile && mode === 'edit' && hud.message && (
      <div
        style={{
          position: 'absolute',
          bottom: 14,
          left: '50%',
          transform: 'translateX(-50%)',
          background: 'rgba(15, 23, 42, 0.82)',
          border: '1px solid rgba(56, 189, 248, 0.35)',
          borderRadius: 8,
          padding: '10px 18px',
          maxWidth: 'calc(100% - 24px)',
          textAlign: 'center',
          fontSize: 14,
          color: '#e2e8f0',
          pointerEvents: 'none',
        }}
      >
        EDIT MODE — {hud.message}（クリック選択・ギズモ移動後に ▶ PLAY
        でテスト、■ STOP で復元）
      </div>
    )}

    {/* Clear / GameOver Overlay */}
    {mode === 'play' && hud.phase !== 'playing' && (
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'rgba(10, 15, 28, 0.55)',
          backdropFilter: 'blur(3px)',
          gap: 14,
          pointerEvents: 'auto',
        }}
      >
        <h1 style={{ margin: 0, fontSize: 32, color: '#f8fafc' }}>
          {hud.phase === 'clear' ? 'STAGE CLEAR!' : 'GAME OVER'}
        </h1>
        {hud.message && (
          <p style={{ margin: 0, fontSize: 16, color: '#cbd5e1' }}>
            {hud.message}
          </p>
        )}
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            onClick={onRestartGame}
            style={{
              padding: '10px 24px',
              borderRadius: 8,
              border: '1px solid #38bdf8',
              background: '#0284c7',
              color: '#ffffff',
              fontSize: 16,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            RETRY
          </button>
          <button
            type="button"
            onClick={onStopPlay}
            style={{
              padding: '10px 24px',
              borderRadius: 8,
              border: '1px solid #64748b',
              background: '#1e293b',
              color: '#f1f5f9',
              fontSize: 16,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            BACK TO EDIT
          </button>
        </div>
      </div>
    )}

    {/* Autosave Restore Banner */}
    {pendingAutosave && mode === 'edit' && !playOnlyMode && (
      <div
        style={{
          position: 'absolute',
          top: isMobile ? 'calc(max(8px, env(safe-area-inset-top)) + 90px)' : 56,
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexWrap: isMobile ? 'wrap' : 'nowrap',
          gap: isMobile ? 6 : 10,
          width: isMobile ? 'calc(100% - 20px)' : 'auto',
          maxWidth: 'calc(100% - 20px)',
          padding: isMobile ? '8px 12px' : '8px 14px',
          borderRadius: 10,
          background: 'rgba(15, 23, 42, 0.94)',
          border: '1px solid #38bdf8',
          color: '#f1f5f9',
          fontSize: isMobile ? 12.5 : 13,
          fontWeight: 600,
          boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
          zIndex: 12,
          whiteSpace: isMobile ? 'normal' : 'nowrap',
          textAlign: isMobile ? 'center' : 'left',
        }}
      >
        <span>
          💾 前回の自動保存（{formatAutosaveTime(pendingAutosave.savedAt)}
          ）を復元しますか？
        </span>
        <button
          type="button"
          onClick={onRestoreAutosave}
          style={{
            padding: '4px 11px',
            borderRadius: 6,
            border: '1px solid #38bdf8',
            background: '#0284c7',
            color: '#ffffff',
            fontSize: 12.5,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          復元する
        </button>
        <button
          type="button"
          onClick={onDiscardAutosave}
          style={{
            padding: '4px 10px',
            borderRadius: 6,
            border: '1px solid #475569',
            background: '#1e293b',
            color: '#cbd5e1',
            fontSize: 12.5,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          破棄
        </button>
      </div>
    )}

    {/* Stamp Placement Indicator */}
    {stampTarget && mode === 'edit' && (
      <div
        style={{
          position: 'absolute',
          bottom: isMobile ? 'calc(66px + env(safe-area-inset-bottom))' : 14,
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          alignItems: 'center',
          flexWrap: isMobile ? 'wrap' : 'nowrap',
          justifyContent: 'center',
          gap: 8,
          maxWidth: 'calc(100% - 20px)',
          padding: '7px 14px',
          borderRadius: isMobile ? 12 : 999,
          background: 'rgba(124, 45, 18, 0.92)',
          border: '1px solid #fb923c',
          color: '#ffedd5',
          fontSize: isMobile ? 12 : 13,
          fontWeight: 700,
          boxShadow: '0 6px 18px rgba(0,0,0,0.4)',
          zIndex: 8,
        }}
      >
        <span>
          🖌 スタンプ:{' '}
          {stampTarget.kind === 'asset'
            ? getAssetById(stampTarget.id)?.name ?? stampTarget.id
            : stampTarget.name}{' '}
          — 地面をタップで配置
        </span>
        <button
          type="button"
          onClick={onClearStampTarget}
          style={{
            padding: '2px 9px',
            borderRadius: 999,
            border: '1px solid #fdba74',
            background: '#431407',
            color: '#ffedd5',
            fontSize: 12,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          終了 (Esc)
        </button>
      </div>
    )}

    {/* Pyodide 読込中インジケーター（Play 中・非ブロッキング） */}
    {showPythonLoading && mode === 'play' && (
      <div
        data-testid="pyodide-loading-pill"
        role="status"
        aria-live="polite"
        style={{
          position: 'absolute',
          top: isMobile ? 'calc(max(8px, env(safe-area-inset-top)) + 52px)' : 64,
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '7px 14px',
          borderRadius: 999,
          background: pythonLoadingError ? 'rgba(127, 29, 29, 0.92)' : 'rgba(15, 23, 42, 0.92)',
          border: `1px solid ${pythonLoadingError ? '#ef4444' : '#38bdf8'}`,
          color: pythonLoadingError ? '#fecaca' : '#e0f2fe',
          fontSize: 12.5,
          fontWeight: 700,
          boxShadow: '0 6px 20px rgba(0,0,0,0.4)',
          pointerEvents: 'none',
          whiteSpace: 'nowrap',
          zIndex: 14,
        }}
      >
        <span>
          {pythonLoadingError
            ? `Python ランタイム読込エラー: ${pythonLoadingError}`
            : '🐍 Python ランタイム準備中...（初回のみ数秒）'}
        </span>
      </div>
    )}

    {/* FPS 視点ロック未取得時の控えめ操作ヒント（PC・未ロック・非ポーズ時のみ表示し、ホットバーと重ならない位置に配置） */}
    {fpsModeActive &&
      !fpsPointerLocked &&
      !fpsPauseOpen &&
      !isMobile &&
      mode === 'play' &&
      hud.phase === 'playing' && (
        <div
          data-testid="fps-unlock-hint"
          style={{
            position: 'absolute',
            bottom: hasBottomHotbar ? 96 : 14,
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '4px 12px',
            borderRadius: 999,
            background: 'rgba(15, 23, 42, 0.78)',
            border: '1px solid rgba(148, 163, 184, 0.35)',
            color: '#cbd5e1',
            fontSize: 11.5,
            fontWeight: 600,
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
            zIndex: 7,
          }}
        >
          画面クリック: 視点ロック · 右ドラッグ: 視点回転 · Esc: 一時停止/設定
        </div>
      )}

    {/* FPS 自動ポーズメニュー（Esc で視点ロック解除時） */}
    {fpsPauseOpen && mode === 'play' && hud.phase === 'playing' && (
      <div
        data-testid="fps-pause-overlay"
        role="dialog"
        aria-modal="true"
        aria-label="一時停止メニュー"
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'rgba(2, 6, 23, 0.58)',
          backdropFilter: 'blur(5px)',
          padding: 16,
          zIndex: 16,
        }}
      >
        <div
          style={{
            width: 'min(380px, 100%)',
            background: 'rgba(15, 23, 42, 0.96)',
            border: '1px solid rgba(56, 189, 248, 0.5)',
            borderRadius: 14,
            padding: '20px 22px',
            color: '#f1f5f9',
            boxShadow: '0 20px 50px rgba(0,0,0,0.55)',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          <div>
            <div style={{ fontSize: 17, fontWeight: 800, color: '#38bdf8' }}>
              ⏸ 一時停止
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 3 }}>
              Esc で視点ロックを解除しました。設定を調整して再開できます。
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button
              type="button"
              onClick={onResumeFps}
              style={{
                padding: '10px 14px',
                borderRadius: 8,
                border: '1px solid #38bdf8',
                background: '#0284c7',
                color: '#ffffff',
                fontSize: 14,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              ▶ クリックで再開（視点ロック）
            </button>
            <button
              type="button"
              onClick={onResumeFpsWithoutLock}
              style={{
                padding: '7px 12px',
                borderRadius: 8,
                border: '1px solid #334155',
                background: '#1e293b',
                color: '#cbd5e1',
                fontSize: 12.5,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              右ドラッグ視点で続行
            </button>
          </div>

          <div
            style={{
              borderTop: '1px solid #1e293b',
              paddingTop: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              fontSize: 12.5,
            }}
          >
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ display: 'flex', justifyContent: 'space-between', color: '#cbd5e1' }}>
                <span>マウス感度</span>
                <strong style={{ color: '#7dd3fc' }}>{mouseSensitivity.toFixed(2)}×</strong>
              </span>
              <input
                type="range"
                min={0.25}
                max={2.5}
                step={0.05}
                value={mouseSensitivity}
                onChange={(e) => onChangeMouseSensitivity?.(Number(e.target.value))}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ display: 'flex', justifyContent: 'space-between', color: '#cbd5e1' }}>
                <span>視野角 (FOV)</span>
                <strong style={{ color: '#7dd3fc' }}>{Math.round(fpsFov)}°</strong>
              </span>
              <input
                type="range"
                min={55}
                max={100}
                step={1}
                value={fpsFov}
                onChange={(e) => onChangeFpsFov?.(Number(e.target.value))}
              />
            </label>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ color: '#cbd5e1' }}>視点 Y 軸反転（上下反転）</span>
              <button
                type="button"
                role="switch"
                aria-checked={invertY}
                onClick={() => onChangeInvertY?.(!invertY)}
                style={{
                  padding: '4px 12px',
                  borderRadius: 999,
                  border: `1px solid ${invertY ? '#38bdf8' : '#475569'}`,
                  background: invertY ? 'rgba(2, 132, 199, 0.72)' : '#1e293b',
                  color: invertY ? '#e0f2fe' : '#94a3b8',
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {invertY ? 'ON' : 'OFF'}
              </button>
            </div>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ display: 'flex', justifyContent: 'space-between', color: '#cbd5e1' }}>
                <span>BGM 音量</span>
                <strong style={{ color: '#7dd3fc' }}>{Math.round(bgmVolume * 100)}%</strong>
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={bgmVolume}
                onChange={(e) => onChangeBgmVolume?.(Number(e.target.value))}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ display: 'flex', justifyContent: 'space-between', color: '#cbd5e1' }}>
                <span>効果音 (SE) 音量</span>
                <strong style={{ color: '#7dd3fc' }}>{Math.round(sfxVolume * 100)}%</strong>
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={sfxVolume}
                onChange={(e) => onChangeSfxVolume?.(Number(e.target.value))}
              />
            </label>
          </div>

          <div
            style={{
              display: 'flex',
              gap: 8,
              borderTop: '1px solid #1e293b',
              paddingTop: 12,
            }}
          >
            <button
              type="button"
              onClick={onRestartGame}
              style={{
                flex: 1,
                padding: '7px 10px',
                borderRadius: 7,
                border: '1px solid #475569',
                background: '#1e293b',
                color: '#e2e8f0',
                fontSize: 12.5,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              ↻ リスタート
            </button>
            {!playOnlyMode && (
              <button
                type="button"
                onClick={onStopPlay}
                style={{
                  flex: 1,
                  padding: '7px 10px',
                  borderRadius: 7,
                  border: '1px solid #7f1d1d',
                  background: '#450a0a',
                  color: '#fecaca',
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                ■ 編集に戻る
              </button>
            )}
          </div>
        </div>
      </div>
    )}
  </>
);
