import React, { useEffect, useRef, useState } from 'react';
import {
  ALL_BEHAVIOR_PACKS,
  BEHAVIOR_CATALOG,
  BEHAVIOR_PACK_META,
  BEHAVIOR_PYTHON_EQUIVALENTS,
  type BehaviorKey,
  type BlueprintAction,
  type BlueprintActionType,
  type BlueprintBehavior,
  type BlueprintEvent,
  type BlueprintOperator,
  type BlueprintRule,
  type ColliderShape,
  DEFAULT_CHARACTER_APPEARANCE,
  type Entity,
  type EntityComponentData,
  type EntityUpdatePatch,
  PHYSICS_FEEL_PRESETS,
  type PathFollowerBehavior,
  type RenderableType,
  SCRIPT_TEMPLATES,
  type ScriptBehavior,
  type StoredModelAssetMeta,
  type VariableValue,
  VOXEL_BLOCK_META,
  VOXEL_HOTBAR_PRESETS,
  type VoxelBlockPreset,
  createDefaultBehavior,
  createDefaultSplineRoadConfig,
  createDefaultTerrainConfig,
  generateEntityId,
  listModelAssetsInLibrary,
  onModelLibraryChange,
  sampleSceneTerrainHeight,
  saveModelAssetToLibrary,
} from '../../engine';
import { CodeEditor } from '../CodeEditor';
import {
  type UIExperienceMode,
  buttonStyle,
  inputStyle,
  labelStyle,
  parseNum,
  rowStyle,
  sectionStyle,
  sectionTitleStyle,
} from './editorStyles';
import { SplineRoadInspectorSection } from './SplineRoadInspectorSection';
import { TerrainInspectorSection } from './TerrainInspectorSection';
import { VisualPresetInspectorSection } from './VisualPresetInspectorSection';

export type TerrainScatterPresetKey =
  | 'mix_forest'
  | 'tree_oak'
  | 'tree_pine'
  | 'tree_palm'
  | 'boulder'
  | 'bush'
  | 'gimmick_coin'
  | 'treasure_chest';

export interface TerrainScatterRequest {
  terrainId: string;
  preset: TerrainScatterPresetKey;
  count: number;
  minSpacing: number;
  maxSlopeDeg: number;
  seed: number;
}

export interface InspectorPanelProps {
  entity: Entity;
  allEntities: readonly Entity[];
  uiMode?: UIExperienceMode;
  onUpdateEntity: (id: string, patch: EntityUpdatePatch) => void;
  onSetEntityParent: (childId: string, parentId: string | null) => void;
  onSetEntityComponent: (id: string, key: string, data: EntityComponentData) => void;
  onRemoveEntityComponent: (id: string, key: string) => void;
  onDuplicateEntity: (id: string) => void;
  onRemoveEntity: (id: string) => void;
  onSavePrefab: (entityId: string, name: string) => void;
  onOpenCharacterStudio: (entityId?: string) => void;
  onOpenScriptModal: (entityId: string) => void;
  onOpenAIStudioForEntity?: (entityId: string, repairError?: string) => void;
  onSnapEntitiesToTerrain?: (ids: readonly string[]) => number;
  onScatterOnTerrain?: (req: TerrainScatterRequest) => {
    placedPoints: number;
    spawnedCount: number;
  };
}

