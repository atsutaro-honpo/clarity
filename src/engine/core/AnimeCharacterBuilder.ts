import * as THREE from 'three';
import type { CharacterAppearance, CharacterRig } from './CharacterModel';

let cachedToonGradient: THREE.DataTexture | null = null;

/**
 * 2〜3 段階のパキッとしたアニメ調セルシェーディング用 1D グラデーションマップ（共有シングルトン）。
 * 顔や髪の明暗境界をくっきりさせつつ、影側が黒く潰れない明るさを保つ。
 */
export function getSharedToonGradientMap(): THREE.DataTexture {
  if (cachedToonGradient) return cachedToonGradient;
  // 4段階ランプ: 影側(0.56) -> 柔らか中間(0.82) -> 明るい面(1.0) -> ハイライト面(1.0)
  const data = new Uint8Array([142, 208, 255, 255]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedToonGradient = tex;
  return tex;
}

function makeToonMat(
  color: string | number,
  options: {
    emissive?: string;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
    map?: THREE.Texture | null;
    depthWrite?: boolean;
    polygonOffset?: boolean;
  } = {}
): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: getSharedToonGradientMap(),
    emissive: options.emissive ? new THREE.Color(options.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: options.emissiveIntensity ?? 0,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
    side: options.side ?? THREE.FrontSide,
    map: options.map ?? null,
    depthWrite: options.depthWrite ?? true,
    polygonOffset: options.polygonOffset ?? false,
    polygonOffsetFactor: options.polygonOffset ? -1 : 0,
    polygonOffsetUnits: options.polygonOffset ? -1 : 0,
  });
}

function makeInkOutlineMat(color = '#2b1f33'): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide,
  });
}

/**
 * 頂点法線方向に均一オフセットした背面カリング（Inverted-Hull）輪郭線メッシュを追加する。
 * 非一様スケールや細い毛束でも浮きや破綻が出ないアニメ調インクラインを生成する。
 */
function createNormalExtrudedGeometry(
  source: THREE.BufferGeometry,
  thickness: number
): THREE.BufferGeometry {
  const geo = source.clone();
  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  if (pos && norm) {
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(
        i,
        pos.getX(i) + norm.getX(i) * thickness,
        pos.getY(i) + norm.getY(i) * thickness,
        pos.getZ(i) + norm.getZ(i) * thickness
      );
    }
    pos.needsUpdate = true;
  }
  return geo;
}

function addOutlineMesh(
  target: THREE.Mesh,
  thickness: number,
  outlineMat: THREE.Material,
  options: { markOwnedCelAssets?: boolean; entityId?: string } = {}
): THREE.Mesh {
  const outlineGeo = createNormalExtrudedGeometry(target.geometry, thickness);
  const outline = new THREE.Mesh(outlineGeo, outlineMat);
  outline.name = `${target.name || 'part'}__ink_outline`;
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.userData.isToonOutline = true;
  if (options.markOwnedCelAssets) {
    outline.userData.isOwnedCelAsset = true;
  }
  const eid = options.entityId ?? target.userData.entityId;
  if (eid) {
    outline.userData.entityId = eid;
  }
  target.add(outline);
  return outline;
}

const SKIP_OUTLINE_NAME_RE =
  /eye|iris|lash|brow|blush|highlight|shadow|glass|lens|fx|aura|transparent|visor|face_decal/i;

export interface CelShadingOptions {
  /** 輪郭線の太さ（未指定時はモデルのバウンディングサイズから自動算出） */
  outlineThickness?: number;
  /** 輪郭線の色（デフォルト: '#261d2e'） */
  outlineColor?: string;
  /** 変換前のマテリアルを dispose するか（modelCache クローンでは false を指定） */
  disposeOldMaterials?: boolean;
  /** 生成したトゥーンマテリアル・輪郭メッシュに所有権マークを付けるか（共有キャッシュ保護用） */
  markOwnedCelAssets?: boolean;
  /** 輪郭線メッシュを生成するか（デフォルト: true） */
  enableOutlines?: boolean;
  /** 生成された輪郭メッシュにも設定する entityId */
  entityId?: string;
}

function shouldAddOutlineForMesh(mesh: THREE.Mesh, materials: readonly THREE.Material[]): boolean {
  if (SKIP_OUTLINE_NAME_RE.test(mesh.name || '')) return false;
  const pos = mesh.geometry?.getAttribute('position');
  if (!pos || pos.count === 0 || pos.count > 45000) return false;
  for (const mat of materials) {
    if (mat.transparent && mat.opacity < 0.95) return false;
    if ('alphaMap' in mat && (mat as THREE.MeshToonMaterial).alphaMap) return false;
    if (
      'emissiveIntensity' in mat &&
      typeof (mat as THREE.MeshToonMaterial).emissiveIntensity === 'number' &&
      (mat as THREE.MeshToonMaterial).emissiveIntensity >= 0.8
    ) {
      return false;
    }
  }
  return true;
}

/**
 * 任意の THREE.Object3D（プロシージャルキャラ、VRM / GLB / GLTF 外部モデル、SkinnedMesh 含む）を
 * アニメ調セルシェーディング（MeshToonMaterial）＋均一な輪郭線へ変換する。
 */
