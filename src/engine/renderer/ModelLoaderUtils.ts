import * as THREE from 'three';
import type { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  isStoredModelAssetUri,
  loadModelAssetBuffer,
  parseModelDataUrlToBuffer,
} from '../core/ModelAssetStore';

export interface LoadedExternalModel {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  isVrm0: boolean;
  isVrm1: boolean;
}

function detectVrmVersion(gltf: GLTF): { isVrm0: boolean; isVrm1: boolean } {
  const json = (gltf.parser as { json?: { extensions?: Record<string, unknown> } } | undefined)
    ?.json;
  const exts = json?.extensions;
  const isVrm0 = Boolean(exts && 'VRM' in exts);
  const isVrm1 = Boolean(exts && 'VRMC_vrm' in exts);
  return { isVrm0, isVrm1 };
}

/**
 * ArrayBuffer（.vrm / .glb / JSON .gltf）を GLTFLoader で確実にパースする。
 */
export async function parseGltfOrVrmArrayBuffer(
  loader: GLTFLoader,
  buffer: ArrayBuffer
): Promise<LoadedExternalModel> {
  // 先頭4バイトが "glTF" (0x46546c67) ならバイナリ GLB/VRM、それ以外はテキスト glTF JSON として渡す
  let input: ArrayBuffer | string = buffer;
  if (buffer.byteLength >= 4) {
    const magic = new DataView(buffer).getUint32(0, true);
    if (magic !== 0x46546c67) {
      input = new TextDecoder('utf-8').decode(buffer);
    }
  }
  const gltf = await loader.parseAsync(input, '');
  const { isVrm0, isVrm1 } = detectVrmVersion(gltf);
  return {
    scene: gltf.scene,
    animations: gltf.animations ?? [],
    isVrm0,
    isVrm1,
  };
}

/**
 * idb://model/...、data:...、または http(s)://... の外部 3D モデル（.vrm / .glb / .gltf）を
 * 統一インターフェースで読み込む。
 */
export async function loadGltfOrVrmFromUrl(
  loader: GLTFLoader,
  url: string
): Promise<LoadedExternalModel> {
  if (isStoredModelAssetUri(url)) {
    const buffer = await loadModelAssetBuffer(url);
    if (!buffer) {
      throw new Error(`保存済みモデルが見つかりません (${url})`);
    }
    return parseGltfOrVrmArrayBuffer(loader, buffer);
  }

  if (url.startsWith('data:')) {
    const buffer = parseModelDataUrlToBuffer(url);
    if (!buffer) {
      throw new Error('DataURL 形式の 3D モデルデータをデコードできませんでした');
    }
    return parseGltfOrVrmArrayBuffer(loader, buffer);
  }

  const gltf = await loader.loadAsync(url);
  const { isVrm0, isVrm1 } = detectVrmVersion(gltf);
  return {
    scene: gltf.scene,
    animations: gltf.animations ?? [],
    isVrm0,
    isVrm1,
  };
}

/**
 * 読み込んだ外部 3D モデル（.vrm / .glb / .gltf）をラッパー Group に収め、
 * - 全高を targetHeight にフィット
 * - 水平中心を (0, 0) に揃え、足底を y = -targetHeight / 2 に接地
 * - VRM 0.x（-Z 向き）の場合は +Z 向きへ自動反転
 * する。これにより単位差（cm/mm/m）や原点ズレで見えなくなる問題を確実に防ぐ。
 */
export function wrapAndNormalizeExternalModel(
  modelRoot: THREE.Object3D,
  targetHeight: number,
  options: { isVrm0?: boolean } = {}
): THREE.Group {
  const wrapper = new THREE.Group();
  wrapper.name = 'external_model_normalized_root';

  const inner = new THREE.Group();
  inner.name = 'external_model_orient_root';
  if (options.isVrm0) {
    // VRM 0.x は -Z が正面。エンジン内の標準正面（+Z）へ合わせる
    inner.rotation.y = Math.PI;
  }
  inner.add(modelRoot);
  wrapper.add(inner);

  wrapper.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner);

  // SkinnedMesh 等で setFromObject が空になる稀なケースへのフォールバック
  if (box.isEmpty()) {
    inner.traverse((child) => {
      if (child instanceof THREE.Mesh && child.geometry) {
        child.geometry.computeBoundingBox();
        if (child.geometry.boundingBox) {
          const b = child.geometry.boundingBox.clone().applyMatrix4(child.matrixWorld);
          box.union(b);
        }
      }
    });
  }

  if (!box.isEmpty()) {
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const dominantHeight = size.y > 0.0001 ? size.y : Math.max(size.x, size.z, 1);
    const safeTargetH = Math.max(0.2, targetHeight);
    const scale = safeTargetH / dominantHeight;

    inner.scale.setScalar(scale);
    inner.position.set(
      -center.x * scale,
      -box.min.y * scale - safeTargetH * 0.5,
      -center.z * scale
    );
  }

  return wrapper;
}
