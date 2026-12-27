import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Entity } from '../engine';

export interface CommandPaletteAction {
  id: string;
  label: string;
  category: '操作' | '配置' | 'スタジオ' | 'カメラ';
  keywords?: string;
  shortcut?: string;
  disabled?: boolean;
  onExecute: () => void;
}

export interface EditorCommandPaletteContext {
  mode: 'edit' | 'play';
  canUndo: boolean;
  canRedo: boolean;
  selectedCount: number;
  hasClipboard: boolean;
  gridSnap: number | null;
  onTogglePlay: () => void;
  onQuickSave: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onCopySelected: () => void;
  onPasteEntities: () => void;
  onDuplicateSelected: () => void;
  onGroupSelected: () => void;
  onSelectAll: () => void;
  onAlignXCenter: () => void;
  onDistributeX: () => void;
  onCycleGridSnap: () => void;
  onSetCameraMode: (mode: '2d' | '3d' | 'fps') => void;
  onOpenSampleGallery: () => void;
  onOpenMyProjects: () => void;
  onOpenCharacterStudio: () => void;
  onOpenObjectStudio: () => void;
  onOpenVfxStudio: () => void;
  onOpenBackgroundStudio: () => void;
  onOpenAIStudio: () => void;
  onSpawnPart: (preset: 'box' | 'sphere' | 'light' | 'coin' | 'enemy') => void;
}