export function applyCelShadingToObject3D(
  root: THREE.Object3D,
  options: CelShadingOptions = {}
): void {
  const disposeOld = options.disposeOldMaterials ?? false;
  const markOwned = options.markOwnedCelAssets ?? false;
  const enableOutlines = options.enableOutlines ?? true;

  let baseThickness = options.outlineThickness;
  if (baseThickness === undefined) {
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    if (!box.isEmpty()) {
      const size = new THREE.Vector3();
      box.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z);
      baseThickness = Number.isFinite(maxDim) && maxDim > 0.001
        ? THREE.MathUtils.clamp(maxDim * 0.0038, 0.0025, 0.05)
        : 0.011;
    } else {
      baseThickness = 0.011;
    }
  }

  const outlineMat = makeInkOutlineMat(options.outlineColor ?? '#261d2e');
  if (markOwned) {
    outlineMat.userData.isOwnedCelAsset = true;
  }

  const meshes: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !obj.userData.isToonOutline) {
      meshes.push(obj);
    }
  });

  const converted = new Map<THREE.Material, THREE.MeshToonMaterial>();
  const convertMaterial = (oldMat: THREE.Material): THREE.Material => {
    if (oldMat instanceof THREE.MeshToonMaterial) return oldMat;
    if (
      oldMat instanceof THREE.MeshStandardMaterial ||
      oldMat instanceof THREE.MeshPhysicalMaterial ||
      oldMat instanceof THREE.MeshPhongMaterial ||
      oldMat instanceof THREE.MeshLambertMaterial
    ) {
      let toon = converted.get(oldMat);
      if (!toon) {
        const emissiveIntensity =
          'emissiveIntensity' in oldMat && typeof oldMat.emissiveIntensity === 'number'
            ? oldMat.emissiveIntensity * 0.75
            : 0;
        toon = new THREE.MeshToonMaterial({
          name: oldMat.name,
          color: oldMat.color.clone(),
          gradientMap: getSharedToonGradientMap(),
          map: oldMat.map ?? null,
          alphaMap: oldMat.alphaMap ?? null,
          alphaTest: oldMat.alphaTest,
          transparent: oldMat.transparent,
          opacity: oldMat.opacity,
          side: oldMat.side,
          vertexColors: oldMat.vertexColors,
          emissive:
            'emissive' in oldMat && oldMat.emissive
              ? oldMat.emissive.clone()
              : new THREE.Color(0x000000),
          emissiveMap: 'emissiveMap' in oldMat ? (oldMat.emissiveMap ?? null) : null,
          emissiveIntensity,
          normalMap: 'normalMap' in oldMat ? (oldMat.normalMap ?? null) : null,
          normalScale:
            'normalScale' in oldMat && oldMat.normalScale
              ? oldMat.normalScale.clone()
              : new THREE.Vector2(1, 1),
          depthWrite: oldMat.depthWrite,
          polygonOffset: oldMat.polygonOffset,
          polygonOffsetFactor: oldMat.polygonOffsetFactor,
          polygonOffsetUnits: oldMat.polygonOffsetUnits,
        });
        if (markOwned) {
          toon.userData.isOwnedCelAsset = true;
        }
        converted.set(oldMat, toon);
      }
      return toon;
    }
    return oldMat;
  };

  const tmpScale = new THREE.Vector3();
  const rootScale = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.getWorldScale(rootScale);
  const rootScaleAvg = Math.max(0.001, (Math.abs(rootScale.x) + Math.abs(rootScale.y) + Math.abs(rootScale.z)) / 3);

  for (const mesh of meshes) {
    const oldMat = mesh.material;
    let nextMats: THREE.Material[];
    if (Array.isArray(oldMat)) {
      nextMats = oldMat.map((m) => convertMaterial(m));
      mesh.material = nextMats;
    } else {
      const next = convertMaterial(oldMat);
      mesh.material = next;
      nextMats = [next];
    }

    if (!enableOutlines || !shouldAddOutlineForMesh(mesh, nextMats)) {
      continue;
    }

    // 既に輪郭線が付いているメッシュは重複生成しない
    const hasOutline = mesh.children.some((c) => c.userData?.isToonOutline);
    if (hasOutline) continue;

    mesh.getWorldScale(tmpScale);
    const meshScaleAvg = Math.max(
      0.001,
      (Math.abs(tmpScale.x) + Math.abs(tmpScale.y) + Math.abs(tmpScale.z)) / 3
    );
    const relativeScale = meshScaleAvg / rootScaleAvg;
    const localThickness = THREE.MathUtils.clamp(baseThickness / relativeScale, 0.001, 0.12);

    const eid = options.entityId ?? mesh.userData.entityId;
    if (mesh instanceof THREE.SkinnedMesh && mesh.skeleton) {
      const outlineGeo = createNormalExtrudedGeometry(mesh.geometry, localThickness);
      const outlineSkinned = new THREE.SkinnedMesh(outlineGeo, outlineMat);
      outlineSkinned.name = `${mesh.name || 'skinned'}__ink_outline`;
      outlineSkinned.position.copy(mesh.position);
      outlineSkinned.quaternion.copy(mesh.quaternion);
      outlineSkinned.scale.copy(mesh.scale);
      outlineSkinned.castShadow = false;
      outlineSkinned.receiveShadow = false;
      outlineSkinned.frustumCulled = false;
      outlineSkinned.userData.isToonOutline = true;
      if (markOwned) {
        outlineSkinned.userData.isOwnedCelAsset = true;
      }
      if (eid) {
        outlineSkinned.userData.entityId = eid;
      }
      if (mesh.morphTargetDictionary) {
        outlineSkinned.morphTargetDictionary = mesh.morphTargetDictionary;
      }
      if (mesh.morphTargetInfluences) {
        outlineSkinned.morphTargetInfluences = mesh.morphTargetInfluences;
      }
      outlineSkinned.bind(mesh.skeleton, mesh.bindMatrix);
      (mesh.parent ?? root).add(outlineSkinned);
    } else {
      addOutlineMesh(mesh, localThickness, outlineMat, {
        markOwnedCelAssets: markOwned,
        entityId: eid,
      });
    }
  }

  if (disposeOld) {
    for (const oldMat of converted.keys()) {
      oldMat.dispose();
    }
  }
}

/**
 * 既存の任意キャラクターリグ（blocky / chibi / heroic 等）を
 * アニメ調セルシェーディング＋細い輪郭線へ変換するユーティリティ。
 */
export function applyCelShadingToRig(rig: CharacterRig, outlineThickness = 0.011): void {
  applyCelShadingToObject3D(rig.root, {
    outlineThickness,
    disposeOldMaterials: true,
    markOwnedCelAssets: false,
    entityId: rig.root.userData.entityId,
  });
}

/**
 * 曲線パスに沿って平たく先細りするアニメ毛束ジオメトリを生成する。
 */
