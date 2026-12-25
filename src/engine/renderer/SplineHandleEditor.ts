import * as THREE from 'three';
import type { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import type { Scene } from '../core/Scene';
import type { SplinePointChangePayload } from './IRenderer';

/**
 * splineRoad3d 制御点 3D ドラッグハンドル管理クラス。
 */
export class SplineHandleEditor {
  private readonly group = new THREE.Group();
  private meshes: THREE.Mesh[] = [];
  private activeRoadId: string | null = null;
  private activePointIndex: number | null = null;

  private readonly handleGeo = new THREE.SphereGeometry(1.15, 16, 12);
  private readonly normalMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0284c7',
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  private readonly antiGravMat = new THREE.MeshStandardMaterial({
    color: '#c084fc',
    emissive: '#7e22ce',
    emissiveIntensity: 1.0,
    roughness: 0.25,
  });
  private readonly activeMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    emissive: '#ea580c',
    emissiveIntensity: 1.2,
    roughness: 0.2,
  });

  attach(threeScene: THREE.Scene): void {
    threeScene.add(this.group);
  }

  getActiveRoadId(): string | null {
    return this.activeRoadId;
  }

  getActivePointIndex(): number | null {
    return this.activePointIndex;
  }

  clearSelection(): void {
    this.activeRoadId = null;
    this.activePointIndex = null;
  }

  tryPick(
    raycaster: THREE.Raycaster,
    transformControls: TransformControls | null
  ): boolean {
    if (!this.group.visible || this.meshes.length === 0) return false;
    const handleHits = raycaster.intersectObjects(this.meshes, false);
    if (handleHits.length === 0) return false;

    const hitObj = handleHits[0].object;
    const pointIndex = hitObj.userData?.splinePointIndex;
    const roadId = hitObj.userData?.splineRoadId;
    if (typeof pointIndex !== 'number' || typeof roadId !== 'string') {
      return false;
    }

    this.activeRoadId = roadId;
    this.activePointIndex = pointIndex;
    transformControls?.setMode('translate');
    transformControls?.attach(hitObj);
    this.refreshMaterials();
    return true;
  }

  buildChangePayload(): SplinePointChangePayload | null {
    if (this.activeRoadId === null || this.activePointIndex === null) {
      return null;
    }
    const handleMesh = this.meshes[this.activePointIndex];
    if (!handleMesh) return null;
    return {
      entityId: this.activeRoadId,
      pointIndex: this.activePointIndex,
      x: handleMesh.position.x,
      y: handleMesh.position.y - 0.9,
      z: handleMesh.position.z,
    };
  }

  private refreshMaterials(): void {
    for (let i = 0; i < this.meshes.length; i++) {
      const m = this.meshes[i];
      if (i === this.activePointIndex) {
        m.material = this.activeMat;
        m.scale.setScalar(1.25);
      } else if (m.userData?.antiGravity) {
        m.material = this.antiGravMat;
        m.scale.setScalar(1.0);
      } else {
        m.material = this.normalMat;
        m.scale.setScalar(1.0);
      }
    }
  }

  sync(
    scene: Scene,
    selectedEntityId: string | null,
    fpsActive: boolean,
    isDraggingGizmo: boolean,
    transformControls: TransformControls | null
  ): void {
    const selected = selectedEntityId ? scene.get(selectedEntityId) : undefined;
    const roadCfg =
      selected && selected.renderable.type === 'splineRoad3d' && !fpsActive
        ? selected.renderable.splineRoad
        : undefined;

    if (!selected || !roadCfg || roadCfg.controlPoints.length === 0) {
      if (this.activeRoadId !== null) {
        this.activeRoadId = null;
        this.activePointIndex = null;
        transformControls?.detach();
      }
      this.group.visible = false;
      return;
    }

    this.group.visible = true;
    const pts = roadCfg.controlPoints;

    while (this.meshes.length > pts.length) {
      const removed = this.meshes.pop()!;
      this.group.remove(removed);
    }
    while (this.meshes.length < pts.length) {
      const idx = this.meshes.length;
      const mesh = new THREE.Mesh(this.handleGeo, this.normalMat);
      mesh.userData.splinePointIndex = idx;
      mesh.userData.usesSharedGeometry = true;
      mesh.userData.usesSharedMaterial = true;
      this.group.add(mesh);
      this.meshes.push(mesh);
    }

    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      const mesh = this.meshes[i];
      mesh.userData.splineRoadId = selected.id;
      mesh.userData.splinePointIndex = i;
      mesh.userData.antiGravity = Boolean(pt.meta?.antiGravity);
      if (!(isDraggingGizmo && this.activeRoadId === selected.id && this.activePointIndex === i)) {
        mesh.position.set(pt.x, pt.y + 0.9, pt.z);
      }
    }

    this.refreshMaterials();
  }

  dispose(threeScene: THREE.Scene): void {
    threeScene.remove(this.group);
    this.meshes = [];
    this.handleGeo.dispose();
    this.normalMat.dispose();
    this.antiGravMat.dispose();
    this.activeMat.dispose();
  }
}
