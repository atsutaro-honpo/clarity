import { describe, expect, it } from 'vitest';
import {
  buildArchitectPrompt,
  buildWebAIBuilderPrompt,
  detectGameGenre,
  formatBlueprintForBuilderPrompt,
  formatGenreGoldenGuideMarkdown,
  generateAISpecMarkdown,
  getGenreGoldenGuide,
  parseArchitectBlueprint,
} from '../index';

describe('Track 1: AI Architect 2-stage generation & Phase 1-4 spec integration', () => {
  it('detects all 5 game genres accurately from Japanese and English prompts', () => {
    expect(detectGameGenre('海辺のカートレースゲームを作って')).toBe('racing');
    expect(detectGameGenre('High-speed drift racing circuit')).toBe('racing');
    expect(detectGameGenre('バトロワ風のFPSシューター')).toBe('shooter');
    expect(detectGameGenre('Tactical sniper shooter arena')).toBe('shooter');
    expect(detectGameGenre('マイクラ風の採掘と建築のオープンワールド')).toBe('sandbox_adventure');
    expect(detectGameGenre('Voxel craft survival world')).toBe('sandbox_adventure');
    expect(detectGameGenre('ゼルダ無双風の勇者と魔王ボス戦RPG')).toBe('action_rpg');
    expect(detectGameGenre('Dungeon knight sword boss battle')).toBe('action_rpg');
    expect(detectGameGenre('コインを集める3D箱庭ジャンプゲーム')).toBe('platformer_puzzle');
  });

  it('builds genre golden guides and Architect prompt cleanly', () => {
    const rpgGuide = getGenreGoldenGuide('action_rpg');
    expect(rpgGuide.recommendedVisualPresets).toContain('slash_arc');
    expect(rpgGuide.recommendedVisualPresets).toContain('story_beacon');

    const md = formatGenreGoldenGuideMarkdown('魔王を倒す勇者の剣アクション');
    expect(md).toContain('ジャンル最適化ガイド');
    expect(md).toContain('ctx.show_dialogue');
    expect(md).toContain('ctx.set_result');

    const archPrompt = buildArchitectPrompt('海辺のカートレース');
    expect(archPrompt).toContain('"genre": "racing"');
    expect(archPrompt).toContain('dialogueBeats');
    expect(archPrompt).toContain('achievements');
  });

  it('parses raw and fenced Architect blueprints safely and falls back gracefully on invalid JSON', () => {
    const raw = JSON.stringify({
      titleJa: '蒼き聖剣の伝説',
      genre: 'action_rpg',
      coreLoopJa: '雑魚を倒してボスを討伐する',
      winConditionJa: '魔王を倒す',
      loseConditionJa: 'HPが0になる',
      skyPreset: 'sunset',
      bgmPreset: 'hyrule_field',
      recommendedPresets: ['heroic_knight', 'slash_arc', 'aura_pillar'],
      dialogueBeats: [{ trigger: '開幕', speaker: '姫', line: '王都を守って！' }],
      achievements: [{ id: 'slay_boss', title: '魔王討伐', condition: 'ボス撃破' }],
      entitiesPlan: [{ id: 'hero', role: '主人公', visual: 'characterPreset: heroic_knight' }],
      playtestGoalJa: '移動と攻撃で scriptErrors == 0',
    });

    const parsed = parseArchitectBlueprint(raw, 'platformer_puzzle');
    expect(parsed).not.toBeNull();
    expect(parsed?.titleJa).toBe('蒼き聖剣の伝説');
    expect(parsed?.genre).toBe('action_rpg');
    expect(parsed?.skyPreset).toBe('sunset');
    expect(parsed?.dialogueBeats).toHaveLength(1);
    expect(parsed?.achievements).toHaveLength(1);

    const fenced = '```json\n{"titleJa":"Test Race","genre":"unknown","skyPreset":"invalid"}\n```';
    const parsedFenced = parseArchitectBlueprint(fenced, 'racing');
    expect(parsedFenced?.genre).toBe('racing');
    expect(parsedFenced?.skyPreset).toBe('day');

    expect(parseArchitectBlueprint('no json here')).toBeNull();

    const formatted = formatBlueprintForBuilderPrompt(parsed!);
    expect(formatted).toContain('承認済み設計ブループリント');
    expect(formatted).toContain('蒼き聖剣の伝説');
    expect(formatted).toContain('slay_boss');
  });

  it('documents Phase 1-4 story/rank/VFX APIs in generateAISpecMarkdown and injects guides in buildWebAIBuilderPrompt', () => {
    const fullSpec = generateAISpecMarkdown();
    const compactSpec = generateAISpecMarkdown({ compact: true });
    for (const spec of [fullSpec, compactSpec]) {
      expect(spec).toContain('slash_arc');
      expect(spec).toContain('shockwave_ring');
      expect(spec).toContain('story_beacon');
      expect(spec).toContain('aura_pillar');
      expect(spec).toContain('ctx.show_dialogue');
      expect(spec).toContain('ctx.unlock_achievement');
      expect(spec).toContain('ctx.set_result');
    }

    const bp = parseArchitectBlueprint(
      JSON.stringify({ titleJa: 'スカイカート', genre: 'racing', winConditionJa: '1位でゴール' }),
      'racing'
    );
    const prompt = buildWebAIBuilderPrompt({
      goalJa: '海辺のカートレースゲーム',
      mode: 'new',
      includePacks: ['core'],
      blueprint: bp,
    });
    expect(prompt).toContain('ジャンル最適化ガイド');
    expect(prompt).toContain('承認済み設計ブループリント');
    expect(prompt).toContain('スカイカート');
  });
});
