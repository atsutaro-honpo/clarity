import * as THREE from 'three';
import type { Entity } from '../core/Entity';
import type { StaticBatchBucketSpec } from './StaticBatchUtils';
import type { VoxelBlockPreset, VoxelMaterialPack } from './VoxelTextures';

export const STATIC_BATCH_CHUNK_SIZE = 32;

export interface InstancedBounds {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
}

export interface StaticBatcherStats {
  chunkSize: number;
  voxelChunkCount: number;
  staticChunkCount: number;
  visibleChunkCount: number;
  totalInstances: number;
  rebuildCount: number;
}

interface ChunkBatchBase {
  mesh: THREE.InstancedMesh;
  entityIds: string[];
  capacity: number;
  sig?: number;
  cx: number;
  cz: number;
  sphereX: number;
  sphereY: number;
  sphereZ: number;
  sphereRadius: number;
}

/**
 * 静的 Voxel ブロックおよび汎用静的プリミティブの InstancedMesh 空間チャンク自動バッチング管理クラス。
 * - XZ 平面を chunkSize（既定 32m）単位で分割し、各チャンクに厳密な boundingSphere と frustumCulled=true を設定
 * - 内容ハッシュ差分比較により未変更チャンクの行列再計算・GPU アップロードを完全に省略
 * - フォグ遠距離カリング・レイキャスト近傍チャンク絞り込み・O(1) ヒット逆引きに対応
 */
export class StaticBatcher {
  private readonly chunkSize: number;
  private readonly voxelBatches = new Map<string, ChunkBatchBase>();
  private readonly staticBatches = new Map<string, ChunkBatchBase>();
  private readonly sharedStaticMaterials = new Map<string, THREE.MeshStandardMaterial>();
  private readonly meshToChunk = new WeakMap<THREE.Object3D, ChunkBatchBase>();
  private readonly instancedEntityBounds = new Map<string, InstancedBounds>();

  private readonly batchEuler = new THREE.Euler();
  private readonly batchQuat = new THREE.Quaternion();
  private readonly batchColor = new THREE.Color();
  private readonly tempPos = new THREE.Vector3();
  private readonly tempScale = new THREE.Vector3();
  private readonly tempMatrix = new THREE.Matrix4();
  private readonly identityQuat = new THREE.Quaternion();
  private rebuildCount = 0;

  constructor(chunkSize = STATIC_BATCH_CHUNK_SIZE) {
    this.chunkSize = Math.max(4, chunkSize);
  }

  getChunkCoords(x: number, z: number): { cx: number; cz: number } {
    return {
      cx: Math.floor(x / this.chunkSize),
      cz: Math.floor(z / this.chunkSize),
    };
  }

  clearBounds(): void {
    this.instancedEntityBounds.clear();
  }

  getBounds(entityId: string): InstancedBounds | undefined {
    return this.instancedEntityBounds.get(entityId);
  }

  getStats(): StaticBatcherStats {
    let visibleChunkCount = 0;
    let totalInstances = 0;
    for (const batch of this.voxelBatches.values()) {
      if (batch.mesh.count > 0) {
        totalInstances += batch.mesh.count;
        if (batch.mesh.visible) visibleChunkCount++;
      }
    }
    for (const batch of this.staticBatches.values()) {
      if (batch.mesh.count > 0) {
        totalInstances += batch.mesh.count;
        if (batch.mesh.visible) visibleChunkCount++;
      }
    }
    return {
      chunkSize: this.chunkSize,
      voxelChunkCount: this.voxelBatches.size,
      staticChunkCount: this.staticBatches.size,
      visibleChunkCount,
      totalInstances,
      rebuildCount: this.rebuildCount,
    };
  }

