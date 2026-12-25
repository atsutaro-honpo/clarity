import * as THREE from 'three';
import type { Entity } from '../core/Entity';
import type { StaticBatchBucketSpec } from './StaticBatchUtils';
import type { VoxelBlockPreset, VoxelMaterialPack } from './VoxelTextures';

export interface InstancedBounds {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
}

/**
 * 静的 Voxel ブロックおよび汎用静的プリミティブの InstancedMesh 自動バッチング管理クラス。
 * 内容ハッシュ差分比較により未変更バッチの行列再計算・GPU アップロードを省略する。
 */
export class StaticBatcher {
  private readonly voxelBatches = new Map<
    VoxelBlockPreset,
    { mesh: THREE.InstancedMesh; entityIds: string[]; capacity: number; sig?: number }
  >();
  private readonly staticBatches = new Map<
    string,
    {
      mesh: THREE.InstancedMesh;
      material: THREE.MeshStandardMaterial;
      entityIds: string[];
      capacity: number;
      sig?: number;
    }
  >();
  private readonly instancedEntityBounds = new Map<string, InstancedBounds>();

  private readonly batchEuler = new THREE.Euler();
  private readonly batchQuat = new THREE.Quaternion();
  private readonly batchColor = new THREE.Color();
  private readonly tempPos = new THREE.Vector3();
  private readonly tempScale = new THREE.Vector3();
  private readonly tempMatrix = new THREE.Matrix4();
  private readonly identityQuat = new THREE.Quaternion();

  clearBounds(): void {
    this.instancedEntityBounds.clear();
  }

  getBounds(entityId: string): InstancedBounds | undefined {
    return this.instancedEntityBounds.get(entityId);
  }

  appendRaycastTargets(targets: THREE.Object3D[]): void {
    for (const batch of this.voxelBatches.values()) {
      if (batch.mesh.count > 0) {
        targets.push(batch.mesh);
      }
    }
    for (const batch of this.staticBatches.values()) {
      if (batch.mesh.count > 0) {
        targets.push(batch.mesh);
      }
    }
  }

  resolveEntityId(hitObject: THREE.Object3D, instanceId: number): string | undefined {
    for (const batch of this.voxelBatches.values()) {
      if (batch.mesh === hitObject) {
        return batch.entityIds[instanceId];
      }
    }
    for (const batch of this.staticBatches.values()) {
      if (batch.mesh === hitObject) {
        return batch.entityIds[instanceId];
      }
    }
    return undefined;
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
    for (const [key, batch] of this.staticBatches.entries()) {
      if (!grouped.has(key)) {
        batch.mesh.count = 0;
        batch.entityIds = [];
        batch.sig = undefined;
      }
    }

    for (const [key, { spec, list }] of grouped.entries()) {
      let batch = this.staticBatches.get(key);
      const needed = list.length;
      if (!batch || batch.capacity < needed) {
        if (batch) {
          threeScene.remove(batch.mesh);
          batch.material.dispose();
        }
        const capacity = Math.max(32, Math.ceil(needed * 1.5));
        const geo = getSharedGeometry(spec.type, 1, 1, 1, 0);
        const mat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          metalness: spec.metalness,
          roughness: spec.roughness,
        });
        const instMesh = new THREE.InstancedMesh(geo, mat, capacity);
        instMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        instMesh.castShadow = spec.castShadow;
        instMesh.receiveShadow = spec.receiveShadow;
        instMesh.frustumCulled = false;
        threeScene.add(instMesh);
        batch = { mesh: instMesh, material: mat, entityIds: [], capacity };
        this.staticBatches.set(key, batch);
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
        if (batch.entityIds[i] !== ent.id) sig = (sig ^ (i + 1)) | 0;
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
      }
      batch.mesh.instanceMatrix.needsUpdate = true;
      if (batch.mesh.instanceColor) {
        batch.mesh.instanceColor.needsUpdate = true;
      }
      batch.mesh.computeBoundingSphere();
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

    for (const [preset, batch] of this.voxelBatches.entries()) {
      if (!batchedByPreset.has(preset)) {
        batch.mesh.count = 0;
        batch.entityIds = [];
      }
    }

    const unitBoxGeo = getSharedGeometry('box3d', 1, 1, 1, 0);

    for (const [preset, list] of batchedByPreset.entries()) {
      let batch = this.voxelBatches.get(preset);
      const needed = list.length;

      if (!batch || batch.capacity < needed) {
        if (batch) {
          threeScene.remove(batch.mesh);
        }
        const capacity = Math.max(64, Math.ceil(needed * 1.5));
        const mat = voxelPack.materials[preset];
        const instMesh = new THREE.InstancedMesh(unitBoxGeo, mat, capacity);
        instMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        instMesh.castShadow = true;
        instMesh.receiveShadow = true;
        instMesh.frustumCulled = false;
        threeScene.add(instMesh);
        batch = { mesh: instMesh, entityIds: [], capacity };
        this.voxelBatches.set(preset, batch);
      }

      // 内容ハッシュが同一なら行列再計算とGPUアップロードを省略（毎フレーム数千個の再構築を回避）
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
        if (batch.entityIds[i] !== list[i].id) sig = (sig ^ (i + 1)) | 0;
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
      }

      batch.mesh.instanceMatrix.needsUpdate = true;
      batch.mesh.computeBoundingSphere();
    }
  }

  dispose(threeScene: THREE.Scene): void {
    for (const batch of this.staticBatches.values()) {
      threeScene.remove(batch.mesh);
      batch.material.dispose();
    }
    this.staticBatches.clear();
    for (const batch of this.voxelBatches.values()) {
      threeScene.remove(batch.mesh);
    }
    this.voxelBatches.clear();
    this.instancedEntityBounds.clear();
  }
}
