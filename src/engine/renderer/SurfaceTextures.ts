import * as THREE from 'three';
import type { Entity } from '../core/Entity';

export type SurfaceKind =
  | 'grass'
  | 'sand'
  | 'rock'
  | 'wood'
  | 'asphalt'
  | 'snow'
  | 'cobble'
  | 'marble'
  | 'metal';

export interface SurfaceTexturePair {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  normalScale: THREE.Vector2;
  bumpScale: number;
  roughnessBoost: number;
}

const SURFACE_TILE_SIZE: Record<SurfaceKind, number> = {
  grass: 7,
  sand: 8,
  rock: 5,
  wood: 4,
  asphalt: 6,
  snow: 9,
  cobble: 4,
  marble: 5,
  metal: 3.5,
};

const SURFACE_META: Record<
  SurfaceKind,
  { bumpScale: number; normalStrength: number; roughnessBoost: number }
> = {
  grass: { bumpScale: 0.08, normalStrength: 0.72, roughnessBoost: 0.06 },
  sand: { bumpScale: 0.07, normalStrength: 0.65, roughnessBoost: 0.05 },
  rock: { bumpScale: 0.14, normalStrength: 1.05, roughnessBoost: 0.06 },
  wood: { bumpScale: 0.09, normalStrength: 0.8, roughnessBoost: 0.02 },
  asphalt: { bumpScale: 0.08, normalStrength: 0.78, roughnessBoost: 0.04 },
  snow: { bumpScale: 0.05, normalStrength: 0.48, roughnessBoost: 0.0 },
  cobble: { bumpScale: 0.15, normalStrength: 1.15, roughnessBoost: 0.04 },
  marble: { bumpScale: 0.04, normalStrength: 0.36, roughnessBoost: -0.14 },
  metal: { bumpScale: 0.06, normalStrength: 0.52, roughnessBoost: -0.18 },
};

const REPEAT_BUCKETS = [1, 2, 4, 8, 16, 32] as const;

function snapRepeatBucket(raw: number): number {
  const safe = Math.max(1, raw);
  for (const b of REPEAT_BUCKETS) {
    if (safe <= b * 1.35) return b;
  }
  return 32;
}

export function computeTileRepeat(
  kind: SurfaceKind,
  width: number,
  depth: number
): { rx: number; ry: number } {
  const tile = SURFACE_TILE_SIZE[kind];
  return {
    rx: snapRepeatBucket(Math.max(0.5, width) / tile),
    ry: snapRepeatBucket(Math.max(0.5, depth) / tile),
  };
}

const _color = new THREE.Color();
const _hsl = { h: 0, s: 0, l: 0 };
const SURFACE_TAGS = new Set([
  'terrain',
  'ground',
  'nature',
  'building',
  'road',
  'prop',
  'platform',
  'obstacle',
  'wall',
]);

