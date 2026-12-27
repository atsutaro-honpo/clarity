import {
  DEFAULT_ENVIRONMENT,
  type IGameLogic,
  type ProjectJSON,
  type SceneJSON,
  createDefaultBehavior,
  createEntity,
  serializeEntity,
} from '../engine';
import { BreakoutSampleGame } from './BreakoutSampleGame';
import { createKartGrandPrixScene } from './KartSampleGame';
import { createWorldPresetScene } from './WorldPresets';
import { createNativeBlockaCraftScene } from './scenes/BlockaCraftScene';
import { createMiniBattleRoyaleScene } from './scenes/BattleRoyaleScene';
import { createOpenWorldHighlandsQuestScene } from './scenes/OpenWorldQuestScene';
import { createBlockaOdysseyScene } from './scenes/OdysseyKingdomScene';
import { createBlockaOcarinaScene } from './scenes/OcarinaKingdomScene';
import { SHOOTING_RANGE_RIFLE_SCRIPT } from './scenes/BrShared';

export { SHOOTING_RANGE_RIFLE_SCRIPT };

export type TutorialCategory = 'starter' | 'design' | 'script';

export const TUTORIAL_CATEGORIES: ReadonlyArray<{
  key: TutorialCategory;
  title: string;
  subtitle: string;
}> = [
  {
    key: 'starter',
    title: '🌱 STEP 1：入門（まず 1 本作ってみよう）',
    subtitle: '広大な世界の探索・パーツ配置・キャラとルールの編集',
  },
  {
    key: 'design',
    title: '🏗️ STEP 2：ゲーム構造を作ろう',
    subtitle: 'Rapier3D 物理破壊・マルチステージ遷移と変数引き継ぎ',
  },
  {
    key: 'script',
    title: '💻 STEP 3：本格ゲーム＆Script 応用',
    subtitle: '時のオカリナ風・オデッセイ風・マイクラ風・バトロワ・12台レース・オープンワールド',
  },
];

export interface TutorialDefinition {
  id: string;
  category: TutorialCategory;
  title: string;
  goal: string;
  badge: string;
  summary: string;
  cameraMode: '2d' | '3d' | 'fps';
  recommendedPhysics?: 'aabb' | 'rapier';
  controls: string;
  steps: string[];
  createSceneJSON?: () => SceneJSON;
  createProjectJSON?: () => ProjectJSON;
  createCustomGame?: () => IGameLogic;
}

/**
 * チュートリアル 1: 広大な世界（山脈と湖）で最初の冒険ゲームを作ろう
 * 起動デフォルト画面。探索・時間帯切替・キャラ編集・オブジェクト追加を最短で体験できる。
 */
