import type { CreateEntityOptions, RenderableType } from '../engine';

export type ObjectShapeType = 'box3d' | 'sphere3d' | 'cylinder3d' | 'cone3d' | 'capsule3d';

export interface ObjectDesignConfig {
  version: 1;
  id: string;
  name: string;
  emoji: string;
  tag: string;
  shape: ObjectShapeType;
  width: number;
  height: number;
  depth: number;
  color: string;
  metalness: number;
  roughness: number;
  emissive: string;
  emissiveIntensity: number;
  isStatic: boolean;
  isTrigger: boolean;
}

export const OBJECT_STUDIO_STORAGE_KEY = 'clarity_object_designs_v1';

export const OBJECT_SHAPES: ReadonlyArray<{ value: ObjectShapeType; label: string }> = [
  { value: 'box3d', label: '箱 (Box)' },
  { value: 'sphere3d', label: '球 (Sphere)' },
  { value: 'cylinder3d', label: '円柱 (Cylinder)' },
  { value: 'cone3d', label: '円錐 (Cone)' },
  { value: 'capsule3d', label: 'カプセル (Capsule)' },
];

export const BUILTIN_OBJECT_DESIGNS: readonly ObjectDesignConfig[] = [
  {
    version: 1,
    id: 'crate',
    name: '木箱クレート',
    emoji: '📦',
    tag: 'prop',
    shape: 'box3d',
    width: 1.5,
    height: 1.5,
    depth: 1.5,
    color: '#b45309',
    metalness: 0.05,
    roughness: 0.85,
    emissive: '#000000',
    emissiveIntensity: 0,
    isStatic: true,
    isTrigger: false,
  },
  {
    version: 1,
    id: 'crystal',
    name: '発光クリスタル',
    emoji: '💎',
    tag: 'gem',
    shape: 'cone3d',
    width: 1.1,
    height: 2.2,
    depth: 1.1,
    color: '#22d3ee',
    metalness: 0.35,
    roughness: 0.18,
    emissive: '#06b6d4',
    emissiveIntensity: 0.65,
    isStatic: true,
    isTrigger: true,
  },
  {
    version: 1,
    id: 'barrel',
    name: 'メタルドラム缶',
    emoji: '🛢️',
    tag: 'prop',
    shape: 'cylinder3d',
    width: 1.0,
    height: 1.6,
    depth: 1.0,
    color: '#dc2626',
    metalness: 0.72,
    roughness: 0.32,
    emissive: '#000000',
    emissiveIntensity: 0,
    isStatic: false,
    isTrigger: false,
  },
  {
    version: 1,
    id: 'pillar',
    name: '大理石ピラー',
    emoji: '🏛️',
    tag: 'building',
    shape: 'cylinder3d',
    width: 1.2,
    height: 4.0,
    depth: 1.2,
    color: '#e2e8f0',
    metalness: 0.12,
    roughness: 0.45,
    emissive: '#000000',
    emissiveIntensity: 0,
    isStatic: true,
    isTrigger: false,
  },
  {
    version: 1,
    id: 'energy_orb',
    name: 'エネルギーオーブ',
    emoji: '🔮',
    tag: 'vfx',
    shape: 'sphere3d',
    width: 1.2,
    height: 1.2,
    depth: 1.2,
    color: '#a855f7',
    metalness: 0.2,
    roughness: 0.12,
    emissive: '#c084fc',
    emissiveIntensity: 0.8,
    isStatic: true,
    isTrigger: true,
  },
  {
    version: 1,
    id: 'pine',
    name: 'シンプルツリー',
    emoji: '🌲',
    tag: 'nature',
    shape: 'cone3d',
    width: 1.8,
    height: 3.4,
    depth: 1.8,
    color: '#15803d',
    metalness: 0.0,
    roughness: 0.9,
    emissive: '#000000',
    emissiveIntensity: 0,
    isStatic: true,
    isTrigger: false,
  },
];

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.max(min, Math.min(max, n));
}

function isObjectShape(v: unknown): v is ObjectShapeType {
  return (
    v === 'box3d' ||
    v === 'sphere3d' ||
    v === 'cylinder3d' ||
    v === 'cone3d' ||
    v === 'capsule3d'
  );
}

export function normalizeObjectDesign(input?: Partial<ObjectDesignConfig>): ObjectDesignConfig {
  const base = BUILTIN_OBJECT_DESIGNS[0];
  return {
    version: 1,
    id: typeof input?.id === 'string' && input.id.trim() ? input.id.trim() : base.id,
    name: typeof input?.name === 'string' && input.name.trim() ? input.name.trim() : base.name,
    emoji: typeof input?.emoji === 'string' && input.emoji.trim() ? input.emoji.trim() : '🧊',
    tag: typeof input?.tag === 'string' && input.tag.trim() ? input.tag.trim() : 'prop',
    shape: isObjectShape(input?.shape) ? input.shape : base.shape,
    width: clampNum(input?.width, 0.3, 12, base.width),
    height: clampNum(input?.height, 0.3, 12, base.height),
    depth: clampNum(input?.depth, 0.3, 12, base.depth),
    color: typeof input?.color === 'string' ? input.color : base.color,
    metalness: clampNum(input?.metalness, 0, 1, base.metalness),
    roughness: clampNum(input?.roughness, 0, 1, base.roughness),
    emissive: typeof input?.emissive === 'string' ? input.emissive : '#000000',
    emissiveIntensity: clampNum(input?.emissiveIntensity, 0, 2, base.emissiveIntensity),
    isStatic: typeof input?.isStatic === 'boolean' ? input.isStatic : base.isStatic,
    isTrigger: typeof input?.isTrigger === 'boolean' ? input.isTrigger : base.isTrigger,
  };
}

export function toCreateEntityOptions(
  design: ObjectDesignConfig,
  origin: { x: number; z: number } = { x: 0, z: 0 }
): CreateEntityOptions {
  const shapeType: RenderableType = design.shape;
  return {
    name: design.name,
    tag: design.tag,
    transform: {
      x: origin.x,
      y: design.height * 0.5,
      z: origin.z,
      width: design.width,
      height: design.height,
      depth: design.depth,
    },
    renderable: {
      type: shapeType,
      color: design.color,
      metalness: design.metalness,
      roughness: design.roughness,
      emissive: design.emissiveIntensity > 0 ? design.emissive : undefined,
      emissiveIntensity: design.emissiveIntensity > 0 ? design.emissiveIntensity : undefined,
    },
    isStatic: design.isStatic,
    isTrigger: design.isTrigger,
  };
}

export function loadCustomObjectDesigns(): ObjectDesignConfig[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(OBJECT_STUDIO_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => normalizeObjectDesign(item as Partial<ObjectDesignConfig>));
  } catch {
    return [];
  }
}

export function saveCustomObjectDesigns(designs: readonly ObjectDesignConfig[]): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(OBJECT_STUDIO_STORAGE_KEY, JSON.stringify(designs));
  } catch {
    // ignore storage errors
  }
}
