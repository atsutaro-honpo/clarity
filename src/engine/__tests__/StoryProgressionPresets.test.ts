import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { SoundManager } from '../audio/SoundManager';
import { BehaviorSystem } from '../core/Behaviors';
import { buildAnimeCharacterRig } from '../core/AnimeCharacterBuilder';
import {
  animateCharacterRig,
  buildCharacterRig,
  DEFAULT_CHARACTER_APPEARANCE,
  disposeCharacterRig,
  type CharacterAccessoryStyle,
  type CharacterFaceStyle,
} from '../core/CharacterModel';
import { createEntity, type VisualPresetId } from '../core/Entity';
import type { GameContext, HudState } from '../core/GameContext';
import {
  ACHIEVEMENT_TOAST_VAR_KEY,
  buildAchievementToastPayload,
  buildDialoguePayload,
  buildResultPayload,
  compareGameRank,
  computeGameRank,
  DIALOGUE_VAR_KEY,
  parseAchievementToast,
  parseDialogueState,
  parseResultPayload,
  RESULT_VAR_KEY,
} from '../core/gameFoundation';
import { InputManager } from '../core/InputManager';
import { Scene } from '../core/Scene';
import { preloadPythonRuntime } from '../core/ScriptRuntime';
import { ParticleSystem } from '../fx/ParticleSystem';
import {
  animateVisualPresetRig,
  buildVisualPresetRig,
  disposeVisualPresetRig,
  isVisualPresetId,
} from '../renderer/VisualPresetRegistry';
import {
  getGameProgress,
  recordGameResult,
  resetGameProgress,
  unlockGameAchievement,
} from '../../utils/gameProgress';

function makeMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function makeTestContext(scene: Scene): GameContext {
  let hud: HudState = { phase: 'playing', score: 0, timeLeft: 0, message: '' };
  return {
    scene,
    input: new InputManager(),
    particles: new ParticleSystem(),
    sound: new SoundManager(),
    setHud: (partial) => {
      hud = { ...hud, ...partial };
    },
    getHud: () => hud,
    shakeCamera: () => {},
    setCameraTarget: () => {},
    setCameraMode: () => {},
    getCameraYaw: () => 0,
    getVariable: (name) => scene.getVariable(name),
    setVariable: (name, value) => scene.setVariable(name, value),
    loadLevel: () => false,
    recordHistory: () => {},
  };
}

