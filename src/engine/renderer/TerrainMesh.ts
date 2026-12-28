import * as THREE from 'three';
import {
  normalizeTerrainConfig,
  sampleTerrainLocalHeight,
  type NormalizedTerrainConfig,
  type TerrainBiome,
  type TerrainConfig,
} from '../core/Terrain.js';

export interface TerrainRig {
  group: THREE.Group;
  mesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  detailTexture: THREE.Texture | null;
  normalTexture?: THREE.Texture | null;
}

export interface BuildTerrainMeshOptions {
  entityId?: string;
  color?: string;
  roughness?: number;
  metalness?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

interface BiomePalette {
  shore: [number, number, number];
  low: [number, number, number];
  mid: [number, number, number];
  high: [number, number, number];
  cliff: [number, number, number];
  roughness: number;
}

const BIOME_PALETTES: Record<TerrainBiome, BiomePalette> = {
  grassland: {
    shore: [0.82, 0.75, 0.54], // warm sand
    low: [0.33, 0.59, 0.25],   // lush meadow green
    mid: [0.24, 0.47, 0.21],   // hillside grass
    high: [0.91, 0.94, 0.97],  // snow cap
    cliff: [0.47, 0.45, 0.43], // stone/rock slope
    roughness: 0.92,
  },
  alpine: {
    shore: [0.52, 0.50, 0.45], // gravel
    low: [0.25, 0.44, 0.24],   // pine valley
    mid: [0.44, 0.45, 0.47],   // granite alpine slope
    high: [0.95, 0.97, 1.0],   // crisp snow peak
    cliff: [0.37, 0.39, 0.43], // sheer slate rock
    roughness: 0.88,
  },
  desert: {
    shore: [0.76, 0.61, 0.39], // dry basin ochre
    low: [0.89, 0.75, 0.49],   // golden dune sand
    mid: [0.85, 0.67, 0.42],   // sunlit dune crest
    high: [0.78, 0.56, 0.35],  // sandstone ridge
    cliff: [0.64, 0.44, 0.29], // terracotta rock
    roughness: 0.95,
  },
  volcanic: {
    shore: [0.22, 0.19, 0.18], // obsidian ash
    low: [0.28, 0.25, 0.24],   // basalt plain
    mid: [0.38, 0.31, 0.28],   // scorched tuff
    high: [0.86, 0.34, 0.14],  // glowing magma-rimmed ridge
    cliff: [0.18, 0.17, 0.19], // dark volcanic rock
    roughness: 0.9,
  },
  island: {
    shore: [0.91, 0.84, 0.61], // bright tropical sand
    low: [0.31, 0.64, 0.28],   // palm-belt green
    mid: [0.21, 0.50, 0.24],   // jungle hills
    high: [0.56, 0.55, 0.48],  // rocky highland peak
    cliff: [0.46, 0.44, 0.40], // coastal rock
    roughness: 0.91,
  },
  snow: {
    shore: [0.66, 0.75, 0.84], // glacial ice
    low: [0.85, 0.90, 0.95],   // packed snowfield
    mid: [0.92, 0.95, 0.99],   // powder ridge
    high: [0.98, 0.99, 1.0],   // sunlit summit snow
    cliff: [0.42, 0.49, 0.58], // frost-blue cliff rock
    roughness: 0.82,
  },
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function createTerrainDetailTextures(): {
  detailTexture: THREE.CanvasTexture;
  normalTexture: THREE.CanvasTexture;
} | null {
  if (typeof document === 'undefined') return null;
  const size = 256;

  // Deterministic seamless layered organic height field
  const heights = new Float32Array(size * size);
  const hash2 = (ix: number, iy: number): number => {
    let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const smoothNoise = (x: number, y: number, period: number): number => {
    const fx = Math.floor(x);
    const fy = Math.floor(y);
    const tx = x - fx;
    const ty = y - fy;
    const ux = tx * tx * (3 - 2 * tx);
    const uy = ty * ty * (3 - 2 * ty);
    const x0 = ((fx % period) + period) % period;
    const y0 = ((fy % period) + period) % period;
    const x1 = (x0 + 1) % period;
    const y1 = (y0 + 1) % period;
    const a = hash2(x0, y0);
    const b = hash2(x1, y0);
    const c = hash2(x0, y1);
    const d = hash2(x1, y1);
    return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const n1 = smoothNoise(u * 8, v * 8, 8) * 0.5;
      const n2 = smoothNoise(u * 16, v * 16, 16) * 0.3;
      const n3 = smoothNoise(u * 32, v * 32, 32) * 0.2;
      heights[y * size + x] = n1 + n2 + n3;
    }
  }

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');
  if (!cCtx) return null;
  const cImg = cCtx.createImageData(size, size);

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const nCtx = normalCanvas.getContext('2d');
  if (!nCtx) return null;
  const nImg = nCtx.createImageData(size, size);

  const hAt = (x: number, y: number): number =>
    heights[((y + size) % size) * size + ((x + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const h = hAt(x, y);
      const grain = Math.round(226 + h * 29);
      const idx = (y * size + x) * 4;
      cImg.data[idx] = grain;
      cImg.data[idx + 1] = grain;
      cImg.data[idx + 2] = grain;
      cImg.data[idx + 3] = 255;

      const dX = (hAt(x + 1, y) - hAt(x - 1, y)) * 2.4;
      const dY = (hAt(x, y + 1) - hAt(x, y - 1)) * 2.4;
      const invLen = 1 / Math.hypot(dX, dY, 1.0);
      nImg.data[idx] = Math.round((-dX * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((-dY * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);

  const detailTexture = new THREE.CanvasTexture(colorCanvas);
  detailTexture.wrapS = THREE.RepeatWrapping;
  detailTexture.wrapT = THREE.RepeatWrapping;
  detailTexture.repeat.set(32, 32);
  detailTexture.anisotropy = 8;
  detailTexture.colorSpace = THREE.SRGBColorSpace;
  detailTexture.needsUpdate = true;

  const normalTexture = new THREE.CanvasTexture(normalCanvas);
  normalTexture.wrapS = THREE.RepeatWrapping;
  normalTexture.wrapT = THREE.RepeatWrapping;
  normalTexture.repeat.set(32, 32);
  normalTexture.anisotropy = 8;
  normalTexture.needsUpdate = true;

  return { detailTexture, normalTexture };
}

function computeTerrainVertexColor(
  cfg: NormalizedTerrainConfig,
  palette: BiomePalette,
  y: number,
  ny: number,
  x: number,
  z: number,
  tint: THREE.Color | null,
  out: [number, number, number],
): void {
  const scale = Math.max(1, cfg.heightScale);
  const hNorm = (y - cfg.seaLevel) / (scale * 1.15);

  let r: number;
  let g: number;
  let b: number;

  if (hNorm < 0.14) {
    const t = clamp01((hNorm + 0.08) / 0.22);
    r = lerp(palette.shore[0], palette.low[0], t);
    g = lerp(palette.shore[1], palette.low[1], t);
    b = lerp(palette.shore[2], palette.low[2], t);
  } else if (hNorm < 0.62) {
    const t = clamp01((hNorm - 0.14) / 0.48);
    r = lerp(palette.low[0], palette.mid[0], t);
    g = lerp(palette.low[1], palette.mid[1], t);
    b = lerp(palette.low[2], palette.mid[2], t);
  } else {
    const t = clamp01((hNorm - 0.62) / 0.38);
    r = lerp(palette.mid[0], palette.high[0], t);
    g = lerp(palette.mid[1], palette.high[1], t);
    b = lerp(palette.mid[2], palette.high[2], t);
  }

  // Blend exposed cliff/rock color on steep slopes
  const slopeFactor = clamp01((0.86 - ny) / 0.26);
  if (slopeFactor > 0) {
    r = lerp(r, palette.cliff[0], slopeFactor);
    g = lerp(g, palette.cliff[1], slopeFactor);
    b = lerp(b, palette.cliff[2], slopeFactor);
  }

  // Subtle macro variation to prevent flat single-tone fields
  const macroVar = (Math.sin(x * 0.047 + z * 0.031) * Math.cos(x * 0.023 - z * 0.053)) * 0.035;
  r = clamp01(r + macroVar);
  g = clamp01(g + macroVar);
  b = clamp01(b + macroVar);

  // Subtle optional user tint (keeps biome contrast while honoring custom color)
  if (tint) {
    r = clamp01(lerp(r, r * tint.r * 1.15, 0.35));
    g = clamp01(lerp(g, g * tint.g * 1.15, 0.35));
    b = clamp01(lerp(b, b * tint.b * 1.15, 0.35));
  }

  out[0] = r;
  out[1] = g;
  out[2] = b;
}

export function buildTerrainMesh(
  rawCfg?: TerrainConfig | null,
  options: BuildTerrainMeshOptions = {},
): TerrainRig {
  const cfg = normalizeTerrainConfig(rawCfg);
  const segs = cfg.segments;
  const gridCols = segs + 1;
  const gridRows = segs + 1;
  const topVertCount = gridCols * gridRows;

  // Perimeter skirt vertices (4 edges, 2 vertices per edge column/row) so outer border looks solid
  const skirtVertCount = gridCols * 2 + gridRows * 2;
  const totalVerts = topVertCount + skirtVertCount;

  const positions = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = new Float32Array(totalVerts * 3);

  const halfW = cfg.width * 0.5;
  const halfD = cfg.depth * 0.5;
  const dx = cfg.width / segs;
  const dz = cfg.depth / segs;

  let minHeight = Infinity;

  // 1. Fill top surface grid vertices
  for (let iz = 0; iz < gridRows; iz++) {
    const localZ = -halfD + iz * dz;
    const v = iz / segs;
    for (let ix = 0; ix < gridCols; ix++) {
      const localX = -halfW + ix * dx;
      const u = ix / segs;
      const y = sampleTerrainLocalHeight(cfg, localX, localZ);
      if (y < minHeight) minHeight = y;

      const idx = iz * gridCols + ix;
      positions[idx * 3] = localX;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = localZ;

      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;
    }
  }

  const skirtBottomY = Math.min(minHeight, cfg.seaLevel) - Math.max(8, cfg.heightScale * 0.5);

  // 2. Build indices for top grid + 4 edge skirts
  const topTriCount = segs * segs * 2;
  const skirtTriCount = segs * 4 * 2;
  const indexCount = (topTriCount + skirtTriCount) * 3;
  const indices = totalVerts > 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount);

  let ptr = 0;
  for (let iz = 0; iz < segs; iz++) {
    for (let ix = 0; ix < segs; ix++) {
      const a = iz * gridCols + ix;
      const b = a + 1;
      const c = a + gridCols;
      const d = c + 1;

      // Counter-clockwise winding viewed from +Y so normals point upward (+Y)
      indices[ptr++] = a;
      indices[ptr++] = c;
      indices[ptr++] = b;

      indices[ptr++] = b;
      indices[ptr++] = c;
      indices[ptr++] = d;
    }
  }

  // Helper to append skirt ring vertices & triangles
  let skirtCursor = topVertCount;

  const appendSkirtEdge = (edgeIndices: number[], flipWinding: boolean) => {
    const base = skirtCursor;
    for (let i = 0; i < edgeIndices.length; i++) {
      const src = edgeIndices[i];
      const dst = base + i;
      positions[dst * 3] = positions[src * 3];
      positions[dst * 3 + 1] = skirtBottomY;
      positions[dst * 3 + 2] = positions[src * 3 + 2];
      uvs[dst * 2] = uvs[src * 2];
      uvs[dst * 2 + 1] = uvs[src * 2 + 1];
    }
    skirtCursor += edgeIndices.length;

    for (let i = 0; i < edgeIndices.length - 1; i++) {
      const t0 = edgeIndices[i];
      const t1 = edgeIndices[i + 1];
      const b0 = base + i;
      const b1 = base + i + 1;

      if (!flipWinding) {
        indices[ptr++] = t0;
        indices[ptr++] = t1;
        indices[ptr++] = b0;
        indices[ptr++] = t1;
        indices[ptr++] = b1;
        indices[ptr++] = b0;
      } else {
        indices[ptr++] = t0;
        indices[ptr++] = b0;
        indices[ptr++] = t1;
        indices[ptr++] = t1;
        indices[ptr++] = b0;
        indices[ptr++] = b1;
      }
    }
  };

  // North (-Z), South (+Z), West (-X), East (+X) edges
  const northEdge: number[] = [];
  const southEdge: number[] = [];
  for (let ix = 0; ix < gridCols; ix++) {
    northEdge.push(ix);
    southEdge.push(segs * gridCols + ix);
  }
  const westEdge: number[] = [];
  const eastEdge: number[] = [];
  for (let iz = 0; iz < gridRows; iz++) {
    westEdge.push(iz * gridCols);
    eastEdge.push(iz * gridCols + segs);
  }

  appendSkirtEdge(northEdge, false);
  appendSkirtEdge(southEdge, true);
  appendSkirtEdge(westEdge, true);
  appendSkirtEdge(eastEdge, false);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();

  // 3. Assign slope + altitude biome vertex colors using computed normals
  const normals = geometry.getAttribute('normal') as THREE.BufferAttribute;
  const palette = BIOME_PALETTES[cfg.biome];
  const useTint =
    options.color &&
    options.color.toLowerCase() !== '#ffffff' &&
    options.color.toLowerCase() !== '#4ade80' &&
    options.color.toLowerCase() !== '#5b8a42'
      ? new THREE.Color(options.color)
      : null;

  const rgb: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < topVertCount; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    const ny = normals.getY(i);
    computeTerrainVertexColor(cfg, palette, y, ny, x, z, useTint, rgb);
    colors[i * 3] = rgb[0];
    colors[i * 3 + 1] = rgb[1];
    colors[i * 3 + 2] = rgb[2];
  }

  // Darker earth/cliff color for the outer skirt
  for (let i = topVertCount; i < totalVerts; i++) {
    colors[i * 3] = palette.cliff[0] * 0.72;
    colors[i * 3 + 1] = palette.cliff[1] * 0.72;
    colors[i * 3 + 2] = palette.cliff[2] * 0.72;
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const textures = createTerrainDetailTextures();
  const detailTexture = textures?.detailTexture ?? null;
  const normalTexture = textures?.normalTexture ?? null;
  if (detailTexture && normalTexture) {
    const repX = Math.max(8, Math.round(cfg.width / 8));
    const repZ = Math.max(8, Math.round(cfg.depth / 8));
    detailTexture.repeat.set(repX, repZ);
    normalTexture.repeat.set(repX, repZ);
  }

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    ...(detailTexture ? { map: detailTexture } : {}),
    ...(normalTexture ? { normalMap: normalTexture, normalScale: new THREE.Vector2(0.55, 0.55) } : {}),
    roughness: options.roughness ?? palette.roughness,
    metalness: options.metalness ?? 0.02,
    flatShading: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = options.castShadow ?? false;
  mesh.receiveShadow = options.receiveShadow ?? true;
  mesh.name = 'terrain3d-surface';
  if (options.entityId) {
    mesh.userData.entityId = options.entityId;
  }

  const group = new THREE.Group();
  group.name = 'terrain3d-root';
  if (options.entityId) {
    group.userData.entityId = options.entityId;
  }
  group.add(mesh);

  return { group, mesh, geometry, material, detailTexture, normalTexture };
}

export function disposeTerrainRig(rig: TerrainRig): void {
  rig.geometry.dispose();
  rig.material.dispose();
  if (rig.detailTexture) {
    rig.detailTexture.dispose();
  }
  if (rig.normalTexture) {
    rig.normalTexture.dispose();
  }
}
