import React, { useRef, useState } from 'react';
import {
  ENGINE_CONCEPT_GLOSSARY,
  SKY_DEBUG_LAYERS,
  WATER_DEBUG_LAYERS,
  diffScenes,
  generateAISpecMarkdown,
  generateBlankChallengePrompt,
  getSceneSummary,
  getSkyShaderSnippetLines,
  getWaterShaderSnippetLines,
  validateSceneJSON,
  type AIBridgeStateSnapshot,
  BGM_PRESET_OPTIONS,
  type BgmPreset,
  type EngineSnapshot,
  type SceneJSON,
  type SfxSlot,
  type SkyDebugLayer,
  type SkyPreset,
  type SkyShaderLabParams,
  type VariableValue,
  type WaterDebugLayer,
  type WaterShaderLabParams,
  type WorldEnvironment,
} from '../../engine';
import { ASSET_CATALOG } from '../../games/AssetCatalog';
import { downloadStandaloneGameHtml } from '../../utils/exportHtml';
import { encodeProjectToShareUrl } from '../../utils/shareUrl';
import {
  TIME_OF_DAY_PRESETS,
  WORLD_BIOME_PRESETS,
  type TimeOfDayKey,
  type WorldBiomeKey,
} from '../../games/WorldPresets';
import {
  type GameKey,
  type PhysicsKey,
  type UIExperienceMode,
  buttonStyle,
  inputStyle,
  labelStyle,
  parseNum,
  rowStyle,
  sectionStyle,
  sectionTitleStyle,
} from './editorStyles';

const LOCAL_STORAGE_KEY = 'blocka_saved_scene_v2';

export interface WorldTabProps {
  snapshot: EngineSnapshot;
  uiMode?: UIExperienceMode;
  activeGame: GameKey;
  activePhysics: PhysicsKey;
  onSelectGame: (game: GameKey) => void;
  onSelectPhysics: (physics: PhysicsKey) => void;
  onAddLevel: (name?: string) => void;
  onSwitchLevel: (id: string) => void;
  onDeleteLevel: (id: string) => void;
  onSetMuted: (muted: boolean) => void;
  onSetMasterVolume: (volume: number) => void;
  onUpdateEnvironment: (partial: Partial<WorldEnvironment>) => void;
  onSpawnPrefab: (name: string) => void;
  onRemovePrefab: (name: string) => void;
  onSetVariable: (name: string, value: VariableValue) => void;
  onDeleteVariable: (name: string) => void;
  onExportJSON: () => string;
  onImportJSON: (json: string) => void;
  onLoadWorldPreset: (biome: WorldBiomeKey, timeOfDay: TimeOfDayKey) => void;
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
}