export const InspectorPanel: React.FC<InspectorPanelProps> = React.memo(
  ({
    entity,
    allEntities,
    uiMode = 'standard',
    onUpdateEntity,
    onSetEntityParent,
    onSetEntityComponent,
    onRemoveEntityComponent,
    onDuplicateEntity,
    onRemoveEntity,
    onSavePrefab,
    onOpenCharacterStudio,
    onOpenScriptModal,
    onOpenAIStudioForEntity,
    onSnapEntitiesToTerrain,
    onScatterOnTerrain,
  }) => {
    const [behaviorToAdd, setBehaviorToAdd] = useState<BehaviorKey>('playerControl');
    const [peekPythonKeys, setPeekPythonKeys] = useState<Record<string, boolean>>({});
    const [savedModels, setSavedModels] = useState<StoredModelAssetMeta[]>([]);
    const [modelImportError, setModelImportError] = useState<string | null>(null);
    const textureInputRef = useRef<HTMLInputElement | null>(null);
    const modelInputRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
      let active = true;
      const refresh = (): void => {
        void listModelAssetsInLibrary()
          .then((items) => {
            if (active) setSavedModels(items);
          })
          .catch(() => {
            // IndexedDB unavailable
          });
      };
      refresh();
      const unsubscribe = onModelLibraryChange(refresh);
      return () => {
        active = false;
        unsubscribe();
      };
    }, []);
    const uiModeRank: Record<UIExperienceMode, number> = {
      beginner: 0,
      standard: 1,
      engineer: 2,
    };
    const currentRank = uiModeRank[uiMode];
    const availableBehaviors = BEHAVIOR_CATALOG.filter(
      (b) => uiModeRank[b.minUIMode ?? 'standard'] <= currentRank
    );
    const effectiveBehaviorToAdd: BehaviorKey = availableBehaviors.some(
      (b) => b.key === behaviorToAdd
    )
      ? behaviorToAdd
      : (availableBehaviors[0]?.key ?? 'playerControl');
    const selectedBehaviorMeta = BEHAVIOR_CATALOG.find(
      (b) => b.key === effectiveBehaviorToAdd
    );
    const isBeginner = uiMode === 'beginner';
    const isEngineer = uiMode === 'engineer';
    const lbl = (friendly: string, tech: string): string =>
      isEngineer ? tech : `${friendly} (${tech})`;

    const handleTextureFile = (file: File): void => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          onUpdateEntity(entity.id, {
            renderable: { textureUrl: reader.result },
          });
        }
      };
      reader.readAsDataURL(file);
    };

    const handleModelFile = async (file: File): Promise<void> => {
      setModelImportError(null);
      if (file.size > 50 * 1024 * 1024) {
        setModelImportError('ファイルサイズが 50MB を超えています。');
        return;
      }
      try {
        const buffer = await file.arrayBuffer();
        const baseName = file.name.replace(/\.(vrm|glb|gltf)$/i, '') || '3D Model';
        const saved = await saveModelAssetToLibrary({
          name: baseName,
          fileName: file.name,
          buffer,
          celShading: entity.renderable.celShading ?? true,
        });
        onUpdateEntity(entity.id, {
          renderable: {
            type: 'model3d',
            modelUrl: saved.uri,
            celShading: entity.renderable.celShading ?? true,
          },
        });
      } catch (err) {
        setModelImportError(
          err instanceof Error ? err.message : '3D モデルの読み込みに失敗しました。'
        );
      }
    };

    return (
      <div style={{ ...sectionStyle, borderColor: '#38bdf8' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ ...sectionTitleStyle, color: '#38bdf8' }}>Inspector</span>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {onOpenAIStudioForEntity && (
              <button
                type="button"
                style={{
                  ...buttonStyle(),
                  flex: 'none',
                  minWidth: 0,
                  padding: '4px 8px',
                  fontSize: 12,
                  color: '#a7f3d0',
                  borderColor: '#10b981',
                  background: 'rgba(6, 78, 59, 0.55)',
                  fontWeight: 700,
                }}
                data-help-title="このオブジェクトを AI で改造"
                data-help="選択中エンティティ限定モードで Clarity AI Studio を開き、見た目・動き・スクリプトを安全に局所改修します。"
                onClick={() => onOpenAIStudioForEntity(entity.id)}
              >
                🤖 AI改造
              </button>
            )}
            <button
              type="button"
              style={{ ...buttonStyle(), flex: 'none', minWidth: 0, padding: '4px 8px', fontSize: 12 }}
              data-help-title="Prefab として保存"
              data-help="選択オブジェクトを部品テンプレートとして保存します。World タブや Spawner・UI から何度でも生成できます。"
              onClick={() => onSavePrefab(entity.id, entity.name)}
            >
              ★ Prefab
            </button>
            <button
              type="button"
              style={{ ...buttonStyle(), flex: 'none', minWidth: 0, padding: '4px 8px', fontSize: 12 }}
              data-help-title="複製"
              data-help-shortcut="Ctrl+D"
              data-help="選択オブジェクトをすぐ近くに複製します。"
              onClick={() => onDuplicateEntity(entity.id)}
            >
              Dup
            </button>
            <button
              type="button"
              style={{
                ...buttonStyle(),
                flex: 'none',
                minWidth: 0,
                padding: '4px 8px',
                fontSize: 12,
                color: '#fca5a5',
                borderColor: '#7f1d1d',
              }}
              data-help-title="削除"
              data-help-shortcut="Delete"
              data-help="選択オブジェクトをシーンから削除します。"
              onClick={() => onRemoveEntity(entity.id)}
            >
              Del
            </button>
          </div>
        </div>

        <div style={rowStyle}>
          <label style={labelStyle}>
            Name
            <input
              type="text"
              style={inputStyle}
              value={entity.name}
              onChange={(e) => onUpdateEntity(entity.id, { name: e.target.value })}
            />
          </label>
          <label style={labelStyle}>
            Tag
            <input
              type="text"
              style={inputStyle}
              value={entity.tag}
              onChange={(e) => onUpdateEntity(entity.id, { tag: e.target.value })}
            />
          </label>
        </div>

        {/* Parent 階層設定（標準以上） */}
        {isEngineer && (
          <div style={{ fontSize: 11.5, color: '#94a3b8', fontFamily: 'ui-monospace, monospace' }}>
            id: {entity.id}
          </div>
        )}
        {!isBeginner && (
          <label style={labelStyle}>
            {lbl('親子追従', 'Parent')}
            <select
              style={inputStyle}
              value={entity.parentId ?? ''}
              onChange={(e) => onSetEntityParent(entity.id, e.target.value || null)}
            >
              <option value="">(None / Root)</option>
              {allEntities
                .filter((e) => e.id !== entity.id)
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} [{e.tag}]
                  </option>
                ))}
            </select>
          </label>
        )}

        {/* Quick Transform Actions */}
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          <button
            type="button"
            style={{ ...buttonStyle(), flex: 1, minWidth: 52, padding: '3px 6px', fontSize: 11.5 }}
            title="Y軸を -90° 回転"
            onClick={() =>
              onUpdateEntity(entity.id, {
                transform: {
                  rotationY: Number((entity.transform.rotationY - Math.PI / 2).toFixed(4)),
                },
              })
            }
          >
            ↶ -90°
          </button>
          <button
            type="button"
            style={{ ...buttonStyle(), flex: 1, minWidth: 52, padding: '3px 6px', fontSize: 11.5 }}
            title="Y軸を +90° 回転"
            onClick={() =>
              onUpdateEntity(entity.id, {
                transform: {
                  rotationY: Number((entity.transform.rotationY + Math.PI / 2).toFixed(4)),
                },
              })
            }
          >
            ↷ +90°
          </button>
          <button
            type="button"
            style={{ ...buttonStyle(), flex: 1, minWidth: 52, padding: '3px 6px', fontSize: 11.5 }}
            title="位置を (0, 0, 0) にリセット"
            onClick={() =>
              onUpdateEntity(entity.id, {
                transform: { x: 0, y: 0, z: 0 },
              })
            }
          >
            ↺ Pos
          </button>
          <button
            type="button"
            style={{ ...buttonStyle(), flex: 1, minWidth: 52, padding: '3px 6px', fontSize: 11.5 }}
            title="回転を (0, 0, 0) にリセット"
            onClick={() =>
              onUpdateEntity(entity.id, {
                transform: { rotationX: 0, rotationY: 0, rotationZ: 0 },
              })
            }
          >
            ↺ Rot
          </button>
          <button
            type="button"
            style={{ ...buttonStyle(), flex: 1, minWidth: 52, padding: '3px 6px', fontSize: 11.5 }}
            title="サイズを (1, 1, 1) にリセット"
            onClick={() =>
              onUpdateEntity(entity.id, {
                transform: { width: 1, height: 1, depth: 1 },
              })
            }
          >
            ↺ Size
          </button>
        </div>

        {/* Position */}
        <div style={rowStyle}>
          {(['x', 'y', 'z'] as const).map((axis) => (
            <label key={axis} style={labelStyle}>
              Pos {axis.toUpperCase()}
              <input
                type="number"
                step={0.25}
                style={inputStyle}
                value={Number(entity.transform[axis].toFixed(2))}
                onChange={(e) =>
                  onUpdateEntity(entity.id, {
                    transform: {
                      [axis]: parseNum(e.target.value, entity.transform[axis]),
                    },
                  })
                }
              />
            </label>
          ))}
        </div>

        {/* Snap to Terrain (shown whenever the scene contains a terrain3d) */}
        {entity.renderable.type !== 'terrain3d' &&
          onSnapEntitiesToTerrain &&
          allEntities.some((e) => e.renderable.type === 'terrain3d') &&
          (() => {
            const sample = sampleSceneTerrainHeight(
              allEntities,
              entity.transform.x,
              entity.transform.z,
            );
            return (
              <button
                type="button"
                disabled={!sample}
                style={{
                  ...buttonStyle(false),
                  width: '100%',
                  padding: '5px 8px',
                  fontSize: 12,
                  color: sample ? '#86efac' : '#64748b',
                  borderColor: sample ? '#166534' : '#334155',
                  background: sample ? '#052e16' : '#0f172a',
                  cursor: sample ? 'pointer' : 'not-allowed',
                }}
                data-help-title="地形の高さに合わせる"
                data-help="選択オブジェクト（子パーツ含む）の底面を、直下にある terrain3d 地形の地表の高さにぴったり合わせます。"
                onClick={() => onSnapEntitiesToTerrain([entity.id])}
              >
                {sample
                  ? `⛰️ 地形の高さに合わせる (地表 Y: ${sample.y.toFixed(2)})`
                  : '⛰️ 地形範囲外（XZ を地形内へ移動するとスナップ可）'}
              </button>
            );
          })()}

        {/* Size */}
        <div style={rowStyle}>
          {(['width', 'height', 'depth'] as const).map((dim) => (
            <label key={dim} style={labelStyle}>
              {dim[0].toUpperCase()}
              <input
                type="number"
                step={0.1}
                min={0.1}
                style={inputStyle}
                value={Number(entity.transform[dim].toFixed(2))}
                onChange={(e) =>
                  onUpdateEntity(entity.id, {
                    transform: {
                      [dim]: Math.max(
                        0.1,
                        parseNum(e.target.value, entity.transform[dim])
                      ),
                    },
                  })
                }
              />
            </label>
          ))}
        </div>

        {/* Renderable */}
        <div style={rowStyle}>
          <label style={labelStyle}>
            Shape
            <select
              style={inputStyle}
              value={entity.renderable.type}
              onChange={(e) => {
                const nextType = e.target.value as RenderableType;
                onUpdateEntity(entity.id, {
                  renderable:
                    nextType === 'character3d'
                      ? {
                          type: nextType,
                          character:
                            entity.renderable.character ?? {
                              ...DEFAULT_CHARACTER_APPEARANCE,
                            },
                        }
                      : nextType === 'splineRoad3d'
                        ? {
                            type: nextType,
                            splineRoad:
                              entity.renderable.splineRoad ??
                              createDefaultSplineRoadConfig(
                                entity.transform.x,
                                entity.transform.y,
                                entity.transform.z
                              ),
                          }
                        : nextType === 'terrain3d'
                          ? {
                              type: nextType,
                              terrain:
                                entity.renderable.terrain ?? createDefaultTerrainConfig(),
                            }
                          : { type: nextType },
                  ...(nextType === 'terrain3d' ? { isStatic: true } : {}),
                  colliderShape:
                    nextType === 'sphere3d'
                      ? 'sphere'
                      : nextType === 'capsule3d' || nextType === 'character3d'
                        ? 'capsule'
                        : 'box',
                });
              }}
            >
              <option value="box3d">box3d (角丸ボックス)</option>
              <option value="sphere3d">sphere3d (球・楕円)</option>
              <option value="cylinder3d">cylinder3d (円柱)</option>
              <option value="cone3d">cone3d (円錐)</option>
              <option value="capsule3d">capsule3d (カプセル)</option>
              {(!isBeginner || entity.renderable.type === 'torus3d') && (
                <option value="torus3d">torus3d (リング)</option>
              )}
              {(!isBeginner || entity.renderable.type === 'splineRoad3d') && (
                <option value="splineRoad3d">splineRoad3d (連続道路)</option>
              )}
              <option value="terrain3d">terrain3d (広大ハイトマップ地形)</option>
              {(!isBeginner || entity.renderable.type === 'empty') && (
                <option value="empty">empty (空グループ)</option>
              )}
              {(!isBeginner || entity.renderable.type === 'plane2d') && (
                <option value="plane2d">plane2d</option>
              )}
              <option value="character3d">character3d (キャラ)</option>
              {(!isBeginner || entity.renderable.type === 'model3d') && (
                <option value="model3d">model3d (.vrm / .glb)</option>
              )}
              <option value="pointLight">pointLight</option>
            </select>
          </label>
          {!isBeginner && entity.renderable.type === 'box3d' && (
            <label style={labelStyle}>
              Voxel Texture
              <select
                style={inputStyle}
                value={entity.renderable.blockPreset ?? ''}
                onChange={(e) =>
                  onUpdateEntity(entity.id, {
                    renderable: {
                      blockPreset: (e.target.value || undefined) as
                        | VoxelBlockPreset
                        | undefined,
                    },
                  })
                }
              >
                <option value="">(None)</option>
                {(Object.keys(VOXEL_BLOCK_META) as VoxelBlockPreset[]).map((p) => (
                  <option key={p} value={p}>
                    {VOXEL_BLOCK_META[p].name} ({p})
                  </option>
                ))}
              </select>
            </label>
          )}
          {!isBeginner && entity.renderable.type === 'box3d' && !entity.renderable.blockPreset && (
            <label
              style={{ ...labelStyle, maxWidth: 112 }}
              title="0 = シャープな角、空欄 = 自動角丸 (0.16)、最大 0.45"
            >
              Roundness ({entity.renderable.roundness !== undefined ? entity.renderable.roundness.toFixed(2) : 'auto'})
              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                <input
                  type="range"
                  min={0}
                  max={0.45}
                  step={0.01}
                  style={{ flex: 1, minWidth: 50 }}
                  value={entity.renderable.roundness ?? 0.16}
                  onChange={(e) =>
                    onUpdateEntity(entity.id, {
                      renderable: { roundness: Number(e.target.value) },
                    })
                  }
                />
                {entity.renderable.roundness !== undefined && (
                  <button
                    type="button"
                    style={{
                      ...buttonStyle(),
                      flex: 'none',
                      minWidth: 0,
                      padding: '2px 5px',
                      fontSize: 10,
                    }}
                    title="自動角丸へ戻す"
                    onClick={() =>
                      onUpdateEntity(entity.id, {
                        renderable: { roundness: undefined },
                      })
                    }
                  >
                    Auto
                  </button>
                )}
              </div>
            </label>
          )}
          <label style={{ ...labelStyle, maxWidth: 64 }}>
            Color
            <input
              type="color"
              style={{ ...inputStyle, padding: 1, height: 26 }}
              value={entity.renderable.color}
              onChange={(e) =>
                onUpdateEntity(entity.id, {
                  renderable: { color: e.target.value },
                })
              }
            />
          </label>
          {!isBeginner && (
            <label style={{ ...labelStyle, maxWidth: 64 }}>
              Emissive
              <input
                type="color"
                style={{ ...inputStyle, padding: 1, height: 26 }}
                value={entity.renderable.emissive ?? '#000000'}
                onChange={(e) =>
                  onUpdateEntity(entity.id, {
                    renderable: { emissive: e.target.value },
                  })
                }
              />
            </label>
          )}
        </div>

        <VisualPresetInspectorSection
          entity={entity}
          onUpdateEntity={onUpdateEntity}
        />

        {entity.renderable.type === 'character3d' && (
          <button
            type="button"
            style={{ ...buttonStyle(true), background: '#4c1d95', borderColor: '#a855f7' }}
            onClick={() => onOpenCharacterStudio(entity.id)}
          >
            🎨 Character Studio で見た目・装備を編集
          </button>
        )}

        {entity.renderable.type === 'terrain3d' && (
          <TerrainInspectorSection
            entity={entity}
            onUpdateEntity={onUpdateEntity}
            onScatterOnTerrain={onScatterOnTerrain}
          />
        )}

        {entity.renderable.type === 'splineRoad3d' && (
          <SplineRoadInspectorSection
            entity={entity}
            onUpdateEntity={onUpdateEntity}
          />
        )}

        {entity.renderable.type === 'pointLight' ? (
          <div style={rowStyle}>
            <label style={labelStyle}>
              Light Intensity
              <input
                type="number"
                step={1}
                style={inputStyle}
                value={entity.renderable.lightIntensity ?? 14}
                onChange={(e) =>
                  onUpdateEntity(entity.id, {
                    renderable: { lightIntensity: parseNum(e.target.value, 14) },
                  })
                }
              />
            </label>
            <label style={labelStyle}>
              Distance
              <input
                type="number"
                step={1}
                style={inputStyle}
                value={entity.renderable.lightDistance ?? 18}
                onChange={(e) =>
                  onUpdateEntity(entity.id, {
                    renderable: { lightDistance: parseNum(e.target.value, 18) },
                  })
                }
              />
            </label>
          </div>
        ) : (
          !isBeginner && (
          <>
            <label style={labelStyle}>
              {lbl('発光強さ', 'Emissive Intensity')} ({(entity.renderable.emissiveIntensity ?? 0).toFixed(1)})
              <input
                type="range"
                min={0}
                max={3}
                step={0.1}
                value={entity.renderable.emissiveIntensity ?? 0}
                onChange={(e) =>
                  onUpdateEntity(entity.id, {
                    renderable: { emissiveIntensity: parseNum(e.target.value, 0) },
                  })
                }
              />
            </label>
            {!entity.renderable.blockPreset && (
              <div style={rowStyle}>
                <label style={labelStyle}>
                  {lbl('ツルツル度', 'Roughness')} (
                  {(entity.renderable.roughness ?? 0.45).toFixed(2)})
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={entity.renderable.roughness ?? 0.45}
                    onChange={(e) =>
                      onUpdateEntity(entity.id, {
                        renderable: { roughness: parseNum(e.target.value, 0.45) },
                      })
                    }
                  />
                </label>
                <label style={labelStyle}>
                  {lbl('金属っぽさ', 'Metalness')} (
                  {(entity.renderable.metalness ?? 0.15).toFixed(2)})
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={entity.renderable.metalness ?? 0.15}
                    onChange={(e) =>
                      onUpdateEntity(entity.id, {
                        renderable: { metalness: parseNum(e.target.value, 0.15) },
                      })
                    }
                  />
                </label>
              </div>
            )}
          </>
          )
        )}

        {/* Asset Import: .png Texture / SpriteSheet / .vrm & .glb 3D Model */}
        {(!isBeginner || entity.renderable.type === 'model3d') && (
        <div
          style={{
            borderTop: '1px solid #2b374d',
            paddingTop: 6,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <div style={sectionTitleStyle}>
            {entity.renderable.type === 'model3d'
              ? '3D モデル (.vrm / .glb / .gltf)'
              : isEngineer
                ? 'Assets (.png / .vrm / .glb)'
                : '画像テクスチャ (.png / .jpg)'}
          </div>
          {entity.renderable.type === 'model3d' ? (
            <>
              <div style={rowStyle}>
                <button
                  type="button"
                  style={buttonStyle()}
                  onClick={() => modelInputRef.current?.click()}
                >
                  📥 Load .vrm / .glb / .gltf
                </button>
                <input
                  ref={modelInputRef}
                  type="file"
                  accept=".vrm,.glb,.gltf,model/gltf-binary,model/gltf+json,application/octet-stream"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      void handleModelFile(file);
                    }
                    e.target.value = '';
                  }}
                />
              </div>
              {modelImportError && (
                <div style={{ fontSize: 11.5, color: '#fca5a5' }}>{modelImportError}</div>
              )}
              {savedModels.length > 0 && (
                <div style={rowStyle}>
                  <label style={labelStyle}>
                    📦 保存済み 3D モデル ({savedModels.length})
                    <select
                      style={inputStyle}
                      value={
                        savedModels.some((m) => m.uri === entity.renderable.modelUrl)
                          ? (entity.renderable.modelUrl ?? '')
                          : ''
                      }
                      onChange={(e) => {
                        const uri = e.target.value;
                        if (!uri) return;
                        const picked = savedModels.find((m) => m.uri === uri);
                        onUpdateEntity(entity.id, {
                          renderable: {
                            type: 'model3d',
                            modelUrl: uri,
                            celShading:
                              picked?.celShading ?? entity.renderable.celShading ?? true,
                          },
                        });
                      }}
                    >
                      <option value="">-- 保存済みモデルから選択 --</option>
                      {savedModels.map((item) => (
                        <option key={item.id} value={item.uri}>
                          {item.name} ({Math.max(0.01, item.sizeBytes / (1024 * 1024)).toFixed(2)} MB)
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
              <div style={rowStyle}>
                <button
                  type="button"
                  style={buttonStyle(Boolean(entity.renderable.celShading))}
                  onClick={() =>
                    onUpdateEntity(entity.id, {
                      renderable: { celShading: !entity.renderable.celShading },
                    })
                  }
                >
                  🎨 アニメ調セル陰影＆輪郭線: {entity.renderable.celShading ? 'ON' : 'OFF'}
                </button>
              </div>
              <div style={rowStyle}>
                <label style={labelStyle}>
                  Animation Clip
                  <input
                    type="text"
                    style={inputStyle}
                    placeholder="Idle / Walk / *"
                    value={entity.renderable.animationClip ?? ''}
                    onChange={(e) =>
                      onUpdateEntity(entity.id, {
                        renderable: { animationClip: e.target.value || undefined },
                      })
                    }
                  />
                </label>
                <label style={{ ...labelStyle, maxWidth: 80 }}>
                  Speed
                  <input
                    type="number"
                    step={0.1}
                    style={inputStyle}
                    value={entity.renderable.animationSpeed ?? 1}
                    onChange={(e) =>
                      onUpdateEntity(entity.id, {
                        renderable: { animationSpeed: parseNum(e.target.value, 1) },
                      })
                    }
                  />
                </label>
              </div>
            </>
          ) : (
            entity.renderable.type !== 'pointLight' && (
              <>
                <div style={rowStyle}>
                  <button
                    type="button"
                    style={buttonStyle()}
                    onClick={() => textureInputRef.current?.click()}
                  >
                    Load Texture (.png/.jpg)
                  </button>
                  {entity.renderable.textureUrl && (
                    <button
                      type="button"
                      style={{ ...buttonStyle(), flex: 'none', minWidth: 50 }}
                      onClick={() =>
                        onUpdateEntity(entity.id, {
                          renderable: { textureUrl: undefined, spriteSheet: undefined },
                        })
                      }
                    >
                      Clear
                    </button>
                  )}
                  <input
                    ref={textureInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleTextureFile(file);
                      e.target.value = '';
                    }}
                  />
                </div>
                {entity.renderable.textureUrl && (
                  <>
                    <div style={rowStyle}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13 }}>
                        <input
                          type="checkbox"
                          checked={Boolean(entity.renderable.pixelated)}
                          onChange={(e) =>
                            onUpdateEntity(entity.id, {
                              renderable: { pixelated: e.target.checked },
                            })
                          }
                        />
                        Pixelated
                      </label>
                      {isEngineer && (
                        <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13 }}>
                          <input
                            type="checkbox"
                            checked={Boolean(entity.renderable.spriteSheet)}
                            onChange={(e) =>
                              onUpdateEntity(entity.id, {
                                renderable: {
                                  spriteSheet: e.target.checked
                                    ? { cols: 4, rows: 1, frame: 0, fps: 8, loop: true, playing: true }
                                    : undefined,
                                },
                              })
                            }
                          />
                          SpriteSheet UV
                        </label>
                      )}
                    </div>
                    {isEngineer && entity.renderable.spriteSheet && (
                      <div style={rowStyle}>
                        {(['cols', 'rows', 'fps'] as const).map((f) => (
                          <label key={f} style={labelStyle}>
                            {f}
                            <input
                              type="number"
                              min={1}
                              style={inputStyle}
                              value={entity.renderable.spriteSheet?.[f] ?? 1}
                              onChange={(e) =>
                                onUpdateEntity(entity.id, {
                                  renderable: {
                                    spriteSheet: {
                                      ...entity.renderable.spriteSheet!,
                                      [f]: Math.max(1, parseNum(e.target.value, 1)),
                                    },
                                  },
                                })
                              }
                            />
                          </label>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </>
            )
          )}
        </div>
        )}

        {/* Physics（標準以上で詳細・摩擦・反発を表示、エンジニアで回転ロック制御） */}
        {!isBeginner && (
          <>
            <div style={rowStyle}>
              <label style={labelStyle}>
                {lbl('当たり判定形', 'Collider')}
                <select
                  style={inputStyle}
                  value={entity.colliderShape}
                  onChange={(e) =>
                    onUpdateEntity(entity.id, {
                      colliderShape: e.target.value as ColliderShape,
                    })
                  }
                >
                  <option value="box">box</option>
                  <option value="sphere">sphere</option>
                  <option value="capsule">capsule (カプセル)</option>
                </select>
              </label>
              <label style={labelStyle}>
                {lbl('重力', 'Gravity')}
                <input
                  type="number"
                  step={0.25}
                  style={inputStyle}
                  value={entity.gravityScale}
                  onChange={(e) =>
                    onUpdateEntity(entity.id, {
                      gravityScale: parseNum(e.target.value, entity.gravityScale),
                    })
                  }
                />
              </label>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {PHYSICS_FEEL_PRESETS.map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  style={{ ...buttonStyle(false), padding: '3px 7px', fontSize: 11.5 }}
                  title={preset.description}
                  onClick={() =>
                    onUpdateEntity(entity.id, {
                      isStatic: false,
                      friction: preset.friction,
                      restitution: preset.restitution,
                      gravityScale: preset.gravityScale,
                      lockRotations: preset.lockRotations,
                    })
                  }
                >
                  {preset.emoji} {preset.label}
                </button>
              ))}
            </div>
            <div style={rowStyle}>
              <label
                style={labelStyle}
                title="RapierPhysics 使用時の摩擦係数（0 = 氷のように滑る、0.8〜 = ザラザラ）"
              >
                {lbl('摩擦', 'Friction')} ({(entity.friction ?? 0).toFixed(2)})
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.05}
                  value={entity.friction ?? 0}
                  onChange={(e) =>
                    onUpdateEntity(entity.id, {
                      friction: parseNum(e.target.value, entity.friction ?? 0),
                    })
                  }
                />
              </label>
              <label
                style={labelStyle}
                title="RapierPhysics 使用時の反発係数（0 = 弾まない、0.9〜 = ゴムボール）"
              >
                {lbl('弾み具合', 'Restitution')} ({(entity.restitution ?? 0).toFixed(2)})
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={entity.restitution ?? 0}
                  onChange={(e) =>
                    onUpdateEntity(entity.id, {
                      restitution: parseNum(e.target.value, entity.restitution ?? 0),
                    })
                  }
                />
              </label>
            </div>
          </>
        )}

        <div style={rowStyle}>
          <label
            style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 14, cursor: 'pointer' }}
            data-help-title="Static（固定オブジェクト）"
            data-help="ON にすると重力で落ちず、床や壁のように動かない障害物になります。"
          >
            <input
              type="checkbox"
              checked={entity.isStatic}
              onChange={(e) => onUpdateEntity(entity.id, { isStatic: e.target.checked })}
            />
            {lbl('固定する', 'Static')}
          </label>
          <label
            style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 14, cursor: 'pointer' }}
            data-help-title="Trigger（すり抜けセンサー）"
            data-help="ON にすると押し戻しを発生させず、触れた検知だけを行います（コイン・スイッチ・ゴール向け）。"
          >
            <input
              type="checkbox"
              checked={entity.isTrigger}
              onChange={(e) => onUpdateEntity(entity.id, { isTrigger: e.target.checked })}
            />
            {isEngineer ? 'Trigger (Sensor)' : 'すり抜け (Trigger)'}
          </label>
          {isEngineer && (
            <label
              style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 14, cursor: 'pointer' }}
              data-help-title="lockRotations（剛体回転ロック）"
              data-help="RapierPhysics 使用時にこのオブジェクトの回転を固定するかを指定します（OFF で転がる・倒れる）。"
            >
              <input
                type="checkbox"
                checked={entity.lockRotations ?? true}
                onChange={(e) =>
                  onUpdateEntity(entity.id, { lockRotations: e.target.checked })
                }
              />
              lockRotations
            </label>
          )}
        </div>

        {/* Behaviors (+ Add Behavior) */}
        <div
          style={{
            borderTop: '1px solid #2b374d',
            paddingTop: 8,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <div style={sectionTitleStyle}>
            {isEngineer ? 'Behaviors' : 'Behaviors (機能アタッチ)'}
          </div>
          <div style={rowStyle}>
            <select
              style={{ ...inputStyle, flex: 1 }}
              value={effectiveBehaviorToAdd}
              onChange={(e) => setBehaviorToAdd(e.target.value as BehaviorKey)}
            >
              {ALL_BEHAVIOR_PACKS.map((packId) => {
                const items = availableBehaviors.filter((item) => item.pack === packId);
                if (items.length === 0) return null;
                return (
                  <optgroup key={packId} label={BEHAVIOR_PACK_META[packId].label}>
                    {items.map((item) => (
                      <option key={item.key} value={item.key}>
                        {item.label}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
            </select>
            <button
              type="button"
              style={{ ...buttonStyle(true), flex: 'none', minWidth: 54, padding: '4px 8px' }}
              data-help-title="Behavior を追加"
              data-help={`選択中の Behavior（${selectedBehaviorMeta?.label ?? effectiveBehaviorToAdd}）をこのオブジェクトに追加します：${selectedBehaviorMeta?.description ?? ''}`}
              onClick={() => {
                onSetEntityComponent(
                  entity.id,
                  effectiveBehaviorToAdd,
                  createDefaultBehavior(effectiveBehaviorToAdd)
                );
              }}
            >
              + Add
            </button>
          </div>

          {Object.entries(entity.components).map(([compKey, compData]) => {
            const meta = BEHAVIOR_CATALOG.find((b) => b.key === compKey);
            const updateField = (field: string, value: unknown): void => {
              onSetEntityComponent(entity.id, compKey, {
                ...compData,
                [field]: value,
              });
            };

            return (
              <div
                key={compKey}
                style={{
                  background: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: 6,
                  padding: 7,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <strong style={{ fontSize: 13, color: '#7dd3fc' }}>
                    {meta?.label ?? compKey}
                  </strong>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    {BEHAVIOR_PYTHON_EQUIVALENTS[compKey] && (
                      <button
                        type="button"
                        onClick={() =>
                          setPeekPythonKeys((prev) => ({
                            ...prev,
                            [compKey]: !prev[compKey],
                          }))
                        }
                        style={{
                          padding: '1px 5px',
                          borderRadius: 4,
                          border: `1px solid ${peekPythonKeys[compKey] ? '#38bdf8' : '#334155'}`,
                          background: peekPythonKeys[compKey] ? '#0c4a6e' : '#1e293b',
                          color: peekPythonKeys[compKey] ? '#e0f2fe' : '#94a3b8',
                          fontSize: 10.5,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                        title="この Behavior の仕組みを Python コードで見る"
                      >
                        {'{ } Py'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onRemoveEntityComponent(entity.id, compKey)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#f87171',
                        cursor: 'pointer',
                        fontSize: 15,
                      }}
                      title="機能を削除"
                    >
                      ×
                    </button>
                  </div>
                </div>
                {peekPythonKeys[compKey] && BEHAVIOR_PYTHON_EQUIVALENTS[compKey] && (
                  <div
                    style={{
                      background: '#0b101b',
                      border: '1px solid #334155',
                      borderRadius: 6,
                      padding: '6px 8px',
                      fontSize: 11,
                    }}
                  >
                    <div style={{ color: '#fde68a', fontWeight: 700, marginBottom: 2 }}>
                      {BEHAVIOR_PYTHON_EQUIVALENTS[compKey].title}
                    </div>
                    <div style={{ color: '#94a3b8', marginBottom: 4 }}>
                      {BEHAVIOR_PYTHON_EQUIVALENTS[compKey].summary}
                    </div>
                    <pre
                      style={{
                        margin: 0,
                        color: '#7dd3fc',
                        fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
                        fontSize: 10.5,
                        overflowX: 'auto',
                      }}
                    >
                      {BEHAVIOR_PYTHON_EQUIVALENTS[compKey].code}
                    </pre>
                  </div>
                )}

                {compKey === 'blueprint' ? (
                  (() => {
                    const bp = compData as BlueprintBehavior;
                    const rules = Array.isArray(bp.rules) ? bp.rules : [];
                    const updateRules = (nextRules: BlueprintRule[]): void => {
                      onSetEntityComponent(entity.id, 'blueprint', {
                        rules: nextRules,
                      });
                    };

                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {rules.map((rule, rIdx) => {
                          const patchRule = (patch: Partial<BlueprintRule>): void => {
                            const next = rules.map((r, i) =>
                              i === rIdx ? { ...r, ...patch } : r
                            );
                            updateRules(next);
                          };
                          const patchAction = (
                            aIdx: number,
                            patch: Partial<BlueprintAction>
                          ): void => {
                            const nextActs = rule.actions.map((a, i) =>
                              i === aIdx ? { ...a, ...patch } : a
                            );
                            patchRule({ actions: nextActs });
                          };

                          return (
                            <div
                              key={rule.id}
                              style={{
                                background: '#111827',
                                border: '1px solid #1e3a5f',
                                borderRadius: 5,
                                padding: 6,
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 5,
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span style={{ fontSize: 12, color: '#38bdf8', fontWeight: 700 }}>
                                  RULE #{rIdx + 1}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => updateRules(rules.filter((_, i) => i !== rIdx))}
                                  style={{
                                    background: 'transparent',
                                    border: 'none',
                                    color: '#f87171',
                                    cursor: 'pointer',
                                    fontSize: 14,
                                  }}
                                >
                                  ×
                                </button>
                              </div>

                              <div style={rowStyle}>
                                <label style={labelStyle}>
                                  WHEN (Event)
                                  <select
                                    style={inputStyle}
                                    value={rule.event}
                                    onChange={(e) =>
                                      patchRule({ event: e.target.value as BlueprintEvent })
                                    }
                                  >
                                    <option value="onTouchPlayer">onTouchPlayer</option>
                                    <option value="onStart">onStart</option>
                                    <option value="onKeyPress">onKeyPress</option>
                                    <option value="onVariableChange">onVariableChange</option>
                                  </select>
                                </label>
                                <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
                                  <input
                                    type="checkbox"
                                    checked={rule.once}
                                    onChange={(e) => patchRule({ once: e.target.checked })}
                                  />
                                  once
                                </label>
                              </div>

                              {rule.event === 'onKeyPress' && (
                                <label style={labelStyle}>
                                  Key Code (例: KeyE)
                                  <input
                                    type="text"
                                    style={inputStyle}
                                    value={rule.key ?? 'KeyE'}
                                    onChange={(e) => patchRule({ key: e.target.value })}
                                  />
                                </label>
                              )}

                              {/* IF Condition */}
                              <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: '#fbbf24' }}>
                                <input
                                  type="checkbox"
                                  checked={Boolean(rule.condition)}
                                  onChange={(e) =>
                                    patchRule({
                                      condition: e.target.checked
                                        ? { variable: 'keys', operator: '>=', value: 3 }
                                        : undefined,
                                    })
                                  }
                                />
                                IF Condition
                              </label>
                              {rule.condition && (
                                <div style={rowStyle}>
                                  <input
                                    type="text"
                                    style={{ ...inputStyle, flex: 1, minWidth: 50 }}
                                    placeholder="var"
                                    value={rule.condition.variable}
                                    onChange={(e) =>
                                      patchRule({
                                        condition: { ...rule.condition!, variable: e.target.value },
                                      })
                                    }
                                  />
                                  <select
                                    style={{ ...inputStyle, width: 52 }}
                                    value={rule.condition.operator}
                                    onChange={(e) =>
                                      patchRule({
                                        condition: {
                                          ...rule.condition!,
                                          operator: e.target.value as BlueprintOperator,
                                        },
                                      })
                                    }
                                  >
                                    {(['==', '!=', '>', '>=', '<', '<='] as const).map((op) => (
                                      <option key={op} value={op}>
                                        {op}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="text"
                                    style={{ ...inputStyle, width: 52 }}
                                    value={String(rule.condition.value)}
                                    onChange={(e) => {
                                      const raw = e.target.value;
                                      const parsed: VariableValue =
                                        raw === 'true'
                                          ? true
                                          : raw === 'false'
                                            ? false
                                            : raw !== '' && !Number.isNaN(Number(raw))
                                              ? Number(raw)
                                              : raw;
                                      patchRule({
                                        condition: { ...rule.condition!, value: parsed },
                                      });
                                    }}
                                  />
                                </div>
                              )}

                              {/* THEN Actions */}
                              <div style={{ fontSize: 12, color: '#6ee7b7', fontWeight: 700 }}>
                                THEN Actions ({rule.actions.length})
                              </div>
                              {rule.actions.map((act, aIdx) => (
                                <div
                                  key={aIdx}
                                  style={{
                                    background: '#0b101b',
                                    border: '1px solid #263145',
                                    borderRadius: 4,
                                    padding: 5,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 4,
                                  }}
                                >
                                  <div style={rowStyle}>
                                    <select
                                      style={{ ...inputStyle, flex: 1 }}
                                      value={act.type}
                                      onChange={(e) =>
                                        patchAction(aIdx, {
                                          type: e.target.value as BlueprintActionType,
                                        })
                                      }
                                    >
                                      <option value="addVar">addVar (変数加算)</option>
                                      <option value="setVar">setVar (変数代入)</option>
                                      <option value="moveTarget">moveTarget (対象移動)</option>
                                      <option value="destroyTarget">destroyTarget (対象消滅)</option>
                                      <option value="destroySelf">destroySelf (自身消滅)</option>
                                      <option value="spawnPrefab">spawnPrefab (Prefab生成)</option>
                                      <option value="playSound">playSound (効果音)</option>
                                      <option value="shakeCamera">shakeCamera (揺れ)</option>
                                      <option value="showMessage">showMessage (メッセージ)</option>
                                      <option value="loadLevel">loadLevel (ステージ遷移)</option>
                                      <option value="winGame">winGame (クリア)</option>
                                      <option value="loseGame">loseGame (ゲームオーバー)</option>
                                    </select>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        patchRule({
                                          actions: rule.actions.filter((_, i) => i !== aIdx),
                                        })
                                      }
                                      style={{
                                        background: 'transparent',
                                        border: 'none',
                                        color: '#f87171',
                                        cursor: 'pointer',
                                      }}
                                    >
                                      ×
                                    </button>
                                  </div>

                                  <div style={rowStyle}>
                                    {(act.type === 'addVar' || act.type === 'setVar') && (
                                      <input
                                        type="text"
                                        style={{ ...inputStyle, flex: 1 }}
                                        placeholder="変数名 (例: keys)"
                                        value={act.variable ?? ''}
                                        onChange={(e) =>
                                          patchAction(aIdx, { variable: e.target.value })
                                        }
                                      />
                                    )}
                                    {(act.type === 'moveTarget' ||
                                      act.type === 'destroyTarget' ||
                                      act.type === 'spawnPrefab' ||
                                      act.type === 'loadLevel') && (
                                      <input
                                        type="text"
                                        style={{ ...inputStyle, flex: 1 }}
                                        placeholder="Target / Prefab / Stage名"
                                        value={act.targetName ?? ''}
                                        onChange={(e) =>
                                          patchAction(aIdx, { targetName: e.target.value })
                                        }
                                      />
                                    )}
                                    {(act.type === 'addVar' ||
                                      act.type === 'moveTarget' ||
                                      act.type === 'shakeCamera') && (
                                      <input
                                        type="number"
                                        step={1}
                                        style={{ ...inputStyle, width: 64 }}
                                        placeholder="量"
                                        value={act.amount ?? 1}
                                        onChange={(e) =>
                                          patchAction(aIdx, {
                                            amount: parseNum(e.target.value, 1),
                                          })
                                        }
                                      />
                                    )}
                                    {(act.type === 'setVar' ||
                                      act.type === 'showMessage' ||
                                      act.type === 'winGame' ||
                                      act.type === 'loseGame') && (
                                      <input
                                        type="text"
                                        style={{ ...inputStyle, flex: 1 }}
                                        placeholder="値 / メッセージ"
                                        value={String(act.value ?? '')}
                                        onChange={(e) =>
                                          patchAction(aIdx, { value: e.target.value })
                                        }
                                      />
                                    )}
                                    <input
                                      type="number"
                                      step={0.1}
                                      min={0}
                                      style={{ ...inputStyle, width: 58 }}
                                      title="遅延(秒)"
                                      placeholder="delay"
                                      value={act.delay ?? 0}
                                      onChange={(e) =>
                                        patchAction(aIdx, {
                                          delay: Math.max(0, parseNum(e.target.value, 0)),
                                        })
                                      }
                                    />
                                  </div>
                                </div>
                              ))}

                              <button
                                type="button"
                                style={{ ...buttonStyle(), padding: '5px 8px', fontSize: 12 }}
                                data-help-title="Action を追加"
                                data-help="このルールが発火したときに実行する処理（変数変更・移動・音・ステージ遷移など）を 1 つ追加します。"
                                onClick={() =>
                                  patchRule({
                                    actions: [
                                      ...rule.actions,
                                      { type: 'playSound', sound: 'coin' },
                                    ],
                                  })
                                }
                              >
                                + Add Action
                              </button>
                            </div>
                          );
                        })}

                        <button
                          type="button"
                          style={{ ...buttonStyle(true), padding: '6px 8px', fontSize: 13 }}
                          data-help-title="Blueprint ルールを追加"
                          data-help="「WHEN（きっかけ）→ IF（条件）→ THEN（実行）」のノーコードイベントルールを追加します。"
                          onClick={() =>
                            updateRules([
                              ...rules,
                              {
                                id: generateEntityId('rule'),
                                event: 'onTouchPlayer',
                                once: true,
                                actions: [{ type: 'playSound', sound: 'coin' }],
                              },
                            ])
                          }
                        >
                          + Add Rule
                        </button>
                      </div>
                    );
                  })()
                ) : compKey === 'script' ? (
                  (() => {
                    const sc = compData as ScriptBehavior;
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <div style={rowStyle}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 13 }}>
                            <input
                              type="checkbox"
                              checked={sc.enabled !== false}
                              onChange={(e) => updateField('enabled', e.target.checked)}
                            />
                            enabled
                          </label>
                          <button
                            type="button"
                            style={{ ...buttonStyle(true), flex: 1, padding: '5px 8px', fontSize: 13 }}
                            data-help-title="拡大コードエディタを開く"
                            data-help="行番号・色分け・構文チェック・APIスニペット付きの大型エディタを開きます。"
                            onClick={() => onOpenScriptModal(entity.id)}
                          >
                            ⛶ 大きく編集
                          </button>
                        </div>
                        <div style={{ fontSize: 11.5, color: '#38bdf8', fontWeight: 700 }}>
                          Python 3 (Pyodide CPython)
                        </div>
                        <select
                          style={{ ...inputStyle, width: '100%' }}
                          value=""
                          onChange={(e) => {
                            const tpl = SCRIPT_TEMPLATES.find((t) => t.key === e.target.value);
                            if (tpl) {
                              onSetEntityComponent(entity.id, 'script', {
                                ...sc,
                                language: 'python',
                                code: tpl.code,
                                lastError: undefined,
                              });
                            }
                          }}
                        >
                          <option value="">テンプレート挿入...</option>
                          {SCRIPT_TEMPLATES.map((tpl) => (
                            <option key={tpl.key} value={tpl.key}>
                              {tpl.label}
                            </option>
                          ))}
                        </select>
                        <CodeEditor
                          value={sc.code ?? ''}
                          onChange={(nextCode) => updateField('code', nextCode)}
                          height={210}
                          fontSize={13}
                        />
                        {sc.lastError && (
                          <div
                            style={{
                              background: '#450a0a',
                              border: '1px solid #ef4444',
                              color: '#fecaca',
                              borderRadius: 5,
                              padding: '5px 8px',
                              fontSize: 12,
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 5,
                            }}
                          >
                            <div>Script Error: {sc.lastError}</div>
                            {onOpenAIStudioForEntity && (
                              <button
                                type="button"
                                onClick={() => onOpenAIStudioForEntity(entity.id, sc.lastError)}
                                style={{
                                  alignSelf: 'flex-start',
                                  padding: '3px 8px',
                                  borderRadius: 5,
                                  border: '1px solid #f59e0b',
                                  background: 'rgba(120, 53, 15, 0.85)',
                                  color: '#fef3c7',
                                  fontSize: 11,
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                🤖 AIで修復
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()
                ) : compKey === 'pathFollower' ? (
                  (() => {
                    const pf = compData as PathFollowerBehavior;
                    const pts = Array.isArray(pf.points) ? pf.points : [];
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <div style={rowStyle}>
                          <label style={labelStyle}>
                            speed
                            <input
                              type="number"
                              step={0.5}
                              style={inputStyle}
                              value={pf.speed ?? 5}
                              onChange={(e) => updateField('speed', parseNum(e.target.value, 5))}
                            />
                          </label>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13 }}>
                            <input
                              type="checkbox"
                              checked={Boolean(pf.loop)}
                              onChange={(e) => updateField('loop', e.target.checked)}
                            />
                            loop
                          </label>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13 }}>
                            <input
                              type="checkbox"
                              checked={Boolean(pf.orientToPath)}
                              onChange={(e) => updateField('orientToPath', e.target.checked)}
                            />
                            orient
                          </label>
                        </div>
                        <div style={{ fontSize: 12, color: '#cbd5e1', fontWeight: 700 }}>
                          Waypoints ({pts.length})
                        </div>
                        {pts.map((pt, idx) => (
                          <div key={idx} style={rowStyle}>
                            {(['x', 'y', 'z'] as const).map((ax) => (
                              <input
                                key={ax}
                                type="number"
                                step={0.5}
                                style={{ ...inputStyle, flex: 1, minWidth: 44 }}
                                value={pt[ax]}
                                onChange={(e) => {
                                  const next = pts.map((p, i) =>
                                    i === idx ? { ...p, [ax]: parseNum(e.target.value, p[ax]) } : p
                                  );
                                  updateField('points', next);
                                }}
                              />
                            ))}
                            {pts.length > 2 && (
                              <button
                                type="button"
                                style={{ background: 'transparent', border: 'none', color: '#f87171', cursor: 'pointer' }}
                                onClick={() => updateField('points', pts.filter((_, i) => i !== idx))}
                              >
                                ×
                              </button>
                            )}
                          </div>
                        ))}
                        <button
                          type="button"
                          style={{ ...buttonStyle(), padding: '4px 8px', fontSize: 12 }}
                          onClick={() => {
                            const last = pts[pts.length - 1] ?? { x: 0, y: 0, z: 0 };
                            updateField('points', [...pts, { x: last.x + 4, y: last.y, z: last.z }]);
                          }}
                        >
                          + Add Waypoint
                        </button>
                      </div>
                    );
                  })()
                ) : (
                  Object.entries(compData).map(([field, val]) => {
                    if (
                      field === 'origin' ||
                      field === 'dir' ||
                      field === 'triggered' ||
                      field === 'cooldownTimer' ||
                      field === 'invincibleTimer' ||
                      field === 'lastDamagedAt' ||
                      field === 'lastAttackerPos' ||
                      field === 'rotateSteps' ||
                      field === 'previewValid' ||
                      field === 'previewReason' ||
                      field === 'previewKey' ||
                      field === 'previewPlacement' ||
                      field === 'currentRadius' ||
                      field === 'elapsed' ||
                      field === 'phase' ||
                      field === 'state' ||
                      field === 'stateReason'
                    ) {
                      return null;
                    }
                    if (compKey === 'botAI' && field === 'skillPreset') {
                      return (
                        <label key={field} style={labelStyle}>
                          skillPreset
                          <select
                            style={inputStyle}
                            value={String(val)}
                            onChange={(e) => updateField(field, e.target.value)}
                          >
                            <option value="beginner">beginner (初心者)</option>
                            <option value="normal">normal (標準)</option>
                            <option value="pro">pro (上級)</option>
                          </select>
                        </label>
                      );
                    }
                    if (compKey === 'buildGrid' && field === 'mode') {
                      return (
                        <label key={field} style={labelStyle}>
                          mode
                          <select
                            style={inputStyle}
                            value={String(val)}
                            onChange={(e) => updateField(field, e.target.value)}
                          >
                            <option value="wall">wall (壁)</option>
                            <option value="floor">floor (床)</option>
                            <option value="ramp">ramp (階段)</option>
                          </select>
                        </label>
                      );
                    }
                    if (compKey === 'buildGrid' && field === 'materialTag') {
                      return (
                        <label key={field} style={labelStyle}>
                          materialTag
                          <select
                            style={inputStyle}
                            value={String(val)}
                            onChange={(e) => updateField(field, e.target.value)}
                          >
                            <option value="wood">wood (木 / HP150)</option>
                            <option value="stone">stone (石 / HP300)</option>
                            <option value="metal">metal (鉄 / HP500)</option>
                          </select>
                        </label>
                      );
                    }
                    if (compKey === 'health' && field === 'team') {
                      return (
                        <label key={field} style={labelStyle}>
                          team
                          <select
                            style={inputStyle}
                            value={String(val)}
                            onChange={(e) => updateField(field, e.target.value)}
                          >
                            <option value="player">player (味方)</option>
                            <option value="enemy">enemy (敵)</option>
                            <option value="neutral">neutral (中立・オブジェクト)</option>
                          </select>
                        </label>
                      );
                    }
                    if (compKey === 'playerControl' && field === 'mode') {
                      return (
                        <label key={field} style={labelStyle}>
                          mode
                          <select
                            style={inputStyle}
                            value={String(val)}
                            onChange={(e) => updateField(field, e.target.value)}
                          >
                            <option value="platformer">platformer (2D横)</option>
                            <option value="topdown">topdown (見下ろし)</option>
                            <option value="3d">3d (X/Z自由移動)</option>
                            <option value="fps">fps (一人称マイクラ)</option>
                          </select>
                        </label>
                      );
                    }
                    if (compKey === 'voxelBuilder' && field === 'activeBlock') {
                      return (
                        <label key={field} style={labelStyle}>
                          activeBlock
                          <select
                            style={inputStyle}
                            value={String(val)}
                            onChange={(e) => updateField(field, e.target.value)}
                          >
                            {VOXEL_HOTBAR_PRESETS.map((p) => (
                              <option key={p} value={p}>
                                {p}
                              </option>
                            ))}
                          </select>
                        </label>
                      );
                    }
                    if (compKey === 'patrol' && field === 'axis') {
                      return (
                        <label key={field} style={labelStyle}>
                          axis
                          <select
                            style={inputStyle}
                            value={String(val)}
                            onChange={(e) => updateField(field, e.target.value)}
                          >
                            <option value="x">x</option>
                            <option value="y">y</option>
                            <option value="z">z</option>
                          </select>
                        </label>
                      );
                    }
                    if (compKey === 'spawner' && field === 'aimMode') {
                      return (
                        <label key={field} style={labelStyle}>
                          aimMode
                          <select
                            style={inputStyle}
                            value={String(val)}
                            onChange={(e) => updateField(field, e.target.value)}
                          >
                            <option value="facing">facing (向いている方向)</option>
                            <option value="fixed">fixed (固定ベクトル)</option>
                          </select>
                        </label>
                      );
                    }
                    if (compKey === 'triggerAction' && field === 'action') {
                      return (
                        <label key={field} style={labelStyle}>
                          action
                          <select
                            style={inputStyle}
                            value={String(val)}
                            onChange={(e) => updateField(field, e.target.value)}
                          >
                            <option value="moveUp">moveUp</option>
                            <option value="moveDown">moveDown</option>
                            <option value="destroy">destroy</option>
                            <option value="toggleVisible">toggleVisible</option>
                            <option value="shake">shake</option>
                          </select>
                        </label>
                      );
                    }
                    if (typeof val === 'boolean') {
                      return (
                        <label
                          key={field}
                          style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 13 }}
                        >
                          <input
                            type="checkbox"
                            checked={val}
                            onChange={(e) => updateField(field, e.target.checked)}
                          />
                          {field}
                        </label>
                      );
                    }
                    if (typeof val === 'number') {
                      return (
                        <label key={field} style={labelStyle}>
                          {field}
                          <input
                            type="number"
                            step={0.5}
                            style={inputStyle}
                            value={val}
                            onChange={(e) => updateField(field, parseNum(e.target.value, val))}
                          />
                        </label>
                      );
                    }
                    return (
                      <label key={field} style={labelStyle}>
                        {field}
                        <input
                          type="text"
                          style={inputStyle}
                          value={String(val)}
                          onChange={(e) => updateField(field, e.target.value)}
                        />
                      </label>
                    );
                  })
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }
);

InspectorPanel.displayName = 'InspectorPanel';
