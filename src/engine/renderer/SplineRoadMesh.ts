import * as THREE from 'three';
import type { SplineRoadConfig } from '../core/Entity';
import { SplinePath, type SplineSample } from '../core/Path';

export interface SplineRoadRig {
  group: THREE.Group;
  textures: THREE.Texture[];
}

export function getSplineRoadSignature(cfg?: SplineRoadConfig): string {
  if (!cfg) return '';
  const pts = cfg.controlPoints
    .map(
      (p) =>
        `${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)},${(p.bankDeg ?? 0).toFixed(1)},${p.meta?.antiGravity ? 1 : 0}`
    )
    .join(';');
  return [
    pts,
    cfg.closed ?? true,
    cfg.segments ?? 220,
    cfg.roadWidth ?? 19,
    cfg.curbWidth ?? 1.25,
    cfg.shoulderWidth ?? 2.5,
    cfg.thickness ?? 0.9,
    cfg.asphaltColor ?? '#334155',
    cfg.curbColorA ?? '#ef4444',
    cfg.curbColorB ?? '#f8fafc',
    cfg.shoulderColor ?? '#4ade80',
    cfg.railHeight ?? 0.9,
    cfg.railColor ?? '#38bdf8',
    cfg.guardrailStyle ?? 'none',
  ].join('|');
}

