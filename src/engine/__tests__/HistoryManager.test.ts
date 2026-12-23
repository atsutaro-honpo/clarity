import { describe, expect, it } from 'vitest';
import { HistoryManager } from '../core/HistoryManager';
import type { SceneJSON } from '../core/Scene';

function makeSnapshot(count: number): SceneJSON {
  return {
    version: 2,
    entities: Array.from({ length: count }, (_, i) => ({
      id: `e_${i}`,
      name: `Entity ${i}`,
      tag: 'default',
      transform: {
        x: i,
        y: 0,
        z: 0,
        rotationX: 0,
        rotationY: 0,
        rotationZ: 0,
        scaleX: 1,
        scaleY: 1,
        scaleZ: 1,
        width: 1,
        height: 1,
        depth: 1,
      },
      renderable: { type: 'box3d', color: '#4fc3f7' },
      vx: 0,
      vy: 0,
      vz: 0,
      gravityScale: 0,
      isStatic: false,
      isTrigger: false,
    })),
  };
}

describe('HistoryManager', () => {
  it('supports undo/redo round-trip and clears future stack on new push', () => {
    const history = new HistoryManager(50);
    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(false);

    const s0 = makeSnapshot(0);
    const s1 = makeSnapshot(1);
    const s2 = makeSnapshot(2);

    history.push(s0);
    history.push(s1);
    expect(history.canUndo()).toBe(true);

    const undone1 = history.undo(s2);
    expect(undone1?.entities).toHaveLength(1);
    expect(history.canRedo()).toBe(true);

    const redone = history.redo(undone1!);
    expect(redone?.entities).toHaveLength(2);

    // Undo then push -> future must clear
    const undone2 = history.undo(redone!);
    expect(history.canRedo()).toBe(true);
    history.push(undone2!);
    expect(history.canRedo()).toBe(false);
  });

  it('caps history stack at maxSize (50)', () => {
    const history = new HistoryManager(50);
    for (let i = 0; i < 65; i++) {
      history.push(makeSnapshot(i));
    }

    expect(history.getState().pastCount).toBe(50);
    const latest = history.undo(makeSnapshot(99));
    expect(latest?.entities).toHaveLength(64);
  });
});
