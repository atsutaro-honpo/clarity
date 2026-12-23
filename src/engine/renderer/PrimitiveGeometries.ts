import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Entity } from '../core/Entity';

export function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

/**
 * 「カメラを合わせる」用のカメラ位置を計算する。
 * 巨大オブジェクトでも SkyDome / Fog の外へ飛ばないよう距離をクランプし、
 * 地面下に潜らないよう仰角を確保する。
 */
export function computeFocusCameraPosition(params: {
  target: { x: number; y: number; z: number };
  size: { x: number; y: number; z: number };
  currentCamPos: { x: number; y: number; z: number };
  fovDeg?: number;
  minDistance?: number;
  maxDistance?: number;
}): { x: number; y: number; z: number; distance: number } {
  const { target, size, currentCamPos } = params;
  const boundingRadius = Math.max(
    0.8,
    (Number.isFinite(size.x + size.y + size.z) ? Math.hypot(size.x, size.y, size.z) : 2) * 0.5
  );
  const fovRad = THREE.MathUtils.degToRad(Math.max(20, Math.min(100, params.fovDeg ?? 50)));
  const minD = params.minDistance ?? 4.5;
  const maxD = params.maxDistance ?? 145;
  const fitDist = (boundingRadius / Math.sin(fovRad * 0.5)) * 1.15;
  const distance = Math.max(minD, Math.min(maxD, fitDist));

  const dir = new THREE.Vector3(
    currentCamPos.x - target.x,
    currentCamPos.y - target.y,
    currentCamPos.z - target.z
  );
  if (!Number.isFinite(dir.lengthSq()) || dir.lengthSq() < 0.01) {
    dir.set(0.65, 0.55, 0.75);
  }
  dir.normalize();
  const minElev = distance >= 45 ? 0.55 : 0.38;
  if (dir.y < minElev) {
    dir.y = minElev;
    dir.normalize();
  }

  return {
    x: target.x + dir.x * distance,
    y: target.y + dir.y * distance,
    z: target.z + dir.z * distance,
    distance,
  };
}

/**
 * 汎用プリミティブ形状（box3d 角丸/シャープ、sphere3d、cylinder3d、cone3d、capsule3d、torus3d、plane2d）
 * の Three.js BufferGeometry を生成する。
 */
export function createPrimitiveGeometry(
  type: Entity['renderable']['type'],
  width: number,
  height: number,
  depth: number,
  roundness?: number
): THREE.BufferGeometry {
  if (type === 'plane2d') {
    return new THREE.PlaneGeometry(width, height);
  }
  if (type === 'sphere3d') {
    const geometry = new THREE.SphereGeometry(0.5, 24, 20);
    geometry.scale(width, height, depth);
    return geometry;
  }
  if (type === 'cylinder3d') {
    const geometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 24);
    geometry.scale(width, height, depth);
    return geometry;
  }
  if (type === 'cone3d') {
    const geometry = new THREE.ConeGeometry(0.5, 1, 24);
    geometry.scale(width, height, depth);
    return geometry;
  }
  if (type === 'capsule3d') {
    const r = Math.min(width, depth) * 0.5;
    const cyl = Math.max(0.001, height - 2 * r);
    const geometry = new THREE.CapsuleGeometry(Math.max(0.01, r), cyl, 8, 20);
    const sx = r > 0 ? width / (2 * r) : 1;
    const sz = r > 0 ? depth / (2 * r) : 1;
    if (Math.abs(sx - 1) > 0.001 || Math.abs(sz - 1) > 0.001) {
      geometry.scale(sx, 1, sz);
    }
    return geometry;
  }
  if (type === 'torus3d') {
    const majorR = Math.max(width, height) * 0.36;
    const tubeR = Math.max(0.04, Math.min(depth * 0.5, majorR * 0.42));
    const geometry = new THREE.TorusGeometry(Math.max(0.05, majorR), tubeR, 14, 32);
    const maxXY = Math.max(width, height);
    if (maxXY > 0.001 && Math.abs(width - height) > 0.001) {
      geometry.scale(width / maxXY, height / maxXY, 1);
    }
    return geometry;
  }
  if (roundness === 0) {
    return new THREE.BoxGeometry(width, height, depth);
  }
  const minDim = Math.min(width, height, depth);
  const ratio = roundness !== undefined ? Math.max(0, Math.min(0.49, roundness)) : 0.16;
  const radius = Math.min(minDim * ratio, roundness !== undefined ? minDim * 0.49 : 0.22);
  if (radius > 0.004) {
    return new RoundedBoxGeometry(width, height, depth, 3, radius);
  }
  return new THREE.BoxGeometry(width, height, depth);
}
