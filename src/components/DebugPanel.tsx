import React, { useState } from 'react';
import {
  type AIBridgeStateSnapshot,
  type AlignAxis,
  type AlignMode,
  type BulkEntityPatch,
  type CameraMode,
  type CreateUIWidgetOptions,
  ENGINE_VERSION,
  type EngineSnapshot,
  type EntityComponentData,
  type EntityUpdatePatch,
  type GizmoMode,
  type UIWidget,
  type VariableValue,
  VOXEL_BLOCK_META,
  VOXEL_HOTBAR_PRESETS,
  type VoxelBlockPreset,
  type SceneJSON,
  type SkyShaderLabParams,
  type WaterShaderLabParams,
  type WorldEnvironment,
} from '../engine';
import type { TimeOfDayKey, WorldBiomeKey } from '../games/WorldPresets';
import { ObjectBrowser } from './ObjectBrowser';
import {
  type EditorTab,
  GAMEPLAY_PRESETS,
  type GameKey,
  PRIMITIVE_PRESETS,
  type PartPresetKey,
  type PhysicsKey,
  UI_EXPERIENCE_MODES,
  type UIExperienceMode,
  buttonStyle,
  inputStyle,
  panelStyle,
  rowStyle,
  sectionStyle,
  sectionTitleStyle,
} from './editor/editorStyles';
import { InspectorPanel, type TerrainScatterRequest } from './editor/InspectorPanel';
import { UITab } from './editor/UITab';
const WorldTab = React.lazy(() =>
  import('./editor/WorldTab').then((m) => ({ default: m.WorldTab }))
);

export type { GameKey, PhysicsKey, PartPresetKey } from './editor/editorStyles';

export interface DebugPanelProps {
  isMobile?: boolean;
  onCloseMobile?: () => void;
  onChangeUIMode?: (mode: UIExperienceMode) => void;
  onToggleXRay?: () => void;
  snapshot: EngineSnapshot;
  uiMode?: UIExperienceMode;
  activeGame: GameKey;
  activePhysics: PhysicsKey;
  onSelectGame: (game: GameKey) => void;
  onSelectPhysics: (physics: PhysicsKey) => void;
  onLoadWorldPreset: (biome: WorldBiomeKey, timeOfDay: TimeOfDayKey) => void;
  onPlay: () => void;
  onStopPlay: () => void;
  onTogglePause: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onChangeCameraMode: (mode: CameraMode) => void;
  onChangeGizmoMode: (mode: GizmoMode) => void;
  onChangeGridSnap: (snap: number | null) => void;
  onToggleBloom: () => void;
  onToggleRealisticWater: () => void;
  onToggleRealisticEnvironment: () => void;
  onToggleCinematicGraphics?: () => void;
  onSetGraphicsQuality: (quality: 'lightweight' | 'realistic' | 'cinematic') => void;
  onSetWaterShaderLab?: (params: Partial<WaterShaderLabParams>) => void;
  onSetSkyShaderLab?: (params: Partial<SkyShaderLabParams>) => void;
  aiBridgeState?: AIBridgeStateSnapshot;
  onConnectAIBridge?: (url: string, token: string, requireConfirm: boolean) => void;
  onDisconnectAIBridge?: () => void;
  onSetAIBridgeConfirm?: (requireConfirm: boolean) => void;
  onGetHistoryTimeline?: () => SceneJSON[];
  onPreviewHistorySnapshot?: (snapshot: SceneJSON) => void;
  onToggleDebugColliders: () => void;
  onFocusSelected: () => void;
  onSelectEntity: (id: string | null, additive?: boolean) => void;
  onDuplicateSelected: () => void;
  onRemoveSelected: () => void;
  onSpawnPreset: (preset: PartPresetKey, voxelType?: VoxelBlockPreset) => void;
  onClearScene: () => void;
  onUpdateEntity: (id: string, patch: EntityUpdatePatch) => void;
  onSetEntityParent: (childId: string, parentId: string | null) => void;
  onSetEntityComponent: (id: string, key: string, data: EntityComponentData) => void;
  onRemoveEntityComponent: (id: string, key: string) => void;
  onDuplicateEntity: (id: string) => void;
  onRemoveEntity: (id: string) => void;
  onSavePrefab: (entityId: string, name: string) => void;
  onSpawnPrefab: (name: string) => void;
  onRemovePrefab: (name: string) => void;
  onUpdateEnvironment: (partial: Partial<WorldEnvironment>) => void;
  onSetMuted: (muted: boolean) => void;
  onSetMasterVolume: (volume: number) => void;
  onSetVariable: (name: string, value: VariableValue) => void;
  onDeleteVariable: (name: string) => void;
  onAddLevel: (name?: string) => void;
  onSwitchLevel: (id: string) => void;
  onDeleteLevel: (id: string) => void;
  onAddUIWidget: (options?: CreateUIWidgetOptions) => void;
  onUpdateUIWidget: (id: string, patch: Partial<UIWidget>) => void;
  onRemoveUIWidget: (id: string) => void;
  onExportJSON: () => string;
  onImportJSON: (json: string) => void;
  showObjectBrowser: boolean;
  onToggleObjectBrowser: () => void;
  onOpenCharacterStudio: (entityId?: string) => void;
  onOpenScriptModal: (entityId: string) => void;
  onOpenAIStudioForEntity?: (entityId: string, repairError?: string) => void;
  onSelectEntities: (ids: readonly string[]) => void;
  onFocusEntity: (id: string) => void;
  onGroupSelected: () => void;
  onCopySelected?: () => void;
  onPasteEntities?: () => void;
  onAlignSelected?: (axis: AlignAxis, mode: AlignMode) => void;
  onDistributeSelected?: (axis: AlignAxis) => void;
  onBulkUpdateEntities: (ids: readonly string[], patch: BulkEntityPatch) => void;
  onSnapEntitiesToTerrain?: (ids: readonly string[]) => number;
  onScatterOnTerrain?: (req: TerrainScatterRequest) => {
    placedPoints: number;
    spawnedCount: number;
  };
}

