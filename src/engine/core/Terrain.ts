import type { Entity } from './Entity.js';

export type TerrainBiome = 'grassland' | 'alpine' | 'desert' | 'volcanic' | 'island' | 'snow';

export const TERRAIN_BIOMES: readonly TerrainBiome[] = [
  'grassland',
  'alpine',
  'desert',
  'volcanic',
  'island',
  'snow',
] as const;

export interface TerrainConfig {
  /** Deterministic seed for procedural heightmap */
  seed: number;
  /** World width along X axis in meters (centered at entity.transform.x) */
  width: number;
  /** World depth along Z axis in meters (centered at entity.transform.z) */
  depth: number;
  /** Maximum terrain relief amplitude in meters */
  heightScale: number;
  /** Base noise spatial frequency (higher = tighter hills) */
  frequency?: number;
  /** Multi-octave fBm detail layers (1..6) */
  octaves?: number;
  /** Grid subdivisions per axis for mesh & Rapier collider (16..192) */
  segments?: number;
  /** Visual & elevation-profile biome preset */
  biome?: TerrainBiome;
  /** Radius around terrain center flattened to localY = 0 for clean spawn/village placement */
  flatCenterRadius?: number;
  /** Local Y elevation threshold for sand/shoreline coloring */
  seaLevel?: number;
}

export interface NormalizedTerrainConfig {
  seed: number;
  width: number;
  depth: number;
  heightScale: number;
  frequency: number;
  octaves: number;
  segments: number;
  biome: TerrainBiome;
  flatCenterRadius: number;
  seaLevel: number;
}

export interface TerrainBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export function createDefaultTerrainConfig(overrides?: Partial<TerrainConfig>): TerrainConfig {
  return {
    seed: 42,
    width: 240,
    depth: 240,
    heightScale: 18,
    frequency: 0.012,
    octaves: 4,
    segments: 96,
    biome: 'grassland',
    flatCenterRadius: 18,
    seaLevel: -2,
    ...overrides,
  };
}

