import { getComponent, type Entity, type EntityComponentData } from './Entity';
import type { Scene } from './Scene';
import { SplinePath } from './Path';
import {
  getTerrainBounds,
  normalizeTerrainConfig,
  sampleSceneTerrainHeight,
  type TerrainBiome,
} from './Terrain';
import type { UIWidget } from './UIWidget';

interface MinimapZoneOverlay extends EntityComponentData {
  centerX: number;
  centerZ: number;
  startRadius?: number;
  currentRadius?: number;
  endRadius?: number;
  visualColor?: string;
}

export interface MinimapCircle {
  cx: number;
  cy: number;
  r: number;
  color: string;
}

export interface MinimapTerrainCell {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
}

export interface MinimapMarker {
  id: string;
  x: number;
  y: number;
  color: string;
  isPlayer: boolean;
  /** プレイヤー向き（度、0 = 北 / 上方向、時計回り） */
  headingDeg?: number;
  /** ランドマーク／ゴール／ビーコン用の菱形・ピン表示 */
  kind?: 'player' | 'marker' | 'landmark' | 'collectible';
  /** レーダー範囲外のため外周へクランプ表示されたか */
  clamped?: boolean;
}

export interface MinimapPlot {
  mode: 'overview' | 'radar';
  hasTerrain: boolean;
  radarRange?: number;
  trackPts: Array<{ x: number; y: number }>;
  terrainCells: MinimapTerrainCell[];
  terrainBoundsRect?: { x: number; y: number; w: number; h: number };
  markers: MinimapMarker[];
  currentZone?: MinimapCircle;
  finalZone?: MinimapCircle;
  playerCoords?: { x: number; y: number; z: number };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function sampleElevationColor(
  biome: TerrainBiome,
  localY: number,
  heightScale: number,
  seaLevel: number,
): string {
  if (localY < seaLevel + 0.15) {
    return biome === 'volcanic' ? 'rgba(234, 88, 12, 0.55)' : 'rgba(14, 116, 144, 0.62)';
  }
  const hNorm = clamp((localY - seaLevel) / Math.max(4, heightScale), 0, 1);

  switch (biome) {
    case 'alpine':
      if (hNorm > 0.72) return 'rgba(226, 232, 240, 0.58)';
      if (hNorm > 0.45) return 'rgba(100, 116, 139, 0.52)';
      return 'rgba(22, 101, 52, 0.52)';
    case 'desert':
      if (hNorm > 0.65) return 'rgba(245, 158, 11, 0.55)';
      if (hNorm > 0.3) return 'rgba(217, 119, 6, 0.48)';
      return 'rgba(180, 83, 9, 0.44)';
    case 'volcanic':
      if (hNorm > 0.72) return 'rgba(249, 115, 22, 0.52)';
      if (hNorm > 0.35) return 'rgba(71, 85, 105, 0.52)';
      return 'rgba(51, 65, 85, 0.56)';
    case 'snow':
      if (hNorm > 0.55) return 'rgba(241, 245, 249, 0.62)';
      return 'rgba(148, 163, 184, 0.52)';
    case 'island':
      if (hNorm < 0.14) return 'rgba(250, 204, 21, 0.48)';
      if (hNorm > 0.65) return 'rgba(21, 128, 61, 0.58)';
      return 'rgba(34, 197, 94, 0.46)';
    case 'grassland':
    default:
      if (hNorm > 0.75) return 'rgba(148, 163, 184, 0.52)';
      if (hNorm > 0.45) return 'rgba(74, 222, 128, 0.46)';
      return 'rgba(22, 163, 74, 0.44)';
  }
}

function headingFromRotationY(rotationY: number): number {
  const rad = Math.atan2(Math.sin(rotationY), -Math.cos(rotationY));
  return (rad * 180) / Math.PI;
}

function clampToRadarRim(
  x: number,
  y: number,
  margin = 7,
): { x: number; y: number; clamped: boolean } {
  const dx = x - 50;
  const dy = y - 50;
  const maxR = 50 - margin;
  const dist = Math.hypot(dx, dy);
  if (dist <= maxR || dist < 1e-4) {
    return { x, y, clamped: false };
  }
  const scale = maxR / dist;
  return {
    x: 50 + dx * scale,
    y: 50 + dy * scale,
    clamped: true,
  };
}

function collectTerrainLandmarks(
  scene: Scene,
  widget: UIWidget,
  excludeIds: Set<string>,
): Entity[] {
  const results: Entity[] = [];
  const seen = new Set<string>(excludeIds);

  const pushUnique = (e: Entity) => {
    if (seen.has(e.id) || e.renderable.visible === false) return;
    seen.add(e.id);
    results.push(e);
  };

  if (widget.landmarkTag) {
    for (const e of scene.findByTag(widget.landmarkTag)) {
      pushUnique(e);
    }
  } else {
    for (const e of scene.getAll()) {
      if (seen.has(e.id) || e.renderable.visible === false) continue;
      const tagLower = e.tag.toLowerCase();
      const nameLower = e.name.toLowerCase();
      const isGoal = tagLower === 'goal' || Boolean(e.components?.goal);
      const isBeacon =
        tagLower === 'landmark' ||
        tagLower === 'beacon' ||
        nameLower.includes('beacon') ||
        nameLower.includes('lighthouse') ||
        nameLower.includes('sanctuary');
      if (isGoal || isBeacon) {
        pushUnique(e);
      }
      if (results.length >= 24) break;
    }
  }

  return results;
}

function buildTerrainCells(
  allEntities: readonly Entity[],
  minX: number,
  minZ: number,
  span: number,
  padX: number,
  padZ: number,
  gridSize = 12,
): MinimapTerrainCell[] {
  const cells: MinimapTerrainCell[] = [];
  const stepSvg = 100 / gridSize;
  const worldMinX = minX - padX;
  const worldMinZ = minZ - padZ;
  const worldStep = span / gridSize;

  for (let gz = 0; gz < gridSize; gz++) {
    const wz = worldMinZ + (gz + 0.5) * worldStep;
    for (let gx = 0; gx < gridSize; gx++) {
      const wx = worldMinX + (gx + 0.5) * worldStep;
      const sample = sampleSceneTerrainHeight(allEntities, wx, wz);
      if (!sample) continue;
      const cfg = normalizeTerrainConfig(sample.entity.renderable.terrain);
      const localY = sample.y - sample.entity.transform.y;
      cells.push({
        x: gx * stepSvg,
        y: gz * stepSvg,
        w: stepSvg + 0.35,
        h: stepSvg + 0.35,
        color: sampleElevationColor(cfg.biome, localY, cfg.heightScale, cfg.seaLevel),
      });
    }
  }

  return cells;
}

export function computeMinimapPlot(scene: Scene, widget: UIWidget): MinimapPlot {
  const trackTag = widget.trackTag || 'road';
  const playerTag = widget.playerTag || 'player';
  const markerTag = widget.markerTag || 'ai_kart';

  const allEntities = scene.getAll();
  const terrainEntities = allEntities.filter(
    (e) => e.renderable.type === 'terrain3d' && e.renderable.visible !== false,
  );
  const hasTerrain = terrainEntities.length > 0;

  const trackEntities = scene.findByTag(trackTag);
  const players = scene.findByTag(playerTag);
  const markers = scene.findByTag(markerTag);
  const zoneEntity = scene.findByComponent('safeZone')[0];
  const safeZone = zoneEntity ? getComponent<MinimapZoneOverlay>(zoneEntity, 'safeZone') : undefined;

  // splineRoad3d があればスプラインから滑らかなコース外形線を直接サンプリング
  const splinePoints: Array<{ x: number; z: number }> = [];
  for (const e of trackEntities) {
    const cfg = e.renderable.splineRoad;
    if (e.renderable.type === 'splineRoad3d' && cfg?.controlPoints && cfg.controlPoints.length >= 2) {
      const path = new SplinePath(cfg.controlPoints, {
        closed: cfg.closed ?? true,
        segments: 96,
      });
      for (const s of path.samples) {
        splinePoints.push({ x: s.x, z: s.z });
      }
      break;
    }
  }
  const hasSplineTrack = splinePoints.length >= 2;

  const resolvedMode: 'overview' | 'radar' =
    widget.minimapMode === 'radar'
      ? 'radar'
      : widget.minimapMode === 'overview'
        ? 'overview'
        : hasTerrain && !hasSplineTrack && players.length > 0
          ? 'radar'
          : 'overview';

  const excludeFromLandmarks = new Set<string>([
    ...players.map((e) => e.id),
    ...markers.map((e) => e.id),
  ]);
  const landmarks =
    hasTerrain || Boolean(widget.landmarkTag)
      ? collectTerrainLandmarks(scene, widget, excludeFromLandmarks)
      : [];

  const primaryPlayer = players[0];
  const playerCoords = primaryPlayer
    ? {
        x: Math.round(primaryPlayer.transform.x),
        y: Math.round(primaryPlayer.transform.y),
        z: Math.round(primaryPlayer.transform.z),
      }
    : undefined;

  // ========== 1. プレイヤー中心レーダーモード（オープンワールド向け） ==========
  if (resolvedMode === 'radar') {
    const radarRange = clamp(widget.radarRange ?? 90, 20, 500);
    const centerX = primaryPlayer ? primaryPlayer.transform.x : 0;
    const centerZ = primaryPlayer ? primaryPlayer.transform.z : 0;
    const minX = centerX - radarRange;
    const minZ = centerZ - radarRange;
    const span = radarRange * 2;

    const toMap = (x: number, z: number): { x: number; y: number } => ({
      x: ((x - minX) / span) * 100,
      y: ((z - minZ) / span) * 100,
    });

    const terrainCells = hasTerrain
      ? buildTerrainCells(allEntities, minX, minZ, span, 0, 0, 12)
      : [];

    // コイン等の収集物（trackTag が 'coin' またはシーンに coin タグがある場合）
    const collectibles =
      trackTag === 'coin'
        ? trackEntities
        : hasTerrain
          ? scene.findByTag('coin').slice(0, 32)
          : [];

    const plottedMarkers: MinimapMarker[] = [];

    for (const c of collectibles) {
      if (excludeFromLandmarks.has(c.id)) continue;
      const pt = toMap(c.transform.x, c.transform.z);
      if (pt.x < 4 || pt.x > 96 || pt.y < 4 || pt.y > 96) continue;
      plottedMarkers.push({
        id: c.id,
        x: pt.x,
        y: pt.y,
        color: '#facc15',
        isPlayer: false,
        kind: 'collectible',
      });
    }

    for (const m of markers) {
      const pt = toMap(m.transform.x, m.transform.z);
      const dist = Math.hypot(pt.x - 50, pt.y - 50);
      if (dist > 48) continue;
      plottedMarkers.push({
        id: m.id,
        x: pt.x,
        y: pt.y,
        color: m.tag === 'enemy' ? '#ef4444' : m.renderable.color,
        isPlayer: false,
        kind: 'marker',
      });
    }

    for (const lm of landmarks) {
      const rawPt = toMap(lm.transform.x, lm.transform.z);
      const clampedPt = clampToRadarRim(rawPt.x, rawPt.y, 7);
      const isGoal = lm.tag.toLowerCase() === 'goal' || Boolean(lm.components?.goal);
      plottedMarkers.push({
        id: lm.id,
        x: clampedPt.x,
        y: clampedPt.y,
        color: isGoal ? '#10b981' : '#38bdf8',
        isPlayer: false,
        kind: 'landmark',
        clamped: clampedPt.clamped,
      });
    }

    for (const p of players) {
      const pt = toMap(p.transform.x, p.transform.z);
      plottedMarkers.push({
        id: p.id,
        x: clamp(pt.x, 6, 94),
        y: clamp(pt.y, 6, 94),
        color: p.renderable.color || '#38bdf8',
        isPlayer: true,
        kind: 'player',
        headingDeg: headingFromRotationY(p.transform.rotationY),
      });
    }

    let currentZone: MinimapCircle | undefined;
    let finalZone: MinimapCircle | undefined;
    if (safeZone) {
      const center = toMap(safeZone.centerX, safeZone.centerZ);
      const curR = Math.max(0.5, safeZone.currentRadius ?? safeZone.startRadius ?? 40);
      const endR = Math.max(0.5, safeZone.endRadius ?? 10);
      currentZone = {
        cx: center.x,
        cy: center.y,
        r: (curR / span) * 100,
        color: safeZone.visualColor || '#38bdf8',
      };
      finalZone = {
        cx: center.x,
        cy: center.y,
        r: (endR / span) * 100,
        color: '#7dd3fc',
      };
    }

    return {
      mode: 'radar',
      hasTerrain,
      radarRange,
      trackPts: hasSplineTrack ? splinePoints.map((p) => toMap(p.x, p.z)) : [],
      terrainCells,
      markers: plottedMarkers,
      currentZone,
      finalZone,
      playerCoords,
    };
  }

  // ========== 2. 全体俯瞰モード（既存レース・バトロワ互換 + terrain3d 境界対応） ==========
  const rawTrackPts =
    splinePoints.length >= 2
      ? splinePoints
      : trackEntities.map((e) => ({ x: e.transform.x, z: e.transform.z }));

  const allCount =
    rawTrackPts.length +
    markers.length +
    players.length +
    landmarks.length +
    terrainEntities.length +
    (safeZone ? 1 : 0);

  if (allCount === 0) {
    return { mode: 'overview', hasTerrain: false, trackPts: [], terrainCells: [], markers: [] };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  let trackMinX = Infinity;
  let trackMaxX = -Infinity;
  let trackMinZ = Infinity;
  let trackMaxZ = -Infinity;
  for (const p of rawTrackPts) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) continue;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
    if (p.x < trackMinX) trackMinX = p.x;
    if (p.x > trackMaxX) trackMaxX = p.x;
    if (p.z < trackMinZ) trackMinZ = p.z;
    if (p.z > trackMaxZ) trackMaxZ = p.z;
  }

