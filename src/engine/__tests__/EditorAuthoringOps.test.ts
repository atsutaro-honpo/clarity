import { describe, expect, it, vi } from 'vitest';
import { GameEngine } from '../core/Engine';
import { SimpleAABBPhysics } from '../physics/SimpleAABBPhysics';
import type { IRenderer } from '../renderer/IRenderer';
import { SandboxGame } from '../../games/SandboxGame';
import { buildEditorCommandPaletteActions } from '../../components/CommandPaletteModal';

function createStubRenderer(): IRenderer {
  return {
    init: () => {},
    render: () => {},
    resize: () => {},
    setCameraMode: () => {},
    getCameraMode: () => '3d',
    setCameraTarget: () => {},
    setCameraPose: () => {},
    getCameraYaw: () => 0,
    setFpsActive: () => {},
    focusOnEntity: () => {},
    shakeCamera: () => {},
    setBloomEnabled: () => {},
    isBloomEnabled: () => true,
    setDebugCollidersVisible: () => {},
    isDebugCollidersVisible: () => false,
    getRenderStats: () => ({ fps: 60, drawCalls: 1, triangles: 2, geometries: 1 }),
    setGizmoMode: () => {},
    getGizmoMode: () => 'translate',
    setSnap: () => {},
    getSnap: () => null,
    attachGizmo: () => {},
    setSelectedEntityId: () => {},
    setSelectedEntityIds: () => {},
    dispose: () => {},
  };
}

function createTestEngine(): GameEngine {
  return new GameEngine({
    container: {} as HTMLElement,
    renderer: createStubRenderer(),
    physics: new SimpleAABBPhysics(),
    game: new SandboxGame(),
    initialCameraMode: '3d',
  });
}