  /**
   * カメラ位置と最大描画距離（フォグ有効時の fogFar + マージン等）に応じて
   * 遠距離チャンクの表示/非表示を切り替える。maxDrawDistance 未指定時は全アクティブチャンクを表示する。
   */
  updateCulling(
    cameraPos: { x: number; y: number; z: number },
    maxDrawDistance?: number
  ): void {
    const useDistCull =
      maxDrawDistance !== undefined && Number.isFinite(maxDrawDistance) && maxDrawDistance > 0;

    const applyToMap = (map: Map<string, ChunkBatchBase>) => {
      for (const batch of map.values()) {
        if (batch.mesh.count <= 0) {
          batch.mesh.visible = false;
          continue;
        }
        if (!useDistCull) {
          batch.mesh.visible = true;
          continue;
        }
        const dx = batch.sphereX - cameraPos.x;
        const dy = batch.sphereY - cameraPos.y;
        const dz = batch.sphereZ - cameraPos.z;
        const limit = (maxDrawDistance as number) + batch.sphereRadius;
        batch.mesh.visible = dx * dx + dy * dy + dz * dz <= limit * limit;
      }
    };

    applyToMap(this.voxelBatches);
    applyToMap(this.staticBatches);
  }

  appendRaycastTargets(
    targets: THREE.Object3D[],
    rayOrigin?: { x: number; y: number; z: number },
    maxDistance?: number
  ): void {
    const useRange =
      rayOrigin !== undefined &&
      maxDistance !== undefined &&
      Number.isFinite(maxDistance) &&
      maxDistance > 0;

    const collect = (map: Map<string, ChunkBatchBase>) => {
      for (const batch of map.values()) {
        if (batch.mesh.count <= 0 || !batch.mesh.visible) continue;
        if (useRange && rayOrigin) {
          const dx = batch.sphereX - rayOrigin.x;
          const dy = batch.sphereY - rayOrigin.y;
          const dz = batch.sphereZ - rayOrigin.z;
          const limit = (maxDistance as number) + batch.sphereRadius;
          if (dx * dx + dy * dy + dz * dz > limit * limit) continue;
        }
        targets.push(batch.mesh);
      }
    };

    collect(this.voxelBatches);
    collect(this.staticBatches);
  }

  resolveEntityId(hitObject: THREE.Object3D, instanceId: number): string | undefined {
    const batch = this.meshToChunk.get(hitObject);
    return batch ? batch.entityIds[instanceId] : undefined;
  }