export function buildEditorCommandPaletteActions(
  ctx: EditorCommandPaletteContext
): CommandPaletteAction[] {
  const isEdit = ctx.mode === 'edit';
  return [
    {
      id: 'play-toggle',
      label: isEdit ? '▶ テストプレイ開始' : '■ 編集モードへ戻る',
      category: '操作',
      keywords: 'play stop run テストプレイ 実行',
      shortcut: 'Ctrl+Enter',
      onExecute: ctx.onTogglePlay,
    },
    {
      id: 'quick-save',
      label: '💾 マイプロジェクトへ保存',
      category: '操作',
      keywords: 'save project 保存',
      shortcut: 'Ctrl+S',
      onExecute: ctx.onQuickSave,
    },
    {
      id: 'undo',
      label: '↶ 元に戻す (Undo)',
      category: '操作',
      keywords: 'undo 戻す',
      shortcut: 'Ctrl+Z',
      disabled: !ctx.canUndo,
      onExecute: ctx.onUndo,
    },
    {
      id: 'redo',
      label: '↷ やり直す (Redo)',
      category: '操作',
      keywords: 'redo やり直す',
      shortcut: 'Ctrl+Y',
      disabled: !ctx.canRedo,
      onExecute: ctx.onRedo,
    },
    {
      id: 'copy-selected',
      label: '📋 選択オブジェクトをコピー',
      category: '操作',
      keywords: 'copy コピー',
      shortcut: 'Ctrl+C',
      disabled: !isEdit || ctx.selectedCount === 0,
      onExecute: ctx.onCopySelected,
    },
    {
      id: 'paste-entities',
      label: '📥 クリップボードから貼り付け',
      category: '操作',
      keywords: 'paste 貼り付け 貼付',
      shortcut: 'Ctrl+V',
      disabled: !isEdit || !ctx.hasClipboard,
      onExecute: ctx.onPasteEntities,
    },
    {
      id: 'duplicate-selected',
      label: '🧬 選択オブジェクトを複製',
      category: '操作',
      keywords: 'duplicate 複製',
      shortcut: 'Ctrl+D',
      disabled: !isEdit || ctx.selectedCount === 0,
      onExecute: ctx.onDuplicateSelected,
    },
    {
      id: 'group-selected',
      label: '📁 選択オブジェクトをグループ化',
      category: '操作',
      keywords: 'group グループ化',
      shortcut: 'Ctrl+G',
      disabled: !isEdit || ctx.selectedCount < 2,
      onExecute: ctx.onGroupSelected,
    },
    {
      id: 'select-all',
      label: '☑️ すべてのオブジェクトを選択',
      category: '操作',
      keywords: 'select all 全選択',
      shortcut: 'Ctrl+A',
      disabled: !isEdit,
      onExecute: ctx.onSelectAll,
    },
    {
      id: 'align-x-center',
      label: '📐 選択オブジェクトを X 中央揃え',
      category: '操作',
      keywords: 'align center x 整列',
      disabled: !isEdit || ctx.selectedCount < 2,
      onExecute: ctx.onAlignXCenter,
    },
    {
      id: 'distribute-x',
      label: '📏 選択オブジェクトを X 軸で均等配置',
      category: '操作',
      keywords: 'distribute x 均等配置',
      disabled: !isEdit || ctx.selectedCount < 3,
      onExecute: ctx.onDistributeX,
    },
    {
      id: 'cycle-snap',
      label: `🧲 グリッドスナップ切替 (現在: ${ctx.gridSnap ?? 'OFF'})`,
      category: '操作',
      keywords: 'grid snap スナップ',
      shortcut: 'Q',
      disabled: !isEdit,
      onExecute: ctx.onCycleGridSnap,
    },
    {
      id: 'cam-3d',
      label: '🎥 3D カメラに切替',
      category: 'カメラ',
      keywords: 'camera 3d',
      onExecute: () => ctx.onSetCameraMode('3d'),
    },
    {
      id: 'cam-2d',
      label: '🎞️ 2D カメラに切替',
      category: 'カメラ',
      keywords: 'camera 2d',
      onExecute: () => ctx.onSetCameraMode('2d'),
    },
    {
      id: 'cam-fps',
      label: '👁 FPS 一人称カメラに切替',
      category: 'カメラ',
      keywords: 'camera fps 一人称',
      onExecute: () => ctx.onSetCameraMode('fps'),
    },
    {
      id: 'open-samples',
      label: '🎮 ゲーム・サンプル一覧を開く',
      category: 'スタジオ',
      keywords: 'samples gallery サンプル ゲーム',
      onExecute: ctx.onOpenSampleGallery,
    },
    {
      id: 'open-my-projects',
      label: '📂 マイプロジェクト一覧を開く',
      category: 'スタジオ',
      keywords: 'projects 保存 読み込み',
      onExecute: ctx.onOpenMyProjects,
    },
    {
      id: 'open-char-studio',
      label: '🧑 Character Studio を開く',
      category: 'スタジオ',
      keywords: 'character studio キャラ',
      onExecute: ctx.onOpenCharacterStudio,
    },
    {
      id: 'open-obj-studio',
      label: '📦 Object Studio を開く',
      category: 'スタジオ',
      keywords: 'object studio オブジェクト',
      onExecute: ctx.onOpenObjectStudio,
    },
    {
      id: 'open-vfx-studio',
      label: '✨ VFX Studio を開く',
      category: 'スタジオ',
      keywords: 'vfx particle エフェクト',
      onExecute: ctx.onOpenVfxStudio,
    },
    {
      id: 'open-bg-studio',
      label: '🌄 Background Studio を開く',
      category: 'スタジオ',
      keywords: 'background sky environment 空 背景',
      onExecute: ctx.onOpenBackgroundStudio,
    },
    {
      id: 'open-ai-studio',
      label: '🤖 Clarity AI Studio を開く',
      category: 'スタジオ',
      keywords: 'ai mcp studio',
      onExecute: ctx.onOpenAIStudio,
    },
    {
      id: 'spawn-box',
      label: '⬜ Box ブロックを配置',
      category: '配置',
      keywords: 'spawn box cube 箱',
      disabled: !isEdit,
      onExecute: () => ctx.onSpawnPart('box'),
    },
    {
      id: 'spawn-sphere',
      label: '⚪ Sphere 球体を配置',
      category: '配置',
      keywords: 'spawn sphere ball 球',
      disabled: !isEdit,
      onExecute: () => ctx.onSpawnPart('sphere'),
    },
    {
      id: 'spawn-light',
      label: '💡 Point Light を配置',
      category: '配置',
      keywords: 'spawn light ライト 光源',
      disabled: !isEdit,
      onExecute: () => ctx.onSpawnPart('light'),
    },
    {
      id: 'spawn-coin',
      label: '🪙 Coin アイテムを配置',
      category: '配置',
      keywords: 'spawn coin コイン',
      disabled: !isEdit,
      onExecute: () => ctx.onSpawnPart('coin'),
    },
    {
      id: 'spawn-enemy',
      label: '👾 敵キャラクターを配置',
      category: '配置',
      keywords: 'spawn enemy 敵',
      disabled: !isEdit,
      onExecute: () => ctx.onSpawnPart('enemy'),
    },
  ];
}

export interface CommandPaletteModalProps {
  entities: readonly Entity[];
  actions: readonly CommandPaletteAction[];
  onSelectAndFocusEntity: (entityId: string) => void;
  onClose: () => void;
}

interface PaletteItem {
  id: string;
  label: string;
  subtitle?: string;
  category: string;
  shortcut?: string;
  searchText: string;
  onExecute: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  entities,
  actions,
  onSelectAndFocusEntity,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const allItems = useMemo<PaletteItem[]>(() => {
    const actionItems: PaletteItem[] = actions
      .filter((a) => !a.disabled)
      .map((a) => ({
        id: `action:${a.id}`,
        label: a.label,
        category: a.category,
        shortcut: a.shortcut,
        searchText: `${a.label} ${a.category} ${a.keywords ?? ''} ${a.shortcut ?? ''}`.toLowerCase(),
        onExecute: a.onExecute,
      }));

    const entityItems: PaletteItem[] = entities.map((e) => ({
      id: `entity:${e.id}`,
      label: e.name,
      subtitle: `[${e.tag}] (${e.transform.x.toFixed(1)}, ${e.transform.y.toFixed(1)}, ${e.transform.z.toFixed(1)})`,
      category: 'オブジェクト',
      searchText: `${e.name} ${e.tag} ${e.renderable.type} ${e.id}`.toLowerCase(),
      onExecute: () => onSelectAndFocusEntity(e.id),
    }));

    return [...actionItems, ...entityItems];
  }, [actions, entities, onSelectAndFocusEntity]);

