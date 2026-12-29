import type { SkyPreset } from './Scene';

export type AIGameGenre =
  | 'action_rpg'
  | 'racing'
  | 'sandbox_adventure'
  | 'shooter'
  | 'platformer_puzzle';

export interface GenreGoldenGuide {
  genre: AIGameGenre;
  labelJa: string;
  skyPreset: SkyPreset;
  bgmPreset: string;
  recommendedCharacters: readonly string[];
  recommendedVisualPresets: readonly string[];
  directivesJa: readonly string[];
  playtestHintJa: string;
}

export interface AIGameBlueprint {
  titleJa: string;
  genre: AIGameGenre;
  coreLoopJa: string;
  winConditionJa: string;
  loseConditionJa: string;
  skyPreset: SkyPreset;
  bgmPreset: string;
  recommendedPresets: string[];
  dialogueBeats: Array<{ trigger: string; speaker: string; line: string }>;
  achievements: Array<{ id: string; title: string; condition: string }>;
  entitiesPlan: Array<{ id: string; role: string; visual: string }>;
  playtestGoalJa: string;
}

const VALID_GENRES = new Set<AIGameGenre>([
  'action_rpg',
  'racing',
  'sandbox_adventure',
  'shooter',
  'platformer_puzzle',
]);

const VALID_SKIES = new Set<SkyPreset>(['none', 'morning', 'day', 'sunset', 'night']);

