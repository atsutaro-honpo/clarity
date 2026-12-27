import { describe, expect, it } from 'vitest';
import { createKartGrandPrixScene } from '../../games/KartSampleGame';
import { createMiniBattleRoyaleScene } from '../../games/scenes/BattleRoyaleScene';
import { createNativeBlockaCraftScene } from '../../games/scenes/BlockaCraftScene';
import { createOpenWorldHighlandsQuestScene } from '../../games/scenes/OpenWorldQuestScene';
import type { StorageLike } from '../../utils/autosave';
import {
  MY_PROJECTS_STORAGE_KEY,
  deleteMyProject,
  duplicateMyProject,
  listMyProjects,
  renameMyProject,
  saveMyProject,
} from '../../utils/myProjects';
import {
  BGM_PRESET_IDS,
  BGM_PRESET_OPTIONS,
  SoundManager,
  validateSceneJSON,
} from '../index';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe('My Projects multi-slot storage', () => {
  it('saves, lists newest first, overwrites preserving savedAt, renames, duplicates, and deletes', async () => {
    const storage = createMemoryStorage();

    expect(await listMyProjects(storage)).toEqual([]);

    const first = await saveMyProject(
      {
        name: '  初号ワールド  ',
        projectJson: '{"version":2,"name":"first"}',
        entityCount: 12,
        sourceTutorialId: 'native-blockacraft',
        thumbnailDataUrl: 'data:image/jpeg;base64,AAA',
      },
      storage
    );
    expect(first.name).toBe('初号ワールド');

    const second = await saveMyProject(
      {
        name: 'カート改造版',
        projectJson: '{"version":2,"name":"second"}',
        entityCount: 42,
        sourceTutorialId: 'kart-grand-prix',
        thumbnailDataUrl: null,
      },
      storage
    );

    const listed1 = await listMyProjects(storage);
    expect(listed1.map((p) => p.id)).toEqual([second.id, first.id]);

    const overwritten = await saveMyProject(
      {
        id: first.id,
        name: '初号ワールド v2',
        projectJson: '{"version":2,"name":"first-v2"}',
        entityCount: 25,
        sourceTutorialId: 'native-blockacraft',
        thumbnailDataUrl: 'data:image/jpeg;base64,BBB',
      },
      storage
    );
    expect(overwritten.id).toBe(first.id);
    expect(overwritten.savedAt).toBe(first.savedAt);
    expect(overwritten.updatedAt).toBeGreaterThanOrEqual(first.updatedAt);
    expect(overwritten.entityCount).toBe(25);
    expect(overwritten.thumbnailDataUrl).toBe('data:image/jpeg;base64,BBB');

    const renamed = await renameMyProject(second.id, '超速カート改造版', storage);
    expect(renamed?.name).toBe('超速カート改造版');

    const copy = await duplicateMyProject(first.id, storage);
    expect(copy).not.toBeNull();
    expect(copy!.id).not.toBe(first.id);
    expect(copy!.name).toBe('初号ワールド v2 (コピー)');
    expect(copy!.projectJson).toBe(overwritten.projectJson);

    expect(await deleteMyProject(second.id, storage)).toBe(true);
    expect(await deleteMyProject('nonexistent', storage)).toBe(false);

    const listedFinal = await listMyProjects(storage);
    expect(listedFinal.length).toBe(2);
    expect(listedFinal.some((p) => p.id === second.id)).toBe(false);
  });

  it('recovers gracefully from corrupt storage JSON', async () => {
    const storage = createMemoryStorage();
    storage.setItem(MY_PROJECTS_STORAGE_KEY, '{not-valid-json');
    expect(await listMyProjects(storage)).toEqual([]);
  });
});

describe('Per-sample procedural BGM presets', () => {
  it('supports starting and stopping every BGM preset without errors', () => {
    expect(BGM_PRESET_OPTIONS.length).toBeGreaterThanOrEqual(8);
    expect(BGM_PRESET_IDS).toContain('craft');
    expect(BGM_PRESET_IDS).toContain('royale');
    expect(BGM_PRESET_IDS).toContain('kart');
    expect(BGM_PRESET_IDS).toContain('highlands');

    const sound = new SoundManager();
    sound.setMuted(true);
    for (const preset of BGM_PRESET_IDS) {
      expect(() => sound.startBgm(preset)).not.toThrow();
      expect(sound.getBgmPreset()).toBe(preset);
      sound.stopBgm();
      expect(sound.getBgmPreset()).toBe('none');
    }
  });

  it('validates all BGM presets in sceneSchema', () => {
    for (const preset of BGM_PRESET_IDS) {
      const res = validateSceneJSON({
        version: 2,
        environment: {
          backgroundColor: '#000000',
          bgmPreset: preset,
        },
        entities: [],
      });
      expect(res.valid, `${preset}: ${JSON.stringify(res.errors)}`).toBe(true);
    }
  });

  it('assigns tailored BGM presets to all 4 flagship samples', () => {
    expect(createNativeBlockaCraftScene().environment?.bgmPreset).toBe('craft');
    expect(createMiniBattleRoyaleScene().environment?.bgmPreset).toBe('royale');
    expect(createKartGrandPrixScene().environment?.bgmPreset).toBe('kart');
    expect(createOpenWorldHighlandsQuestScene().environment?.bgmPreset).toBe('highlands');
  });
});