export function isTerrainBiome(v: unknown): v is TerrainBiome {
  return typeof v === 'string' && (TERRAIN_BIOMES as readonly string[]).includes(v);
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function normalizeTerrainConfig(cfg?: Partial<TerrainConfig> | null): NormalizedTerrainConfig {
  const seedRaw = cfg?.seed;
  const seed = typeof seedRaw === 'number' && Number.isFinite(seedRaw) ? Math.floor(seedRaw) : 42;
  const width = clamp(
    typeof cfg?.width === 'number' && Number.isFinite(cfg.width) ? cfg.width : 240,
    16,
    2000,
  );
  const depth = clamp(
    typeof cfg?.depth === 'number' && Number.isFinite(cfg.depth) ? cfg.depth : 240,
    16,
    2000,
  );
  const heightScale = clamp(
    typeof cfg?.heightScale === 'number' && Number.isFinite(cfg.heightScale) ? cfg.heightScale : 18,
    0,
    200,
  );
  const frequency = clamp(
    typeof cfg?.frequency === 'number' && Number.isFinite(cfg.frequency) ? cfg.frequency : 0.012,
    0.001,
    0.2,
  );
  const octaves = Math.round(
    clamp(
      typeof cfg?.octaves === 'number' && Number.isFinite(cfg.octaves) ? cfg.octaves : 4,
      1,
      6,
    ),
  );
  const segments = Math.round(
    clamp(
      typeof cfg?.segments === 'number' && Number.isFinite(cfg.segments) ? cfg.segments : 96,
      16,
      192,
    ),
  );
  const biome: TerrainBiome = isTerrainBiome(cfg?.biome) ? cfg.biome : 'grassland';
  const flatCenterRadius = clamp(
    typeof cfg?.flatCenterRadius === 'number' && Number.isFinite(cfg.flatCenterRadius)
      ? cfg.flatCenterRadius
      : 18,
    0,
    Math.min(width, depth) * 0.45,
  );
  const seaLevel = clamp(
    typeof cfg?.seaLevel === 'number' && Number.isFinite(cfg.seaLevel) ? cfg.seaLevel : -2,
    -200,
    200,
  );

  return {
    seed,
    width,
    depth,
    heightScale,
    frequency,
    octaves,
    segments,
    biome,
    flatCenterRadius,
    seaLevel,
  };
}

export function getTerrainSignature(cfg?: TerrainConfig | null): string {
  const n = normalizeTerrainConfig(cfg);
  return [
    n.seed,
    Math.round(n.width * 100),
    Math.round(n.depth * 100),
    Math.round(n.heightScale * 100),
    Math.round(n.frequency * 100000),
    n.octaves,
    n.segments,
    n.biome,
    Math.round(n.flatCenterRadius * 100),
    Math.round(n.seaLevel * 100),
  ].join(':');
}

// ---------------------------------------------------------------------------
// Deterministic 2D gradient / value noise (zero external dependencies)
// ---------------------------------------------------------------------------

function hash2D(ix: number, iz: number, seed: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}

function fade(t: number): number {
  // Quintic Hermite smoothstep (C2 continuous derivatives for smooth normals)
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** 2D smooth value noise in [-1, 1] */
function noise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;

  const u = fade(fx);
  const v = fade(fz);

  const a = hash2D(ix, iz, seed);
  const b = hash2D(ix + 1, iz, seed);
  const c = hash2D(ix, iz + 1, seed);
  const d = hash2D(ix + 1, iz + 1, seed);

  const ab = a + (b - a) * u;
  const cd = c + (d - c) * u;
  return (ab + (cd - ab) * v) * 2 - 1;
}

/** Multi-octave fBm in roughly [-1, 1] */
function fbm2D(x: number, z: number, seed: number, octaves: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;

  for (let i = 0; i < octaves; i++) {
    sum += noise2D(x * freq, z * freq, seed + i * 1013) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }

  return norm > 0 ? sum / norm : 0;
}

/** Ridged multifractal noise in [0, 1] for mountain peaks and volcanic ridges */
function ridgedFbm2D(x: number, z: number, seed: number, octaves: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;

  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(noise2D(x * freq, z * freq, seed + 7919 + i * 1013));
    sum += n * n * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.07;
  }

  return norm > 0 ? sum / norm : 0;
}

/**
 * Sample local terrain elevation Y at `(localX, localZ)` relative to the terrain entity's origin.
 * Pure, deterministic, O(octaves) — identical across physics, raycast, Rapier, and ThreeRenderer.
 */