  // terrain3d がありスプラインコースが無い場合は地形全体をフレームに含める
  let combinedTerrainBounds: { minX: number; maxX: number; minZ: number; maxZ: number } | undefined;
  if (hasTerrain && !hasSplineTrack) {
    let tMinX = Infinity;
    let tMaxX = -Infinity;
    let tMinZ = Infinity;
    let tMaxZ = -Infinity;
    for (const t of terrainEntities) {
      const b = getTerrainBounds(t);
      if (b.minX < tMinX) tMinX = b.minX;
      if (b.maxX > tMaxX) tMaxX = b.maxX;
      if (b.minZ < tMinZ) tMinZ = b.minZ;
      if (b.maxZ > tMaxZ) tMaxZ = b.maxZ;
    }
    if (Number.isFinite(tMinX) && Number.isFinite(tMaxX)) {
      combinedTerrainBounds = { minX: tMinX, maxX: tMaxX, minZ: tMinZ, maxZ: tMaxZ };
      if (tMinX < minX) minX = tMinX;
      if (tMaxX > maxX) maxX = tMaxX;
      if (tMinZ < minZ) minZ = tMinZ;
      if (tMaxZ > maxZ) maxZ = tMaxZ;
    }
  }

  const hasTrackBounds = Number.isFinite(trackMinX) && Number.isFinite(trackMaxX);
  const markerMargin = 80;
  for (const e of [...markers, ...players, ...landmarks]) {
    const mx = e.transform.x;
    const mz = e.transform.z;
    if (!Number.isFinite(mx) || !Number.isFinite(mz)) continue;
    if (
      hasTrackBounds &&
      !combinedTerrainBounds &&
      (mx < trackMinX - markerMargin ||
        mx > trackMaxX + markerMargin ||
        mz < trackMinZ - markerMargin ||
        mz > trackMaxZ + markerMargin)
    ) {
      continue;
    }
    if (mx < minX) minX = mx;
    if (mx > maxX) maxX = mx;
    if (mz < minZ) minZ = mz;
    if (mz > maxZ) maxZ = mz;
  }

