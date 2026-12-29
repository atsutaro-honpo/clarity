import type { Entity } from './Entity';
import type { ScriptBehavior } from './ScriptRuntime';

export const LEARNING_PROGRESS_STORAGE_KEY = 'clarity_learning_completed_stages_v1';

export type CurriculumStageNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface CurriculumStageMeta {
  readonly stage: CurriculumStageNumber;
  readonly badgeIcon: string;
  readonly titleJa: string;
  readonly subtitleJa: string;
  readonly goalJa: string;
  readonly estimatedMinutes: number;
}

export const CURRICULUM_STAGES: readonly CurriculumStageMeta[] = [
  {
    stage: 1,
    badgeIcon: '🌱',
    titleJa: 'Stage 1: はじめての 3D ゲーム',
    subtitleJa: 'プレイヤー配置・テストプレイ・コイン・ゴール',
    goalJa: 'キャラを置いて動かして、コインとゴールのある最初の 1 本を完成させる',
    estimatedMinutes: 3,
  },
  {
    stage: 2,
    badgeIcon: '🏗️',
    titleJa: 'Stage 2: ステージ建築マスター',
    subtitleJa: 'ボックス・ジャンプ台・木・サイズ調整',
    goalJa: '足場やジャンプ台を配置・複製して、遊びやすい 3D コースを作る',
    estimatedMinutes: 4,
  },
  {
    stage: 3,
    badgeIcon: '🎥',
    titleJa: 'Stage 3: 2D モード＆カメラ切替',
    subtitleJa: '2D/3D 切替とフォーカス操作',
    goalJa: '横スクロール 2D と立体 3D の見え方を切り替えながら調整できるようにする',
    estimatedMinutes: 2,
  },
  {
    stage: 4,
    badgeIcon: '🌅',
    titleJa: 'Stage 4: 世界の雰囲気デザイン',
    subtitleJa: '空・ライティング・ブルーム・リアル環境',
    goalJa: '夕焼けやネオンなど、光と空気感でゲームの世界観を一気に引き上げる',
    estimatedMinutes: 3,
  },
  {
    stage: 5,
    badgeIcon: '👾',
    titleJa: 'Stage 5: 敵キャラ＆演出・UI',
    subtitleJa: '敵パトロール・爆発 VFX・UI ラベル',
    goalJa: '動く敵・エフェクト・画面ラベルを組み合わせて手応えのあるゲームにする',
    estimatedMinutes: 4,
  },
  {
    stage: 6,
    badgeIcon: '🐍',
    titleJa: 'Stage 6: Python スクリプト入門',
    subtitleJa: 'コードでオブジェクトを動かして改造する',
    goalJa: 'Python の数行を書き換えて、動きやスピードを自在にコントロールする',
    estimatedMinutes: 5,
  },
  {
    stage: 7,
    badgeIcon: '🤖',
    titleJa: 'Stage 7: AI＆MCP でゲーム共創',
    subtitleJa: 'シーン JSON 書き出し・AI 連携の入口',
    goalJa: 'Clarity Studio と AI を組み合わせて、アイデアを最速で形にする',
    estimatedMinutes: 3,
  },
] as const;

export function loadCompletedStages(): CurriculumStageNumber[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LEARNING_PROGRESS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = new Set<CurriculumStageNumber>();
    for (const item of parsed) {
      if (typeof item === 'number' && Number.isInteger(item) && item >= 1 && item <= 7) {
        valid.add(item as CurriculumStageNumber);
      }
    }
    return Array.from(valid).sort((a, b) => a - b);
  } catch {
    return [];
  }
}

