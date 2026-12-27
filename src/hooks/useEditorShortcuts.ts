import { useEffect, useRef, type MutableRefObject } from 'react';
import {
  VOXEL_HOTBAR_KEY_CODES,
  VOXEL_HOTBAR_PRESETS,
  type GameEngine,
  isEditableTarget,
} from '../engine';

export interface EditorShortcutHandlers {
  onClearStampTarget: () => void;
  onToggleCommandPalette?: () => void;
  onQuickSave?: () => void;
  onNotifyToast?: (message: string) => void;
}

/**
 * エディタ／プレイ中のグローバルキーボードショートカットを管理するフック。
 * - Ctrl/Cmd+K: コマンドパレット開閉
 * - Ctrl/Cmd+S: マイプロジェクトへクイック保存
 * - Ctrl/Cmd+Enter: Play / Stop 切替
 * - Ctrl/Cmd+Z / Y: Undo / Redo
 * - Ctrl/Cmd+C / V: コピー / 貼り付け (Edit)
 * - Ctrl/Cmd+D: 複製 (Edit)
 * - Ctrl/Cmd+G: グループ化 (Edit)
 * - Ctrl/Cmd+A: 全選択 (Edit)
 * - Delete / Backspace: 削除 (Edit)
 * - Escape: スタンプ解除・選択解除 (Edit)
 * - F / W / E / R / Q: フォーカス / 移動 / 回転 / 拡大縮小 / グリッドスナップ切替 (Edit)
 * - 1〜9,0,-,=: ボクセルホットバー切替 (Play)
 */
export function useEditorShortcuts(
  engineRef: MutableRefObject<GameEngine | null>,
  handlers: EditorShortcutHandlers | (() => void)
): void {
  const normalized: EditorShortcutHandlers =
    typeof handlers === 'function' ? { onClearStampTarget: handlers } : handlers;
  const handlersRef = useRef<EditorShortcutHandlers>(normalized);
  handlersRef.current = normalized;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();

      // Ctrl/Cmd+K と Ctrl/Cmd+S は入力欄にフォーカス中でも発火可能
      if (mod && key === 'k' && !event.altKey) {
        event.preventDefault();
        handlersRef.current.onToggleCommandPalette?.();
        return;
      }
      if (mod && key === 's' && !event.altKey) {
        event.preventDefault();
        handlersRef.current.onQuickSave?.();
        return;
      }

      if (
        isEditableTarget(event.target) ||
        isEditableTarget(document.activeElement)
      ) {
        return;
      }

      const engine = engineRef.current;
      if (!engine) return;

      if (mod) {
        if (key === 'enter') {
          event.preventDefault();
          if (engine.getMode() === 'edit') {
            engine.play();
          } else {
            engine.stopPlay();
          }
          return;
        }
        if (key === 'z' && !event.shiftKey) {
          event.preventDefault();
          engine.undo();
        } else if (key === 'y' || (key === 'z' && event.shiftKey)) {
          event.preventDefault();
          engine.redo();
        } else if (engine.getMode() === 'edit') {
          if (key === 'd') {
            if (engine.getSnapshot().selectedEntityIds.length > 0) {
              event.preventDefault();
              engine.duplicateSelectedEntities();
            }
          } else if (key === 'c') {
            const hasTextSelection = Boolean(window.getSelection?.()?.toString().trim());
            if (!hasTextSelection && engine.getSnapshot().selectedEntityIds.length > 0) {
              event.preventDefault();
              const copied = engine.copySelectedEntities();
              if (copied > 0) {
                handlersRef.current.onNotifyToast?.(`📋 ${copied} 件コピーしました`);
              }
            }
          } else if (key === 'v') {
            if (engine.hasClipboardEntities()) {
              event.preventDefault();
              const pasted = engine.pasteEntities();
              if (pasted.length > 0) {
                handlersRef.current.onNotifyToast?.(`📥 ${pasted.length} 件貼り付けました`);
              }
            }
          } else if (key === 'g') {
            if (engine.getSnapshot().selectedEntityIds.length > 1) {
              event.preventDefault();
              engine.groupSelectedEntities();
            }
          } else if (key === 'a') {
            event.preventDefault();
            engine.selectAllEntities();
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
        handlersRef.current.onClearStampTarget();
        engine.selectEntity(null);
      } else if (key === 'f') {
        engine.focusSelectedEntity();
      } else if (key === 'w') {
        engine.setGizmoMode('translate');
      } else if (key === 'e') {
        engine.setGizmoMode('rotate');
      } else if (key === 'r') {
        engine.setGizmoMode('scale');
      } else if (key === 'q') {
        const current = engine.getGridSnap();
        const next = current === null ? 0.5 : current === 0.5 ? 1.0 : null;
        engine.setGridSnap(next);
        handlersRef.current.onNotifyToast?.(
          next === null ? 'グリッドスナップ: OFF' : `グリッドスナップ: ${next}m`
        );
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [engineRef]);
}