export function sampleTerrainLocalHeight(
  cfg: TerrainConfig | NormalizedTerrainConfig,
  localX: number,
  localZ: number,
): number {
  const n = 'segments' in cfg && typeof cfg.segments === 'number' && typeof cfg.frequency === 'number' && typeof cfg.octaves === 'number' && typeof cfg.flatCenterRadius === 'number' && typeof cfg.seaLevel === 'number' && cfg.biome
    ? (cfg as NormalizedTerrainConfig)
    : normalizeTerrainConfig(cfg);

  if (n.heightScale <= 0) return 0;

  const sx = localX * n.frequency;
  const sz = localZ * n.frequency;

  let h: number;

  switch (n.biome) {
    case 'alpine': {
      const base = fbm2D(sx * 0.85, sz * 0.85, n.seed, n.octaves);
      const ridge = ridgedFbm2D(sx * 1.05, sz * 1.05, n.seed + 31, n.octaves);
      // Mix rolling foothills with dramatic peaks
      h = (base * 0.45 + (ridge * 1.4 - 0.35) * 0.75) * n.heightScale;
      break;
    }
    case 'desert': {
      // Wind-swept asymmetric dunes along a diagonal wave + gentle fBm
      const warp = fbm2D(sx * 0.6, sz * 0.6, n.seed + 17, Math.max(2, n.octaves - 1));
      const dunePhase = (localX * 0.78 + localZ * 0.62) * n.frequency * 2.4 + warp * 1.8;
      const dune = Math.sin(dunePhase) * 0.55 + Math.sin(dunePhase * 2 + 0.6) * 0.14;
      const macro = fbm2D(sx * 0.5, sz * 0.5, n.seed, n.octaves);
      h = (dune * 0.48 + macro * 0.52) * n.heightScale * 0.78;
      break;
    }
    case 'volcanic': {
      const base = fbm2D(sx, sz, n.seed, n.octaves);
      const ridge = ridgedFbm2D(sx * 1.15, sz * 1.15, n.seed + 97, n.octaves);
      // Offset caldera ring so the spawn center stays usable while a dramatic volcano looms nearby
      const vx = localX - n.width * 0.22;
      const vz = localZ + n.depth * 0.18;
      const vDist = Math.hypot(vx, vz) / (Math.min(n.width, n.depth) * 0.28);
      let cone = 0;
      if (vDist < 1.35) {
        const outer = smoothstep(1.35, 0.25, vDist);
        const crater = vDist < 0.26 ? smoothstep(0.26, 0.06, vDist) * 0.55 : 0;
        cone = (outer - crater) * n.heightScale * 1.15;
      }
      h = (base * 0.3 + (ridge - 0.3) * 0.55) * n.heightScale + cone;
      break;
    }
    case 'island': {
      const nx = localX / (n.width * 0.5);
      const nz = localZ / (n.depth * 0.5);
      const radial = Math.hypot(nx, nz);
      const base = fbm2D(sx, sz, n.seed, n.octaves);
      const ridge = ridgedFbm2D(sx * 0.9, sz * 0.9, n.seed + 53, Math.max(2, n.octaves - 1));
      const falloff = smoothstep(1.02, 0.22, radial);
      const raw = (base * 0.5 + ridge * 0.65) * n.heightScale;
      // Gently slope down below seaLevel around the perimeter
      const shoreDrop = (1 - falloff) * Math.max(6, n.heightScale * 0.55);
      h = raw * falloff - shoreDrop + falloff * n.heightScale * 0.18;
      break;
    }
    case 'snow': {
      const base = fbm2D(sx * 0.9, sz * 0.9, n.seed, n.octaves);
      const ridge = ridgedFbm2D(sx * 0.8, sz * 0.8, n.seed + 131, n.octaves);
      h = (base * 0.65 + (ridge - 0.35) * 0.55) * n.heightScale;
      break;
    }
    case 'grassland':
    default: {
      const base = fbm2D(sx, sz, n.seed, n.octaves);
      const detail = fbm2D(sx * 2.1, sz * 2.1, n.seed + 71, Math.max(1, n.octaves - 1));
      // Broad meadows with occasional taller hills
      const hills = Math.max(0, base) * Math.max(0, base) * 0.65;
      h = (base * 0.72 + hills + detail * 0.18) * n.heightScale;
      break;
    }
  }

  // Smooth flat center plateau so spawn points, villages, and arenas sit level at localY = 0
  if (n.flatCenterRadius > 0) {
    const dist = Math.hypot(localX, localZ);
    const blendBand = Math.max(10, n.flatCenterRadius * 0.75);
    if (dist <= n.flatCenterRadius) {
      return 0;
    }
    if (dist < n.flatCenterRadius + blendBand) {
      const factor = smoothstep(n.flatCenterRadius, n.flatCenterRadius + blendBand, dist);
      h *= factor;
    }
  }

  return h;
}

export function isTerrainEntity(entity: Entity): boolean {
  return entity.renderable.type === 'terrain3d' && entity.renderable.terrain != null;
}

/**
 * Sample world-space terrain surface height at `(worldX, worldZ)`.
 * Returns `null` if `(worldX, worldZ)` is outside the terrain's XZ footprint.
 */
