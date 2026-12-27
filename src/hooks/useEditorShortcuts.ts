import { useEffect, useRef, type MutableRefObject } from 'react';
import {
  VOXEL_HOTBAR_KEY_CODES,
  VOXEL_HOTBAR_PRESETS,
  type GameEngine,
  isEditableTarget,
} from '../engine';

/**
 * エディタ／プレイ中のグローバルキーボードショートカットを管理するフック。
 * - Ctrl/Cmd+Z/Y: Undo / Redo
 * - Ctrl/Cmd+D: 複製 (Edit)
 * - Delete/Backspace: 削除 (Edit)
 * - Escape: スタンプ解除・選択解除 (Edit)
 * - F / W / E / R: フォーカス / 移動 / 回転 / 拡大縮小 (Edit)
 * - 1〜9,0,-,=: ボクセルホットバー切替 (Play)
 */
export function useEditorShortcuts(
  engineRef: MutableRefObject<GameEngine | null>,
  onClearStampTarget: () => void
): void {
  const clearStampRef = useRef(onClearStampTarget);
  clearStampRef.current = onClearStampTarget;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (
        isEditableTarget(event.target) ||
        isEditableTarget(document.activeElement)
      ) {
        return;
      }

      const engine = engineRef.current;
      if (!engine) return;

      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();

      if (mod) {
        if (key === 'z' && !event.shiftKey) {
          event.preventDefault();
          engine.undo();
        } else if (key === 'y' || (key === 'z' && event.shiftKey)) {
          event.preventDefault();
          engine.redo();
        } else if (key === 'd' && engine.getMode() === 'edit') {
          if (engine.getSnapshot().selectedEntityIds.length > 0) {
            event.preventDefault();
            engine.duplicateSelectedEntities();
          }
        }
        return;
      }

      if (engine.getMode() !== 'edit') {
        const idx = VOXEL_HOTBAR_KEY_CODES.indexOf(event.code);
        if (idx >= 0 && idx < VOXEL_HOTBAR_PRESETS.length) {
          engine.setActiveVoxelBlock(VOXEL_HOTBAR_PRESETS[idx]);
        }
        return;
      }

      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (engine.getSnapshot().selectedEntityIds.length > 0) {
          event.preventDefault();
          engine.removeSelectedEntities();
        }
      } else if (event.key === 'Escape') {
        clearStampRef.current();
        engine.selectEntity(null);
      } else if (key === 'f') {
        engine.focusSelectedEntity();
      } else if (key === 'w') {
        engine.setGizmoMode('translate');
      } else if (key === 'e') {
        engine.setGizmoMode('rotate');
      } else if (key === 'r') {
        engine.setGizmoMode('scale');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [engineRef]);
}
