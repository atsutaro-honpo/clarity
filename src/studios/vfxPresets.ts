import type { ParticleEmitOptions } from '../engine';

export interface VfxPresetConfig {
  version: 1;
  id: string;
  name: string;
  emoji: string;
  primaryColor: string;
  secondaryColor: string;
  count: number;
  speedMin: number;
  speedMax: number;
  size: number;
  life: number;
  drag: number;
  spreadZ: number;
  /** 2層目（芯の閃光や煙）を同時発生させるか */
  useSecondaryLayer: boolean;
  secondaryCount: number;
  secondarySizeScale: number;
  secondarySpeedScale: number;
}

export const VFX_STORAGE_KEY = 'clarity_vfx_presets_v1';

export const BUILTIN_VFX_PRESETS: readonly VfxPresetConfig[] = [
  {
    version: 1,
    id: 'explosion',
    name: '爆発',
    emoji: '💥',
    primaryColor: '#ff7a18',
    secondaryColor: '#fde047',
    count: 28,
    speedMin: 3,
    speedMax: 11,
    size: 0.42,
    life: 0.72,
    drag: 2.8,
    spreadZ: 6,
    useSecondaryLayer: true,
    secondaryCount: 16,
    secondarySizeScale: 1.35,
    secondarySpeedScale: 0.55,
  },
  {
    version: 1,
    id: 'sparks',
    name: '火花',
    emoji: '⚡',
    primaryColor: '#facc15',
    secondaryColor: '#fb923c',
    count: 24,
    speedMin: 5,
    speedMax: 14,
    size: 0.16,
    life: 0.42,
    drag: 2.2,
    spreadZ: 7,
    useSecondaryLayer: true,
    secondaryCount: 10,
    secondarySizeScale: 0.85,
    secondarySpeedScale: 1.15,
  },
  {
    version: 1,
    id: 'smoke',
    name: '煙',
    emoji: '💨',
    primaryColor: '#94a3b8',
    secondaryColor: '#475569',
    count: 18,
    speedMin: 1,
    speedMax: 4,
    size: 0.65,
    life: 1.35,
    drag: 1.6,
    spreadZ: 3,
    useSecondaryLayer: true,
    secondaryCount: 12,
    secondarySizeScale: 1.25,
    secondarySpeedScale: 0.7,
  },
  {
    version: 1,
    id: 'heal',
    name: '回復・キラキラ',
    emoji: '✨',
    primaryColor: '#34d399',
    secondaryColor: '#a7f3d0',
    count: 22,
    speedMin: 1.5,
    speedMax: 5.5,
    size: 0.24,
    life: 0.9,
    drag: 2.0,
    spreadZ: 4,
    useSecondaryLayer: true,
    secondaryCount: 12,
    secondarySizeScale: 0.75,
    secondarySpeedScale: 0.6,
  },
  {
    version: 1,
    id: 'magic',
    name: '魔法',
    emoji: '🔮',
    primaryColor: '#a855f7',
    secondaryColor: '#38bdf8',
    count: 32,
    speedMin: 2.5,
    speedMax: 9,
    size: 0.28,
    life: 0.85,
    drag: 2.4,
    spreadZ: 6,
    useSecondaryLayer: true,
    secondaryCount: 18,
    secondarySizeScale: 1.15,
    secondarySpeedScale: 0.5,
  },
  {
    version: 1,
    id: 'shockwave',
    name: '衝撃波',
    emoji: '🌊',
    primaryColor: '#38bdf8',
    secondaryColor: '#e0f2fe',
    count: 36,
    speedMin: 8,
    speedMax: 13,
    size: 0.26,
    life: 0.48,
    drag: 4.5,
    spreadZ: 8,
    useSecondaryLayer: true,
    secondaryCount: 14,
    secondarySizeScale: 0.9,
    secondarySpeedScale: 1.25,
  },
];

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.max(min, Math.min(max, n));
}

export function normalizeVfxPreset(input?: Partial<VfxPresetConfig>): VfxPresetConfig {
  const base = BUILTIN_VFX_PRESETS[0];
  return {
    version: 1,
    id: typeof input?.id === 'string' && input.id.trim() ? input.id.trim() : base.id,
    name: typeof input?.name === 'string' && input.name.trim() ? input.name.trim() : base.name,
    emoji: typeof input?.emoji === 'string' && input.emoji.trim() ? input.emoji.trim() : '✨',
    primaryColor:
      typeof input?.primaryColor === 'string' ? input.primaryColor : base.primaryColor,
    secondaryColor:
      typeof input?.secondaryColor === 'string' ? input.secondaryColor : base.secondaryColor,
    count: Math.round(clampNum(input?.count, 2, 80, base.count)),
    speedMin: clampNum(input?.speedMin, 0.5, 20, base.speedMin),
    speedMax: clampNum(input?.speedMax, 1, 24, base.speedMax),
    size: clampNum(input?.size, 0.06, 1.2, base.size),
    life: clampNum(input?.life, 0.12, 2.5, base.life),
    drag: clampNum(input?.drag, 0.2, 10, base.drag),
    spreadZ: clampNum(input?.spreadZ, 0, 12, base.spreadZ),
    useSecondaryLayer:
      typeof input?.useSecondaryLayer === 'boolean'
        ? input.useSecondaryLayer
        : base.useSecondaryLayer,
    secondaryCount: Math.round(clampNum(input?.secondaryCount, 2, 60, base.secondaryCount)),
    secondarySizeScale: clampNum(input?.secondarySizeScale, 0.3, 2.5, base.secondarySizeScale),
    secondarySpeedScale: clampNum(input?.secondarySpeedScale, 0.2, 2.0, base.secondarySpeedScale),
  };
}

export function toParticleEmitOptions(
  preset: VfxPresetConfig,
  origin: { x: number; y: number; z?: number }
): ParticleEmitOptions[] {
  const speedMin = Math.min(preset.speedMin, preset.speedMax);
  const speedMax = Math.max(preset.speedMin, preset.speedMax);
  const layers: ParticleEmitOptions[] = [
    {
      x: origin.x,
      y: origin.y,
      z: origin.z ?? 0,
      count: preset.count,
      color: preset.primaryColor,
      speedMin,
      speedMax,
      size: preset.size,
      life: preset.life,
      drag: preset.drag,
      spreadZ: preset.spreadZ,
    },
  ];
  if (preset.useSecondaryLayer) {
    layers.push({
      x: origin.x,
      y: origin.y,
      z: origin.z ?? 0,
      count: preset.secondaryCount,
      color: preset.secondaryColor,
      speedMin: speedMin * preset.secondarySpeedScale,
      speedMax: speedMax * preset.secondarySpeedScale,
      size: preset.size * preset.secondarySizeScale,
      life: preset.life * 0.82,
      drag: preset.drag * 1.1,
      spreadZ: preset.spreadZ * 0.8,
    });
  }
  return layers;
}

export function loadCustomVfxPresets(): VfxPresetConfig[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(VFX_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => normalizeVfxPreset(item as Partial<VfxPresetConfig>));
  } catch {
    return [];
  }
}

export function saveCustomVfxPresets(presets: readonly VfxPresetConfig[]): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(VFX_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // ignore storage errors
  }
}