export function sampleTerrainHeight(entity: Entity, worldX: number, worldZ: number): number | null {
  if (entity.renderable.type !== 'terrain3d') return null;
  const cfg = normalizeTerrainConfig(entity.renderable.terrain);
  const localX = worldX - entity.transform.x;
  const localZ = worldZ - entity.transform.z;
  const halfW = cfg.width * 0.5;
  const halfD = cfg.depth * 0.5;
  if (localX < -halfW || localX > halfW || localZ < -halfD || localZ > halfD) {
    return null;
  }
  return entity.transform.y + sampleTerrainLocalHeight(cfg, localX, localZ);
}

/**
 * Sample upward-pointing unit normal of the terrain surface at `(worldX, worldZ)`.
 */
export function sampleTerrainNormal(
  entity: Entity,
  worldX: number,
  worldZ: number,
): { x: number; y: number; z: number } {
  if (entity.renderable.type !== 'terrain3d') return { x: 0, y: 1, z: 0 };
  const cfg = normalizeTerrainConfig(entity.renderable.terrain);
  const localX = worldX - entity.transform.x;
  const localZ = worldZ - entity.transform.z;
  const eps = Math.max(0.25, Math.min(cfg.width, cfg.depth) / Math.max(16, cfg.segments) * 0.5);

  const hL = sampleTerrainLocalHeight(cfg, localX - eps, localZ);
  const hR = sampleTerrainLocalHeight(cfg, localX + eps, localZ);
  const hD = sampleTerrainLocalHeight(cfg, localX, localZ - eps);
  const hU = sampleTerrainLocalHeight(cfg, localX, localZ + eps);

  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz);
  if (len < 1e-6) return { x: 0, y: 1, z: 0 };
  return { x: nx / len, y: ny / len, z: nz / len };
}

/**
 * Conservative world-space AABB enclosing the full heightmap terrain surface and skirt.
 */
export function getTerrainBounds(entity: Entity): TerrainBounds {
  const cfg = normalizeTerrainConfig(entity.renderable.terrain);
  const halfW = cfg.width * 0.5;
  const halfD = cfg.depth * 0.5;
  const maxAmp = cfg.heightScale * 1.85 + 6;
  const minAmp = Math.max(cfg.heightScale * 1.45 + 6, Math.abs(cfg.seaLevel) + 8);
  return {
    minX: entity.transform.x - halfW,
    maxX: entity.transform.x + halfW,
    minY: entity.transform.y - minAmp,
    maxY: entity.transform.y + maxAmp,
    minZ: entity.transform.z - halfD,
    maxZ: entity.transform.z + halfD,
  };
}

export interface SceneTerrainSample {
  y: number;
  normal: { x: number; y: number; z: number };
  entity: Entity;
}

/**
 * Sample the highest `terrain3d` surface at `(worldX, worldZ)` across a list of entities.
 */
export function sampleSceneTerrainHeight(
  entities: readonly Entity[],
  worldX: number,
  worldZ: number,
  terrainEntityId?: string,
): SceneTerrainSample | null {
  let best: SceneTerrainSample | null = null;
  for (let i = 0; i < entities.length; i++) {
    const ent = entities[i];
    if (ent.renderable.type !== 'terrain3d') continue;
    if (terrainEntityId && ent.id !== terrainEntityId) continue;
    const h = sampleTerrainHeight(ent, worldX, worldZ);
    if (h === null) continue;
    if (!best || h > best.y) {
      best = {
        y: h,
        normal: sampleTerrainNormal(ent, worldX, worldZ),
        entity: ent,
      };
    }
  }
  return best;
}

export interface TerrainScatterOptions {
  /** Desired number of placement points (clamped 1..400) */
  count: number;
  /** Deterministic PRNG seed */
  seed?: number;
  /** Minimum horizontal distance from terrain center (defaults to flatCenterRadius + 4) */
  minRadiusFromCenter?: number;
  /** Maximum horizontal distance from terrain center (defaults to 46% of min(width, depth)) */
  maxRadius?: number;
  /** Minimum spacing between placed items in meters */
  minSpacing?: number;
  /** Maximum allowed terrain slope in degrees (default 32) */
  maxSlopeDeg?: number;
  /** Optional minimum local Y elevation relative to terrain.transform.y */
  minLocalHeight?: number;
  /** Optional maximum local Y elevation relative to terrain.transform.y */
  maxLocalHeight?: number;
  /** Scale randomization range [minScale, maxScale] */
  scaleRange?: [number, number];
  /** Optional existing (x, z) positions to avoid overlapping */
  avoidPoints?: ReadonlyArray<{ x: number; z: number; radius?: number }>;
}