  const filtered = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) {
      return allItems.slice(0, 40);
    }
    return allItems
      .filter((item) => tokens.every((t) => item.searchText.includes(t)))
      .slice(0, 40);
  }, [allItems, query]);

  const safeIndex = filtered.length === 0 ? 0 : Math.min(activeIndex, filtered.length - 1);

  const runItem = (item: PaletteItem | undefined): void => {
    if (!item) return;
    onClose();
    item.onExecute();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="コマンドパレット"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1300,
        background: 'rgba(2, 6, 23, 0.72)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        paddingTop: 'min(12vh, 96px)',
        paddingLeft: 16,
        paddingRight: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(620px, 100%)',
          maxHeight: '72vh',
          background: '#0f172a',
          border: '1px solid #38bdf8',
          borderRadius: 12,
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.65)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          color: '#e2e8f0',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '12px 14px',
            borderBottom: '1px solid #1e293b',
            background: '#0b1220',
          }}
        >
          <span style={{ fontSize: 15, color: '#38bdf8' }}>⌘</span>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((prev) =>
                  filtered.length === 0 ? 0 : (prev + 1) % filtered.length
                );
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((prev) =>
                  filtered.length === 0 ? 0 : (prev - 1 + filtered.length) % filtered.length
                );
              } else if (e.key === 'Enter') {
                e.preventDefault();
                runItem(filtered[safeIndex]);
              }
            }}
            placeholder="コマンド・オブジェクト名・タグを検索... (↑↓で選択 / Enterで実行)"
            style={{
              flex: 1,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: '#f8fafc',
              fontSize: 14,
            }}
          />
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '3px 8px',
              borderRadius: 6,
              border: '1px solid #334155',
              background: '#1e293b',
              color: '#94a3b8',
              fontSize: 11.5,
              cursor: 'pointer',
            }}
          >
            Esc
          </button>
        </div>

        <div
          style={{
            overflowY: 'auto',
            padding: 8,
            display: 'flex',
            flexDirection: 'column',
            gap: 3,
          }}
        >
          {filtered.length === 0 ? (
            <div style={{ padding: '24px 12px', textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>
              一致するコマンドまたはオブジェクトが見つかりません
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isActive = idx === safeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => runItem(item)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    width: '100%',
                    textAlign: 'left',
                    padding: '8px 10px',
                    borderRadius: 7,
                    border: `1px solid ${isActive ? '#38bdf8' : 'transparent'}`,
                    background: isActive ? '#0c4a6e' : 'transparent',
                    color: '#f1f5f9',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                    <span
                      style={{
                        fontSize: 10.5,
                        fontWeight: 700,
                        padding: '2px 6px',
                        borderRadius: 4,
                        background:
                          item.category === 'オブジェクト'
                            ? '#1e293b'
                            : item.category === '配置'
                              ? '#064e3b'
                              : item.category === 'スタジオ'
                                ? '#3b0764'
                                : '#172554',
                        color:
                          item.category === 'オブジェクト'
                            ? '#93c5fd'
                            : item.category === '配置'
                              ? '#6ee7b7'
                              : item.category === 'スタジオ'
                                ? '#d8b4fe'
                                : '#7dd3fc',
                        flexShrink: 0,
                      }}
                    >
                      {item.category}
                    </span>
                    <span
                      style={{
                        fontSize: 13.5,
                        fontWeight: isActive ? 700 : 500,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {item.label}
                    </span>
                    {item.subtitle && (
                      <span
                        style={{
                          fontSize: 11.5,
                          color: '#94a3b8',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {item.subtitle}
                      </span>
                    )}
                  </div>
                  {item.shortcut && (
                    <kbd
                      style={{
                        fontSize: 11,
                        padding: '2px 6px',
                        borderRadius: 4,
                        border: '1px solid #334155',
                        background: '#0b1220',
                        color: '#cbd5e1',
                        fontFamily: 'ui-monospace, monospace',
                        flexShrink: 0,
                      }}
                    >
                      {item.shortcut}
                    </kbd>
                  )}
                </button>
              );
            })
          )}
        </div>

        <div
          style={{
            padding: '7px 12px',
            borderTop: '1px solid #1e293b',
            background: '#0b1220',
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 11,
            color: '#94a3b8',
          }}
        >
          <span>オブジェクト検索・コマンド実行・パーツ配置</span>
          <span>Ctrl/Cmd+K でいつでも開閉</span>
        </div>
      </div>
    </div>
  );
};
