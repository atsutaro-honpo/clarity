import React, { useMemo, useState } from 'react';
import type { Entity } from '../engine';

export interface HierarchyTreeNode {
  entity: Entity;
  children: HierarchyTreeNode[];
}

export interface TagGroup {
  tag: string;
  entities: Entity[];
}

const TAG_PRIORITY: readonly string[] = [
  'player',
  'controller',
  'ai_kart',
  'enemy',
  'goal',
  'coin',
  'itembox',
  'boostpad',
  'jumpramp',
  'bumper',
  'switch',
  'door',
  'ground',
  'road',
  'offroad',
  'voxel',
];

export function buildHierarchyTree(entities: readonly Entity[]): HierarchyTreeNode[] {
  const byId = new Map<string, HierarchyTreeNode>();
  for (const entity of entities) {
    byId.set(entity.id, { entity, children: [] });
  }

  const hasCycle = (entityId: string, parentId: string): boolean => {
    const visited = new Set<string>([entityId]);
    let cur: string | null | undefined = parentId;
    while (cur) {
      if (visited.has(cur)) return true;
      visited.add(cur);
      cur = byId.get(cur)?.entity.parentId;
    }
    return false;
  };

  const roots: HierarchyTreeNode[] = [];
  for (const entity of entities) {
    const node = byId.get(entity.id)!;
    const pid = entity.parentId;
    if (pid && byId.has(pid) && !hasCycle(entity.id, pid)) {
      byId.get(pid)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

export function groupEntitiesByTag(entities: readonly Entity[]): TagGroup[] {
  const map = new Map<string, Entity[]>();
  for (const e of entities) {
    const tag = e.tag || 'default';
    let list = map.get(tag);
    if (!list) {
      list = [];
      map.set(tag, list);
    }
    list.push(e);
  }

  return Array.from(map.entries())
    .map(([tag, list]) => ({ tag, entities: list }))
    .sort((a, b) => {
      const ia = TAG_PRIORITY.indexOf(a.tag);
      const ib = TAG_PRIORITY.indexOf(b.tag);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.tag.localeCompare(b.tag);
    });
}

type BrowserViewMode = 'tag' | 'tree';
type FilterKind = 'all' | 'script' | 'character' | 'hidden';

export interface ObjectBrowserProps {
  mode: 'inline' | 'dock';
  isMobile?: boolean;
  entities: readonly Entity[];
  selectedEntityId: string | null;
  selectedEntityIds: readonly string[];
  onSelectEntity: (id: string | null, additive?: boolean) => void;
  onSelectEntities: (ids: readonly string[]) => void;
  onFocusEntity: (id: string) => void;
  onToggleVisible: (id: string, visible: boolean) => void;
  onDuplicateSelected: () => void;
  onRemoveSelected: () => void;
  onGroupSelected?: () => void;
  onRemoveEntity: (id: string) => void;
  onRenameEntity?: (id: string, name: string) => void;
  onOpenCharacterStudio?: (entityId?: string) => void;
  onOpenScriptModal?: (entityId: string) => void;
  onExpandDock?: () => void;
  onCloseDock?: () => void;
}

function getEntityBadge(entity: Entity): string {
  const hasScript = Boolean(
    (entity.components.script as { enabled?: boolean } | undefined)?.enabled
  );
  if (hasScript) return '📜';
  if (entity.renderable.type === 'character3d') return '🧑';
  if (entity.renderable.type === 'pointLight') return '💡';
  if (entity.renderable.type === 'model3d') return '🎭';
  if (entity.renderable.type === 'sphere3d') return '⚪';
  if (entity.renderable.type === 'cylinder3d') return '🛢️';
  if (entity.renderable.type === 'cone3d') return '🔺';
  if (entity.renderable.type === 'capsule3d') return '💊';
  if (entity.renderable.type === 'torus3d') return '⭕';
  if (entity.renderable.type === 'splineRoad3d') return '🛣️';
  if (entity.renderable.type === 'terrain3d') return '🏔️';
  if (entity.renderable.type === 'empty') return '📁';
  return '';
}

export const ObjectBrowser: React.FC<ObjectBrowserProps> = React.memo(({
  mode,
  isMobile = false,
  entities,
  selectedEntityId,
  selectedEntityIds,
  onSelectEntity,
  onSelectEntities,
  onFocusEntity,
  onToggleVisible,
  onDuplicateSelected,
  onRemoveSelected,
  onGroupSelected,
  onRemoveEntity,
  onRenameEntity,
  onOpenCharacterStudio,
  onOpenScriptModal,
  onExpandDock,
  onCloseDock,
}) => {
  const [viewMode, setViewMode] = useState<BrowserViewMode>('tag');
  const [query, setQuery] = useState('');
  const [filterKind, setFilterKind] = useState<FilterKind>('all');
  const [collapsedTreeIds, setCollapsedTreeIds] = useState<Set<string>>(() => new Set());
  // タグ別フォルダの明示的な開閉上書き（未指定なら >=15 件の大量タグのみ初期折りたたみ）
  const [tagExpandOverride, setTagExpandOverride] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const commitRename = (id: string): void => {
    const trimmed = editingName.trim();
    setEditingId(null);
    if (trimmed && onRenameEntity) {
      onRenameEntity(id, trimmed);
    }
  };

  const filteredEntities = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entities.filter((e) => {
      if (filterKind === 'script') {
        if (!e.components.script) return false;
      } else if (filterKind === 'character') {
        if (e.renderable.type !== 'character3d' && e.renderable.type !== 'model3d') {
          return false;
        }
      } else if (filterKind === 'hidden') {
        if ((e.renderable.visible ?? true) !== false) return false;
      }

      if (!q) return true;
      return e.name.toLowerCase().includes(q) || e.tag.toLowerCase().includes(q);
    });
  }, [entities, query, filterKind]);

  const treeNodes = useMemo(() => buildHierarchyTree(filteredEntities), [filteredEntities]);
  const tagGroups = useMemo(() => groupEntitiesByTag(filteredEntities), [filteredEntities]);
  const selectedSet = useMemo(() => new Set(selectedEntityIds), [selectedEntityIds]);

  const isSearching = query.trim().length > 0 || filterKind !== 'all';

  const isTagExpanded = (tag: string, count: number): boolean => {
    if (isSearching) return true;
    if (Object.prototype.hasOwnProperty.call(tagExpandOverride, tag)) {
      return tagExpandOverride[tag];
    }
    return count < 15;
  };

  const toggleTagFolder = (tag: string, currentExpanded: boolean): void => {
    setTagExpandOverride((prev) => ({ ...prev, [tag]: !currentExpanded }));
  };

  const toggleTreeNode = (id: string): void => {
    setCollapsedTreeIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleExpandAll = (): void => {
    if (viewMode === 'tag') {
      const next: Record<string, boolean> = {};
      for (const g of tagGroups) next[g.tag] = true;
      setTagExpandOverride(next);
    } else {
      setCollapsedTreeIds(new Set());
    }
  };

  const handleCollapseAll = (): void => {
    if (viewMode === 'tag') {
      const next: Record<string, boolean> = {};
      for (const g of tagGroups) next[g.tag] = false;
      setTagExpandOverride(next);
    } else {
      const parents = new Set<string>();
      for (const e of filteredEntities) {
        if (e.parentId) parents.add(e.parentId);
      }
      setCollapsedTreeIds(parents);
    }
  };

  const smallBtnStyle = (active = false): React.CSSProperties => ({
    padding: '3px 7px',
    borderRadius: 5,
    border: `1px solid ${active ? '#38bdf8' : '#334155'}`,
    background: active ? '#0c4a6e' : '#0f172a',
    color: active ? '#e0f2fe' : '#cbd5e1',
    fontSize: 11.5,
    fontWeight: 600,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  });

  const renderEntityRow = (entity: Entity, depth: number, hasChildren = false): React.ReactNode => {
    const isPrimary = entity.id === selectedEntityId;
    const isSelected = selectedSet.has(entity.id);
    const isVisible = entity.renderable.visible ?? true;
    const isCollapsed = collapsedTreeIds.has(entity.id);
    const icon = getEntityBadge(entity);

    return (
      <div
        key={entity.id}
        onClick={(e) =>
          onSelectEntity(
            !e.shiftKey && isPrimary && selectedEntityIds.length === 1 ? null : entity.id,
            e.shiftKey
          )
        }
        onDoubleClick={() => onFocusEntity(entity.id)}
        title="クリックで選択 / Shift+クリックで複数選択 / ダブルクリックでカメラフォーカス"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 4,
          padding: mode === 'dock' ? '5px 7px' : '5px 8px',
          marginLeft: depth * 14,
          borderRadius: 6,
          cursor: 'pointer',
          opacity: isVisible ? 1 : 0.52,
          background: isPrimary ? '#0c4a6e' : isSelected ? '#2e1065' : '#0f172a',
          border: `1px solid ${isPrimary ? '#38bdf8' : isSelected ? '#a855f7' : '#253147'}`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0, flex: 1 }}>
          {hasChildren ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleTreeNode(entity.id);
              }}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#94a3b8',
                cursor: 'pointer',
                padding: '0 2px',
                fontSize: 12,
                lineHeight: 1,
                flexShrink: 0,
              }}
              title={isCollapsed ? '展開' : '折りたたみ'}
            >
              {isCollapsed ? '▸' : '▾'}
            </button>
          ) : depth > 0 ? (
            <span style={{ color: '#64748b', fontSize: 12, flexShrink: 0 }}>↳</span>
          ) : null}

          {icon ? (
            <span style={{ fontSize: 13, flexShrink: 0 }}>{icon}</span>
          ) : (
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: 3,
                background: entity.renderable.color,
                border: '1px solid rgba(255,255,255,0.2)',
                flexShrink: 0,
              }}
            />
          )}

          {editingId === entity.id ? (
            <input
              type="text"
              autoFocus
              value={editingName}
              onClick={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
              onChange={(e) => setEditingName(e.target.value)}
              onBlur={() => commitRename(entity.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitRename(entity.id);
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setEditingId(null);
                }
              }}
              style={{
                flex: 1,
                minWidth: 60,
                padding: '1px 5px',
                borderRadius: 4,
                border: '1px solid #38bdf8',
                background: '#090e1a',
                color: '#ffffff',
                fontSize: 12.5,
                outline: 'none',
              }}
            />
          ) : (
            <span
              style={{
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                color: isSelected ? '#ffffff' : '#e2e8f0',
                fontSize: 13,
                fontWeight: isSelected ? 700 : 400,
              }}
            >
              {entity.name}
            </span>
          )}
          {viewMode === 'tree' && editingId !== entity.id && (
            <span style={{ fontSize: 11, color: '#94a3b8', flexShrink: 0 }}>[{entity.tag}]</span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
          {onRenameEntity && editingId !== entity.id && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setEditingId(entity.id);
                setEditingName(entity.name);
              }}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#94a3b8',
                cursor: 'pointer',
                fontSize: 12,
                padding: '0 4px',
              }}
              title="名前を変更"
            >
              ✎
            </button>
          )}
          {entity.renderable.type === 'character3d' && onOpenCharacterStudio && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenCharacterStudio(entity.id);
              }}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#a855f7',
                cursor: 'pointer',
                fontSize: 13,
                padding: '0 4px',
              }}
              title="Character Studio で編集"
            >
              🎨
            </button>
          )}
          {(() => {
            if (!onOpenScriptModal) return null;
            const scriptComp = entity.components.script as { enabled?: boolean } | undefined;
            const hasScript = Boolean(scriptComp);
            if (!hasScript && !isPrimary) return null;
            const scriptEnabled = scriptComp?.enabled !== false;
            return (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenScriptModal(entity.id);
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: hasScript ? (scriptEnabled ? '#38bdf8' : '#94a3b8') : '#7dd3fc',
                  opacity: hasScript ? (scriptEnabled ? 1 : 0.7) : 0.68,
                  cursor: 'pointer',
                  fontSize: 13,
                  padding: '0 4px',
                }}
                title={
                  hasScript
                    ? scriptEnabled
                      ? 'Python Script エディタで編集'
                      : 'Python Script エディタで編集（現在無効）'
                    : 'Python Script を追加して編集'
                }
              >
                📜
              </button>
            );
          })()}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleVisible(entity.id, !isVisible);
            }}
            style={{
              background: 'transparent',
              border: 'none',
              color: isVisible ? '#94a3b8' : '#f59e0b',
              cursor: 'pointer',
              fontSize: 12,
              padding: '0 4px',
            }}
            title={isVisible ? '非表示にする' : '表示する'}
          >
            {isVisible ? '👁' : '🚫'}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onFocusEntity(entity.id);
            }}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#38bdf8',
              cursor: 'pointer',
              fontSize: 12,
              padding: '0 4px',
            }}
            title="カメラを合わせる"
          >
            🎯
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemoveEntity(entity.id);
            }}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#f87171',
              cursor: 'pointer',
              fontSize: 14,
              padding: '0 5px',
            }}
            title="削除"
          >
            ×
          </button>
        </div>
      </div>
    );
  };

  const renderTreeNodes = (nodes: readonly HierarchyTreeNode[], depth = 0): React.ReactNode[] => {
    const rows: React.ReactNode[] = [];
    for (const node of nodes) {
      const hasChildren = node.children.length > 0;
      rows.push(renderEntityRow(node.entity, depth, hasChildren));
      if (hasChildren && !collapsedTreeIds.has(node.entity.id)) {
        rows.push(...renderTreeNodes(node.children, depth + 1));
      }
    }
    return rows;
  };

  const containerStyle: React.CSSProperties =
    mode === 'dock'
      ? {
          width: isMobile ? '100%' : 300,
          flexShrink: isMobile ? 1 : 0,
          flex: isMobile ? 1 : undefined,
          minHeight: isMobile ? 0 : undefined,
          height: isMobile ? 'auto' : '100%',
          background: '#0d1322',
          borderRight: isMobile ? 'none' : '1px solid #1e293b',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          padding: isMobile ? '8px 12px 12px' : 10,
          boxSizing: 'border-box',
          color: '#e2e8f0',
          overflow: 'hidden',
        }
      : {
          background: '#161b26',
          border: '1px solid #293245',
          borderRadius: 8,
          padding: '10px 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: 7,
        };

  return (
    <div style={containerStyle}>
      {/* ヘッダー */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#38bdf8' }}>
          🌳 オブジェクト ({filteredEntities.length}
          {filteredEntities.length !== entities.length ? `/${entities.length}` : ''})
        </span>
        <div style={{ display: 'flex', gap: 4 }}>
          <button
            type="button"
            style={smallBtnStyle(viewMode === 'tag')}
            onClick={() => setViewMode('tag')}
            title="同じタグ（voxel, road 等）をフォルダにまとめて見やすくします"
          >
            タグ別
          </button>
          <button
            type="button"
            style={smallBtnStyle(viewMode === 'tree')}
            onClick={() => setViewMode('tree')}
            title="parentId の親子ネスト構造をツリー表示します"
          >
            階層
          </button>
          {mode === 'inline' && onExpandDock && (
            <button
              type="button"
              style={smallBtnStyle(false)}
              onClick={onExpandDock}
              data-help-title="オブジェクトブラウザを展開"
              data-help="画面左側に全高のオブジェクトブラウザを開き、配置済みアイテムの全体をツリーで見渡せます。"
            >
              ⛶ 全体
            </button>
          )}
          {mode === 'dock' && onCloseDock && (
            <button
              type="button"
              style={smallBtnStyle(false)}
              onClick={onCloseDock}
              title="オブジェクトブラウザを閉じる"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* 検索＋絞り込み */}
      <div style={{ display: 'flex', gap: 4 }}>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="名前 / タグで検索..."
          style={{
            flex: 1,
            minWidth: 0,
            padding: '5px 8px',
            borderRadius: 6,
            border: '1px solid #334155',
            background: '#090e1a',
            color: '#f1f5f9',
            fontSize: 12.5,
          }}
        />
        {query && (
          <button type="button" style={smallBtnStyle()} onClick={() => setQuery('')}>
            クリア
          </button>
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
          {(
            [
              ['all', 'すべて'],
              ['script', '📜 Script'],
              ['character', '🧑 キャラ'],
              ['hidden', '🚫 非表示'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              style={smallBtnStyle(filterKind === key)}
              onClick={() => setFilterKind(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 3 }}>
          <button type="button" style={smallBtnStyle()} onClick={handleExpandAll} title="すべて展開">
            展開
          </button>
          <button type="button" style={smallBtnStyle()} onClick={handleCollapseAll} title="すべて折りたたみ">
            折畳
          </button>
        </div>
      </div>

      {/* 複数選択ツールバー */}
      {selectedEntityIds.length > 1 && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: '#1e1b4b',
            border: '1px solid #a855f7',
            borderRadius: 6,
            padding: '4px 8px',
            fontSize: 12.5,
          }}
        >
          <span style={{ color: '#e9d5ff', fontWeight: 700 }}>
            {selectedEntityIds.length} 個選択中
          </span>
          <div style={{ display: 'flex', gap: 4 }}>
            {onGroupSelected && (
              <button type="button" style={smallBtnStyle()} onClick={onGroupSelected} title="選択中のオブジェクトを空グループにまとめる">
                📁 グループ化
              </button>
            )}
            <button type="button" style={smallBtnStyle()} onClick={onDuplicateSelected}>
              一括複製
            </button>
            <button
              type="button"
              style={{ ...smallBtnStyle(), color: '#fca5a5', borderColor: '#7f1d1d' }}
              onClick={onRemoveSelected}
            >
              一括削除
            </button>
          </div>
        </div>
      )}

      {/* ツリー本体 */}
      <div
        style={{
          flex: mode === 'dock' ? 1 : undefined,
          maxHeight: mode === 'dock' ? undefined : 250,
          minHeight: 0,
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
          paddingRight: 2,
        }}
      >
        {filteredEntities.length === 0 ? (
          <div style={{ fontSize: 12.5, color: '#94a3b8', padding: '12px 6px', textAlign: 'center' }}>
            一致するオブジェクトがありません
          </div>
        ) : viewMode === 'tree' ? (
          renderTreeNodes(treeNodes)
        ) : (
          tagGroups.map((group) => {
            const expanded = isTagExpanded(group.tag, group.entities.length);
            const allSelected =
              group.entities.length > 0 && group.entities.every((e) => selectedSet.has(e.id));
            return (
              <div key={group.tag} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                <div
                  onClick={() => toggleTagFolder(group.tag, expanded)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 4,
                    padding: '5px 8px',
                    borderRadius: 6,
                    background: '#111827',
                    border: '1px solid #293548',
                    cursor: 'pointer',
                    userSelect: 'none',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                    <span style={{ color: '#38bdf8', fontSize: 12 }}>{expanded ? '▾' : '▸'}</span>
                    <span style={{ fontSize: 13, fontWeight: 700, color: '#e2e8f0' }}>
                      📁 {group.tag}
                    </span>
                    <span
                      style={{
                        fontSize: 11,
                        padding: '1px 6px',
                        borderRadius: 999,
                        background: '#1e293b',
                        color: '#93c5fd',
                        fontWeight: 700,
                      }}
                    >
                      {group.entities.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    style={smallBtnStyle(allSelected)}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectEntities(group.entities.map((item) => item.id));
                    }}
                    title={`[${group.tag}] をすべて選択`}
                  >
                    全選択
                  </button>
                </div>

                {expanded && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3, paddingLeft: 10 }}>
                    {group.entities.map((entity) => renderEntityRow(entity, 0, false))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
});
