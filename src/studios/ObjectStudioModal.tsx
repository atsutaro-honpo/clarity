import React, { useState } from 'react';
import type { CreateEntityOptions } from '../engine';
import {
  BUILTIN_OBJECT_DESIGNS,
  OBJECT_SHAPES,
  loadCustomObjectDesigns,
  normalizeObjectDesign,
  saveCustomObjectDesigns,
  toCreateEntityOptions,
  type ObjectDesignConfig,
  type ObjectShapeType,
} from './objectPresets';

export interface ObjectStudioModalProps {
  onSpawnObject: (options: CreateEntityOptions) => void;
  onClose: () => void;
}

export const ObjectStudioModal: React.FC<ObjectStudioModalProps> = ({
  onSpawnObject,
  onClose,
}) => {
  const [design, setDesign] = useState<ObjectDesignConfig>(() => ({
    ...BUILTIN_OBJECT_DESIGNS[0],
  }));
  const [customDesigns, setCustomDesigns] = useState<ObjectDesignConfig[]>(() =>
    loadCustomObjectDesigns()
  );
  const [statusMsg, setStatusMsg] = useState('');

  const updateField = <K extends keyof ObjectDesignConfig>(
    key: K,
    value: ObjectDesignConfig[K]
  ) => {
    setDesign((prev) => normalizeObjectDesign({ ...prev, [key]: value }));
  };

  const handleSave = () => {
    const saved = normalizeObjectDesign({
      ...design,
      id: `custom-${Date.now()}`,
      name: design.name.trim() || 'My Object',
    });
    const nextList = [saved, ...customDesigns].slice(0, 12);
    setCustomDesigns(nextList);
    saveCustomObjectDesigns(nextList);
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

  const allDesigns = [...BUILTIN_OBJECT_DESIGNS, ...customDesigns];

  // 軽量な CSS プレビュー（追加の WebGL コンテキストを消費しない）
  const glow =
    design.emissiveIntensity > 0.02
      ? `0 0 ${Math.round(14 + design.emissiveIntensity * 22)}px ${design.emissive}`
      : '0 10px 24px rgba(0,0,0,0.45)';
  const specularAlpha = Math.max(0.08, (1 - design.roughness) * 0.55 + design.metalness * 0.35);
  const previewW = Math.min(112, Math.max(40, design.width * 28));
  const previewH = Math.min(112, Math.max(40, design.height * 28));
  const borderRadius =
    design.shape === 'sphere3d'
      ? '50%'
      : design.shape === 'capsule3d'
        ? '999px'
        : design.shape === 'cylinder3d'
          ? '18% / 12%'
          : design.shape === 'cone3d'
            ? '6px'
            : '10px';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Object Studio"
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
          maxWidth: 520,
          maxHeight: 'calc(100vh - 24px)',
          overflowY: 'auto',
          borderRadius: 16,
          background: 'linear-gradient(180deg, #0f172a 0%, #111c33 100%)',
          border: '1px solid rgba(52, 211, 153, 0.55)',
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
            <strong style={{ fontSize: 17, color: '#6ee7b7' }}>
              🧊 Object Studio（オブジェクト作成）
            </strong>
            <div style={{ fontSize: 11.5, color: '#94a3b8' }}>
              形・サイズ・色・質感（金属 / 発光）をデザインしてすぐ配置できます
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: '#1e293b',
              border: '1px solid #334155',
              color: '#e2e8f0',
              borderRadius: 8,
              padding: '5px 10px',
              fontSize: 12,
              cursor: 'pointer',
            }}
          >
            ✕
          </button>
        </div>

        {/* Presets */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {allDesigns.map((item) => {
            const active = design.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setDesign(normalizeObjectDesign(item))}
                style={{
                  padding: '5px 10px',
                  borderRadius: 999,
                  border: active ? '1.5px solid #34d399' : '1px solid rgba(148,163,184,0.3)',
                  background: active ? 'rgba(16, 185, 129, 0.25)' : 'rgba(30, 41, 59, 0.65)',
                  color: '#f8fafc',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {item.emoji} {item.name}
              </button>
            );
          })}
        </div>

        {/* Lightweight Shaded Preview */}
        <div
          style={{
            height: 144,
            borderRadius: 12,
            border: '1px solid #334155',
            background: 'radial-gradient(circle at 50% 38%, #1e293b 0%, #090f1d 78%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            position: 'relative',
          }}
        >
          <div
            style={{
              width: previewW,
              height: previewH,
              borderRadius,
              clipPath:
                design.shape === 'cone3d' ? 'polygon(50% 0%, 100% 100%, 0% 100%)' : undefined,
              background: `linear-gradient(135deg, rgba(255,255,255,${specularAlpha.toFixed(
                2
              )}) 0%, ${design.color} 42%, rgba(0,0,0,0.42) 100%)`,
              boxShadow: glow,
              transition: 'all 0.16s ease',
            }}
          />
          <span
            style={{
              position: 'absolute',
              right: 10,
              bottom: 8,
              fontSize: 10.5,
              color: '#94a3b8',
            }}
          >
            {design.width.toFixed(1)} × {design.height.toFixed(1)} × {design.depth.toFixed(1)} m
          </span>
        </div>

        {/* Name, Tag, Shape */}
        <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr 1fr', gap: 8 }}>
          <label style={labelStyle}>
            名前
            <input
              type="text"
              value={design.name}
              onChange={(e) => setDesign((p) => ({ ...p, name: e.target.value }))}
              style={inputStyle}
            />
          </label>
          <label style={labelStyle}>
            タグ
            <input
              type="text"
              value={design.tag}
              onChange={(e) => setDesign((p) => ({ ...p, tag: e.target.value }))}
              style={inputStyle}
            />
          </label>
          <label style={labelStyle}>
            形状
            <select
              value={design.shape}
              onChange={(e) => updateField('shape', e.target.value as ObjectShapeType)}
              style={inputStyle}
            >
              {OBJECT_SHAPES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Colors */}
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#cbd5e1' }}>
            本体色
            <input
              type="color"
              value={design.color}
              onChange={(e) => updateField('color', e.target.value)}
            />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#cbd5e1' }}>
            発光色
            <input
              type="color"
              value={design.emissive}
              onChange={(e) => updateField('emissive', e.target.value)}
            />
          </label>
        </div>

        {/* Sliders */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <SliderField
            label={`幅 (W): ${design.width.toFixed(1)}`}
            min={0.4}
            max={8}
            step={0.1}
            value={design.width}
            onChange={(v) => updateField('width', v)}
          />
          <SliderField
            label={`高さ (H): ${design.height.toFixed(1)}`}
            min={0.4}
            max={8}
            step={0.1}
            value={design.height}
            onChange={(v) => updateField('height', v)}
          />
          <SliderField
            label={`奥行き (D): ${design.depth.toFixed(1)}`}
            min={0.4}
            max={8}
            step={0.1}
            value={design.depth}
            onChange={(v) => updateField('depth', v)}
          />
          <SliderField
            label={`金属感 (metalness): ${design.metalness.toFixed(2)}`}
            min={0}
            max={1}
            step={0.05}
            value={design.metalness}
            onChange={(v) => updateField('metalness', v)}
          />
          <SliderField
            label={`粗さ (roughness): ${design.roughness.toFixed(2)}`}
            min={0.05}
            max={1}
            step={0.05}
            value={design.roughness}
            onChange={(v) => updateField('roughness', v)}
          />
          <SliderField
            label={`発光 (emissive): ${design.emissiveIntensity.toFixed(2)}`}
            min={0}
            max={1.8}
            step={0.05}
            value={design.emissiveIntensity}
            onChange={(v) => updateField('emissiveIntensity', v)}
          />
        </div>

        {/* Flags */}
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 12, color: '#cbd5e1' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={design.isStatic}
              onChange={(e) => updateField('isStatic', e.target.checked)}
            />
            動かない（Static）
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={design.isTrigger}
              onChange={(e) => updateField('isTrigger', e.target.checked)}
            />
            通り抜け（Trigger）
          </label>
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => {
              onSpawnObject(toCreateEntityOptions(design, { x: 0, z: 0 }));
              setStatusMsg(`「${design.name}」を配置しました`);
            }}
            style={{
              flex: 1,
              minWidth: 160,
              padding: '9px 14px',
              borderRadius: 9,
              border: 'none',
              background: 'linear-gradient(135deg, #10b981, #0ea5e9)',
              color: '#fff',
              fontSize: 13,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            🧊 シーンに配置する
          </button>
          <button type="button" onClick={handleSave} style={secondaryBtn}>
            💾 保存
          </button>
          <button type="button" onClick={handleCopyJson} style={secondaryBtn}>
            JSON コピー
          </button>
        </div>

        {statusMsg && (
          <div style={{ fontSize: 11.5, color: '#6ee7b7', textAlign: 'right' }}>{statusMsg}</div>
        )}
      </div>
    </div>
  );
};

interface SliderFieldProps {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
}

const SliderField: React.FC<SliderFieldProps> = ({ label, min, max, step, value, onChange }) => (
  <label style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11.5, color: '#cbd5e1' }}>
    <span>{label}</span>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      style={{ accentColor: '#34d399' }}
    />
  </label>
);

const labelStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 3,
  fontSize: 11.5,
  color: '#cbd5e1',
};

const inputStyle: React.CSSProperties = {
  padding: '6px 8px',
  borderRadius: 7,
  border: '1px solid #334155',
  background: '#0f172a',
  color: '#f8fafc',
  fontSize: 12,
};

const secondaryBtn: React.CSSProperties = {
  padding: '9px 12px',
  borderRadius: 9,
  border: '1px solid rgba(148,163,184,0.4)',
  background: 'rgba(30, 41, 59, 0.72)',
  color: '#e2e8f0',
  fontSize: 12,
  fontWeight: 700,
  cursor: 'pointer',
};