describe('Phase 1 shared foundation: Dialogue, Progress/Rank, Character parts, VFX presets', () => {
  beforeAll(async () => {
    await preloadPythonRuntime();
  });

  beforeEach(() => {
    const storage = makeMemoryStorage();
    vi.stubGlobal('window', { localStorage: storage });
    resetGameProgress();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('builds and parses modal/comms dialogue payloads and result/achievement payloads safely', () => {
    const rawDlg = buildDialoguePayload(
      [
        { speaker: 'ナビィ', text: '気をつけて！', portrait: '🧚', mood: 'surprised', accentColor: '#38bdf8' },
        { speaker: '勇者', text: 'わかった。', portrait: '🧝', mood: 'determined', side: 'right', duration: 3 },
      ],
      { id: 'intro_1', mode: 'comms' }
    );
    const parsed = parseDialogueState(rawDlg);
    expect(parsed).not.toBeNull();
    expect(parsed?.id).toBe('intro_1');
    expect(parsed?.mode).toBe('comms');
    expect(parsed?.lines).toHaveLength(2);
    expect(parsed?.lines[1].side).toBe('right');
    expect(parseDialogueState('invalid json')).toBeNull();

    expect(computeGameRank(1200)).toBe('S');
    expect(computeGameRank(800)).toBe('A');
    expect(computeGameRank(450)).toBe('B');
    expect(computeGameRank(100)).toBe('C');
    expect(compareGameRank('S', 'A')).toBeGreaterThan(0);

    const rawRes = buildResultPayload({
      gameId: 'blocka-warriors',
      outcome: 'clear',
      score: 1400,
      timeSeconds: 95.4,
      stats: [{ label: 'KO', value: 420 }],
      achievements: [{ id: 'ko_300', title: '三百人斬り', description: '300 KO達成', icon: '⚔️' }],
      unlockedReward: '黄金マント',
    });
    const res = parseResultPayload(rawRes);
    expect(res?.rank).toBe('S');
    expect(res?.stats?.[0].label).toBe('KO');
    expect(res?.unlockedReward).toBe('黄金マント');

    const toastRaw = buildAchievementToastPayload(
      { id: 'first_win', title: '初勝利', description: '最初のステージをクリア', icon: '🏆' },
      'blocka-kart'
    );
    const toast = parseAchievementToast(toastRaw);
    expect(toast?.id).toBe('first_win');
    expect(toast?.gameId).toBe('blocka-kart');
  });

  it('persists best score, rank, time, achievements, and unlocks in localStorage', () => {
    const first = recordGameResult({
      gameId: 'blocka-ocarina',
      outcome: 'clear',
      score: 820,
      timeSeconds: 120.5,
      rank: 'A',
      achievements: [{ id: 'master_sword', title: 'マスターソード', description: '聖剣を抜いた', icon: '🗡️' }],
      unlockedReward: '万魔殿モード',
    });
    expect(first.record.clearCount).toBe(1);
    expect(first.record.bestRank).toBe('A');
    expect(first.newlyUnlockedAchievements).toHaveLength(1);
    expect(first.newlyUnlockedReward).toBe('万魔殿モード');

    const second = recordGameResult({
      gameId: 'blocka-ocarina',
      outcome: 'clear',
      score: 1350,
      timeSeconds: 98.2,
      rank: 'S',
      achievements: [{ id: 'master_sword', title: 'マスターソード', description: '聖剣を抜いた', icon: '🗡️' }],
      unlockedReward: '万魔殿モード',
    });
    expect(second.isNewBestScore).toBe(true);
    expect(second.isNewBestTime).toBe(true);
    expect(second.isNewBestRank).toBe(true);
    expect(second.newlyUnlockedAchievements).toHaveLength(0);
    expect(second.newlyUnlockedReward).toBeNull();
    expect(second.record.clearCount).toBe(2);

    const midGame = unlockGameAchievement('blocka-ocarina', {
      id: 'no_damage',
      title: 'ノーダメージ',
      description: '無傷でクリア',
      icon: '🛡️',
    });
    expect(midGame.unlocked).toBe(true);
    const persisted = getGameProgress('blocka-ocarina');
    expect(Object.keys(persisted?.achievements ?? {})).toEqual(['master_sword', 'no_damage']);
  });

  it('exposes show_dialogue, clear_dialogue, set_result, and unlock_achievement in Python scripts', () => {
    const scene = new Scene();
    const ctx = makeTestContext(scene);
    const behaviors = new BehaviorSystem();

    const ctrl = createEntity({
      name: 'StoryCtrl',
      tag: 'controller',
      components: {
        script: {
          enabled: true,
          language: 'python',
          code: `
def on_start(self, ctx, state):
    ctx.show_dialogue([
        {"speaker": "姫", "text": "王都を守ってください！", "portrait": "👑", "mood": "determined"}
    ], mode="comms", dialogue_id="war_intro")
    ctx.unlock_achievement({"id": "outpost_1", "title": "砦制圧", "description": "初制圧", "icon": "🚩"}, "blocka-warriors")
    ctx.set_result({"gameId": "blocka-warriors", "outcome": "clear", "score": 1500, "rank": "S"})
`,
        },
      },
    });
    scene.add(ctrl);
    behaviors.update(ctx, 1 / 60, []);

    expect(ctrl.components.script.lastError).toBeUndefined();
    const dlg = parseDialogueState(ctx.getVariable(DIALOGUE_VAR_KEY));
    expect(dlg?.id).toBe('war_intro');
    expect(dlg?.mode).toBe('comms');
    expect(dlg?.lines[0].speaker).toBe('姫');

    const toast = parseAchievementToast(ctx.getVariable(ACHIEVEMENT_TOAST_VAR_KEY));
    expect(toast?.id).toBe('outpost_1');
    expect(toast?.timestamp).toBeGreaterThan(0);

    const result = parseResultPayload(ctx.getVariable(RESULT_VAR_KEY));
    expect(result?.rank).toBe('S');
    expect(result?.score).toBe(1500);
  });

  it('builds and animates new expressions, 2-segment capes, royal scarf, and hero_cape_sword across character builders', () => {
    const newFaces: CharacterFaceStyle[] = ['surprised', 'angry', 'sad'];
    const newAccessories: CharacterAccessoryStyle[] = ['cape', 'hero_cape_sword', 'royal_scarf'];

    for (const faceStyle of newFaces) {
      for (const accessory of newAccessories) {
        const app = { ...DEFAULT_CHARACTER_APPEARANCE, faceStyle, accessory };
        const rig = buildCharacterRig(app, 1.8, { entityId: `c_${faceStyle}_${accessory}` });
        expect(rig.capePivot).toBeDefined();
        expect(rig.capeLowerPivot).toBeDefined();
        animateCharacterRig(rig, 0.8, 9.0, 0, true, 'run');
        expect(rig.capePivot!.rotation.x).toBeGreaterThan(0.4);
        expect(Math.abs(rig.capeLowerPivot!.rotation.x)).toBeGreaterThan(0.01);
        disposeCharacterRig(rig);

        const animeRig = buildAnimeCharacterRig(
          { ...app, proportions: 'anime' },
          1.8,
          { entityId: `a_${faceStyle}_${accessory}` }
        );
        expect(animeRig.capePivot).toBeDefined();
        animateCharacterRig(animeRig, 0.8, 9.0, 0, true, 'run');
        disposeCharacterRig(animeRig);
      }
    }
  });

  it('builds, animates, and disposes action/story VFX visual presets cleanly', () => {
    const vfxPresets: VisualPresetId[] = [
      'slash_arc',
      'shockwave_ring',
      'story_beacon',
      'aura_pillar',
    ];
    for (const preset of vfxPresets) {
      expect(isVisualPresetId(preset)).toBe(true);
      const ent = createEntity({
        name: `Vfx_${preset}`,
        tag: 'vfx',
        transform: { x: 0, y: 1, z: 0, width: 3.2, height: 5.0, depth: 3.2 },
        renderable: {
          type: 'box3d',
          color: '#38bdf8',
          visualPreset: preset,
          visualAccent: '#facc15',
        },
        isStatic: true,
        isTrigger: true,
      });
      const rig = buildVisualPresetRig(ent);
      expect(rig).not.toBeNull();
      expect(() => animateVisualPresetRig(rig!, ent, 1.2, 1 / 60)).not.toThrow();
      expect(() => disposeVisualPresetRig(rig!)).not.toThrow();
    }
  });
});
