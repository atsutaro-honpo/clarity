import * as THREE from 'three';
import type { Entity } from '../core/Entity';
import type { InstancedBounds } from './StaticBatcher';
import {
  buildVisualPresetRig,
  disposeVisualPresetRig,
  getVisualPresetMeta,
  getVisualPresetSignature,
  type VisualPresetRig,
} from './VisualPresetRegistry';

export interface VisualPresetInstancerStats {
  bucketCount: number;
  instancedMeshCount: number;
  totalEntities: number;
  savedDrawCalls: number;
  rebuildCount: number;
}

interface InstancedPartSpec {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  localMatrix: THREE.Matrix4;
  castShadow: boolean;
  receiveShadow: boolean;
}

interface PresetInstanceBucket {
  signature: string;
  templateRig: VisualPresetRig;
  parts: InstancedPartSpec[];
  meshes: THREE.InstancedMesh[];
  entityIds: string[];
  capacity: number;
  contentHash: number;
  sphereX: number;
  sphereY: number;
  sphereZ: number;
  sphereRadius: number;
}

/**
 * 静的・複数配置された高品質プロシージャル 3D モデル（visualPreset）を
 * サブパーツ単位の THREE.InstancedMesh へ自動集約する GPU インスタンサー。
 *
 * - 同一シグネチャの静的 Entity が 2 個以上あるとき自動で GPU Instancing に昇格
 * - 内容ハッシュ差分比較により未変更バケットの再計算・GPU アップロードを完全スキップ
 * - 各 InstancedMesh に厳密な boundingSphere を設定し frustumCulled=true を維持
 * - O(1) の instanceId -> entityId 逆引きでエディタのクリック選択にも対応
 */
export class VisualPresetInstancer {
  private readonly buckets = new Map<string, PresetInstanceBucket>();
  private readonly meshToBucket = new WeakMap<THREE.Object3D, PresetInstanceBucket>();
  private readonly boundsByEntityId = new Map<string, InstancedBounds>();

  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpEntityMat = new THREE.Matrix4();
  private readonly tmpFinalMat = new THREE.Matrix4();
  private rebuildCount = 0;

  /**
   * 対象 Entity が GPU インスタンシング候補になり得るかを判定する。
   */
  static isEligible(entity: Entity): boolean {
    if (!entity.isStatic || entity.renderable.visible === false) return false;
    const preset = entity.renderable.visualPreset;
    if (!preset) return false;
    const meta = getVisualPresetMeta(preset);
    return Boolean(meta?.instancingEligible);
  }

  getBounds(entityId: string): InstancedBounds | undefined {
    return this.boundsByEntityId.get(entityId);
  }

  getStats(): VisualPresetInstancerStats {
    let instancedMeshCount = 0;
    let totalEntities = 0;
    let savedDrawCalls = 0;
    for (const bucket of this.buckets.values()) {
      const count = bucket.entityIds.length;
      if (count <= 0) continue;
      instancedMeshCount += bucket.meshes.length;
      totalEntities += count;
      savedDrawCalls += Math.max(0, (count - 1) * bucket.parts.length);
    }
    return {
      bucketCount: this.buckets.size,
      instancedMeshCount,
      totalEntities,
      savedDrawCalls,
      rebuildCount: this.rebuildCount,
    };
  }