  if (safeZone) {
    const zr = Math.max(1, safeZone.startRadius ?? 40);
    if (safeZone.centerX - zr < minX) minX = safeZone.centerX - zr;
    if (safeZone.centerX + zr > maxX) maxX = safeZone.centerX + zr;
    if (safeZone.centerZ - zr < minZ) minZ = safeZone.centerZ - zr;
    if (safeZone.centerZ + zr > maxZ) maxZ = safeZone.centerZ + zr;
  }

  minX -= 16;
  maxX += 16;
  minZ -= 16;
  maxZ += 16;

  const span = Math.max(1, maxX - minX, maxZ - minZ);
  const padX = (span - (maxX - minX)) * 0.5;
  const padZ = (span - (maxZ - minZ)) * 0.5;

  const toMap = (x: number, z: number): { x: number; y: number } => ({
    x: ((x - minX + padX) / span) * 100,
    y: ((z - minZ + padZ) / span) * 100,
  });

  let currentZone: MinimapCircle | undefined;
  let finalZone: MinimapCircle | undefined;
  if (safeZone) {
    const center = toMap(safeZone.centerX, safeZone.centerZ);
    const curR = Math.max(0.5, safeZone.currentRadius ?? safeZone.startRadius ?? 40);
    const endR = Math.max(0.5, safeZone.endRadius ?? 10);
    currentZone = {
      cx: center.x,
      cy: center.y,
      r: (curR / span) * 100,
      color: safeZone.visualColor || '#38bdf8',
    };
    finalZone = {
      cx: center.x,
      cy: center.y,
      r: (endR / span) * 100,
      color: '#7dd3fc',
    };
  }

