import React, { useState } from 'react';
import {
  TERRAIN_BIOMES,
  createDefaultTerrainConfig,
  type Entity,
  type EntityUpdatePatch,
  type TerrainBiome,
  type TerrainConfig,
} from '../../engine';
import { buttonStyle, inputStyle, labelStyle, parseNum } from './editorStyles';
import type { TerrainScatterPresetKey, TerrainScatterRequest } from './InspectorPanel';

export interface TerrainInspectorSectionProps {
  entity: Entity;
  onUpdateEntity: (id: string, patch: EntityUpdatePatch) => void;
  onScatterOnTerrain?: (req: TerrainScatterRequest) => {
    placedPoints: number;
    spawnedCount: number;
  };
}

export const TerrainInspectorSection: React.FC<TerrainInspectorSectionProps> = ({
  entity,
  onUpdateEntity,
  onScatterOnTerrain,
}) => {
  const [scatterPreset, setScatterPreset] = useState<TerrainScatterPresetKey>('mix_forest');
  const [scatterCount, setScatterCount] = useState<number>(30);
  const [scatterSpacing, setScatterSpacing] = useState<number>(12);
  const [scatterMaxSlope, setScatterMaxSlope] = useState<number>(30);
  const [scatterSeedOffset, setScatterSeedOffset] = useState<number>(1);
  const [scatterStatus, setScatterStatus] = useState<string>('');

  const tCfg: TerrainConfig = {
    ...createDefaultTerrainConfig(),
    ...entity.renderable.terrain,
  };
  const updateTerrain = (patch: Partial<TerrainConfig>): void => {
    onUpdateEntity(entity.id, {
      renderable: {
        terrain: {
          ...tCfg,
          ...patch,
        },
      },
    });
  };

  return (
    <div
      style={{
        border: '1px solid #166534',
        background: '#052e16',
        borderRadius: 8,
        padding: 8,
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: '#86efac' }}>
          🏔️ 広大ハイトマップ地形 (terrain3d)
        </span>
        <button
          type="button"
          style={buttonStyle(false)}
          onClick={() => updateTerrain({ seed: Math.floor(Math.random() * 99999) + 1 })}
        >
          🎲 ランダム生成
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
        <label style={labelStyle}>
          バイオーム
          <select
            style={inputStyle}
            value={tCfg.biome ?? 'grassland'}
            onChange={(e) => updateTerrain({ biome: e.target.value as TerrainBiome })}
          >
            {TERRAIN_BIOMES.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </label>
        <label style={labelStyle}>
          シード値 (seed)
          <input
            type="number"
            step={1}
            style={inputStyle}
            value={tCfg.seed}
            onChange={(e) => updateTerrain({ seed: parseNum(e.target.value, tCfg.seed) })}
          />
        </label>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
        <label style={labelStyle}>
          幅 X (m)
          <input
            type="number"
            min={16}
            max={2000}
            step={10}
            style={inputStyle}
            value={tCfg.width}
            onChange={(e) =>
              updateTerrain({ width: Math.max(16, parseNum(e.target.value, tCfg.width)) })
            }
          />
        </label>
        <label style={labelStyle}>
          奥行 Z (m)
          <input
            type="number"
            min={16}
            max={2000}
            step={10}
            style={inputStyle}
            value={tCfg.depth}
            onChange={(e) =>
              updateTerrain({ depth: Math.max(16, parseNum(e.target.value, tCfg.depth)) })
            }
          />
        </label>
        <label style={labelStyle}>
          高低差 (m)
          <input
            type="number"
            min={0}
            max={200}
            step={1}
            style={inputStyle}
            value={tCfg.heightScale}
            onChange={(e) =>
              updateTerrain({ heightScale: Math.max(0, parseNum(e.target.value, tCfg.heightScale)) })
            }
          />
        </label>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
        <label style={labelStyle}>
          中央平坦半径
          <input
            type="number"
            min={0}
            max={200}
            step={2}
            style={inputStyle}
            value={tCfg.flatCenterRadius ?? 18}
            onChange={(e) =>
              updateTerrain({
                flatCenterRadius: Math.max(0, parseNum(e.target.value, tCfg.flatCenterRadius ?? 18)),
              })
            }
          />
        </label>
        <label style={labelStyle}>
          細かさ (seg)
          <input
            type="number"
            min={16}
            max={192}
            step={8}
            style={inputStyle}
            value={tCfg.segments ?? 96}
            onChange={(e) =>
              updateTerrain({
                segments: Math.max(
                  16,
                  Math.min(192, Math.round(parseNum(e.target.value, tCfg.segments ?? 96)))
                ),
              })
            }
          />
        </label>
        <label style={labelStyle}>
          周波数
          <input
            type="number"
            min={0.002}
            max={0.15}
            step={0.002}
            style={inputStyle}
            value={tCfg.frequency ?? 0.012}
            onChange={(e) =>
              updateTerrain({
                frequency: Math.max(0.001, parseNum(e.target.value, tCfg.frequency ?? 0.012)),
              })
            }
          />
        </label>
      </div>

      {onScatterOnTerrain && (
        <div
          style={{
            marginTop: 4,
            paddingTop: 8,
            borderTop: '1px solid #14532d',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <span style={{ fontSize: 11.5, fontWeight: 700, color: '#bbf7d0' }}>
            🌲 この地形にオブジェクトを自動配置
          </span>
          <label style={labelStyle}>
            配置する種類
            <select
              style={inputStyle}
              value={scatterPreset}
              onChange={(e) => setScatterPreset(e.target.value as TerrainScatterPresetKey)}
            >
              <option value="mix_forest">🌲🪨 自然ミックス（木・岩・茂み）</option>
              <option value="tree_oak">🌳 オークの木</option>
              <option value="tree_pine">🌲 針葉樹（松）</option>
              <option value="tree_palm">🌴 ヤシの木</option>
              <option value="boulder">🪨 岩・巨石</option>
              <option value="bush">🌿 茂み・低木</option>
              <option value="gimmick_coin">🪙 コイン</option>
              <option value="treasure_chest">🧰 宝箱</option>
            </select>
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
            <label style={labelStyle}>
              個数
              <input
                type="number"
                min={1}
                max={120}
                step={5}
                style={inputStyle}
                value={scatterCount}
                onChange={(e) =>
                  setScatterCount(Math.max(1, Math.min(120, Math.round(parseNum(e.target.value, 30)))))
                }
              />
            </label>
            <label style={labelStyle}>
              間隔 (m)
              <input
                type="number"
                min={2}
                max={40}
                step={1}
                style={inputStyle}
                value={scatterSpacing}
                onChange={(e) =>
                  setScatterSpacing(Math.max(2, Math.min(40, parseNum(e.target.value, 12))))
                }
              />
            </label>
            <label style={labelStyle}>
              最大傾斜 (°)
              <input
                type="number"
                min={5}
                max={60}
                step={2}
                style={inputStyle}
                value={scatterMaxSlope}
                onChange={(e) =>
                  setScatterMaxSlope(Math.max(5, Math.min(60, parseNum(e.target.value, 30))))
                }
              />
            </label>
          </div>
          <button
            type="button"
            style={{
              ...buttonStyle(true),
              width: '100%',
              padding: '6px 10px',
              fontSize: 12,
              background: '#15803d',
              borderColor: '#22c55e',
              color: '#f0fdf4',
            }}
            data-help-title="地形に自動配置"
            data-help="中央平坦エリアや急斜面・既存オブジェクトを避けながら、地形の地表にぴったり合わせて一括配置します（Ctrl+Z でまとめて取り消し可能）。"
            onClick={() => {
              const nextSeed = (tCfg.seed * 97 + scatterSeedOffset * 131) & 0x7fffffff;
              setScatterSeedOffset((v) => v + 1);
              const res = onScatterOnTerrain({
                terrainId: entity.id,
                preset: scatterPreset,
                count: scatterCount,
                minSpacing: scatterSpacing,
                maxSlopeDeg: scatterMaxSlope,
                seed: nextSeed,
              });
              setScatterStatus(
                res.placedPoints > 0
                  ? `${res.placedPoints} か所（${res.spawnedCount} パーツ）を配置しました — Ctrl+Z で取り消し可`
                  : '配置できる平坦な空きスペースが見つかりませんでした（間隔や傾斜を緩めてください）'
              );
            }}
          >
            ✨ 地形に自動配置する
          </button>
          {scatterStatus && (
            <div style={{ fontSize: 11, color: '#86efac', lineHeight: 1.4 }}>
              {scatterStatus}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
