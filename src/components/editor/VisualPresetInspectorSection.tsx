import React from 'react';
import {
  VISUAL_PRESET_CATALOG,
  VISUAL_PRESET_CATEGORIES,
  getVisualPresetMeta,
  type Entity,
  type EntityUpdatePatch,
  type VisualPresetId,
} from '../../engine';
import { buttonStyle, inputStyle, labelStyle, rowStyle } from './editorStyles';

export interface VisualPresetInspectorSectionProps {
  entity: Entity;
  onUpdateEntity: (id: string, patch: EntityUpdatePatch) => void;
}

const ELIGIBLE_SHAPES = new Set([
  'box3d',
  'sphere3d',
  'cylinder3d',
  'cone3d',
  'capsule3d',
  'torus3d',
]);

export const VisualPresetInspectorSection: React.FC<VisualPresetInspectorSectionProps> = ({
  entity,
  onUpdateEntity,
}) => {
  if (!ELIGIBLE_SHAPES.has(entity.renderable.type)) return null;

  const currentId = entity.renderable.visualPreset;
  const currentMeta = currentId ? getVisualPresetMeta(currentId) : undefined;

  return (
    <div
      style={{
        background: '#0f172a',
        border: currentId ? '1px solid #0284c7' : '1px solid #334155',
        borderRadius: 8,
        padding: 8,
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: '#38bdf8' }}>
          ✨ 3D ビジュアルプリセット
        </span>
        {currentMeta && (
          <button
            type="button"
            style={{
              ...buttonStyle(false),
              flex: 'none',
              padding: '2px 7px',
              fontSize: 10.5,
            }}
            title="プリセット推奨のサイズ・カラーを適用"
            onClick={() =>
              onUpdateEntity(entity.id, {
                transform: {
                  width: currentMeta.defaultSize.width,
                  height: currentMeta.defaultSize.height,
                  depth: currentMeta.defaultSize.depth,
                },
                renderable: {
                  color: currentMeta.defaultColor,
                  visualAccent: currentMeta.defaultAccent,
                },
              })
            }
          >
            推奨サイズ適用
          </button>
        )}
      </div>

      <div style={rowStyle}>
        <label style={labelStyle}>
          3Dモデル
          <select
            style={inputStyle}
            value={currentId ?? ''}
            onChange={(e) => {
              const val = (e.target.value || undefined) as VisualPresetId | undefined;
              const meta = val ? getVisualPresetMeta(val) : undefined;
              onUpdateEntity(entity.id, {
                renderable: {
                  visualPreset: val,
                  ...(meta && !entity.renderable.visualAccent
                    ? { visualAccent: meta.defaultAccent }
                    : {}),
                },
              });
            }}
          >
            <option value="">(標準プリミティブ)</option>
            {VISUAL_PRESET_CATEGORIES.map((cat) => {
              const items = VISUAL_PRESET_CATALOG.filter((p) => p.category === cat.key);
              if (items.length === 0) return null;
              return (
                <optgroup key={cat.key} label={`${cat.emoji} ${cat.label}`}>
                  {items.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.emoji} {p.label} ({p.id})
                    </option>
                  ))}
                </optgroup>
              );
            })}
          </select>
        </label>

        {currentId && (
          <label style={{ ...labelStyle, maxWidth: 68 }}>
            サブ色
            <input
              type="color"
              style={{ ...inputStyle, padding: 1, height: 26 }}
              value={entity.renderable.visualAccent ?? currentMeta?.defaultAccent ?? '#f8fafc'}
              onChange={(e) =>
                onUpdateEntity(entity.id, {
                  renderable: { visualAccent: e.target.value },
                })
              }
            />
          </label>
        )}
      </div>

      {currentMeta && (
        <div style={{ fontSize: 11, color: '#94a3b8', lineHeight: 1.4 }}>
          {currentMeta.description}
        </div>
      )}
    </div>
  );
};
