import * as THREE from 'three';
import type { ColliderShape } from '../core/Entity';
import type { Scene } from '../core/Scene';

/**
 * デバッグ可視化モジュール（コライダーワイヤーフレーム ＋ X線ベクトル/Raycast光線/SpatialHashGrid枠）。
 * ThreeRenderer 本体からバッファ・再利用メッシュ・破棄責務を分離する。
 */
export class DebugVisuals {
  // コライダー可視化グループ（オブジェクト再利用・ゼロアロケーション更新）
  private debugCollidersVisible = false;
  private readonly colliderDebugGroup = new THREE.Group();
  private readonly colliderDebugMap = new Map<
    string,
    { shape: ColliderShape; isTrigger: boolean; obj: THREE.Object3D }
  >();
  private readonly debugBoxEdgesGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
  private readonly debugSphereGeo = new THREE.SphereGeometry(0.5, 12, 8);
  private readonly debugCapsuleGeo = new THREE.CapsuleGeometry(0.5, 1.0, 6, 12);
  private readonly debugSolidMat = new THREE.LineBasicMaterial({ color: '#22c55e' });
  private readonly debugTriggerMat = new THREE.LineBasicMaterial({ color: '#facc15' });
  private readonly debugSphereSolidMat = new THREE.MeshBasicMaterial({
    color: '#22c55e',
    wireframe: true,
  });
  private readonly debugSphereTriggerMat = new THREE.MeshBasicMaterial({
    color: '#facc15',
    wireframe: true,
  });