describe('Editor authoring operations (clipboard, hierarchy duplicate, align, distribute, command palette)', () => {
  it('copies and pastes selected hierarchy with new IDs and works across level switches', () => {
    const engine = createTestEngine();
    const parent = engine.addEntity({
      name: 'House',
      tag: 'building',
      transform: { x: 2, y: 1, z: 3, width: 2, height: 2, depth: 2 },
    });
    const child = engine.addEntity({
      name: 'Roof',
      tag: 'building',
      transform: { x: 2, y: 3, z: 3, width: 2.2, height: 1, depth: 2.2 },
    });
    engine.setEntityParent(child.id, parent.id);

    // Selecting only the parent should copy parent + descendant
    engine.selectEntity(parent.id);
    expect(engine.hasClipboardEntities()).toBe(false);
    expect(engine.copySelectedEntities()).toBe(2);
    expect(engine.hasClipboardEntities()).toBe(true);

    // Switch to a fresh level and paste
    const level2 = engine.addLevel('Stage 2');
    engine.switchLevel(level2.id, false);
    const pasted = engine.pasteEntities({ x: 5, y: 0, z: -1 });
    expect(pasted).toHaveLength(2);

    const pastedParent = pasted.find((e) => e.name.startsWith('House'));
    const pastedChild = pasted.find((e) => e.name.startsWith('Roof'));
    expect(pastedParent).toBeDefined();
    expect(pastedChild).toBeDefined();
    expect(pastedParent!.id).not.toBe(parent.id);
    expect(pastedChild!.id).not.toBe(child.id);
    expect(pastedChild!.parentId).toBe(pastedParent!.id);
    expect(pastedParent!.transform.x).toBe(7);
    expect(pastedParent!.transform.z).toBe(2);
    expect(pastedChild!.transform.x).toBe(7);
    expect(pastedChild!.transform.y).toBe(3);

    engine.dispose();
  });

  it('duplicates selected parent-child hierarchy while preserving internal parent link', () => {
    const engine = createTestEngine();
    const parent = engine.addEntity({
      name: 'Tower',
      tag: 'prop',
      transform: { x: 0, y: 1, z: 0 },
    });
    const child = engine.addEntity({
      name: 'Flag',
      tag: 'prop',
      transform: { x: 0, y: 3, z: 0 },
    });
    engine.setEntityParent(child.id, parent.id);

    engine.selectEntities([parent.id, child.id]);
    const copies = engine.duplicateSelectedEntities();
    expect(copies).toHaveLength(2);

    const dupParent = copies.find((e) => e.name === 'Tower (Copy)')!;
    const dupChild = copies.find((e) => e.name === 'Flag (Copy)')!;
    expect(dupChild.parentId).toBe(dupParent.id);
    expect(dupParent.transform.x).toBe(1);
    expect(dupChild.transform.x).toBe(1);

    engine.dispose();
  });

  it('aligns selected entities (and their descendants) along X/Y/Z with single-step Undo', () => {
    const engine = createTestEngine();
    const a = engine.addEntity({ name: 'A', transform: { x: -4, y: 1, z: 0 } });
    const aChild = engine.addEntity({ name: 'A_Child', transform: { x: -3, y: 2, z: 0 } });
    engine.setEntityParent(aChild.id, a.id);
    const b = engine.addEntity({ name: 'B', transform: { x: 6, y: 5, z: 10 } });

    engine.selectEntities([a.id, b.id]);
    expect(engine.alignSelectedEntities('x', 'center')).toBe(2);
    expect(engine.scene.get(a.id)!.transform.x).toBe(1);
    expect(engine.scene.get(b.id)!.transform.x).toBe(1);
    // Child moved by the same delta (+5)
    expect(engine.scene.get(aChild.id)!.transform.x).toBe(2);

    // Single Undo restores all positions
    expect(engine.undo()).toBe(true);
    expect(engine.scene.get(a.id)!.transform.x).toBe(-4);
    expect(engine.scene.get(b.id)!.transform.x).toBe(6);
    expect(engine.scene.get(aChild.id)!.transform.x).toBe(-3);

    // Align max along Y
    engine.selectEntities([a.id, b.id]);
    expect(engine.alignSelectedEntities('y', 'max')).toBe(1);
    expect(engine.scene.get(a.id)!.transform.y).toBe(5);
    expect(engine.scene.get(aChild.id)!.transform.y).toBe(6);

    engine.dispose();
  });

  it('distributes 3+ selected entities evenly along an axis and supports Undo', () => {
    const engine = createTestEngine();
    const e1 = engine.addEntity({ name: 'P1', transform: { x: 0, y: 0, z: 0 } });
    const e2 = engine.addEntity({ name: 'P2', transform: { x: 1, y: 0, z: 0 } });
    const e3 = engine.addEntity({ name: 'P3', transform: { x: 2, y: 0, z: 0 } });
    const e4 = engine.addEntity({ name: 'P4', transform: { x: 12, y: 0, z: 0 } });

    // Less than 3 entities does nothing
    engine.selectEntities([e1.id, e4.id]);
    expect(engine.distributeSelectedEntities('x')).toBe(0);

    // 4 entities distributed across [0..12] => [0, 4, 8, 12]
    engine.selectEntities([e1.id, e2.id, e3.id, e4.id]);
    expect(engine.distributeSelectedEntities('x')).toBe(2);
    expect(engine.scene.get(e1.id)!.transform.x).toBe(0);
    expect(engine.scene.get(e2.id)!.transform.x).toBe(4);
    expect(engine.scene.get(e3.id)!.transform.x).toBe(8);
    expect(engine.scene.get(e4.id)!.transform.x).toBe(12);

    expect(engine.undo()).toBe(true);
    expect(engine.scene.get(e2.id)!.transform.x).toBe(1);
    expect(engine.scene.get(e3.id)!.transform.x).toBe(2);

    engine.dispose();
  });

  it('selects all entities with selectAllEntities()', () => {
    const engine = createTestEngine();
    engine.addEntity({ name: 'One' });
    engine.addEntity({ name: 'Two' });
    const count = engine.selectAllEntities();
    expect(count).toBe(engine.scene.getAll().length);
    expect(engine.getSnapshot().selectedEntityIds.length).toBe(count);
    engine.dispose();
  });

  it('builds CommandPalette actions accurately based on mode, selection, and clipboard state', () => {
    const onUndo = vi.fn();
    const onSpawnPart = vi.fn();
    const actions = buildEditorCommandPaletteActions({
      mode: 'edit',
      canUndo: true,
      canRedo: false,
      selectedCount: 2,
      hasClipboard: false,
      gridSnap: 0.5,
      onTogglePlay: () => {},
      onQuickSave: () => {},
      onUndo,
      onRedo: () => {},
      onCopySelected: () => {},
      onPasteEntities: () => {},
      onDuplicateSelected: () => {},
      onGroupSelected: () => {},
      onSelectAll: () => {},
      onAlignXCenter: () => {},
      onDistributeX: () => {},
      onCycleGridSnap: () => {},
      onSetCameraMode: () => {},
      onOpenSampleGallery: () => {},
      onOpenMyProjects: () => {},
      onOpenCharacterStudio: () => {},
      onOpenObjectStudio: () => {},
      onOpenVfxStudio: () => {},
      onOpenBackgroundStudio: () => {},
      onOpenAIStudio: () => {},
      onSpawnPart,
    });

    const undoAction = actions.find((a) => a.id === 'undo')!;
    const redoAction = actions.find((a) => a.id === 'redo')!;
    const pasteAction = actions.find((a) => a.id === 'paste-entities')!;
    const alignAction = actions.find((a) => a.id === 'align-x-center')!;
    const distributeAction = actions.find((a) => a.id === 'distribute-x')!;
    const spawnBox = actions.find((a) => a.id === 'spawn-box')!;

    expect(undoAction.disabled).toBe(false);
    expect(redoAction.disabled).toBe(true);
    expect(pasteAction.disabled).toBe(true);
    expect(alignAction.disabled).toBe(false);
    expect(distributeAction.disabled).toBe(true);

    undoAction.onExecute();
    spawnBox.onExecute();
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(onSpawnPart).toHaveBeenCalledWith('box');
  });
});