export function detectSurfaceKind(entity: Entity): SurfaceKind | null {
  const r = entity.renderable;
  if (
    r.type !== 'box3d' &&
    r.type !== 'cylinder3d' &&
    r.type !== 'sphere3d' &&
    r.type !== 'cone3d'
  ) {
    return null;
  }
  if (r.blockPreset || r.textureUrl) return null;
  if ((r.opacity ?? 1) < 0.95) return null;
  if ((r.emissiveIntensity ?? 0) > 0.35) return null;

  const tag = entity.tag.trim().toLowerCase();
  if (tag === 'water' || !SURFACE_TAGS.has(tag)) return null;

  const name = entity.name.toLowerCase();

  if (/(snow|peak|cap)/.test(name)) return 'snow';
  if (/(metal|steel|iron|armor|blade|sword|pipe|mech|robot|panel)/.test(name)) return 'metal';
  if (/(marble|temple|pillar|cathedral|column|sanctuary|shrine|statue)/.test(name)) return 'marble';
  if (/(cobble|path|walkway|courtyard|plaza|pave|brick|castle|fortress|gate)/.test(name)) return 'cobble';
  if (/(sand|dune|desert)/.test(name)) return 'sand';
  if (/(rock|boulder|stone|bed|cliff|mountain|wall)/.test(name)) return 'rock';
  if (/(wood|pier|bridge|trunk|log|post|gazebo|rail|fence|palm|house|roof|plank)/.test(name)) return 'wood';
  if (tag === 'road' || /(road|avenue|street|asphalt|city ground)/.test(name)) return 'asphalt';

  // メタリック指定が高いエンティティは金属テクスチャを適用
  if ((r.metalness ?? 0) >= 0.55) return 'metal';

  // 色相・明度によるフォールバック判定
  try {
    _color.set(r.color || '#ffffff');
    _color.getHSL(_hsl);
  } catch {
    return null;
  }

  // 白っぽい（雪 / 大理石）
  if (_hsl.l >= 0.86 && _hsl.s < 0.25) return tag === 'building' ? 'marble' : 'snow';
  // 緑系（草原・木葉）
  if (_hsl.h >= 0.19 && _hsl.h <= 0.44 && _hsl.s >= 0.2) return 'grass';
  // 黄・砂系
  if (_hsl.h >= 0.08 && _hsl.h < 0.19 && _hsl.s >= 0.35 && _hsl.l >= 0.4) return 'sand';
  // 茶系（木・土）
  if (_hsl.h >= 0.04 && _hsl.h < 0.12 && _hsl.l < 0.42 && _hsl.s >= 0.22) return 'wood';
  // 暗灰系（アスファルト / 岩）
  if (_hsl.s < 0.22 && _hsl.l >= 0.08 && _hsl.l <= 0.6) {
    return tag === 'road' || _hsl.l < 0.25 ? 'asphalt' : 'rock';
  }

  return null;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function drawWrappedCircle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  size: number,
  fill: string
): void {
  ctx.fillStyle = fill;
  for (const ox of [-size, 0, size]) {
    for (const oy of [-size, 0, size]) {
      if (x + ox + r < 0 || x + ox - r > size || y + oy + r < 0 || y + oy - r > size) continue;
      ctx.beginPath();
      ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawWrappedRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  size: number,
  fill: string,
  stroke?: string,
  lineWidth = 2
): void {
  for (const ox of [-size, 0, size]) {
    for (const oy of [-size, 0, size]) {
      const rx = x + ox;
      const ry = y + oy;
      if (rx + w < 0 || rx > size || ry + h < 0 || ry > size) continue;
      ctx.beginPath();
      ctx.roundRect(rx, ry, w, h, radius);
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
      }
    }
  }
}

/**
 * 高さマップ（bumpCanvas）から Sobel フィルタで滑らかなタンジェント空間ノーマルマップと、
 * 凹部をマット・凸部をわずかに艶やかにするラフネスマップを同時生成する。
 */
function buildNormalAndRoughnessFromHeight(
  bumpCanvas: HTMLCanvasElement,
  strength: number,
  roughBase: number,
  roughContrast: number
): { normalCanvas: HTMLCanvasElement; roughCanvas: HTMLCanvasElement } {
  const size = bumpCanvas.width;
  const bCtx = bumpCanvas.getContext('2d')!;
  const src = bCtx.getImageData(0, 0, size, size).data;

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const nCtx = normalCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);
  const nData = nImg.data;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);
  const rData = rImg.data;

  const sampleH = (x: number, y: number): number => {
    const wx = (x + size) % size;
    const wy = (y + size) % size;
    return src[(wy * size + wx) * 4] / 255;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sampleH(x - 1, y - 1);
      const t = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y);
      const c = sampleH(x, y);
      const r = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      // Sobel gradients
      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dZ = 1.0;
      const invLen = 1 / Math.hypot(dX, dY, dZ);

      const idx = (y * size + x) * 4;
      nData[idx] = Math.round((-dX * invLen * 0.5 + 0.5) * 255);
      nData[idx + 1] = Math.round((-dY * invLen * 0.5 + 0.5) * 255);
      nData[idx + 2] = Math.round((dZ * invLen * 0.5 + 0.5) * 255);
      nData[idx + 3] = 255;

      // Higher surfaces slightly smoother (catch rim/sun light), crevices rougher (matte)
      const roughVal = Math.max(
        0.18,
        Math.min(1.0, roughBase + (0.5 - c) * roughContrast)
      );
      const rv = Math.round(roughVal * 255);
      rData[idx] = rv;
      rData[idx + 1] = rv;
      rData[idx + 2] = rv;
      rData[idx + 3] = 255;
    }
  }

  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  return { normalCanvas, roughCanvas };
}

