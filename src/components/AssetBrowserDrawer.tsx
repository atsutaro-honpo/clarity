import React, { useMemo, useState } from 'react';
import type { ConsoleLogEntry, ConsoleLogLevel, PrefabDefinition } from '../engine';
import { ASSET_CATALOG, ASSET_CATEGORIES, type AssetCategory } from '../games/AssetCatalog';

export type StampTarget =
  | { kind: 'asset'; id: string }
  | { kind: 'prefab'; name: string }
  | null;

export interface AssetBrowserDrawerProps {
  isMobile?: boolean;
  prefabs: readonly PrefabDefinition[];
  stampTarget: StampTarget;
  consoleLogs: readonly ConsoleLogEntry[];
  onClearConsole: () => void;
  onSelectEntity: (id: string) => void;
  onSetStampTarget: (target: StampTarget) => void;
  onSpawnAsset: (assetId: string) => void;
  onSpawnPrefab: (prefabName: string) => void;
  onOpenCharacterStudio: () => void;
  onOpenAIRepair?: (entry: ConsoleLogEntry) => void;
  onClose: () => void;
}

type BrowserTab = 'all' | AssetCategory | 'prefabs' | 'console';

const tabBtnStyle = (active: boolean): React.CSSProperties => ({
  padding: '4px 9px',
  borderRadius: 6,
  border: `1px solid ${active ? '#38bdf8' : '#253147'}`,
  background: active ? '#0c4a6e' : '#0f172a',
  color: active ? '#e0f2fe' : '#cbd5e1',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
});