function createOpenWorldFirstGameScene(): SceneJSON {
  const base = createWorldPresetScene('mountains_lake', 'day');
  const extras = [
    createEntity({
      id: 'ow_coin_1',
      name: 'Pier Coin 1',
      tag: 'coin',
      transform: { x: 0, y: 1.35, z: 19, width: 0.9, height: 0.9, depth: 0.4 },
      renderable: { type: 'sphere3d', color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.95 },
      isStatic: true,
      isTrigger: true,
      colliderShape: 'sphere',
      components: {
        collectible: { ...createDefaultBehavior('collectible'), score: 100 },
        spinner: { ...createDefaultBehavior('spinner'), speedY: 2.6 },
      },
    }),
    createEntity({
      id: 'ow_coin_2',
      name: 'Pier Coin 2',
      tag: 'coin',
      transform: { x: 0, y: 1.45, z: 14, width: 0.9, height: 0.9, depth: 0.4 },
      renderable: { type: 'sphere3d', color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.95 },
      isStatic: true,
      isTrigger: true,
      colliderShape: 'sphere',
      components: {
        collectible: { ...createDefaultBehavior('collectible'), score: 100 },
        spinner: { ...createDefaultBehavior('spinner'), speedY: 2.6 },
      },
    }),
    createEntity({
      id: 'ow_coin_3',
      name: 'Pier Coin 3',
      tag: 'coin',
      transform: { x: 0, y: 1.45, z: 9, width: 0.9, height: 0.9, depth: 0.4 },
      renderable: { type: 'sphere3d', color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.95 },
      isStatic: true,
      isTrigger: true,
      colliderShape: 'sphere',
      components: {
        collectible: { ...createDefaultBehavior('collectible'), score: 100 },
        spinner: { ...createDefaultBehavior('spinner'), speedY: 2.6 },
      },
    }),
    createEntity({
      id: 'ow_jumppad',
      name: 'Lake Jump Pad',
      tag: 'jumppad',
      transform: { x: 7, y: 0.25, z: 22, width: 2.8, height: 0.5, depth: 2.8 },
      renderable: { type: 'box3d', color: '#22d3ee', emissive: '#0891b2', emissiveIntensity: 1.0 },
      isStatic: true,
      isTrigger: true,
      components: {
        jumpPad: { ...createDefaultBehavior('jumpPad'), bounceVelocity: 16.5 },
      },
    }),
    createEntity({
      id: 'ow_lookout',
      name: 'Lookout Platform',
      tag: 'building',
      transform: { x: 13, y: 4.2, z: 18, width: 6, height: 0.6, depth: 6 },
      renderable: { type: 'box3d', color: '#92400e', roughness: 0.85 },
      isStatic: true,
    }),
    createEntity({
      id: 'ow_bonus_star',
      name: 'Bonus Star Coin',
      tag: 'coin',
      transform: { x: 13, y: 5.4, z: 18, width: 1.15, height: 1.15, depth: 1.15 },
      renderable: { type: 'sphere3d', color: '#fde047', emissive: '#f59e0b', emissiveIntensity: 1.45 },
      isStatic: true,
      isTrigger: true,
      colliderShape: 'sphere',
      components: {
        collectible: { ...createDefaultBehavior('collectible'), score: 300 },
        spinner: { ...createDefaultBehavior('spinner'), speedY: 3.2 },
      },
    }),
    createEntity({
      id: 'ow_goal',
      name: 'Pier Goal Crystal',
      tag: 'goal',
      transform: { x: 0, y: 1.6, z: 4.5, width: 1.5, height: 2.0, depth: 1.5 },
      renderable: { type: 'box3d', color: '#4ade80', emissive: '#22c55e', emissiveIntensity: 1.4, opacity: 0.92 },
      isStatic: true,
      isTrigger: true,
      components: {
        goal: { ...createDefaultBehavior('goal'), message: '山と湖の冒険クリア！世界やキャラを改造してみよう！' },
        spinner: { ...createDefaultBehavior('spinner'), speedY: 1.6 },
      },
    }),
  ];

  return {
    ...base,
    entities: [...base.entities, ...extras.map(serializeEntity)],
  };
}

/**
 * チュートリアル 2: ゼロから作る 3 ステップ実習
 */
function createBlankStarterScene(): SceneJSON {
  const ground = createEntity({
    id: 'starter_ground',
    name: 'Starter Floor',
    tag: 'ground',
    transform: { x: 0, y: -2, z: 0, width: 24, height: 1, depth: 12 },
    renderable: { type: 'box3d', color: '#334155' },
    isStatic: true,
  });
  const samplePlayer = createEntity({
    id: 'starter_player',
    name: 'Hero',
    tag: 'player',
    transform: { x: -4, y: 0, z: 0, width: 0.9, height: 1.2, depth: 0.9 },
    renderable: { type: 'box3d', color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.5 },
    gravityScale: 1,
    components: { playerControl: createDefaultBehavior('playerControl') },
  });

  return {
    version: 2,
    environment: { ...DEFAULT_ENVIRONMENT },
    entities: [ground, samplePlayer].map(serializeEntity),
  };
}

/**
 * Rapier3D 物理積み木タワー実験室
 */