function buildSurfaceCanvases(kind: SurfaceKind): {
  colorCanvas: HTMLCanvasElement;
  bumpCanvas: HTMLCanvasElement;
  normalCanvas: HTMLCanvasElement;
  roughCanvas: HTMLCanvasElement;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const seedMap: Record<SurfaceKind, number> = {
    grass: 101,
    sand: 202,
    rock: 303,
    wood: 404,
    asphalt: 505,
    snow: 606,
    cobble: 707,
    marble: 808,
    metal: 909,
  };
  const rng = seededRand(seedMap[kind]);

  // 乗算マップの中心明度を明るめ（~0.92）に保ち、元のエンティティ色を暗く潰さない
  cCtx.fillStyle = '#efefef';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  let normalSobelStrength: number;
  let roughBase: number;
  let roughContrast: number;

  if (kind === 'grass') {
    normalSobelStrength = 2.0;
    roughBase = 0.9;
    roughContrast = 0.25;
    for (let i = 0; i < 85; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = 20 + rng() * 48;
      const v = Math.floor(218 + rng() * 34);
      drawWrappedCircle(cCtx, x, y, r, size, `rgba(${v - 8}, ${v + 5}, ${v - 12}, 0.24)`);
      const bv = Math.floor(100 + rng() * 55);
      drawWrappedCircle(bCtx, x, y, r, size, `rgba(${bv}, ${bv}, ${bv}, 0.28)`);
    }
    for (let i = 0; i < 1600; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const w = 1.6 + rng() * 2.8;
      const h = 6 + rng() * 12;
      const shade = rng() > 0.48 ? 'rgba(255,255,235,0.25)' : 'rgba(145,175,138,0.28)';
      cCtx.fillStyle = shade;
      cCtx.fillRect(x, y, w, h);
      const bv = rng() > 0.48 ? 'rgba(225,225,225,0.42)' : 'rgba(58,58,58,0.36)';
      bCtx.fillStyle = bv;
      bCtx.fillRect(x, y, w, h);
    }
  } else if (kind === 'sand') {
    normalSobelStrength = 1.8;
    roughBase = 0.88;
    roughContrast = 0.22;
    for (let y = 0; y < size; y += 2) {
      const wave =
        Math.sin((y / size) * Math.PI * 12) * 0.7 +
        Math.sin((y / size) * Math.PI * 24 + 0.8) * 0.3;
      const cv = Math.floor(236 + wave * 14);
      cCtx.fillStyle = `rgb(${cv}, ${cv - 2}, ${cv - 8})`;
      cCtx.fillRect(0, y, size, 2);
      const bv = Math.floor(128 + wave * 48);
      bCtx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
      bCtx.fillRect(0, y, size, 2);
    }
    for (let i = 0; i < 2400; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const v = Math.floor(205 + rng() * 50);
      cCtx.fillStyle = `rgba(${v}, ${v - 4}, ${v - 10}, 0.32)`;
      cCtx.fillRect(x, y, 2, 2);
      const bv = Math.floor(80 + rng() * 96);
      bCtx.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.4)`;
      bCtx.fillRect(x, y, 2, 2);
    }
  } else if (kind === 'rock') {
    normalSobelStrength = 3.2;
    roughBase = 0.86;
    roughContrast = 0.42;
    for (let i = 0; i < 160; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = 14 + rng() * 44;
      const v = Math.floor(190 + rng() * 62);
      drawWrappedCircle(cCtx, x, y, r, size, `rgba(${v}, ${v}, ${v}, 0.28)`);
      const bv = Math.floor(55 + rng() * 145);
      drawWrappedCircle(bCtx, x, y, r, size, `rgba(${bv}, ${bv}, ${bv}, 0.36)`);
    }
    cCtx.strokeStyle = 'rgba(110,112,118,0.42)';
    bCtx.strokeStyle = 'rgba(22,22,22,0.68)';
    for (let i = 0; i < 38; i++) {
      let sx = rng() * size;
      let sy = rng() * size;
      cCtx.lineWidth = 1.2 + rng() * 2.2;
      bCtx.lineWidth = cCtx.lineWidth + 0.8;
      cCtx.beginPath();
      bCtx.beginPath();
      cCtx.moveTo(sx, sy);
      bCtx.moveTo(sx, sy);
      for (let seg = 0; seg < 3; seg++) {
        sx += (rng() - 0.5) * 44;
        sy += (rng() - 0.5) * 44;
        cCtx.lineTo(sx, sy);
        bCtx.lineTo(sx, sy);
      }
      cCtx.stroke();
      bCtx.stroke();
    }
  } else if (kind === 'cobble') {
    // Switch 2 / PS4 ファンタジー風石畳・城壁ブロック
    normalSobelStrength = 3.6;
    roughBase = 0.82;
    roughContrast = 0.46;
    cCtx.fillStyle = '#c5c7c2';
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#2a2a2a';
    bCtx.fillRect(0, 0, size, size);

    const rows = 6;
    const cols = 4;
    const cellH = size / rows;
    const cellW = size / cols;
    for (let r = 0; r < rows; r++) {
      const offsetX = (r % 2) * (cellW * 0.5);
      for (let c = 0; c < cols; c++) {
        const jx = (rng() - 0.5) * 8;
        const jy = (rng() - 0.5) * 5;
        const x = (c * cellW + offsetX + jx + size) % size;
        const y = (r * cellH + jy + size) % size;
        const w = cellW - 8 - rng() * 4;
        const h = cellH - 8 - rng() * 4;
        const lum = Math.floor(218 + rng() * 34);
        const warm = Math.floor((rng() - 0.5) * 12);
        const colStr = `rgb(${Math.min(255, lum + warm)}, ${lum}, ${Math.max(180, lum - warm)})`;
        const hVal = Math.floor(175 + rng() * 58);
        const bumpStr = `rgb(${hVal}, ${hVal}, ${hVal})`;
        drawWrappedRoundedRect(cCtx, x + 4, y + 4, w, h, 10, size, colStr, 'rgba(130,136,125,0.45)', 2);
        drawWrappedRoundedRect(bCtx, x + 4, y + 4, w, h, 10, size, bumpStr, 'rgba(65,65,65,0.85)', 3);
      }
    }
    // Fine stone grain & subtle moss/mortar speckling
    for (let i = 0; i < 1400; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const v = Math.floor(185 + rng() * 65);
      cCtx.fillStyle = `rgba(${v}, ${v}, ${v}, 0.2)`;
      cCtx.fillRect(x, y, 2, 2);
    }
  } else if (kind === 'marble') {
    // 神殿・聖域向けの磨き大理石（繊細な脈＋艶やかなラフネス差）
    normalSobelStrength = 1.1;
    roughBase = 0.42;
    roughContrast = 0.32;
    cCtx.fillStyle = '#f6f7f9';
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#a8a8a8';
    bCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 32; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = 30 + rng() * 70;
      drawWrappedCircle(cCtx, x, y, r, size, 'rgba(226, 232, 240, 0.25)');
    }
    // Delicate marble veins
    for (let v = 0; v < 14; v++) {
      let vx = rng() * size;
      let vy = rng() * size;
      cCtx.strokeStyle = 'rgba(180, 190, 205, 0.34)';
      cCtx.lineWidth = 1 + rng() * 2.2;
      bCtx.strokeStyle = 'rgba(120, 120, 120, 0.35)';
      bCtx.lineWidth = 1.5;
      cCtx.beginPath();
      bCtx.beginPath();
      cCtx.moveTo(vx, vy);
      bCtx.moveTo(vx, vy);
      for (let s = 0; s < 6; s++) {
        vx += 24 + rng() * 34;
        vy += (rng() - 0.5) * 38;
        cCtx.lineTo(vx, vy);
        bCtx.lineTo(vx, vy);
      }
      cCtx.stroke();
      bCtx.stroke();
    }
    // Subtle temple tile bevel seams
    cCtx.strokeStyle = 'rgba(165, 175, 190, 0.38)';
    cCtx.lineWidth = 2;
    bCtx.strokeStyle = 'rgba(55, 55, 55, 0.72)';
    bCtx.lineWidth = 3;
    for (let g = 0; g < 2; g++) {
      const p = (g * size) / 2;
      cCtx.beginPath();
      cCtx.moveTo(p, 0);
      cCtx.lineTo(p, size);
      cCtx.moveTo(0, p);
      cCtx.lineTo(size, p);
      cCtx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(p, 0);
      bCtx.lineTo(p, size);
      bCtx.moveTo(0, p);
      bCtx.lineTo(size, p);
      bCtx.stroke();
    }
  } else if (kind === 'metal') {
    // ブラシ加工メタル＋パネル溝
    normalSobelStrength = 1.6;
    roughBase = 0.38;
    roughContrast = 0.28;
    cCtx.fillStyle = '#e6eaf0';
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#989898';
    bCtx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 2) {
      const streak = Math.floor(225 + (rng() - 0.5) * 28);
      cCtx.fillStyle = `rgba(${streak}, ${streak + 2}, ${Math.min(255, streak + 6)}, 0.45)`;
      cCtx.fillRect(0, y, size, 1.5);
      const bv = Math.floor(138 + (rng() - 0.5) * 34);
      bCtx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
      bCtx.fillRect(0, y, size, 1.5);
    }
    // Rivet/panel seams
    cCtx.strokeStyle = 'rgba(130, 140, 155, 0.45)';
    cCtx.lineWidth = 2;
    bCtx.strokeStyle = 'rgba(42, 42, 42, 0.8)';
    bCtx.lineWidth = 3;
    cCtx.strokeRect(4, 4, size - 8, size - 8);
    bCtx.strokeRect(4, 4, size - 8, size - 8);
  } else if (kind === 'wood') {
    normalSobelStrength = 2.4;
    roughBase = 0.78;
    roughContrast = 0.34;
    for (let x = 0; x < size; x += 2) {
      const grain =
        Math.sin((x / size) * Math.PI * 18) * 0.55 +
        Math.sin((x / size) * Math.PI * 48) * 0.3 +
        Math.sin((x / size) * Math.PI * 96) * 0.15;
      const cv = Math.floor(230 + grain * 18);
      cCtx.fillStyle = `rgb(${cv}, ${cv - 3}, ${cv - 8})`;
      cCtx.fillRect(x, 0, 2, size);
      const bv = Math.floor(128 + grain * 42);
      bCtx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
      bCtx.fillRect(x, 0, 2, size);
    }
    for (let i = 0; i < 4; i++) {
      const px = (i * size) / 4;
      cCtx.fillStyle = 'rgba(128,108,92,0.5)';
      cCtx.fillRect(px, 0, 3, size);
      bCtx.fillStyle = 'rgba(24,24,24,0.82)';
      bCtx.fillRect(px, 0, 4, size);
    }
  } else if (kind === 'asphalt') {
    normalSobelStrength = 2.2;
    roughBase = 0.86;
    roughContrast = 0.32;
    cCtx.fillStyle = '#e0e2e6';
    cCtx.fillRect(0, 0, size, size);
    for (let i = 0; i < 3600; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const sz = rng() > 0.75 ? 3 : 1.8;
      const v = Math.floor(182 + rng() * 72);
      cCtx.fillStyle = `rgba(${v}, ${v}, ${v}, 0.42)`;
      cCtx.fillRect(x, y, sz, sz);
      const bv = Math.floor(60 + rng() * 140);
      bCtx.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.52)`;
      bCtx.fillRect(x, y, sz, sz);
    }
  } else {
    // snow
    normalSobelStrength = 1.4;
    roughBase = 0.76;
    roughContrast = 0.28;
    cCtx.fillStyle = '#f8fafc';
    cCtx.fillRect(0, 0, size, size);
    for (let i = 0; i < 75; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = 24 + rng() * 48;
      drawWrappedCircle(
        cCtx,
        x,
        y,
        r,
        size,
        rng() > 0.5 ? 'rgba(255,255,255,0.38)' : 'rgba(218,232,248,0.24)'
      );
      const bv = Math.floor(100 + rng() * 58);
      drawWrappedCircle(bCtx, x, y, r, size, `rgba(${bv}, ${bv}, ${bv}, 0.34)`);
    }
    for (let i = 0; i < 520; i++) {
      const x = rng() * size;
      const y = rng() * size;
      cCtx.fillStyle = 'rgba(255,255,255,0.72)';
      cCtx.fillRect(x, y, 2, 2);
    }
  }

  const { normalCanvas, roughCanvas } = buildNormalAndRoughnessFromHeight(
    bumpCanvas,
    normalSobelStrength,
    roughBase,
    roughContrast
  );

  return { colorCanvas, bumpCanvas, normalCanvas, roughCanvas };
}