export const AssetBrowserDrawer: React.FC<AssetBrowserDrawerProps> = React.memo(
  ({
    isMobile = false,
    prefabs,
    stampTarget,
    consoleLogs,
    onClearConsole,
    onSelectEntity,
    onSetStampTarget,
    onSpawnAsset,
    onSpawnPrefab,
    onOpenCharacterStudio,
    onOpenAIRepair,
    onClose,
  }) => {
    const [tab, setTab] = useState<BrowserTab>('all');
    const [query, setQuery] = useState('');
    const [logFilter, setLogFilter] = useState<'all' | ConsoleLogLevel>('all');

    const errorCount = useMemo(
      () => consoleLogs.filter((l) => l.level === 'error').length,
      [consoleLogs]
    );

    const visibleLogs = useMemo(() => {
      const q = query.trim().toLowerCase();
      return consoleLogs.filter((l) => {
        if (logFilter !== 'all' && l.level !== logFilter) return false;
        if (!q) return true;
        return (
          l.message.toLowerCase().includes(q) ||
          l.source.toLowerCase().includes(q)
        );
      });
    }, [consoleLogs, logFilter, query]);

    const visibleAssets = useMemo(() => {
      if (tab === 'prefabs') return [];
      const q = query.trim().toLowerCase();
      return ASSET_CATALOG.filter((item) => {
        if (tab !== 'all' && item.category !== tab) return false;
        if (!q) return true;
        return (
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.id.toLowerCase().includes(q)
        );
      });
    }, [tab, query]);

    const visiblePrefabs = useMemo(() => {
      if (tab !== 'all' && tab !== 'prefabs') return [];
      const q = query.trim().toLowerCase();
      return prefabs.filter((p) => !q || p.name.toLowerCase().includes(q));
    }, [prefabs, tab, query]);

    return (
      <div
        style={{
          height: isMobile ? 'auto' : 178,
          flex: isMobile ? 1 : undefined,
          minHeight: isMobile ? 0 : undefined,
          flexShrink: isMobile ? 1 : 0,
          background: '#0d1322',
          borderTop: isMobile ? 'none' : '1px solid #1e293b',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          color: '#e2e8f0',
          userSelect: 'none',
        }}
      >
        {/* ヘッダー */}
        <div
          style={{
            display: 'flex',
            alignItems: isMobile ? 'stretch' : 'center',
            flexDirection: isMobile ? 'column' : 'row',
            justifyContent: 'space-between',
            gap: isMobile ? 6 : 8,
            padding: isMobile ? '6px 10px' : '6px 10px',
            background: '#0b101d',
            borderBottom: '1px solid #1e293b',
            flexWrap: isMobile ? 'nowrap' : 'wrap',
          }}
        >
          <div
            className={isMobile ? 'clarity-scroll-x' : undefined}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              flexWrap: isMobile ? 'nowrap' : 'wrap',
              paddingBottom: isMobile ? 2 : 0,
            }}
          >
            <strong style={{ fontSize: 12.5, color: '#38bdf8', marginRight: 4, whiteSpace: 'nowrap', flexShrink: 0 }}>
              📦 Project / Assets
            </strong>
            <button type="button" style={tabBtnStyle(tab === 'all')} onClick={() => setTab('all')}>
              すべて
            </button>
            {ASSET_CATEGORIES.map((cat) => (
              <button
                key={cat.key}
                type="button"
                style={tabBtnStyle(tab === cat.key)}
                onClick={() => setTab(cat.key)}
              >
                {cat.emoji} {cat.label}
              </button>
            ))}
            <button
              type="button"
              style={tabBtnStyle(tab === 'prefabs')}
              onClick={() => setTab('prefabs')}
            >
              ★ Prefabs ({prefabs.length})
            </button>
            <button
              type="button"
              style={{
                ...tabBtnStyle(tab === 'console'),
                ...(errorCount > 0 && tab !== 'console'
                  ? { borderColor: '#ef4444', color: '#fecaca' }
                  : {}),
              }}
              onClick={() => setTab('console')}
            >
              🖥️ Console ({consoleLogs.length}
              {errorCount > 0 ? ` · ${errorCount} err` : ''})
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, width: isMobile ? '100%' : 'auto' }}>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="アセット検索..."
              style={{
                width: isMobile ? undefined : 130,
                flex: isMobile ? 1 : undefined,
                minWidth: 0,
                padding: '3px 7px',
                borderRadius: 5,
                border: '1px solid #334155',
                background: '#090d16',
                color: '#f1f5f9',
                fontSize: 12,
              }}
            />
            {stampTarget && (
              <button
                type="button"
                style={{
                  ...tabBtnStyle(true),
                  background: '#7c2d12',
                  borderColor: '#fb923c',
                  color: '#ffedd5',
                }}
                onClick={() => onSetStampTarget(null)}
                title="スタンプ連続配置を終了"
              >
                🖌 配置終了 (Esc)
              </button>
            )}
            <button
              type="button"
              style={tabBtnStyle(false)}
              onClick={onOpenCharacterStudio}
              title="Character Studio で新規キャラ作成"
            >
              + キャラ作成
            </button>
            <button
              type="button"
              style={{
                background: 'transparent',
                border: 'none',
                color: '#94a3b8',
                fontSize: 15,
                cursor: 'pointer',
                padding: '0 4px',
              }}
              onClick={onClose}
              title="アセットブラウザを閉じる"
            >
              ✕
            </button>
          </div>
        </div>

        {/* カード一覧 / Console ログ */}
        {tab === 'console' ? (
          <div
            style={{
              flex: 1,
              minHeight: 0,
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              background: '#070b14',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 10px',
                borderBottom: '1px solid #1e293b',
                fontSize: 11.5,
              }}
            >
              {(['all', 'info', 'warn', 'error'] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  style={{ ...tabBtnStyle(logFilter === lvl), padding: '2px 8px', fontSize: 11 }}
                  onClick={() => setLogFilter(lvl)}
                >
                  {lvl.toUpperCase()}
                </button>
              ))}
              <button
                type="button"
                style={{ ...tabBtnStyle(false), marginLeft: 'auto', padding: '2px 8px', fontSize: 11 }}
                onClick={onClearConsole}
              >
                Clear
              </button>
            </div>
            <div
              style={{
                flex: 1,
                minHeight: 0,
                overflowY: 'auto',
                padding: '4px 10px',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                fontSize: 12,
                lineHeight: 1.45,
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
              }}
            >
              {visibleLogs.length === 0 ? (
                <div style={{ color: '#64748b', padding: '10px 2px' }}>
                  ログはまだありません。Script 内で <code>log(&apos;hello&apos;)</code> や{' '}
                  <code>console.warn(...)</code> を使うとここに表示されます。
                </div>
              ) : (
                visibleLogs
                  .slice()
                  .reverse()
                  .map((entry) => {
                    const color =
                      entry.level === 'error'
                        ? '#f87171'
                        : entry.level === 'warn'
                          ? '#fbbf24'
                          : '#cbd5e1';
                    const d = new Date(entry.timestamp);
                    const timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
                    return (
                      <div
                        key={entry.id}
                        style={{
                          display: 'flex',
                          gap: 8,
                          color,
                          borderBottom: '1px solid rgba(30,41,59,0.55)',
                          padding: '2px 0',
                          cursor: entry.entityId ? 'pointer' : 'default',
                        }}
                        onClick={() => {
                          if (entry.entityId) onSelectEntity(entry.entityId);
                        }}
                        title={entry.entityId ? 'クリックして該当オブジェクトを選択' : undefined}
                      >
                        <span style={{ color: '#64748b', flexShrink: 0 }}>{timeStr}</span>
                        <span style={{ color: '#38bdf8', flexShrink: 0 }}>[{entry.source}]</span>
                        <span style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', flex: 1 }}>
                          {entry.message}
                        </span>
                        {entry.level === 'error' && onOpenAIRepair && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenAIRepair(entry);
                            }}
                            style={{
                              flexShrink: 0,
                              alignSelf: 'flex-start',
                              padding: '1px 7px',
                              borderRadius: 5,
                              border: '1px solid #f59e0b',
                              background: 'rgba(120, 53, 15, 0.72)',
                              color: '#fef3c7',
                              fontSize: 10.5,
                              fontWeight: 700,
                              cursor: 'pointer',
                              whiteSpace: 'nowrap',
                            }}
                            title="このエラーを AI Studio で開いて修復プロンプトを生成"
                          >
                            🤖 AI修復
                          </button>
                        )}
                      </div>
                    );
                  })
              )}
            </div>
          </div>
        ) : (
        <div
          style={{
            flex: 1,
            minHeight: 0,
            overflowX: 'auto',
            overflowY: 'auto',
            padding: '8px 10px',
            display: 'flex',
            flexWrap: 'wrap',
            alignContent: 'flex-start',
            gap: 8,
          }}
        >
          {visibleAssets.map((item) => {
            const isStamping = stampTarget?.kind === 'asset' && stampTarget.id === item.id;
            return (
              <div
                key={item.id}
                onClick={() => {
                  if (stampTarget) {
                    onSetStampTarget({ kind: 'asset', id: item.id });
                  } else {
                    onSpawnAsset(item.id);
                  }
                }}
                title={`${item.description}（クリックで配置 / 右上の🖌で地面クリック連続スタンプ）`}
                style={{
                  width: 98,
                  height: 82,
                  position: 'relative',
                  background: isStamping ? '#1e293b' : '#131b2e',
                  border: `1px solid ${isStamping ? '#fb923c' : '#26334a'}`,
                  borderRadius: 8,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 4,
                  padding: '6px 4px',
                  cursor: 'pointer',
                  overflow: 'hidden',
                  boxShadow: isStamping ? '0 0 0 1px #fb923c' : 'none',
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    bottom: 0,
                    height: 3,
                    background: item.accentColor,
                  }}
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSetStampTarget(isStamping ? null : { kind: 'asset', id: item.id });
                  }}
                  title={isStamping ? 'スタンプ終了' : '地面クリックで連続スタンプ配置'}
                  style={{
                    position: 'absolute',
                    top: 3,
                    right: 3,
                    width: 22,
                    height: 22,
                    borderRadius: 5,
                    border: `1px solid ${isStamping ? '#fb923c' : '#334155'}`,
                    background: isStamping ? '#9a3412' : 'rgba(15,23,42,0.85)',
                    color: '#f8fafc',
                    fontSize: 11,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 0,
                  }}
                >
                  🖌
                </button>
                <span style={{ fontSize: 24, lineHeight: 1 }}>{item.emoji}</span>
                <span
                  style={{
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: '#e2e8f0',
                    textAlign: 'center',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    width: '100%',
                  }}
                >
                  {item.name}
                </span>
              </div>
            );
          })}

          {visiblePrefabs.map((p) => {
            const isStamping = stampTarget?.kind === 'prefab' && stampTarget.name === p.name;
            return (
              <div
                key={`prefab_${p.name}`}
                onClick={() => {
                  if (stampTarget) {
                    onSetStampTarget({ kind: 'prefab', name: p.name });
                  } else {
                    onSpawnPrefab(p.name);
                  }
                }}
                title={`保存済み Prefab: ${p.name}（クリックで配置 / 🖌で連続スタンプ）`}
                style={{
                  width: 98,
                  height: 82,
                  position: 'relative',
                  background: isStamping ? '#1e293b' : '#172033',
                  border: `1px solid ${isStamping ? '#fb923c' : '#a855f7'}`,
                  borderRadius: 8,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 4,
                  padding: '6px 4px',
                  cursor: 'pointer',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    bottom: 0,
                    height: 3,
                    background: '#a855f7',
                  }}
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSetStampTarget(isStamping ? null : { kind: 'prefab', name: p.name });
                  }}
                  title="地面クリックで連続スタンプ配置"
                  style={{
                    position: 'absolute',
                    top: 3,
                    right: 3,
                    width: 22,
                    height: 22,
                    borderRadius: 5,
                    border: `1px solid ${isStamping ? '#fb923c' : '#6b21a8'}`,
                    background: isStamping ? '#9a3412' : 'rgba(15,23,42,0.85)',
                    color: '#f8fafc',
                    fontSize: 11,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 0,
                  }}
                >
                  🖌
                </button>
                <span style={{ fontSize: 22, lineHeight: 1 }}>★</span>
                <span
                  style={{
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: '#f3e8ff',
                    textAlign: 'center',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    width: '100%',
                  }}
                >
                  {p.name}
                </span>
              </div>
            );
          })}

          {visibleAssets.length === 0 && visiblePrefabs.length === 0 && (
            <div style={{ fontSize: 12.5, color: '#94a3b8', padding: '18px 8px' }}>
              {tab === 'prefabs'
                ? '保存済み Prefab がまだありません。Inspector の「★ Prefab」や Character Studio から保存できます。'
                : '一致するアセットがありません'}
            </div>
          )}
        </div>
        )}
      </div>
    );
  }
);

AssetBrowserDrawer.displayName = 'AssetBrowserDrawer';