function createRapierPhysicsLabScene(): SceneJSON {
  const floor = createEntity({
    id: 'rapier_floor',
    name: 'Lab Floor',
    tag: 'ground',
    transform: { x: 0, y: -1, z: 0, width: 24, height: 1, depth: 18 },
    renderable: { type: 'box3d', color: '#334155' },
    isStatic: true,
  });

  const blocks = [];
  const colors = ['#f43f5e', '#fb923c', '#facc15', '#34d399'];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 3; col++) {
      blocks.push(
        createEntity({
          id: `rapier_block_${row}_${col}`,
          name: `Tower Block ${row + 1}-${col + 1}`,
          tag: 'block',
          transform: {
            x: 3.5,
            y: 0.2 + row * 1.15,
            z: (col - 1) * 1.25,
            width: 1.05,
            height: 1.05,
            depth: 1.05,
          },
          renderable: { type: 'box3d', color: colors[row] },
          gravityScale: 1,
          isStatic: false,
        })
      );
    }
  }

  const cannonBallPrefab = createEntity({
    id: 'rapier_ball_prefab',
    name: 'Cannonball',
    tag: 'ball',
    transform: { x: -4, y: 2, z: 0, width: 1.1, height: 1.1, depth: 1.1 },
    renderable: {
      type: 'sphere3d',
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 1.3,
    },
    colliderShape: 'sphere',
    gravityScale: 0.4,
    isStatic: false,
  });

  const player = createEntity({
    id: 'rapier_player',
    name: 'Cannon Operator',
    tag: 'player',
    transform: { x: -6, y: 0.4, z: 0, width: 1, height: 1.2, depth: 1 },
    renderable: { type: 'box3d', color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.5 },
    gravityScale: 1,
    components: {
      playerControl: { mode: '3d', moveSpeed: 7, jumpForce: 11 },
      spawner: {
        key: 'KeyF',
        prefabName: 'Cannonball',
        aimMode: 'fixed',
        speedX: 22,
        speedY: 2.5,
        speedZ: 0,
        cooldown: 0.35,
        lifetime: 4.0,
        destroyTargetTag: '',
      },
    },
  });

  return {
    version: 2,
    environment: { ...DEFAULT_ENVIRONMENT, skyPreset: 'day' },
    entities: [floor, player, ...blocks].map(serializeEntity),
    prefabs: [{ name: 'Cannonball', entity: serializeEntity(cannonBallPrefab) }],
    uiWidgets: [
      {
        id: 'rapier_ui_spawn',
        type: 'button',
        label: 'Drop Cannonball',
        x: 4,
        y: 82,
        color: '#0284c7',
        textColor: '#ffffff',
        action: { type: 'spawnPrefab', prefabName: 'Cannonball' },
      },
      {
        id: 'rapier_ui_reset',
        type: 'button',
        label: 'Reset Tower',
        x: 20,
        y: 82,
        color: '#475569',
        textColor: '#ffffff',
        action: { type: 'restartGame' },
      },
    ],
  };
}

/**
 * マルチステージ冒険（Stage 1 → Stage 2 シームレス遷移 + 変数引き継ぎ）
 */
