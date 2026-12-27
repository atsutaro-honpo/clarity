import { describe, expect, it } from 'vitest';
import { ProjectLevelManager } from '../core/ProjectLevelManager';
import { DEFAULT_ENVIRONMENT, type SceneJSON } from '../core/Scene';

function makeScene(bg: string): SceneJSON {
  return {
    version: 2,
    environment: { ...DEFAULT_ENVIRONMENT, backgroundColor: bg },
    entities: [],
  };
}

describe('ProjectLevelManager', () => {
  it('initializes, adds, finds, renames, and saves active levels', () => {
    const mgr = new ProjectLevelManager();
    const initial = mgr.resetWithInitialLevel(makeScene('#111111'), 'Stage 1', 'level_1');
    expect(initial.id).toBe('level_1');
    expect(mgr.getActiveLevelId()).toBe('level_1');

    const added = mgr.addLevel('Forest Stage', { ...DEFAULT_ENVIRONMENT, backgroundColor: '#222222' });
    expect(added.name).toBe('Forest Stage');
    expect(mgr.findLevel('Forest Stage')?.id).toBe(added.id);
    expect(mgr.findLevel(added.id)?.name).toBe('Forest Stage');

    expect(mgr.renameLevel(added.id, 'Deep Forest')).toBe(true);
    expect(mgr.renameLevel(added.id, '   ')).toBe(false);
    expect(mgr.renameLevel('missing', 'Nope')).toBe(false);
    expect(mgr.findLevel('Deep Forest')?.id).toBe(added.id);

    mgr.saveActiveLevel(makeScene('#333333'));
    expect(mgr.findLevel('level_1')?.scene.environment?.backgroundColor).toBe('#333333');
  });

  it('prevents deleting the last level and selects a fallback active level when needed', () => {
    const mgr = new ProjectLevelManager();
    mgr.resetWithInitialLevel(makeScene('#000000'), 'Only', 'level_1');
    expect(mgr.deleteLevel('level_1')).toEqual({ deleted: false });

    const second = mgr.addLevel('Second', DEFAULT_ENVIRONMENT);
    mgr.setActiveLevelId(second.id);
    const delActive = mgr.deleteLevel(second.id);
    expect(delActive).toEqual({ deleted: true, nextActiveId: 'level_1' });
    expect(mgr.getActiveLevelId()).toBe('');
    expect(mgr.getLevels().length).toBe(1);
  });

  it('roundtrips exportProject and loadProject cleanly', () => {
    const mgr = new ProjectLevelManager();
    mgr.resetWithInitialLevel(makeScene('#aaaaaa'), 'Intro', 'lvl_intro');
    const boss = mgr.addLevel('Boss', DEFAULT_ENVIRONMENT, makeScene('#ff0000'));
    mgr.setActiveLevelId(boss.id);

    const exported = mgr.exportProject();
    expect(exported.format).toBe('blocka-project');
    expect(exported.activeLevelId).toBe(boss.id);
    expect(exported.levels.length).toBe(2);

    const restored = new ProjectLevelManager();
    const startId = restored.loadProject(exported);
    expect(startId).toBe(boss.id);
    expect(restored.getLevelSummaries()).toEqual([
      { id: 'lvl_intro', name: 'Intro' },
      { id: boss.id, name: 'Boss' },
    ]);
  });
});