  /**
   * 静的 visualPreset バケットを同期する（要素数 >= 2 のバケットのみ受け取る想定）。
   */
  sync(threeScene: THREE.Scene, grouped: Map<string, Entity[]>): void {
    this.boundsByEntityId.clear();

    // 使われなくなったバケットを解放
    for (const [sig, bucket] of Array.from(this.buckets.entries())) {
      const list = grouped.get(sig);
      if (!list || list.length < 2) {
        this.disposeBucket(threeScene, bucket);
        this.buckets.delete(sig);
      }
    }

    for (const [sig, list] of grouped.entries()) {
      if (list.length < 2) continue;

      let bucket = this.buckets.get(sig);
      if (!bucket) {
        const created = this.createBucket(threeScene, sig, list[0], list.length);
        if (!created) continue;
        bucket = created;
        this.buckets.set(sig, bucket);
      } else if (bucket.capacity < list.length) {
        this.growBucketMeshes(threeScene, bucket, Math.max(list.length, bucket.capacity * 2));
      }

      // コンテンツハッシュ計算 & バウンディング記録
      let hash = list.length * 2654435761;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        const t = e.transform;
        this.boundsByEntityId.set(e.id, {
          x: t.x,
          y: t.y,
          z: t.z,
          sx: Math.abs(t.width * t.scaleX),
          sy: Math.abs(t.height * t.scaleY),
          sz: Math.abs(t.depth * t.scaleZ),
        });
        hash =
          ((hash << 5) - hash +
            Math.round(t.x * 100) +
            Math.round(t.y * 100) * 31 +
            Math.round(t.z * 100) * 97 +
            Math.round(t.rotationX * 1000) * 7 +
            Math.round(t.rotationY * 1000) * 17 +
            Math.round(t.rotationZ * 1000) * 23 +
            Math.round(t.scaleX * 100) * 13 +
            Math.round(t.scaleY * 100) * 41 +
            Math.round(t.scaleZ * 100) * 53) |
          0;
      }

      if (hash === bucket.contentHash && bucket.entityIds.length === list.length) {
        let sameIds = true;
        for (let i = 0; i < list.length; i++) {
          if (bucket.entityIds[i] !== list[i].id) {
            sameIds = false;
            break;
          }
        }
        if (sameIds) continue;
      }

      bucket.contentHash = hash;
      bucket.entityIds = list.map((e) => e.id);
      this.rebuildCount++;

      let minX = Infinity;
      let minY = Infinity;
      let minZ = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      let maxZ = -Infinity;

      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        const t = e.transform;
        this.tmpPos.set(t.x, t.y, t.z);
        this.tmpEuler.set(t.rotationX, t.rotationY, t.rotationZ);
        this.tmpQuat.setFromEuler(this.tmpEuler);
        this.tmpScale.set(t.scaleX, t.scaleY, t.scaleZ);
        this.tmpEntityMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);

        const hw = Math.abs(t.width * t.scaleX) * 0.65 + 1.0;
        const hh = Math.abs(t.height * t.scaleY) * 0.65 + 1.0;
        const hd = Math.abs(t.depth * t.scaleZ) * 0.65 + 1.0;
        if (t.x - hw < minX) minX = t.x - hw;
        if (t.y - hh < minY) minY = t.y - hh;
        if (t.z - hd < minZ) minZ = t.z - hd;
        if (t.x + hw > maxX) maxX = t.x + hw;
        if (t.y + hh > maxY) maxY = t.y + hh;
        if (t.z + hd > maxZ) maxZ = t.z + hd;