function createMultiStageProject(): ProjectJSON {
  const stage1: SceneJSON = {
    version: 2,
    environment: {
      ...DEFAULT_ENVIRONMENT,
      backgroundColor: '#0f172a',
      skyPreset: 'day',
      bgmPreset: 'adventure',
    },
    variables: { hp: 100, gems: 0 },
    entities: [
      createEntity({
        id: 'ms1_floor',
        name: 'Stage 1 Ground',
        tag: 'ground',
        transform: { x: 0, y: -1, z: 0, width: 18, height: 1, depth: 8 },
        renderable: { type: 'box3d', color: '#334155', blockPreset: 'grass' },
        isStatic: true,
      }),
      createEntity({
        id: 'ms1_player',
        name: 'Traveler',
        tag: 'player',
        transform: { x: -6, y: 0.6, z: 0, width: 0.9, height: 1.2, depth: 0.9 },
        renderable: { type: 'box3d', color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.5 },
        gravityScale: 1,
        components: { playerControl: { mode: '3d', moveSpeed: 7.2, jumpForce: 11.5 } },
      }),
      createEntity({
        id: 'ms1_gem',
        name: 'Forest Gem',
        tag: 'coin',
        transform: { x: 0, y: 0.6, z: 0, width: 0.75, height: 0.75, depth: 0.75 },
        renderable: { type: 'sphere3d', color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 1.6 },
        isStatic: true,
        isTrigger: true,
        components: {
          spinner: { speedX: 0, speedY: 4, speedZ: 0 },
          blueprint: {
            rules: [
              {
                id: 'gem1',
                event: 'onTouchPlayer',
                once: true,
                actions: [
                  { type: 'addVar', variable: 'gems', amount: 1 },
                  { type: 'playSound', sound: 'coin' },
                  { type: 'destroySelf' },
                ],
              },
            ],
          },
        },
      }),
      createEntity({
        id: 'ms1_portal',
        name: 'Portal to Stage 2',
        tag: 'goal',
        transform: { x: 6.5, y: 1.0, z: 0, width: 1.4, height: 2.8, depth: 1.4 },
        renderable: { type: 'box3d', color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 1.8 },
        isStatic: true,
        isTrigger: true,
        components: {
          goal: { requireAllCollectibles: false, bonusScore: 300, nextLevel: 'Stage 2: Sky Fortress' },
        },
      }),
    ].map(serializeEntity),
    uiWidgets: [
      {
        id: 'ms_ui_stage1',
        type: 'label',
        label: 'Stage 1: Forest Gate (Gems)',
        x: 3,
        y: 13,
        color: 'rgba(15, 23, 42, 0.85)',
        textColor: '#fde047',
        bindVariable: 'gems',
      },
    ],
  };

  const stage2: SceneJSON = {
    version: 2,
    environment: {
      ...DEFAULT_ENVIRONMENT,
      backgroundColor: '#1e1b4b',
      skyPreset: 'sunset',
      bgmPreset: 'adventure',
      fogEnabled: true,
      fogColor: '#1e1b4b',
      fogNear: 18,
      fogFar: 55,
    },
    entities: [
      createEntity({
        id: 'ms2_floor1',
        name: 'Sky Deck A',
        tag: 'ground',
        transform: { x: -5, y: -1, z: 0, width: 8, height: 1, depth: 7 },
        renderable: { type: 'box3d', color: '#475569' },
        isStatic: true,
      }),
      createEntity({
        id: 'ms2_floor2',
        name: 'Sky Deck B',
        tag: 'ground',
        transform: { x: 6, y: 1.5, z: 0, width: 8, height: 1, depth: 7 },
        renderable: { type: 'box3d', color: '#475569' },
        isStatic: true,
      }),
      createEntity({
        id: 'ms2_pad',
        name: 'Sky JumpPad',
        tag: 'jumppad',
        transform: { x: -1.8, y: -0.3, z: 0, width: 2.0, height: 0.35, depth: 2.0 },
        renderable: { type: 'box3d', color: '#22d3ee', emissive: '#06b6d4', emissiveIntensity: 1.6 },
        isStatic: true,
        isTrigger: true,
        components: { jumpPad: { bounceForce: 16.5 } },
      }),
      createEntity({
        id: 'ms2_player',
        name: 'Traveler',
        tag: 'player',
        transform: { x: -6.5, y: 0.6, z: 0, width: 0.9, height: 1.2, depth: 0.9 },
        renderable: { type: 'box3d', color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.5 },
        gravityScale: 1,
        components: { playerControl: { mode: '3d', moveSpeed: 7.2, jumpForce: 11.5 } },
      }),
      createEntity({
        id: 'ms2_goal',
        name: 'Final Goal',
        tag: 'goal',
        transform: { x: 8.0, y: 3.4, z: 0, width: 1.5, height: 2.8, depth: 1.5 },
        renderable: { type: 'box3d', color: '#34d399', emissive: '#10b981', emissiveIntensity: 2.0 },
        isStatic: true,
        isTrigger: true,
        components: { goal: { requireAllCollectibles: false, bonusScore: 1000 } },
      }),
    ].map(serializeEntity),
    uiWidgets: [
      {
        id: 'ms_ui_stage2',
        type: 'label',
        label: 'Stage 2: Sky Fortress (引継Gems)',
        x: 3,
        y: 13,
        color: 'rgba(15, 23, 42, 0.85)',
        textColor: '#34d399',
        bindVariable: 'gems',
      },
    ],
  };

  return {
    format: 'blocka-project',
    version: 1,
    activeLevelId: 'stage_1',
    levels: [
      { id: 'stage_1', name: 'Stage 1: Forest Gate', scene: stage1 },
      { id: 'stage_2', name: 'Stage 2: Sky Fortress', scene: stage2 },
    ],
  };
}