function createTaperedHairStrandGeometry(
  points: readonly THREE.Vector3[],
  widthBase: number,
  depthBase: number,
  tubularSegments = 16,
  radialSegments = 8
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([...points]);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const center = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    // 根元から少し膨らみ、先端に向けて鋭くシャープに先細りするプロファイル
    const tipTaper = Math.pow(Math.max(0.001, 1 - t), 0.72);
    const rootEase = Math.min(1, 0.55 + t * 2.4);
    const rx = widthBase * tipTaper * rootEase;
    const rz = depthBase * tipTaper * rootEase;

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const vx = center.x + (N.x * cosT * rz + B.x * sinT * rx);
      const vy = center.y + (N.y * cosT * rz + B.y * sinT * rx);
      const vz = center.z + (N.z * cosT * rz + B.z * sinT * rx);
      positions.push(vx, vy, vz);
      uvs.push(u, t);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * ぷっくり頬＋すぼまった顎を持つアニメちび頭ジオメトリを生成する。
 */
function createAnimeHeadGeometry(radius: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 32, 24);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const ny = y / radius;
    const nz = z / radius;

    // 頬（ny ~ -0.22）をわずかにふっくらさせ、顎下（ny < -0.52）をすっきりと窄める
    if (ny < 0) {
      const cheekBump = Math.exp(-Math.pow((ny + 0.24) / 0.28, 2)) * 0.085;
      const chinTaper = Math.max(0, (-ny - 0.45) / 0.55) * 0.22;
      const widthFactor = 1.04 + cheekBump - chinTaper;
      x *= widthFactor;
      z *= 0.96 + cheekBump * 0.4 - chinTaper * 0.45;
    } else {
      // 上部はやや丸く綺麗に整える
      x *= 1.03;
      z *= 0.98;
    }

    // 正面フェイス面をほんの少しだけ平らにして瞳が可愛く映えるようにする
    if (nz > 0.45) {
      const flat = (nz - 0.45) / 0.55;
      z -= flat * flat * radius * 0.065;
    }

    // 縦を少しだけコンパクトにして可愛らしいちびアニメ比率へ
    y *= 0.94;
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * 高精細 512x512 アニメ調フェイス Canvas テクスチャ（まつ毛・星空ハイライト瞳・チーク・表情差分）。
 */
function createAnimeFaceTexture(appearance: CharacterAppearance): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const eyeBase = new THREE.Color(appearance.eyeColor || '#3b4275');
  const eyeDark = eyeBase.clone().multiplyScalar(0.42);
  const eyeLight = eyeBase.clone().lerp(new THREE.Color('#c4d9ff'), 0.55);
  const hairCol = new THREE.Color(appearance.hairColor || '#f1f5f9');
  const browCol = hairCol.clone().multiplyScalar(0.55).lerp(new THREE.Color('#473b52'), 0.45);
  const lashColor = '#281d30';

  const face = appearance.faceStyle;

  // 特殊スタイル（visor / skull / cyclops）もアニメ調に可愛く描画
  if (face === 'visor') {
    const grad = ctx.createLinearGradient(80, 175, 432, 310);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.5, `#${eyeBase.getHexString()}`);
    grad.addColorStop(1, '#0f172a');
    ctx.fillStyle = grad;
    ctx.strokeStyle = lashColor;
    ctx.lineWidth = 10;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(72, 185, 368, 125, 58);
    } else {
      ctx.rect(72, 185, 368, 125);
    }
    ctx.fill();
    ctx.stroke();

    // バイザー内側の光ハイライト
    ctx.strokeStyle = 'rgba(255,255,255,0.72)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(118, 222);
    ctx.lineTo(250, 222);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  // 1. 頬のほんのりピンクチーク（左右）
  const drawBlush = (cx: number, cy: number) => {
    const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, 62);
    g.addColorStop(0, 'rgba(255, 136, 158, 0.42)');
    g.addColorStop(0.6, 'rgba(255, 156, 174, 0.18)');
    g.addColorStop(1, 'rgba(255, 156, 174, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 62, 34, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  drawBlush(126, 336);
  drawBlush(386, 336);

  const isPout = face === 'anime_pout' || face === 'determined' || face === 'angry';
  const isSparkle = face === 'anime_sparkle' || face === 'cute';
  const isSurprised = face === 'surprised';
  const isAngry = face === 'angry';
  const isSad = face === 'sad';
  const isCat = face === 'cat';

  // 2. 大きな多層アニメ瞳を描画
  const drawAnimeEye = (cx: number, cy: number, side: -1 | 1) => {
    const rx = isPout ? 58 : 60;
    const ry = isPout ? 50 : 66;
    const topClipY = isPout ? cy - ry * 0.42 : cy - ry;

    ctx.save();
    // 白目（アイシェイプ）
    ctx.beginPath();
    ctx.ellipse(cx, cy + (isPout ? 8 : 0), rx, ry, 0, 0, Math.PI * 2);
    if (isPout) {
      ctx.rect(cx - rx - 10, topClipY, (rx + 10) * 2, ry * 2.2);
    }
    ctx.fillStyle = '#fffbfd';
    ctx.fill();

    // クリップ領域で上まぶたのジト目ラインや虹彩を綺麗に収める
    ctx.beginPath();
    ctx.ellipse(cx, cy + (isPout ? 8 : 0), rx * 0.96, ry * 0.96, 0, 0, Math.PI * 2);
    ctx.clip();

    if (isPout) {
      ctx.beginPath();
      ctx.rect(cx - rx - 8, topClipY, (rx + 8) * 2, ry * 2.2);
      ctx.clip();
    }

    // 上部の柔らかい白目影
    const scleraShadow = ctx.createLinearGradient(cx, cy - ry, cx, cy - ry * 0.1);
    scleraShadow.addColorStop(0, 'rgba(130, 118, 158, 0.36)');
    scleraShadow.addColorStop(1, 'rgba(130, 118, 158, 0)');
    ctx.fillStyle = scleraShadow;
    ctx.fillRect(cx - rx, cy - ry, rx * 2, ry);

    // 虹彩ベース（上下グラデーション）
    const irisR = isPout ? 46 : 50;
    const irisY = cy + (isPout ? 10 : 4);
    const irisGrad = ctx.createLinearGradient(cx, irisY - irisR, cx, irisY + irisR);
    irisGrad.addColorStop(0, `#${eyeDark.getHexString()}`);
    irisGrad.addColorStop(0.48, `#${eyeBase.getHexString()}`);
    irisGrad.addColorStop(0.85, `#${eyeLight.getHexString()}`);
    irisGrad.addColorStop(1, '#e0f2fe');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(cx, irisY, irisR * 0.92, irisR * 1.02, 0, 0, Math.PI * 2);
    ctx.fill();

    // 瞳孔（深いネイビー/ブラック）
    ctx.fillStyle = '#1b1429';
    ctx.beginPath();
    ctx.ellipse(cx, irisY - 2, irisR * 0.42, irisR * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();

    // 下部の星空グロウ（添付画像の瞳のキラキラ感）
    const starGlow = ctx.createRadialGradient(
      cx + side * 6,
      irisY + irisR * 0.44,
      2,
      cx + side * 6,
      irisY + irisR * 0.44,
      irisR * 0.56
    );
    starGlow.addColorStop(0, 'rgba(196, 224, 255, 0.92)');
    starGlow.addColorStop(0.55, 'rgba(147, 197, 253, 0.45)');
    starGlow.addColorStop(1, 'rgba(147, 197, 253, 0)');
    ctx.fillStyle = starGlow;
    ctx.beginPath();
    ctx.arc(cx + side * 6, irisY + irisR * 0.44, irisR * 0.56, 0, Math.PI * 2);
    ctx.fill();

    // 瞳内の極小スターダスト粒
    ctx.fillStyle = 'rgba(255, 250, 220, 0.92)';
    const drawMiniDot = (dx: number, dy: number, r: number) => {
      ctx.beginPath();
      ctx.arc(cx + dx, irisY + dy, r, 0, Math.PI * 2);
      ctx.fill();
    };
    drawMiniDot(side * 12, irisR * 0.42, 3.6);
    drawMiniDot(-side * 10, irisR * 0.52, 2.4);
    if (isSparkle) {
      drawMiniDot(0, irisR * 0.25, 3.0);
    }

    // メイン白ハイライト（左上楕円 + 右下小粒）
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(cx - 17, irisY - 19, 14, 11, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + 18, irisY + 18, isSparkle ? 7.5 : 5.5, 0, Math.PI * 2);
    ctx.fill();

    // 虹彩の輪郭を締める
    ctx.strokeStyle = 'rgba(28, 20, 42, 0.65)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(cx, irisY, irisR * 0.92, irisR * 1.02, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 上まつ毛（太くシャープなアニメ曲線＋目尻の跳ね）
    ctx.strokeStyle = lashColor;
    ctx.fillStyle = lashColor;
    ctx.lineWidth = isPout ? 13 : 14;
    ctx.beginPath();
    if (isPout) {
      // ジト目：まっすぐ気味の上まぶた
      ctx.moveTo(cx - side * (rx + 8), topClipY + 3);
      ctx.quadraticCurveTo(cx, topClipY - 7, cx + side * (rx + 12), topClipY + 6);
    } else {
      ctx.moveTo(cx - side * (rx + 2), cy - ry * 0.25);
      ctx.quadraticCurveTo(cx, cy - ry * 1.18, cx + side * (rx + 12), cy - ry * 0.18);
    }
    ctx.stroke();

    // 目尻の可愛いまつ毛ピン（外側上向き）
    ctx.lineWidth = 7;
    ctx.beginPath();
    const wingX = cx + side * (rx + 6);
    const wingY = isPout ? topClipY + 5 : cy - ry * 0.24;
    ctx.moveTo(wingX - side * 12, wingY - 2);
    ctx.lineTo(wingX + side * 10, wingY - 13);
    ctx.stroke();

    // 下まつ毛のさりげないライン＆外側の細い 2 本
    ctx.strokeStyle = 'rgba(54, 40, 62, 0.55)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(cx, cy + (isPout ? 8 : 0), rx * 0.84, Math.PI * 0.3, Math.PI * 0.7);
    ctx.stroke();

    // 二重（ふたえ）の繊細な線
    ctx.strokeStyle = 'rgba(84, 62, 82, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    const lidY = isPout ? topClipY - 16 : cy - ry * 1.18;
    ctx.moveTo(cx - rx * 0.55, lidY + 6);
    ctx.quadraticCurveTo(cx, lidY - 6, cx + rx * 0.55, lidY + 6);
    ctx.stroke();
  };

  if (face === 'cyclops') {
    drawAnimeEye(256, 258, 1);
  } else {
    drawAnimeEye(162, 266, -1);
    drawAnimeEye(350, 266, 1);
  }

  // 3. 眉毛
  ctx.strokeStyle = `#${browCol.getHexString()}`;
  ctx.lineWidth = isAngry ? 11 : 8.5;
  if (isAngry) {
    ctx.beginPath();
    ctx.moveTo(96, 158);
    ctx.lineTo(214, 204);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(416, 158);
    ctx.lineTo(298, 204);
    ctx.stroke();
  } else if (isSurprised) {
    ctx.beginPath();
    ctx.moveTo(112, 166);
    ctx.quadraticCurveTo(162, 128, 206, 158);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(400, 166);
    ctx.quadraticCurveTo(350, 128, 306, 158);
    ctx.stroke();
  } else if (isSad) {
    ctx.beginPath();
    ctx.moveTo(112, 198);
    ctx.quadraticCurveTo(162, 180, 208, 162);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(400, 198);
    ctx.quadraticCurveTo(350, 180, 304, 162);
    ctx.stroke();
  } else if (isPout) {
    // ちょっと不服そうな可愛いきりっと眉（添付1枚目風）
    ctx.beginPath();
    ctx.moveTo(106, 178);
    ctx.quadraticCurveTo(162, 168, 212, 198);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(406, 178);
    ctx.quadraticCurveTo(350, 168, 300, 198);
    ctx.stroke();
  } else {
    // やさしいアーチ眉（添付2枚目風）
    ctx.beginPath();
    ctx.moveTo(116, 174);
    ctx.quadraticCurveTo(162, 152, 206, 168);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(396, 174);
    ctx.quadraticCurveTo(350, 152, 306, 168);
    ctx.stroke();
  }

  // 4. 小さな鼻の点
  ctx.fillStyle = 'rgba(166, 112, 108, 0.52)';
  ctx.beginPath();
  ctx.arc(256, 326, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // 5. 口（表情ごと）
  ctx.strokeStyle = '#7a4552';
  ctx.lineWidth = 6;
  if (isSurprised) {
    ctx.fillStyle = '#e06b74';
    ctx.beginPath();
    ctx.ellipse(256, 376, 22, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (isAngry) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(214, 356);
    ctx.lineTo(298, 356);
    ctx.lineTo(290, 386);
    ctx.lineTo(222, 386);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (isSad) {
    ctx.beginPath();
    ctx.moveTo(226, 384);
    ctx.quadraticCurveTo(256, 360, 286, 384);
    ctx.stroke();
  } else if (isPout) {
    // むすっとした可愛い小さな口
    ctx.beginPath();
    ctx.moveTo(234, 368);
    ctx.quadraticCurveTo(256, 361, 278, 368);
    ctx.stroke();
  } else if (isSparkle) {
    // 元気な開口アニメ笑顔（添付3枚目風）
    ctx.fillStyle = '#e06b74';
    ctx.beginPath();
    ctx.moveTo(222, 354);
    ctx.quadraticCurveTo(256, 350, 290, 354);
    ctx.quadraticCurveTo(286, 404, 256, 404);
    ctx.quadraticCurveTo(226, 404, 222, 354);
    ctx.closePath();
    ctx.fill();
    // 舌の淡いピンク
    ctx.fillStyle = '#f8a5b0';
    ctx.beginPath();
    ctx.ellipse(256, 392, 20, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (isCat) {
    // 猫口 :3
    ctx.beginPath();
    ctx.moveTo(226, 364);
    ctx.quadraticCurveTo(241, 378, 256, 364);
    ctx.quadraticCurveTo(271, 378, 286, 364);
    ctx.stroke();
  } else {
    // 優しい微笑み（添付2枚目風）
    ctx.beginPath();
    ctx.moveTo(232, 364);
    ctx.quadraticCurveTo(256, 380, 280, 364);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 星空模様の入ったアニメ風リボンマント用テクスチャを生成する。
 */
function createStarryCapeTexture(accentHex: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#131628');
  grad.addColorStop(0.55, '#171d38');
  grad.addColorStop(1, '#0e172a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // 発光する星座ライン＆星雲サークル
  ctx.strokeStyle = 'rgba(103, 232, 249, 0.72)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(64, 90);
  ctx.lineTo(156, 210);
  ctx.lineTo(118, 355);
  ctx.lineTo(192, 438);
  ctx.stroke();

  const drawGlowOrb = (x: number, y: number, r: number, col: string) => {
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, '#e0f2fe');
    g.addColorStop(0.45, col);
    g.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  drawGlowOrb(156, 210, 44, 'rgba(56, 189, 248, 0.65)');
  drawGlowOrb(118, 355, 36, 'rgba(45, 212, 191, 0.62)');
  drawGlowOrb(192, 438, 28, 'rgba(125, 211, 252, 0.55)');

  // 小さな4点星
  ctx.fillStyle = accentHex || '#fde68a';
  const stars = [
    [64, 90, 8],
    [200, 145, 6],
    [84, 270, 7],
    [186, 310, 5],
    [140, 460, 7],
  ];
  for (const [sx, sy, sr] of stars) {
    ctx.beginPath();
    ctx.moveTo(sx, sy - sr);
    ctx.quadraticCurveTo(sx, sy, sx + sr, sy);
    ctx.quadraticCurveTo(sx, sy, sx, sy + sr);
    ctx.quadraticCurveTo(sx, sy, sx - sr, sy);
    ctx.quadraticCurveTo(sx, sy, sx, sy - sr);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 4点星（ダイヤスター）の立体メッシュを作成する（髪飾り・ヘイロー装飾用）。
 */
function createFourPointStarGeometry(outerR: number, innerR: number, depth: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.25,
    bevelSize: outerR * 0.04,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

/**
 * 原神・アニメRPG風のセルルックちびキャラクター（~2.8 頭身）を生成する。
 * 2段階トゥーン陰影 + 均一法線輪郭線 + 高精細アニメ顔 + 曲面毛束 + 星空リボンマント + ヘイロー。
 */
export function buildAnimeCharacterRig(
  a: CharacterAppearance,
  targetHeight = 1.8,
  options: { entityId?: string; castShadow?: boolean; receiveShadow?: boolean } = {}
): CharacterRig {
  const castShadow = options.castShadow ?? true;
  const receiveShadow = options.receiveShadow ?? true;
  const entityId = options.entityId;
  const textures: THREE.Texture[] = [];

  const root = new THREE.Group();
  if (entityId) root.userData.entityId = entityId;

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const outlineMat = makeInkOutlineMat('#2b1f33');
  const outlineThin = 0.0085;
  const outlineMed = 0.011;

  // トゥーンマテリアル一式
  const skinMat = makeToonMat(a.skinColor);
  const shirtMat = makeToonMat(a.shirtColor);
  const pantsMat = makeToonMat(a.pantsColor);
  const shoeMat = makeToonMat(a.shoeColor);
  const accentMat = makeToonMat(a.accentColor, {
    emissive: a.accentColor,
    emissiveIntensity: 0.14,
  });
  const hairMat = makeToonMat(a.hairColor);
  const hairSheenMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const scarfMat = makeToonMat('#1b1d30');
  const whiteTrimMat = makeToonMat('#f8fafc');
  const darkStarMat = makeToonMat('#1d2038');

  // プロポーション（ちびアニメ ~2.8 頭身・未スケーリング基準高 ~ 1.72m）
  const legLen = 0.62 * a.limbLength;
  const torsoH = 0.5;
  const torsoW = 0.34 * a.bodyWidth;
  const headR = 0.345 * a.headScale;
  const hipY = legLen;

  // ==================== 1. 胴体（フレアチュニック／ワンピース） ====================
  const tunicProfile = [
    new THREE.Vector2(torsoW * 0.72, 0.0),
    new THREE.Vector2(torsoW * 0.68, torsoH * 0.22),
    new THREE.Vector2(torsoW * 0.56, torsoH * 0.52),
    new THREE.Vector2(torsoW * 0.44, torsoH * 0.85),
    new THREE.Vector2(torsoW * 0.38, torsoH),
  ];
  const tunicGeo = new THREE.LatheGeometry(tunicProfile, 24);
  tunicGeo.scale(1.0, 1.0, 0.86);
  const tunicMesh = new THREE.Mesh(tunicGeo, shirtMat);
  tunicMesh.name = 'anime_tunic';
  tunicMesh.position.y = hipY - 0.04;
  addOutlineMesh(tunicMesh, outlineMed, outlineMat);
  bodyGroup.add(tunicMesh);

  // 裾のふっくらショートパンツ／スカラップ花弁トリム
  const shortsMesh = new THREE.Mesh(
    new THREE.SphereGeometry(torsoW * 0.58, 18, 12),
    pantsMat
  );
  shortsMesh.scale.set(1.0, 0.52, 0.86);
  shortsMesh.position.set(0, hipY - 0.02, 0);
  addOutlineMesh(shortsMesh, outlineThin, outlineMat);
  bodyGroup.add(shortsMesh);

  // 裾周りのアクセント花弁装飾（前・左右）
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const petal = new THREE.Mesh(
      new THREE.ConeGeometry(0.055 * a.bodyWidth, 0.12, 8),
      accentMat
    );
    petal.position.set(
      Math.sin(ang) * torsoW * 0.66,
      hipY - 0.01,
      Math.cos(ang) * torsoW * 0.56
    );
    petal.rotation.z = -Math.sin(ang) * 0.22;
    petal.rotation.x = Math.cos(ang) * 0.18;
    addOutlineMesh(petal, outlineThin * 0.8, outlineMat);
    bodyGroup.add(petal);
  }

  // 胸のゴールド／アクセント紋章
  const emblem = new THREE.Mesh(
    createFourPointStarGeometry(0.085, 0.036, 0.024),
    accentMat
  );
  emblem.position.set(0, hipY + torsoH * 0.54, torsoW * 0.48);
  addOutlineMesh(emblem, outlineThin * 0.7, outlineMat);
  bodyGroup.add(emblem);

  // ふわふわ白カラー（襟フリル）＋ダークネイビーのスカーフ＆垂れリボン
  const collarRing = new THREE.Mesh(
    new THREE.TorusGeometry(torsoW * 0.44, 0.055, 12, 24),
    whiteTrimMat
  );
  collarRing.rotation.x = Math.PI * 0.5;
  collarRing.scale.set(1.06, 0.9, 1.0);
  collarRing.position.set(0, hipY + torsoH - 0.04, 0);
  addOutlineMesh(collarRing, outlineThin, outlineMat);
  bodyGroup.add(collarRing);

  const scarfMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(torsoW * 0.36, torsoW * 0.45, 0.11, 20),
    scarfMat
  );
  scarfMesh.position.set(0, hipY + torsoH + 0.015, 0);
  addOutlineMesh(scarfMesh, outlineThin, outlineMat);
  bodyGroup.add(scarfMesh);

  // スカーフの小さな揺れリボン（左前）
  const scarfTailGeo = createTaperedHairStrandGeometry(
    [
      new THREE.Vector3(-0.08, hipY + torsoH - 0.01, 0.11),
      new THREE.Vector3(-0.14, hipY + torsoH - 0.08, 0.16),
      new THREE.Vector3(-0.18, hipY + torsoH - 0.16, 0.14),
    ],
    0.042,
    0.018,
    10,
    6
  );
  const scarfTail = new THREE.Mesh(scarfTailGeo, scarfMat);
  addOutlineMesh(scarfTail, outlineThin * 0.75, outlineMat);
  bodyGroup.add(scarfTail);

  // 華奢な首
  const neckMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.058, 0.068, 0.12, 14),
    skinMat
  );
  neckMesh.position.set(0, hipY + torsoH + 0.075, 0);
  bodyGroup.add(neckMesh);

  // ==================== 2. 頭部・高精細アニメ顔・立体毛束ヘア ====================
  const headPivot = new THREE.Group();
  headPivot.position.set(0, hipY + torsoH + 0.11, 0);
  bodyGroup.add(headPivot);

  const headCenterY = headR * 0.92;
  const headGeo = createAnimeHeadGeometry(headR);
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.name = 'anime_head';
  headMesh.position.y = headCenterY;
  addOutlineMesh(headMesh, outlineMed, outlineMat);
  headPivot.add(headMesh);

  // 可愛い小さな耳（左右）
  for (const side of [-1, 1] as const) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.16, 12, 10), skinMat);
    ear.scale.set(0.55, 1.0, 0.75);
    ear.position.set(side * headR * 0.96, headCenterY - headR * 0.08, -headR * 0.04);
    addOutlineMesh(ear, outlineThin * 0.8, outlineMat);
    headPivot.add(ear);
  }

  // アニメ調フェイスデカール（頭の前面球面に沿う曲面パッチ + MeshToonMaterial で頬のセル影が連動！）
  const faceTex = createAnimeFaceTexture(a);
  if (faceTex) {
    textures.push(faceTex);
    const faceArcGeo = new THREE.SphereGeometry(
      headR * 1.012,
      24,
      20,
      Math.PI * 0.5 - 0.72,
      1.44,
      Math.PI * 0.5 - 0.62,
      1.26
    );
    // createAnimeHeadGeometry と同じく正面を微調整して完璧に密着させる
    const fPos = faceArcGeo.getAttribute('position');
    for (let i = 0; i < fPos.count; i++) {
      let x = fPos.getX(i);
      let y = fPos.getY(i);
      let z = fPos.getZ(i);
      const ny = y / (headR * 1.012);
      const nz = z / (headR * 1.012);
      if (ny < 0) {
        const cheekBump = Math.exp(-Math.pow((ny + 0.24) / 0.28, 2)) * 0.085;
        const chinTaper = Math.max(0, (-ny - 0.45) / 0.55) * 0.22;
        x *= 1.04 + cheekBump - chinTaper;
        z *= 0.96 + cheekBump * 0.4 - chinTaper * 0.45;
      } else {
        x *= 1.03;
        z *= 0.98;
      }
      if (nz > 0.45) {
        const flat = (nz - 0.45) / 0.55;
        z -= flat * flat * headR * 0.062;
      }
      y *= 0.94;
      fPos.setXYZ(i, x, y, z + 0.005);
    }
    fPos.needsUpdate = true;
    faceArcGeo.computeVertexNormals();

    const faceMesh = new THREE.Mesh(
      faceArcGeo,
      makeToonMat('#ffffff', {
        map: faceTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
      })
    );
    faceMesh.name = 'anime_face';
    faceMesh.position.y = headCenterY;
    faceMesh.castShadow = false;
    headPivot.add(faceMesh);
  }

  // ---- 立体アニメヘア（ドーム＋ツヤ輪＋前髪＋サイド毛束＋ハネ毛＋後髪） ----
  const hairGroup = new THREE.Group();
  hairGroup.position.y = headCenterY;
  headPivot.add(hairGroup);

  // 頭頂〜後頭部のベースヘアキャップ
  const hairCapGeo = new THREE.SphereGeometry(headR * 1.08, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.64);
  hairCapGeo.scale(1.05, 0.98, 1.04);
  const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
  hairCap.position.set(0, headR * 0.04, -headR * 0.03);
  addOutlineMesh(hairCap, outlineMed, outlineMat);
  hairGroup.add(hairCap);

  // アニメ特有の天使の輪（ツヤハイライトリング）
  const sheenRing = new THREE.Mesh(
    new THREE.TorusGeometry(headR * 0.76, headR * 0.055, 8, 28, Math.PI * 1.35),
    hairSheenMat
  );
  sheenRing.rotation.x = Math.PI * 0.46;
  sheenRing.rotation.z = -Math.PI * 0.17;
  sheenRing.position.set(0, headR * 0.68, headR * 0.08);
  hairGroup.add(sheenRing);

  const addStrand = (
    pts: readonly [number, number, number][],
    w: number,
    d: number,
    outlineScale = 1
  ) => {
    const vectors = pts.map(([px, py, pz]) => new THREE.Vector3(px * headR, py * headR, pz * headR));
    const mesh = new THREE.Mesh(
      createTaperedHairStrandGeometry(vectors, w * headR, d * headR, 14, 7),
      hairMat
    );
    addOutlineMesh(mesh, outlineThin * outlineScale, outlineMat);
    hairGroup.add(mesh);
  };

  // 中央のスッと流れる前髪（眉間へ軽くカーブ）
  addStrand(
    [
      [0.02, 0.96, 0.42],
      [0.05, 0.62, 0.94],
      [-0.04, 0.24, 1.05],
      [-0.14, -0.02, 0.98],
    ],
    0.26,
    0.1,
    0.85
  );
  // 左前髪サブ
  addStrand(
    [
      [-0.22, 0.92, 0.36],
      [-0.34, 0.56, 0.88],
      [-0.44, 0.22, 0.96],
      [-0.42, 0.0, 0.88],
    ],
    0.22,
    0.09,
    0.8
  );
  // 右前髪サブ
  addStrand(
    [
      [0.24, 0.92, 0.36],
      [0.36, 0.58, 0.88],
      [0.46, 0.22, 0.95],
      [0.44, -0.02, 0.88],
    ],
    0.22,
    0.09,
    0.8
  );

  // 左右の頬を包む長めサイドロック（先端がキュッと内巻きにカーブ！）
  for (const side of [-1, 1] as const) {
    addStrand(
      [
        [side * 0.46, 0.84, 0.28],
        [side * 0.96, 0.38, 0.56],
        [side * 1.12, -0.35, 0.48],
        [side * 0.94, -0.98, 0.42],
        [side * 0.54, -1.18, 0.54],
      ],
      0.27,
      0.13,
      1.0
    );
    // 外側のボリューム毛束
    addStrand(
      [
        [side * 0.66, 0.68, -0.08],
        [side * 1.16, 0.14, 0.04],
        [side * 1.24, -0.52, -0.04],
        [side * 1.04, -1.04, 0.08],
      ],
      0.26,
      0.14,
      1.0
    );
    // ぴょこんと跳ねる可愛いサイドウィング毛（添付画像の特徴！）
    addStrand(
      [
        [side * 0.72, 0.56, 0.06],
        [side * 1.26, 0.48, -0.06],
        [side * 1.56, 0.62, -0.14],
      ],
      0.19,
      0.1,
      0.85
    );
    addStrand(
      [
        [side * 0.78, 0.22, -0.22],
        [side * 1.28, 0.12, -0.32],
        [side * 1.48, 0.02, -0.38],
      ],
      0.18,
      0.1,
      0.85
    );
  }

  // 後頭部をふんわり覆うバックヘア（5本の曲線毛束）
  for (const bx of [-0.62, -0.32, 0, 0.32, 0.62]) {
    addStrand(
      [
        [bx * 0.75, 0.72, -0.52],
        [bx * 1.08, 0.08, -0.98],
        [bx * 1.12, -0.62, -0.96],
        [bx * 0.88, -1.08, -0.78],
      ],
      0.34,
      0.16,
      1.0
    );
  }

  // 右前髪のアクセント4点星ヘアピン
  const hairStar = new THREE.Mesh(
    createFourPointStarGeometry(headR * 0.26, headR * 0.085, headR * 0.05),
    darkStarMat
  );
  hairStar.position.set(headR * 0.56, headR * 0.58, headR * 0.82);
  hairStar.rotation.set(-0.22, 0.48, -0.25);
  addOutlineMesh(hairStar, outlineThin * 0.55, outlineMat);
  hairGroup.add(hairStar);

  // ---- 帽子 / ヘイロー（hatStyle 対応） ----
  if (a.hatStyle === 'halo' || a.hatStyle === 'crown') {
    const haloGroup = new THREE.Group();
    haloGroup.position.set(0, headCenterY + headR * 1.22, 0);
    haloGroup.rotation.x = 0.14;

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(headR * 0.76, headR * 0.068, 12, 32),
      accentMat
    );
    ring.rotation.x = Math.PI * 0.5;
    addOutlineMesh(ring, outlineThin * 0.8, outlineMat);
    haloGroup.add(ring);

    // 正面の繊細なフルール・ド・リス風星クレスト
    const crest = new THREE.Mesh(
      createFourPointStarGeometry(headR * 0.34, headR * 0.1, headR * 0.05),
      accentMat
    );
    crest.position.set(0, headR * 0.12, headR * 0.78);
    addOutlineMesh(crest, outlineThin * 0.65, outlineMat);
    haloGroup.add(crest);
    headPivot.add(haloGroup);
  } else if (a.hatStyle === 'ears') {
    for (const side of [-1, 1] as const) {
      const outerEar = new THREE.Mesh(
        new THREE.ConeGeometry(headR * 0.28, headR * 0.58, 10),
        hairMat
      );
      outerEar.position.set(side * headR * 0.62, headCenterY + headR * 1.08, 0.04);
      outerEar.rotation.z = -side * 0.32;
      addOutlineMesh(outerEar, outlineThin, outlineMat);
      headPivot.add(outerEar);

      const innerEar = new THREE.Mesh(
        new THREE.ConeGeometry(headR * 0.15, headR * 0.36, 8),
        makeToonMat('#f9a8d4')
      );
      innerEar.position.set(side * headR * 0.62, headCenterY + headR * 1.04, headR * 0.12);
      innerEar.rotation.z = -side * 0.32;
      headPivot.add(innerEar);
    }
  } else if (a.hatStyle === 'wizard') {
    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(headR * 1.38, headR * 1.48, 0.045, 24),
      makeToonMat(a.shirtColor)
    );
    brim.position.set(0, headCenterY + headR * 0.88, -0.02);
    addOutlineMesh(brim, outlineThin, outlineMat);
    headPivot.add(brim);

    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(headR * 0.82, headR * 1.6, 20),
      makeToonMat(a.shirtColor)
    );
    cone.position.set(0, headCenterY + headR * 1.62, -0.08);
    cone.rotation.x = -0.18;
    addOutlineMesh(cone, outlineThin, outlineMat);
    headPivot.add(cone);

    const band = new THREE.Mesh(
      new THREE.TorusGeometry(headR * 0.82, 0.036, 8, 22),
      accentMat
    );
    band.rotation.x = Math.PI * 0.5;
    band.position.set(0, headCenterY + headR * 0.95, -0.02);
    headPivot.add(band);
  } else if (a.hatStyle === 'cap' || a.hatStyle === 'back_cap' || a.hatStyle === 'hero_cap') {
    const capDome = new THREE.Mesh(
      new THREE.SphereGeometry(headR * 1.12, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.48),
      makeToonMat(a.accentColor)
    );
    capDome.position.set(0, headCenterY + headR * 0.12, 0);
    addOutlineMesh(capDome, outlineThin, outlineMat);
    headPivot.add(capDome);

    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(headR * 0.82, headR * 0.86, 0.04, 16, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
      makeToonMat(a.shirtColor)
    );
    visor.position.set(0, headCenterY + headR * 0.55, a.hatStyle === 'back_cap' ? -headR * 0.62 : headR * 0.62);
    if (a.hatStyle === 'back_cap') visor.rotation.y = Math.PI;
    addOutlineMesh(visor, outlineThin * 0.8, outlineMat);
    headPivot.add(visor);
  } else if (a.hatStyle === 'helmet' || a.hatStyle === 'antenna') {
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(headR * 0.96, 0.035, 10, 24, Math.PI),
      accentMat
    );
    band.position.set(0, headCenterY + headR * 0.28, 0.02);
    addOutlineMesh(band, outlineThin * 0.75, outlineMat);
    headPivot.add(band);
    if (a.hatStyle === 'antenna') {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.24, 8), accentMat);
      stem.position.set(0, headCenterY + headR * 1.24, 0);
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.052, 12, 10),
        makeToonMat('#38bdf8', { emissive: '#38bdf8', emissiveIntensity: 0.75 })
      );
      orb.position.set(0, headCenterY + headR * 1.38, 0);
      headPivot.add(stem, orb);
    }
  }

  // ==================== 3. 腕（ベルスリーブ＋丸みのある可愛い手） ====================
  const armLen = 0.46 * a.limbLength;
  const shoulderY = hipY + torsoH - 0.07;
  const shoulderX = torsoW * 0.54 + 0.04;

  const buildArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * shoulderX, shoulderY, 0);

    // ふわっと広がるベルスリーブ
    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.095, armLen * 0.72, 14),
      shirtMat
    );
    sleeve.position.y = -armLen * 0.36;
    addOutlineMesh(sleeve, outlineThin, outlineMat);
    pivot.add(sleeve);

    // 袖口のゴールド／アクセントカフス
    const cuff = new THREE.Mesh(
      new THREE.TorusGeometry(0.092, 0.022, 8, 16),
      accentMat
    );
    cuff.rotation.x = Math.PI * 0.5;
    cuff.position.y = -armLen * 0.7;
    addOutlineMesh(cuff, outlineThin * 0.7, outlineMat);
    pivot.add(cuff);

    // 前腕〜可愛らしい手
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 12), skinMat);
    hand.scale.set(0.88, 1.05, 0.78);
    hand.position.y = -armLen * 0.84;
    addOutlineMesh(hand, outlineThin * 0.8, outlineMat);
    pivot.add(hand);

    // さりげない親指
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.024, 4, 6), skinMat);
    thumb.position.set(-side * 0.042, -armLen * 0.82, 0.025);
    thumb.rotation.z = side * 0.55;
    pivot.add(thumb);

    // 自然に少し外に開いたちび立ち姿
    pivot.rotation.z = -side * 0.16;
    bodyGroup.add(pivot);
    return pivot;
  };

  const leftArmPivot = buildArm(-1);
  const rightArmPivot = buildArm(1);

  // ==================== 4. 脚（華奢なアニメ脚＋飾りカフス付きブーツ） ====================
  const legSpread = torsoW * 0.28;
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * legSpread, hipY, 0);

    // 太もも〜ニーハイ部
    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.052, legLen * 0.52, 14),
      skinMat
    );
    thigh.position.y = -legLen * 0.26;
    addOutlineMesh(thigh, outlineThin, outlineMat);
    pivot.add(thigh);

    // ブーツ本体
    const bootShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.046, legLen * 0.42, 14),
      shoeMat
    );
    bootShaft.position.y = -legLen * 0.72;
    addOutlineMesh(bootShaft, outlineThin, outlineMat);
    pivot.add(bootShaft);

    // ブーツ折り返しアクセントカフス
    const bootCuff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.076, 0.058, 0.085, 14),
      accentMat
    );
    bootCuff.position.y = -legLen * 0.52;
    addOutlineMesh(bootCuff, outlineThin * 0.8, outlineMat);
    pivot.add(bootCuff);

    // 可愛らしいブーツのつま先
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 10), shoeMat);
    foot.scale.set(0.86, 0.72, 1.38);
    foot.position.set(0, -legLen + 0.045, 0.036);
    addOutlineMesh(foot, outlineThin * 0.85, outlineMat);
    pivot.add(foot);

    bodyGroup.add(pivot);
    return pivot;
  };

  const leftLegPivot = buildLeg(-1);
  const rightLegPivot = buildLeg(1);

  // ==================== 5. 装備（星空リボンマント／翼／剣／盾／バックパック） ====================
  let capePivot: THREE.Group | undefined;
  let leftWingPivot: THREE.Group | undefined;
  let rightWingPivot: THREE.Group | undefined;

  if (a.accessory === 'cape' || a.accessory === 'hero_cape_sword' || a.accessory === 'royal_scarf') {
    capePivot = new THREE.Group();
    capePivot.position.set(0, hipY + torsoH - 0.04, -torsoW * 0.36);

    if (a.accessory === 'royal_scarf') {
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(torsoW * 0.38, 0.068, 10, 18),
        accentMat
      );
      collar.rotation.x = Math.PI * 0.5;
      collar.position.set(0, hipY + torsoH - 0.02, 0);
      addOutlineMesh(collar, outlineThin * 0.7, outlineMat);
      bodyGroup.add(collar);
      for (const side of [-1, 1] as const) {
        const tail = new THREE.Mesh(
          new THREE.PlaneGeometry(0.16, 0.68, 2, 6),
          makeToonMat(a.accentColor, { side: THREE.DoubleSide })
        );
        tail.position.set(side * 0.14, -0.34, -0.04);
        tail.rotation.z = side * 0.2;
        capePivot.add(tail);
      }
      bodyGroup.add(capePivot);
    } else {
      const capeTex = createStarryCapeTexture(a.accentColor);
      if (capeTex) textures.push(capeTex);

      const capeMat = makeToonMat('#ffffff', {
        map: capeTex,
        side: THREE.DoubleSide,
      });

      const ribbonSpecs = [
        { xOff: -0.14, rotZ: -0.24, len: 0.74, w: 0.22 },
        { xOff: 0.0, rotZ: 0.0, len: 0.84, w: 0.26 },
        { xOff: 0.14, rotZ: 0.24, len: 0.74, w: 0.22 },
      ];
      for (const spec of ribbonSpecs) {
        const geo = new THREE.PlaneGeometry(spec.w, spec.len, 4, 10);
        const pos = geo.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          const py = pos.getY(i);
          const t = 0.5 - py / spec.len;
          const px = pos.getX(i);
          const widthProfile = Math.sin(Math.min(1, t * 0.92 + 0.08) * Math.PI) * 0.9 + (1 - t) * 0.35;
          const curveZ = -Math.sin(t * Math.PI * 0.85) * 0.14 - t * 0.16;
          pos.setXYZ(i, px * widthProfile, py, curveZ);
        }
        pos.needsUpdate = true;
        geo.computeVertexNormals();

        const ribbon = new THREE.Mesh(geo, capeMat);
        ribbon.position.set(spec.xOff, -spec.len * 0.48, -0.02);
        ribbon.rotation.z = spec.rotZ;
        capePivot.add(ribbon);
      }
      bodyGroup.add(capePivot);
    }
  }
  if (a.accessory === 'wings') {
    const wingMat = makeToonMat(a.accentColor, {
      emissive: a.accentColor,
      emissiveIntensity: 0.24,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    const makeWing = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.08, hipY + torsoH * 0.68, -torsoW * 0.44);
      const upper = new THREE.Mesh(new THREE.CircleGeometry(0.32, 16), wingMat);
      upper.scale.set(1.45, 0.78, 1);
      upper.position.set(side * 0.34, 0.14, -0.04);
      upper.rotation.y = -side * 0.32;
      upper.rotation.z = side * 0.28;
      const lower = new THREE.Mesh(new THREE.CircleGeometry(0.2, 14), wingMat);
      lower.scale.set(1.25, 0.72, 1);
      lower.position.set(side * 0.24, -0.14, -0.04);
      lower.rotation.y = -side * 0.28;
      lower.rotation.z = -side * 0.24;
      pivot.add(upper, lower);
      bodyGroup.add(pivot);
      return pivot;
    };
    leftWingPivot = makeWing(-1);
    rightWingPivot = makeWing(1);
  } else if (a.accessory === 'sword' || a.accessory === 'sword_shield' || a.accessory === 'hero_cape_sword') {
    const swordGroup = new THREE.Group();
    const blade = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.72, 4),
      makeToonMat('#e0f2fe', { emissive: '#38bdf8', emissiveIntensity: 0.3 })
    );
    blade.scale.set(1, 1, 0.32);
    blade.position.y = 0.42;
    addOutlineMesh(blade, outlineThin * 0.7, outlineMat);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.06), accentMat);
    guard.position.y = 0.08;
    addOutlineMesh(guard, outlineThin * 0.6, outlineMat);
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.16, 8), scarfMat);
    swordGroup.add(blade, guard, hilt);
    swordGroup.position.set(0, -armLen * 0.86, 0.06);
    swordGroup.rotation.x = Math.PI * 0.42;
    rightArmPivot.add(swordGroup);

    if (a.accessory === 'sword_shield' || a.accessory === 'hero_cape_sword') {
      const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.04, 6), accentMat);
      shield.rotation.x = Math.PI * 0.5;
      shield.position.set(-0.08, -armLen * 0.72, 0.08);
      addOutlineMesh(shield, outlineThin * 0.7, outlineMat);
      leftArmPivot.add(shield);
    }
  } else if (a.accessory === 'backpack') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.14), accentMat);
    pack.position.set(0, hipY + torsoH * 0.56, -torsoW * 0.56);
    addOutlineMesh(pack, outlineThin, outlineMat);
    bodyGroup.add(pack);
  }

  // シャドウ設定と全体高さの正規化（足元 y = -targetHeight / 2）
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !obj.userData.isToonOutline) {
      obj.castShadow = castShadow;
      obj.receiveShadow = receiveShadow;
      if (entityId) obj.userData.entityId = entityId;
    } else if (obj instanceof THREE.Mesh && entityId) {
      obj.userData.entityId = entityId;
    }
  });

  const rawHeight = hipY + torsoH + 0.11 + headR * 1.95;
  const scaleFactor = targetHeight / Math.max(0.5, rawHeight);
  bodyGroup.scale.setScalar(scaleFactor);
  const baseBodyY = -targetHeight * 0.5;
  bodyGroup.position.y = baseBodyY;

  return {
    root,
    bodyGroup,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    capePivot,
    leftWingPivot,
    rightWingPivot,
    baseBodyY,
    textures,
  };
}
