import React from 'react';
import type {
  CreateUIWidgetOptions,
  EngineSnapshot,
  UITargetAction,
  UIWidget,
  UIWidgetActionType,
} from '../../engine';
import {
  buttonStyle,
  inputStyle,
  labelStyle,
  parseNum,
  rowStyle,
  sectionStyle,
  sectionTitleStyle,
} from './editorStyles';

export interface UITabProps {
  snapshot: EngineSnapshot;
  onAddUIWidget: (options?: CreateUIWidgetOptions) => void;
  onUpdateUIWidget: (id: string, patch: Partial<UIWidget>) => void;
  onRemoveUIWidget: (id: string) => void;
}

export const UITab: React.FC<UITabProps> = React.memo(
  ({ snapshot, onAddUIWidget, onUpdateUIWidget, onRemoveUIWidget }) => {
    return (
      <div style={sectionStyle}>
        <div style={sectionTitleStyle}>In-Game UI Widgets (ボタン・テキスト・ゲージ)</div>
        <div style={rowStyle}>
          <button
            type="button"
            style={buttonStyle(true)}
            data-help-title="UI ボタンを追加"
            data-help="クリックでオブジェクト操作・Prefab生成・スコア加算・ステージ遷移等を実行する画面ボタンを追加します。"
            onClick={() => onAddUIWidget({ type: 'button', label: 'Open Door', x: 6, y: 80 })}
          >
            + Button
          </button>
          <button
            type="button"
            style={buttonStyle()}
            data-help-title="UI ラベルを追加"
            data-help="画面上に常時表示するテキストを追加します（ゲーム変数にバインドしてリアルタイム表示も可能）。"
            onClick={() => onAddUIWidget({ type: 'label', label: 'Mission: Goal!', x: 6, y: 16 })}
          >
            + Label
          </button>
          <button
            type="button"
            style={buttonStyle()}
            data-help-title="UI ゲージを追加"
            data-help="HP や進捗を表示するゲージバーを追加します（ゲーム変数にバインド可能）。"
            onClick={() => onAddUIWidget({ type: 'bar', label: 'HP', x: 6, y: 24 })}
          >
            + Gauge
          </button>
          <button
            type="button"
            style={buttonStyle()}
            data-help-title="照準（Crosshair）を追加"
            data-help="FPS プレイ時に画面中央へ表示する照準（+）を追加します。"
            onClick={() => onAddUIWidget({ type: 'crosshair', label: 'Crosshair', x: 50, y: 50 })}
          >
            + Crosshair
          </button>
          <button
            type="button"
            style={buttonStyle()}
            data-help-title="ボクセル Hotbar を追加"
            data-help="マイクラ風ボクセル建築用の 9 スロットブロック切替バーを画面下部に追加します。"
            onClick={() => onAddUIWidget({ type: 'hotbar', label: 'Voxel Hotbar', x: 50, y: 90 })}
          >
            + Hotbar
          </button>
          <button
            type="button"
            style={buttonStyle()}
            data-help-title="ミニマップを追加"
            data-help="指定タグ（road / player / ai_kart 等）のオブジェクト座標を俯瞰表示する汎用ミニマップを追加します。"
            onClick={() =>
              onAddUIWidget({
                type: 'minimap',
                label: 'Minimap',
                x: 82,
                y: 12,
                trackTag: 'road',
                playerTag: 'player',
                markerTag: 'ai_kart',
              })
            }
          >
            + Minimap
          </button>
        </div>

        {snapshot.uiWidgets.length === 0 && (
          <div style={{ fontSize: 14, color: '#cbd5e1' }}>
            画面上に配置するボタンやゲージを追加すると、クリックで Entity 操作や Prefab 生成を実行できます。
          </div>
        )}

        {snapshot.uiWidgets.map((w) => (
          <div
            key={w.id}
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
              <strong style={{ fontSize: 13, color: '#38bdf8' }}>
                {w.type.toUpperCase()} — {w.label}
              </strong>
              <button
                type="button"
                onClick={() => onRemoveUIWidget(w.id)}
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
              <label style={labelStyle}>
                Label
                <input
                  type="text"
                  style={inputStyle}
                  value={w.label}
                  onChange={(e) => onUpdateUIWidget(w.id, { label: e.target.value })}
                />
              </label>
              <label style={{ ...labelStyle, maxWidth: 62 }}>
                Color
                <input
                  type="color"
                  style={{ ...inputStyle, padding: 1, height: 26 }}
                  value={w.color}
                  onChange={(e) => onUpdateUIWidget(w.id, { color: e.target.value })}
                />
              </label>
            </div>

            <div style={rowStyle}>
              <label style={labelStyle}>
                X (%)
                <input
                  type="number"
                  min={0}
                  max={95}
                  style={inputStyle}
                  value={w.x}
                  onChange={(e) => onUpdateUIWidget(w.id, { x: parseNum(e.target.value, w.x) })}
                />
              </label>
              <label style={labelStyle}>
                Y (%)
                <input
                  type="number"
                  min={0}
                  max={95}
                  style={inputStyle}
                  value={w.y}
                  onChange={(e) => onUpdateUIWidget(w.id, { y: parseNum(e.target.value, w.y) })}
                />
              </label>
            </div>

            {w.type === 'button' && w.action && (
              <>
                <label style={labelStyle}>
                  OnClick Action
                  <select
                    style={inputStyle}
                    value={w.action.type}
                    onChange={(e) =>
                      onUpdateUIWidget(w.id, {
                        action: { ...w.action!, type: e.target.value as UIWidgetActionType },
                      })
                    }
                  >
                    <option value="triggerTarget">Target Entity を操作</option>
                    <option value="spawnPrefab">Prefab / Box を生成</option>
                    <option value="addScore">スコア加算</option>
                    <option value="shakeCamera">カメラシェイク</option>
                    <option value="toggleCamera">2D ↔ 3D 視点切替</option>
                    <option value="loadLevel">別ステージへ移動</option>
                    <option value="restartGame">リスタート</option>
                  </select>
                </label>

                {w.action.type === 'loadLevel' && (
                  <label style={labelStyle}>
                    移動先 Stage 名
                    <input
                      type="text"
                      style={inputStyle}
                      placeholder="Stage 2"
                      value={w.action.targetName ?? ''}
                      onChange={(e) =>
                        onUpdateUIWidget(w.id, {
                          action: { ...w.action!, targetName: e.target.value },
                        })
                      }
                    />
                  </label>
                )}

                {w.action.type === 'triggerTarget' && (
                  <div style={rowStyle}>
                    <label style={labelStyle}>
                      Target Name
                      <input
                        type="text"
                        style={inputStyle}
                        value={w.action.targetName ?? ''}
                        onChange={(e) =>
                          onUpdateUIWidget(w.id, {
                            action: { ...w.action!, targetName: e.target.value },
                          })
                        }
                      />
                    </label>
                    <label style={labelStyle}>
                      Action
                      <select
                        style={inputStyle}
                        value={w.action.targetAction ?? 'moveUp'}
                        onChange={(e) =>
                          onUpdateUIWidget(w.id, {
                            action: {
                              ...w.action!,
                              targetAction: e.target.value as UITargetAction,
                            },
                          })
                        }
                      >
                        <option value="moveUp">moveUp</option>
                        <option value="moveDown">moveDown</option>
                        <option value="destroy">destroy</option>
                        <option value="toggleVisible">toggleVisible</option>
                      </select>
                    </label>
                  </div>
                )}

                {w.action.type === 'spawnPrefab' && (
                  <label style={labelStyle}>
                    Prefab Name (空欄ならBox)
                    <input
                      type="text"
                      style={inputStyle}
                      value={w.action.prefabName ?? ''}
                      onChange={(e) =>
                        onUpdateUIWidget(w.id, {
                          action: { ...w.action!, prefabName: e.target.value },
                        })
                      }
                    />
                  </label>
                )}

                {(w.action.type === 'triggerTarget' ||
                  w.action.type === 'addScore' ||
                  w.action.type === 'shakeCamera') && (
                  <label style={labelStyle}>
                    Amount
                    <input
                      type="number"
                      step={1}
                      style={inputStyle}
                      value={w.action.amount ?? 3}
                      onChange={(e) =>
                        onUpdateUIWidget(w.id, {
                          action: { ...w.action!, amount: parseNum(e.target.value, 3) },
                        })
                      }
                    />
                  </label>
                )}
              </>
            )}

            {w.type === 'minimap' && (
              <>
                <div style={rowStyle}>
                  <label style={labelStyle}>
                    Mode
                    <select
                      style={inputStyle}
                      value={w.minimapMode ?? 'auto'}
                      onChange={(e) =>
                        onUpdateUIWidget(w.id, {
                          minimapMode: e.target.value as 'auto' | 'overview' | 'radar',
                        })
                      }
                    >
                      <option value="auto">自動 (地形はレーダー)</option>
                      <option value="radar">レーダー (プレイヤー中心)</option>
                      <option value="overview">全体俯瞰</option>
                    </select>
                  </label>
                  <label style={labelStyle}>
                    Radar Range (m)
                    <input
                      type="number"
                      min={20}
                      max={500}
                      step={10}
                      style={inputStyle}
                      value={w.radarRange ?? 90}
                      onChange={(e) =>
                        onUpdateUIWidget(w.id, {
                          radarRange: Math.max(20, Math.min(500, parseNum(e.target.value, 90))),
                        })
                      }
                    />
                  </label>
                </div>
                <div style={rowStyle}>
                  <label style={labelStyle}>
                    Track Tag
                    <input
                      type="text"
                      style={inputStyle}
                      value={w.trackTag ?? 'road'}
                      onChange={(e) =>
                        onUpdateUIWidget(w.id, { trackTag: e.target.value.trim() || 'road' })
                      }
                    />
                  </label>
                  <label style={labelStyle}>
                    Player Tag
                    <input
                      type="text"
                      style={inputStyle}
                      value={w.playerTag ?? 'player'}
                      onChange={(e) =>
                        onUpdateUIWidget(w.id, { playerTag: e.target.value.trim() || 'player' })
                      }
                    />
                  </label>
                </div>
                <div style={rowStyle}>
                  <label style={labelStyle}>
                    Marker Tag
                    <input
                      type="text"
                      style={inputStyle}
                      value={w.markerTag ?? 'ai_kart'}
                      onChange={(e) =>
                        onUpdateUIWidget(w.id, { markerTag: e.target.value.trim() || 'ai_kart' })
                      }
                    />
                  </label>
                  <label style={labelStyle}>
                    Landmark Tag
                    <input
                      type="text"
                      style={inputStyle}
                      placeholder="空欄で goal/beacon 自動"
                      value={w.landmarkTag ?? ''}
                      onChange={(e) =>
                        onUpdateUIWidget(w.id, {
                          landmarkTag: e.target.value.trim() || undefined,
                        })
                      }
                    />
                  </label>
                </div>
              </>
            )}

            {(w.type === 'bar' || w.type === 'label') && (
              <label style={labelStyle}>
                Bind Variable (例: hp / keys)
                <input
                  type="text"
                  style={inputStyle}
                  placeholder="変数名を指定すると自動連動"
                  value={w.bindVariable ?? ''}
                  onChange={(e) =>
                    onUpdateUIWidget(w.id, {
                      bindVariable: e.target.value.trim() || undefined,
                    })
                  }
                />
              </label>
            )}

            {w.type === 'bar' && (
              <div style={rowStyle}>
                <label style={labelStyle}>
                  Current
                  <input
                    type="number"
                    style={inputStyle}
                    value={w.currentValue ?? 100}
                    onChange={(e) =>
                      onUpdateUIWidget(w.id, {
                        currentValue: parseNum(e.target.value, 100),
                      })
                    }
                  />
                </label>
                <label style={labelStyle}>
                  Max
                  <input
                    type="number"
                    min={1}
                    style={inputStyle}
                    value={w.maxValue ?? 100}
                    onChange={(e) =>
                      onUpdateUIWidget(w.id, {
                        maxValue: Math.max(1, parseNum(e.target.value, 100)),
                      })
                    }
                  />
                </label>
              </div>
            )}
          </div>
        ))}
      </div>
    );
  }
);

UITab.displayName = 'UITab';