const GENRE_GUIDES: Readonly<Record<AIGameGenre, GenreGoldenGuide>> = {
  action_rpg: {
    genre: 'action_rpg',
    labelJa: '3D アクション RPG / 討伐',
    skyPreset: 'day',
    bgmPreset: 'hyrule_field',
    recommendedCharacters: ['time_hero', 'heroic_knight', 'deku_goblin', 'skeleton_king'],
    recommendedVisualPresets: [
      'slash_arc',
      'shockwave_ring',
      'story_beacon',
      'aura_pillar',
      'treasure_chest',
      'sacred_torch',
      'stylized_pine',
    ],
    directivesJa: [
      '主人公は characterPreset（例: "heroic_knight" や "time_hero"）＋ accessory: "hero_cape_sword" で立体感と剣盾・2段揺れマントを持たせる。',
      '攻撃演出に visualPreset: "slash_arc"（剣閃）や "shockwave_ring"（強攻撃/必殺技）、目的地やボスには "story_beacon" / "aura_pillar" を活用する。',
      '開幕・中盤イベント・ボス戦に ctx.show_dialogue(..., mode="comms") のライブ会話通信を入れ、クリア時は ctx.set_result(...) で S/A/B/C ランクと実績を保存する。',
      '地形は terrain3d（flatCenterRadius >= 16）または段差＋川（tag: "water"）＋木・岩で奥行きを出す。',
    ],
    playtestHintJa: 'WASD 移動＋攻撃キーでプレイヤー移動と scriptErrors == 0 を検証する playtestPlan を含める。',
  },
  racing: {
    genre: 'racing',
    labelJa: '3D レース / カート',
    skyPreset: 'day',
    bgmPreset: 'kart',
    recommendedCharacters: ['racer', 'hero'],
    recommendedVisualPresets: [
      'racing_kart',
      'checkered_arch',
      'checkered_line',
      'boost_chevron',
      'jump_ramp',
      'rainbow_itembox',
      'palm_tree',
      'aura_pillar',
    ],
    directivesJa: [
      '道路は splineRoad3d（roadWidth >= 18, closed: true）で連続サーキットを構築し、スタートに checkered_arch / checkered_line、コース上に boost_chevron / rainbow_itembox を配置する。',
      'プレイヤーとライバルは visualPreset: "racing_kart"、コース沿いに palm_tree / coastal_villa / sailboat を配置して疾走感と景色を両立する。',
      '開幕実況とファイナルラップで ctx.show_dialogue(..., mode="comms")、ゴール時は ctx.set_result(...) で順位ランクとタイムを記録する。',
    ],
    playtestHintJa: 'KeyW 前進入力でカートがコース上を前進し、scriptErrors == 0 であることを検証する。',
  },
  sandbox_adventure: {
    genre: 'sandbox_adventure',
    labelJa: 'オープンワールド / 探索クラフト',
    skyPreset: 'day',
    bgmPreset: 'craft',
    recommendedCharacters: ['hero', 'mage', 'skeleton', 'sheep_white'],
    recommendedVisualPresets: [
      'story_beacon',
      'aura_pillar',
      'crystal_cluster',
      'treasure_chest',
      'stylized_pine',
      'kokiri_house',
    ],
    directivesJa: [
      '拠点（村/町）に案内 NPC（characterPreset + accessory: "royal_scarf"）を配置し、開幕に ctx.show_dialogue(..., mode="comms") でクエストを提示する。',
      '目的地やダンジョンには visualPreset: "story_beacon" を立てて迷子を防ぎ、エリア突入時に skyPreset を sunset/night へ変化させると物語性が高まる。',
      '収集・討伐のマイルストーンごとに ctx.unlock_achievement(...) を発火し、達成時に ctx.set_result(...) でランク評価を出す。',
    ],
    playtestHintJa: '移動・ジャンプで地面に落下せず安定歩行できること、scriptErrors == 0 を検証する。',
  },
  shooter: {
    genre: 'shooter',
    labelJa: '3D シューター / バトロワ',
    skyPreset: 'day',
    bgmPreset: 'royale',
    recommendedCharacters: ['robot', 'heroic_knight', 'racer'],
    recommendedVisualPresets: [
      'supply_drop',
      'slurp_barrel',
      'treasure_chest',
      'clock_tower',
      'story_beacon',
      'shockwave_ring',
    ],
    directivesJa: [
      '射撃は ctx.get_camera_aim_ray() + ctx.raycast(...) と apply_damage(...)、ヒット時のパーティクル＆効果音＆シェイクを組み合わせて手応えを出す。',
      '遮蔽物（建物・木箱・高台）と回復アイテム（slurp_barrel 等）をバランスよく配置し、中央ランドマークに story_beacon を立てる。',
      '開幕ブリーフィング・最終戦通信に ctx.show_dialogue(..., mode="comms")、全滅勝利時に ctx.set_result(...) で撃破数・残HPランクを保存する。',
    ],
    playtestHintJa: '移動と射撃キーでエラーなく動作し、scriptErrors == 0 であることを検証する。',
  },
  platformer_puzzle: {
    genre: 'platformer_puzzle',
    labelJa: '3D 箱庭アクション / パズル',
    skyPreset: 'day',
    bgmPreset: 'adventure',
    recommendedCharacters: ['odyssey_plumber', 'cat', 'hero'],
    recommendedVisualPresets: [
      'power_moon',
      'question_block',
      'warp_pipe',
      'gold_coin',
      'purple_coin',
      'story_beacon',
      'shockwave_ring',
    ],
    directivesJa: [
      '足場・ジャンプ台・動く足場（patrol）・収集アイテム（power_moon / gold_coin）を視認性の良い段差（高さ差 1.5〜2.8m 以内）で繋げる。',
      '目標ゴールや最後の宝には visualPreset: "story_beacon" / "aura_pillar" を点灯させ、遠くからでもゴールが一目でわかる構図にする。',
      '開幕ヒントに ctx.show_dialogue(..., mode="comms")、収集達成やクリア時に ctx.unlock_achievement(...) と ctx.set_result(...) で S/A/B/C ランク評価を出す。',
    ],
    playtestHintJa: 'KeyW + Space ジャンプで安定移動し落下死しないこと、scriptErrors == 0 を検証する。',
  },
};

export function detectGameGenre(goalJa: string): AIGameGenre {
  const g = (goalJa || '').toLowerCase();
  if (/レース|カート|サーキット|ドリフト|車|バイク|race|kart|racing|circuit/.test(g)) {
    return 'racing';
  }
  if (/シュータ|バトロワ|銃|fps|狙撃|弾|ビーム|shooter|royale|gun|sniper/.test(g)) {
    return 'shooter';
  }
  if (/マイクラ|ボクセル|クラフト|採掘|建築|サバイバル|オープンワールド|voxel|craft|minecraft|open.?world/.test(g)) {
    return 'sandbox_adventure';
  }
  if (/無双|rpg|勇者|剣|魔王|ボス|ダンジョン|討伐|ゼルダ|ドラゴン|モンスター|騎士|sword|boss|dungeon|warrior|zelda/.test(g)) {
    return 'action_rpg';
  }
  return 'platformer_puzzle';
}

export function getGenreGoldenGuide(genre: AIGameGenre): GenreGoldenGuide {
  return GENRE_GUIDES[genre] ?? GENRE_GUIDES.platformer_puzzle;
}

