import React, { useEffect, useState } from 'react';
import {
  VOXEL_BLOCK_META,
  VOXEL_HOTBAR_KEY_LABELS,
  VOXEL_HOTBAR_PRESETS,
  type EngineMode,
  type Scene,
  type UIWidget,
  type VariableValue,
  type VoxelBlockPreset,
} from '../engine';
import { MinimapWidget } from './MinimapWidget';

export interface UIWidgetOverlayProps {
  widgets: readonly UIWidget[];
  mode: EngineMode;
  activeVoxelBlock: VoxelBlockPreset;
  voxelIcons: Record<VoxelBlockPreset, string>;
  variables: Record<string, VariableValue>;
  getScene: () => Scene | null;
  isMobile?: boolean;
  hasTouchControls?: boolean;
  onTriggerWidget: (widgetId: string) => void;
  onSelectVoxelBlock: (preset: VoxelBlockPreset) => void;
}

export const UIWidgetOverlay: React.FC<UIWidgetOverlayProps> = React.memo(
  ({
    widgets,
    mode,
    activeVoxelBlock,
    voxelIcons,
    variables,
    getScene,
    isMobile = false,
    hasTouchControls = false,
    onTriggerWidget,
    onSelectVoxelBlock,
  }) => {
    const hitmarkerAt = Number(variables.hitmarker_at ?? 0);
    const hitDamage = Number(variables.hit_damage ?? 0);
    const hitDamageShield = Boolean(variables.hit_damage_shield);
    const hitDamageDefeated = Boolean(variables.hit_damage_defeated);
    const playerHurtAt = Number(variables.player_hurt_at ?? 0);
    const playerHurtDir = String(variables.player_hurt_dir ?? 'all');
    const isUnderwater = mode === 'play' && variables.player_underwater === true;

    const [hitActive, setHitActive] = useState(false);
    const [damagePopupActive, setDamagePopupActive] = useState(false);
    const [hurtActive, setHurtActive] = useState(false);

    useEffect(() => {
      if (!Number.isFinite(hitmarkerAt) || hitmarkerAt <= 0) {
        setHitActive(false);
        return;
      }
      const remaining = 150 - (Date.now() - hitmarkerAt);
      if (remaining <= 0) {
        setHitActive(false);
        return;
      }
      setHitActive(true);
      const timer = window.setTimeout(() => setHitActive(false), remaining);
      return () => window.clearTimeout(timer);
    }, [hitmarkerAt]);

    useEffect(() => {
      if (mode !== 'play' || !Number.isFinite(hitmarkerAt) || hitmarkerAt <= 0 || hitDamage <= 0) {
        setDamagePopupActive(false);
        return;
      }
      const remaining = 520 - (Date.now() - hitmarkerAt);
      if (remaining <= 0) {
        setDamagePopupActive(false);
        return;
      }
      setDamagePopupActive(true);
      const timer = window.setTimeout(() => setDamagePopupActive(false), remaining);
      return () => window.clearTimeout(timer);
    }, [hitmarkerAt, hitDamage, mode]);

    useEffect(() => {
      if (mode !== 'play' || !Number.isFinite(playerHurtAt) || playerHurtAt <= 0) {
        setHurtActive(false);
        return;
      }
      const remaining = 450 - (Date.now() - playerHurtAt);
      if (remaining <= 0) {
        setHurtActive(false);
        return;
      }
      setHurtActive(true);
      const timer = window.setTimeout(() => setHurtActive(false), remaining);
      return () => window.clearTimeout(timer);
    }, [playerHurtAt, mode]);

    const hurtGradient =
      playerHurtDir === 'front'
        ? 'linear-gradient(to bottom, rgba(239,68,68,0.52) 0%, rgba(239,68,68,0) 38%)'
        : playerHurtDir === 'back'
          ? 'linear-gradient(to top, rgba(239,68,68,0.52) 0%, rgba(239,68,68,0) 38%)'
          : playerHurtDir === 'left'
            ? 'linear-gradient(to right, rgba(239,68,68,0.52) 0%, rgba(239,68,68,0) 35%)'
            : playerHurtDir === 'right'
              ? 'linear-gradient(to left, rgba(239,68,68,0.52) 0%, rgba(239,68,68,0) 35%)'
              : 'radial-gradient(circle, rgba(239,68,68,0) 48%, rgba(239,68,68,0.48) 100%)';

    const buildModeRaw = String(variables.build_mode ?? 'combat');
    const isBuilding =
      buildModeRaw === 'wall' || buildModeRaw === 'floor' || buildModeRaw === 'ramp';

    return (
      <>
        {isUnderwater && (
          <div
            data-testid="underwater-overlay"
            style={{
              position: 'absolute',
              inset: 0,
              pointerEvents: 'none',
              background:
                'radial-gradient(circle, rgba(14,116,144,0.28) 35%, rgba(8,47,73,0.56) 100%)',
              backdropFilter: 'blur(1px)',
              zIndex: 4,
            }}
          >
            <div
              style={{
                position: 'absolute',
                top: 56,
                left: '50%',
                transform: 'translateX(-50%)',
                padding: '4px 12px',
                borderRadius: 999,
                background: 'rgba(8, 47, 73, 0.8)',
                border: '1px solid rgba(56, 189, 248, 0.55)',
                color: '#bae6fd',
                fontSize: 12,
                fontWeight: 700,
                whiteSpace: 'nowrap',
              }}
            >
              🌊 水中 — Space で浮上
            </div>
          </div>
        )}
        {hurtActive && mode === 'play' && (
          <div
            data-testid="hurt-vignette"
            style={{
              position: 'absolute',
              inset: 0,
              pointerEvents: 'none',
              background: hurtGradient,
              zIndex: 5,
            }}
          />
        )}
        {damagePopupActive && mode === 'play' && hitDamage > 0 && (
          <div
            data-testid="damage-popup"
            style={{
              position: 'absolute',
              left: '50%',
              top: '46%',
              transform: 'translate(14px, -18px)',
              pointerEvents: 'none',
              fontSize: hitDamageDefeated ? 22 : 18,
              fontWeight: 900,
              color: hitDamageShield ? '#38bdf8' : hitDamageDefeated ? '#f87171' : '#fde047',
              textShadow: '0 2px 4px rgba(0,0,0,0.92), 0 0 8px rgba(0,0,0,0.65)',
              letterSpacing: 0.4,
              zIndex: 7,
            }}
          >
            {hitDamageDefeated ? '💥 ' : ''}-{Math.round(hitDamage)}
          </div>
        )}
        {widgets.map((w) => {
          if (w.type === 'crosshair') {
            if (mode !== 'play') return null;
            return (
              <div
                key={w.id}
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '50%',
                  transform: 'translate(-50%, -50%)',
                  pointerEvents: 'none',
                  mixBlendMode: hitActive ? 'normal' : 'difference',
                  color: hitActive ? '#ef4444' : isBuilding ? '#38bdf8' : '#ffffff',
                  fontSize: hitActive ? 26 : isBuilding ? 14 : 24,
                  fontWeight: hitActive ? 900 : 300,
                  lineHeight: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 4,
                  zIndex: 6,
                }}
              >
                <span>{hitActive ? '×' : isBuilding ? '●' : '+'}</span>
                {isBuilding && !hitActive && (
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 800,
                      padding: '1px 5px',
                      borderRadius: 4,
                      background: 'rgba(14, 165, 233, 0.25)',
                      border: '1px solid #38bdf8',
                      color: '#bae6fd',
                      mixBlendMode: 'normal',
                      letterSpacing: 0.6,
                    }}
                  >
                    BUILD: {buildModeRaw.toUpperCase()}
                  </span>
                )}
              </div>
            );
          }

          if (w.type === 'hotbar' && w.hotbarMode === 'build') {
            const slots: ReadonlyArray<{ key: string; mode: 'wall' | 'floor' | 'ramp'; label: string }> = [
              { key: 'Z', mode: 'wall', label: '壁' },
              { key: 'X', mode: 'floor', label: '床' },
              { key: 'C', mode: 'ramp', label: '階段' },
            ];
            return (
              <div
                key={w.id}
                style={{
                  position: 'absolute',
                  right: isMobile ? 10 : 16,
                  bottom: isMobile ? (mode === 'play' ? 'calc(146px + env(safe-area-inset-bottom))' : 'calc(66px + env(safe-area-inset-bottom))') : 14,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-end',
                  gap: 4,
                  opacity: isBuilding ? 1 : 0.65,
                  transition: 'opacity 140ms ease',
                  pointerEvents: 'none',
                  zIndex: 6,
                }}
              >
                <div
                  style={{
                    fontSize: isMobile ? 9.5 : 10.5,
                    fontWeight: 700,
                    color: isBuilding ? '#7dd3fc' : '#cbd5e1',
                    textShadow: '0 1px 2px #000',
                  }}
                >
                  {isBuilding ? 'Q: 戦闘 / R: 回転' : 'Q: 建築モード'}
                </div>
                <div
                  style={{
                    display: 'flex',
                    gap: 4,
                    padding: 4,
                    borderRadius: 8,
                    background: 'rgba(15, 23, 42, 0.84)',
                    border: `1px solid ${isBuilding ? '#38bdf8' : 'rgba(148,163,184,0.35)'}`,
                    boxShadow: isBuilding ? '0 0 12px rgba(56, 189, 248, 0.35)' : 'none',
                  }}
                >
                  {slots.map((slot) => {
                    const active = isBuilding && buildModeRaw === slot.mode;
                    return (
                      <div
                        key={slot.key}
                        style={{
                          width: 48,
                          height: 44,
                          borderRadius: 6,
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          background: active ? 'rgba(56, 189, 248, 0.28)' : 'rgba(30, 41, 59, 0.85)',
                          border: `2px solid ${active ? '#38bdf8' : '#475569'}`,
                          color: active ? '#e0f2fe' : '#cbd5e1',
                          fontSize: 11,
                          fontWeight: 700,
                        }}
                      >
                        <span style={{ fontSize: 10, color: '#94a3b8' }}>{slot.key}</span>
                        <span>{slot.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          }

          if (w.type === 'hotbar') {
            return (
              <div
                key={w.id}
                style={{
                  position: 'absolute',
                  bottom: isMobile
                    ? mode === 'edit'
                      ? 'calc(60px + env(safe-area-inset-bottom))'
                      : 'calc(10px + env(safe-area-inset-bottom))'
                    : 14,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: isMobile ? 2 : 4,
                  zIndex: 6,
                  maxWidth: 'calc(100% - 12px)',
                }}
              >
                <div
                  style={{
                    fontSize: isMobile ? 11.5 : 13,
                    fontWeight: 700,
                    color: '#ffffff',
                    textShadow: '1px 1px 0 #000',
                    pointerEvents: 'none',
                  }}
                >
                  {VOXEL_BLOCK_META[activeVoxelBlock].name}
                </div>
                <div
                  style={{
                    width: '100%',
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: isMobile ? 10 : 13,
                    textShadow: '1px 1px 0 #000',
                    pointerEvents: 'none',
                  }}
                >
                  <span style={{ color: '#ef4444' }}>♥♥♥♥♥♥♥♥♥♥</span>
                  <span style={{ color: '#d97706' }}>🍗🍗🍗🍗🍗</span>
                </div>
                <div
                  style={{
                    width: '100%',
                    height: isMobile ? 5 : 6,
                    background: '#1e293b',
                    border: '1px solid #000',
                    pointerEvents: 'none',
                  }}
                >
                  <div style={{ width: '65%', height: '100%', background: '#84cc16' }} />
                </div>
                <div
                  className={isMobile ? 'clarity-scroll-x' : undefined}
                  style={{
                    display: 'flex',
                    maxWidth: '100%',
                    background: 'rgba(20, 20, 24, 0.82)',
                    border: '2px solid #52525b',
                    padding: isMobile ? 2 : 3,
                    gap: 2,
                  }}
                >
                  {VOXEL_HOTBAR_PRESETS.map((preset, idx) => {
                    const active = activeVoxelBlock === preset;
                    const keyLabel = VOXEL_HOTBAR_KEY_LABELS[idx] ?? String(idx + 1);
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => onSelectVoxelBlock(preset)}
                        style={{
                          position: 'relative',
                          flexShrink: 0,
                          width: isMobile ? 32 : 38,
                          height: isMobile ? 32 : 38,
                          padding: isMobile ? 2 : 3,
                          background: active ? 'rgba(255,255,255,0.22)' : 'rgba(15,15,20,0.65)',
                          border: active ? '3px solid #ffffff' : '2px solid #3f3f46',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                        title={VOXEL_BLOCK_META[preset].name}
                      >
                        <img
                          src={voxelIcons[preset]}
                          alt={preset}
                          style={{ width: isMobile ? 19 : 22, height: isMobile ? 19 : 22, imageRendering: 'pixelated' }}
                        />
                        <span
                          style={{
                            position: 'absolute',
                            top: 1,
                            left: 2,
                            fontSize: 10,
                            fontWeight: 700,
                            color: '#e4e4e7',
                            textShadow: '1px 1px 0 #000',
                          }}
                        >
                          {keyLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          }

          const isKartBanner = w.bindVariable === 'kart_banner';
          const isRoyaleBanner = w.bindVariable === 'royale_banner';
          const isWeaponHud = w.bindVariable === 'weapon_hud';
          const isBanner = isKartBanner || isRoyaleBanner;
          const isCenteredPill = isBanner || isWeaponHud;
          const isRankTouch = hasTouchControls && mode === 'play' && w.bindVariable === 'kart_rank';
          const isMobileKartStatus = isMobile && w.bindVariable === 'kart_status';
          const isMobileKartGuard = isMobile && w.bindVariable === 'kart_guard';
          const effX = isMobileKartStatus || isMobileKartGuard ? 2 : w.x;
          const effY = isMobileKartStatus ? 67 : isMobileKartGuard ? 24 : w.y;
          const isBottomTouchShift =
            hasTouchControls && mode === 'play' && (effY >= 70 || isMobileKartStatus) && !isRankTouch && !isWeaponHud;
          const isRightMobileAnchor = isMobile && mode === 'play' && !isCenteredPill && !isRankTouch && effX >= 75;

          const basePos: React.CSSProperties = {
            position: 'absolute',
            ...(isRankTouch
              ? {
                  right: 'max(14px, env(safe-area-inset-right))',
                  bottom: `calc(${isMobile ? 186 : 196}px + env(safe-area-inset-bottom))`,
                }
              : {
                  ...(isRightMobileAnchor
                    ? { right: 'max(10px, env(safe-area-inset-right))' }
                    : isCenteredPill
                      ? { left: '50%', transform: 'translateX(-50%)' }
                      : { left: `${effX}%` }),
                  top: isBottomTouchShift
                    ? `calc(${effY}% - ${isMobile ? 102 : 114}px)`
                    : `${effY}%`,
                }),
            zIndex: 5,
          };

          if (w.type === 'button') {
            const isEdit = mode === 'edit';
            return (
              <button
                key={w.id}
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  if (!isEdit) {
                    onTriggerWidget(w.id);
                  }
                }}
                title={
                  isEdit
                    ? 'UI Preview (▶ PLAY 中にクリックで動作・右パネル UI タブで編集)'
                    : w.label
                }
                style={{
                  ...basePos,
                  padding: '9px 18px',
                  borderRadius: 8,
                  border: isEdit
                    ? '1px dashed rgba(56, 189, 248, 0.75)'
                    : '1px solid rgba(255,255,255,0.28)',
                  background: w.color,
                  color: w.textColor,
                  fontSize: 15,
                  fontWeight: 700,
                  cursor: isEdit ? 'default' : 'pointer',
                  opacity: isEdit ? 0.85 : 1,
                  boxShadow: '0 4px 12px rgba(0,0,0,0.35)',
                }}
              >
                {w.label}
              </button>
            );
          }

          if (w.type === 'bar') {
            const max = Math.max(1, w.maxValue ?? 100);
            const boundVal =
              w.bindVariable && variables[w.bindVariable] !== undefined
                ? Number(variables[w.bindVariable])
                : undefined;
            const rawVal =
              boundVal !== undefined && Number.isFinite(boundVal)
                ? boundVal
                : (w.currentValue ?? 100);
            const cur = Math.max(0, Math.min(max, rawVal));
            const pct = (cur / max) * 100;
            const fillColor =
              w.bindVariable === 'player_hp' && cur <= 30 ? '#ef4444' : w.color;
            return (
              <div
                key={w.id}
                style={{
                  ...basePos,
                  minWidth: isMobile ? 112 : 150,
                  maxWidth: 'calc(100% - 16px)',
                  background: 'rgba(15, 23, 42, 0.85)',
                  border: '1px solid rgba(148,163,184,0.35)',
                  borderRadius: 8,
                  padding: isMobile ? '4px 8px' : '6px 10px',
                  pointerEvents: 'none',
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 700, color: w.textColor, marginBottom: 4 }}>
                  {w.label}: {cur}/{max}
                </div>
                <div
                  style={{
                    width: '100%',
                    height: 8,
                    borderRadius: 4,
                    background: '#1e293b',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${pct}%`,
                      height: '100%',
                      background: fillColor,
                      transition: 'width 120ms ease',
                    }}
                  />
                </div>
              </div>
            );
          }

          if (w.type === 'minimap') {
            return <MinimapWidget key={w.id} widget={w} getScene={getScene} isMobile={isMobile} />;
          }

          const boundLabelVal =
            w.bindVariable && variables[w.bindVariable] !== undefined
              ? String(variables[w.bindVariable])
              : null;

          if (w.bindVariable && w.label === '' && (boundLabelVal === null || boundLabelVal === '')) {
            return null;
          }

          const labelText =
            boundLabelVal !== null
              ? w.label
                ? `${w.label}: ${boundLabelVal}`
                : boundLabelVal
              : w.label;

          const baseFontSize = w.fontSize ?? 15;
          const labelFontSize = isKartBanner
            ? isMobile
              ? 20
              : (w.fontSize ?? 28)
            : isCenteredPill && isMobile
              ? Math.max(11, Math.round(baseFontSize * 0.85))
              : isRightMobileAnchor
                ? Math.round(baseFontSize * 0.8)
                : baseFontSize;

          return (
            <div
              key={w.id}
              style={{
                ...basePos,
                padding: isCenteredPill && !isKartBanner ? '5px 12px' : '6px 12px',
                borderRadius: isCenteredPill && !isKartBanner ? 999 : 6,
                background: w.color,
                color: w.textColor,
                fontSize: labelFontSize,
                fontWeight: 700,
                pointerEvents: 'none',
                ...(isCenteredPill
                  ? {
                      whiteSpace: 'nowrap',
                      maxWidth: 'calc(100% - 24px)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      border: '1px solid rgba(255,255,255,0.22)',
                      boxShadow: '0 4px 14px rgba(0,0,0,0.35)',
                    }
                  : undefined),
              }}
            >
              {labelText}
            </div>
          );
        })}
      </>
    );
  }
);

UIWidgetOverlay.displayName = 'UIWidgetOverlay';