  private getOrCreateStaticMaterial(spec: StaticBatchBucketSpec): THREE.MeshStandardMaterial {
    let mat = this.sharedStaticMaterials.get(spec.key);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        metalness: spec.metalness,
        roughness: spec.roughness,
      });
      this.sharedStaticMaterials.set(spec.key, mat);
    }
    return mat;
  }

  private applyChunkBounds(
    batch: ChunkBatchBase,
    minX: number,
    minY: number,
    minZ: number,
    maxX: number,
    maxY: number,
    maxZ: number
  ): void {
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const radius = Math.max(
      0.5,
      Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) * 0.5
    );
    batch.sphereX = cx;
    batch.sphereY = cy;
    batch.sphereZ = cz;
    batch.sphereRadius = radius;
    if (!batch.mesh.boundingSphere) {
      batch.mesh.boundingSphere = new THREE.Sphere();
    }
    batch.mesh.boundingSphere.center.set(cx, cy, cz);
    batch.mesh.boundingSphere.radius = radius;
    if (!batch.mesh.boundingBox) {
      batch.mesh.boundingBox = new THREE.Box3();
    }
    batch.mesh.boundingBox.min.set(minX, minY, minZ);
    batch.mesh.boundingBox.max.set(maxX, maxY, maxZ);
  }

  syncStaticPrimitiveBatches(
    threeScene: THREE.Scene,
    grouped: Map<string, { spec: StaticBatchBucketSpec; list: Entity[] }>,
    getSharedGeometry: (
      type: Entity['renderable']['type'],
      w: number,
      h: number,
      d: number,
      roundness: number
    ) => THREE.BufferGeometry
  ): void {
    const chunked = new Map<
      string,
      { spec: StaticBatchBucketSpec; cx: number; cz: number; list: Entity[] }
    >();

    for (const { spec, list } of grouped.values()) {
      for (let i = 0; i < list.length; i++) {
        const ent = list[i];
        const cx = Math.floor(ent.transform.x / this.chunkSize);
        const cz = Math.floor(ent.transform.z / this.chunkSize);
        const chunkKey = `${spec.key}|${cx},${cz}`;
        let entry = chunked.get(chunkKey);
        if (!entry) {
          entry = { spec, cx, cz, list: [] };
          chunked.set(chunkKey, entry);
        }
        entry.list.push(ent);
      }
    }

    for (const [key, batch] of this.staticBatches.entries()) {
      if (!chunked.has(key)) {
        threeScene.remove(batch.mesh);
        batch.mesh.dispose();
        this.meshToChunk.delete(batch.mesh);
        this.staticBatches.delete(key);
      }
    }

    for (const [key, { spec, cx, cz, list }] of chunked.entries()) {
      let batch = this.staticBatches.get(key);
      const needed = list.length;
      if (!batch || batch.capacity < needed) {
        if (batch) {
          threeScene.remove(batch.mesh);
          batch.mesh.dispose();
          this.meshToChunk.delete(batch.mesh);
        }
        const capacity = Math.max(16, Math.ceil(needed * 1.5));
        const geo = getSharedGeometry(spec.type, 1, 1, 1, 0);
        const mat = this.getOrCreateStaticMaterial(spec);
        const instMesh = new THREE.InstancedMesh(geo, mat, capacity);
        instMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        instMesh.castShadow = spec.castShadow;
        instMesh.receiveShadow = spec.receiveShadow;
        instMesh.frustumCulled = true;
        threeScene.add(instMesh);
        batch = {
          mesh: instMesh,
          entityIds: [],
          capacity,
          cx,
          cz,
          sphereX: 0,
          sphereY: 0,
          sphereZ: 0,
          sphereRadius: 1,
        };
        this.staticBatches.set(key, batch);
        this.meshToChunk.set(instMesh, batch);
      }

      let sig = needed;
      for (let i = 0; i < needed; i++) {
        const ent = list[i];
        const t = ent.transform;
        sig =
          (Math.imul(sig, 31) +
            ((t.x * 73856 +
              t.y * 19349 +
              t.z * 83492 +
              t.rotationX * 1543 +
              t.rotationY * 3191 +
              t.rotationZ * 6271 +
              t.width * t.scaleX * 1237 +
              t.height * t.scaleY * 4561 +
              t.depth * t.scaleZ * 7919) |
              0)) |
          0;
        const col = ent.renderable.color || '#ffffff';
        for (let c = 0; c < col.length; c++) {
          sig = (Math.imul(sig, 31) + col.charCodeAt(c)) | 0;
        }
      }
      const sameIds =
        batch.entityIds.length === needed &&
        list.every((e, i) => batch!.entityIds[i] === e.id);
      if (sameIds && batch.sig === sig && batch.mesh.count === needed) {
        for (let i = 0; i < needed; i++) {
          const ent = list[i];
          const t = ent.transform;
          this.instancedEntityBounds.set(ent.id, {
            x: t.x,
            y: t.y,
            z: t.z,
            sx: t.width * t.scaleX,
            sy: t.height * t.scaleY,
            sz: t.depth * t.scaleZ,
          });
        }
        continue;
      }

      batch.sig = sig;
      batch.mesh.count = needed;
      batch.entityIds = new Array<string>(needed);
      let minX = Infinity;
      let minY = Infinity;
      let minZ = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      let maxZ = -Infinity;

      for (let i = 0; i < needed; i++) {
        const ent = list[i];
        const t = ent.transform;
        const sx = t.width * t.scaleX;
        const sy = t.height * t.scaleY;
        const sz = t.depth * t.scaleZ;
        this.tempPos.set(t.x, t.y, t.z);
        this.batchEuler.set(t.rotationX, t.rotationY, t.rotationZ);
        this.batchQuat.setFromEuler(this.batchEuler);
        this.tempScale.set(sx, sy, sz);
        this.tempMatrix.compose(this.tempPos, this.batchQuat, this.tempScale);
        batch.mesh.setMatrixAt(i, this.tempMatrix);
        this.batchColor.set(ent.renderable.color || '#ffffff');
        batch.mesh.setColorAt(i, this.batchColor);
        batch.entityIds[i] = ent.id;
        this.instancedEntityBounds.set(ent.id, { x: t.x, y: t.y, z: t.z, sx, sy, sz });

        const halfDiag = Math.hypot(sx, sy, sz) * 0.5;
        if (t.x - halfDiag < minX) minX = t.x - halfDiag;
        if (t.y - halfDiag < minY) minY = t.y - halfDiag;
        if (t.z - halfDiag < minZ) minZ = t.z - halfDiag;
        if (t.x + halfDiag > maxX) maxX = t.x + halfDiag;
        if (t.y + halfDiag > maxY) maxY = t.y + halfDiag;
        if (t.z + halfDiag > maxZ) maxZ = t.z + halfDiag;
      }
      batch.mesh.instanceMatrix.needsUpdate = true;
      if (batch.mesh.instanceColor) {
        batch.mesh.instanceColor.needsUpdate = true;
      }
      this.applyChunkBounds(batch, minX, minY, minZ, maxX, maxY, maxZ);
      this.rebuildCount++;
    }
  }

  syncVoxelBatches(
    threeScene: THREE.Scene,
    voxelPack: VoxelMaterialPack | null,
    batchedByPreset: Map<VoxelBlockPreset, Entity[]>,
    getSharedGeometry: (
      type: Entity['renderable']['type'],
      w: number,
      h: number,
      d: number,
      roundness: number
    ) => THREE.BufferGeometry
  ): void {
    if (!voxelPack) return;

    const chunked = new Map<
      string,
      { preset: VoxelBlockPreset; cx: number; cz: number; list: Entity[] }
    >();

    for (const [preset, list] of batchedByPreset.entries()) {
      for (let i = 0; i < list.length; i++) {
        const ent = list[i];
        const cx = Math.floor(ent.transform.x / this.chunkSize);
        const cz = Math.floor(ent.transform.z / this.chunkSize);
        const chunkKey = `${preset}|${cx},${cz}`;
        let entry = chunked.get(chunkKey);
        if (!entry) {
          entry = { preset, cx, cz, list: [] };
          chunked.set(chunkKey, entry);
        }
        entry.list.push(ent);
      }
    }

    for (const [key, batch] of this.voxelBatches.entries()) {
      if (!chunked.has(key)) {
        threeScene.remove(batch.mesh);
        batch.mesh.dispose();
        this.meshToChunk.delete(batch.mesh);
        this.voxelBatches.delete(key);
      }
    }

    const unitBoxGeo = getSharedGeometry('box3d', 1, 1, 1, 0);

    for (const [key, { preset, cx, cz, list }] of chunked.entries()) {
      let batch = this.voxelBatches.get(key);
      const needed = list.length;

      if (!batch || batch.capacity < needed) {
        if (batch) {
          threeScene.remove(batch.mesh);
          batch.mesh.dispose();
          this.meshToChunk.delete(batch.mesh);
        }
        const capacity = Math.max(32, Math.ceil(needed * 1.5));
        const mat = voxelPack.materials[preset];
        const instMesh = new THREE.InstancedMesh(unitBoxGeo, mat, capacity);
        instMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        instMesh.castShadow = true;
        instMesh.receiveShadow = true;
        instMesh.frustumCulled = true;
        threeScene.add(instMesh);
        batch = {
          mesh: instMesh,
          entityIds: [],
          capacity,
          cx,
          cz,
          sphereX: 0,
          sphereY: 0,
          sphereZ: 0,
          sphereRadius: 1,
        };
        this.voxelBatches.set(key, batch);
        this.meshToChunk.set(instMesh, batch);
      }

      // 内容ハッシュが同一なら行列再計算とGPUアップロードを省略（変更チャンクのみ再構築）
      let sig = needed;
      for (let i = 0; i < needed; i++) {
        const t = list[i].transform;
        sig =
          (Math.imul(sig, 31) +
            ((t.x * 73856 +
              t.y * 19349 +
              t.z * 83492 +
              t.width * t.scaleX * 1237 +
              t.height * t.scaleY * 4561 +
              t.depth * t.scaleZ * 7919) |
              0)) |
          0;
      }
      const sameIds =
        batch.entityIds.length === needed &&
        list.every((e, i) => batch!.entityIds[i] === e.id);
      if (sameIds && batch.sig === sig && batch.mesh.count === needed) {
        for (let i = 0; i < needed; i++) {
          const ent = list[i];
          const t = ent.transform;
          this.instancedEntityBounds.set(ent.id, {
            x: t.x,
            y: t.y,
            z: t.z,
            sx: t.width * t.scaleX,
            sy: t.height * t.scaleY,
            sz: t.depth * t.scaleZ,
          });
        }
        continue;
      }

      batch.sig = sig;
      batch.mesh.count = needed;
      batch.entityIds = new Array<string>(needed);
      let minX = Infinity;
      let minY = Infinity;
      let minZ = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      let maxZ = -Infinity;

      for (let i = 0; i < needed; i++) {
        const ent = list[i];
        const t = ent.transform;
        const sx = t.width * t.scaleX;
        const sy = t.height * t.scaleY;
        const sz = t.depth * t.scaleZ;

        this.tempPos.set(t.x, t.y, t.z);
        this.tempScale.set(sx, sy, sz);
        this.tempMatrix.compose(this.tempPos, this.identityQuat, this.tempScale);
        batch.mesh.setMatrixAt(i, this.tempMatrix);
        batch.entityIds[i] = ent.id;
        this.instancedEntityBounds.set(ent.id, { x: t.x, y: t.y, z: t.z, sx, sy, sz });

        const hx = Math.abs(sx) * 0.5;
        const hy = Math.abs(sy) * 0.5;
        const hz = Math.abs(sz) * 0.5;
        if (t.x - hx < minX) minX = t.x - hx;
        if (t.y - hy < minY) minY = t.y - hy;
        if (t.z - hz < minZ) minZ = t.z - hz;
        if (t.x + hx > maxX) maxX = t.x + hx;
        if (t.y + hy > maxY) maxY = t.y + hy;
        if (t.z + hz > maxZ) maxZ = t.z + hz;
      }

      batch.mesh.instanceMatrix.needsUpdate = true;
      this.applyChunkBounds(batch, minX, minY, minZ, maxX, maxY, maxZ);
      this.rebuildCount++;
    }
  }

  dispose(threeScene: THREE.Scene): void {
    for (const batch of this.staticBatches.values()) {
      threeScene.remove(batch.mesh);
      batch.mesh.dispose();
      this.meshToChunk.delete(batch.mesh);
    }
    this.staticBatches.clear();
    for (const mat of this.sharedStaticMaterials.values()) {
      mat.dispose();
    }
    this.sharedStaticMaterials.clear();
    for (const batch of this.voxelBatches.values()) {
      threeScene.remove(batch.mesh);
      batch.mesh.dispose();
      this.meshToChunk.delete(batch.mesh);
    }
    this.voxelBatches.clear();
    this.instancedEntityBounds.clear();
  }
}