export function formatGenreGoldenGuideMarkdown(goalJa: string): string {
  const genre = detectGameGenre(goalJa);
  const guide = getGenreGoldenGuide(genre);
  return `## ジャンル最適化ガイド（自動判定: ${guide.labelJa}）
- 推奨環境: \`skyPreset: "${guide.skyPreset}"\`, \`bgmPreset: "${guide.bgmPreset}"\`
- 推奨キャラプリセット: ${guide.recommendedCharacters.map((c) => `\`"${c}"\``).join(', ')}
- 推奨 3D VFX / プリセット: ${guide.recommendedVisualPresets.map((v) => `\`"${v}"\``).join(', ')}
${guide.directivesJa.map((d) => `- ${d}`).join('\n')}
- プレイテスト指針: ${guide.playtestHintJa}`;
}

export function buildArchitectPrompt(goalJa: string, genreOverride?: AIGameGenre): string {
  const goal = goalJa.trim() || '草原でコインと秘宝を集めてボスを倒す 3D アクションゲーム';
  const genre = genreOverride ?? detectGameGenre(goal);
  const guide = getGenreGoldenGuide(genre);

  return `あなたは Clarity Engine のシニア・ゲームディレクターです。
いきなりシーン JSON を出力する前に、以下のリクエストに対する **軽量な設計ブループリント（JSON オブジェクトのみ）** を作成してください。

## ユーザーのリクエスト
${goal}

## 自動判定ジャンルと推奨パーツ
- genre: "${genre}" (${guide.labelJa})
- 推奨キャラ: ${guide.recommendedCharacters.join(', ')}
- 推奨 3D プリセット: ${guide.recommendedVisualPresets.join(', ')}

