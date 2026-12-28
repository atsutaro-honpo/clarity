import React from 'react';
import type {
  ConsoleLogEntry,
  EngineSnapshot,
  Entity,
  PrefabDefinition,
} from '../engine';
import { AssetBrowserDrawer, type StampTarget } from './AssetBrowserDrawer';
import { ObjectBrowser } from './ObjectBrowser';

export interface MobileBottomSheetProps {
  height: string;
  background?: string;
  handleBackground?: string;
  children: React.ReactNode;
}

export const MobileBottomSheet: React.FC<MobileBottomSheetProps> = ({
  height,
  background = '#0d1322',
  handleBackground,
  children,
}) => (
  <div
    style={{
      position: 'fixed',
      left: 0,
      right: 0,
      bottom: 0,
      height,
      zIndex: 30,
      display: 'flex',
      flexDirection: 'column',
      borderRadius: '16px 16px 0 0',
      overflow: 'hidden',
      background,
      borderTop: '1px solid #334155',
      paddingBottom: 'env(safe-area-inset-bottom)',
      boxShadow: '0 -12px 32px rgba(0,0,0,0.55)',
    }}
  >
    <div
      style={{
        display: 'flex',
        justifyContent: 'center',
        paddingTop: 8,
        paddingBottom: 2,
        background: handleBackground,
      }}
    >
      <div
        style={{
          width: 40,
          height: 4,
          borderRadius: 99,
          background: '#334155',
        }}
      />
    </div>
    {children}
  </div>
);

export interface MobileWorkspaceNavProps {
  isMobile: boolean;
  playOnlyMode: boolean;
  mode: EngineSnapshot['mode'];
  hasMobileOverlay: boolean;
  showObjectBrowser: boolean;
  showAssetBrowser: boolean;
  showEditorPanel: boolean;
  characterStudioOpen: boolean;
  showObjectStudio: boolean;
  showBackgroundStudio: boolean;
  showVfxStudio: boolean;
  entities: readonly Entity[];
  selectedEntityId: string | null;
  selectedEntityIds: readonly string[];
  prefabs: readonly PrefabDefinition[];
  stampTarget: StampTarget;
  consoleLogs: readonly ConsoleLogEntry[];
  onToggleMobileSheet: (sheet: 'hierarchy' | 'assets' | 'editor') => void;
  onCloseAllSheets: () => void;
  onCloseObjectBrowser: () => void;
  onCloseAssetBrowser: () => void;
  onSelectEntity: (id: string | null, additive?: boolean) => void;
  onSelectEntities: (ids: readonly string[]) => void;
  onFocusEntity: (id: string) => void;
  onToggleVisible: (id: string, visible: boolean) => void;
  onDuplicateSelected: () => void;
  onRemoveSelected: () => void;
  onGroupSelected: () => void;
  onRemoveEntity: (id: string) => void;
  onRenameEntity?: (id: string, name: string) => void;
  onOpenCharacterStudio: (entityId?: string | null) => void;
  onOpenScriptModal?: (entityId: string) => void;
  onOpenObjectStudio: () => void;
  onOpenBackgroundStudio: () => void;
  onOpenVfxStudio: () => void;
  onOpenAIRepair?: (entry: ConsoleLogEntry) => void;
  onClearConsole: () => void;
  onSetStampTarget: (target: StampTarget) => void;
  onSpawnAsset: (assetId: string) => void;
  onSpawnPrefab: (name: string) => void;
}

