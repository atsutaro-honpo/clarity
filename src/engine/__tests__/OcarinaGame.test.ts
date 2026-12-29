import { beforeAll, describe, expect, it } from 'vitest';
import { createBlockaOcarinaScene, OCARINA_HERO_SCRIPT } from '../../games/scenes/OcarinaKingdomScene';
import { SoundManager } from '../audio/SoundManager';
import { BehaviorSystem } from '../core/Behaviors';
import { buildCharacterRig, CHARACTER_PRESETS } from '../core/CharacterModel';
import { createEntity } from '../core/Entity';
import type { GameContext, HudState } from '../core/GameContext';
import { InputManager } from '../core/InputManager';
import { Scene } from '../core/Scene';
import { preloadPythonRuntime, validatePythonSyntax } from '../core/ScriptRuntime';
import { ParticleSystem } from '../fx/ParticleSystem';
import { raycastScene } from '../physics/Raycast';
import type { CameraPose } from '../renderer/IRenderer';
import { buildVisualPresetRig, VISUAL_PRESET_CATALOG } from '../renderer/VisualPresetRegistry';

function makeOcarinaTestContext(scene: Scene): {
  ctx: GameContext;
  input: InputManager;
  getHud: () => HudState;
  getLastCameraPose: () => CameraPose | null | undefined;
} {
  const sound = new SoundManager();
  sound.setMuted(true);
  const input = new InputManager();
  let hud: HudState = { phase: 'playing', score: 0, timeLeft: 0, message: '' };
  let lastCameraPose: CameraPose | null | undefined = undefined;

  const ctx: GameContext = {
    scene,
    input,
    particles: new ParticleSystem(),
    sound,
    setHud: (patch) => {
      hud = { ...hud, ...patch };
    },
    getHud: () => ({ ...hud }),
    shakeCamera: () => {},
    setCameraTarget: () => {},
    setCameraMode: () => {},
    setCameraPose: (pose) => {
      lastCameraPose = pose;
    },
    getCameraYaw: () => 0,
    getVariable: (name) => scene.getVariable(name),
    setVariable: (name, value) => scene.setVariable(name, value),
    loadLevel: () => false,
    recordHistory: () => {},
    raycast: (origin, dir, opts) => raycastScene(scene, origin, dir, opts),
  };

  return {
    ctx,
    input,
    getHud: () => ({ ...hud }),
    getLastCameraPose: () => lastCameraPose,
  };
}