export const WorldTab: React.FC<WorldTabProps> = React.memo(
  ({
    snapshot,
    uiMode = 'standard',
    activeGame,
    activePhysics,
    onSelectGame,
    onSelectPhysics,
    onAddLevel,
    onSwitchLevel,
    onDeleteLevel,
    onSetMuted,
    onSetMasterVolume,
    onUpdateEnvironment,
    onSpawnPrefab,
    onRemovePrefab,
    onSetVariable,
    onDeleteVariable,
    onExportJSON,
    onImportJSON,
    onLoadWorldPreset,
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
  }) => {
    const [selectedTimeOfDay, setSelectedTimeOfDay] = useState<TimeOfDayKey>('day');
    const [audioNotice, setAudioNotice] = useState('');
    const [showGlossary, setShowGlossary] = useState(false);
    const [mcpUrl, setMcpUrl] = useState(() => {
      try {
        if (typeof window !== 'undefined') {
          const raw = window.sessionStorage.getItem('clarity_mcp_session_v1');
          if (raw) {
            const parsed = JSON.parse(raw) as { url?: unknown };
            if (typeof parsed.url === 'string' && parsed.url.trim()) return parsed.url;
          }
        }
      } catch {
        // ignore storage errors
      }
      return 'ws://127.0.0.1:4175';
    });
    const [mcpToken, setMcpToken] = useState(() => {
      try {
        if (typeof window !== 'undefined') {
          const raw = window.sessionStorage.getItem('clarity_mcp_session_v1');
          if (raw) {
            const parsed = JSON.parse(raw) as { token?: unknown };
            if (typeof parsed.token === 'string') return parsed.token;
          }
        }
      } catch {
        // ignore storage errors
      }
      return '';
    });
    const [mcpRequireConfirm, setMcpRequireConfirm] = useState<boolean>(() => {
      try {
        if (typeof window !== 'undefined') {
          const saved = window.localStorage.getItem('clarity_mcp_require_confirm_v1');
          if (saved === '0') return false;
          if (saved === '1') return true;
        }
      } catch {
        // localStorage 利用不可環境では既定値（確認あり）を使用
      }
      return true;
    });
    const [showDiffDetails, setShowDiffDetails] = useState(true);
    const [replayTimeline, setReplayTimeline] = useState<SceneJSON[] | null>(null);
    const [replayIndex, setReplayIndex] = useState(0);
    const [blankTheme, setBlankTheme] = useState('3D 射撃場');
    const [aiEduNotice, setAiEduNotice] = useState<string | null>(null);
    const [waterLab, setWaterLab] = useState<WaterShaderLabParams>({
      debugLayer: 0,
      waveScale: 1.0,
      fresnelScale: 1.0,
    });
    const [skyLab, setSkyLab] = useState<SkyShaderLabParams>({
      debugLayer: 0,
      cloudScale: 1.0,
      sunGlowScale: 1.0,
    });
    const [shaderLabTarget, setShaderLabTarget] = useState<'water' | 'sky'>('water');
    const bgmInputRef = useRef<HTMLInputElement | null>(null);

    const updateWaterLab = (patch: Partial<WaterShaderLabParams>): void => {
      setWaterLab((prev) => {
        const next = { ...prev, ...patch };
        onSetWaterShaderLab?.(next);
        return next;
      });
    };

    const updateSkyLab = (patch: Partial<SkyShaderLabParams>): void => {
      setSkyLab((prev) => {
        const next = { ...prev, ...patch };
        onSetSkyShaderLab?.(next);
        return next;
      });
    };

    const handleAudioFile = (
      file: File,
      onLoaded: (dataUrl: string, fileName: string) => void
    ): void => {
      if (file.size > 5 * 1024 * 1024) {
        setAudioNotice('5MB 以下の音声ファイル (.mp3 / .wav / .ogg) を選んでください');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          onLoaded(reader.result, file.name);
          setAudioNotice(`読込完了: ${file.name}`);
        }
      };
      reader.onerror = () => setAudioNotice('音声ファイルの読み込みに失敗しました');
      reader.readAsDataURL(file);
    };
    const [jsonText, setJsonText] = useState('');
    const [jsonStatus, setJsonStatus] = useState<string | null>(null);
    const [isDragOver, setIsDragOver] = useState(false);
    const [newVarName, setNewVarName] = useState('');
    const [newVarVal, setNewVarVal] = useState('0');
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const handleExport = (): void => {
      const exported = onExportJSON();
      setJsonText(exported);
      setJsonStatus('Scene JSON (v2) をエクスポートしました');
    };

    const handleImport = (textOverride?: string): void => {
      const raw = textOverride ?? jsonText;
      if (!raw.trim()) {
        setJsonStatus('JSON を入力してください');
        return;
      }
      try {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        const isProject =
          parsed && parsed.format === 'blocka-project' && Array.isArray(parsed.levels);
        if (!isProject) {
          const check = validateSceneJSON(parsed);
          if (!check.valid) {
            const first = check.errors[0];
            setJsonStatus(
              `検証エラー (${check.errors.length}件): ${first.path}${first.line ? ` L${first.line}` : ''} — ${first.message}`
            );
            return;
          }
          onImportJSON(raw);
          if (textOverride !== undefined) {
            setJsonText(textOverride);
          }
          setJsonStatus(
            check.warnings.length > 0
              ? `読込完了（警告 ${check.warnings.length} 件: ${check.warnings[0].message}）`
              : 'Scene JSON を検証・読み込みました'
          );
          return;
        }

        onImportJSON(raw);
        if (textOverride !== undefined) {
          setJsonText(textOverride);
        }
        setJsonStatus('Project JSON を読み込みました');
      } catch (err) {
        setJsonStatus(`読込エラー: ${err instanceof Error ? err.message : String(err)}`);
      }
    };

    const handleDownloadFile = (): void => {
      const exported = onExportJSON();
      setJsonText(exported);
      const blob = new Blob([exported], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `clarity-scene-${activeGame}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setJsonStatus('JSON ファイルをダウンロードしました');
    };

    const handleReadFile = (file: File): void => {
      const reader = new FileReader();
      reader.onload = () => {
        const content = typeof reader.result === 'string' ? reader.result : '';
        handleImport(content);
      };
      reader.readAsText(file);
    };

    const handleCopyShareLink = async (): Promise<void> => {
      try {
        const exported = onExportJSON();
        const url = await encodeProjectToShareUrl(exported);
        await navigator.clipboard?.writeText(url);
        setJsonStatus(`共有プレイURLをコピーしました (${url.length}文字)`);
      } catch (err) {
        setJsonStatus(`URL生成エラー: ${err instanceof Error ? err.message : String(err)}`);
      }
    };

    const handleSaveLocal = (): void => {
      try {
        const exported = onExportJSON();
        localStorage.setItem(LOCAL_STORAGE_KEY, exported);
        setJsonText(exported);
        setJsonStatus('ブラウザ (localStorage) に保存しました');
      } catch (err) {
        setJsonStatus(`保存エラー: ${err instanceof Error ? err.message : String(err)}`);
      }
    };

    const handleLoadLocal = (): void => {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (!saved) {
        setJsonStatus('localStorage に保存されたシーンがありません');
        return;
      }
      handleImport(saved);
    };

    return (
      <>
        {/* マルチステージ（Levels）管理 */}
        <div style={sectionStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={sectionTitleStyle}>
              Stages / Levels ({snapshot.levels.length})
            </span>
            <button
              type="button"
              style={{ ...buttonStyle(true), flex: 'none', minWidth: 0, padding: '4px 10px', fontSize: 13 }}
              data-help-title="ステージを追加"
              data-help="新しいステージ（レベル）を追加します。Goal や Blueprint からステージ遷移できます。"
              onClick={() => onAddLevel()}
            >
              + Add Stage
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {snapshot.levels.map((lvl) => {
              const isActive = lvl.id === snapshot.activeLevelId;
              return (
                <div
                  key={lvl.id}
                  onClick={() => onSwitchLevel(lvl.id)}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '6px 10px',
                    borderRadius: 6,
                    cursor: 'pointer',
                    background: isActive ? '#0c4a6e' : '#0f172a',
                    border: `1px solid ${isActive ? '#38bdf8' : '#334155'}`,
                  }}
                >
                  <span style={{ fontSize: 14, fontWeight: isActive ? 700 : 400 }}>
                    {isActive ? '● ' : ''}
                    {lvl.name}
                  </span>
                  {snapshot.levels.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteLevel(lvl.id);
                      }}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#f87171',
                        cursor: 'pointer',
                      }}
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* 広大なワールド＆時間帯プリセット */}
        <div style={sectionStyle}>
          <div style={sectionTitleStyle}>World Presets (広大なワールド × 時間帯)</div>
          <div style={{ fontSize: 12, color: '#94a3b8', fontWeight: 700 }}>
            時間帯（現在のワールドにも即反映）
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 5 }}>
            {TIME_OF_DAY_PRESETS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                style={{
                  ...buttonStyle(selectedTimeOfDay === preset.key || snapshot.environment.skyPreset === preset.key),
                  minWidth: 0,
                  padding: '6px 4px',
                  fontSize: 13,
                }}
                data-help-title={`${preset.emoji} ${preset.label}`}
                data-help={`${preset.description}（配置済みオブジェクトを消さずに空・霧・環境光を切り替えます）`}
                onClick={() => {
                  setSelectedTimeOfDay(preset.key);
                  onUpdateEnvironment(preset.environment);
                }}
              >
                {preset.emoji} {preset.label}
              </button>
            ))}
          </div>

          <div style={{ fontSize: 12, color: '#94a3b8', fontWeight: 700, marginTop: 2 }}>
            ワールド生成（キャラ付き・すぐ探索可）
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6 }}>
            {WORLD_BIOME_PRESETS.map((biome) => (
              <button
                key={biome.key}
                type="button"
                style={{
                  ...buttonStyle(),
                  minWidth: 0,
                  padding: '8px 9px',
                  textAlign: 'left',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2,
                }}
                data-help-title={`${biome.emoji} ${biome.label}`}
                data-help={biome.description}
                onClick={() => onLoadWorldPreset(biome.key, selectedTimeOfDay)}
              >
                <span style={{ fontSize: 13.5, fontWeight: 700, color: '#f8fafc' }}>
                  {biome.emoji} {biome.label}
                </span>
                <span style={{ fontSize: 11, color: '#7dd3fc', fontWeight: 500 }}>
                  {biome.badge}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* ゲームテンプレート & 物理切替 */}
        <div style={sectionStyle}>
          <div style={sectionTitleStyle}>World Template &amp; Physics</div>
          <div style={rowStyle}>
            <button
              type="button"
              style={buttonStyle(activeGame === 'sandbox')}
              data-help-title="Blank World テンプレート"
              data-help="基準フロアだけの広い空間から自由にパーツを置いて作るサンドボックスを開始します。"
              onClick={() => onSelectGame('sandbox')}
            >
              Blank World
            </button>
            <button
              type="button"
              style={buttonStyle(activeGame === 'platformer')}
              data-help-title="Platformer テンプレート"
              data-help="マリオ風の横スクロール・アクションデモを読み込みます。"
              onClick={() => onSelectGame('platformer')}
            >
              Platformer
            </button>
            <button
              type="button"
              style={buttonStyle(activeGame === 'demo')}
              data-help-title="Top-Down テンプレート"
              data-help="見下ろし視点のアクションデモを読み込みます。"
              onClick={() => onSelectGame('demo')}
            >
              Top-Down
            </button>
            <button
              type="button"
              style={buttonStyle(activeGame === 'kart')}
              data-help-title="Kart GP テンプレート"
              data-help="12台・3周・3段階ドリフト・反重力・アイテム2枠の3Dカートレースを読み込みます。"
              onClick={() => onSelectGame('kart')}
            >
              🏎️ Kart GP
            </button>
          </div>
          {uiMode !== 'beginner' && (
            <>
              <div style={rowStyle}>
                <button
                  type="button"
                  style={buttonStyle(activePhysics === 'aabb')}
                  data-help-title="SimpleAABB 物理"
                  data-help="軽量で安定した自作 3D AABB/Sphere 物理エンジンを使用します（横スクロール・ボクセル向け）。"
                  onClick={() => onSelectPhysics('aabb')}
                >
                  SimpleAABB
                </button>
                <button
                  type="button"
                  style={buttonStyle(activePhysics === 'rapier')}
                  data-help-title="Rapier3D 物理"
                  data-help="WebAssembly 製 3D 剛体物理エンジンを使用します（積み木崩しや本格的な衝突向け）。"
                  onClick={() => onSelectPhysics('rapier')}
                >
                  Rapier3D
                </button>
              </div>
              <div style={{ fontSize: 11.5, color: '#94a3b8', lineHeight: 1.45 }}>
                {activePhysics === 'aabb'
                  ? '💡 SimpleAABB: 超軽量・決定論的（教育/2D/ボクセル向け、摩擦・剛体回転は非対応）'
                  : '💡 Rapier3D: Wasm 剛体物理（転がり・摩擦・反発・積み木・すり抜け防止を体験可能）'}
              </div>
            </>
          )}
        </div>

        {uiMode !== 'beginner' && (
          <div style={sectionStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <div style={sectionTitleStyle}>Shader Layer Lab</div>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  style={{ ...buttonStyle(shaderLabTarget === 'water'), padding: '2px 8px', fontSize: 11.5 }}
                  onClick={() => setShaderLabTarget('water')}
                >
                  🌊 水面
                </button>
                <button
                  type="button"
                  style={{ ...buttonStyle(shaderLabTarget === 'sky'), padding: '2px 8px', fontSize: 11.5 }}
                  onClick={() => setShaderLabTarget('sky')}
                >
                  🌌 空 (Sky)
                </button>
              </div>
            </div>

            {shaderLabTarget === 'water' ? (
              <>
                <label style={labelStyle}>
                  表示レイヤー（水面）
                  <select
                    style={inputStyle}
                    value={String(waterLab.debugLayer)}
                    onChange={(e) =>
                      updateWaterLab({ debugLayer: Number(e.target.value) as WaterDebugLayer })
                    }
                  >
                    {WATER_DEBUG_LAYERS.map((layer) => (
                      <option key={layer.value} value={String(layer.value)}>
                        {layer.label}
                      </option>
                    ))}
                  </select>
                </label>
                <div style={rowStyle}>
                  <label style={labelStyle}>
                    さざ波 / 大波 ({waterLab.waveScale.toFixed(1)})
                    <input
                      type="range"
                      min={0.2}
                      max={2.5}
                      step={0.1}
                      value={waterLab.waveScale}
                      onChange={(e) =>
                        updateWaterLab({ waveScale: parseNum(e.target.value, 1.0) })
                      }
                    />
                  </label>
                  <label style={labelStyle}>
                    斜めの鏡っぽさ ({waterLab.fresnelScale.toFixed(1)})
                    <input
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.1}
                      value={waterLab.fresnelScale}
                      onChange={(e) =>
                        updateWaterLab({ fresnelScale: parseNum(e.target.value, 1.0) })
                      }
                    />
                  </label>
                </div>
              </>
            ) : (
              <>
                <label style={labelStyle}>
                  表示レイヤー（空 / SkyDome）
                  <select
                    style={inputStyle}
                    value={String(skyLab.debugLayer)}
                    onChange={(e) =>
                      updateSkyLab({ debugLayer: Number(e.target.value) as SkyDebugLayer })
                    }
                  >
                    {SKY_DEBUG_LAYERS.map((layer) => (
                      <option key={layer.value} value={String(layer.value)}>
                        {layer.label}
                      </option>
                    ))}
                  </select>
                </label>
                <div style={rowStyle}>
                  <label style={labelStyle}>
                    雲の量 ({skyLab.cloudScale.toFixed(1)})
                    <input
                      type="range"
                      min={0}
                      max={2.0}
                      step={0.1}
                      value={skyLab.cloudScale}
                      onChange={(e) =>
                        updateSkyLab({ cloudScale: parseNum(e.target.value, 1.0) })
                      }
                    />
                  </label>
                  <label style={labelStyle}>
                    太陽の広がり ({skyLab.sunGlowScale.toFixed(1)})
                    <input
                      type="range"
                      min={0}
                      max={2.5}
                      step={0.1}
                      value={skyLab.sunGlowScale}
                      onChange={(e) =>
                        updateSkyLab({ sunGlowScale: parseNum(e.target.value, 1.0) })
                      }
                    />
                  </label>
                </div>
              </>
            )}

            {/* 裏側 GLSL コード連動ハイライト */}
            <div
              style={{
                marginTop: 4,
                padding: '6px 8px',
                borderRadius: 6,
                background: '#020617',
                border: '1px solid #1e293b',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                fontSize: 10.5,
                lineHeight: 1.5,
                overflowX: 'auto',
              }}
            >
              <div style={{ color: '#64748b', fontSize: 10, marginBottom: 3 }}>
                // 裏側 GLSL（スライダー・レイヤーと連動して強調）
              </div>
              {(shaderLabTarget === 'water'
                ? getWaterShaderSnippetLines(waterLab)
                : getSkyShaderSnippetLines(skyLab)
              ).map((line, i) => (
                <div
                  key={i}
                  style={{
                    padding: '0 4px',
                    borderRadius: 3,
                    background: line.highlight ? 'rgba(56, 189, 248, 0.16)' : 'transparent',
                    color: line.highlight ? '#7dd3fc' : '#94a3b8',
                    borderLeft: line.highlight ? '2px solid #38bdf8' : '2px solid transparent',
                    whiteSpace: 'pre',
                  }}
                  title={line.noteJa}
                >
                  {line.code}
                  {line.highlight && line.noteJa ? `  // ${line.noteJa}` : ''}
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={sectionStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={sectionTitleStyle}>Unity / Unreal 概念対応表</div>
            <button
              type="button"
              style={{ ...buttonStyle(showGlossary), padding: '3px 8px', fontSize: 11.5 }}
              onClick={() => setShowGlossary((v) => !v)}
            >
              {showGlossary ? '閉じる' : '表示'}
            </button>
          </div>
          {showGlossary && (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11, color: '#cbd5e1' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #334155', color: '#7dd3fc', textAlign: 'left' }}>
                    <th style={{ padding: '4px 4px' }}>Clarity</th>
                    <th style={{ padding: '4px 4px' }}>Unity</th>
                    <th style={{ padding: '4px 4px' }}>Unreal</th>
                  </tr>
                </thead>
                <tbody>
                  {ENGINE_CONCEPT_GLOSSARY.map((row) => (
                    <tr key={row.clarity} style={{ borderBottom: '1px solid #1e293b' }} title={row.roleJa}>
                      <td style={{ padding: '4px 4px', color: '#f8fafc', fontWeight: 700 }}>{row.clarity}</td>
                      <td style={{ padding: '4px 4px' }}>{row.unity}</td>
                      <td style={{ padding: '4px 4px' }}>{row.unreal}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Graphics Quality（PCスペック調整） */}
        <div style={sectionStyle}>
          <div style={sectionTitleStyle}>Graphics Quality（描画品質 / PCスペック調整）</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 5 }}>
            <button
              type="button"
              style={{
                ...buttonStyle(
                  !snapshot.realisticWater &&
                    !snapshot.realisticEnvironment &&
                    !snapshot.bloomEnabled &&
                    !snapshot.cinematicGraphics
                ),
                minWidth: 0,
                padding: '6px 4px',
                fontSize: 12,
              }}
              data-help-title="軽量モード"
              data-help="Bloom・リアル水面・空の環境反射(IBL)・SSAO・大気演出を OFF にし、ノートPCや低スペック環境でも軽快に動かします。"
              onClick={() => onSetGraphicsQuality('lightweight')}
            >
              ⚡ 軽量
            </button>
            <button
              type="button"
              style={{
                ...buttonStyle(
                  snapshot.realisticWater &&
                    snapshot.realisticEnvironment &&
                    snapshot.bloomEnabled &&
                    !snapshot.cinematicGraphics
                ),
                minWidth: 0,
                padding: '6px 4px',
                fontSize: 12,
              }}
              data-help-title="標準リアル"
              data-help="Bloom・リアル水面・空の環境反射(IBL)・512px PBR 法線/粗さ質感を有効にし、軽快さと美しさを両立します。"
              onClick={() => onSetGraphicsQuality('realistic')}
            >
              ✨ 標準リアル
            </button>
            <button
              type="button"
              style={{
                ...buttonStyle(
                  snapshot.realisticWater &&
                    snapshot.realisticEnvironment &&
                    snapshot.bloomEnabled &&
                    snapshot.cinematicGraphics
                ),
                minWidth: 0,
                padding: '6px 4px',
                fontSize: 12,
              }}
              data-help-title="高画質 (PS4風)"
              data-help="2048px ソフトシャドウ・深度 SSAO 接地影・太陽光軸＆大気遠近・浮遊光粒・シネマティック色彩設計・512px PBR 法線/粗さマップをすべて有効にします。"
              onClick={() => onSetGraphicsQuality('cinematic')}
            >
              🎬 高画質 (PS4風)
            </button>
          </div>
          <div style={rowStyle}>
            <button
              type="button"
              style={buttonStyle(snapshot.realisticWater)}
              data-help-title="リアル水面 ON/OFF"
              data-help="tag: 'water' の海・湖・川・滝を GLSL シェーダーでリアルに描画するかどうかを切り替えます。"
              onClick={onToggleRealisticWater}
            >
              💧 リアル水面: {snapshot.realisticWater ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              style={buttonStyle(snapshot.bloomEnabled)}
              data-help-title="Bloom ON/OFF"
              data-help="光るマテリアル（Emissive）に光の滲みを加えるポストプロセスを切り替えます。"
              onClick={onToggleBloom}
            >
              ✨ Bloom: {snapshot.bloomEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
          <div style={rowStyle}>
            <button
              type="button"
              style={buttonStyle(snapshot.realisticEnvironment)}
              data-help-title="空・IBL・質感 ON/OFF"
              data-help="空の環境光反射(IBL)・太陽/月と流れる雲・地面/石畳/岩/木/大理石/金属の 512px PBR 法線・粗さ質感を切り替えます。"
              onClick={onToggleRealisticEnvironment}
            >
              🌤️ 空・IBL・質感: {snapshot.realisticEnvironment ? 'ON' : 'OFF'}
            </button>
          </div>
          {onToggleCinematicGraphics && (
            <div style={rowStyle}>
              <button
                type="button"
                style={buttonStyle(snapshot.cinematicGraphics)}
                data-help-title="高画質ポスト処理 (SSAO / 大気光 / 浮遊光粒)"
                data-help="接地影を深める深度 SSAO・太陽の空気散乱グロー・大気遠近・2048px ソフトシャドウ・浮遊する光粒を切り替えます。"
                onClick={onToggleCinematicGraphics}
              >
                🎬 SSAO・大気光・光粒: {snapshot.cinematicGraphics ? 'ON' : 'OFF'}
              </button>
            </div>
          )}
        </div>

        {/* World Environment */}
        <div style={sectionStyle}>
          <div style={sectionTitleStyle}>World Environment (Skybox・背景・霧・環境光)</div>
          <label style={labelStyle}>
            Skybox Preset
            <select
              style={inputStyle}
              value={snapshot.environment.skyPreset ?? 'none'}
              onChange={(e) =>
                onUpdateEnvironment({ skyPreset: e.target.value as SkyPreset })
              }
            >
              <option value="none">None (単色背景)</option>
              <option value="morning">Morning (朝焼け)</option>
              <option value="day">Day Sky (青空グラデーション)</option>
              <option value="sunset">Sunset (夕焼け)</option>
              <option value="night">Starry Night (星空)</option>
            </select>
          </label>
          <div style={rowStyle}>
            <label style={labelStyle}>
              Background
              <input
                type="color"
                style={{ ...inputStyle, padding: 1, height: 26 }}
                value={snapshot.environment.backgroundColor}
                onChange={(e) => onUpdateEnvironment({ backgroundColor: e.target.value })}
              />
            </label>
            <label style={labelStyle}>
              Fog Color
              <input
                type="color"
                style={{ ...inputStyle, padding: 1, height: 26 }}
                value={snapshot.environment.fogColor}
                onChange={(e) => onUpdateEnvironment({ fogColor: e.target.value })}
              />
            </label>
          </div>
          <label
            style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, cursor: 'pointer' }}
            data-help-title="Fog（フォグ演出）"
            data-help="遠くの景色を霧でフェードさせるフォグ演出を ON/OFF します。"
          >
            <input
              type="checkbox"
              checked={snapshot.environment.fogEnabled}
              onChange={(e) => onUpdateEnvironment({ fogEnabled: e.target.checked })}
            />
            Enable Fog
          </label>
          {snapshot.environment.fogEnabled && (
            <div style={rowStyle}>
              <label style={labelStyle}>
                Near
                <input
                  type="number"
                  style={inputStyle}
                  value={snapshot.environment.fogNear}
                  onChange={(e) =>
                    onUpdateEnvironment({
                      fogNear: parseNum(e.target.value, snapshot.environment.fogNear),
                    })
                  }
                />
              </label>
              <label style={labelStyle}>
                Far
                <input
                  type="number"
                  style={inputStyle}
                  value={snapshot.environment.fogFar}
                  onChange={(e) =>
                    onUpdateEnvironment({
                      fogFar: parseNum(e.target.value, snapshot.environment.fogFar),
                    })
                  }
                />
              </label>
            </div>
          )}
          <label style={labelStyle}>
            Ambient Light ({snapshot.environment.ambientIntensity.toFixed(2)})
            <input
              type="range"
              min={0}
              max={2}
              step={0.05}
              value={snapshot.environment.ambientIntensity}
              onChange={(e) =>
                onUpdateEnvironment({
                  ambientIntensity: parseNum(e.target.value, 0.7),
                })
              }
            />
          </label>
        </div>

        {/* サウンド & BGM ミキサー */}
        <div style={sectionStyle}>
          <div style={sectionTitleStyle}>Audio / BGM (Web Audio API)</div>
          <label style={labelStyle}>
            Stage BGM (Play時自動再生)
            <select
              style={inputStyle}
              value={snapshot.environment.bgmPreset ?? 'none'}
              onChange={(e) =>
                onUpdateEnvironment({ bgmPreset: e.target.value as BgmPreset })
              }
            >
              {BGM_PRESET_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
          <div style={rowStyle}>
            <label style={labelStyle}>
              Master Volume ({Math.round(snapshot.masterVolume * 100)}%)
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={snapshot.masterVolume}
                onChange={(e) => onSetMasterVolume(parseNum(e.target.value, 0.8))}
              />
            </label>
            <button
              type="button"
              style={{ ...buttonStyle(snapshot.muted), flex: 'none', minWidth: 68 }}
              data-help-title="ミュート切替"
              data-help="すべての効果音・BGM のミュートを切り替えます。"
              onClick={() => onSetMuted(!snapshot.muted)}
            >
              {snapshot.muted ? '🔇 Muted' : '🔊 ON'}
            </button>
          </div>
          {/* 外部サウンド読み込み (.mp3 / .wav / .ogg) */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              paddingTop: 6,
              borderTop: '1px solid #2b374d',
            }}
          >
            <div style={{ fontSize: 12, color: '#94a3b8', fontWeight: 700 }}>
              カスタム音声 (.mp3 / .wav / .ogg · 5MB まで)
            </div>
            <input
              ref={bgmInputRef}
              type="file"
              accept="audio/*"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  handleAudioFile(file, (url, name) =>
                    onUpdateEnvironment({ customBgmUrl: url, customBgmName: name })
                  );
                }
                e.target.value = '';
              }}
            />
            <div style={rowStyle}>
              <button
                type="button"
                style={{ ...buttonStyle(Boolean(snapshot.environment.customBgmUrl)), fontSize: 12, padding: '5px 8px' }}
                onClick={() => bgmInputRef.current?.click()}
              >
                🎵 BGM: {snapshot.environment.customBgmName || 'ファイル読込'}
              </button>
              {snapshot.environment.customBgmUrl && (
                <button
                  type="button"
                  style={{ ...buttonStyle(), flex: 'none', minWidth: 0, fontSize: 12, padding: '5px 8px', color: '#fca5a5' }}
                  onClick={() => {
                    onUpdateEnvironment({ customBgmUrl: undefined, customBgmName: undefined });
                    setAudioNotice('カスタム BGM を解除しました');
                  }}
                >
                  解除
                </button>
              )}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 4 }}>
              {([
                ['jump', 'Jump SE'],
                ['coin', 'Coin SE'],
                ['hit', 'Hit SE'],
              ] as ReadonlyArray<readonly [SfxSlot, string]>).map(([slot, label]) => {
                const hasCustom = Boolean(snapshot.environment.customSfxUrls?.[slot]);
                return (
                  <label
                    key={slot}
                    style={{
                      ...buttonStyle(hasCustom),
                      minWidth: 0,
                      padding: '4px 6px',
                      fontSize: 11.5,
                      textAlign: 'center',
                      cursor: 'pointer',
                    }}
                    title={hasCustom ? `${label} 設定済み（クリックで変更）` : `${label} を読み込み`}
                  >
                    {hasCustom ? `✓ ${label}` : label}
                    <input
                      type="file"
                      accept="audio/*"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          handleAudioFile(file, (url) =>
                            onUpdateEnvironment({
                              customSfxUrls: {
                                ...(snapshot.environment.customSfxUrls ?? {}),
                                [slot]: url,
                              },
                            })
                          );
                        }
                        e.target.value = '';
                      }}
                    />
                  </label>
                );
              })}
            </div>
            {audioNotice && (
              <div style={{ fontSize: 11.5, color: '#7dd3fc' }}>{audioNotice}</div>
            )}
          </div>
        </div>

        {/* Game Variables (Mini-Blueprint / UI バインド用) */}
        {uiMode !== 'beginner' && (
        <>
        <div style={sectionStyle}>
          <div style={sectionTitleStyle}>
            Game Variables ({Object.keys(snapshot.variables).length})
          </div>
          <div style={rowStyle}>
            <input
              type="text"
              style={{ ...inputStyle, flex: 1 }}
              placeholder="変数名 (hp, keys)"
              value={newVarName}
              onChange={(e) => setNewVarName(e.target.value)}
            />
            <input
              type="text"
              style={{ ...inputStyle, width: 64 }}
              placeholder="初期値"
              value={newVarVal}
              onChange={(e) => setNewVarVal(e.target.value)}
            />
            <button
              type="button"
              style={{ ...buttonStyle(true), flex: 'none', minWidth: 48, padding: '4px 8px' }}
              data-help-title="ゲーム変数を追加"
              data-help="Mini-Blueprint の条件分岐や UI ゲージと連動するゲーム変数を追加します。"
              onClick={() => {
                const name = newVarName.trim();
                if (!name) return;
                const parsed: VariableValue =
                  newVarVal === 'true'
                    ? true
                    : newVarVal === 'false'
                      ? false
                      : newVarVal !== '' && !Number.isNaN(Number(newVarVal))
                        ? Number(newVarVal)
                        : newVarVal;
                onSetVariable(name, parsed);
                setNewVarName('');
              }}
            >
              + Add
            </button>
          </div>
          {Object.entries(snapshot.variables).map(([k, v]) => (
            <div
              key={k}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                background: '#0f172a',
                border: '1px solid #334155',
                borderRadius: 6,
                padding: '6px 10px',
                fontSize: 14,
              }}
            >
              <span>
                <strong style={{ color: '#38bdf8' }}>{k}</strong> ={' '}
                <code style={{ color: '#fde047' }}>{String(v)}</code>
              </span>
              <button
                type="button"
                onClick={() => onDeleteVariable(k)}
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
          ))}
        </div>

        {/* Prefabs Library */}
        <div style={sectionStyle}>
          <div style={sectionTitleStyle}>Prefabs ({snapshot.prefabs.length})</div>
          {snapshot.prefabs.length === 0 ? (
            <div style={{ fontSize: 13, color: '#cbd5e1' }}>
              Inspector の「★ Prefab」ボタンで選択 Entity を部品テンプレートとして保存できます。
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {snapshot.prefabs.map((p) => (
                <div
                  key={p.name}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    background: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: 6,
                    padding: '6px 10px',
                  }}
                >
                  <span style={{ fontSize: 14 }}>{p.name}</span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      style={{ ...buttonStyle(true), flex: 'none', minWidth: 50, padding: '4px 10px', fontSize: 13 }}
                      data-help-title="Prefab を生成"
                      data-help="保存済み Prefab をシーン内へ新規生成します。"
                      onClick={() => onSpawnPrefab(p.name)}
                    >
                      Spawn
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemovePrefab(p.name)}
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
                </div>
              ))}
            </div>
          )}
        </div>

        {/* JSON Save / Load */}
        <div
          style={{
            ...sectionStyle,
            borderColor: isDragOver ? '#38bdf8' : '#2b374d',
            background: isDragOver ? '#13263d' : '#1d2433',
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragOver(false);
            const file = e.dataTransfer.files?.[0];
            if (file) handleReadFile(file);
          }}
        >
          <div style={sectionTitleStyle}>Project Save / Build / Share (Drop .json)</div>
          <div style={rowStyle}>
            <button
              type="button"
              style={{ ...buttonStyle(true), background: '#0369a1', borderColor: '#38bdf8' }}
              data-help-title="共有プレイ URL をコピー"
              data-help="現在のプロジェクトを圧縮し、ブラウザでそのまま遊べる共有プレイ URL をコピーします。"
              onClick={() => void handleCopyShareLink()}
            >
              🔗 Share Play URL
            </button>
            <button
              type="button"
              style={{ ...buttonStyle(true), background: '#047857', borderColor: '#10b981' }}
              data-help-title="単一ソース HTML パッケージ書き出し"
              data-help="ProjectJSON を #blocka-project に埋め込んだ単一ソース HTML（Clarity Player / Tauri EXE 共通形式）をダウンロードします。"
              onClick={() => {
                const exported = onExportJSON();
                downloadStandaloneGameHtml(exported, `clarity-${activeGame}.html`);
                setJsonStatus(
                  '単一ソース HTML パッケージ（#blocka-project 埋め込み）を書き出しました。ブラウザですぐ遊ぶ場合は Share Play URL、EXE 配布は docs/TAURI_PACKAGING.md をご利用ください。'
                );
              }}
            >
              📦 Export .html
            </button>
          </div>
          <div style={rowStyle}>
            <button
              type="button"
              style={buttonStyle()}
              data-help-title="AI 向け仕様書をコピー"
              data-help="23種 Behavior・20種 Asset・Python 3.14 API・安全制約をまとめた最新 Markdown 仕様書をクリップボードへコピーします。"
              onClick={() => {
                const md = generateAISpecMarkdown({
                  assets: ASSET_CATALOG.map((a) => ({
                    id: a.id,
                    name: a.name,
                    category: a.category,
                    description: a.description,
                  })),
                  worldPresets: WORLD_BIOME_PRESETS.map(({ key, label, description }) => ({
                    key,
                    label,
                    description,
                  })),
                });
                void navigator.clipboard?.writeText(md).then(
                  () => setJsonStatus('AI 向け仕様書（Markdown）をコピーしました！'),
                  () => {
                    setJsonText(md);
                    setJsonStatus('クリップボード失敗のためテキスト欄へ仕様書を出力しました');
                  }
                );
              }}
            >
              🤖 AI仕様書コピー
            </button>
            <button
              type="button"
              style={buttonStyle()}
              data-help-title="軽量シーンサマリーをコピー"
              data-help="Data URL 等を省いた AI 向けの軽量 SceneSummary JSON をコピーします。"
              onClick={() => {
                const exported = JSON.parse(onExportJSON()) as Record<string, unknown>;
                const sceneObj =
                  exported.format === 'blocka-project' && Array.isArray(exported.levels)
                    ? ((exported.levels.find((l: { id?: string }) => l.id === exported.activeLevelId) ??
                        exported.levels[0]) as { scene: Parameters<typeof getSceneSummary>[0] }).scene
                    : (exported as unknown as Parameters<typeof getSceneSummary>[0]);
                const summary = JSON.stringify(getSceneSummary(sceneObj), null, 2);
                setJsonText(summary);
                void navigator.clipboard?.writeText(summary).then(
                  () => setJsonStatus('軽量 SceneSummary JSON をコピーしました！'),
                  () => setJsonStatus('テキスト欄へ SceneSummary JSON を出力しました')
                );
              }}
            >
              📋 サマリー出力
            </button>
          </div>
          <div style={rowStyle}>
            <button
              type="button"
              style={buttonStyle()}
              data-help-title="JSON ダウンロード"
              data-help="現在のプロジェクトデータを .json ファイルとして保存します。"
              onClick={handleDownloadFile}
            >
              Download .json
            </button>
            <button
              type="button"
              style={buttonStyle()}
              data-help-title="JSON ファイルを開く"
              data-help="PC 上の .json ファイルを選択してシーン／プロジェクトを読み込みます。"
              onClick={() => fileInputRef.current?.click()}
            >
              Open .json
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleReadFile(file);
                e.target.value = '';
              }}
            />
          </div>
          <div style={rowStyle}>
            <button
              type="button"
              style={buttonStyle()}
              data-help-title="ブラウザに保存"
              data-help="ブラウザの localStorage に現在のプロジェクトを一時保存します。"
              onClick={handleSaveLocal}
            >
              Save Local
            </button>
            <button
              type="button"
              style={buttonStyle()}
              data-help-title="ブラウザから復元"
              data-help="localStorage に保存しておいたプロジェクトを読み込みます。"
              onClick={handleLoadLocal}
            >
              Load Local
            </button>
          </div>
          <div style={rowStyle}>
            <button
              type="button"
              style={buttonStyle()}
              data-help-title="JSON テキスト出力"
              data-help="下のテキスト欄に現在のプロジェクト JSON を書き出します。"
              onClick={handleExport}
            >
              Export Text
            </button>
            <button
              type="button"
              style={buttonStyle()}
              data-help-title="JSON テキスト読込"
              data-help="下のテキスト欄に貼り付けた JSON からプロジェクトを復元します。"
              onClick={() => handleImport()}
            >
              Import Text
            </button>
          </div>
          <textarea
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            placeholder="Scene JSON を出力 / 貼り付け、または .json ファイルをドロップ..."
            rows={5}
            style={{
              width: '100%',
              resize: 'vertical',
              background: '#0b101b',
              color: '#e2e8f0',
              border: '1px solid #334155',
              borderRadius: 6,
              padding: 8,
              fontSize: 13,
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
            }}
          />
          {jsonStatus && <div style={{ fontSize: 13, color: '#38bdf8' }}>{jsonStatus}</div>}
        </div>

        {onConnectAIBridge && onDisconnectAIBridge && (
          <div style={sectionStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={sectionTitleStyle}>🤖 ローカル AI (MCP) 接続</div>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  padding: '2px 7px',
                  borderRadius: 999,
                  background:
                    aiBridgeState?.status === 'connected'
                      ? 'rgba(16, 185, 129, 0.2)'
                      : aiBridgeState?.status === 'error'
                        ? 'rgba(239, 68, 68, 0.2)'
                        : 'rgba(100, 116, 139, 0.2)',
                  border: `1px solid ${
                    aiBridgeState?.status === 'connected'
                      ? '#10b981'
                      : aiBridgeState?.status === 'error'
                        ? '#ef4444'
                        : '#64748b'
                  }`,
                  color:
                    aiBridgeState?.status === 'connected'
                      ? '#6ee7b7'
                      : aiBridgeState?.status === 'error'
                        ? '#fca5a5'
                        : '#cbd5e1',
                }}
              >
                {aiBridgeState?.status === 'connected'
                  ? '接続済み (127.0.0.1)'
                  : aiBridgeState?.status === 'connecting'
                    ? '接続中...'
                    : aiBridgeState?.status === 'error'
                      ? 'エラー'
                      : '未接続'}
              </span>
            </div>
            <div style={{ fontSize: 11.5, color: '#94a3b8', lineHeight: 1.45 }}>
              <code>npm run mcp</code> を起動して表示されたトークンを入力すると、Antigravity / Claude 等の外部 AI から Undo・AST 安全検証付きで操作できます。
            </div>
            <label style={labelStyle}>
              Bridge URL (127.0.0.1 / localhost 限定)
              <input
                type="text"
                style={inputStyle}
                value={mcpUrl}
                onChange={(e) => setMcpUrl(e.target.value)}
                placeholder="ws://127.0.0.1:4175"
              />
            </label>
            <label style={labelStyle}>
              Session Token
              <input
                type="password"
                style={inputStyle}
                value={mcpToken}
                onChange={(e) => setMcpToken(e.target.value)}
                placeholder="npm run mcp の Session Token"
              />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={mcpRequireConfirm}
                onChange={(e) => {
                  const next = e.target.checked;
                  setMcpRequireConfirm(next);
                  try {
                    if (typeof window !== 'undefined') {
                      window.localStorage.setItem('clarity_mcp_require_confirm_v1', next ? '1' : '0');
                    }
                  } catch {
                    // ignore storage errors
                  }
                  onSetAIBridgeConfirm?.(next);
                }}
              />
              変更ツール実行前に確認ダイアログを表示
            </label>
            <div style={rowStyle}>
              {aiBridgeState?.status === 'connected' || aiBridgeState?.status === 'connecting' ? (
                <button
                  type="button"
                  style={{ ...buttonStyle(true), background: '#991b1b', borderColor: '#f87171' }}
                  onClick={onDisconnectAIBridge}
                >
                  切断する
                </button>
              ) : (
                <button
                  type="button"
                  style={{ ...buttonStyle(true), background: '#0369a1', borderColor: '#38bdf8' }}
                  onClick={() => onConnectAIBridge(mcpUrl, mcpToken, mcpRequireConfirm)}
                >
                  接続する (Opt-in)
                </button>
              )}
            </div>
            {aiBridgeState?.lastError && (
              <div style={{ fontSize: 11.5, color: aiBridgeState.reconnectAttempt > 0 ? '#fde047' : '#fca5a5' }}>
                {aiBridgeState.lastError}
              </div>
            )}
            {aiBridgeState?.lastToolName && (
              <div style={{ fontSize: 11.5, color: '#7dd3fc' }}>
                最終ツール: {aiBridgeState.lastToolName}（計 {aiBridgeState.toolCallCount} 回）
              </div>
            )}

            {/* AI 変更 Diff & 日本語解説 */}
            {aiBridgeState?.lastDiff && (
              <div
                style={{
                  marginTop: 6,
                  padding: 8,
                  borderRadius: 6,
                  background: '#0b101b',
                  border: '1px solid #1e293b',
                  fontSize: 11.5,
                  lineHeight: 1.45,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ color: '#38bdf8' }}>
                    📝 直近の変更 Diff: {aiBridgeState.lastDiff.summaryJa}
                  </strong>
                  <button
                    type="button"
                    style={{ ...buttonStyle(), padding: '1px 6px', fontSize: 10.5 }}
                    onClick={() => setShowDiffDetails((v) => !v)}
                  >
                    {showDiffDetails ? '隠す' : '表示'}
                  </button>
                </div>
                {showDiffDetails && (
                  <div style={{ marginTop: 5, display: 'flex', flexDirection: 'column', gap: 3 }}>
                    {aiBridgeState.lastDiff.explanationsJa.slice(0, 8).map((line, i) => (
                      <div key={i} style={{ color: '#cbd5e1' }}>
                        {line}
                      </div>
                    ))}
                    {aiBridgeState.lastDiff.updatedEntities
                      .filter((e) => e.codeDiff && e.codeDiff.lines.length > 0)
                      .slice(0, 2)
                      .map((e) => (
                        <pre
                          key={e.id}
                          style={{
                            margin: '4px 0 0',
                            padding: 6,
                            borderRadius: 4,
                            background: '#020617',
                            overflowX: 'auto',
                            fontSize: 10.5,
                            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                          }}
                        >
                          {e.codeDiff!.lines.map((dl, li) => (
                            <div
                              key={li}
                              style={{
                                color:
                                  dl.kind === 'add'
                                    ? '#86efac'
                                    : dl.kind === 'remove'
                                      ? '#fca5a5'
                                      : '#94a3b8',
                              }}
                            >
                              {dl.kind === 'add' ? '+ ' : dl.kind === 'remove' ? '- ' : '  '}
                              {dl.text}
                            </div>
                          ))}
                        </pre>
                      ))}
                  </div>
                )}
              </div>
            )}

            {/* 作業履歴リプレイ（HistoryManager 活用） */}
            {onGetHistoryTimeline && onPreviewHistorySnapshot && (
              <div
                style={{
                  marginTop: 6,
                  padding: 8,
                  borderRadius: 6,
                  background: '#0b101b',
                  border: '1px solid #1e293b',
                  fontSize: 11.5,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ color: '#fcd34d' }}>⏪ 作業履歴リプレイ</strong>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      style={{ ...buttonStyle(), padding: '2px 7px', fontSize: 10.5 }}
                      onClick={() => {
                        const tl = onGetHistoryTimeline();
                        if (tl.length <= 1) {
                          setAiEduNotice('まだリプレイできる変更履歴がありません（編集や AI 操作後に使えます）。');
                          return;
                        }
                        setReplayTimeline(tl);
                        setReplayIndex(tl.length - 1);
                        setAiEduNotice(`履歴 ${tl.length} ステップを読み込みました。`);
                      }}
                    >
                      履歴を読む
                    </button>
                    {replayTimeline && (
                      <button
                        type="button"
                        style={{ ...buttonStyle(), padding: '2px 7px', fontSize: 10.5 }}
                        onClick={() => {
                          const latest = replayTimeline[replayTimeline.length - 1];
                          if (latest) onPreviewHistorySnapshot(latest);
                          setReplayTimeline(null);
                          setAiEduNotice('最新の状態へ戻しました。');
                        }}
                      >
                        終了
                      </button>
                    )}
                  </div>
                </div>
                {replayTimeline && replayTimeline.length > 1 && (
                  <>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <button
                        type="button"
                        style={{ ...buttonStyle(), padding: '2px 6px', fontSize: 11 }}
                        disabled={replayIndex <= 0}
                        onClick={() => {
                          const nextIdx = Math.max(0, replayIndex - 1);
                          setReplayIndex(nextIdx);
                          onPreviewHistorySnapshot(replayTimeline[nextIdx]);
                        }}
                      >
                        ◀
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={replayTimeline.length - 1}
                        value={replayIndex}
                        style={{ flex: 1 }}
                        onChange={(e) => {
                          const nextIdx = Number(e.target.value);
                          setReplayIndex(nextIdx);
                          onPreviewHistorySnapshot(replayTimeline[nextIdx]);
                        }}
                      />
                      <button
                        type="button"
                        style={{ ...buttonStyle(), padding: '2px 6px', fontSize: 11 }}
                        disabled={replayIndex >= replayTimeline.length - 1}
                        onClick={() => {
                          const nextIdx = Math.min(replayTimeline.length - 1, replayIndex + 1);
                          setReplayIndex(nextIdx);
                          onPreviewHistorySnapshot(replayTimeline[nextIdx]);
                        }}
                      >
                        ▶
                      </button>
                      <span style={{ fontSize: 11, color: '#fde68a', minWidth: 44, textAlign: 'right' }}>
                        {replayIndex + 1}/{replayTimeline.length}
                      </span>
                    </div>
                    <div style={{ color: '#cbd5e1', fontSize: 11 }}>
                      {replayIndex === 0
                        ? '初期状態（ベースシーン）'
                        : diffScenes(replayTimeline[replayIndex - 1], replayTimeline[replayIndex])
                            .summaryJa}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* 穴あきゲーム教材プロンプト */}
            <div style={{ display: 'flex', gap: 5, marginTop: 4 }}>
              <input
                type="text"
                style={{ ...inputStyle, flex: 1, fontSize: 11.5 }}
                value={blankTheme}
                onChange={(e) => setBlankTheme(e.target.value)}
                placeholder="テーマ（例: 3D 射撃場）"
              />
              <button
                type="button"
                style={{ ...buttonStyle(), padding: '4px 8px', fontSize: 11, whiteSpace: 'nowrap' }}
                onClick={() => {
                  const prompt = generateBlankChallengePrompt(blankTheme);
                  void navigator.clipboard?.writeText(prompt).then(
                    () => setAiEduNotice('穴あき教材プロンプトをコピーしました！外部 AI へ貼り付けて使えます。'),
                    () => setAiEduNotice('コピーに失敗しました。ブラウザの権限をご確認ください。')
                  );
                }}
              >
                🧩 穴あき指示コピー
              </button>
            </div>
            {aiEduNotice && (
              <div style={{ fontSize: 11, color: '#a7f3d0' }}>{aiEduNotice}</div>
            )}
          </div>
        )}
        </>
        )}
      </>
    );
  }
);

WorldTab.displayName = 'WorldTab';