export const TUTORIAL_SCENES: readonly TutorialDefinition[] = [
  // ==================== STEP 1: 入門 ====================
  {
    id: 'open-world-first-game',
    category: 'starter',
    title: '1. 広大な世界で最初の冒険ゲームを作ろう',
    goal: '探索ゲーム（広大ワールド＋キャラ＋ゴール）',
    badge: 'STEP 1 · 起動おすすめ',
    summary:
      '雪冠の山々と湖が広がる 3D 世界を土台に、遊ぶ・時間帯を変える・キャラを改造する・アイテムを置くまでを 2 分で体験できる最初の一歩です。',
    cameraMode: '3d',
    controls: 'WASD/矢印: 3D移動 | Space: ジャンプ | 右ドラッグ: 視点回転 | ホイール: ズーム',
    steps: [
      'まずは ▶ PLAY を押し、桟橋のコイン 3 枚を取りながら先端の緑クリスタル（Goal）へ進んで遊んでみましょう。（右手の水色 Jump Pad から展望台のボーナスコインも狙えます）',
      '■ STOP 後、右パネル「World」タブで時間帯ボタン（朝 / 昼 / 夕方 / 夜）を押したり、上部「🧑 Character」で主人公の帽子や装備を変えてみましょう。',
      '上部「🌳 Objects」でオブジェクトブラウザを開き、terrain / water / nature がフォルダ整理されているのを確認したら、Part Palette から「+ Coin」や「+ Enemy」を追加して W ギズモで好きな場所へ配置します。',
      '最後に Explorer Player を選び、Inspector → Player Control の moveSpeed や jumpSpeed を変えて ▶ PLAY で再テストすれば、あなただけの 3D 冒険ゲームの完成です！',
    ],
    createSceneJSON: createOpenWorldFirstGameScene,
  },
  {
    id: 'first-build',
    category: 'starter',
    title: '2. まっさらな床からミニアスレチックを作ろう',
    goal: '自作ミニアスレチック（ゼロから配置）',
    badge: 'STEP 1 · ゼロから制作',
    summary:
      '床とプレイヤーだけの最小空間から、自分でコイン・ジャンプ台・敵・ゴールを配置して 1 本のゲームを完成させるハンズオンです。',
    cameraMode: '3d',
    controls: 'クリック選択 | W/E/R: ギズモ切替 | Ctrl+D: 複製 | Ctrl+Z: 戻す',
    steps: [
      '最初は床と Hero しかありません。右パネル Part Palette から「+ Floor」「+ JumpPad」「+ Coin」「+ Goal」をクリックして追加しましょう。',
      'W（移動）ギズモや Ctrl+D（複製）で段差コースを並べ、追加した敵やコインに Inspector → 「+ Add Behavior」で Patrol や Spinner を載せてみます。',
      '▶ PLAY でクリアできるかテストし、難しすぎたら ■ STOP で距離を調整！完成したら World タブの「Download .json」や「Share Play URL」で保存しましょう。',
    ],
    createSceneJSON: createBlankStarterScene,
  },

  // ==================== STEP 2: ゲーム構造 ====================
  {
    id: 'rapier-physics-lab',
    category: 'design',
    title: '3. 物理演算で崩すタワー破壊ゲームを作ろう',
    goal: '物理パズル／破壊ゲーム（Rapier3D）',
    badge: 'STEP 2 · 剛体物理',
    summary:
      'WebAssembly 製 Rapier3D 物理で積み上げたブロックタワーへ砲弾を撃ち込み、リアルに崩すステージの作り方を体験できます。',
    cameraMode: '3d',
    recommendedPhysics: 'rapier',
    controls: 'WASD: 移動 | F: 砲弾発射 | 左下ボタン: 砲弾投下 / リセット',
    steps: [
      '読込時に自動で Rapier3D 物理へ切り替わります。▶ PLAY を押して F キーで砲弾（Cannonball）を撃ち込み、タワーを崩しましょう。',
      '■ STOP 後、World タブで SimpleAABB と Rapier3D を切り替えて挙動の違いを比較できます。',
      'タワーにブロックを積み足したり、砲弾の gravityScale やサイズを変えて威力アップに改造してみましょう！',
    ],
    createSceneJSON: createRapierPhysicsLabScene,
  },
  {
    id: 'multi-stage-adventure',
    category: 'design',
    title: '4. Stage 1 → 2 へつながる連続冒険を作ろう',
    goal: 'マルチステージ作品（遷移・変数引継・共有）',
    badge: 'STEP 2 · 複数ステージ',
    summary:
      'ポータルに触れて変数を引き継いだまま次ステージへ遷移する複数面ゲームの作り方と、URL 共有の手順を学べます。',
    cameraMode: '3d',
    recommendedPhysics: 'aabb',
    controls: 'WASD: 3D移動 | Space: ジャンプ | Worldタブの Stages で編集切替',
    steps: [
      '▶ PLAY を押し、Stage 1 のジェムを取って青いポータルに入ると、Gems 数を引き継いだまま Stage 2 へ進みます。',
      '■ STOP 後、World タブの Stages / Levels から「Stage 2」に切り替えて編集したり、「+ Add Stage」で Stage 3 を追加してみましょう。',
      '完成したら World タブの「🔗 Share Play URL」で他の人がそのまま遊べるリンクを発行できます！',
    ],
    createProjectJSON: createMultiStageProject,
  },

  // ==================== STEP 3: 本格ゲーム＆Script 応用 ====================
  {
    id: 'blocka-ocarina',
    category: 'script',
    title: '5. Blocka Ocarina（Switch 2版 時のオカリナ風 3D 冒険）',
    goal: 'Z注目＆妖精・オカリナ演奏(昼夜/時の扉)・マスターソード抜剣・ゴーマ戦＆万魔殿',
    badge: 'STEP 3 · 時のオカリナ風',
    summary:
      'Switch 2 リメイク版『時のオカリナ』風の現代操作・時の軌跡ガイド・Z注目戦闘・オカリナ演奏（太陽の歌で昼⇄夜・時の歌で時の扉解放）・マスターソード抜剣・甲殻魔獣ゴーマ戦＆万魔殿（ボス再戦）を丸ごと体験できる 3D アクションアドベンチャー！',
    cameraMode: '3d',
    recommendedPhysics: 'aabb',
    controls:
      'WASD: 移動 | Space: ジャンプ | Shift: ダッシュ / 注目中盾ガード | E: 剣コンボ(長押し回転斬り)/調べる | F: 妖精の弓 | C: 回避ローリング | Tab/Q: Z注目 | O: オカリナ演奏(1〜5音階, Z太陽の歌, X時の歌, V回復) | N: ナビィと話す | M: 万魔殿ボス再戦',
    steps: [
      '▶ PLAY を押してコキリの森から出発！画面上部のオレンジ色ガイド「🧭 時の軌跡」に沿って、まずは森の「王家の宝箱」に近づき E で『妖精の弓』を手に入れましょう（ツボは剣や C ローリングで割れます）。',
      '北の「時の神殿」へ進み、O キーでオカリナを構えて X（または 3→1→2→3→1→2）で『時の歌』を奏でると時の扉が開きます！奥の台座で『マスターソード』を引き抜き、Z の『太陽の歌』で昼⇄夜の変化＆夜の黄金ルピーも試してみましょう。',
      '東の封印聖域で「甲殻魔獣ゴーマ」と対決！Tab で Z 注目し、F の弓で巨大な眼を射抜いてひるませ、E の剣コンボ＆回転斬りで討伐！クリア後も聖域で M キーを押すと Switch 2 版の「万魔殿（ボス再戦）」に挑戦できます。',
    ],
    createSceneJSON: createBlockaOcarinaScene,
  },
  {
    id: 'blocka-odyssey',
    category: 'script',
    title: '6. Blocka Odyssey（マリオ オデッセイ風 3D 箱庭アクション）',
    goal: '帽子投げ＆踏み台・カエルキャプチャー・2D レトロ壁土管・パワームーン 6 個探索',
    badge: 'STEP 3 · オデッセイ風',
    summary:
      '赤いシルクハットの飛行船オデッセイ号が待つ箱庭王国で、3段ジャンプ・幅跳び・ヒップドロップ・相棒キャッピーの帽子投げ＆帽子踏み台ジャンプ・カエル変身・2Dドット風壁土管を駆使して 6 個のパワームーンを集める本格 3D アクションです！',
    cameraMode: '3d',
    recommendedPhysics: 'aabb',
    controls:
      'WASD: 移動(カメラ自動追従) | Space: 1〜3段ジャンプ | E/F: 帽子投げ＆カエル変身 | Shift: 空中ヒップドロップ / 幅跳び | Q: 変身解除 | R: カメラ正面リセット',
    steps: [
      '▶ PLAY を押して広場から冒険開始！Space をテンポよく押して 3 段ジャンプ、E キーで赤い帽子を投げて ？ブロック叩き・帽子踏み台ジャンプ・カエルへのキャプチャー（超大ジャンプ）を試しましょう。',
      '北東の「2D レトロ壁」の緑の土管に触れるとカメラが真横の 2D 視点に切り替わり、壁画の中をジャンプして頂上のパワームーンを取れます。南西の砦では空中 Shift のヒップドロップでスイッチを起動！',
      'パワームーンを 4 個以上集めて南広場の赤い飛行船（オデッセイ号）に戻ると出航クリア！全 6 個コンプリートで 100% スーパークリアになります。■ STOP 後、Asset Catalog のオデッセイ専用パーツで王国を改造してみましょう！',
    ],
    createSceneJSON: createBlockaOdysseyScene,
  },
  {
    id: 'native-blockacraft',
    category: 'script',
    title: '7. BlockaCraft（広大ワールド：町・洞窟・要塞・骸骨）',
    goal: '20種ブロック＋町・鉱石洞窟・骸骨要塞・剣バトル＆レーダー',
    badge: 'STEP 3 · FPS + Voxel',
    summary:
      '52×52 の広大なボクセル谷に、噴水広場・レンガ民家・本棚図書館・マグマ鍛冶屋・羊牧場のある町、金＆ダイヤ鉱石脈が眠る雪冠のクリスタル洞窟、黒曜石ポータルとスケルトンロードが待ち受ける要塞まで詰め込んだ冒険ワールドです。',
    cameraMode: 'fps',
    recommendedPhysics: 'aabb',
    controls:
      '▶ PLAY後クリックで視点ロック | WASD移動 | Spaceジャンプ | E剣攻撃 | F飛行 | 左破壊 / 右設置 | 1〜9,0,-,= / [ ] 12種ブロック切替',
    steps: [
      '▶ PLAY を押すとブロッカタウン（噴水・レンガ民家・本棚の図書館・マグマ鍛冶屋・羊牧場）から冒険スタート！左クリックで採掘・右クリックで建築・1〜9, 0, -, =（または [ ]）で 12 種類のブロックを切替できます。',
      '右上のレーダーを見ながら北東の「クリスタル洞窟」で金・ダイヤ鉱石と骸骨兵に挑み、北西の橋を渡って「スケルトン要塞」の黒曜石ポータル＆スケルトンロードを E キーの剣攻撃で討伐しましょう！',
      'F キーで飛行モードに切り替えたり、Character Studio で「💀 スケルトン」「☠️ スケルトンロード」や動物を改造・追加して自分だけの冒険マップに広げられます！',
    ],
    createSceneJSON: createNativeBlockaCraftScene,
  },
  {
    id: 'br-battle-royale',
    category: 'script',
    title: '8. Blocka Royale（フォートナイト風バトロワ）',
    goal: '本格フォートナイト風サンプル（全機能統合）',
    badge: 'STEP 3 · バトロワ集大成',
    summary:
      '空飛ぶバトルバスからの降下＆グライダー・3武器（AR/SG/SMG）・ラマ/宝箱/補給物資ルート・スラープ樽回復・紫ストーム・8頭身BOT 3体・建築・三人称肩越し視点を統合したフォートナイト風バトロワです。',
    cameraMode: 'fps',
    recommendedPhysics: 'aabb',
    controls: 'クリックで視点ロック | SPACE:バス降下/ジャンプ | WASD:移動 | 1/2/3:武器切替 | 左クリック:射撃 | V:三人称/一人称 | Q:建築 | Z/X/C/R:建築操作',
    steps: [
      '▶ PLAY 後、空飛ぶバトルバスから SPACE で降下し、グライダーで時計塔・青い家・ショップなど好きな場所へ着地しましょう。',
      '1/2/3 キーで AR・ショットガン・SMG を切替可能。光るルート（金SCAR・エピック武器・シールドポーション）やラマ・宝箱を回収して強化し、V キーで三人称／一人称も切替できます。',
      '紫ストームの縮小に注意しながら Q キー建築で身を護り、3 体の 8頭身 BOT を全員撃破すれば VICTORY ROYALE! です。',
    ],
    createSceneJSON: createMiniBattleRoyaleScene,
  },
  {
    id: 'kart-grand-prix',
    category: 'script',
    title: '9. Blocka Kart GP（12台・3周のカートレース）',
    goal: '本格 3D レースゲーム（SplinePath・Minimap）',
    badge: 'STEP 3 · 12台レース',
    summary:
      '汎用 Entity + Script（KartRaceController）+ SplinePath + 汎用 UIWidget（label / bar / minimap）だけで組み立てた 12 台・3 周の本格レースです。',
    cameraMode: '3d',
    recommendedPhysics: 'aabb',
    controls: 'W/↑:アクセル | A/D:ステア | Space/Shift:ホップ&ドリフト | E/F:アイテム(長押しケツ付け) | C:後方視点',
    steps: [
      '▶ PLAY を押し、カウントダウン「2」の終わり頃に W 長押しでロケットスタート！カーブ中に Space＋左右でドリフト＆ミニターボを体感しましょう。',
      '反重力エリアでの接触スピンターボや、E / F 長押しケツ付け防御など、汎用 Script でどこまで作れるか遊んで確かめます。',
      '■ STOP 後、オブジェクトブラウザから「KartRaceController」を選び、Script「⛶ 大きく編集」を開くと最高速・周回数・アイテム効果・コース形状を自由に改造できます！',
    ],
    createSceneJSON: createKartGrandPrixScene,
  },
  {
    id: 'open-world-highlands-quest',
    category: 'script',
    title: '10. 広大ハイランド恐竜探索（360m オープンワールド）',
    goal: 'オープンワールド探索（terrain3d・自動散布・レーダー）',
    badge: 'STEP 3 · オープンワールド',
    summary:
      '360×360mの連続起伏ハイトマップ地形（terrain3d）に森・巨岩・恐竜3体・5つのレリック・山頂ビーコンを自動配置し、標高レーダーミニマップと Python 地形高さ API で冒険できるオープンワールド見本です。',
    cameraMode: '3d',
    recommendedPhysics: 'aabb',
    controls: 'WASD/矢印: 3D移動 | Space: ジャンプ | 右ドラッグ: 視点回転 | 右上レーダーで目標方向を確認',
    steps: [
      '▶ PLAY を押し、右上の標高レーダーミニマップ（緑ひし形＝山頂ゴール、黄点＝レリック、赤点＝恐竜）を見ながら丘陵を探索しましょう。',
      '■ STOP 後、terrain3d を選んで Inspector から Seed や Height Scale を変えたり、「木・岩を自動散布」で自分だけのオープンワールド地形へ作り変えられます。',
      'オブジェクトを追加したときは Inspector の「地形の高さに合わせる」ボタンでワンクリック吸着！UI タブからレーダー範囲（Radar Range）も調整できます。',
    ],
    createSceneJSON: createOpenWorldHighlandsQuestScene,
  },
  {
    id: 'custom-igamelogic-breakout',
    category: 'script',
    title: '11. Script 入門：3D ブロック崩しを作ろう',
    goal: '自作ルールゲーム（Python Script 入門）',
    badge: 'STEP 3 · Script 入門',
    summary:
      'Ball と Paddle に付いた汎用 Python Script（on_update / on_collide）だけで動く 3D ブロック崩し。コードを書いてルールを作る最初の一歩に最適です。',
    cameraMode: '3d',
    recommendedPhysics: 'aabb',
    controls: 'A/D または ←/→ でパドル操作',
    steps: [
      '▶ PLAY を押して A/D キーでボールを跳ね返し、ブロックを壊してみましょう。',
      '■ STOP 後、Ball や Paddle をクリックして Inspector → Custom Script の「⛶ 大きく編集」を開き、on_update / on_collide の中身を読んでみます。',
      'ボール速度（speed）や跳ね返り係数を書き換えて再プレイすれば、Script 改造の手応えをすぐ実感できます！',
    ],
    createCustomGame: () => new BreakoutSampleGame(),
  },
];