describe('Blocka Ocarina (Switch 2 Ocarina of Time-inspired flagship)', () => {
  beforeAll(async () => {
    await preloadPythonRuntime();
  });

  it('registers all 17 custom Ocarina 3D visual presets, hyrule_field BGM, 3-head-tall Hero & Forest Goblin rigs, and recessed river without Z-fighting', () => {
    const expectedPresets = [
      'master_sword_pedestal',
      'temple_of_time',
      'ocarina_chest',
      'navi_fairy',
      'hyrule_rupee',
      'ceramic_pot',
      'heart_container',
      'sacred_torch',
      'gohma_boss',
      'great_deku_tree',
      'kokiri_house',
      'hyrule_castle_gate',
      'gossip_stone',
      'grass_tuft',
      'kokiri_signpost',
      'forest_lantern_arch',
      'z_target_reticle',
    ] as const;

    const catalogIds = new Set(VISUAL_PRESET_CATALOG.map((item) => item.id));
    for (const id of expectedPresets) {
      expect(catalogIds.has(id), `missing Ocarina visual preset ${id}`).toBe(true);
      const entity = createEntity({
        name: id,
        renderable: { type: 'box3d', visualPreset: id },
      });
      const rig = buildVisualPresetRig(entity);
      expect(rig).not.toBeNull();
      expect(rig!.group.children.length).toBeGreaterThan(0);
    }

    expect(CHARACTER_PRESETS.some((p) => p.id === 'time_hero')).toBe(true);
    expect(CHARACTER_PRESETS.some((p) => p.id === 'deku_goblin')).toBe(true);
    const sceneJson = createBlockaOcarinaScene();
    expect(sceneJson.environment?.bgmPreset).toBe('hyrule_field');
    const scene = new Scene();
    scene.fromJSON(sceneJson);

    // 3-head-tall cute Young Link & Forest Goblin enemies
    const hero = scene.get('oca_hero')!;
    expect(hero.renderable.character?.proportions).toBe('chibi');
    expect(hero.renderable.character?.faceStyle).toBe('cute');
    expect(hero.renderable.character?.hatStyle).toBe('hero_cap');
    expect(hero.renderable.character?.accessory).toBe('sword_shield');
    const heroRig = buildCharacterRig(hero.renderable.character);
    expect(heroRig.root.children.length).toBeGreaterThan(0);

    const goblin = scene.get('oca_enemy_1')!;
    expect(goblin.renderable.character?.presetId).toBe('deku_goblin');
    expect(goblin.renderable.character?.proportions).toBe('chibi');
    const goblinRig = buildCharacterRig(goblin.renderable.character);
    expect(goblinRig.root.children.length).toBeGreaterThan(0);

    // Physically split ground + recessed Zora River + non-coplanar Kokiri stepping stones
    const southGround = scene.get('oca_hyrule_ground_south')!;
    const northGround = scene.get('oca_hyrule_ground_north')!;
    const riverBed = scene.get('oca_river_bed')!;
    const riverWater = scene.get('oca_zora_river')!;
    const kokiriMoss = scene.get('oca_kokiri_moss')!;
    const stepStone = scene.get('oca_step_stone_1')!;
    expect(southGround.transform.z - southGround.transform.depth * 0.5).toBeCloseTo(-1.0, 2);
    expect(northGround.transform.z + northGround.transform.depth * 0.5).toBeCloseTo(-7.4, 2);
    expect(riverBed.transform.y + riverBed.transform.height * 0.5).toBeLessThan(riverWater.transform.y);
    expect(riverWater.transform.y).toBeLessThan(0);
    expect(kokiriMoss.transform.z - kokiriMoss.transform.depth * 0.5).toBeGreaterThan(0);
    const mossTop = kokiriMoss.transform.y + kokiriMoss.transform.height * 0.5;
    const stoneTop = stepStone.transform.y + stepStone.transform.height * 0.5;
    expect(stoneTop).toBeGreaterThan(mossTop + 0.02);

    expect(validatePythonSyntax(OCARINA_HERO_SCRIPT).valid).toBe(true);
  });

  it('runs Chest bow unlock, Ocarina Sun Song (day->night) & Song of Time (Door of Time), Master Sword pull, Z-Target Gohma battle, Heart Container clear & Boss Rematch', () => {
    const scene = new Scene();
    scene.fromJSON(createBlockaOcarinaScene());
    const { ctx, input, getHud, getLastCameraPose } = makeOcarinaTestContext(scene);
    const behaviors = new BehaviorSystem();

    const hero = scene.get('oca_hero')!;
    const chest = scene.get('oca_chest_bow')!;
    const door = scene.get('oca_door_of_time')!;
    const pedestal = scene.get('oca_master_pedestal')!;
    const boss = scene.get('oca_boss_gohma')!;
    const heart = scene.get('oca_heart_container')!;
    const nightRupee = scene.get('oca_night_rupee_1')!;

    hero.grounded = true;
    behaviors.update(ctx, 1 / 60, []);
    input.endFrame();
    expect(getLastCameraPose()).not.toBeNull();
    expect(nightRupee.renderable.visible).toBe(false);
    expect(String(scene.getVariable('oca_trail'))).toContain('王家の宝箱');

    // 0. Cut Kokiri grass tuft & strike Sheikah Gossip Stone with sword!
    const grass = scene.get('oca_grass_1')!;
    hero.transform.x = grass.transform.x;
    hero.transform.z = grass.transform.z + 1.2;
    hero.transform.rotationY = Math.PI;
    input.setVirtualKey('KeyE', true);
    behaviors.update(ctx, 1 / 60, []);
    input.setVirtualKey('KeyE', false);
    input.endFrame();
    expect(grass.renderable.visible).toBe(false);
    expect(Number(scene.getVariable('rupees'))).toBeGreaterThanOrEqual(1);

    for (let wait = 0; wait < 15; wait++) {
      behaviors.update(ctx, 1 / 60, []);
      input.endFrame();
    }
    const gossip = scene.get('oca_gossip_1')!;
    hero.transform.x = gossip.transform.x;
    hero.transform.z = gossip.transform.z + 1.4;
    hero.transform.rotationY = Math.PI;
    input.setVirtualKey('KeyE', true);
    behaviors.update(ctx, 1 / 60, []);
    input.setVirtualKey('KeyE', false);
    input.endFrame();
    expect(String(scene.getVariable('oca_tip'))).toContain('シーカーストーン');

    // 1. Open Kokiri Forest Royal Treasure Chest -> unlocks Fairy Bow + 20 Rupees
    hero.transform.x = chest.transform.x;
    hero.transform.z = chest.transform.z + 1.5;
    input.setVirtualKey('KeyE', true);
    behaviors.update(ctx, 1 / 60, []);
    input.setVirtualKey('KeyE', false);
    input.endFrame();
    expect(Number(scene.getVariable('rupees'))).toBeGreaterThanOrEqual(21);
    expect(String(scene.getVariable('oca_trail'))).toContain('時の神殿');

    // 2. Ocarina Mode (O) -> Sun's Song (Z) -> real-time sky switch to 'night' & reveals night rupee!
    input.setVirtualKey('KeyO', true);
    behaviors.update(ctx, 1 / 60, []);
    input.setVirtualKey('KeyO', false);
    input.endFrame();
    input.setVirtualKey('KeyZ', true);
    behaviors.update(ctx, 1 / 60, []);
    input.setVirtualKey('KeyZ', false);
    input.endFrame();
    expect(scene.getEnvironment().skyPreset).toBe('night');
    expect(nightRupee.renderable.visible).toBe(true);

    // 3. Ocarina Mode (O) -> Song of Time (X) -> opens Door of Time!
    expect(door.renderable.visible).toBe(true);
    input.setVirtualKey('KeyO', true);
    behaviors.update(ctx, 1 / 60, []);
    input.setVirtualKey('KeyO', false);
    input.endFrame();
    input.setVirtualKey('KeyX', true);
    behaviors.update(ctx, 1 / 60, []);
    input.setVirtualKey('KeyX', false);
    input.endFrame();
    expect(door.renderable.visible).toBe(false);

    // Advance past Door of Time cutscene (2.0s)
    for (let i = 0; i < 130; i++) {
      behaviors.update(ctx, 1 / 60, []);
      input.endFrame();
    }

    // 4. Pull Master Sword at Pedestal of Time!
    hero.transform.x = pedestal.transform.x;
    hero.transform.z = pedestal.transform.z + 2.0;
    input.setVirtualKey('KeyE', true);
    behaviors.update(ctx, 1 / 60, []);
    input.setVirtualKey('KeyE', false);
    input.endFrame();
    expect(String(scene.getVariable('oca_weapon'))).toContain('マスターソード');

    // Advance past Master Sword cutscene (2.5s)
    for (let i = 0; i < 160; i++) {
      behaviors.update(ctx, 1 / 60, []);
      input.endFrame();
    }

    // 5. Z-Target Gohma (activates spinning 3D crimson-gold reticle!), shoot Fairy Bow (F) to stun eye, and defeat her!
    const reticle = scene.get('oca_lock_reticle')!;
    expect(reticle.renderable.visible).toBe(false);
    hero.transform.x = boss.transform.x;
    hero.transform.z = boss.transform.z + 3.2;
    hero.transform.rotationY = Math.PI; // face -Z toward boss
    input.setVirtualKey('Tab', true);
    behaviors.update(ctx, 1 / 60, []);
    input.setVirtualKey('Tab', false);
    input.endFrame();
    expect(reticle.renderable.visible).toBe(true);

    // Shoot bow to stun Gohma
    input.setVirtualKey('KeyF', true);
    behaviors.update(ctx, 1 / 60, []);
    input.setVirtualKey('KeyF', false);
    input.endFrame();
    for (let i = 0; i < 8; i++) {
      behaviors.update(ctx, 1 / 60, []);
      input.endFrame();
    }
    expect(Number(scene.getVariable('boss_hp'))).toBeLessThan(100);

    // Master Sword combo slashes until Gohma is defeated
    for (let swing = 0; swing < 8; swing++) {
      hero.transform.x = boss.transform.x;
      hero.transform.z = boss.transform.z + 2.8;
      hero.transform.rotationY = Math.PI;
      input.setVirtualKey('KeyE', true);
      behaviors.update(ctx, 1 / 60, []);
      input.setVirtualKey('KeyE', false);
      input.endFrame();
      for (let wait = 0; wait < 15; wait++) {
        behaviors.update(ctx, 1 / 60, []);
        input.endFrame();
      }
      if (Number(scene.getVariable('boss_hp')) <= 0) break;
    }

    expect(Number(scene.getVariable('boss_hp'))).toBe(0);
    expect(boss.renderable.visible).toBe(false);
    expect(heart.renderable.visible).toBe(true);
    expect(scene.getEnvironment().skyPreset).toBe('day');

    // 6. Collect Heart Container -> Stage Clear!
    hero.transform.x = heart.transform.x;
    hero.transform.z = heart.transform.z;
    behaviors.update(ctx, 1 / 60, []);
    input.endFrame();
    expect(getHud().phase).toBe('clear');
    expect(getHud().message).toContain('HERO OF TIME CLEAR');
    // Phase 2: 物語通信・VFX プリセット・リザルトランク永続ペイロード確認
    expect(String(scene.getVariable('clarity_game_id'))).toBe('blocka-ocarina');
    expect(String(scene.getVariable('clarity_result') ?? '')).toContain('"rank"');
    const parsedDlg = JSON.parse(String(scene.getVariable('clarity_dialogue') ?? '{}')) as {
      lines?: Array<{ speaker?: string }>;
    };
    expect(parsedDlg.lines?.[0]?.speaker).toBe('ナビィ');
    expect(scene.get('oca_slash_fx')?.renderable.visualPreset).toBe('slash_arc');
    expect(scene.get('oca_master_aura')?.renderable.visualPreset).toBe('aura_pillar');
    expect(scene.get('oca_objective_beacon')?.renderable.visualPreset).toBe('story_beacon');

    // 7. Switch 2 万魔殿 (Boss Rematch via KeyM) restores Boss & playing state!
    input.setVirtualKey('KeyM', true);
    behaviors.update(ctx, 1 / 60, []);
    input.setVirtualKey('KeyM', false);
    input.endFrame();
    expect(getHud().phase).toBe('playing');
    expect(boss.renderable.visible).toBe(true);
    expect(Number(scene.getVariable('boss_hp'))).toBe(100);
  });
});
