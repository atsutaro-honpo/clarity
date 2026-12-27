import React, { useEffect, useId, useRef, useState } from 'react';
import {
  computeMinimapPlot,
  type MinimapPlot,
  type Scene,
  type UIWidget,
} from '../engine';

export interface MinimapWidgetProps {
  widget: UIWidget;
  getScene: () => Scene | null;
  isMobile?: boolean;
}

const EMPTY_PLOT: MinimapPlot = {
  mode: 'overview',
  hasTerrain: false,
  trackPts: [],
  terrainCells: [],
  markers: [],
};

export const MinimapWidget: React.FC<MinimapWidgetProps> = ({ widget, getScene, isMobile = false }) => {
  const [plot, setPlot] = useState<MinimapPlot>(EMPTY_PLOT);
  const getSceneRef = useRef(getScene);
  getSceneRef.current = getScene;
  const widgetRef = useRef(widget);
  widgetRef.current = widget;
  const clipId = useId();

  useEffect(() => {
    const updatePlot = (): void => {
      const scene = getSceneRef.current();
      if (!scene) return;
      setPlot(computeMinimapPlot(scene, widgetRef.current));
    };

    updatePlot();
    const timer = window.setInterval(updatePlot, 100);
    return () => window.clearInterval(timer);
  }, [
    widget.trackTag,
    widget.playerTag,
    widget.markerTag,
    widget.landmarkTag,
    widget.minimapMode,
    widget.radarRange,
  ]);

  const poly = plot.trackPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const isRadar = plot.mode === 'radar';
  const size = isMobile ? 100 : 152;
  const maxOffset = size + 10;

  return (
    <div
      style={{
        position: 'absolute',
        left: `clamp(8px, ${widget.x}%, calc(100% - ${maxOffset}px))`,
        top: `clamp(${isMobile ? 54 : 8}px, ${widget.y}%, calc(100% - ${maxOffset + (isRadar ? 18 : 0)}px))`,
        width: size,
        borderRadius: isRadar ? 14 : isMobile ? 10 : 12,
        background: widget.color || 'rgba(15, 23, 42, 0.84)',
        border: isRadar
          ? '1px solid rgba(56, 189, 248, 0.65)'
          : '1px solid rgba(56, 189, 248, 0.45)',
        boxShadow: '0 8px 22px rgba(2, 6, 23, 0.48)',
        padding: isMobile ? 4 : 6,
        pointerEvents: 'none',
        zIndex: 5,
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
      }}
    >
      <div style={{ width: '100%', height: size - (isMobile ? 8 : 12), position: 'relative' }}>
        <svg viewBox="0 0 100 100" style={{ width: '100%', height: '100%', display: 'block' }}>
          <defs>
            {isRadar && (
              <clipPath id={clipId}>
                <circle cx="50" cy="50" r="47" />
              </clipPath>
            )}
          </defs>

          <g clipPath={isRadar ? `url(#${clipId})` : undefined}>
            {/* terrain3d 標高シェーディンググリッド */}
            {plot.terrainCells.map((cell, idx) => (
              <rect
                key={`tc-${idx}`}
                x={cell.x}
                y={cell.y}
                width={cell.w}
                height={cell.h}
                fill={cell.color}
              />
            ))}

            {/* 全体俯瞰時の地形外枠 */}
            {plot.terrainBoundsRect && (
              <rect
                x={plot.terrainBoundsRect.x}
                y={plot.terrainBoundsRect.y}
                width={plot.terrainBoundsRect.w}
                height={plot.terrainBoundsRect.h}
                fill="none"
                stroke="rgba(148, 163, 184, 0.45)"
                strokeWidth="0.9"
                strokeDasharray="2.5 2"
              />
            )}

            {/* レーダー同心円・十字線 */}
            {isRadar && (
              <g stroke="rgba(148, 163, 184, 0.28)" strokeWidth="0.6" fill="none">
                <circle cx="50" cy="50" r="24" strokeDasharray="2 2" />
                <circle cx="50" cy="50" r="46" />
                <line x1="50" y1="6" x2="50" y2="94" strokeOpacity="0.22" />
                <line x1="6" y1="50" x2="94" y2="50" strokeOpacity="0.22" />
              </g>
            )}

            {/* コース外形線 */}
            {poly && (
              <polygon
                points={poly}
                fill="none"
                stroke="#64748b"
                strokeWidth="4.5"
                strokeLinejoin="round"
              />
            )}

            {/* SafeZone 円 */}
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

            {/* 収集物 / 敵 / ランドマーク / プレイヤー */}
            {plot.markers.map((m) => {
              if (m.isPlayer && m.headingDeg !== undefined) {
                return (
                  <g
                    key={m.id}
                    transform={`translate(${m.x.toFixed(1)}, ${m.y.toFixed(1)}) rotate(${m.headingDeg.toFixed(1)})`}
                  >
                    <polygon
                      points="0,-5.4 3.8,4.2 0,2.2 -3.8,4.2"
                      fill="#38bdf8"
                      stroke="#ffffff"
                      strokeWidth="1.1"
                      strokeLinejoin="round"
                    />
                  </g>
                );
              }
              if (m.kind === 'landmark') {
                return (
                  <g key={m.id} transform={`translate(${m.x.toFixed(1)}, ${m.y.toFixed(1)})`}>
                    {m.clamped && (
                      <circle
                        cx="0"
                        cy="0"
                        r="5.2"
                        fill="none"
                        stroke={m.color}
                        strokeWidth="0.9"
                        strokeOpacity="0.7"
                      />
                    )}
                    <polygon
                      points="0,-3.8 3.8,0 0,3.8 -3.8,0"
                      fill={m.color}
                      stroke="#ffffff"
                      strokeWidth="0.9"
                    />
                  </g>
                );
              }
              if (m.kind === 'collectible') {
                return (
                  <circle
                    key={m.id}
                    cx={m.x}
                    cy={m.y}
                    r={2.1}
                    fill={m.color}
                    stroke="#0f172a"
                    strokeWidth={0.7}
                  />
                );
              }
              return (
                <circle
                  key={m.id}
                  cx={m.x}
                  cy={m.y}
                  r={m.isPlayer ? 4.4 : 2.7}
                  fill={m.color}
                  stroke={m.isPlayer ? '#ffffff' : '#0f172a'}
                  strokeWidth={m.isPlayer ? 1.5 : 0.8}
                />
              );
            })}
          </g>

          {/* レーダー外枠 ＆ コンパス方位 N / E / S / W */}
          {isRadar && (
            <g>
              <circle
                cx="50"
                cy="50"
                r="47"
                fill="none"
                stroke="rgba(56, 189, 248, 0.55)"
                strokeWidth="1.1"
              />
              <text x="50" y="9.5" textAnchor="middle" fill="#7dd3fc" fontSize="7.2" fontWeight="800">
                N
              </text>
              <text x="92" y="52.4" textAnchor="middle" fill="#94a3b8" fontSize="6.4" fontWeight="700">
                E
              </text>
              <text x="50" y="95.5" textAnchor="middle" fill="#94a3b8" fontSize="6.4" fontWeight="700">
                S
              </text>
              <text x="8" y="52.4" textAnchor="middle" fill="#94a3b8" fontSize="6.4" fontWeight="700">
                W
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* レーダーモード時の現在座標＆標高フッター */}
      {isRadar && plot.playerCoords && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: isMobile ? 9 : 10,
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            color: '#cbd5e1',
            padding: '0 2px',
            lineHeight: 1.15,
          }}
        >
          <span>
            {plot.playerCoords.x},{plot.playerCoords.z}
          </span>
          <span style={{ color: '#7dd3fc' }}>
            ⛰ {plot.playerCoords.y}m
          </span>
        </div>
      )}
    </div>
  );
};
