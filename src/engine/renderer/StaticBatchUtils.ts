import type { Entity } from '../core/Entity';

export type BatchablePrimitiveType = 'box3d' | 'cylinder3d' | 'cone3d' | 'sphere3d';

export interface StaticBatchBucketSpec {
  key: string;
  type: BatchablePrimitiveType;
  castShadow: boolean;
  receiveShadow: boolean;
  metalness: number;
  roughness: number;
}

const BATCHABLE_TYPES: ReadonlySet<string> = new Set<BatchablePrimitiveType>([
  'box3d',
  'cylinder3d',
  'cone3d',
  'sphere3d',
]);

export function quantizeMetalness(value?: number): number {
  const v = value ?? 0.1;
  if (v <= 0.25) return 0.1;
  if (v <= 0.55) return 0.4;
  return 0.7;
}

export function quantizeRoughness(value?: number): number {
  const v = value ?? 0.7;
  if (v <= 0.4) return 0.3;
  if (v <= 0.72) return 0.6;
  return 0.85;
}

/**
 * 静的プリミティブを InstancedMesh で自動バッチングできるか判定し、バケット仕様を返す。
 * テクスチャ・GLB・スプライト・角丸指定・半透明・発光・ボクセルは個別描画へフォールバックする。
 */
export function getStaticBatchBucket(entity: Entity): StaticBatchBucketSpec | null {
  if (!entity.isStatic) return null;

  const r = entity.renderable;
  if (r.visible === false) return null;
  if (r.blockPreset) return null;
  if (r.visualPreset) return null;
  if (r.textureUrl || r.modelUrl || r.spriteSheet) return null;
  if (r.roundness !== undefined && r.roundness > 0) return null;
  if (r.opacity !== undefined && r.opacity < 0.999) return null;
  if (Boolean(r.emissive) && (r.emissiveIntensity ?? 1) > 0) return null;
  if (!BATCHABLE_TYPES.has(r.type)) return null;

  const type = r.type as BatchablePrimitiveType;
  const castShadow = r.castShadow ?? true;
  const receiveShadow = r.receiveShadow ?? true;
  const metalness = quantizeMetalness(r.metalness);
  const roughness = quantizeRoughness(r.roughness);

  return {
    key: `${type}|${castShadow ? 1 : 0}|${receiveShadow ? 1 : 0}|${metalness}|${roughness}`,
    type,
    castShadow,
    receiveShadow,
    metalness,
    roughness,
  };
}