        for (let p = 0; p < bucket.parts.length; p++) {
          this.tmpFinalMat.multiplyMatrices(this.tmpEntityMat, bucket.parts[p].localMatrix);
          bucket.meshes[p].setMatrixAt(i, this.tmpFinalMat);
        }
      }

      bucket.sphereX = (minX + maxX) * 0.5;
      bucket.sphereY = (minY + maxY) * 0.5;
      bucket.sphereZ = (minZ + maxZ) * 0.5;
      bucket.sphereRadius = Math.max(
        2,
        Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) * 0.5
      );

      for (let p = 0; p < bucket.meshes.length; p++) {
        const im = bucket.meshes[p];
        im.count = list.length;
        im.instanceMatrix.needsUpdate = true;
        if (!im.boundingSphere) {
          im.boundingSphere = new THREE.Sphere();
        }
        im.boundingSphere.center.set(bucket.sphereX, bucket.sphereY, bucket.sphereZ);
        im.boundingSphere.radius = bucket.sphereRadius;
      }
    }
  }

  updateCulling(
    cameraPos: { x: number; y: number; z: number },
    maxDrawDistance?: number
  ): void {
    const useDistCull =
      maxDrawDistance !== undefined && Number.isFinite(maxDrawDistance) && maxDrawDistance > 0;

    for (const bucket of this.buckets.values()) {
      if (bucket.entityIds.length <= 0) {
        for (const m of bucket.meshes) m.visible = false;
        continue;
      }
      let visible = true;
      if (useDistCull) {
        const dx = bucket.sphereX - cameraPos.x;
        const dy = bucket.sphereY - cameraPos.y;
        const dz = bucket.sphereZ - cameraPos.z;
        const limit = (maxDrawDistance as number) + bucket.sphereRadius;
        visible = dx * dx + dy * dy + dz * dz <= limit * limit;
      }
      for (const m of bucket.meshes) {
        m.visible = visible;
      }
    }
  }

  appendRaycastTargets(targets: THREE.Object3D[]): void {
    for (const bucket of this.buckets.values()) {
      if (bucket.entityIds.length <= 0) continue;
      for (const m of bucket.meshes) {
        if (m.visible && m.count > 0) {
          targets.push(m);
        }
      }
    }
  }

  resolveEntityId(hitObject: THREE.Object3D, instanceId: number): string | undefined {
    const bucket = this.meshToBucket.get(hitObject);
    return bucket ? bucket.entityIds[instanceId] : undefined;
  }

  dispose(threeScene: THREE.Scene): void {
    for (const bucket of this.buckets.values()) {
      this.disposeBucket(threeScene, bucket);
    }
    this.buckets.clear();
    this.boundsByEntityId.clear();
  }

  private createBucket(
    threeScene: THREE.Scene,
    signature: string,
    sampleEntity: Entity,
    initialCount: number
  ): PresetInstanceBucket | null {
    const rig = buildVisualPresetRig(sampleEntity);
    if (!rig) return null;

    rig.group.updateMatrixWorld(true);
    const parts: InstancedPartSpec[] = [];
    const castShadow = sampleEntity.renderable.castShadow ?? true;
    const receiveShadow = sampleEntity.renderable.receiveShadow ?? true;

    rig.group.traverse((child) => {
      if (child instanceof THREE.Mesh && child.geometry) {
        parts.push({
          geometry: child.geometry,
          material: child.material,
          localMatrix: child.matrixWorld.clone(),
          castShadow,
          receiveShadow,
        });
      }
    });

    if (parts.length === 0) {
      disposeVisualPresetRig(rig);
      return null;
    }

    const capacity = Math.max(4, initialCount * 2);
    const bucket: PresetInstanceBucket = {
      signature,
      templateRig: rig,
      parts,
      meshes: [],
      entityIds: [],
      capacity,
      contentHash: 0,
      sphereX: 0,
      sphereY: 0,
      sphereZ: 0,
      sphereRadius: 1,
    };

    for (const part of parts) {
      const im = new THREE.InstancedMesh(part.geometry, part.material, capacity);
      im.count = 0;
      im.castShadow = part.castShadow;
      im.receiveShadow = part.receiveShadow;
      im.frustumCulled = true;
      im.userData.isVisualPresetInstanced = true;
      this.meshToBucket.set(im, bucket);
      threeScene.add(im);
      bucket.meshes.push(im);
    }

    return bucket;
  }

  private growBucketMeshes(
    threeScene: THREE.Scene,
    bucket: PresetInstanceBucket,
    nextCapacity: number
  ): void {
    for (const oldMesh of bucket.meshes) {
      threeScene.remove(oldMesh);
      oldMesh.dispose();
    }
    bucket.meshes = [];
    bucket.capacity = nextCapacity;
    bucket.contentHash = 0;

    for (const part of bucket.parts) {
      const im = new THREE.InstancedMesh(part.geometry, part.material, nextCapacity);
      im.count = 0;
      im.castShadow = part.castShadow;
      im.receiveShadow = part.receiveShadow;
      im.frustumCulled = true;
      im.userData.isVisualPresetInstanced = true;
      this.meshToBucket.set(im, bucket);
      threeScene.add(im);
      bucket.meshes.push(im);
    }
  }

  private disposeBucket(threeScene: THREE.Scene, bucket: PresetInstanceBucket): void {
    for (const m of bucket.meshes) {
      threeScene.remove(m);
      m.dispose();
    }
    bucket.meshes = [];
    disposeVisualPresetRig(bucket.templateRig);
  }
}

export function getVisualPresetInstanceKey(entity: Entity): string {
  return getVisualPresetSignature(entity);
}
