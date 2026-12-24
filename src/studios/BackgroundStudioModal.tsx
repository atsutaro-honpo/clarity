import React, { useState } from 'react';
import type { WorldEnvironment } from '../engine';
import {
  WORLD_BIOME_PRESETS,
  type TimeOfDayKey,
  type WorldBiomeKey,
} from '../games/WorldPresets';
import {
  BUILTIN_BACKGROUND_DESIGNS,
  SKY_PRESET_OPTIONS,
  fromWorldEnvironment,
  loadCustomBackgroundDesigns,
  normalizeBackgroundDesign,
  saveCustomBackgroundDesigns,
  toWorldEnvironmentPatch,
  type BackgroundDesignConfig,
} from './backgroundPresets';

export interface BackgroundStudioModalProps {
  currentEnvironment: WorldEnvironment;
  currentGroundColor?: string;
  onApplyEnvironment: (patch: Partial<WorldEnvironment>, groundColor?: string) => void;
  onLoadWorldPreset?: (biome: WorldBiomeKey, timeOfDay: TimeOfDayKey) => void;
  onClose: () => void;
}

function getPreviewSkyGradient(design: BackgroundDesignConfig): string {
  switch (design.skyPreset) {
    case 'morning':
      return 'linear-gradient(180deg, #38bdf8 0%, #fde68a 58%, #fed7aa 100%)';
    case 'day':
      return `linear-gradient(180deg, #0284c7 0%, ${design.backgroundColor} 58%, #e0f2fe 100%)`;
    case 'sunset':
      return 'linear-gradient(180deg, #312e81 0%, #ec4899 38%, #fb923c 76%, #fde047 100%)';
    case 'night':
      return 'linear-gradient(180deg, #020617 0%, #0f172a 55%, #1e3a5f 100%)';
    default:
      return design.backgroundColor;
  }
}