function createRoadSurfaceTexture(
  asphaltColor: string,
  curbColorA: string,
  curbColorB: string,
  shoulderColor: string
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // 1) 路肩（爽やかな海岸グラス／砂混じりの草帯）
  ctx.fillStyle = shoulderColor;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.fillRect(0, 0, size * 0.045, size);
  ctx.fillRect(size * 0.955, 0, size * 0.045, size);

  // 2) アスファルト路面（0.15〜0.85）
  const roadL = size * 0.15;
  const roadW = size * 0.7;
  ctx.fillStyle = asphaltColor;
  ctx.fillRect(roadL, 0, roadW, size);

  // 走行レーンのタイヤ痕・艶の濃淡（立体感・スピード感向上）
  ctx.fillStyle = 'rgba(15,23,42,0.18)';
  ctx.fillRect(size * 0.25, 0, size * 0.11, size);
  ctx.fillRect(size * 0.64, 0, size * 0.11, size);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.fillRect(size * 0.41, 0, size * 0.18, size);

  // アスファルト微細ノイズ（決定論的疑似乱数で再現性あり）
  let seed = 1337;
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 11000; i++) {
    const nx = roadL + rand() * roadW;
    const ny = rand() * size;
    const alpha = 0.035 + rand() * 0.07;
    ctx.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
    ctx.fillRect(nx, ny, 2.5, 2.5);
  }

  // 路肩にも自然な草粒テクスチャ
  for (let i = 0; i < 2400; i++) {
    const isLeft = rand() > 0.5;
    const nx = isLeft ? rand() * (size * 0.09) : size * 0.91 + rand() * (size * 0.09);
    const ny = rand() * size;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(20,83,45,0.14)';
    ctx.fillRect(nx, ny, 3, 5);
  }

  // 3) 縁石（赤白交互カーブストーン: 0.09〜0.15, 0.85〜0.91）
  const curbL = size * 0.09;
  const curbR = size * 0.85;
  const curbW = size * 0.06;
  const stripes = 8;
  const stripeH = size / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? curbColorA : curbColorB;
    ctx.fillRect(curbL, i * stripeH, curbW, stripeH + 1);
    ctx.fillRect(curbR, i * stripeH, curbW, stripeH + 1);
    // 各ブロックの境界線（立体レンガ感）
    ctx.fillStyle = 'rgba(15,23,42,0.18)';
    ctx.fillRect(curbL, i * stripeH, curbW, 3);
    ctx.fillRect(curbR, i * stripeH, curbW, 3);
  }
  // 縁石の境目に細い影＆ハイライト
  ctx.fillStyle = 'rgba(15,23,42,0.28)';
  ctx.fillRect(curbL, 0, 5, size);
  ctx.fillRect(curbR + curbW - 5, 0, 5, size);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(curbL + curbW - 4, 0, 4, size);
  ctx.fillRect(curbR, 0, 4, size);

  // 4) 路肩白線（0.15〜0.168, 0.832〜0.85）
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(size * 0.15, 0, size * 0.017, size);
  ctx.fillRect(size * 0.833, 0, size * 0.017, size);

  // 5) 中央の白破線（0.492〜0.508）
  const dashCount = 4;
  const cellH = size / dashCount;
  for (let i = 0; i < dashCount; i++) {
    ctx.fillRect(size * 0.491, i * cellH + cellH * 0.16, size * 0.018, cellH * 0.56);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildWoodenFenceRun(
  run: SplineSample[],
  side: -1 | 1,
  lateralDist: number,
  railMat: THREE.Material,
  postMat: THREE.Material
): THREE.Group {
  const fenceGroup = new THREE.Group();
  const buildBeam = (yLow: number, yHigh: number): THREE.Mesh => {
    const pos: number[] = [];
    const norm: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i < run.length; i++) {
      const s = run[i];
      const bx = s.x + s.rx * (side * lateralDist);
      const by = s.y + s.ry * (side * lateralDist);
      const bz = s.z + s.rz * (side * lateralDist);
      pos.push(
        bx + s.ux * yLow, by + s.uy * yLow, bz + s.uz * yLow,
        bx + s.ux * yHigh, by + s.uy * yHigh, bz + s.uz * yHigh
      );
      norm.push(-side * s.rx, -side * s.ry, -side * s.rz, -side * s.rx, -side * s.ry, -side * s.rz);
      if (i < run.length - 1) {
        const a = i * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    geo.setIndex(idx);
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, railMat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // Lower & upper wooden guardrails
  fenceGroup.add(buildBeam(0.32, 0.56));
  fenceGroup.add(buildBeam(0.76, 1.02));

  // Instanced timber posts along the wooden fence run
  const postIndices: number[] = [];
  let lastS = -999;
  for (let i = 0; i < run.length; i++) {
    if (i === 0 || i === run.length - 1 || run[i].s - lastS >= 5.2) {
      postIndices.push(i);
      lastS = run[i].s;
    }
  }
  if (postIndices.length > 0) {
    const postGeo = new THREE.BoxGeometry(0.24, 1.24, 0.24);
    const posts = new THREE.InstancedMesh(postGeo, postMat, postIndices.length);
    const dummy = new THREE.Object3D();
    const basisMat = new THREE.Matrix4();
    const vR = new THREE.Vector3();
    const vU = new THREE.Vector3();
    const vF = new THREE.Vector3();
    for (let pi = 0; pi < postIndices.length; pi++) {
      const s = run[postIndices[pi]];
      const outShift = side * (lateralDist + 0.12);
      dummy.position.set(
        s.x + s.rx * outShift + s.ux * 0.58,
        s.y + s.ry * outShift + s.uy * 0.58,
        s.z + s.rz * outShift + s.uz * 0.58
      );
      vR.set(s.rx, s.ry, s.rz).normalize();
      vU.set(s.ux, s.uy, s.uz).normalize();
      vF.set(-s.tx, -s.ty, -s.tz).normalize();
      basisMat.makeBasis(vR, vU, vF);
      dummy.quaternion.setFromRotationMatrix(basisMat);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      posts.setMatrixAt(pi, dummy.matrix);
    }
    posts.instanceMatrix.needsUpdate = true;
    posts.computeBoundingSphere();
    posts.castShadow = true;
    posts.receiveShadow = true;
    fenceGroup.add(posts);
  }
  return fenceGroup;
}

function buildRailStripMesh(
  run: SplineSample[],
  side: -1 | 1,
  lateralDist: number,
  railHeight: number,
  material: THREE.Material
): THREE.Mesh {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < run.length; i++) {
    const s = run[i];
    const bx = s.x + s.rx * (side * lateralDist);
    const by = s.y + s.ry * (side * lateralDist);
    const bz = s.z + s.rz * (side * lateralDist);

    const tx = bx + s.ux * railHeight;
    const ty = by + s.uy * railHeight;
    const tz = bz + s.uz * railHeight;

    positions.push(bx, by, bz, tx, ty, tz);
    normals.push(side * s.rx, side * s.ry, side * s.rz);
    normals.push(side * s.rx, side * s.ry, side * s.rz);

    if (i < run.length - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

export function buildSplineRoadMesh(
  config: SplineRoadConfig,
  options: { entityId?: string; receiveShadow?: boolean } = {}
): SplineRoadRig {
  const closed = config.closed ?? true;
  const segments = Math.max(16, config.segments ?? 220);
  const roadWidth = Math.max(2, config.roadWidth ?? 19);
  const curbWidth = Math.max(0, config.curbWidth ?? 1.25);
  const shoulderWidth = Math.max(0, config.shoulderWidth ?? 2.5);
  const thickness = Math.max(0.15, config.thickness ?? 0.9);
  const asphaltColor = config.asphaltColor ?? '#334155';
  const curbColorA = config.curbColorA ?? '#ef4444';
  const curbColorB = config.curbColorB ?? '#f8fafc';
  const shoulderColor = config.shoulderColor ?? '#4ade80';
  const railHeight = config.railHeight ?? 0.9;
  const railColor = config.railColor ?? '#38bdf8';

  const group = new THREE.Group();
  if (options.entityId) group.userData.entityId = options.entityId;
  const textures: THREE.Texture[] = [];

  const path = new SplinePath(config.controlPoints, { closed, segments });
  const baseSamples = path.samples;
  if (baseSamples.length < 2) {
    return { group, textures };
  }

  // クローズドコースは終端サンプルとして始点を重複させ、UV の V 値を totalLength まで滑らかにつなぐ
  const ringSamples: Array<{ smp: SplineSample; sVal: number }> = baseSamples.map((smp) => ({
    smp,
    sVal: smp.s,
  }));
  if (closed) {
    ringSamples.push({ smp: baseSamples[0], sVal: path.totalLength });
  }

  const totalHalf = roadWidth * 0.5 + curbWidth + shoulderWidth;
  const topOffset = 0.0;
  const repeatLen = 14.0;

  // 1) 上面ロードリボンメッシュ
  const topPos: number[] = [];
  const topNorm: number[] = [];
  const topUv: number[] = [];
  const topIdx: number[] = [];

  // 2) 側面＆底面コンクリートデッキメッシュ
  const deckPos: number[] = [];
  const deckNorm: number[] = [];
  const deckIdx: number[] = [];

  for (let i = 0; i < ringSamples.length; i++) {
    const { smp, sVal } = ringSamples[i];
    const v = sVal / repeatLen;

    const lx = smp.x - smp.rx * totalHalf + smp.ux * topOffset;
    const ly = smp.y - smp.ry * totalHalf + smp.uy * topOffset;
    const lz = smp.z - smp.rz * totalHalf + smp.uz * topOffset;

    const rx = smp.x + smp.rx * totalHalf + smp.ux * topOffset;
    const ry = smp.y + smp.ry * totalHalf + smp.uy * topOffset;
    const rz = smp.z + smp.rz * totalHalf + smp.uz * topOffset;

    topPos.push(lx, ly, lz, rx, ry, rz);
    topNorm.push(smp.ux, smp.uy, smp.uz, smp.ux, smp.uy, smp.uz);
    topUv.push(0, v, 1, v);

    if (i < ringSamples.length - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      topIdx.push(a, b, c, b, d, c);
    }

    const blx = lx - smp.ux * thickness;
    const bly = ly - smp.uy * thickness;
    const blz = lz - smp.uz * thickness;

    const brx = rx - smp.ux * thickness;
    const bry = ry - smp.uy * thickness;
    const brz = rz - smp.uz * thickness;

    // 8 vertices per ring for sharp flat-shaded deck sides & bottom:
    // 0: left top, 1: left bottom, 2: right top, 3: right bottom, 4: bot left, 5: bot right
    deckPos.push(
      lx, ly, lz,
      blx, bly, blz,
      rx, ry, rz,
      brx, bry, brz,
      blx, bly, blz,
      brx, bry, brz
    );
    deckNorm.push(
      -smp.rx, -smp.ry, -smp.rz,
      -smp.rx, -smp.ry, -smp.rz,
      smp.rx, smp.ry, smp.rz,
      smp.rx, smp.ry, smp.rz,
      -smp.ux, -smp.uy, -smp.uz,
      -smp.ux, -smp.uy, -smp.uz
    );

    if (i < ringSamples.length - 1) {
      const o = i * 6;
      const n = o + 6;
      // Left wall
      deckIdx.push(o + 0, n + 0, o + 1, n + 0, n + 1, o + 1);
      // Right wall
      deckIdx.push(o + 2, o + 3, n + 2, o + 3, n + 3, n + 2);
      // Bottom cap
      deckIdx.push(o + 4, n + 4, o + 5, o + 5, n + 4, n + 5);
    }
  }

  const topGeo = new THREE.BufferGeometry();
  topGeo.setAttribute('position', new THREE.Float32BufferAttribute(topPos, 3));
  topGeo.setAttribute('normal', new THREE.Float32BufferAttribute(topNorm, 3));
  topGeo.setAttribute('uv', new THREE.Float32BufferAttribute(topUv, 2));
  topGeo.setIndex(topIdx);
  topGeo.computeBoundingSphere();

  const roadTex = createRoadSurfaceTexture(asphaltColor, curbColorA, curbColorB, shoulderColor);
  if (roadTex) textures.push(roadTex);

  const topMat = new THREE.MeshStandardMaterial({
    color: roadTex ? '#ffffff' : asphaltColor,
    ...(roadTex ? { map: roadTex } : {}),
    roughness: 0.78,
    metalness: 0.05,
  });
  const topMesh = new THREE.Mesh(topGeo, topMat);
  topMesh.receiveShadow = options.receiveShadow ?? true;
  topMesh.castShadow = false;
  topMesh.name = 'SplineRoadSurface';
  group.add(topMesh);

  const deckGeo = new THREE.BufferGeometry();
  deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(deckPos, 3));
  deckGeo.setAttribute('normal', new THREE.Float32BufferAttribute(deckNorm, 3));
  deckGeo.setIndex(deckIdx);
  deckGeo.computeBoundingSphere();

  const deckMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.85,
    metalness: 0.08,
  });
  const deckMesh = new THREE.Mesh(deckGeo, deckMat);
  deckMesh.receiveShadow = options.receiveShadow ?? true;
  deckMesh.castShadow = true;
  deckMesh.name = 'SplineRoadDeck';
  group.add(deckMesh);

  // 3) 連続反重力ガイドレール（meta.antiGravity 区間のみ）
  const railMat = new THREE.MeshStandardMaterial({
    color: railColor,
    emissive: railColor,
    emissiveIntensity: 1.4,
    roughness: 0.25,
    metalness: 0.4,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.88,
  });
  const railLateral = roadWidth * 0.5 + 0.35;
  let currentRun: SplineSample[] = [];
  const flushRun = (): void => {
    if (currentRun.length >= 2) {
      group.add(buildRailStripMesh(currentRun, -1, railLateral, railHeight, railMat));
      group.add(buildRailStripMesh(currentRun, 1, railLateral, railHeight, railMat));
    }
    currentRun = [];
  };
  for (const { smp } of ringSamples) {
    if (smp.meta?.antiGravity) {
      currentRun.push(smp);
    } else {
      flushRun();
    }
  }
  flushRun();

  // 4) 通常区間の木製海岸ガードレール（guardrailStyle === 'wood' 時）
  if (config.guardrailStyle === 'wood') {
    const woodRailMat = new THREE.MeshStandardMaterial({
      color: '#b47b47',
      roughness: 0.86,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const woodPostMat = new THREE.MeshStandardMaterial({
      color: '#7c4d28',
      roughness: 0.9,
      metalness: 0.04,
    });
    const fenceLateral = totalHalf - 0.15;
    let woodRun: SplineSample[] = [];
    const flushWoodRun = (): void => {
      if (woodRun.length >= 2) {
        group.add(buildWoodenFenceRun(woodRun, -1, fenceLateral, woodRailMat, woodPostMat));
        group.add(buildWoodenFenceRun(woodRun, 1, fenceLateral, woodRailMat, woodPostMat));
      }
      woodRun = [];
    };
    for (const { smp } of ringSamples) {
      if (!smp.meta?.antiGravity) {
        woodRun.push(smp);
      } else {
        flushWoodRun();
      }
    }
    flushWoodRun();
  }

  if (options.entityId) {
    group.traverse((child) => {
      child.userData.entityId = options.entityId;
    });
  }

  return { group, textures };
}

export function disposeSplineRoadRig(rig: SplineRoadRig): void {
  for (const tex of rig.textures) {
    tex.dispose();
  }
  rig.textures.length = 0;
}