## 出力 JSON スキーマ（この形式の JSON オブジェクトのみを出力・説明文やコードフェンス不要）
{
  "titleJa": "ゲームタイトル（日本語）",
  "genre": "${genre}",
  "coreLoopJa": "プレイヤーの主な遊び方（1文）",
  "winConditionJa": "勝利・クリア条件（1文）",
  "loseConditionJa": "敗北またはリトライ条件（1文）",
  "skyPreset": "${guide.skyPreset}",
  "bgmPreset": "${guide.bgmPreset}",
  "recommendedPresets": ["利用する characterPreset や visualPreset を 4〜6 個"],
  "dialogueBeats": [
    { "trigger": "開幕", "speaker": "案内キャラ名", "line": "最初の短いセリフ" },
    { "trigger": "クライマックス", "speaker": "キャラ名", "line": "盛り上げセリフ" }
  ],
  "achievements": [
    { "id": "ach_1", "title": "実績名", "condition": "達成条件" }
  ],
  "entitiesPlan": [
    { "id": "player_1", "role": "プレイヤー", "visual": "characterPreset: heroic_knight" },
    { "id": "goal_or_boss", "role": "目標またはボス", "visual": "visualPreset: story_beacon" }
  ],
  "playtestGoalJa": "自動プレイで合格確認するポイント（例: 移動・収集・scriptErrors == 0）"
}`;
}

function extractFirstJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    const parsed: unknown = JSON.parse(candidate);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const first = candidate.indexOf('{');
    const last = candidate.lastIndexOf('}');
    if (first >= 0 && last > first) {
      try {
        const parsed: unknown = JSON.parse(candidate.slice(first, last + 1));
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function parseArchitectBlueprint(
  rawText: string,
  fallbackGenre: AIGameGenre = 'platformer_puzzle'
): AIGameBlueprint | null {
  const obj = extractFirstJsonObject(rawText);
  if (!obj) return null;

  const titleJa =
    typeof obj.titleJa === 'string' && obj.titleJa.trim() ? obj.titleJa.trim() : 'Clarity 3D Game';
  const genre: AIGameGenre =
    typeof obj.genre === 'string' && VALID_GENRES.has(obj.genre as AIGameGenre)
      ? (obj.genre as AIGameGenre)
      : fallbackGenre;
  const guide = getGenreGoldenGuide(genre);

  const skyPreset: SkyPreset =
    typeof obj.skyPreset === 'string' && VALID_SKIES.has(obj.skyPreset as SkyPreset)
      ? (obj.skyPreset as SkyPreset)
      : guide.skyPreset;

  const recommendedPresets = Array.isArray(obj.recommendedPresets)
    ? obj.recommendedPresets
        .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
        .slice(0, 10)
    : [...guide.recommendedVisualPresets.slice(0, 4)];

  const dialogueBeats: AIGameBlueprint['dialogueBeats'] = [];
  if (Array.isArray(obj.dialogueBeats)) {
    for (const item of obj.dialogueBeats.slice(0, 4)) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const line = typeof rec.line === 'string' ? rec.line.trim() : '';
      if (!line) continue;
      dialogueBeats.push({
        trigger: typeof rec.trigger === 'string' && rec.trigger.trim() ? rec.trigger.trim() : 'イベント',
        speaker: typeof rec.speaker === 'string' && rec.speaker.trim() ? rec.speaker.trim() : 'ガイド',
        line,
      });
    }
  }

  const achievements: AIGameBlueprint['achievements'] = [];
  if (Array.isArray(obj.achievements)) {
    for (const item of obj.achievements.slice(0, 4)) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : '';
      const title = typeof rec.title === 'string' && rec.title.trim() ? rec.title.trim() : id;
      if (!id) continue;
      achievements.push({
        id,
        title,
        condition: typeof rec.condition === 'string' ? rec.condition.trim() : '',
      });
    }
  }

  const entitiesPlan: AIGameBlueprint['entitiesPlan'] = [];
  if (Array.isArray(obj.entitiesPlan)) {
    for (const item of obj.entitiesPlan.slice(0, 10)) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : '';
      if (!id) continue;
      entitiesPlan.push({
        id,
        role: typeof rec.role === 'string' ? rec.role.trim() : '',
        visual: typeof rec.visual === 'string' ? rec.visual.trim() : '',
      });
    }
  }

  return {
    titleJa,
    genre,
    coreLoopJa:
      typeof obj.coreLoopJa === 'string' && obj.coreLoopJa.trim()
        ? obj.coreLoopJa.trim()
        : '探索・アクションして目標を達成する',
    winConditionJa:
      typeof obj.winConditionJa === 'string' && obj.winConditionJa.trim()
        ? obj.winConditionJa.trim()
        : 'すべての目標を達成してクリア',
    loseConditionJa:
      typeof obj.loseConditionJa === 'string' && obj.loseConditionJa.trim()
        ? obj.loseConditionJa.trim()
        : 'HP が 0 または落下でリトライ',
    skyPreset,
    bgmPreset:
      typeof obj.bgmPreset === 'string' && obj.bgmPreset.trim()
        ? obj.bgmPreset.trim()
        : guide.bgmPreset,
    recommendedPresets,
    dialogueBeats,
    achievements,
    entitiesPlan,
    playtestGoalJa:
      typeof obj.playtestGoalJa === 'string' && obj.playtestGoalJa.trim()
        ? obj.playtestGoalJa.trim()
        : guide.playtestHintJa,
  };
}

export function formatBlueprintForBuilderPrompt(bp: AIGameBlueprint): string {
  const lines: string[] = [
    `## 承認済み設計ブループリント（Architect Stage 出力 — この設計通りに実装すること）`,
    `- タイトル: ${bp.titleJa}（ジャンル: ${getGenreGoldenGuide(bp.genre).labelJa}）`,
    `- コアループ: ${bp.coreLoopJa}`,
    `- 勝利条件: ${bp.winConditionJa}`,
    `- 敗北条件: ${bp.loseConditionJa}`,
    `- 環境設定: \`skyPreset: "${bp.skyPreset}"\`, \`bgmPreset: "${bp.bgmPreset}"\``,
  ];
  if (bp.recommendedPresets.length > 0) {
    lines.push(`- 採用プリセット: ${bp.recommendedPresets.map((p) => `\`${p}\``).join(', ')}`);
  }
  if (bp.entitiesPlan.length > 0) {
    lines.push('- 主要 Entity 構成:');
    for (const ent of bp.entitiesPlan) {
      lines.push(`  - \`${ent.id}\`: ${ent.role}${ent.visual ? ` (${ent.visual})` : ''}`);
    }
  }
  if (bp.dialogueBeats.length > 0) {
    lines.push('- 会話演出（`ctx.show_dialogue(..., mode="comms")` で実装）:');
    for (const d of bp.dialogueBeats) {
      lines.push(`  - [${d.trigger}] ${d.speaker}: 「${d.line}」`);
    }
  }
  if (bp.achievements.length > 0) {
    lines.push('- 実績（`ctx.unlock_achievement(...)` と `ctx.set_result(...)` で実装）:');
    for (const a of bp.achievements) {
      lines.push(`  - \`${a.id}\` (${a.title}): ${a.condition}`);
    }
  }
  lines.push(`- 自動プレイ検証目標: ${bp.playtestGoalJa}`);
  return lines.join('\n');
}