  const terrainCells = hasTerrain
    ? buildTerrainCells(allEntities, minX, minZ, span, padX, padZ, 12)
    : [];

  let terrainBoundsRect: { x: number; y: number; w: number; h: number } | undefined;
  if (combinedTerrainBounds) {
    const tl = toMap(combinedTerrainBounds.minX, combinedTerrainBounds.minZ);
    const br = toMap(combinedTerrainBounds.maxX, combinedTerrainBounds.maxZ);
    terrainBoundsRect = {
      x: tl.x,
      y: tl.y,
      w: Math.max(1, br.x - tl.x),
      h: Math.max(1, br.y - tl.y),
    };
  }

  const trackPts = rawTrackPts.map((p) => toMap(p.x, p.z));
  const plottedMarkers: MinimapMarker[] = [
    ...markers.map((e) => {
      const pt = toMap(e.transform.x, e.transform.z);
      return {
        id: e.id,
        x: pt.x,
        y: pt.y,
        color: e.renderable.color,
        isPlayer: false,
        kind: 'marker' as const,
      };
    }),
    ...landmarks.map((lm) => {
      const pt = toMap(lm.transform.x, lm.transform.z);
      const isGoal = lm.tag.toLowerCase() === 'goal' || Boolean(lm.components?.goal);
      return {
        id: lm.id,
        x: pt.x,
        y: pt.y,
        color: isGoal ? '#10b981' : '#38bdf8',
        isPlayer: false,
        kind: 'landmark' as const,
      };
    }),
    ...players.map((e) => {
      const pt = toMap(e.transform.x, e.transform.z);
      return {
        id: e.id,
        x: pt.x,
        y: pt.y,
        color: e.renderable.color,
        isPlayer: true,
        kind: 'player' as const,
        headingDeg: hasTerrain ? headingFromRotationY(e.transform.rotationY) : undefined,
      };
    }),
  ];

  return {
    mode: 'overview',
    hasTerrain,
    trackPts,
    terrainCells,
    terrainBoundsRect,
    markers: plottedMarkers,
    currentZone,
    finalZone,
    playerCoords,
  };
}