export interface TerrainScatterPoint {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotationY: number;
  normalY: number;
}

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministically generate slope-aware, elevation-filtered, non-overlapping placement points
 * snapped directly onto a `terrain3d` heightmap surface.
 */
export function generateTerrainScatterPoints(
  terrainEntity: Entity,
  options: TerrainScatterOptions,
): TerrainScatterPoint[] {
  if (terrainEntity.renderable.type !== 'terrain3d') return [];
  const cfg = normalizeTerrainConfig(terrainEntity.renderable.terrain);
  const targetCount = Math.round(clamp(options.count, 1, 400));
  const rng = createMulberry32((options.seed ?? cfg.seed * 73 + 19) | 0);

  const halfW = cfg.width * 0.5;
  const halfD = cfg.depth * 0.5;
  const maxAllowedRadius = Math.min(halfW, halfD) * 0.94;
  const minR = clamp(options.minRadiusFromCenter ?? cfg.flatCenterRadius + 4, 0, maxAllowedRadius);
  const maxR = clamp(options.maxRadius ?? Math.min(halfW, halfD) * 0.9, minR + 1, maxAllowedRadius);
  const minSpacing = Math.max(0.5, options.minSpacing ?? 6);
  const minSpacingSq = minSpacing * minSpacing;
  const maxSlopeDeg = clamp(options.maxSlopeDeg ?? 32, 1, 89);
  const minNormalY = Math.cos((maxSlopeDeg * Math.PI) / 180);
  const minLocalH = options.minLocalHeight ?? -Infinity;
  const maxLocalH = options.maxLocalHeight ?? Infinity;
  const [scaleMinRaw, scaleMaxRaw] = options.scaleRange ?? [0.85, 1.35];
  const scaleMin = Math.max(0.1, Math.min(scaleMinRaw, scaleMaxRaw));
  const scaleMax = Math.max(scaleMin, Math.max(scaleMinRaw, scaleMaxRaw));

  const points: TerrainScatterPoint[] = [];
  const maxAttempts = Math.max(targetCount * 18, 400);
  const avoid = options.avoidPoints ?? [];

  for (let attempt = 0; attempt < maxAttempts && points.length < targetCount; attempt++) {
    // Area-uniform radial sampling in [minR, maxR]
    const angle = rng() * Math.PI * 2;
    const u = rng();
    const r = Math.sqrt(minR * minR + u * (maxR * maxR - minR * minR));
    const localX = Math.cos(angle) * r;
    const localZ = Math.sin(angle) * r;

    if (Math.abs(localX) > halfW * 0.95 || Math.abs(localZ) > halfD * 0.95) continue;

    const worldX = terrainEntity.transform.x + localX;
    const worldZ = terrainEntity.transform.z + localZ;
    const localY = sampleTerrainLocalHeight(cfg, localX, localZ);
    if (localY < minLocalH || localY > maxLocalH) continue;

    const normal = sampleTerrainNormal(terrainEntity, worldX, worldZ);
    if (normal.y < minNormalY) continue;

    let tooClose = false;
    for (let i = 0; i < points.length; i++) {
      const dx = points[i].x - worldX;
      const dz = points[i].z - worldZ;
      if (dx * dx + dz * dz < minSpacingSq) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    for (let i = 0; i < avoid.length; i++) {
      const ar = avoid[i].radius ?? minSpacing;
      const dx = avoid[i].x - worldX;
      const dz = avoid[i].z - worldZ;
      if (dx * dx + dz * dz < ar * ar) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const scale = scaleMin + rng() * (scaleMax - scaleMin);
    const rotationY = rng() * Math.PI * 2;
    points.push({
      x: Math.round(worldX * 100) / 100,
      y: Math.round((terrainEntity.transform.y + localY) * 100) / 100,
      z: Math.round(worldZ * 100) / 100,
      scale: Math.round(scale * 100) / 100,
      rotationY: Math.round(rotationY * 1000) / 1000,
      normalY: Math.round(normal.y * 1000) / 1000,
    });
  }

  return points;
}

export interface CameraTerrainGuardOptions {
  /** Minimum clearance above the terrain surface at the camera XZ (meters, default 1.0) */
  minClearance?: number;
  /** Optional target/lookAt position; if given, also checks intermediate hill crests between target and camera */
  target?: { x: number; y: number; z: number };
  /** Clearance above intermediate terrain crests along the target->camera arm (meters, default 0.5) */
  crestClearance?: number;
  /** Maximum extra vertical lift caused by intermediate crests (meters, default 12) */
  maxCrestLift?: number;
}

/**
 * Clamp a camera Y coordinate so it never dips underneath a `terrain3d` heightmap surface.
 * Accepts any height sampler `(x, z) => number | null` (e.g. `ctx.getTerrainHeight` or `sampleSceneTerrainHeight`).
 */
export function clampCameraAboveTerrain(
  camX: number,
  camY: number,
  camZ: number,
  sampleHeight: (x: number, z: number) => number | null,
  options: CameraTerrainGuardOptions = {},
): number {
  const minClearance = Math.max(0.1, options.minClearance ?? 1.0);
  let safeY = camY;

  const groundAtCam = sampleHeight(camX, camZ);
  if (groundAtCam !== null && Number.isFinite(groundAtCam)) {
    const floorY = groundAtCam + minClearance;
    if (floorY > safeY) {
      safeY = floorY;
    }
  }

  if (options.target) {
    const crestClearance = Math.max(0.1, options.crestClearance ?? 0.5);
    const maxCrestLift = Math.max(0, options.maxCrestLift ?? 12);
    const maxLiftY = camY + maxCrestLift;
    const tx = options.target.x;
    const ty = options.target.y;
    const tz = options.target.z;
    const sampleFractions = [0.45, 0.72];
    for (let i = 0; i < sampleFractions.length; i++) {
      const t = sampleFractions[i];
      const mx = tx + (camX - tx) * t;
      const mz = tz + (camZ - tz) * t;
      const hMid = sampleHeight(mx, mz);
      if (hMid === null || !Number.isFinite(hMid)) continue;
      const neededCamY = ty + (hMid + crestClearance - ty) / t;
      const cappedY = Math.min(maxLiftY, neededCamY);
      if (cappedY > safeY) {
        safeY = cappedY;
      }
    }
    if (groundAtCam !== null && Number.isFinite(groundAtCam)) {
      const floorY = groundAtCam + minClearance;
      if (floorY > safeY) {
        safeY = floorY;
      }
    }
  }

  return safeY;
}

/**
 * Compute an appropriate perspective camera `far` clip plane so large `terrain3d` worlds
 * and distant landmarks are never abruptly clipped in FPS or 3D camera modes.
 */
export function computeOpenWorldCameraFar(
  entities: readonly Entity[],
  baseFar = 220,
  fogEnabled = false,
  fogFar = 0,
): number {
  let far = Math.max(220, baseFar);
  for (let i = 0; i < entities.length; i++) {
    const ent = entities[i];
    if (ent.renderable.type !== 'terrain3d') continue;
    const cfg = normalizeTerrainConfig(ent.renderable.terrain);
    const diag = Math.hypot(cfg.width, cfg.depth);
    const terrainFar = Math.ceil(diag * 1.15 + 120);
    if (terrainFar > far) {
      far = terrainFar;
    }
  }
  if (fogEnabled && Number.isFinite(fogFar) && fogFar > 0) {
    far = Math.max(far, Math.ceil(fogFar * 1.35 + 60));
  }
  return Math.min(2400, far);
}