export const MobileWorkspaceNav: React.FC<MobileWorkspaceNavProps> = ({
  isMobile,
  playOnlyMode,
  mode,
  hasMobileOverlay,
  showObjectBrowser,
  showAssetBrowser,
  showEditorPanel,
  characterStudioOpen,
  showObjectStudio,
  showBackgroundStudio,
  showVfxStudio,
  entities,
  selectedEntityId,
  selectedEntityIds,
  prefabs,
  stampTarget,
  consoleLogs,
  onToggleMobileSheet,
  onCloseAllSheets,
  onCloseObjectBrowser,
  onCloseAssetBrowser,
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
  onOpenObjectStudio,
  onOpenBackgroundStudio,
  onOpenVfxStudio,
  onOpenAIRepair,
  onClearConsole,
  onSetStampTarget,
  onSpawnAsset,
  onSpawnPrefab,
}) => {
  if (!isMobile) return null;

  const openStudio = (opener: () => void): void => {
    onCloseAllSheets();
    opener();
  };

  const navItems = [
    ['hierarchy', '🌳', '一覧', showObjectBrowser],
    ['assets', '📦', '素材', showAssetBrowser],
    ['character', '🧑', 'キャラ', characterStudioOpen],
    ['object', '🧊', '物', showObjectStudio],
    ['background', '🌄', '背景', showBackgroundStudio],
    ['vfx', '✨', 'VFX', showVfxStudio],
    ['editor', '🛠️', '編集', showEditorPanel],
  ] as const;

  return (
    <>
      {/* Mobile Bottom Navigation Bar (Thumb Zone) */}
      {!playOnlyMode && mode === 'edit' && (
        <nav
          aria-label="モバイル編集メニュー"
          style={{
            position: 'fixed',
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 20,
            display: 'grid',
            gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
            background: 'rgba(13, 19, 34, 0.94)',
            borderTop: '1px solid #1e293b',
            backdropFilter: 'blur(10px)',
            paddingBottom: 'env(safe-area-inset-bottom)',
          }}
        >
          {navItems.map(([key, icon, label, active]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                if (key === 'character') {
                  openStudio(() => onOpenCharacterStudio());
                } else if (key === 'object') {
                  openStudio(onOpenObjectStudio);
                } else if (key === 'background') {
                  openStudio(onOpenBackgroundStudio);
                } else if (key === 'vfx') {
                  openStudio(onOpenVfxStudio);
                } else {
                  onToggleMobileSheet(key);
                }
              }}
              style={{
                minHeight: 52,
                border: 'none',
                background: 'transparent',
                color: active ? '#38bdf8' : '#cbd5e1',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 2,
                fontSize: 11,
                fontWeight: active ? 700 : 600,
                cursor: 'pointer',
              }}
            >
              <span style={{ fontSize: 17, lineHeight: 1 }}>{icon}</span>
              <span>{label}</span>
            </button>
          ))}
        </nav>
      )}

      {/* Mobile Overlay Sheet Backdrop */}
      {hasMobileOverlay && (
        <div
          onClick={onCloseAllSheets}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 25,
            background: 'rgba(2, 6, 23, 0.55)',
            backdropFilter: 'blur(2px)',
          }}
        />
      )}

      {/* Mobile Hierarchy Bottom Sheet */}
      {showObjectBrowser && !playOnlyMode && (
        <MobileBottomSheet height="76dvh">
          <ObjectBrowser
            mode="dock"
            isMobile
            entities={entities}
            selectedEntityId={selectedEntityId}
            selectedEntityIds={selectedEntityIds}
            onSelectEntity={onSelectEntity}
            onSelectEntities={onSelectEntities}
            onFocusEntity={(id) => {
              onFocusEntity(id);
              onCloseObjectBrowser();
            }}
            onToggleVisible={onToggleVisible}
            onDuplicateSelected={onDuplicateSelected}
            onRemoveSelected={onRemoveSelected}
            onGroupSelected={onGroupSelected}
            onRemoveEntity={onRemoveEntity}
            onRenameEntity={onRenameEntity}
            onOpenCharacterStudio={(entityId) => {
              onCloseObjectBrowser();
              onOpenCharacterStudio(entityId ?? null);
            }}
            onOpenScriptModal={
              onOpenScriptModal
                ? (entityId) => {
                    onCloseObjectBrowser();
                    onOpenScriptModal(entityId);
                  }
                : undefined
            }
            onCloseDock={onCloseObjectBrowser}
          />
        </MobileBottomSheet>
      )}

      {/* Mobile Assets Bottom Sheet */}
      {showAssetBrowser && !playOnlyMode && (
        <MobileBottomSheet height="52dvh">
          <AssetBrowserDrawer
            isMobile
            prefabs={prefabs}
            stampTarget={stampTarget}
            consoleLogs={consoleLogs}
            onClearConsole={onClearConsole}
            onSelectEntity={(id) => onSelectEntity(id)}
            onSetStampTarget={(target) => {
              onSetStampTarget(target);
              if (target) onCloseAssetBrowser();
            }}
            onSpawnAsset={(assetId) => {
              onSpawnAsset(assetId);
              onCloseAssetBrowser();
            }}
            onSpawnPrefab={(name) => {
              onSpawnPrefab(name);
              onCloseAssetBrowser();
            }}
            onOpenCharacterStudio={() => {
              onCloseAssetBrowser();
              onOpenCharacterStudio(null);
            }}
            onOpenAIRepair={
              onOpenAIRepair
                ? (entry) => {
                    onCloseAssetBrowser();
                    onOpenAIRepair(entry);
                  }
                : undefined
            }
            onClose={() => {
              onSetStampTarget(null);
              onCloseAssetBrowser();
            }}
          />
        </MobileBottomSheet>
      )}
    </>
  );
};