export function markStageCompleted(stage: CurriculumStageNumber): CurriculumStageNumber[] {
  const current = new Set<CurriculumStageNumber>(loadCompletedStages());
  current.add(stage);
  const next = Array.from(current).sort((a, b) => a - b);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LEARNING_PROGRESS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export type RemixMissionDifficulty = 'beginner' | 'intermediate' | 'advanced';

export interface SampleRemixMission {
  readonly id: string;
  readonly gameLabelJa: string;
  readonly titleJa: string;
  readonly descriptionJa: string;
  readonly hintJa: string;
  readonly difficulty: RemixMissionDifficulty;
  readonly tutorialId: string;
  readonly entityMatcher: {
    readonly name?: string;
    readonly tag?: string;
  };
  readonly searchPattern: string;
}

export const SAMPLE_REMIX_MISSIONS: readonly SampleRemixMission[] = [
  {
    id: 'remix-breakout-combo',
    gameLabelJa: '3D ブロック崩し',
    titleJa: 'コンボ得点式を改造しよう',
    descriptionJa: 'ブロックを連続で壊したときのボーナス計算式を書き換えて、ハイスコアの爽快感を調整してみよう。',
    hintJa: '`pts = 100 + (state.combo - 1) * 50` の `50` を `150` に変えると超インフレモードになります！',
    difficulty: 'beginner',
    tutorialId: 'custom-igamelogic-breakout',
    entityMatcher: { name: 'Ball', tag: 'ball' },
    searchPattern: 'pts = 100 + (state.combo - 1) * 50',
  },
  {
    id: 'remix-breakout-speed',
    gameLabelJa: '3D ブロック崩し',
    titleJa: 'ボールのスピード計算を改造しよう',
    descriptionJa: 'ボールの速度ベクトル `math.hypot(self.vx, self.vy)` 周辺を読み、スピード感や上限を変えてみよう。',
    hintJa: '速度を算出している行の下で倍率をかけると、弾むたびに超高速ボールにできます。',
    difficulty: 'beginner',
    tutorialId: 'custom-igamelogic-breakout',
    entityMatcher: { name: 'Ball', tag: 'ball' },
    searchPattern: 'speed = math.hypot(self.vx, self.vy)',
  },
  {
    id: 'remix-kart-top-speed',
    gameLabelJa: 'Blocka Kart GP',
    titleJa: '最高速とスタートダッシュを改造しよう',
    descriptionJa: '12 台レースの `CONFIG["base_top_speed"]` を調整して、カート全体のスピードバランスを変えてみよう。',
    hintJa: 'スタートダッシュの加算値（`12.0` や `6.0`）を大きくすると、ロケットスタートが一気に気持ちよくなります。',
    difficulty: 'intermediate',
    tutorialId: 'kart-grand-prix',
    entityMatcher: { name: 'KartRaceController', tag: 'controller' },
    searchPattern: 'base_top_speed',
  },
  {
    id: 'remix-odyssey-speed',
    gameLabelJa: 'Odyssey Kingdom',
    titleJa: '主人公の移動速度を改造しよう',
    descriptionJa: 'カエル変身時・通常時の `base_speed` を見つけて、広い箱庭を駆け回るテンポを変えてみよう。',
    hintJa: '`7.6` と `7.4` を `11.0` にすると、ステージ中を爽快に飛び回れるハイスピード版になります！',
    difficulty: 'intermediate',
    tutorialId: 'blocka-odyssey',
    entityMatcher: { tag: 'player' },
    searchPattern: 'base_speed = 7.6',
  },
  {
    id: 'remix-warriors-dialogue',
    gameLabelJa: 'Blocka Warriors',
    titleJa: '武将セリフと戦況演出を改造しよう',
    descriptionJa: '群戦アクションの通信ダイアログ（`show_dialogue`）のセリフや演出を自分流の決め台詞に変えてみよう。',
    hintJa: '`show_dialogue` に渡しているテキストを書き換えて Play すると、そのまま画面上部に表示されます。',
    difficulty: 'advanced',
    tutorialId: 'blocka-warriors',
    entityMatcher: { tag: 'player' },
    searchPattern: 'show_dialogue',
  },
] as const;

export function findLineByPattern(code: string, pattern: string): number | null {
  const needle = pattern.trim().toLowerCase();
  if (!needle) return null;
  const lines = code.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].toLowerCase().includes(needle)) {
      return i + 1;
    }
  }
  return null;
}

export function resolveMissionTarget(
  entities: ReadonlyArray<Entity>,
  mission: SampleRemixMission
): { entity: Entity; line: number | null } | null {
  const scripted = entities.filter((e) => {
    const comp = e.components?.script as ScriptBehavior | undefined;
    return Boolean(comp && typeof comp.code === 'string');
  });
  if (scripted.length === 0) return null;

  const { name, tag } = mission.entityMatcher;
  let matched =
    (name && tag
      ? scripted.find((e) => e.name === name && e.tag === tag)
      : undefined) ??
    (name ? scripted.find((e) => e.name === name) : undefined) ??
    (tag ? scripted.find((e) => e.tag === tag) : undefined);

  if (!matched) {
    // Try matching any scripted entity whose code actually contains the pattern
    matched = scripted.find((e) => {
      const comp = e.components.script as ScriptBehavior;
      return findLineByPattern(comp.code ?? '', mission.searchPattern) !== null;
    });
  }
  if (!matched) {
    matched = scripted[0];
  }

  const code = (matched.components.script as ScriptBehavior).code ?? '';
  const line = findLineByPattern(code, mission.searchPattern);
  return { entity: matched, line };
}
