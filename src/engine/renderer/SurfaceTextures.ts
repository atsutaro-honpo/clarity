import * as THREE from 'three';
import type { Entity } from '../core/Entity';

export type SurfaceKind = 'grass' | 'sand' | 'rock' | 'wood' | 'asphalt' | 'snow';

export interface SurfaceTexturePair {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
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
};

const SURFACE_META: Record<SurfaceKind, { bumpScale: number; roughnessBoost: number }> = {
  grass: { bumpScale: 0.08, roughnessBoost: 0.04 },
  sand: { bumpScale: 0.07, roughnessBoost: 0.05 },
  rock: { bumpScale: 0.14, roughnessBoost: 0.06 },
  wood: { bumpScale: 0.09, roughnessBoost: 0.02 },
  asphalt: { bumpScale: 0.08, roughnessBoost: 0.04 },
  snow: { bumpScale: 0.05, roughnessBoost: 0.0 },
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
const SURFACE_TAGS = new Set(['terrain', 'ground', 'nature', 'building', 'road']);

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
  if (/(sand|dune|desert)/.test(name)) return 'sand';
  if (/(rock|boulder|stone|bed|cliff|mountain|wall)/.test(name)) return 'rock';
  if (/(wood|pier|bridge|trunk|log|post|gazebo|rail|fence|palm)/.test(name)) return 'wood';
  if (tag === 'road' || /(road|avenue|street|asphalt|city ground)/.test(name)) return 'asphalt';

  // 色相・明度によるフォールバック判定
  try {
    _color.set(r.color || '#ffffff');
    _color.getHSL(_hsl);
  } catch {
    return null;
  }

  // 白っぽい（雪など）
  if (_hsl.l >= 0.86 && _hsl.s < 0.25) return 'snow';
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

function buildSurfaceCanvases(kind: SurfaceKind): {
  colorCanvas: HTMLCanvasElement;
  bumpCanvas: HTMLCanvasElement;
} {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const rng = seededRand(
    kind === 'grass'
      ? 101
      : kind === 'sand'
        ? 202
        : kind === 'rock'
          ? 303
          : kind === 'wood'
            ? 404
            : kind === 'asphalt'
              ? 505
              : 606
  );

  // 乗算マップの中心明度を明るめ（~0.92）に保ち、元のエンティティ色を暗く潰さない
  cCtx.fillStyle = '#ececec';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  if (kind === 'grass') {
    for (let i = 0; i < 48; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = 14 + rng() * 26;
      const v = Math.floor(218 + rng() * 32);
      drawWrappedCircle(cCtx, x, y, r, size, `rgba(${v - 6}, ${v + 4}, ${v - 10}, 0.25)`);
      const bv = Math.floor(105 + rng() * 45);
      drawWrappedCircle(bCtx, x, y, r, size, `rgba(${bv}, ${bv}, ${bv}, 0.28)`);
    }
    for (let i = 0; i < 650; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const w = 1.5 + rng() * 2.5;
      const h = 4 + rng() * 6;
      const shade = rng() > 0.5 ? 'rgba(255,255,240,0.22)' : 'rgba(155,180,150,0.24)';
      cCtx.fillStyle = shade;
      cCtx.fillRect(x, y, w, h);
      const bv = rng() > 0.5 ? 'rgba(215,215,215,0.38)' : 'rgba(68,68,68,0.34)';
      bCtx.fillStyle = bv;
      bCtx.fillRect(x, y, w, h);
    }
  } else if (kind === 'sand') {
    for (let y = 0; y < size; y += 2) {
      const wave = Math.sin((y / size) * Math.PI * 10);
      const cv = Math.floor(234 + wave * 15);
      cCtx.fillStyle = `rgb(${cv}, ${cv - 2}, ${cv - 8})`;
      cCtx.fillRect(0, y, size, 2);
      const bv = Math.floor(128 + wave * 42);
      bCtx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
      bCtx.fillRect(0, y, size, 2);
    }
    for (let i = 0; i < 900; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const v = Math.floor(205 + rng() * 50);
      cCtx.fillStyle = `rgba(${v}, ${v - 4}, ${v - 10}, 0.35)`;
      cCtx.fillRect(x, y, 2, 2);
      const bv = Math.floor(85 + rng() * 90);
      bCtx.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.4)`;
      bCtx.fillRect(x, y, 2, 2);
    }
  } else if (kind === 'rock') {
    for (let i = 0; i < 90; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = 8 + rng() * 24;
      const v = Math.floor(195 + rng() * 55);
      drawWrappedCircle(cCtx, x, y, r, size, `rgba(${v}, ${v}, ${v}, 0.30)`);
      const bv = Math.floor(70 + rng() * 115);
      drawWrappedCircle(bCtx, x, y, r, size, `rgba(${bv}, ${bv}, ${bv}, 0.34)`);
    }
    cCtx.strokeStyle = 'rgba(130,130,130,0.35)';
    bCtx.strokeStyle = 'rgba(35,35,35,0.55)';
    for (let i = 0; i < 18; i++) {
      const sx = rng() * size;
      const sy = rng() * size;
      cCtx.lineWidth = 1 + rng() * 1.4;
      bCtx.lineWidth = cCtx.lineWidth;
      cCtx.beginPath();
      bCtx.beginPath();
      cCtx.moveTo(sx, sy);
      bCtx.moveTo(sx, sy);
      const mx = sx + (rng() - 0.5) * 42;
      const my = sy + (rng() - 0.5) * 42;
      cCtx.lineTo(mx, my);
      bCtx.lineTo(mx, my);
      cCtx.stroke();
      bCtx.stroke();
    }
  } else if (kind === 'wood') {
    for (let x = 0; x < size; x += 2) {
      const grain = Math.sin((x / size) * Math.PI * 16) * 0.6 + Math.sin((x / size) * Math.PI * 42) * 0.4;
      const cv = Math.floor(230 + grain * 18);
      cCtx.fillStyle = `rgb(${cv}, ${cv - 3}, ${cv - 8})`;
      cCtx.fillRect(x, 0, 2, size);
      const bv = Math.floor(128 + grain * 36);
      bCtx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
      bCtx.fillRect(x, 0, 2, size);
    }
    for (let i = 0; i < 4; i++) {
      const px = (i * size) / 4;
      cCtx.fillStyle = 'rgba(140,120,105,0.45)';
      cCtx.fillRect(px, 0, 2, size);
      bCtx.fillStyle = 'rgba(32,32,32,0.75)';
      bCtx.fillRect(px, 0, 2, size);
    }
  } else if (kind === 'asphalt') {
    cCtx.fillStyle = '#e2e2e2';
    cCtx.fillRect(0, 0, size, size);
    for (let i = 0; i < 1600; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const sz = rng() > 0.75 ? 2.5 : 1.5;
      const v = Math.floor(185 + rng() * 68);
      cCtx.fillStyle = `rgba(${v}, ${v}, ${v}, 0.42)`;
      cCtx.fillRect(x, y, sz, sz);
      const bv = Math.floor(65 + rng() * 130);
      bCtx.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.5)`;
      bCtx.fillRect(x, y, sz, sz);
    }
  } else {
    // snow
    cCtx.fillStyle = '#f8fafc';
    cCtx.fillRect(0, 0, size, size);
    for (let i = 0; i < 50; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = 16 + rng() * 28;
      drawWrappedCircle(cCtx, x, y, r, size, rng() > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(220,232,248,0.22)');
      const bv = Math.floor(105 + rng() * 48);
      drawWrappedCircle(bCtx, x, y, r, size, `rgba(${bv}, ${bv}, ${bv}, 0.3)`);
    }
    for (let i = 0; i < 240; i++) {
      const x = rng() * size;
      const y = rng() * size;
      cCtx.fillStyle = 'rgba(255,255,255,0.6)';
      cCtx.fillRect(x, y, 2, 2);
    }
  }

  return { colorCanvas, bumpCanvas };
}

export class SurfaceTexturePack {
  private readonly baseCanvases = new Map<
    SurfaceKind,
    { colorCanvas: HTMLCanvasElement; bumpCanvas: HTMLCanvasElement }
  >();
  private readonly pairCache = new Map<string, SurfaceTexturePair>();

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

    const map = new THREE.CanvasTexture(base.colorCanvas);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(rx, ry);
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.magFilter = THREE.LinearFilter;
    map.anisotropy = 4;
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;

    const bumpMap = new THREE.CanvasTexture(base.bumpCanvas);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(rx, ry);
    bumpMap.minFilter = THREE.LinearMipmapLinearFilter;
    bumpMap.magFilter = THREE.LinearFilter;
    bumpMap.anisotropy = 4;
    bumpMap.needsUpdate = true;

    const meta = SURFACE_META[kind];
    const pair: SurfaceTexturePair = {
      map,
      bumpMap,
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
    }
    this.pairCache.clear();
    this.baseCanvases.clear();
  }
}
