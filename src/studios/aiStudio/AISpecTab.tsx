import React, { useMemo, useState } from 'react';
import {
  CHARACTER_PRESETS,
  generateAISpecMarkdown,
  type AISpecAssetEntry,
  type AISpecWorldPresetEntry,
  type CharacterAppearance,
} from '../../engine';
import {
  TIME_OF_DAY_PRESETS,
  WORLD_BIOME_PRESETS,
  type TimeOfDayKey,
  type WorldBiomeKey,
} from '../../games/WorldPresets';
import {
  createActionBtnStyle,
  createCardStyle,
  writeClipboardOrFallback,
} from './shared';

export interface AISpecTabProps {
  isMobile: boolean;
  assetEntries: readonly AISpecAssetEntry[];
  worldPresetEntries: readonly AISpecWorldPresetEntry[];
  onSpawnPresetCharacter: (name: string, appearance: CharacterAppearance) => void;
  onLoadWorldPreset: (biome: WorldBiomeKey, timeOfDay: TimeOfDayKey) => void;
}

export const AISpecTab: React.FC<AISpecTabProps> = ({
  isMobile,
  assetEntries,
  worldPresetEntries,
  onSpawnPresetCharacter,
  onLoadWorldPreset,
}) => {
  const [specFullPacks, setSpecFullPacks] = useState(false);
  const [selectedTimeOfDay, setSelectedTimeOfDay] = useState<TimeOfDayKey>('day');
  const [specStatus, setSpecStatus] = useState<string | null>(null);

  const cardStyle = createCardStyle(isMobile);
  const actionBtn = (bg: string, border: string, color = '#ffffff') =>
    createActionBtnStyle(isMobile, false, bg, border, color);

  const specMarkdown = useMemo(
    () =>
      generateAISpecMarkdown({
        includePacks: specFullPacks ? ['core', 'voxel', 'royale'] : ['core'],
        assets: specFullPacks ? assetEntries : undefined,
        worldPresets: worldPresetEntries,
      }),
    [assetEntries, specFullPacks, worldPresetEntries]
  );

  return (
    <>
      {/* Live AI Spec */}
      <div style={cardStyle}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            marginBottom: 8,
          }}
        >
          <span style={{ fontSize: 12.5, fontWeight: 700, color: '#7dd3fc' }}>
            📖 リアルタイム AI 仕様書（コードから自動生成）
          </span>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setSpecFullPacks(false)}
              style={{
                padding: '4px 9px',
                borderRadius: 7,
                border: `1px solid ${!specFullPacks ? '#38bdf8' : '#334155'}`,
                background: !specFullPacks ? '#0c4a6e' : 'rgba(15, 23, 42, 0.7)',
                color: !specFullPacks ? '#e0f2fe' : '#94a3b8',
                fontSize: 11.5,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Core のみ
            </button>
            <button
              type="button"
              onClick={() => setSpecFullPacks(true)}
              style={{
                padding: '4px 9px',
                borderRadius: 7,
                border: `1px solid ${specFullPacks ? '#10b981' : '#334155'}`,
                background: specFullPacks ? '#064e3b' : 'rgba(15, 23, 42, 0.7)',
                color: specFullPacks ? '#a7f3d0' : '#94a3b8',
                fontSize: 11.5,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              全パック + Assets
            </button>
            <button
              type="button"
              onClick={() =>
                writeClipboardOrFallback(specMarkdown, (ok) =>
                  setSpecStatus(ok ? '仕様書 Markdown をコピーしました！' : 'コピーに失敗しました')
                )
              }
              style={actionBtn('linear-gradient(135deg, #0284c7, #4f46e5)', '#38bdf8')}
            >
              📋 仕様書コピー
            </button>
          </div>
        </div>
        {specStatus && (
          <div style={{ fontSize: 11.5, color: '#86efac', marginBottom: 6 }}>{specStatus}</div>
        )}
        <pre
          style={{
            margin: 0,
            maxHeight: 220,
            overflow: 'auto',
            padding: 10,
            borderRadius: 8,
            background: 'rgba(2, 6, 23, 0.92)',
            border: '1px solid #334155',
            fontSize: 11,
            lineHeight: 1.45,
            color: '#cbd5e1',
            whiteSpace: 'pre-wrap',
          }}
        >
          {specMarkdown}
        </pre>
      </div>

      {/* Character Presets */}
      <div style={cardStyle}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: '#e2e8f0', marginBottom: 8 }}>
          🧑 Character Studio プリセット一覧（全 {CHARACTER_PRESETS.length} 種）
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, minmax(0, 1fr))',
            gap: 8,
          }}
        >
          {CHARACTER_PRESETS.map((preset) => {
            const prop = preset.appearance.proportions ?? 'blocky';
            return (
              <div
                key={preset.id}
                style={{
                  padding: 9,
                  borderRadius: 9,
                  border: '1px solid rgba(148, 163, 184, 0.22)',
                  background: 'rgba(30, 41, 59, 0.62)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 6,
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <span style={{ fontSize: 12.5, fontWeight: 700 }}>
                      {preset.emoji} {preset.label}
                    </span>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 700,
                        padding: '1px 6px',
                        borderRadius: 999,
                        background:
                          prop === 'beast'
                            ? 'rgba(239, 68, 68, 0.22)'
                            : prop === 'chibi'
                              ? 'rgba(245, 158, 11, 0.24)'
                              : prop === 'animal'
                                ? 'rgba(16, 185, 129, 0.22)'
                                : prop === 'heroic'
                                  ? 'rgba(56, 189, 248, 0.22)'
                                  : 'rgba(148, 163, 184, 0.2)',
                        color:
                          prop === 'beast'
                            ? '#fca5a5'
                            : prop === 'chibi'
                              ? '#fde047'
                              : prop === 'animal'
                                ? '#6ee7b7'
                                : prop === 'heroic'
                                  ? '#7dd3fc'
                                  : '#e2e8f0',
                      }}
                    >
                      {prop}
                    </span>
                  </div>
                  <div style={{ fontSize: 10.5, color: '#94a3b8', fontFamily: 'ui-monospace, monospace', marginTop: 2 }}>
                    id: {preset.id}
                  </div>
                  <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 2 }}>
                    {preset.description}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSpawnPresetCharacter(preset.label, preset.appearance);
                    setSpecStatus(`「${preset.label}」(${preset.id}) をシーンに配置しました！`);
                  }}
                  style={{
                    padding: '5px 8px',
                    borderRadius: 7,
                    border: '1px solid #38bdf8',
                    background: 'rgba(12, 74, 110, 0.72)',
                    color: '#e0f2fe',
                    fontSize: 11.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  ＋ シーンに配置
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* World Biome Presets */}
      <div style={cardStyle}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            marginBottom: 8,
          }}
        >
          <span style={{ fontSize: 12.5, fontWeight: 700, color: '#e2e8f0' }}>
            🌄 ワールド地形プリセット（{WORLD_BIOME_PRESETS.length} バイオーム × {TIME_OF_DAY_PRESETS.length} 時間帯）
          </span>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            {TIME_OF_DAY_PRESETS.map((tod) => (
              <button
                key={tod.key}
                type="button"
                onClick={() => setSelectedTimeOfDay(tod.key)}
                style={{
                  padding: '3px 8px',
                  borderRadius: 999,
                  border: `1px solid ${selectedTimeOfDay === tod.key ? '#f59e0b' : '#334155'}`,
                  background:
                    selectedTimeOfDay === tod.key
                      ? 'rgba(146, 64, 14, 0.75)'
                      : 'rgba(15, 23, 42, 0.65)',
                  color: selectedTimeOfDay === tod.key ? '#fef3c7' : '#cbd5e1',
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {tod.emoji} {tod.label}
              </button>
            ))}
          </div>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, minmax(0, 1fr))',
            gap: 8,
          }}
        >
          {WORLD_BIOME_PRESETS.map((biome) => (
            <div
              key={biome.key}
              style={{
                padding: 9,
                borderRadius: 9,
                border: '1px solid rgba(148, 163, 184, 0.22)',
                background: 'rgba(30, 41, 59, 0.62)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 6,
              }}
            >
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 700 }}>
                  {biome.emoji} {biome.label}
                </div>
                <div style={{ fontSize: 10.5, color: '#94a3b8', fontFamily: 'ui-monospace, monospace' }}>
                  biome: {biome.key}
                </div>
                <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 2 }}>
                  {biome.description}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onLoadWorldPreset(biome.key, selectedTimeOfDay);
                  setSpecStatus(
                    `ワールド「${biome.label}」(${selectedTimeOfDay}) を読み込みました！`
                  );
                }}
                style={{
                  padding: '5px 8px',
                  borderRadius: 7,
                  border: '1px solid #10b981',
                  background: 'rgba(6, 78, 59, 0.72)',
                  color: '#d1fae5',
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                🌄 ワールド読込
              </button>
            </div>
          ))}
        </div>
      </div>
    </>
  );
};