export const DebugPanel: React.FC<DebugPanelProps> = React.memo(({
  isMobile = false,
  onCloseMobile,
  onChangeUIMode,
  onToggleXRay,
  snapshot,
  uiMode = 'standard',
  activeGame,
  activePhysics,
  onSelectGame,
  onSelectPhysics,
  onLoadWorldPreset,
  onPlay,
  onStopPlay,
  onTogglePause,
  onUndo,
  onRedo,
  onChangeCameraMode,
  onChangeGizmoMode,
  onChangeGridSnap,
  onToggleBloom,
  onToggleRealisticWater,
  onToggleRealisticEnvironment,
  onToggleCinematicGraphics,
  onSetGraphicsQuality,
  onSetWaterShaderLab,
  onSetSkyShaderLab,
  aiBridgeState,
  onConnectAIBridge,
  onDisconnectAIBridge,
  onSetAIBridgeConfirm,
  onGetHistoryTimeline,
  onPreviewHistorySnapshot,
  onToggleDebugColliders,
  onFocusSelected,
  onSelectEntity,
  onDuplicateSelected,
  onRemoveSelected,
  onSpawnPreset,
  onClearScene,
  onUpdateEntity,
  onSetEntityParent,
  onSetEntityComponent,
  onRemoveEntityComponent,
  onDuplicateEntity,
  onRemoveEntity,
  onSavePrefab,
  onSpawnPrefab,
  onRemovePrefab,
  onUpdateEnvironment,
  onSetMuted,
  onSetMasterVolume,
  onSetVariable,
  onDeleteVariable,
  onAddLevel,
  onSwitchLevel,
  onDeleteLevel,
  onAddUIWidget,
  onUpdateUIWidget,
  onRemoveUIWidget,
  onExportJSON,
  onImportJSON,
  onToggleObjectBrowser,
  onOpenCharacterStudio,
  onOpenScriptModal,
  onOpenAIStudioForEntity,
  onSelectEntities,
  onFocusEntity,
  onGroupSelected,
  onCopySelected,
  onPasteEntities,
  onAlignSelected,
  onDistributeSelected,
  onBulkUpdateEntities,
  onSnapEntitiesToTerrain,
  onScatterOnTerrain,
}) => {
  const [activeTab, setActiveTab] = useState<EditorTab>('scene');
  const [paletteVoxelType, setPaletteVoxelType] = useState<VoxelBlockPreset>('grass');
  const [showQuickGuide, setShowQuickGuide] = useState(false);
  const [bulkTag, setBulkTag] = useState('');
  const [bulkColor, setBulkColor] = useState('#38bdf8');

  const selectedEntity =
    snapshot.entities.find((e) => e.id === snapshot.selectedEntityId) ?? null;

  return (
    <aside
      style={
        isMobile
          ? {
              ...panelStyle,
              width: '100%',
              flex: 1,
              minHeight: 0,
              height: 'auto',
              borderLeft: 'none',
              padding: '10px 12px 16px',
            }
          : panelStyle
      }
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <img
            src="./atsutaro-logo.png"
            alt="atsutaro"
            style={{ height: 19, width: 'auto', display: 'block', objectFit: 'contain', flexShrink: 0 }}
          />
          <strong style={{ fontSize: 16, color: '#f8fafc', whiteSpace: 'nowrap' }}>
            Clarity Studio
          </strong>
          <span
            style={{
              fontSize: 11.5,
              fontWeight: 700,
              padding: '1px 7px',
              borderRadius: 999,
              background: uiMode === 'engineer' ? 'rgba(245, 158, 11, 0.18)' : 'rgba(56, 189, 248, 0.14)',
              border: uiMode === 'engineer' ? '1px solid rgba(245, 158, 11, 0.5)' : '1px solid rgba(56, 189, 248, 0.4)',
              color: uiMode === 'engineer' ? '#fcd34d' : '#7dd3fc',
              flexShrink: 0,
            }}
          >
            v{ENGINE_VERSION}{uiMode === 'engineer' ? ' · ENG' : uiMode === 'beginner' ? ' · 入門' : ''}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span
            style={{
              fontSize: 13,
              fontWeight: 700,
              padding: '3px 10px',
              borderRadius: 999,
              background: snapshot.mode === 'play' ? '#065f46' : '#1e3a5f',
              color: snapshot.mode === 'play' ? '#6ee7b7' : '#7dd3fc',
            }}
          >
            {snapshot.mode === 'play' ? 'PLAY' : 'EDIT'} · {Math.round(1 / snapshot.fixedTimeStep)}Hz
          </span>
          <button
            type="button"
            style={{
              ...buttonStyle(showQuickGuide),
              flex: 'none',
              minWidth: 32,
              padding: '3px 9px',
              fontSize: 14,
              borderRadius: 999,
            }}
            data-help-title="操作ガイド早見表"
            data-help="主要ボタンの機能とキーボードショートカットの一覧を開閉します。"
            onClick={() => setShowQuickGuide((v) => !v)}
          >
            ?
          </button>
          {isMobile && onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              style={{
                ...buttonStyle(false),
                flex: 'none',
                minWidth: 36,
                padding: '4px 10px',
                fontSize: 14,
              }}
              aria-label="編集パネルを閉じる"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {isMobile && (onChangeUIMode || (onToggleXRay && uiMode !== 'beginner')) && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
          {onChangeUIMode && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                background: '#0f172a',
                border: '1px solid #334155',
                borderRadius: 8,
                padding: 2,
                gap: 2,
              }}
            >
              {UI_EXPERIENCE_MODES.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => onChangeUIMode(m.key)}
                  style={{
                    padding: '5px 9px',
                    borderRadius: 6,
                    border: 'none',
                    background: uiMode === m.key ? '#0284c7' : 'transparent',
                    color: uiMode === m.key ? '#ffffff' : '#94a3b8',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {m.emoji} {m.label}
                </button>
              ))}
            </div>
          )}
          {onToggleXRay && uiMode !== 'beginner' && (
            <button
              type="button"
              onClick={onToggleXRay}
              style={{
                ...buttonStyle(snapshot.xrayEnabled),
                flex: 'none',
                padding: '5px 10px',
                fontSize: 12.5,
              }}
            >
              🦴 X-Ray
            </button>
          )}
        </div>
      )}

      {showQuickGuide && (
        <div
          style={{
            background: '#0f172a',
            border: '1px solid #38bdf8',
            borderRadius: 8,
            padding: '10px 12px',
            fontSize: 13,
            lineHeight: 1.55,
            color: '#e2e8f0',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
          }}
        >
          <strong style={{ color: '#38bdf8', fontSize: 13.5 }}>操作 &amp; ショートカット早見表</strong>
          <div>
            <strong>カメラ:</strong> <code>2D</code>（真横）/ <code>3D</code>（右ドラッグ回転・ホイール拡大）/ <code>FPS</code>（一人称・WASD）
          </div>
          <div>
            <strong>ギズモ:</strong> <code>W</code> 移動 / <code>E</code> 回転 / <code>R</code> 拡大縮小 / <code>F</code> 選択へフォーカス
          </div>
          <div>
            <strong>編集:</strong> <code>Ctrl+Z</code> 戻す / <code>Ctrl+Y</code> やり直し / <code>Ctrl+D</code> 複製 / <code>Delete</code> 削除 / <code>Shift+クリック</code> 複数選択
          </div>
          <div>
            <strong>テスト:</strong> <code>▶ Play</code> で即実行、<code>■ Stop</code> で編集前の状態へ自動復元
          </div>
        </div>
      )}

      {/* Play / Stop / Undo / Redo コンパクトバー */}
      <div style={rowStyle}>
        {snapshot.mode === 'edit' ? (
          <button
            type="button"
            style={{ ...buttonStyle(true), background: '#047857', borderColor: '#10b981' }}
            data-help-title="テストプレイ開始"
            data-help="現在のシーンでゲームを実行します。編集状態は自動保存され、■ Stop で元に戻せます。"
            onClick={(e) => {
              e.currentTarget.blur();
              onPlay();
            }}
          >
            ▶ Play
          </button>
        ) : (
          <>
            <button
              type="button"
              style={{ ...buttonStyle(true), background: '#991b1b', borderColor: '#f87171' }}
              data-help-title="編集モードへ戻る"
              data-help="テストプレイを終了し、▶ Play を押す前の配置・状態へ復元します。"
              onClick={onStopPlay}
            >
              ■ Stop
            </button>
            <button
              type="button"
              style={buttonStyle(snapshot.isPaused)}
              data-help-title="一時停止 / 再開"
              data-help="テストプレイ中の物理演算とゲーム進行を一時停止・再開します。"
              onClick={onTogglePause}
            >
              {snapshot.isPaused ? 'Resume' : 'Pause'}
            </button>
          </>
        )}
        <button
          type="button"
          aria-disabled={!snapshot.history.canUndo}
          style={{ ...buttonStyle(false, !snapshot.history.canUndo), flex: 'none', minWidth: 56 }}
          data-help-title="元に戻す (Undo)"
          data-help-shortcut="Ctrl+Z"
          data-help="直前の編集操作を 1 つ元に戻します（最大 50 件の履歴を保持）。"
          onClick={() => {
            if (snapshot.history.canUndo) onUndo();
          }}
        >
          ↶ {snapshot.history.pastCount}
        </button>
        <button
          type="button"
          aria-disabled={!snapshot.history.canRedo}
          style={{ ...buttonStyle(false, !snapshot.history.canRedo), flex: 'none', minWidth: 56 }}
          data-help-title="やり直す (Redo)"
          data-help-shortcut="Ctrl+Y"
          data-help="元に戻した編集操作をやり直します。"
          onClick={() => {
            if (snapshot.history.canRedo) onRedo();
          }}
        >
          ↷ {snapshot.history.futureCount}
        </button>
      </div>

      {/* Tabs: Scene / UI / World */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
        {(
          [
            [
              'scene',
              'Scene',
              'Scene タブ',
              'カメラ・ギズモ切替、パーツ配置、オブジェクト一覧（Hierarchy）、詳細設定（Inspector）を行います。',
            ],
            [
              'ui',
              `UI (${snapshot.uiWidgets.length})`,
              'UI タブ',
              '画面上に重ねて表示するゲーム内ボタン・テキスト・HPバー・クロスヘア等を配置・編集します。',
            ],
            [
              'world',
              'World',
              'World タブ',
              'マルチステージ管理、物理エンジン切替、空・霧・BGM、変数、Prefab、保存/HTML書き出しを行います。',
            ],
          ] as const
        ).map(([tab, label, helpTitle, helpText]) => (
          <button
            key={tab}
            type="button"
            style={{
              ...buttonStyle(activeTab === tab),
              minWidth: 0,
              padding: '7px 4px',
              fontSize: 13,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
            data-help-title={helpTitle}
            data-help={helpText}
            onClick={() => setActiveTab(tab)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ==================== TAB 1: SCENE & INSPECTOR ==================== */}
      {activeTab === 'scene' && (
        <>
          {/* カメラ・ギズモ・スナップ・Bloom */}
          <div style={sectionStyle}>
            <div style={sectionTitleStyle}>Viewport / Gizmo (W/E/R)</div>
            <div style={rowStyle}>
              <button
                type="button"
                style={buttonStyle(snapshot.cameraMode === '2d')}
                data-help-title="2D カメラ"
                data-help="真横（平行投影）の 2D 視点へ滑らかに切り替えます。横スクロール制作に最適です。"
                onClick={() => onChangeCameraMode('2d')}
              >
                2D
              </button>
              <button
                type="button"
                style={buttonStyle(snapshot.cameraMode === '3d')}
                data-help-title="3D カメラ"
                data-help="奥行きのある 3D 視点へ切り替えます。右ドラッグで回転、ホイールでズームできます。"
                onClick={() => onChangeCameraMode('3d')}
              >
                3D
              </button>
              <button
                type="button"
                style={buttonStyle(snapshot.cameraMode === 'fps')}
                data-help-title="FPS（一人称）カメラ"
                data-help="プレイヤー目線の一人称カメラに切り替えます。PLAY 中に画面クリックでマウス視点操作になります。"
                onClick={() => onChangeCameraMode('fps')}
              >
                FPS
              </button>
            </div>
            <div style={rowStyle}>
              <button
                type="button"
                style={{ ...buttonStyle(snapshot.bloomEnabled), whiteSpace: 'nowrap', flex: '0 0 auto' }}
                data-help-title="Bloom（発光演出）"
                data-help="光るマテリアル（Emissive）にふわっとした光の滲みをかける演出を ON/OFF します。"
                onClick={onToggleBloom}
              >
                Bloom: {snapshot.bloomEnabled ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                style={{ ...buttonStyle(snapshot.realisticWater), whiteSpace: 'nowrap', flex: '0 0 auto' }}
                data-help-title="リアル水面 (Water Shader)"
                data-help="波・空の反射・太陽光・波紋・泡を描くリアル水面シェーダーを ON/OFF します（重い PC は軽量に切替可能）。"
                onClick={onToggleRealisticWater}
              >
                {snapshot.realisticWater ? '💧 水面: リアル' : '⚡ 水面: 軽量'}
              </button>
              <button
                type="button"
                style={{ ...buttonStyle(snapshot.realisticEnvironment), whiteSpace: 'nowrap', flex: '0 0 auto' }}
                data-help-title="空・IBL・地面質感"
                data-help="太陽/月・流れる雲・空の環境反射(IBL)・地面/岩/木/道路のプロシージャル質感を ON/OFF します。"
                onClick={onToggleRealisticEnvironment}
              >
                {snapshot.realisticEnvironment ? '🌤️ 環境・質感: リアル' : '⚡ 環境・質感: 軽量'}
              </button>
              {uiMode !== 'beginner' && (
                <button
                  type="button"
                  style={buttonStyle(snapshot.debugColliders)}
                  data-help-title="当たり判定の可視化"
                  data-help="各オブジェクトの当たり判定（緑: 固体 / 黄: センサー）をワイヤーフレームで表示します。"
                  onClick={onToggleDebugColliders}
                >
                  Colliders: {snapshot.debugColliders ? 'ON' : 'OFF'}
                </button>
              )}
              <button
                type="button"
                aria-disabled={!snapshot.selectedEntityId}
                style={buttonStyle(false, !snapshot.selectedEntityId)}
                data-help-title="カメラフォーカス"
                data-help-shortcut="F"
                data-help="選択中のオブジェクトが画面中央に来るようカメラを移動します（オブジェクト選択時に有効）。"
                onClick={() => {
                  if (snapshot.selectedEntityId) onFocusSelected();
                }}
              >
                Focus (F)
              </button>
            </div>
            <div style={rowStyle}>
              {(
                [
                  ['translate', '移動ギズモ', 'W', '選択オブジェクトの矢印をドラッグして位置（X/Y/Z）を移動します。'],
                  ['rotate', '回転ギズモ', 'E', '選択オブジェクトのリングをドラッグして向き（回転角）を変更します。'],
                  ['scale', '拡大縮小ギズモ', 'R', '選択オブジェクトのハンドルをドラッグして大きさを変更します。'],
                ] as const
              ).map(([mode, helpTitle, shortcut, helpText]) => (
                <button
                  key={mode}
                  type="button"
                  style={buttonStyle(snapshot.gizmoMode === mode)}
                  data-help-title={helpTitle}
                  data-help-shortcut={shortcut}
                  data-help={helpText}
                  onClick={() => onChangeGizmoMode(mode)}
                >
                  {mode}
                </button>
              ))}
            </div>
            {uiMode !== 'beginner' && (
              <div style={rowStyle}>
                <span style={{ fontSize: 13, color: '#cbd5e1' }}>Snap:</span>
                {[
                  { label: 'OFF', value: null },
                  { label: '0.5', value: 0.5 },
                  { label: '1.0', value: 1.0 },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    style={{ ...buttonStyle(snapshot.gridSnap === opt.value), minWidth: 42, padding: '5px 8px' }}
                    data-help-title="グリッドスナップ"
                    data-help="ギズモ移動時の吸着間隔を切り替えます。0.5 や 1.0 にするとブロックを綺麗に整列できます。"
                    onClick={() => onChangeGridSnap(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* パーツ配置パレット */}
          <div style={sectionStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={sectionTitleStyle}>Part Palette</span>
              <button
                type="button"
                style={{
                  ...buttonStyle(),
                  flex: 'none',
                  minWidth: 0,
                  padding: '4px 9px',
                  fontSize: 13,
                  color: '#fca5a5',
                  borderColor: '#7f1d1d',
                }}
                data-help-title="ワールドを空にする"
                data-help="現在のステージに配置されているオブジェクトをすべて削除します（Undo で復元可能）。"
                onClick={onClearScene}
              >
                Clear World
              </button>
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8', fontWeight: 700 }}>
              Primitives（汎用基本パーツ）
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))', gap: 6 }}>
              {PRIMITIVE_PRESETS.filter(([key]) =>
                uiMode === 'beginner'
                  ? !['road', 'empty', 'trigger', 'scriptNode', 'model'].includes(key)
                  : true
              ).map(([key, label, helpText]) => (
                <button
                  key={key}
                  type="button"
                  style={{ ...buttonStyle(), minWidth: 0, padding: '7px 6px', fontSize: 13 }}
                  data-help-title={label}
                  data-help={helpText}
                  onClick={() => onSpawnPreset(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div style={rowStyle}>
              <select
                style={{ ...inputStyle, flex: 1 }}
                value={paletteVoxelType}
                onChange={(e) => setPaletteVoxelType(e.target.value as VoxelBlockPreset)}
              >
                {VOXEL_HOTBAR_PRESETS.map((v) => (
                  <option key={v} value={v}>
                    {VOXEL_BLOCK_META[v].name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                style={{ ...buttonStyle(), flex: 'none', minWidth: 100, padding: '6px 10px', fontSize: 13 }}
                data-help-title="🧱 Voxel ブロック配置"
                data-help="選択したテクスチャの 1x1 ボクセルブロックを配置します（静的ボクセルは自動バッチング描画）。"
                onClick={() => onSpawnPreset('voxel', paletteVoxelType)}
              >
                🧱 + Voxel
              </button>
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8', fontWeight: 700, marginTop: 2 }}>
              Gameplay Presets（よく使う機能付き）
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))', gap: 6 }}>
              {GAMEPLAY_PRESETS.map(([key, label, helpText]) => (
                <button
                  key={key}
                  type="button"
                  style={{ ...buttonStyle(), minWidth: 0, padding: '7px 6px', fontSize: 13 }}
                  data-help-title={label}
                  data-help={helpText}
                  onClick={() => onSpawnPreset(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              style={{
                ...buttonStyle(true),
                background: '#4c1d95',
                borderColor: '#a855f7',
                marginTop: 2,
                padding: '7px 10px',
                fontSize: 13.5,
              }}
              data-help-title="Character Studio を開く"
              data-help="表情・帽子・装備・カラー・体格を選んでオリジナル 3D キャラクターを作成＆配置します。"
              onClick={() => onOpenCharacterStudio()}
            >
              🧑 Character Studio でキャラ作成
            </button>
          </div>

          {/* オブジェクトブラウザ（タグ別フォルダ＆親子ツリー・検索・表示切替・全体展開） */}
          <ObjectBrowser
            mode="inline"
            entities={snapshot.entities}
            selectedEntityId={snapshot.selectedEntityId}
            selectedEntityIds={snapshot.selectedEntityIds}
            onSelectEntity={onSelectEntity}
            onSelectEntities={onSelectEntities}
            onFocusEntity={onFocusEntity}
            onToggleVisible={(id, visible) =>
              onUpdateEntity(id, { renderable: { visible } })
            }
            onDuplicateSelected={onDuplicateSelected}
            onRemoveSelected={onRemoveSelected}
            onGroupSelected={onGroupSelected}
            onRemoveEntity={onRemoveEntity}
            onRenameEntity={(id, name) => onUpdateEntity(id, { name })}
            onOpenCharacterStudio={onOpenCharacterStudio}
            onOpenScriptModal={onOpenScriptModal}
            onExpandDock={onToggleObjectBrowser}
          />

          {/* 複数選択 一括編集パネル */}
          {snapshot.selectedEntityIds.length > 1 && (
            <div style={{ ...sectionStyle, borderColor: '#a855f7' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                <span style={{ ...sectionTitleStyle, color: '#c084fc' }}>
                  一括編集 ({snapshot.selectedEntityIds.length} 件選択中)
                </span>
                <div style={{ display: 'flex', gap: 4 }}>
                  {onCopySelected && (
                    <button
                      type="button"
                      style={{ ...buttonStyle(), flex: 'none', minWidth: 0, padding: '4px 7px', fontSize: 11.5 }}
                      title="選択オブジェクトをコピー (Ctrl+C)"
                      onClick={onCopySelected}
                    >
                      📋
                    </button>
                  )}
                  {onPasteEntities && (
                    <button
                      type="button"
                      style={{ ...buttonStyle(), flex: 'none', minWidth: 0, padding: '4px 7px', fontSize: 11.5 }}
                      title="クリップボードから貼り付け (Ctrl+V)"
                      onClick={onPasteEntities}
                    >
                      📥
                    </button>
                  )}
                  <button
                    type="button"
                    style={{ ...buttonStyle(), flex: 'none', minWidth: 0, padding: '4px 9px', fontSize: 12 }}
                    title="選択オブジェクトをグループ化 (Ctrl+G)"
                    onClick={onGroupSelected}
                  >
                    📁 グループ化
                  </button>
                </div>
              </div>
              {onAlignSelected && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ fontSize: 11.5, color: '#cbd5e1', fontWeight: 600 }}>
                    📐 整列 (Align)
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 4 }}>
                    {(
                      [
                        ['x', 'min', 'X 最小'],
                        ['x', 'center', 'X 中央'],
                        ['x', 'max', 'X 最大'],
                        ['y', 'min', 'Y 底揃'],
                        ['y', 'center', 'Y 中央'],
                        ['y', 'max', 'Y 上揃'],
                        ['z', 'min', 'Z 奥'],
                        ['z', 'center', 'Z 中央'],
                        ['z', 'max', 'Z 手前'],
                      ] as const
                    ).map(([axis, mode, label]) => (
                      <button
                        key={`${axis}-${mode}`}
                        type="button"
                        style={{ ...buttonStyle(), minWidth: 0, padding: '3px 5px', fontSize: 11.5 }}
                        onClick={() => onAlignSelected(axis, mode)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {onDistributeSelected && snapshot.selectedEntityIds.length >= 3 && (
                <div style={rowStyle}>
                  <span style={{ fontSize: 11.5, color: '#cbd5e1', fontWeight: 600 }}>均等配置:</span>
                  {(['x', 'y', 'z'] as const).map((axis) => (
                    <button
                      key={axis}
                      type="button"
                      style={{ ...buttonStyle(), minWidth: 42, padding: '3px 6px', fontSize: 11.5 }}
                      onClick={() => onDistributeSelected(axis)}
                    >
                      {axis.toUpperCase()} 均等
                    </button>
                  ))}
                </div>
              )}
              <div style={rowStyle}>
                {([
                  ['ΔX -1', { deltaX: -1 }],
                  ['ΔX +1', { deltaX: 1 }],
                  ['ΔY +1', { deltaY: 1 }],
                  ['ΔY -1', { deltaY: -1 }],
                  ['ΔZ -1', { deltaZ: -1 }],
                  ['ΔZ +1', { deltaZ: 1 }],
                ] as const).map(([label, patch]) => (
                  <button
                    key={label}
                    type="button"
                    style={{ ...buttonStyle(), minWidth: 48, padding: '4px 6px', fontSize: 12 }}
                    onClick={() => onBulkUpdateEntities(snapshot.selectedEntityIds, patch)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div style={rowStyle}>
                <input
                  type="text"
                  placeholder="一括 Tag..."
                  style={{ ...inputStyle, flex: 1, minWidth: 80 }}
                  value={bulkTag}
                  onChange={(e) => setBulkTag(e.target.value)}
                />
                <button
                  type="button"
                  style={{ ...buttonStyle(), flex: 'none', minWidth: 0, padding: '5px 9px', fontSize: 12 }}
                  onClick={() => {
                    if (bulkTag.trim()) {
                      onBulkUpdateEntities(snapshot.selectedEntityIds, { tag: bulkTag.trim() });
                    }
                  }}
                >
                  Tag適用
                </button>
                <input
                  type="color"
                  style={{ ...inputStyle, width: 38, padding: 1, height: 28 }}
                  value={bulkColor}
                  onChange={(e) => setBulkColor(e.target.value)}
                />
                <button
                  type="button"
                  style={{ ...buttonStyle(), flex: 'none', minWidth: 0, padding: '5px 9px', fontSize: 12 }}
                  onClick={() => onBulkUpdateEntities(snapshot.selectedEntityIds, { color: bulkColor })}
                >
                  色適用
                </button>
              </div>
              <div style={rowStyle}>
                <button
                  type="button"
                  style={{ ...buttonStyle(), padding: '4px 6px', fontSize: 12 }}
                  onClick={() => onBulkUpdateEntities(snapshot.selectedEntityIds, { visible: true })}
                >
                  👁 表示
                </button>
                <button
                  type="button"
                  style={{ ...buttonStyle(), padding: '4px 6px', fontSize: 12 }}
                  onClick={() => onBulkUpdateEntities(snapshot.selectedEntityIds, { visible: false })}
                >
                  🚫 非表示
                </button>
                <button
                  type="button"
                  style={{ ...buttonStyle(), padding: '4px 6px', fontSize: 12 }}
                  onClick={() => onBulkUpdateEntities(snapshot.selectedEntityIds, { isStatic: true })}
                >
                  Static ON
                </button>
                <button
                  type="button"
                  style={{ ...buttonStyle(), padding: '4px 6px', fontSize: 12 }}
                  onClick={() => onBulkUpdateEntities(snapshot.selectedEntityIds, { isTrigger: true })}
                >
                  Trigger ON
                </button>
                {onSnapEntitiesToTerrain &&
                  snapshot.entities.some((e) => e.renderable.type === 'terrain3d') && (
                    <button
                      type="button"
                      style={{
                        ...buttonStyle(),
                        padding: '4px 6px',
                        fontSize: 12,
                        color: '#86efac',
                        borderColor: '#166534',
                        background: '#052e16',
                      }}
                      onClick={() => onSnapEntitiesToTerrain(snapshot.selectedEntityIds)}
                    >
                      ⛰️ 地形にスナップ
                    </button>
                  )}
              </div>
            </div>
          )}

          {/* インスペクター */}
          {selectedEntity && snapshot.selectedEntityIds.length <= 1 && (
            <InspectorPanel
              entity={selectedEntity}
              allEntities={snapshot.entities}
              uiMode={uiMode}
              onUpdateEntity={onUpdateEntity}
              onSetEntityParent={onSetEntityParent}
              onSetEntityComponent={onSetEntityComponent}
              onRemoveEntityComponent={onRemoveEntityComponent}
              onDuplicateEntity={onDuplicateEntity}
              onRemoveEntity={onRemoveEntity}
              onSavePrefab={onSavePrefab}
              onOpenCharacterStudio={onOpenCharacterStudio}
              onOpenScriptModal={onOpenScriptModal}
              onOpenAIStudioForEntity={onOpenAIStudioForEntity}
              onSnapEntitiesToTerrain={onSnapEntitiesToTerrain}
              onScatterOnTerrain={onScatterOnTerrain}
            />
          )}
        </>
      )}

      {/* ==================== TAB 2: IN-GAME UI EDITOR ==================== */}
      {activeTab === 'ui' && (
        <UITab
          snapshot={snapshot}
          onAddUIWidget={onAddUIWidget}
          onUpdateUIWidget={onUpdateUIWidget}
          onRemoveUIWidget={onRemoveUIWidget}
        />
      )}

      {/* ==================== TAB 3: WORLD, PREFABS & SAVE ==================== */}
      {activeTab === 'world' && (
        <React.Suspense
          fallback={
            <div style={{ padding: 12, fontSize: 12.5, color: '#94a3b8' }}>
              ワールド設定を読み込み中...
            </div>
          }
        >
        <WorldTab
          snapshot={snapshot}
          uiMode={uiMode}
          activeGame={activeGame}
          activePhysics={activePhysics}
          onSelectGame={onSelectGame}
          onSelectPhysics={onSelectPhysics}
          onAddLevel={onAddLevel}
          onSwitchLevel={onSwitchLevel}
          onDeleteLevel={onDeleteLevel}
          onSetMuted={onSetMuted}
          onSetMasterVolume={onSetMasterVolume}
          onUpdateEnvironment={onUpdateEnvironment}
          onSpawnPrefab={onSpawnPrefab}
          onRemovePrefab={onRemovePrefab}
          onSetVariable={onSetVariable}
          onDeleteVariable={onDeleteVariable}
          onExportJSON={onExportJSON}
          onImportJSON={onImportJSON}
          onLoadWorldPreset={onLoadWorldPreset}
          onToggleBloom={onToggleBloom}
          onToggleRealisticWater={onToggleRealisticWater}
          onToggleRealisticEnvironment={onToggleRealisticEnvironment}
          onToggleCinematicGraphics={onToggleCinematicGraphics}
          onSetGraphicsQuality={onSetGraphicsQuality}
          onSetWaterShaderLab={onSetWaterShaderLab}
          onSetSkyShaderLab={onSetSkyShaderLab}
          aiBridgeState={aiBridgeState}
          onConnectAIBridge={onConnectAIBridge}
          onDisconnectAIBridge={onDisconnectAIBridge}
          onSetAIBridgeConfirm={onSetAIBridgeConfirm}
          onGetHistoryTimeline={onGetHistoryTimeline}
          onPreviewHistorySnapshot={onPreviewHistorySnapshot}
        />
        </React.Suspense>
      )}

      <div
        style={{
          marginTop: 'auto',
          padding: '8px 10px',
          borderRadius: 6,
          background: '#0f172a',
          border: '1px solid #263145',
          fontSize: 12.5,
          color: '#cbd5e1',
          lineHeight: 1.45,
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
        }}
      >
        <div>💡 各ボタンにカーソルやフォーカスを合わせると詳しい説明が表示されます（上部「?」で早見表）</div>
        <div style={{ fontSize: 11.5, color: '#64748b', display: 'flex', justifyContent: 'space-between' }}>
          <span>Clarity Engine v{ENGINE_VERSION}</span>
          <span>by atsutaro</span>
        </div>
      </div>
    </aside>
  );
});
