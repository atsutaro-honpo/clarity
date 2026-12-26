import React from 'react';
import {
  createDefaultSplineRoadConfig,
  type Entity,
  type EntityUpdatePatch,
  type SplineControlPoint,
  type SplineRoadConfig,
} from '../../engine';
import { buttonStyle, inputStyle, labelStyle, parseNum, rowStyle } from './editorStyles';

export interface SplineRoadInspectorSectionProps {
  entity: Entity;
  onUpdateEntity: (id: string, patch: EntityUpdatePatch) => void;
}

export const SplineRoadInspectorSection: React.FC<SplineRoadInspectorSectionProps> = ({
  entity,
  onUpdateEntity,
}) => {
  const roadCfg: SplineRoadConfig =
    entity.renderable.splineRoad ??
    createDefaultSplineRoadConfig(entity.transform.x, entity.transform.y, entity.transform.z);

  const updateRoad = (patch: Partial<SplineRoadConfig>): void => {
    onUpdateEntity(entity.id, {
      renderable: {
        splineRoad: {
          ...roadCfg,
          ...patch,
        },
      },
    });
  };

  const updatePoint = (index: number, patch: Partial<SplineControlPoint>): void => {
    const nextPts = roadCfg.controlPoints.map((pt, i) =>
      i === index
        ? {
            ...pt,
            ...patch,
            ...(patch.meta !== undefined
              ? { meta: patch.meta }
              : pt.meta
                ? { meta: { ...pt.meta } }
                : {}),
          }
        : pt
    );
    updateRoad({ controlPoints: nextPts });
  };

  const addPoint = (): void => {
    const pts = roadCfg.controlPoints;
    let nextPt: SplineControlPoint;
    if (pts.length >= 2) {
      const last = pts[pts.length - 1];
      const first = pts[0];
      nextPt = {
        x: Number(((last.x + first.x) * 0.5).toFixed(1)),
        y: Number(((last.y + first.y) * 0.5).toFixed(1)),
        z: Number(((last.z + first.z) * 0.5).toFixed(1)),
        bankDeg: 0,
      };
    } else {
      nextPt = { x: 0, y: 0, z: 12, bankDeg: 0 };
    }
    updateRoad({ controlPoints: [...pts, nextPt] });
  };

  const removePoint = (index: number): void => {
    if (roadCfg.controlPoints.length <= 3) return;
    updateRoad({
      controlPoints: roadCfg.controlPoints.filter((_, i) => i !== index),
    });
  };

  return (
    <div
      style={{
        background: '#0f172a',
        border: '1px solid #334155',
        borderRadius: 6,
        padding: 8,
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: '#38bdf8' }}>
          🛣️ Spline Road Editor
        </span>
        <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11.5, color: '#cbd5e1' }}>
          <input
            type="checkbox"
            checked={roadCfg.closed ?? true}
            onChange={(e) => updateRoad({ closed: e.target.checked })}
          />
          Closed Loop
        </label>
      </div>

      <div style={rowStyle}>
        <label style={labelStyle}>
          ガードレール様式
          <select
            style={inputStyle}
            value={roadCfg.guardrailStyle ?? 'none'}
            onChange={(e) =>
              updateRoad({ guardrailStyle: e.target.value as 'none' | 'wood' })
            }
          >
            <option value="none">なし（反重力区間のみ）</option>
            <option value="wood">木製海岸フェンス（全周）</option>
          </select>
        </label>
      </div>

      <div style={rowStyle}>
        {(
          [
            ['roadWidth', 'Width', 16, 2, 0.5],
            ['curbWidth', 'Curb', 1.1, 0, 0.1],
            ['shoulderWidth', 'Shoulder', 2.2, 0, 0.2],
            ['thickness', 'Thick', 0.85, 0.2, 0.1],
            ['segments', 'Segs', 160, 24, 10],
          ] as const
        ).map(([key, label, fallback, min, step]) => (
          <label key={key} style={{ ...labelStyle, minWidth: 50, fontSize: 11 }}>
            {label}
            <input
              type="number"
              min={min}
              step={step}
              style={{ ...inputStyle, padding: '3px 5px', fontSize: 12 }}
              value={roadCfg[key] ?? fallback}
              onChange={(e) =>
                updateRoad({ [key]: Math.max(min, parseNum(e.target.value, fallback)) })
              }
            />
          </label>
        ))}
      </div>

      <div style={rowStyle}>
        {(
          [
            ['asphaltColor', 'Asphalt', '#334155'],
            ['curbColorA', 'Curb A', '#ef4444'],
            ['curbColorB', 'Curb B', '#f8fafc'],
            ['shoulderColor', 'Shoulder', '#4ade80'],
          ] as const
        ).map(([key, label, fallback]) => (
          <label key={key} style={{ ...labelStyle, minWidth: 46, fontSize: 11 }}>
            {label}
            <input
              type="color"
              style={{ ...inputStyle, padding: 1, height: 24 }}
              value={roadCfg[key] ?? fallback}
              onChange={(e) => updateRoad({ [key]: e.target.value })}
            />
          </label>
        ))}
      </div>

      <div
        style={{
          maxHeight: 220,
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
          paddingRight: 2,
        }}
      >
        {roadCfg.controlPoints.map((pt, idx) => (
          <div
            key={idx}
            style={{
              background: '#1e293b',
              borderRadius: 5,
              padding: '4px 6px',
              display: 'flex',
              flexDirection: 'column',
              gap: 3,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: '#cbd5e1' }}>
              <span>#{idx + 1}</span>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 10.5 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(pt.meta?.antiGravity)}
                    onChange={(e) =>
                      updatePoint(idx, {
                        meta: { ...(pt.meta ?? {}), antiGravity: e.target.checked },
                      })
                    }
                  />
                  AntiGrav
                </label>
                <button
                  type="button"
                  disabled={roadCfg.controlPoints.length <= 3}
                  style={{
                    ...buttonStyle(false, roadCfg.controlPoints.length <= 3),
                    flex: 'none',
                    minWidth: 0,
                    padding: '1px 5px',
                    fontSize: 10.5,
                    color: '#fca5a5',
                  }}
                  onClick={() => removePoint(idx)}
                >
                  ×
                </button>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 3 }}>
              {(['x', 'y', 'z'] as const).map((axis) => (
                <label key={axis} style={{ fontSize: 10, color: '#94a3b8' }}>
                  {axis.toUpperCase()}
                  <input
                    type="number"
                    step={1}
                    style={{ ...inputStyle, padding: '2px 4px', fontSize: 11.5 }}
                    value={Number(pt[axis].toFixed(1))}
                    onChange={(e) =>
                      updatePoint(idx, { [axis]: parseNum(e.target.value, pt[axis]) })
                    }
                  />
                </label>
              ))}
              <label style={{ fontSize: 10, color: '#94a3b8' }}>
                Bank°
                <input
                  type="number"
                  step={2}
                  style={{ ...inputStyle, padding: '2px 4px', fontSize: 11.5 }}
                  value={Number((pt.bankDeg ?? 0).toFixed(0))}
                  onChange={(e) =>
                    updatePoint(idx, { bankDeg: parseNum(e.target.value, pt.bankDeg ?? 0) })
                  }
                />
              </label>
            </div>
          </div>
        ))}
      </div>
      <button
        type="button"
        style={{ ...buttonStyle(false), width: '100%' }}
        onClick={addPoint}
      >
        + 制御点を追加 ({roadCfg.controlPoints.length} 点)
      </button>
    </div>
  );
};
