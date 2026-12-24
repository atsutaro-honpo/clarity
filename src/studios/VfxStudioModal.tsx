import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ParticleSystem, type ParticleEmitOptions } from '../engine';
import {
  BUILTIN_VFX_PRESETS,
  loadCustomVfxPresets,
  normalizeVfxPreset,
  saveCustomVfxPresets,
  toParticleEmitOptions,
  type VfxPresetConfig,
} from './vfxPresets';

export interface VfxStudioModalProps {
  onFireInScene: (layers: ParticleEmitOptions[]) => void;
  onClose: () => void;
}

export const VfxStudioModal: React.FC<VfxStudioModalProps> = ({ onFireInScene, onClose }) => {
  const [preset, setPreset] = useState<VfxPresetConfig>(() => ({ ...BUILTIN_VFX_PRESETS[0] }));
  const [customPresets, setCustomPresets] = useState<VfxPresetConfig[]>(() =>
    loadCustomVfxPresets()
  );
  const [statusMsg, setStatusMsg] = useState<string>('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewSystemRef = useRef<ParticleSystem>(new ParticleSystem());
  const presetRef = useRef<VfxPresetConfig>(preset);
  presetRef.current = preset;

  const triggerPreviewBurst = useCallback((cfg?: VfxPresetConfig) => {
    const sys = previewSystemRef.current;
    sys.clear();
    const layers = toParticleEmitOptions(cfg ?? presetRef.current, { x: 0, y: 0, z: 0 });
    for (const layer of layers) {
      sys.emit(layer);
    }
  }, []);

  // プレビューキャンバス描画ループ（軽量 2D Canvas・iPhone でも 60fps）
  useEffect(() => {
    triggerPreviewBurst(preset);
    let rafId = 0;
    let lastTime = performance.now();
    let autoLoopTimer = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      autoLoopTimer += dt;

      const sys = previewSystemRef.current;
      sys.update(dt);

      // 消えたら自動で再再生して変化をすぐ確認できるようにする
      if (sys.getParticles().length === 0 && autoLoopTimer > 0.35) {
        autoLoopTimer = 0;
        triggerPreviewBurst(presetRef.current);
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.fillStyle = '#090f1d';
          ctx.fillRect(0, 0, w, h);

          // 控えめな十字ガイド
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(w / 2, 0);
          ctx.lineTo(w / 2, h);
          ctx.moveTo(0, h / 2);
          ctx.lineTo(w, h / 2);
          ctx.stroke();

          const scale = 18;
          for (const p of sys.getParticles()) {
            const sx = w / 2 + p.x * scale;
            const sy = h / 2 - p.y * scale;
            const r = Math.max(1.2, p.size * scale * 0.9);
            const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(sx, sy, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateField = <K extends keyof VfxPresetConfig>(key: K, value: VfxPresetConfig[K]) => {
    setPreset((prev) => {
      const next = normalizeVfxPreset({ ...prev, [key]: value });
      triggerPreviewBurst(next);
      return next;
    });
  };

  const handleSaveCustom = () => {
    const id = `custom-${Date.now()}`;
    const savedItem = normalizeVfxPreset({
      ...preset,
      id,
      name: preset.name.trim() || 'My VFX',
    });
    const nextList = [savedItem, ...customPresets].slice(0, 12);
    setCustomPresets(nextList);
    saveCustomVfxPresets(nextList);
    setStatusMsg(`「${savedItem.name}」を保存しました`);
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(preset, null, 2));
      setStatusMsg('JSON をコピーしました');
    } catch {
      setStatusMsg('コピーに失敗しました');
    }
  };

  const allPresets = [...BUILTIN_VFX_PRESETS, ...customPresets];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="VFX Studio"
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
          border: '1px solid rgba(251, 146, 60, 0.55)',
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
            <strong style={{ fontSize: 17, color: '#fdba74' }}>✨ VFX Studio（爆発・演出エディタ）</strong>
            <div style={{ fontSize: 11.5, color: '#94a3b8' }}>
              パラメータを調整してその場で爆発・火花・魔法をテスト発射できます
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
          {allPresets.map((item) => {
            const active = preset.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  const next = normalizeVfxPreset(item);
                  setPreset(next);
                  triggerPreviewBurst(next);
                }}
                style={{
                  padding: '5px 10px',
                  borderRadius: 999,
                  border: active ? '1.5px solid #fb923c' : '1px solid rgba(148,163,184,0.3)',
                  background: active ? 'rgba(234, 88, 12, 0.28)' : 'rgba(30, 41, 59, 0.65)',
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

        {/* Live Preview Canvas */}
        <div style={{ position: 'relative', borderRadius: 12, overflow: 'hidden', border: '1px solid #334155' }}>
          <canvas
            ref={canvasRef}
            width={480}
            height={170}
            onClick={() => triggerPreviewBurst()}
            style={{ width: '100%', height: 155, display: 'block', cursor: 'pointer' }}
            title="タップで再発射"
          />
          <button
            type="button"
            onClick={() => triggerPreviewBurst()}
            style={{
              position: 'absolute',
              right: 8,
              bottom: 8,
              padding: '4px 10px',
              borderRadius: 7,
              border: '1px solid rgba(251,146,60,0.55)',
              background: 'rgba(15,23,42,0.82)',
              color: '#fed7aa',
              fontSize: 11,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            ↻ 再生
          </button>
        </div>

        {/* Name + Colors */}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <input
            type="text"
            value={preset.name}
            onChange={(e) => setPreset((prev) => ({ ...prev, name: e.target.value }))}
            placeholder="エフェクト名"
            style={{
              flex: 1,
              minWidth: 130,
              padding: '6px 10px',
              borderRadius: 8,
              border: '1px solid #334155',
              background: '#0f172a',
              color: '#f8fafc',
              fontSize: 12.5,
            }}
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: '#cbd5e1' }}>
            メイン色
            <input
              type="color"
              value={preset.primaryColor}
              onChange={(e) => updateField('primaryColor', e.target.value)}
            />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: '#cbd5e1' }}>
            サブ色
            <input
              type="color"
              value={preset.secondaryColor}
              onChange={(e) => updateField('secondaryColor', e.target.value)}
            />
          </label>
        </div>

        {/* Sliders */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <SliderField
            label={`粒の数: ${preset.count}`}
            min={4}
            max={80}
            step={1}
            value={preset.count}
            onChange={(v) => updateField('count', v)}
          />
          <SliderField
            label={`速さ: ${preset.speedMax.toFixed(1)}`}
            min={2}
            max={22}
            step={0.5}
            value={preset.speedMax}
            onChange={(v) => updateField('speedMax', v)}
          />
          <SliderField
            label={`サイズ: ${preset.size.toFixed(2)}`}
            min={0.08}
            max={1.0}
            step={0.02}
            value={preset.size}
            onChange={(v) => updateField('size', v)}
          />
          <SliderField
            label={`持続時間: ${preset.life.toFixed(2)}s`}
            min={0.15}
            max={2.2}
            step={0.05}
            value={preset.life}
            onChange={(v) => updateField('life', v)}
          />
          <SliderField
            label={`減速 (drag): ${preset.drag.toFixed(1)}`}
            min={0.5}
            max={8.0}
            step={0.1}
            value={preset.drag}
            onChange={(v) => updateField('drag', v)}
          />
          <SliderField
            label={`奥行き広がり: ${preset.spreadZ.toFixed(1)}`}
            min={0}
            max={12}
            step={0.5}
            value={preset.spreadZ}
            onChange={(v) => updateField('spreadZ', v)}
          />
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#cbd5e1', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={preset.useSecondaryLayer}
            onChange={(e) => updateField('useSecondaryLayer', e.target.checked)}
          />
          2層目（芯の閃光・余波）を重ねる
        </label>

        {/* Actions */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => {
              onFireInScene(toParticleEmitOptions(preset, { x: 0, y: 1.5, z: 0 }));
              setStatusMsg('3D シーンに発射しました！');
            }}
            style={{
              flex: 1,
              minWidth: 160,
              padding: '9px 14px',
              borderRadius: 9,
              border: 'none',
              background: 'linear-gradient(135deg, #f97316, #ea580c)',
              color: '#fff',
              fontSize: 13,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            🚀 シーンでテスト発射
          </button>
          <button type="button" onClick={handleSaveCustom} style={secondaryBtn}>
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
      style={{ accentColor: '#fb923c' }}
    />
  </label>
);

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