export const BackgroundStudioModal: React.FC<BackgroundStudioModalProps> = ({
  currentEnvironment,
  currentGroundColor = '#4ade80',
  onApplyEnvironment,
  onLoadWorldPreset,
  onClose,
}) => {
  const [design, setDesign] = useState<BackgroundDesignConfig>(() =>
    fromWorldEnvironment(currentEnvironment, currentGroundColor)
  );
  const [customDesigns, setCustomDesigns] = useState<BackgroundDesignConfig[]>(() =>
    loadCustomBackgroundDesigns()
  );
  const [statusMsg, setStatusMsg] = useState('');

  const updateField = <K extends keyof BackgroundDesignConfig>(
    key: K,
    value: BackgroundDesignConfig[K]
  ) => {
    setDesign((prev) => normalizeBackgroundDesign({ ...prev, [key]: value }));
  };

  const handleApply = () => {
    onApplyEnvironment(
      toWorldEnvironmentPatch(design),
      design.applyGroundColor ? design.groundColor : undefined
    );
    setStatusMsg('背景をシーンに適用しました');
  };

  const handleSave = () => {
    const saved = normalizeBackgroundDesign({
      ...design,
      id: `custom-${Date.now()}`,
      name: design.name.trim() || 'My Sky',
    });
    const nextList = [saved, ...customDesigns].slice(0, 12);
    setCustomDesigns(nextList);
    saveCustomBackgroundDesigns(nextList);
    setStatusMsg(`「${saved.name}」を保存しました`);
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(design, null, 2));
      setStatusMsg('JSON をコピーしました');
    } catch {
      setStatusMsg('コピーに失敗しました');
    }
  };

  const allDesigns = [...BUILTIN_BACKGROUND_DESIGNS, ...customDesigns];
  const fogOpacity = design.fogEnabled
    ? Math.max(0.18, Math.min(0.85, 1 - design.fogFar / 520))
    : 0;
  const celestialColor =
    design.skyPreset === 'night'
      ? '#e2e8f0'
      : design.skyPreset === 'sunset'
        ? '#fde047'
        : design.skyPreset === 'morning'
          ? '#fef08a'
          : '#fef9c3';
  const celestialGlow =
    design.skyPreset === 'night' ? 'rgba(226,232,240,0.45)' : 'rgba(254,240,138,0.65)';
  const selectedTimeOfDay: TimeOfDayKey =
    design.skyPreset === 'morning' ||
    design.skyPreset === 'day' ||
    design.skyPreset === 'sunset' ||
    design.skyPreset === 'night'
      ? design.skyPreset
      : 'day';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Background Studio"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 70,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 12,
        background: 'rgba(2, 6, 23, 0.72)',
        backdropFilter: 'blur(5px)',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 540,
          maxHeight: 'calc(100vh - 24px)',
          overflowY: 'auto',
          borderRadius: 16,
          background: 'linear-gradient(180deg, #0f172a 0%, #111c33 100%)',
          border: '1px solid rgba(56, 189, 248, 0.55)',
          boxShadow: '0 20px 55px rgba(0, 0, 0, 0.6)',
          padding: 16,
          color: '#f1f5f9',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div>
            <strong style={{ fontSize: 17, color: '#7dd3fc' }}>
              🌄 Background Studio（背景・ワールド）
            </strong>
            <div style={{ fontSize: 11.5, color: '#94a3b8' }}>
              空・光・霧・地面の色をデザインしてシーンへ適用（軽量 CSS プレビュー）
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            style={{
              width: 32,
              height: 32,
              borderRadius: 8,
              border: '1px solid #334155',
              background: '#1e293b',
              color: '#e2e8f0',
              cursor: 'pointer',
              fontSize: 15,
            }}
          >
            ✕
          </button>
        </div>

        {/* Live Lightweight CSS Preview */}
        <div
          style={{
            position: 'relative',
            height: 150,
            borderRadius: 12,
            border: '1px solid #334155',
            overflow: 'hidden',
            background: getPreviewSkyGradient(design),
          }}
        >
          {/* Ambient brightness veil */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background:
                design.ambientIntensity < 0.7
                  ? `rgba(2, 6, 23, ${(0.7 - design.ambientIntensity) * 0.65})`
                  : `rgba(255, 255, 255, ${(design.ambientIntensity - 0.7) * 0.14})`,
              pointerEvents: 'none',
            }}
          />
          {/* Sun / Moon */}
          {design.skyPreset !== 'none' && (
            <div
              style={{
                position: 'absolute',
                top: design.skyPreset === 'sunset' ? 52 : 20,
                right: design.skyPreset === 'night' ? 42 : 56,
                width: design.skyPreset === 'sunset' ? 38 : 28,
                height: design.skyPreset === 'sunset' ? 38 : 28,
                borderRadius: '50%',
                background: celestialColor,
                boxShadow: `0 0 28px 8px ${celestialGlow}`,
              }}
            />
          )}
          {/* Simple distant mountain silhouettes */}
          <div
            style={{
              position: 'absolute',
              left: '8%',
              bottom: 34,
              width: 0,
              height: 0,
              borderLeft: '65px solid transparent',
              borderRight: '65px solid transparent',
              borderBottom: `68px solid ${design.skyPreset === 'night' ? '#1e293b' : '#475569'}`,
              opacity: 0.85,
            }}
          />
          <div
            style={{
              position: 'absolute',
              right: '14%',
              bottom: 34,
              width: 0,
              height: 0,
              borderLeft: '78px solid transparent',
              borderRight: '78px solid transparent',
              borderBottom: `58px solid ${design.skyPreset === 'night' ? '#0f172a' : '#64748b'}`,
              opacity: 0.8,
            }}
          />
          {/* Horizon Fog Band */}
          {design.fogEnabled && (
            <div
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 24,
                height: 62,
                background: `linear-gradient(180deg, transparent 0%, ${design.fogColor} 100%)`,
                opacity: fogOpacity,
                pointerEvents: 'none',
              }}
            />
          )}
          {/* Ground plane */}
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: 36,
              background: design.applyGroundColor
                ? design.groundColor
                : currentGroundColor,
              borderTop: '1px solid rgba(255,255,255,0.18)',
            }}
          />
          <div
            style={{
              position: 'absolute',
              left: 10,
              bottom: 8,
              fontSize: 11,
              fontWeight: 700,
              color: '#f8fafc',
              textShadow: '0 1px 4px rgba(0,0,0,0.8)',
            }}
          >
            {design.name} · Sky: {design.skyPreset} · Fog: {design.fogEnabled ? 'ON' : 'OFF'} · Light:{' '}
            {design.ambientIntensity.toFixed(2)}
          </div>
        </div>

        {/* Presets */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: '#94a3b8' }}>プリセット</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {allDesigns.map((preset) => {
              const active = preset.id === design.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setDesign({ ...preset })}
                  style={{
                    padding: '5px 10px',
                    borderRadius: 999,
                    border: `1px solid ${active ? '#38bdf8' : '#334155'}`,
                    background: active ? 'rgba(2, 132, 199, 0.35)' : '#1e293b',
                    color: active ? '#e0f2fe' : '#cbd5e1',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {preset.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Name & Sky Preset */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 8 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
            <span style={{ color: '#94a3b8' }}>背景名</span>
            <input
              type="text"
              value={design.name}
              onChange={(e) => updateField('name', e.target.value)}
              style={{
                padding: '6px 9px',
                borderRadius: 8,
                border: '1px solid #334155',
                background: '#0b1220',
                color: '#f8fafc',
                fontSize: 13,
              }}
            />
          </label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 12, color: '#94a3b8' }}>空タイプ</span>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {SKY_PRESET_OPTIONS.map((opt) => {
                const active = design.skyPreset === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateField('skyPreset', opt.value)}
                    style={{
                      flex: '1 1 70px',
                      padding: '6px 8px',
                      borderRadius: 8,
                      border: `1px solid ${active ? '#38bdf8' : '#334155'}`,
                      background: active ? '#0c4a6e' : '#1e293b',
                      color: active ? '#e0f2fe' : '#cbd5e1',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {opt.emoji} {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Colors & Ambient */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))',
            gap: 10,
            padding: 10,
            borderRadius: 10,
            background: 'rgba(15, 23, 42, 0.72)',
            border: '1px solid #1e293b',
          }}
        >
          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}>
            <span style={{ color: '#cbd5e1' }}>背景色</span>
            <input
              type="color"
              value={design.backgroundColor}
              onChange={(e) => updateField('backgroundColor', e.target.value)}
              style={{ width: 42, height: 28, border: 'none', background: 'transparent', cursor: 'pointer' }}
            />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}>
            <span style={{ color: '#cbd5e1' }}>
              <input
                type="checkbox"
                checked={design.applyGroundColor}
                onChange={(e) => updateField('applyGroundColor', e.target.checked)}
                style={{ marginRight: 5 }}
              />
              地面の色も変更
            </span>
            <input
              type="color"
              value={design.groundColor}
              disabled={!design.applyGroundColor}
              onChange={(e) => updateField('groundColor', e.target.value)}
              style={{
                width: 42,
                height: 28,
                border: 'none',
                background: 'transparent',
                cursor: design.applyGroundColor ? 'pointer' : 'not-allowed',
                opacity: design.applyGroundColor ? 1 : 0.4,
              }}
            />
          </label>
          <label style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
            <span style={{ color: '#cbd5e1' }}>環境光の明るさ: {design.ambientIntensity.toFixed(2)}</span>
            <input
              type="range"
              min={0.1}
              max={1.8}
              step={0.05}
              value={design.ambientIntensity}
              onChange={(e) => updateField('ambientIntensity', Number(e.target.value))}
            />
          </label>
        </div>

        {/* Fog Controls */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            padding: 10,
            borderRadius: 10,
            background: 'rgba(15, 23, 42, 0.72)',
            border: '1px solid #1e293b',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: '#e2e8f0' }}>
              <input
                type="checkbox"
                checked={design.fogEnabled}
                onChange={(e) => updateField('fogEnabled', e.target.checked)}
              />
              🌫️ 霧（フォグ）を使う
            </label>
            <input
              type="color"
              value={design.fogColor}
              disabled={!design.fogEnabled}
              onChange={(e) => updateField('fogColor', e.target.value)}
              aria-label="霧の色"
              style={{
                width: 42,
                height: 26,
                border: 'none',
                background: 'transparent',
                opacity: design.fogEnabled ? 1 : 0.4,
              }}
            />
          </div>
          {design.fogEnabled && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11.5 }}>
                <span style={{ color: '#94a3b8' }}>開始距離: {design.fogNear}m</span>
                <input
                  type="range"
                  min={5}
                  max={250}
                  step={5}
                  value={design.fogNear}
                  onChange={(e) => updateField('fogNear', Number(e.target.value))}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11.5 }}>
                <span style={{ color: '#94a3b8' }}>最大距離: {design.fogFar}m</span>
                <input
                  type="range"
                  min={25}
                  max={600}
                  step={5}
                  value={design.fogFar}
                  onChange={(e) => updateField('fogFar', Number(e.target.value))}
                />
              </label>
            </div>
          )}
        </div>

        {/* Optional full 3D World Biome shortcut */}
        {onLoadWorldPreset && (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              padding: 10,
              borderRadius: 10,
              background: 'rgba(15, 23, 42, 0.55)',
              border: '1px dashed #334155',
            }}
          >
            <div style={{ fontSize: 11.5, color: '#94a3b8' }}>
              🗺️ 地形ごと背景ワールドを読み込む（現在の空タイプ「{selectedTimeOfDay}」で生成）
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {WORLD_BIOME_PRESETS.map((biome) => (
                <button
                  key={biome.key}
                  type="button"
                  onClick={() => {
                    onLoadWorldPreset(biome.key, selectedTimeOfDay);
                    setStatusMsg(`「${biome.label}」を読み込みました`);
                    onClose();
                  }}
                  style={{
                    padding: '5px 9px',
                    borderRadius: 8,
                    border: '1px solid #334155',
                    background: '#1e293b',
                    color: '#e2e8f0',
                    fontSize: 11.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {biome.emoji} {biome.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={handleApply}
            style={{
              flex: '1 1 160px',
              padding: '9px 14px',
              borderRadius: 10,
              border: '1px solid #38bdf8',
              background: 'linear-gradient(135deg, #0284c7 0%, #0ea5e9 100%)',
              color: '#f0f9ff',
              fontSize: 13.5,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            🌄 シーンに適用
          </button>
          <button
            type="button"
            onClick={handleSave}
            style={{
              padding: '9px 12px',
              borderRadius: 10,
              border: '1px solid #334155',
              background: '#1e293b',
              color: '#e2e8f0',
              fontSize: 12.5,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            💾 保存
          </button>
          <button
            type="button"
            onClick={() => {
              void handleCopyJson();
            }}
            style={{
              padding: '9px 12px',
              borderRadius: 10,
              border: '1px solid #334155',
              background: '#1e293b',
              color: '#cbd5e1',
              fontSize: 12.5,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            📋 JSON
          </button>
        </div>

        {statusMsg && (
          <div style={{ fontSize: 12, color: '#7dd3fc', fontWeight: 600 }}>{statusMsg}</div>
        )}
      </div>
    </div>
  );
};