  // X線デバッグ表示（速度/重力矢印・Raycast 光線リングバッファ・SpatialHashGrid 枠 — ゼロアロケーション再利用）
  private xrayEnabled = false;
  private static readonly MAX_XRAY_VECTOR_VERTS = 1024;
  private static readonly MAX_XRAY_RAYS = 48;
  private readonly xrayGroup = new THREE.Group();
  private readonly xrayVectorPositions = new Float32Array(DebugVisuals.MAX_XRAY_VECTOR_VERTS * 3);
  private readonly xrayVectorColors = new Float32Array(DebugVisuals.MAX_XRAY_VECTOR_VERTS * 3);
  private readonly xrayVectorGeo = new THREE.BufferGeometry();
  private readonly xrayVectorMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    depthTest: false,
  });
  private readonly xrayVectorsLine = new THREE.LineSegments(
    this.xrayVectorGeo,
    this.xrayVectorMat
  );
  private readonly xrayRayPositions = new Float32Array(DebugVisuals.MAX_XRAY_RAYS * 2 * 3);
  private readonly xrayRayColors = new Float32Array(DebugVisuals.MAX_XRAY_RAYS * 2 * 3);
  private readonly xrayRayGeo = new THREE.BufferGeometry();
  private readonly xrayRayMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    depthTest: false,
  });
  private readonly xrayRaysLine = new THREE.LineSegments(this.xrayRayGeo, this.xrayRayMat);
  private readonly xrayHitPositions = new Float32Array(DebugVisuals.MAX_XRAY_RAYS * 3);
  private readonly xrayHitGeo = new THREE.BufferGeometry();
  private readonly xrayHitMat = new THREE.PointsMaterial({
    color: '#4ade80',
    size: 0.32,
    depthTest: false,
  });
  private readonly xrayHitDots = new THREE.Points(this.xrayHitGeo, this.xrayHitMat);
  private readonly xrayGridHelper = new THREE.GridHelper(64, 16, '#22d3ee', '#0e7490');
  private readonly debugRays: Array<{
    ox: number;
    oy: number;
    oz: number;
    ex: number;
    ey: number;
    ez: number;
    hit: boolean;
    ttl: number;
  }> = [];
  private debugRayWriteIdx = 0;

  attach(threeScene: THREE.Scene): void {
    this.colliderDebugGroup.visible = this.debugCollidersVisible;
    threeScene.add(this.colliderDebugGroup);

    this.xrayVectorGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.xrayVectorPositions, 3)
    );
    this.xrayVectorGeo.setAttribute(
      'color',
      new THREE.BufferAttribute(this.xrayVectorColors, 3)
    );
    this.xrayVectorGeo.setDrawRange(0, 0);
    this.xrayVectorsLine.frustumCulled = false;

    this.xrayRayGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.xrayRayPositions, 3)
    );
    this.xrayRayGeo.setAttribute(
      'color',
      new THREE.BufferAttribute(this.xrayRayColors, 3)
    );
    this.xrayRayGeo.setDrawRange(0, 0);
    this.xrayRaysLine.frustumCulled = false;

    this.xrayHitGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.xrayHitPositions, 3)
    );
    this.xrayHitGeo.setDrawRange(0, 0);
    this.xrayHitDots.frustumCulled = false;

    const xrayGridMats = Array.isArray(this.xrayGridHelper.material)
      ? this.xrayGridHelper.material
      : [this.xrayGridHelper.material];
    for (const gm of xrayGridMats) {
      gm.transparent = true;
      gm.opacity = 0.25;
    }
    this.xrayGroup.add(
      this.xrayVectorsLine,
      this.xrayRaysLine,
      this.xrayHitDots,
      this.xrayGridHelper
    );
    this.xrayGroup.visible = false;
    threeScene.add(this.xrayGroup);
  }

  setDebugCollidersVisible(visible: boolean): void {
    this.debugCollidersVisible = visible;
    this.colliderDebugGroup.visible = visible;
  }

  isDebugCollidersVisible(): boolean {
    return this.debugCollidersVisible;
  }

  setXRayEnabled(enabled: boolean): void {
    this.xrayEnabled = enabled;
    this.xrayGroup.visible = enabled;
    if (!enabled) {
      this.debugRays.length = 0;
      this.debugRayWriteIdx = 0;
      this.xrayVectorGeo.setDrawRange(0, 0);
      this.xrayRayGeo.setDrawRange(0, 0);
      this.xrayHitGeo.setDrawRange(0, 0);
    }
  }

  isXRayEnabled(): boolean {
    return this.xrayEnabled;
  }

  recordDebugRay(
    originX: number,
    originY: number,
    originZ: number,
    endX: number,
    endY: number,
    endZ: number,
    hit: boolean
  ): void {
    if (!this.xrayEnabled) return;
    const slot = {
      ox: originX,
      oy: originY,
      oz: originZ,
      ex: endX,
      ey: endY,
      ez: endZ,
      hit,
      ttl: 0.45,
    };
    if (this.debugRays.length < DebugVisuals.MAX_XRAY_RAYS) {
      this.debugRays.push(slot);
    } else {
      this.debugRays[this.debugRayWriteIdx] = slot;
      this.debugRayWriteIdx = (this.debugRayWriteIdx + 1) % DebugVisuals.MAX_XRAY_RAYS;
    }
  }

  syncColliderDebug(scene: Scene): void {
    if (!this.debugCollidersVisible) return;

    const seenIds = new Set<string>();

    for (const entity of scene.getAll()) {
      if (entity.renderable.type === 'pointLight' || entity.renderable.type === 'empty') continue;
      seenIds.add(entity.id);

      const t = entity.transform;
      const sx = Math.max(0.05, t.width * Math.abs(t.scaleX));
      const sy = Math.max(0.05, t.height * Math.abs(t.scaleY));
      const sz = Math.max(0.05, t.depth * Math.abs(t.scaleZ));
      const shape = entity.colliderShape;
      const isTrigger = entity.isTrigger;

      let rec = this.colliderDebugMap.get(entity.id);
      if (!rec || rec.shape !== shape || rec.isTrigger !== isTrigger) {
        if (rec) {
          this.colliderDebugGroup.remove(rec.obj);
        }
        let obj: THREE.Object3D;
        if (shape === 'sphere') {
          obj = new THREE.Mesh(
            this.debugSphereGeo,
            isTrigger ? this.debugSphereTriggerMat : this.debugSphereSolidMat
          );
        } else if (shape === 'capsule') {
          obj = new THREE.Mesh(
            this.debugCapsuleGeo,
            isTrigger ? this.debugSphereTriggerMat : this.debugSphereSolidMat
          );
        } else {
          obj = new THREE.LineSegments(
            this.debugBoxEdgesGeo,
            isTrigger ? this.debugTriggerMat : this.debugSolidMat
          );
        }
        this.colliderDebugGroup.add(obj);
        rec = { shape, isTrigger, obj };
        this.colliderDebugMap.set(entity.id, rec);
      }

      if (shape === 'sphere') {
        const d = Math.max(sx, sy, sz);
        rec.obj.position.set(t.x, t.y, t.z);
        rec.obj.scale.set(d, d, d);
      } else if (shape === 'capsule') {
        const r = Math.max(0.05, Math.max(sx, sz) * 0.5);
        rec.obj.position.set(t.x, t.y, t.z);
        rec.obj.scale.set(r * 2, sy * 0.5, r * 2);
      } else {
        rec.obj.position.set(t.x, t.y, t.z);
        rec.obj.rotation.set(t.rotationX, t.rotationY, t.rotationZ);
        rec.obj.scale.set(sx, sy, sz);
      }
    }

    for (const [id, rec] of this.colliderDebugMap.entries()) {
      if (!seenIds.has(id)) {
        this.colliderDebugGroup.remove(rec.obj);
        this.colliderDebugMap.delete(id);
      }
    }
  }

  syncXRayOverlay(scene: Scene, cameraTarget: THREE.Vector3, dt: number): void {
    if (!this.xrayEnabled) return;

    // 1. Velocity (cyan) & Gravity (orange) vectors on dynamic entities
    let vVerts = 0;
    const maxV = DebugVisuals.MAX_XRAY_VECTOR_VERTS;
    const vPos = this.xrayVectorPositions;
    const vCol = this.xrayVectorColors;

    const pushLine = (
      ax: number,
      ay: number,
      az: number,
      bx: number,
      by: number,
      bz: number,
      r: number,
      g: number,
      b: number
    ): void => {
      if (vVerts + 2 > maxV) return;
      const i = vVerts * 3;
      vPos[i] = ax;
      vPos[i + 1] = ay;
      vPos[i + 2] = az;
      vPos[i + 3] = bx;
      vPos[i + 4] = by;
      vPos[i + 5] = bz;
      vCol[i] = r;
      vCol[i + 1] = g;
      vCol[i + 2] = b;
      vCol[i + 3] = r;
      vCol[i + 4] = g;
      vCol[i + 5] = b;
      vVerts += 2;
    };

    for (const ent of scene.getAll()) {
      if (ent.isStatic) continue;
      const t = ent.transform;
      const speedSq = ent.vx * ent.vx + ent.vy * ent.vy + ent.vz * ent.vz;
      if (speedSq > 0.01) {
        const scale = 0.25;
        pushLine(
          t.x,
          t.y,
          t.z,
          t.x + ent.vx * scale,
          t.y + ent.vy * scale,
          t.z + ent.vz * scale,
          0.13,
          0.83,
          0.93
        );
      }
      if ((ent.gravityScale ?? 1) !== 0) {
        const gLen = Math.min(2.6, Math.max(0.4, Math.abs(ent.gravityScale ?? 1) * 1.1));
        const gDir = (ent.gravityScale ?? 1) >= 0 ? -1 : 1;
        pushLine(t.x, t.y, t.z, t.x, t.y + gDir * gLen, t.z, 0.98, 0.45, 0.09);
      }
    }

    (this.xrayVectorGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.xrayVectorGeo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    this.xrayVectorGeo.setDrawRange(0, vVerts);

    // 2. Raycast ring buffer (green = hit, red = miss) + hit dots
    let rVerts = 0;
    let hVerts = 0;
    const rPos = this.xrayRayPositions;
    const rCol = this.xrayRayColors;
    const hPos = this.xrayHitPositions;

    for (let i = 0; i < this.debugRays.length; i++) {
      const ray = this.debugRays[i];
      if (ray.ttl <= 0) continue;
      ray.ttl = Math.max(0, ray.ttl - dt);

      const ri = rVerts * 3;
      rPos[ri] = ray.ox;
      rPos[ri + 1] = ray.oy;
      rPos[ri + 2] = ray.oz;
      rPos[ri + 3] = ray.ex;
      rPos[ri + 4] = ray.ey;
      rPos[ri + 5] = ray.ez;

      const rr = ray.hit ? 0.29 : 0.97;
      const rg = ray.hit ? 0.87 : 0.44;
      const rb = ray.hit ? 0.5 : 0.44;
      rCol[ri] = rr;
      rCol[ri + 1] = rg;
      rCol[ri + 2] = rb;
      rCol[ri + 3] = rr;
      rCol[ri + 4] = rg;
      rCol[ri + 5] = rb;
      rVerts += 2;

      if (ray.hit) {
        const hi = hVerts * 3;
        hPos[hi] = ray.ex;
        hPos[hi + 1] = ray.ey;
        hPos[hi + 2] = ray.ez;
        hVerts++;
      }
    }

    (this.xrayRayGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.xrayRayGeo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    this.xrayRayGeo.setDrawRange(0, rVerts);
    (this.xrayHitGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    this.xrayHitGeo.setDrawRange(0, hVerts);

    // 3. SpatialHashGrid 4m cell overlay snapped around cameraTarget
    const gx = Math.round(cameraTarget.x / 4) * 4;
    const gz = Math.round(cameraTarget.z / 4) * 4;
    this.xrayGridHelper.position.set(gx, 0.06, gz);
  }

  dispose(threeScene: THREE.Scene): void {
    threeScene.remove(this.colliderDebugGroup);
    for (const rec of this.colliderDebugMap.values()) {
      this.colliderDebugGroup.remove(rec.obj);
    }
    this.colliderDebugMap.clear();
    threeScene.remove(this.xrayGroup);
    this.xrayVectorGeo.dispose();
    this.xrayVectorMat.dispose();
    this.xrayRayGeo.dispose();
    this.xrayRayMat.dispose();
    this.xrayHitGeo.dispose();
    this.xrayHitMat.dispose();
    this.xrayGridHelper.geometry.dispose();
    if (Array.isArray(this.xrayGridHelper.material)) {
      this.xrayGridHelper.material.forEach((m) => m.dispose());
    } else {
      this.xrayGridHelper.material.dispose();
    }
    this.debugBoxEdgesGeo.dispose();
    this.debugSphereGeo.dispose();
    this.debugCapsuleGeo.dispose();
    this.debugSolidMat.dispose();
    this.debugTriggerMat.dispose();
    this.debugSphereSolidMat.dispose();
    this.debugSphereTriggerMat.dispose();
  }
}