export class SurfaceTexturePack {
  private readonly maxAnisotropy: number;
  private readonly baseCanvases = new Map<
    SurfaceKind,
    {
      colorCanvas: HTMLCanvasElement;
      bumpCanvas: HTMLCanvasElement;
      normalCanvas: HTMLCanvasElement;
      roughCanvas: HTMLCanvasElement;
    }
  >();
  private readonly pairCache = new Map<string, SurfaceTexturePair>();

  constructor(maxAnisotropy = 8) {
    this.maxAnisotropy = Math.max(1, Math.min(16, Math.round(maxAnisotropy)));
  }

  getPair(kind: SurfaceKind, rx: number, ry: number): SurfaceTexturePair | null {
    if (typeof document === 'undefined') {
      return null;
    }

    const key = `${kind}:${rx}x${ry}`;
    const cached = this.pairCache.get(key);
    if (cached) return cached;

    let base = this.baseCanvases.get(kind);
    if (!base) {
      base = buildSurfaceCanvases(kind);
      this.baseCanvases.set(kind, base);
    }

    const setupTex = (canvas: HTMLCanvasElement, isColor: boolean): THREE.CanvasTexture => {
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(rx, ry);
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = this.maxAnisotropy;
      if (isColor) {
        tex.colorSpace = THREE.SRGBColorSpace;
      }
      tex.needsUpdate = true;
      return tex;
    };

    const map = setupTex(base.colorCanvas, true);
    const bumpMap = setupTex(base.bumpCanvas, false);
    const normalMap = setupTex(base.normalCanvas, false);
    const roughnessMap = setupTex(base.roughCanvas, false);

    const meta = SURFACE_META[kind];
    const pair: SurfaceTexturePair = {
      map,
      bumpMap,
      normalMap,
      roughnessMap,
      normalScale: new THREE.Vector2(meta.normalStrength, meta.normalStrength),
      bumpScale: meta.bumpScale,
      roughnessBoost: meta.roughnessBoost,
    };
    this.pairCache.set(key, pair);
    return pair;
  }

  dispose(): void {
    for (const pair of this.pairCache.values()) {
      pair.map.dispose();
      pair.bumpMap.dispose();
      pair.normalMap.dispose();
      pair.roughnessMap.dispose();
    }
    this.pairCache.clear();
    this.baseCanvases.clear();
  }
}
