import React, { useEffect, useRef, useState } from 'react';
import {
  SplinePath,
  getComponent,
  type EntityComponentData,
  type Scene,
  type UIWidget,
} from '../engine';

interface MinimapZoneOverlay extends EntityComponentData {
  centerX: number;
  centerZ: number;
  startRadius?: number;
  currentRadius?: number;
  endRadius?: number;
  visualColor?: string;
}

export interface MinimapWidgetProps {
  widget: UIWidget;
  getScene: () => Scene | null;
  isMobile?: boolean;
}

interface MinimapCircle {
  cx: number;
  cy: number;
  r: number;
  color: string;
}

interface MinimapPlot {
  trackPts: Array<{ x: number; y: number }>;
  markers: Array<{ id: string; x: number; y: number; color: string; isPlayer: boolean }>;
  currentZone?: MinimapCircle;
  finalZone?: MinimapCircle;
}

export const MinimapWidget: React.FC<MinimapWidgetProps> = ({ widget, getScene, isMobile = false }) => {
  const [plot, setPlot] = useState<MinimapPlot>({ trackPts: [], markers: [] });
  const getSceneRef = useRef(getScene);
  getSceneRef.current = getScene;

  useEffect(() => {
    const updatePlot = (): void => {
      const scene = getSceneRef.current();
      if (!scene) return;

      const trackTag = widget.trackTag || 'road';
      const playerTag = widget.playerTag || 'player';
      const markerTag = widget.markerTag || 'ai_kart';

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

      const rawTrackPts =
        splinePoints.length >= 2
          ? splinePoints
          : trackEntities.map((e) => ({ x: e.transform.x, z: e.transform.z }));

      const allCount = rawTrackPts.length + markers.length + players.length + (safeZone ? 1 : 0);
      if (allCount === 0) {
        setPlot({ trackPts: [], markers: [] });
        return;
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
      const hasTrackBounds = Number.isFinite(trackMinX) && Number.isFinite(trackMaxX);
      const markerMargin = 80;
      for (const e of [...markers, ...players]) {
        const mx = e.transform.x;
        const mz = e.transform.z;
        if (!Number.isFinite(mx) || !Number.isFinite(mz)) continue;
        if (
          hasTrackBounds &&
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

      const trackPts = rawTrackPts.map((p) => toMap(p.x, p.z));
      const plottedMarkers = [
        ...markers.map((e) => {
          const pt = toMap(e.transform.x, e.transform.z);
          return { id: e.id, x: pt.x, y: pt.y, color: e.renderable.color, isPlayer: false };
        }),
        ...players.map((e) => {
          const pt = toMap(e.transform.x, e.transform.z);
          return { id: e.id, x: pt.x, y: pt.y, color: e.renderable.color, isPlayer: true };
        }),
      ];

      setPlot({ trackPts, markers: plottedMarkers, currentZone, finalZone });
    };

    updatePlot();
    const timer = window.setInterval(updatePlot, 100);
    return () => window.clearInterval(timer);
  }, [widget.trackTag, widget.playerTag, widget.markerTag]);

  const poly = plot.trackPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  const size = isMobile ? 96 : 146;
  const maxOffset = size + 8;

  return (
    <div
      style={{
        position: 'absolute',
        left: `clamp(8px, ${widget.x}%, calc(100% - ${maxOffset}px))`,
        top: `clamp(${isMobile ? 54 : 8}px, ${widget.y}%, calc(100% - ${maxOffset}px))`,
        width: size,
        height: size,
        borderRadius: isMobile ? 10 : 12,
        background: widget.color || 'rgba(15, 23, 42, 0.8)',
        border: '1px solid rgba(56, 189, 248, 0.45)',
        padding: isMobile ? 4 : 6,
        pointerEvents: 'none',
        zIndex: 5,
      }}
    >
      <svg viewBox="0 0 100 100" style={{ width: '100%', height: '100%' }}>
        {poly && (
          <polygon
            points={poly}
            fill="none"
            stroke="#64748b"
            strokeWidth="4.5"
            strokeLinejoin="round"
          />
        )}
        {plot.currentZone && (
          <circle
            cx={plot.currentZone.cx}
            cy={plot.currentZone.cy}
            r={plot.currentZone.r}
            fill="rgba(56, 189, 248, 0.08)"
            stroke="#ffffff"
            strokeWidth="1.6"
          />
        )}
        {plot.finalZone && (
          <circle
            cx={plot.finalZone.cx}
            cy={plot.finalZone.cy}
            r={plot.finalZone.r}
            fill="none"
            stroke={plot.finalZone.color}
            strokeWidth="1.2"
            strokeDasharray="3 2"
          />
        )}
        {plot.markers.map((m) => (
          <circle
            key={m.id}
            cx={m.x}
            cy={m.y}
            r={m.isPlayer ? 4.4 : 2.7}
            fill={m.color}
            stroke={m.isPlayer ? '#ffffff' : '#0f172a'}
            strokeWidth={m.isPlayer ? 1.5 : 0.8}
          />
        ))}
      </svg>
    </div>
  );
};
