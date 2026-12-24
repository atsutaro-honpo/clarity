import {
  CHARACTER_PRESETS,
  DEFAULT_ENVIRONMENT,
  SCRIPT_TEMPLATES,
  VOXEL_BLOCK_META,
  type CharacterAppearance,
  type Entity,
  type IGameLogic,
  type ProjectJSON,
  type SceneJSON,
  type VoxelBlockPreset,
  createDefaultBehavior,
  createEntity,
  createUIWidget,
  serializeEntity,
} from '../engine';
import { BreakoutSampleGame } from './BreakoutSampleGame';
import { createKartGrandPrixScene } from './KartSampleGame';
import { createWorldPresetScene } from './WorldPresets';

export type TutorialCategory = 'starter' | 'gimmick' | 'design' | 'script';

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
    key: 'gimmick',
    title: '🎨 STEP 2：ギミック＆演出を作ろう',
    subtitle: 'UI ボタン・視点切替・ライト＆霧・自作素材導入',
  },
  {
    key: 'design',
    title: '🏗️ STEP 3：本格ゲーム構造を作ろう',
    subtitle: 'シューティング・物理破壊・条件分岐AI・マルチステージ・演出',
  },
  {
    key: 'script',
    title: '💻 STEP 4：スクリプト応用＆本格ゲーム',
    subtitle: 'ボクセル建築・Custom Script・Raycast・12台レース改造',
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
 * チュートリアル 1: 3D アクション冒険マップ
 * 3D空間を WASD で自由に歩き回り、Space ジャンプ・F キー弾発射・ジャンプ台・スイッチ・UIボタンを体験。
 */
function create3DAdventureScene(): SceneJSON {
  const ground = createEntity({
    id: 'tut3d_ground',
    name: 'Main Island',
    tag: 'ground',
    transform: { x: 0, y: -1, z: 0, width: 26, height: 1, depth: 22 },
    renderable: { type: 'box3d', color: '#334155' },
    isStatic: true,
  });

  const upperDeck = createEntity({
    id: 'tut3d_upper',
    name: 'Upper Platform',
    tag: 'ground',
    transform: { x: 0, y: 3.2, z: -7.5, width: 14, height: 0.8, depth: 6 },
    renderable: { type: 'box3d', color: '#475569' },
    isStatic: true,
  });

  const movingBridge = createEntity({
    id: 'tut3d_bridge',
    name: 'Moving Bridge',
    tag: 'ground',
    transform: { x: 6.5, y: 1.0, z: -3.0, width: 4.0, height: 0.6, depth: 3.5 },
    renderable: { type: 'box3d', color: '#6366f1', emissive: '#4338ca', emissiveIntensity: 0.45 },
    isStatic: true,
    components: {
      patrol: { axis: 'x', range: 2.8, speed: 2.0, dir: 1 },
    },
  });

  // 動く橋に親子付けされたガイドクリスタル
  const bridgeCrystal = createEntity({
    id: 'tut3d_crystal',
    name: 'Bridge Crystal',
    tag: 'coin',
    parentId: movingBridge.id,
    transform: { x: 6.5, y: 2.1, z: -3.0, width: 0.65, height: 0.65, depth: 0.65 },
    renderable: {
      type: 'sphere3d',
      color: '#fde047',
      emissive: '#f59e0b',
      emissiveIntensity: 1.6,
    },
    isStatic: true,
    isTrigger: true,
    components: {
      collectible: { score: 200, destroyOnCollect: true },
      spinner: { speedX: 0, speedY: 4, speedZ: 0 },
    },
  });

  const gate = createEntity({
    id: 'tut3d_gate',
    name: 'Gate',
    tag: 'door',
    transform: { x: 0, y: 5.2, z: -5.2, width: 4.5, height: 3.2, depth: 0.7 },
    renderable: {
      type: 'box3d',
      color: '#f97316',
      emissive: '#c2410c',
      emissiveIntensity: 0.55,
    },
    isStatic: true,
  });

  const player = createEntity({
    id: 'tut3d_player',
    name: '3D Hero',
    tag: 'player',
    transform: { x: 0, y: 0.8, z: 6.5, rotationY: Math.PI, width: 0.9, height: 1.3, depth: 0.9 },
    renderable: {
      type: 'box3d',
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.55,
    },
    gravityScale: 1,
    isStatic: false,
    components: {
      playerControl: { mode: '3d', moveSpeed: 7.5, jumpForce: 12.0 },
      spawner: {
        key: 'KeyF',
        prefabName: '',
        aimMode: 'facing',
        speedX: 0,
        speedY: 0,
        speedZ: -16,
        cooldown: 0.28,
        lifetime: 1.8,
        destroyTargetTag: 'enemy',
      },
    },
  });

  const jumpPad = createEntity({
    id: 'tut3d_jumppad',
    name: 'Jump Pad',
    tag: 'jumppad',
    transform: { x: -5.5, y: -0.3, z: -2.0, width: 2.2, height: 0.35, depth: 2.2 },
    renderable: {
      type: 'box3d',
      color: '#22d3ee',
      emissive: '#06b6d4',
      emissiveIntensity: 1.6,
    },
    isStatic: true,
    isTrigger: true,
    components: {
      jumpPad: { bounceForce: 17.5 },
    },
  });

  const floorSwitch = createEntity({
    id: 'tut3d_switch',
    name: 'Gate Switch',
    tag: 'switch',
    transform: { x: -4.5, y: 3.8, z: -6.5, width: 1.6, height: 0.3, depth: 1.6 },
    renderable: {
      type: 'box3d',
      color: '#fb923c',
      emissive: '#ea580c',
      emissiveIntensity: 1.4,
    },
    isStatic: true,
    isTrigger: true,
    components: {
      triggerAction: {
        targetName: 'Gate',
        action: 'moveUp',
        amount: 4.0,
        once: true,
      },
    },
  });

  const enemy1 = createEntity({
    id: 'tut3d_enemy1',
    name: 'Guard Slime A',
    tag: 'enemy',
    transform: { x: -2.5, y: 0.4, z: 1.0, width: 1.0, height: 1.0, depth: 1.0 },
    renderable: {
      type: 'box3d',
      color: '#f43f5e',
      emissive: '#e11d48',
      emissiveIntensity: 0.8,
    },
    gravityScale: 1,
    isStatic: false,
    components: {
      patrol: { axis: 'x', range: 4.0, speed: 2.6, dir: 1 },
      hazard: { stompToDefeat: true, stompBounce: 9.5, score: 250 },
    },
  });

  const enemy2 = createEntity({
    id: 'tut3d_enemy2',
    name: 'Guard Slime B',
    tag: 'enemy',
    transform: { x: 3.5, y: 0.4, z: -1.5, width: 1.0, height: 1.0, depth: 1.0 },
    renderable: {
      type: 'box3d',
      color: '#f43f5e',
      emissive: '#e11d48',
      emissiveIntensity: 0.8,
    },
    gravityScale: 1,
    isStatic: false,
    components: {
      patrol: { axis: 'z', range: 3.0, speed: 2.4, dir: -1 },
      hazard: { stompToDefeat: true, stompBounce: 9.5, score: 250 },
    },
  });

  const coins = [
    [-4.5, 0.5, 4.0],
    [4.5, 0.5, 4.0],
    [0, 0.5, -1.5],
  ].map(([x, y, z], i) =>
    createEntity({
      id: `tut3d_coin_${i}`,
      name: `Coin ${i + 1}`,
      tag: 'coin',
      transform: { x, y, z, width: 0.7, height: 0.7, depth: 0.7 },
      renderable: {
        type: 'sphere3d',
        color: '#facc15',
        emissive: '#f59e0b',
        emissiveIntensity: 1.5,
      },
      isStatic: true,
      isTrigger: true,
      components: {
        collectible: { score: 100, destroyOnCollect: true },
        spinner: { speedX: 0, speedY: 3.5, speedZ: 0 },
      },
    })
  );

  const goal = createEntity({
    id: 'tut3d_goal',
    name: 'Goal Portal',
    tag: 'goal',
    transform: { x: 0, y: 5.0, z: -8.6, width: 1.6, height: 2.8, depth: 1.6 },
    renderable: {
      type: 'box3d',
      color: '#34d399',
      emissive: '#10b981',
      emissiveIntensity: 1.8,
    },
    isStatic: true,
    isTrigger: true,
    components: {
      goal: { requireAllCollectibles: false, bonusScore: 500 },
    },
  });

  const lightCyan = createEntity({
    id: 'tut3d_light1',
    name: 'Cyan Lamp',
    tag: 'light',
    transform: { x: -6.0, y: 3.5, z: 3.0, width: 0.5, height: 0.5, depth: 0.5 },
    renderable: { type: 'pointLight', color: '#38bdf8', lightIntensity: 22, lightDistance: 22 },
    isStatic: true,
    isTrigger: true,
  });

  const lightWarm = createEntity({
    id: 'tut3d_light2',
    name: 'Goal Lamp',
    tag: 'light',
    transform: { x: 0, y: 7.2, z: -7.5, width: 0.5, height: 0.5, depth: 0.5 },
    renderable: { type: 'pointLight', color: '#34d399', lightIntensity: 26, lightDistance: 24 },
    isStatic: true,
    isTrigger: true,
  });

  const cratePrefab = createEntity({
    id: 'tut3d_prefab_crate',
    name: 'Magic Crate',
    tag: 'block',
    transform: { x: 0, y: 0, z: 0, width: 1.2, height: 1.2, depth: 1.2 },
    renderable: { type: 'box3d', color: '#a855f7', emissive: '#7e22ce', emissiveIntensity: 0.5 },
    gravityScale: 1,
    isStatic: false,
  });

  return {
    version: 2,
    environment: {
      ...DEFAULT_ENVIRONMENT,
      backgroundColor: '#0b1120',
      skyPreset: 'night',
      bgmPreset: 'adventure',
      fogEnabled: true,
      fogColor: '#0b1120',
      fogNear: 20,
      fogFar: 62,
      ambientIntensity: 0.55,
    },
    entities: [
      ground,
      upperDeck,
      movingBridge,
      bridgeCrystal,
      gate,
      player,
      jumpPad,
      floorSwitch,
      enemy1,
      enemy2,
      ...coins,
      goal,
      lightCyan,
      lightWarm,
    ].map(serializeEntity),
    prefabs: [{ name: 'Magic Crate', entity: serializeEntity(cratePrefab) }],
    uiWidgets: [
      {
        id: 'tut3d_ui_btn1',
        type: 'button',
        label: 'Open Gate (UI Action)',
        x: 3,
        y: 82,
        color: '#ea580c',
        textColor: '#ffffff',
        action: {
          type: 'triggerTarget',
          targetName: 'Gate',
          targetAction: 'moveUp',
          amount: 4,
        },
      },
      {
        id: 'tut3d_ui_btn2',
        type: 'button',
        label: 'Spawn Crate',
        x: 24,
        y: 82,
        color: '#7e22ce',
        textColor: '#ffffff',
        action: {
          type: 'spawnPrefab',
          prefabName: 'Magic Crate',
        },
      },
    ],
  };
}

/**
 * チュートリアル 2: スイッチ＆UIボタン連動パズル
 */
function createSwitchPuzzleScene(): SceneJSON {
  const floorL = createEntity({
    id: 'puz_floor_l',
    name: 'Left Floor',
    tag: 'ground',
    transform: { x: -5, y: -2, z: 0, width: 8, height: 1, depth: 5 },
    renderable: { type: 'box3d', color: '#334155' },
    isStatic: true,
  });
  const floorR = createEntity({
    id: 'puz_floor_r',
    name: 'Right Floor',
    tag: 'ground',
    transform: { x: 6, y: -2, z: 0, width: 8, height: 1, depth: 5 },
    renderable: { type: 'box3d', color: '#334155' },
    isStatic: true,
  });
  const bridge = createEntity({
    id: 'puz_bridge',
    name: 'SecretBridge',
    tag: 'ground',
    transform: { x: 0.5, y: -6, z: 0, width: 3.4, height: 0.8, depth: 4 },
    renderable: { type: 'box3d', color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.8 },
    isStatic: true,
  });
  const wall = createEntity({
    id: 'puz_wall',
    name: 'VaultDoor',
    tag: 'door',
    transform: { x: 6.5, y: 0.5, z: 0, width: 0.8, height: 4, depth: 4.5 },
    renderable: { type: 'box3d', color: '#f97316', emissive: '#c2410c', emissiveIntensity: 0.6 },
    isStatic: true,
  });
  const player = createEntity({
    id: 'puz_player',
    name: 'Solver',
    tag: 'player',
    transform: { x: -6.5, y: 0, z: 0, width: 0.9, height: 1.2, depth: 0.9 },
    renderable: { type: 'box3d', color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.5 },
    gravityScale: 1,
    components: {
      playerControl: { mode: 'platformer', moveSpeed: 6.8, jumpForce: 11.5 },
    },
  });
  const sw = createEntity({
    id: 'puz_sw',
    name: 'Door Switch',
    tag: 'switch',
    transform: { x: 4.2, y: -1.35, z: 0, width: 1.4, height: 0.3, depth: 1.6 },
    renderable: { type: 'box3d', color: '#fb923c', emissive: '#ea580c', emissiveIntensity: 1.4 },
    isStatic: true,
    isTrigger: true,
    components: {
      triggerAction: {
        targetName: 'VaultDoor',
        action: 'destroy',
        amount: 1,
        once: true,
      },
    },
  });
  const goal = createEntity({
    id: 'puz_goal',
    name: 'Goal',
    tag: 'goal',
    transform: { x: 8.6, y: 0, z: 0, width: 1.2, height: 2.8, depth: 1.2 },
    renderable: { type: 'box3d', color: '#34d399', emissive: '#10b981', emissiveIntensity: 1.7 },
    isStatic: true,
    isTrigger: true,
    components: { goal: { requireAllCollectibles: false, bonusScore: 500 } },
  });

  return {
    version: 2,
    environment: { ...DEFAULT_ENVIRONMENT },
    entities: [floorL, floorR, bridge, wall, player, sw, goal].map(serializeEntity),
    uiWidgets: [
      {
        id: 'puz_ui_bridge',
        type: 'button',
        label: 'Raise Bridge (UI)',
        x: 4,
        y: 82,
        color: '#0284c7',
        textColor: '#ffffff',
        action: {
          type: 'triggerTarget',
          targetName: 'SecretBridge',
          targetAction: 'moveUp',
          amount: 4,
        },
      },
      {
        id: 'puz_ui_hint',
        type: 'label',
        label: '1. 左下ボタンで橋を上げる → 2. オレンジのスイッチで扉破壊',
        x: 4,
        y: 14,
        color: 'rgba(15, 23, 42, 0.85)',
        textColor: '#e2e8f0',
      },
    ],
  };
}

/**
 * チュートリアル 3: 3D シューティング & Prefab スポーン
 */
function createShooterArenaScene(): SceneJSON {
  const arena = createEntity({
    id: 'sht_arena',
    name: 'Arena Floor',
    tag: 'ground',
    transform: { x: 0, y: -1, z: 0, width: 22, height: 1, depth: 16 },
    renderable: { type: 'box3d', color: '#1e293b' },
    isStatic: true,
  });
  const player = createEntity({
    id: 'sht_player',
    name: 'Blaster Hero',
    tag: 'player',
    transform: { x: -6, y: 0.4, z: 0, rotationY: Math.PI / 2, width: 1, height: 1.2, depth: 1 },
    renderable: { type: 'box3d', color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.6 },
    gravityScale: 1,
    components: {
      playerControl: { mode: '3d', moveSpeed: 7.5, jumpForce: 11 },
      spawner: {
        key: 'KeyF',
        prefabName: '',
        aimMode: 'facing',
        speedX: 18,
        speedY: 0,
        speedZ: 0,
        cooldown: 0.2,
        lifetime: 2.0,
        destroyTargetTag: 'enemy',
      },
    },
  });

  const makeTarget = (idx: number, x: number, z: number) =>
    createEntity({
      id: `sht_enemy_${idx}`,
      name: `Target Drone ${idx}`,
      tag: 'enemy',
      transform: { x, y: 0.6, z, width: 1.1, height: 1.1, depth: 1.1 },
      renderable: { type: 'sphere3d', color: '#f43f5e', emissive: '#e11d48', emissiveIntensity: 1.1 },
      gravityScale: 0,
      isStatic: false,
      components: {
        patrol: { axis: 'z', range: 4.5, speed: 3.0 + idx * 0.5, dir: idx % 2 === 0 ? 1 : -1 },
        hazard: { stompToDefeat: false, stompBounce: 8, score: 200 },
      },
    });

  const prefabDrone = makeTarget(99, 5, 0);

  return {
    version: 2,
    environment: {
      ...DEFAULT_ENVIRONMENT,
      backgroundColor: '#090d16',
      skyPreset: 'sunset',
      bgmPreset: 'adventure',
      fogEnabled: true,
      fogColor: '#1e1b4b',
      fogNear: 18,
      fogFar: 55,
    },
    entities: [
      arena,
      player,
      makeTarget(1, 3, -2),
      makeTarget(2, 6, 2),
      makeTarget(3, 8, -1),
    ].map(serializeEntity),
    prefabs: [{ name: 'Target Drone', entity: serializeEntity(prefabDrone) }],
    uiWidgets: [
      {
        id: 'sht_ui_spawn',
        type: 'button',
        label: '+ Spawn Enemy Prefab',
        x: 4,
        y: 82,
        color: '#e11d48',
        textColor: '#ffffff',
        action: { type: 'spawnPrefab', prefabName: 'Target Drone' },
      },
      {
        id: 'sht_ui_hp',
        type: 'bar',
        label: 'SHIELD',
        x: 4,
        y: 14,
        color: '#38bdf8',
        textColor: '#ffffff',
        maxValue: 100,
        currentValue: 100,
      },
    ],
  };
}

/**
 * チュートリアル 4: ゼロから作る 3 ステップ実習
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
 * チュートリアル 5: 2D ↔ 3D 視点切替パズル（FEZ / ペーパーマリオ風）
 * 2D視点では壁に塞がれて見えるが、3Dへドリーズームすると奥行き(Z軸)に隠し通路とスイッチが現れる。
 */
function createPerspectivePuzzleScene(): SceneJSON {
  const frontFloor = createEntity({
    id: 'persp_floor_front',
    name: 'Front Road',
    tag: 'ground',
    transform: { x: 0, y: -2, z: 0, width: 18, height: 1, depth: 3.5 },
    renderable: { type: 'box3d', color: '#334155' },
    isStatic: true,
  });

  // 2D視点で正面を完全に塞ぐ壁
  const blockerWall = createEntity({
    id: 'persp_wall',
    name: 'Blocker Wall',
    tag: 'wall',
    transform: { x: 0, y: 0.5, z: 0, width: 1.5, height: 4.5, depth: 3.2 },
    renderable: { type: 'box3d', color: '#f97316', emissive: '#9a3412', emissiveIntensity: 0.4 },
    isStatic: true,
  });

  // 奥行き方向 (z = -4) に隠された迂回ルート
  const hiddenBridgeL = createEntity({
    id: 'persp_side_l',
    name: 'Hidden Entry',
    tag: 'ground',
    transform: { x: -4.5, y: -2, z: -2.8, width: 3.0, height: 1, depth: 3.0 },
    renderable: { type: 'box3d', color: '#0ea5e9', emissive: '#0284c7', emissiveIntensity: 0.5 },
    isStatic: true,
  });
  const hiddenBackPath = createEntity({
    id: 'persp_back_path',
    name: 'Hidden Back Path',
    tag: 'ground',
    transform: { x: 0, y: -2, z: -4.2, width: 12, height: 1, depth: 2.6 },
    renderable: { type: 'box3d', color: '#0ea5e9', emissive: '#0284c7', emissiveIntensity: 0.65 },
    isStatic: true,
  });
  const hiddenBridgeR = createEntity({
    id: 'persp_side_r',
    name: 'Hidden Exit',
    tag: 'ground',
    transform: { x: 4.5, y: -2, z: -2.8, width: 3.0, height: 1, depth: 3.0 },
    renderable: { type: 'box3d', color: '#0ea5e9', emissive: '#0284c7', emissiveIntensity: 0.5 },
    isStatic: true,
  });

  const secretCoin = createEntity({
    id: 'persp_coin',
    name: 'Hidden Coin',
    tag: 'coin',
    transform: { x: 0, y: -0.6, z: -4.2, width: 0.75, height: 0.75, depth: 0.75 },
    renderable: { type: 'sphere3d', color: '#fde047', emissive: '#f59e0b', emissiveIntensity: 1.6 },
    isStatic: true,
    isTrigger: true,
    components: {
      collectible: { score: 300, destroyOnCollect: true },
      spinner: { speedX: 0, speedY: 4, speedZ: 0 },
    },
  });

  const player = createEntity({
    id: 'persp_player',
    name: 'Dimension Hero',
    tag: 'player',
    transform: { x: -6.5, y: 0, z: 0, width: 0.9, height: 1.2, depth: 0.9 },
    renderable: { type: 'box3d', color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.5 },
    gravityScale: 1,
    components: {
      playerControl: { mode: '3d', moveSpeed: 6.5, jumpForce: 11 },
    },
  });

  const goal = createEntity({
    id: 'persp_goal',
    name: 'Goal',
    tag: 'goal',
    transform: { x: 6.8, y: 0, z: 0, width: 1.2, height: 2.8, depth: 1.2 },
    renderable: { type: 'box3d', color: '#34d399', emissive: '#10b981', emissiveIntensity: 1.7 },
    isStatic: true,
    isTrigger: true,
    components: { goal: { requireAllCollectibles: false, bonusScore: 500 } },
  });

  return {
    version: 2,
    environment: { ...DEFAULT_ENVIRONMENT, skyPreset: 'sunset', bgmPreset: 'chill' },
    entities: [
      frontFloor,
      blockerWall,
      hiddenBridgeL,
      hiddenBackPath,
      hiddenBridgeR,
      secretCoin,
      player,
      goal,
    ].map(serializeEntity),
    uiWidgets: [
      {
        id: 'persp_ui_toggle',
        type: 'button',
        label: '🔄 2D ↔ 3D 視点切替',
        x: 4,
        y: 82,
        color: '#0284c7',
        textColor: '#ffffff',
        action: { type: 'toggleCamera' },
      },
    ],
  };
}

/**
 * チュートリアル 6: Rapier3D 物理積み木タワー実験室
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
 * チュートリアル 7: 3Dモデル(.glb) & ドット絵スプライト導入ガイド
 * 4フレームのインライン SVG スプライトシートを標準搭載し、即座に UV アニメーションを確認可能。
 */
const SAMPLE_SPRITESHEET_DATA_URL =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="64" viewBox="0 0 256 64">
      <rect width="64" height="64" x="0" fill="#0f172a"/>
      <rect x="20" y="16" width="24" height="24" fill="#38bdf8"/>
      <rect x="24" y="22" width="5" height="5" fill="#0f172a"/><rect x="35" y="22" width="5" height="5" fill="#0f172a"/>
      <rect x="20" y="42" width="8" height="12" fill="#0284c7"/><rect x="36" y="42" width="8" height="12" fill="#0284c7"/>

      <rect width="64" height="64" x="64" fill="#0f172a"/>
      <rect x="84" y="12" width="24" height="24" fill="#22d3ee"/>
      <rect x="88" y="18" width="5" height="5" fill="#0f172a"/><rect x="99" y="18" width="5" height="5" fill="#0f172a"/>
      <rect x="82" y="38" width="8" height="14" fill="#0891b2"/><rect x="102" y="38" width="8" height="10" fill="#0891b2"/>

      <rect width="64" height="64" x="128" fill="#0f172a"/>
      <rect x="148" y="16" width="24" height="24" fill="#34d399"/>
      <rect x="152" y="22" width="5" height="5" fill="#0f172a"/><rect x="163" y="22" width="5" height="5" fill="#0f172a"/>
      <rect x="148" y="42" width="8" height="12" fill="#059669"/><rect x="164" y="42" width="8" height="12" fill="#059669"/>

      <rect width="64" height="64" x="192" fill="#0f172a"/>
      <rect x="212" y="12" width="24" height="24" fill="#a855f7"/>
      <rect x="216" y="18" width="5" height="5" fill="#0f172a"/><rect x="227" y="18" width="5" height="5" fill="#0f172a"/>
      <rect x="210" y="38" width="8" height="10" fill="#7e22ce"/><rect x="230" y="38" width="8" height="14" fill="#7e22ce"/>
    </svg>`
  );

function createAssetImportLabScene(): SceneJSON {
  const floor = createEntity({
    id: 'asset_floor',
    name: 'Gallery Floor',
    tag: 'ground',
    transform: { x: 0, y: -1.5, z: 0, width: 18, height: 1, depth: 12 },
    renderable: { type: 'box3d', color: '#1e293b' },
    isStatic: true,
  });

  const spriteBoard = createEntity({
    id: 'asset_sprite',
    name: 'Animated Sprite2D',
    tag: 'sprite',
    transform: { x: -3.5, y: 0.6, z: 0, width: 2.6, height: 2.6, depth: 0.2 },
    renderable: {
      type: 'plane2d',
      color: '#ffffff',
      textureUrl: SAMPLE_SPRITESHEET_DATA_URL,
      pixelated: true,
      spriteSheet: { cols: 4, rows: 1, frame: 0, fps: 4, loop: true, playing: true },
    },
    isStatic: true,
    isTrigger: true,
  });

  const modelSlot = createEntity({
    id: 'asset_model_slot',
    name: 'GLB Model Slot',
    tag: 'model',
    transform: { x: 3.5, y: 0.4, z: 0, width: 2.0, height: 2.0, depth: 2.0 },
    renderable: {
      type: 'model3d',
      color: '#38bdf8',
      animationClip: '*',
      animationSpeed: 1,
    },
    isStatic: true,
  });

  const light = createEntity({
    id: 'asset_light',
    name: 'Gallery Lamp',
    tag: 'light',
    transform: { x: 0, y: 4.0, z: 2.5, width: 0.45, height: 0.45, depth: 0.45 },
    renderable: { type: 'pointLight', color: '#ffffff', lightIntensity: 24, lightDistance: 26 },
    isStatic: true,
    isTrigger: true,
  });

  return {
    version: 2,
    environment: { ...DEFAULT_ENVIRONMENT, ambientIntensity: 0.85 },
    entities: [floor, spriteBoard, modelSlot, light].map(serializeEntity),
  };
}

/**
 * チュートリアル 8: 夜のネオン迷路（懐中電灯 PointLight 親子追従 + Bloom + Fog）
 */
function createNeonNightMazeScene(): SceneJSON {
  const floor = createEntity({
    id: 'maze_floor',
    name: 'Dark Floor',
    tag: 'ground',
    transform: { x: 0, y: -1, z: 0, width: 22, height: 1, depth: 20 },
    renderable: { type: 'box3d', color: '#1e293b' },
    isStatic: true,
  });

  const walls = [
    { name: 'Maze N', x: 0, z: -9.5, w: 22, d: 1 },
    { name: 'Maze S', x: 0, z: 9.5, w: 22, d: 1 },
    { name: 'Maze W', x: -10.5, z: 0, w: 1, d: 20 },
    { name: 'Maze E', x: 10.5, z: 0, w: 1, d: 20 },
    { name: 'Inner Wall 1', x: -4, z: 2, w: 1, d: 12 },
    { name: 'Inner Wall 2', x: 1, z: -2, w: 1, d: 12 },
    { name: 'Inner Wall 3', x: 5.5, z: 2, w: 1, d: 12 },
  ].map((w, i) =>
    createEntity({
      id: `maze_wall_${i}`,
      name: w.name,
      tag: 'wall',
      transform: { x: w.x, y: 1.0, z: w.z, width: w.w, height: 3.0, depth: w.d },
      renderable: {
        type: 'box3d',
        color: '#312e81',
        emissive: '#4f46e5',
        emissiveIntensity: 0.35,
      },
      isStatic: true,
    })
  );

  const player = createEntity({
    id: 'maze_player',
    name: 'Explorer',
    tag: 'player',
    transform: { x: -7.5, y: 0.4, z: 6.5, width: 0.9, height: 1.2, depth: 0.9 },
    renderable: { type: 'box3d', color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.9 },
    gravityScale: 1,
    components: {
      playerControl: { mode: '3d', moveSpeed: 7.2, jumpForce: 10 },
    },
  });

  // プレイヤーに親子付けされた懐中電灯 PointLight
  const flashlight = createEntity({
    id: 'maze_flashlight',
    name: 'Player Flashlight',
    tag: 'light',
    parentId: player.id,
    transform: { x: -7.5, y: 2.3, z: 6.5, width: 0.35, height: 0.35, depth: 0.35 },
    renderable: { type: 'pointLight', color: '#fef08a', lightIntensity: 32, lightDistance: 16 },
    isStatic: true,
    isTrigger: true,
  });

  const goal = createEntity({
    id: 'maze_goal',
    name: 'Neon Exit',
    tag: 'goal',
    transform: { x: 8.0, y: 0.8, z: -6.5, width: 1.4, height: 2.6, depth: 1.4 },
    renderable: { type: 'box3d', color: '#34d399', emissive: '#10b981', emissiveIntensity: 2.2 },
    isStatic: true,
    isTrigger: true,
    components: { goal: { requireAllCollectibles: false, bonusScore: 800 } },
  });

  const goalLight = createEntity({
    id: 'maze_goal_light',
    name: 'Exit Glow',
    tag: 'light',
    transform: { x: 8.0, y: 3.0, z: -6.5, width: 0.4, height: 0.4, depth: 0.4 },
    renderable: { type: 'pointLight', color: '#34d399', lightIntensity: 24, lightDistance: 14 },
    isStatic: true,
    isTrigger: true,
  });

  return {
    version: 2,
    environment: {
      ...DEFAULT_ENVIRONMENT,
      backgroundColor: '#03050c',
      fogEnabled: true,
      fogColor: '#03050c',
      fogNear: 10,
      fogFar: 32,
      ambientIntensity: 0.12,
    },
    entities: [floor, ...walls, player, flashlight, goal, goalLight].map(serializeEntity),
  };
}

/**
 * チュートリアル 13: マイクラ風の広大ボクセル世界（多バイオーム＋村＋牧場＋山脈＋羊＆山ヤギ）
 */
function getCharacterPresetAppearance(presetId: string): CharacterAppearance {
  const found = CHARACTER_PRESETS.find((p) => p.id === presetId);
  return { ...(found ? found.appearance : CHARACTER_PRESETS[0].appearance) };
}

function createNativeBlockaCraftScene(): SceneJSON {
  const entities: Entity[] = [];
  const placed = new Set<string>();
  let idx = 0;

  const keyOf = (x: number, y: number, z: number) => `${x},${y},${z}`;

  const addBlock = (x: number, y: number, z: number, preset: VoxelBlockPreset) => {
    const k = keyOf(x, y, z);
    if (placed.has(k)) return;
    placed.add(k);
    entities.push(
      createEntity({
        id: `mc_blk_${idx++}`,
        name: VOXEL_BLOCK_META[preset].name,
        tag: 'voxel',
        transform: { x, y, z, width: 1, height: 1, depth: 1 },
        renderable: {
          type: 'box3d',
          color: VOXEL_BLOCK_META[preset].particleColor,
          blockPreset: preset,
        },
        isStatic: true,
      })
    );
  };

  const addDecorBlock = (
    id: string,
    name: string,
    tag: 'terrain' | 'decor' | 'water',
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    color: string,
    opts?: { isTrigger?: boolean; opacity?: number; roughness?: number }
  ) => {
    entities.push(
      createEntity({
        id,
        name,
        tag,
        transform: { x, y, z, width, height, depth },
        renderable: {
          type: 'box3d',
          color,
          opacity: opts?.opacity,
          roughness: opts?.roughness ?? 0.92,
          castShadow: tag !== 'water' && tag !== 'decor',
          receiveShadow: tag !== 'water',
        },
        isStatic: true,
        isTrigger: opts?.isTrigger ?? false,
      })
    );
  };

  const GRID_MIN_X = -17;
  const GRID_MAX_X = 16;
  const GRID_MIN_Z = -17;
  const GRID_MAX_Z = 16;

  const riverCenterX = (z: number) => -7.2 + Math.sin(z * 0.18) * 1.4;

  // Deterministic heightmap for playable 34×34 destructible valley
  const getHeight = (x: number, z: number): number => {
    // Flat central meadow for spawn, sheep pasture, and cottage
    if (x >= -4 && x <= 10 && z >= -1 && z <= 12) return 0;
    // Flat west watchtower hill plateau
    if (x >= -15 && x <= -10 && z >= -15 && z <= -10) return 2;

    // Winding river on west-center
    const rDist = Math.abs(x - riverCenterX(z));
    if (rDist < 1.55) return -1;
    if (rDist < 2.35) return 0;

    // Steep rocky Goat Mountain in northeast
    const mx = x - 11.5;
    const mz = z + 10.5;
    const mDist = Math.hypot(mx, mz);
    if (mDist < 9.2) {
      if (mDist < 2.6) return 6;
      if (mDist < 4.5) return 5;
      if (mDist < 6.4) return 4;
      if (mDist < 7.8) return 2;
      return 1;
    }

    // Gentle rolling forest hills in northwest & southwest
    const hillWave =
      Math.sin(x * 0.24 + 0.6) * Math.cos(z * 0.22 - 0.3) * 1.6 +
      Math.cos((x - z) * 0.16) * 0.8;
    if (x < -9 && z < -2) {
      return Math.max(1, Math.min(3, Math.round(1.6 + hillWave * 0.65)));
    }
    if (x < -9 && z >= 6) {
      return Math.max(0, Math.min(2, Math.round(0.8 + hillWave * 0.6)));
    }
    if (z <= -12 && x >= -2 && x <= 5) {
      return Math.max(0, Math.min(3, Math.round(1.2 + hillWave * 0.7)));
    }
    return Math.max(0, Math.min(2, Math.round(0.25 + hillWave * 0.55)));
  };

  // Precompute heights for gap-free neighbor filling
  const heights = new Map<string, number>();
  for (let x = GRID_MIN_X; x <= GRID_MAX_X; x++) {
    for (let z = GRID_MIN_Z; z <= GRID_MAX_Z; z++) {
      heights.set(`${x},${z}`, getHeight(x, z));
    }
  }
  const hAt = (x: number, z: number) => heights.get(`${x},${z}`) ?? 0;

  // 1. Playable 34×34 destructible multi-biome voxel valley (zero hollow cliffs)
  for (let x = GRID_MIN_X; x <= GRID_MAX_X; x++) {
    for (let z = GRID_MIN_Z; z <= GRID_MAX_Z; z++) {
      const h = hAt(x, z);
      const rDist = Math.abs(x - riverCenterX(z));
      const isRiverBed = h === -1;
      const isBank = !isRiverBed && rDist < 2.45;
      const isMountain = h >= 4;
      const isRockyLedge = h >= 3 && x >= 4 && z <= -3;

      let topPreset: VoxelBlockPreset = 'grass';
      if (isRiverBed || isBank) topPreset = 'sand';
      else if (isMountain) topPreset = (x + z) % 3 === 0 ? 'cobblestone' : 'stone';
      else if (isRockyLedge) topPreset = 'cobblestone';

      addBlock(x, h, z, topPreset);

      // Fill exposed cliff faces down to lowest neighbor height (down to y=-1)
      const minNeighbor = Math.min(
        hAt(x - 1, z),
        hAt(x + 1, z),
        hAt(x, z - 1),
        hAt(x, z + 1)
      );
      const fillBottom = Math.max(-1, Math.min(h - 1, minNeighbor));
      for (let fy = h - 1; fy >= fillBottom; fy--) {
        addBlock(x, fy, z, h >= 3 ? 'stone' : 'dirt');
      }
    }
  }

  // Water ribbon along the winding river inside the playable valley
  for (let z = GRID_MIN_Z; z <= GRID_MAX_Z; z += 4) {
    const cx = riverCenterX(z + 1.5);
    addDecorBlock(
      `mc_river_water_${z}`,
      'River Water',
      'water',
      cx,
      -0.25,
      z + 1.5,
      5.4,
      0.5,
      4.4,
      '#38bdf8',
      { isTrigger: true, opacity: 0.72, roughness: 0.15 }
    );
  }

  // 2. Oak tree builder
  const buildOakTree = (tx: number, tz: number, trunkH = 3) => {
    const baseY = hAt(tx, tz);
    if (baseY < 0 || baseY >= 4) return;
    for (let dy = 1; dy <= trunkH; dy++) {
      addBlock(tx, baseY + dy, tz, 'wood');
    }
    const crownY = baseY + trunkH;
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
        if (dx === 0 && dz === 0) continue;
        addBlock(tx + dx, crownY, tz + dz, 'leaves');
      }
    }
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        addBlock(tx + dx, crownY + 1, tz + dz, 'leaves');
      }
    }
    addBlock(tx, crownY + 2, tz, 'leaves');
  };

  // 10 varied oak trees across meadows & hills (away from cottage, pasture, bridge, watchtower)
  const treeSpots: ReadonlyArray<readonly [number, number, number]> = [
    [-14, 12, 4],
    [-13, 5, 3],
    [-15, -1, 4],
    [-13, -6, 3],
    [-2, -9, 4],
    [2, -13, 3],
    [13, 12, 4],
    [14, 6, 3],
    [13, 0, 4],
    [9, 13, 3],
  ];
  for (const [tx, tz, th] of treeSpots) {
    buildOakTree(tx, tz, th);
  }

  // 3. Cozy 5×5 Starter Cottage (x: 4..8, z: 0..4, y=0 plateau) with porch, glass & glowstone
  const cx0 = 4;
  const cz0 = 0;
  for (let dx = 0; dx <= 4; dx++) {
    for (let dz = 0; dz <= 4; dz++) {
      addBlock(cx0 + dx, 0, cz0 + dz, 'cobblestone');
      const isEdge = dx === 0 || dx === 4 || dz === 0 || dz === 4;
      const isCorner = (dx === 0 || dx === 4) && (dz === 0 || dz === 4);
      const isDoor = dx === 0 && dz === 2;
      const isWindow =
        (dz === 4 && dx === 2) ||
        (dz === 0 && dx === 2) ||
        (dx === 4 && dz === 2);

      if (isEdge && !isDoor) {
        addBlock(cx0 + dx, 1, cz0 + dz, isCorner ? 'wood' : 'planks');
        addBlock(
          cx0 + dx,
          2,
          cz0 + dz,
          isCorner ? 'wood' : isWindow ? 'glass' : 'planks'
        );
        addBlock(cx0 + dx, 3, cz0 + dz, isCorner ? 'wood' : 'planks');
      }
      // Roof base
      if (isEdge) {
        addBlock(cx0 + dx, 4, cz0 + dz, 'wood');
      }
    }
  }
  // Stepped gable roof + interior glowstone ceiling light
  for (let dx = 1; dx <= 3; dx++) {
    for (let dz = 1; dz <= 3; dz++) {
      addBlock(cx0 + dx, 4, cz0 + dz, 'planks');
      addBlock(cx0 + dx, 5, cz0 + dz, 'wood');
    }
  }
  addBlock(cx0 + 2, 6, cz0 + 2, 'glowstone');
  addBlock(cx0 + 2, 3, cz0 + 2, 'glowstone');
  // Porch lamp beside cottage entrance
  addBlock(cx0 - 1, 1, cz0 + 1, 'wood');
  addBlock(cx0 - 1, 2, cz0 + 1, 'glowstone');
  addBlock(cx0 - 1, 0, cz0 + 2, 'cobblestone');
  addBlock(cx0 - 1, 0, cz0 + 3, 'cobblestone');

  // 4. Fenced Sheep Pasture in central-left meadow (x: -4..1, z: 0..5)
  for (let px = -4; px <= 1; px++) {
    for (let pz = 0; pz <= 5; pz++) {
      const isEdge = px === -4 || px === 1 || pz === 0 || pz === 5;
      if (!isEdge) continue;
      // Wide open gate on south side (facing player)
      if (pz === 5 && (px === -2 || px === -1)) continue;
      const isPost = (px === -4 || px === 1) && (pz === 0 || pz === 5);
      addBlock(px, 1, pz, isPost ? 'wood' : 'planks');
      if (isPost) {
        addBlock(px, 2, pz, 'glowstone');
      }
    }
  }

  // 5. Wooden Plank Bridge across the winding river (z: 2..4, x: -10..-5)
  for (let bx = -10; bx <= -5; bx++) {
    for (let bz = 2; bz <= 4; bz++) {
      addBlock(bx, 1, bz, 'planks');
      if (bz === 2 || bz === 4) {
        if (bx === -10 || bx === -5) {
          addBlock(bx, 2, bz, 'wood');
          addBlock(bx, 3, bz, 'glowstone');
        }
      }
    }
  }

  // 6. Cobblestone Watchtower on northwest hill plateau (x: -13..-11, z: -13..-11, baseY=2)
  const wx0 = -13;
  const wz0 = -13;
  const wy0 = 2;
  for (let dx = 0; dx <= 2; dx++) {
    for (let dz = 0; dz <= 2; dz++) {
      const isEdge = dx === 0 || dx === 2 || dz === 0 || dz === 2;
      if (isEdge) {
        for (let wy = 1; wy <= 5; wy++) {
          const isDoor = dz === 2 && dx === 1 && wy <= 2;
          const isSlit = wy === 4 && ((dx === 1 && dz === 0) || (dz === 1 && dx === 2));
          if (!isDoor && !isSlit) {
            addBlock(wx0 + dx, wy0 + wy, wz0 + dz, wy === 5 ? 'planks' : 'cobblestone');
          }
        }
      }
      addBlock(wx0 + dx, wy0 + 6, wz0 + dz, 'planks');
    }
  }
  addBlock(wx0, wy0 + 7, wz0, 'cobblestone');
  addBlock(wx0 + 2, wy0 + 7, wz0, 'cobblestone');
  addBlock(wx0, wy0 + 7, wz0 + 2, 'cobblestone');
  addBlock(wx0 + 2, wy0 + 7, wz0 + 2, 'cobblestone');
  addBlock(wx0 + 1, wy0 + 7, wz0 + 1, 'glowstone');

  // 7. Vast unbreakable foundation + scenic outer Minecraft horizon (±18m to ±110m)
  addDecorBlock(
    'mc_bedrock_foundation',
    'Bedrock Foundation',
    'terrain',
    0,
    -2,
    0,
    220,
    1,
    220,
    '#1f2937'
  );
  // Wide lush outer plains surrounding the destructible valley (valley spans [-17.5..16.5])
  addDecorBlock('mc_outer_north', 'Outer Plains North', 'terrain', 0, -0.5, -64.5, 220, 1.0, 94, '#4ea832');
  addDecorBlock('mc_outer_south', 'Outer Plains South', 'terrain', 0, -0.5, 63.5, 220, 1.0, 94, '#56b538');
  addDecorBlock('mc_outer_west', 'Outer Plains West', 'terrain', -64.5, -0.5, -0.5, 94, 1.0, 34, '#4d9f31');
  addDecorBlock('mc_outer_east', 'Outer Plains East', 'terrain', 63.5, -0.5, -0.5, 94, 1.0, 34, '#4d9f31');
  // Far shimmering outer ocean bay
  addDecorBlock('mc_outer_sea', 'Outer Ocean', 'water', 78, -0.15, 58, 66, 0.4, 70, '#0ea5e9', {
    isTrigger: true,
    opacity: 0.78,
    roughness: 0.12,
  });

  // Towering distant stepped snow-capped mountain ranges (north, east, west horizons)
  const distantMountains: ReadonlyArray<{
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    snow?: boolean;
  }> = [
    { x: -48, z: -56, w: 34, h: 16, d: 28, snow: true },
    { x: -12, z: -64, w: 42, h: 22, d: 32, snow: true },
    { x: 30, z: -58, w: 38, h: 26, d: 30, snow: true },
    { x: 64, z: -38, w: 30, h: 20, d: 34, snow: true },
    { x: 66, z: 2, w: 28, h: 14, d: 30, snow: false },
    { x: -64, z: -20, w: 28, h: 15, d: 34, snow: false },
    { x: -62, z: 26, w: 26, h: 11, d: 30, snow: false },
    { x: -24, z: 68, w: 36, h: 14, d: 26, snow: false },
    { x: 24, z: 72, w: 32, h: 12, d: 24, snow: false },
  ];
  distantMountains.forEach((m, i) => {
    addDecorBlock(`mc_dist_mt_${i}`, `Distant Mountain ${i + 1}`, 'terrain', m.x, m.h * 0.5 - 0.5, m.z, m.w, m.h, m.d, '#64748b');
    addDecorBlock(`mc_dist_mt_mid_${i}`, `Mountain Ledge ${i + 1}`, 'terrain', m.x, m.h * 0.9, m.z, m.w * 0.68, m.h * 0.42, m.d * 0.68, '#475569');
    if (m.snow) {
      addDecorBlock(`mc_dist_mt_snow_${i}`, `Snow Peak ${i + 1}`, 'terrain', m.x, m.h * 1.16, m.z, m.w * 0.46, m.h * 0.28, m.d * 0.46, '#f1f5f9');
    }
  });

  // Distant blocky forest clusters on outer plains
  const distantTrees: ReadonlyArray<readonly [number, number]> = [
    [-26, -24], [-34, -18], [-28, 22], [-36, 30], [24, -22], [32, -16], [28, 24], [38, 18], [4, -30], [-4, 28],
  ];
  distantTrees.forEach(([tx, tz], i) => {
    addDecorBlock(`mc_dist_trunk_${i}`, 'Distant Trunk', 'decor', tx, 2.5, tz, 1.4, 5, 1.4, '#6e4c2e', { isTrigger: true });
    addDecorBlock(`mc_dist_leaf_${i}`, 'Distant Canopy', 'decor', tx, 6.2, tz, 5.2, 3.6, 5.2, '#2f7d24', { isTrigger: true });
  });

  // 10 Floating white blocky Minecraft clouds
  const cloudSpots: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [-34, 28, -42, 18, 10],
    [4, 29, -36, 22, 12],
    [38, 27, -28, 16, 10],
    [-22, 26, -8, 15, 9],
    [18, 30, -6, 20, 11],
    [-46, 28, 18, 18, 10],
    [-6, 27, 22, 16, 9],
    [36, 28, 26, 20, 12],
    [12, 29, 52, 22, 10],
    [-30, 27, 54, 16, 9],
  ];
  cloudSpots.forEach(([x, y, z, w, d], i) => {
    addDecorBlock(`mc_cloud_${i}`, `Blocky Cloud ${i + 1}`, 'decor', x, y, z, w, 2.2, d, '#ffffff', {
      isTrigger: true,
      opacity: 0.92,
      roughness: 1.0,
    });
  });

  // 8. 7 Roaming Sheep (羊) & Mountain Goats (ヤギ)
  const animalConfigs: ReadonlyArray<{
    id: string;
    name: string;
    presetId: 'sheep_white' | 'sheep_pink' | 'mountain_goat';
    x: number;
    z: number;
    axis: 'x' | 'z';
    range: number;
    speed: number;
    yOverride?: number;
  }> = [
    { id: 'mc_sheep_1', name: 'White Sheep A', presetId: 'sheep_white', x: -1.8, z: 1.9, axis: 'x', range: 0.9, speed: 1.5 },
    { id: 'mc_sheep_2', name: 'White Sheep B', presetId: 'sheep_white', x: -0.6, z: 2.6, axis: 'z', range: 0.9, speed: 1.4 },
    { id: 'mc_sheep_3', name: 'Pink Sheep', presetId: 'sheep_pink', x: -1.8, z: 3.5, axis: 'x', range: 0.8, speed: 1.6 },
    { id: 'mc_sheep_4', name: 'Meadow Sheep', presetId: 'sheep_white', x: 1.2, z: 7.4, axis: 'x', range: 2.2, speed: 1.7 },
    { id: 'mc_goat_1', name: 'Mountain Goat A', presetId: 'mountain_goat', x: 11.5, z: -10.5, axis: 'x', range: 1.4, speed: 2.2 },
    { id: 'mc_goat_2', name: 'Mountain Goat B', presetId: 'mountain_goat', x: 8.8, z: -9.5, axis: 'z', range: 1.3, speed: 2.4 },
    { id: 'mc_goat_3', name: 'Cliff Goat', presetId: 'mountain_goat', x: 14.5, z: -6.8, axis: 'z', range: 1.0, speed: 2.1 },
  ];

  for (const cfg of animalConfigs) {
    const app = getCharacterPresetAppearance(cfg.presetId);
    const groundY = cfg.yOverride ?? hAt(Math.round(cfg.x), Math.round(cfg.z));
    entities.push(
      createEntity({
        id: cfg.id,
        name: cfg.name,
        tag: 'animal',
        transform: {
          x: cfg.x,
          y: groundY + 1.15,
          z: cfg.z,
          width: 0.9,
          height: 1.15,
          depth: 1.25,
        },
        renderable: {
          type: 'character3d',
          color: app.shirtColor,
          character: app,
        },
        gravityScale: 1,
        isStatic: false,
        components: {
          patrol: {
            axis: cfg.axis,
            range: cfg.range,
            speed: cfg.speed,
            origin: cfg.axis === 'x' ? cfg.x : cfg.z,
            dir: 1,
          },
        },
      })
    );
  }

  // 9. First-person Minecraft player (looking north across pasture, river bridge, cottage, and goat mountain)
  const playerSpawnY = hAt(0, 10) + 1.6;
  const player = createEntity({
    id: 'mc_player',
    name: 'Craft Player',
    tag: 'player',
    transform: { x: 0, y: playerSpawnY, z: 10, width: 0.7, height: 1.5, depth: 0.7 },
    renderable: { type: 'box3d', color: '#38bdf8' },
    gravityScale: 1,
    isStatic: false,
    components: {
      playerControl: { mode: 'fps', moveSpeed: 6.0, jumpForce: 10.0, flyMode: false },
      voxelBuilder: { activeBlock: 'grass', allowBreak: true, allowPlace: true },
    },
  });
  entities.push(player);

  return {
    version: 2,
    environment: {
      ...DEFAULT_ENVIRONMENT,
      backgroundColor: '#7db8ff',
      skyPreset: 'day',
      bgmPreset: 'chill',
      fogEnabled: true,
      fogColor: '#a8d5ff',
      fogNear: 52,
      fogFar: 175,
      ambientIntensity: 0.95,
    },
    entities: entities.map(serializeEntity),
    uiWidgets: [
      {
        id: 'mc_ui_crosshair',
        type: 'crosshair',
        label: 'Crosshair',
        x: 50,
        y: 50,
        color: '#ffffff',
        textColor: '#ffffff',
      },
      {
        id: 'mc_ui_hotbar',
        type: 'hotbar',
        label: 'Voxel Hotbar',
        x: 50,
        y: 92,
        color: '#18181b',
        textColor: '#ffffff',
      },
    ],
  };
}

/**
 * チュートリアル 11: ミニ Blueprint & 追跡 AI（鍵 3 本集めて封印の扉を開く脱出ゲーム）
 */
function createBlueprintKeyQuestScene(): SceneJSON {
  const floor = createEntity({
    id: 'bp_floor',
    name: 'Dungeon Floor',
    tag: 'ground',
    transform: { x: 0, y: -1, z: 0, width: 22, height: 1, depth: 18 },
    renderable: { type: 'box3d', color: '#1e293b' },
    isStatic: true,
  });

  const vaultDoor = createEntity({
    id: 'bp_door',
    name: 'VaultGate',
    tag: 'door',
    transform: { x: 0, y: 1.5, z: -6.2, width: 5.0, height: 4.0, depth: 0.8 },
    renderable: {
      type: 'box3d',
      color: '#f97316',
      emissive: '#c2410c',
      emissiveIntensity: 0.65,
    },
    isStatic: true,
  });

  const gatePedestal = createEntity({
    id: 'bp_pedestal',
    name: 'Gate Seal (Requires 3 Keys)',
    tag: 'switch',
    transform: { x: 0, y: -0.3, z: -4.2, width: 2.2, height: 0.35, depth: 2.0 },
    renderable: {
      type: 'box3d',
      color: '#a855f7',
      emissive: '#7e22ce',
      emissiveIntensity: 1.4,
    },
    isStatic: true,
    isTrigger: true,
    components: {
      blueprint: {
        rules: [
          {
            id: 'open_vault_if_3_keys',
            event: 'onTouchPlayer',
            once: true,
            condition: { variable: 'keys', operator: '>=', value: 3 },
            actions: [
              { type: 'showMessage', value: '鍵 3 本で封印が解けた！' },
              { type: 'shakeCamera', amount: 2 },
              { type: 'playSound', sound: 'clear' },
              { type: 'moveTarget', targetName: 'VaultGate', amount: 4.5, delay: 0.25 },
            ],
          },
        ],
      },
    },
  });

  const keys = [
    [-7.5, 0.5, 4.5],
    [7.5, 0.5, 4.5],
    [6.5, 0.5, -2.5],
  ].map(([x, y, z], i) =>
    createEntity({
      id: `bp_key_${i}`,
      name: `Golden Key ${i + 1}`,
      tag: 'key',
      transform: { x, y, z, width: 0.75, height: 0.75, depth: 0.75 },
      renderable: {
        type: 'sphere3d',
        color: '#facc15',
        emissive: '#f59e0b',
        emissiveIntensity: 1.8,
      },
      isStatic: true,
      isTrigger: true,
      components: {
        spinner: { speedX: 0, speedY: 4, speedZ: 0 },
        blueprint: {
          rules: [
            {
              id: `pickup_key_${i}`,
              event: 'onTouchPlayer',
              once: true,
              actions: [
                { type: 'addVar', variable: 'keys', amount: 1 },
                { type: 'playSound', sound: 'coin' },
                { type: 'destroySelf' },
              ],
            },
          ],
        },
      },
    })
  );

  const chaser1 = createEntity({
    id: 'bp_chaser_1',
    name: 'Hunter Ghost A',
    tag: 'enemy',
    transform: { x: -6.0, y: 0.4, z: -2.5, width: 1.0, height: 1.2, depth: 1.0 },
    renderable: {
      type: 'box3d',
      color: '#f43f5e',
      emissive: '#e11d48',
      emissiveIntensity: 1.1,
    },
    gravityScale: 1,
    isStatic: false,
    components: {
      chase: { targetTag: 'player', detectRange: 10, stopDistance: 0.7, speed: 3.4, chase3D: true },
      blueprint: {
        rules: [
          {
            id: 'damage_player_1',
            event: 'onTouchPlayer',
            once: false,
            cooldown: 0.8,
            actions: [
              { type: 'addVar', variable: 'hp', amount: -25 },
              { type: 'playSound', sound: 'hit' },
              { type: 'shakeCamera', amount: 2 },
            ],
          },
        ],
      },
    },
  });

  const player = createEntity({
    id: 'bp_player',
    name: 'Quest Hero',
    tag: 'player',
    transform: { x: 0, y: 0.6, z: 6.0, width: 0.9, height: 1.2, depth: 0.9 },
    renderable: {
      type: 'box3d',
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.6,
    },
    gravityScale: 1,
    isStatic: false,
    components: {
      playerControl: { mode: '3d', moveSpeed: 7.4, jumpForce: 11.5 },
      blueprint: {
        rules: [
          {
            id: 'check_hp_zero',
            event: 'onVariableChange',
            once: true,
            condition: { variable: 'hp', operator: '<=', value: 0 },
            actions: [{ type: 'loseGame', value: 'HP が 0 になった！' }],
          },
        ],
      },
    },
  });

  const goal = createEntity({
    id: 'bp_goal',
    name: 'Escape Portal',
    tag: 'goal',
    transform: { x: 0, y: 1.0, z: -7.8, width: 1.6, height: 2.8, depth: 1.6 },
    renderable: {
      type: 'box3d',
      color: '#34d399',
      emissive: '#10b981',
      emissiveIntensity: 1.9,
    },
    isStatic: true,
    isTrigger: true,
    components: { goal: { requireAllCollectibles: false, bonusScore: 1000 } },
  });

  return {
    version: 2,
    environment: {
      ...DEFAULT_ENVIRONMENT,
      backgroundColor: '#090d1a',
      skyPreset: 'night',
      bgmPreset: 'dungeon',
      fogEnabled: true,
      fogColor: '#090d1a',
      fogNear: 18,
      fogFar: 55,
      ambientIntensity: 0.55,
    },
    variables: {
      hp: 100,
      keys: 0,
    },
    entities: [floor, vaultDoor, gatePedestal, ...keys, chaser1, player, goal].map(serializeEntity),
    uiWidgets: [
      {
        id: 'bp_ui_hp',
        type: 'bar',
        label: 'HP',
        x: 3,
        y: 13,
        color: '#ef4444',
        textColor: '#ffffff',
        maxValue: 100,
        currentValue: 100,
        bindVariable: 'hp',
      },
      {
        id: 'bp_ui_keys',
        type: 'label',
        label: '🔑 Keys (3本で封印解除)',
        x: 3,
        y: 23,
        color: 'rgba(15, 23, 42, 0.86)',
        textColor: '#fde047',
        bindVariable: 'keys',
      },
    ],
  };
}

/**
 * チュートリアル 12: マルチステージ冒険（Stage 1 → Stage 2 シームレス遷移 + 変数引き継ぎ）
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

/**
 * チュートリアル 13: 総合ショーケース（VFX・空間オーディオ・PBR彫像・LookAt AI・動く橋）
 */
function createGrandTempleShowcaseScene(): SceneJSON {
  const floor = createEntity({
    id: 'temple_floor',
    name: 'Marble Temple Floor',
    tag: 'ground',
    transform: { x: 0, y: -1, z: 2, width: 20, height: 1, depth: 18 },
    renderable: { type: 'box3d', color: '#1e293b', roughness: 0.22, metalness: 0.35 },
    isStatic: true,
  });

  const sanctum = createEntity({
    id: 'temple_sanctum',
    name: 'High Sanctum',
    tag: 'ground',
    transform: { x: 0, y: 1.0, z: -12, width: 12, height: 1, depth: 7 },
    renderable: { type: 'box3d', color: '#312e81', roughness: 0.25, metalness: 0.45 },
    isStatic: true,
  });

  const liftBridge = createEntity({
    id: 'temple_bridge',
    name: 'Floating Ferry',
    tag: 'ground',
    transform: { x: 0, y: 0.0, z: -6.5, width: 4.0, height: 0.6, depth: 3.6 },
    renderable: {
      type: 'box3d',
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.6,
      roughness: 0.2,
      metalness: 0.8,
    },
    isStatic: true,
    components: {
      patrol: { axis: 'y', range: 1.1, speed: 1.4, dir: 1 },
    },
  });

  // PBR ゴールド彫像 + LookAt AI（プレイヤーを常に見つめる守護像）
  const statues = [-4.5, 4.5].map((x, idx) =>
    createEntity({
      id: `temple_statue_${idx}`,
      name: `Golden Guardian ${idx + 1}`,
      tag: 'statue',
      transform: { x, y: 1.0, z: -2.0, width: 1.3, height: 2.8, depth: 1.3 },
      renderable: {
        type: 'box3d',
        color: '#facc15',
        emissive: '#a16207',
        emissiveIntensity: 0.3,
        roughness: 0.12,
        metalness: 0.95,
      },
      isStatic: true,
      components: {
        lookAt: { targetTag: 'player', speed: 5, lockPitch: true },
      },
    })
  );

  // ミニ Niagara VFX 篝火 + PointLight
  const braziers = [-4.5, 4.5].flatMap((x, idx) => [
    createEntity({
      id: `temple_fire_${idx}`,
      name: `Sacred Flame ${idx + 1}`,
      tag: 'vfx',
      transform: { x, y: 2.8, z: -2.0, width: 0.55, height: 0.55, depth: 0.55 },
      renderable: {
        type: 'sphere3d',
        color: '#fb923c',
        emissive: '#f97316',
        emissiveIntensity: 2.2,
      },
      isStatic: true,
      isTrigger: true,
      components: {
        particleEmitter: {
          color: '#fb923c',
          rate: 22,
          speed: 3.6,
          size: 0.28,
          life: 0.7,
          spreadZ: 1.5,
          active: true,
        },
      },
    }),
    createEntity({
      id: `temple_light_${idx}`,
      name: `Brazier Light ${idx + 1}`,
      tag: 'light',
      transform: { x, y: 3.5, z: -2.0, width: 0.4, height: 0.4, depth: 0.4 },
      renderable: { type: 'pointLight', color: '#fdba74', lightIntensity: 26, lightDistance: 18 },
      isStatic: true,
      isTrigger: true,
    }),
  ]);

  // 3D 空間オーディオ共鳴オーブ
  const soundOrb = createEntity({
    id: 'temple_sound_orb',
    name: 'Resonance Relic (3D Audio)',
    tag: 'orb',
    transform: { x: 0, y: 0.8, z: 1.5, width: 1.0, height: 1.0, depth: 1.0 },
    renderable: {
      type: 'sphere3d',
      color: '#c084fc',
      emissive: '#9333ea',
      emissiveIntensity: 1.8,
      roughness: 0.08,
      metalness: 0.9,
    },
    isStatic: true,
    isTrigger: true,
    components: {
      spinner: { speedX: 1.5, speedY: 3.0, speedZ: 0 },
      soundSource: { frequency: 528, interval: 0.75, maxDistance: 14, active: true },
      blueprint: {
        rules: [
          {
            id: 'bless_orb',
            event: 'onTouchPlayer',
            once: true,
            actions: [
              { type: 'setVar', variable: 'blessed', value: true },
              { type: 'showMessage', value: '聖なる共鳴を得た！奥の祭壇ゴールへ進もう' },
              { type: 'playSound', sound: 'clear' },
            ],
          },
        ],
      },
    },
  });

  const player = createEntity({
    id: 'temple_player',
    name: 'Paladin',
    tag: 'player',
    transform: { x: 0, y: 0.6, z: 8.0, rotationY: Math.PI, width: 0.9, height: 1.3, depth: 0.9 },
    renderable: {
      type: 'box3d',
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.6,
      roughness: 0.2,
      metalness: 0.7,
    },
    gravityScale: 1,
    components: {
      playerControl: { mode: '3d', moveSpeed: 7.4, jumpForce: 11.8 },
    },
  });

  const goal = createEntity({
    id: 'temple_goal',
    name: 'Sanctum Altar',
    tag: 'goal',
    transform: { x: 0, y: 2.9, z: -13.5, width: 1.8, height: 3.0, depth: 1.8 },
    renderable: {
      type: 'box3d',
      color: '#34d399',
      emissive: '#10b981',
      emissiveIntensity: 2.2,
    },
    isStatic: true,
    isTrigger: true,
    components: { goal: { requireAllCollectibles: false, bonusScore: 1500 } },
  });

  return {
    version: 2,
    environment: {
      ...DEFAULT_ENVIRONMENT,
      backgroundColor: '#050816',
      skyPreset: 'night',
      bgmPreset: 'chill',
      fogEnabled: true,
      fogColor: '#090d1f',
      fogNear: 20,
      fogFar: 64,
      ambientIntensity: 0.5,
    },
    variables: { blessed: false },
    entities: [floor, sanctum, liftBridge, ...statues, ...braziers, soundOrb, player, goal].map(
      serializeEntity
    ),
  };
}

/**
 * チュートリアル 15: 汎用 Script + Raycast + ChaseCamera 実験室（自作ミニカー＆巡回ターゲット）
 * すべてエンジン標準の汎用パーツとエディタ内 Python 3 (Pyodide) だけで構築。
 */
function createCustomScriptLabScene(): SceneJSON {
  const ground = createEntity({
    id: 'slab_ground',
    name: 'Arena Ground',
    tag: 'ground',
    transform: { x: 0, y: -1, z: 0, width: 44, height: 1, depth: 44 },
    renderable: { type: 'box3d', color: '#1e293b' },
    isStatic: true,
  });

  const ramp = createEntity({
    id: 'slab_ramp',
    name: 'Jump Platform',
    tag: 'ground',
    transform: { x: 0, y: 0.2, z: -8, width: 7, height: 0.6, depth: 6 },
    renderable: { type: 'box3d', color: '#475569' },
    isStatic: true,
  });

  const jumpPad = createEntity({
    id: 'slab_jpad',
    name: 'Boost Ramp',
    tag: 'jumppad',
    transform: { x: 0, y: -0.35, z: -4, width: 4, height: 0.3, depth: 2.5 },
    renderable: { type: 'box3d', color: '#22d3ee', emissive: '#06b6d4', emissiveIntensity: 1.5 },
    isStatic: true,
    isTrigger: true,
    components: { jumpPad: { bounceForce: 15 } },
  });

  const vehicleTpl = SCRIPT_TEMPLATES.find((t) => t.key === 'vehicle')?.code ?? '';
  const car = createEntity({
    id: 'slab_car',
    name: 'Custom Car (Script)',
    tag: 'player',
    transform: { x: 0, y: 0.6, z: 10, width: 1.4, height: 0.85, depth: 2.1 },
    renderable: { type: 'box3d', color: '#ef4444', emissive: '#b91c1c', emissiveIntensity: 0.4 },
    gravityScale: 1,
    isStatic: false,
    components: {
      script: { enabled: true, language: 'python', code: vehicleTpl },
      chaseCamera: {
        distance: 9.5,
        height: 4.2,
        lookAhead: 7.0,
        baseFov: 52,
        maxFov: 72,
        stiffness: 10,
        lookBackKey: 'KeyC',
      },
      spawner: {
        key: 'KeyF',
        prefabName: '',
        aimMode: 'facing',
        speedX: 0,
        speedY: 0,
        speedZ: -18,
        cooldown: 0.25,
        lifetime: 2.0,
        destroyTargetTag: 'target',
      },
    },
  });

  const movingTarget = createEntity({
    id: 'slab_target',
    name: 'Spline Drone (PathFollower)',
    tag: 'target',
    transform: { x: -8, y: 2.5, z: -8, width: 1.3, height: 1.3, depth: 1.3 },
    renderable: { type: 'sphere3d', color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 1.5 },
    isStatic: true,
    components: {
      pathFollower: {
        points: [
          { x: -12, y: 2.2, z: -10 },
          { x: 0, y: 4.5, z: -14 },
          { x: 12, y: 2.2, z: -10 },
          { x: 0, y: 2.0, z: 0 },
        ],
        speed: 7.5,
        loop: true,
        orientToPath: true,
      },
    },
  });

  const turretTpl = SCRIPT_TEMPLATES.find((t) => t.key === 'turret')?.code ?? '';
  const turret = createEntity({
    id: 'slab_turret',
    name: 'Raycast Turret (Script)',
    tag: 'enemy',
    transform: { x: 12, y: 0.4, z: 4, width: 1.3, height: 1.6, depth: 1.3 },
    renderable: { type: 'box3d', color: '#a855f7', emissive: '#7e22ce', emissiveIntensity: 0.9 },
    isStatic: true,
    components: {
      script: { enabled: true, language: 'python', code: turretTpl },
    },
  });

  const floatTpl = SCRIPT_TEMPLATES.find((t) => t.key === 'floating')?.code ?? '';
  const gem = createEntity({
    id: 'slab_gem',
    name: 'Floating Crystal (Script)',
    tag: 'coin',
    transform: { x: -10, y: 1.2, z: 2, width: 0.9, height: 0.9, depth: 0.9 },
    renderable: { type: 'sphere3d', color: '#34d399', emissive: '#10b981', emissiveIntensity: 1.6 },
    isStatic: true,
    isTrigger: true,
    components: {
      collectible: { score: 250, destroyOnCollect: true },
      script: { enabled: true, language: 'python', code: floatTpl },
    },
  });

  return {
    version: 2,
    environment: {
      ...DEFAULT_ENVIRONMENT,
      skyPreset: 'sunset',
      fogEnabled: true,
      fogColor: '#1e1b4b',
      fogNear: 35,
      fogFar: 110,
    },
    entities: [ground, ramp, jumpPad, car, movingTarget, turret, gem].map(serializeEntity),
  };
}

export const SHOOTING_RANGE_RIFLE_SCRIPT = `# === Shooting Range Rifle (Raycast + apply_damage 入門) ===
import math

def count_targets(ctx):
    return sum(
        1
        for e in ctx.scene.get_all()
        if e.tag == "target" and getattr(e.components, "health", None) is not None
    )

def on_start(self, ctx, state):
    state.cooldown = 0.0
    state.cleared = False
    state.initial_targets = count_targets(ctx)
    if ctx.get_variable("wood") is None:
        ctx.set_variable("wood", 0)
    ctx.set_variable("targets_left", state.initial_targets)

def on_update(self, ctx, dt, collisions, state):
    if state.cooldown > 0.0:
        state.cooldown = max(0.0, state.cooldown - dt)

    remaining = count_targets(ctx)
    ctx.set_variable("targets_left", remaining)
    if not state.cleared and state.initial_targets > 0 and remaining == 0:
        state.cleared = True
        ctx.sound.play_clear()
        ctx.set_hud({
            "phase": "clear",
            "message": "ALL TARGETS CLEARED!",
        })
        return

    fire_pressed = ctx.input.was_pressed("MouseLeft") or ctx.input.was_pressed("KeyF")
    if not fire_pressed or state.cooldown > 0.0:
        return

    state.cooldown = 0.16
    aim = ctx.get_camera_aim_ray()
    yaw = ctx.get_camera_yaw()
    if aim is not None:
        origin = aim["origin"]
        direction = aim["direction"]
    else:
        origin = {
            "x": self.transform.x,
            "y": self.transform.y + self.transform.height * 0.35,
            "z": self.transform.z,
        }
        direction = {
            "x": -math.sin(yaw),
            "y": 0.0,
            "z": -math.cos(yaw),
        }

    hit = ctx.raycast(origin, direction, {
        "maxDistance": 80.0,
        "excludeIds": [self.id],
        "excludeTriggers": True,
    })

    if hit is None:
        ctx.sound.play_tone(220, 220, 0.05, "triangle", 0.08)
        return

    ctx.particles.emit({
        "x": hit.point.x,
        "y": hit.point.y,
        "z": hit.point.z,
        "color": "#fde047",
        "count": 5,
        "speedMin": 1.0,
        "speedMax": 4.0,
        "size": 0.12,
        "life": 0.25,
        "spreadZ": 1.5,
    })

    res = apply_damage(hit.entity, 25, "player", ctx, {"attackerPos": origin})
    if res["applied"]:
        ctx.shake_camera(0.16 if res["defeated"] else 0.06, 0.09)
        ctx.set_variable("targets_left", count_targets(ctx))
`;

function createShootingRangeScene(): SceneJSON {
  const ground = createEntity({
    id: 'sr_ground',
    name: 'Range Floor',
    tag: 'ground',
    transform: { x: 0, y: -0.5, z: -8, width: 44, height: 1, depth: 46 },
    renderable: { type: 'box3d', color: '#475569', roughness: 0.85 },
    isStatic: true,
  });

  const firingLine = createEntity({
    id: 'sr_firing_line',
    name: 'Firing Line',
    tag: 'decor',
    transform: { x: 0, y: 0.05, z: 6, width: 22, height: 0.1, depth: 0.6 },
    renderable: { type: 'box3d', color: '#f59e0b', emissive: '#d97706', emissiveIntensity: 0.5 },
    isStatic: true,
    isTrigger: true,
  });

  const backWall = createEntity({
    id: 'sr_wall_back',
    name: 'Back Wall',
    tag: 'wall',
    transform: { x: 0, y: 4, z: -30.5, width: 44, height: 8, depth: 1 },
    renderable: { type: 'box3d', color: '#334155', roughness: 0.9 },
    isStatic: true,
  });

  const leftWall = createEntity({
    id: 'sr_wall_left',
    name: 'Left Wall',
    tag: 'wall',
    transform: { x: -21.5, y: 3, z: -8, width: 1, height: 6, depth: 46 },
    renderable: { type: 'box3d', color: '#334155', roughness: 0.9 },
    isStatic: true,
  });

  const rightWall = createEntity({
    id: 'sr_wall_right',
    name: 'Right Wall',
    tag: 'wall',
    transform: { x: 21.5, y: 3, z: -8, width: 1, height: 6, depth: 46 },
    renderable: { type: 'box3d', color: '#334155', roughness: 0.9 },
    isStatic: true,
  });

  const laneDividerLeft = createEntity({
    id: 'sr_divider_l',
    name: 'Lane Divider Left',
    tag: 'wall',
    transform: { x: -5, y: 0.6, z: -2, width: 0.4, height: 1.2, depth: 14 },
    renderable: { type: 'box3d', color: '#64748b', roughness: 0.7 },
    isStatic: true,
  });

  const laneDividerRight = createEntity({
    id: 'sr_divider_r',
    name: 'Lane Divider Right',
    tag: 'wall',
    transform: { x: 5, y: 0.6, z: -2, width: 0.4, height: 1.2, depth: 14 },
    renderable: { type: 'box3d', color: '#64748b', roughness: 0.7 },
    isStatic: true,
  });

  const woodenCrates = [
    { id: 'sr_crate_1', name: 'Wood Crate A', x: -8, z: -8 },
    { id: 'sr_crate_2', name: 'Wood Crate B', x: -2, z: -10 },
    { id: 'sr_crate_3', name: 'Wood Crate C', x: 8, z: -8 },
  ].map((c) =>
    createEntity({
      id: c.id,
      name: c.name,
      tag: 'target',
      transform: { x: c.x, y: 1.0, z: c.z, width: 2, height: 2, depth: 2 },
      renderable: { type: 'box3d', color: '#b45309', roughness: 0.85 },
      isStatic: true,
      components: {
        health: {
          maxHp: 50,
          hp: 50,
          maxShield: 0,
          shield: 0,
          team: 'enemy',
          invincibleTime: 0,
          destroyOnZero: true,
          onZeroEvent: 'score+100,dropWood',
          damageParticle: '#fbbf24',
          showWorldHpBar: true,
        },
      },
    })
  );

  const shieldedDummies = [
    { id: 'sr_dummy_1', name: 'Shield Dummy A', x: -6, z: -17 },
    { id: 'sr_dummy_2', name: 'Shield Dummy B', x: 6, z: -17 },
  ].map((d) =>
    createEntity({
      id: d.id,
      name: d.name,
      tag: 'target',
      transform: { x: d.x, y: 1.4, z: d.z, width: 1.5, height: 2.8, depth: 1.5 },
      renderable: { type: 'capsule3d', color: '#ef4444', roughness: 0.4, metalness: 0.2 },
      colliderShape: 'capsule',
      isStatic: true,
      components: {
        health: {
          maxHp: 100,
          hp: 100,
          maxShield: 50,
          shield: 50,
          team: 'enemy',
          invincibleTime: 0,
          destroyOnZero: true,
          onZeroEvent: 'score+250',
          damageParticle: '',
          showWorldHpBar: true,
        },
      },
    })
  );

  const movingTarget = createEntity({
    id: 'sr_moving_target',
    name: 'Moving Patrol Target',
    tag: 'target',
    transform: { x: 0, y: 1.6, z: -22, width: 2.2, height: 2.2, depth: 0.6 },
    renderable: {
      type: 'box3d',
      color: '#ec4899',
      emissive: '#db2777',
      emissiveIntensity: 0.35,
    },
    isStatic: true,
    components: {
      patrol: { axis: 'x', range: 9, speed: 5.5, origin: 0, dir: 1 },
      health: {
        maxHp: 75,
        hp: 75,
        maxShield: 0,
        shield: 0,
        team: 'enemy',
        invincibleTime: 0,
        destroyOnZero: true,
        onZeroEvent: 'score+300',
        damageParticle: '#f472b6',
        showWorldHpBar: true,
      },
    },
  });

  const player = createEntity({
    id: 'sr_player',
    name: 'Range Shooter',
    tag: 'player',
    transform: { x: 0, y: 1.0, z: 10, width: 0.9, height: 1.8, depth: 0.9 },
    renderable: { type: 'capsule3d', color: '#38bdf8', visible: false },
    colliderShape: 'capsule',
    isStatic: false,
    gravityScale: 1,
    components: {
      playerControl: {
        mode: 'fps',
        moveSpeed: 8.5,
        jumpForce: 11.5,
        flyMode: false,
      },
      health: {
        maxHp: 100,
        hp: 100,
        maxShield: 100,
        shield: 100,
        team: 'player',
        invincibleTime: 0,
        destroyOnZero: false,
        onZeroEvent: 'gameOver',
        damageParticle: '#f87171',
        showWorldHpBar: false,
      },
      script: {
        enabled: true,
        language: 'python',
        code: SHOOTING_RANGE_RIFLE_SCRIPT,
      },
      buildGrid: {
        enabled: true,
        active: false,
        cellSize: 4,
        wallHeight: 3,
        maxDistance: 14,
        mode: 'wall',
        materialTag: 'wood',
        costVariable: 'wood',
        costAmount: 10,
        buildKey: 'MouseRight',
        rotateKey: 'KeyR',
        toggleKey: 'KeyQ',
        showGridOverlay: true,
      },
    },
  });

  const widgets = [
    createUIWidget({ id: 'sr_crosshair', type: 'crosshair', label: '+', x: 50, y: 50 }),
    createUIWidget({
      id: 'sr_shield_bar',
      type: 'bar',
      label: 'Shield',
      x: 2,
      y: 78,
      color: '#38bdf8',
      maxValue: 100,
      currentValue: 100,
      bindVariable: 'player_shield',
    }),
    createUIWidget({
      id: 'sr_hp_bar',
      type: 'bar',
      label: 'HP',
      x: 2,
      y: 88,
      color: '#10b981',
      maxValue: 100,
      currentValue: 100,
      bindVariable: 'player_hp',
    }),
    createUIWidget({
      id: 'sr_wood_label',
      type: 'label',
      label: 'Wood',
      x: 82,
      y: 78,
      color: 'rgba(120, 53, 15, 0.85)',
      textColor: '#fde68a',
      bindVariable: 'wood',
    }),
    createUIWidget({
      id: 'sr_targets_label',
      type: 'label',
      label: 'Targets',
      x: 82,
      y: 86,
      color: 'rgba(15, 23, 42, 0.85)',
      textColor: '#f8fafc',
      bindVariable: 'targets_left',
    }),
    createUIWidget({
      id: 'sr_build_hotbar',
      type: 'hotbar',
      hotbarMode: 'build',
      label: 'Build',
      x: 80,
      y: 80,
    }),
  ];

  return {
    version: 2,
    environment: {
      ...DEFAULT_ENVIRONMENT,
      skyPreset: 'day',
      fogEnabled: false,
    },
    variables: {
      player_hp: 100,
      player_shield: 100,
      wood: 0,
      targets_left: woodenCrates.length + shieldedDummies.length + 1,
    },
    uiWidgets: widgets,
    entities: [
      ground,
      firingLine,
      backWall,
      leftWall,
      rightWall,
      laneDividerLeft,
      laneDividerRight,
      ...woodenCrates,
      ...shieldedDummies,
      movingTarget,
      player,
    ].map(serializeEntity),
  };
}

const BR_LESSON1_RAYCAST_SCRIPT = `def on_update(self, ctx, dt, collisions, state):
    aim = ctx.get_camera_aim_ray()
    if aim is None:
        return
    hit = ctx.raycast(aim["origin"], aim["direction"], {"maxDistance": 60.0, "excludeIds": [self.id]})
    if hit is not None:
        ctx.set_variable("aim_target", hit.entity.name)
    else:
        ctx.set_variable("aim_target", "なし")
`;

const BR_LESSON2_DAMAGE_SCRIPT = `def on_start(self, ctx, state):
    state.cd = 0.0

def on_update(self, ctx, dt, collisions, state):
    state.cd = max(0.0, state.cd - dt)
    if state.cd > 0.0:
        return
    if ctx.input.was_pressed("MouseLeft") or ctx.input.was_pressed("KeyF"):
        state.cd = 0.16
        aim = ctx.get_camera_aim_ray()
        if aim is None:
            return
        hit = ctx.raycast(aim["origin"], aim["direction"], {"maxDistance": 60.0, "excludeIds": [self.id]})
        if hit is not None:
            apply_damage(hit.entity, 25, "player", ctx)
`;

const BR_LESSON3_SNAP_BUILD_SCRIPT = `def on_start(self, ctx, state):
    state.built = 0

def on_update(self, ctx, dt, collisions, state):
    if ctx.input.was_pressed("MouseLeft") or ctx.input.was_pressed("KeyB"):
        aim = ctx.get_camera_aim_ray()
        if aim is None:
            return
        hit = ctx.raycast(aim["origin"], aim["direction"], {"maxDistance": 30.0, "excludeIds": [self.id]})
        if hit is None:
            return
        # 4m 刻みに丸めてスナップ配置
        gx = round(hit.point.x / 4.0) * 4.0
        gz = round(hit.point.z / 4.0) * 4.0
        state.built += 1
        ctx.scene.add(create_entity({
            "name": f"SnapWall_{state.built}",
            "tag": "build_piece",
            "transform": {"x": gx, "y": 1.5, "z": gz, "width": 4.0, "height": 3.0, "depth": 0.4},
            "renderable": {"type": "box3d", "color": "#a16207"},
            "isStatic": True,
            "colliderShape": "box",
        }))
        ctx.sound.play_tone(260, 420, 0.08, "triangle", 0.12)
        ctx.set_variable("built_count", state.built)
`;

const BR_LESSON4_COST_BUILD_SCRIPT = `def on_update(self, ctx, dt, collisions, state):
    if ctx.input.was_pressed("MouseLeft") or ctx.input.was_pressed("KeyB"):
        wood = int(ctx.get_variable("wood") or 0)
        if wood < 10:
            ctx.sound.play_tone(180, 110, 0.15, "sawtooth", 0.15)
            ctx.set_variable("build_msg", "資材不足！(Wood < 10)")
            return
        aim = ctx.get_camera_aim_ray()
        if aim is None:
            return
        hit = ctx.raycast(aim["origin"], aim["direction"], {"maxDistance": 30.0, "excludeIds": [self.id]})
        if hit is None:
            return
        gx = round(hit.point.x / 4.0) * 4.0
        gz = round(hit.point.z / 4.0) * 4.0
        ctx.set_variable("wood", wood - 10)
        ctx.set_variable("build_msg", "建築 OK! (-10 Wood)")
        ctx.scene.add(create_entity({
            "name": "CostWall",
            "tag": "build_piece",
            "transform": {"x": gx, "y": 1.5, "z": gz, "width": 4.0, "height": 3.0, "depth": 0.4},
            "renderable": {"type": "box3d", "color": "#b45309"},
            "isStatic": True,
            "colliderShape": "box",
        }))
        ctx.sound.play_tone(280, 460, 0.08, "triangle", 0.12)
`;

const BR_MATCH_CONTROLLER_SCRIPT = `def on_start(self, ctx, state):
    state.total_bots = len(ctx.scene.find_by_tag("enemy"))
    state.finished = False
    ctx.set_variable("alive_count", state.total_bots + 1)
    ctx.set_variable("elim_count", 0)

def on_update(self, ctx, dt, collisions, state):
    if state.finished:
        return
    bots_alive = len(ctx.scene.find_by_tag("enemy"))
    player_alive = ctx.scene.find_one_by_tag("player") is not None
    elims = max(0, state.total_bots - bots_alive)
    ctx.set_variable("alive_count", bots_alive + (1 if player_alive else 0))
    ctx.set_variable("elim_count", elims)
    if bots_alive == 0 and player_alive:
        state.finished = True
        ctx.sound.play_clear()
        ctx.set_hud({"phase": "clear", "message": "VICTORY ROYALE!"})
`;

function createBrBaseGround(idPrefix: string, size = 48): Entity {
  return createEntity({
    id: `${idPrefix}_ground`,
    name: 'Arena Ground',
    tag: 'ground',
    transform: { x: 0, y: -0.5, z: 0, width: size, height: 1, depth: size },
    renderable: { type: 'box3d', color: '#3f6212', receiveShadow: true, castShadow: false },
    isStatic: true,
    colliderShape: 'box',
  });
}

function createBrFpsPlayer(idPrefix: string, scriptCode: string, withBuildGrid = false): Entity {
  const components: Entity['components'] = {
    playerControl: { mode: 'fps', moveSpeed: 8.5, jumpForce: 11.5, flyMode: false },
    health: {
      maxHp: 100,
      hp: 100,
      maxShield: 100,
      shield: 100,
      team: 'player',
      invincibleTime: 0,
      destroyOnZero: false,
      onZeroEvent: 'gameOver',
      showWorldHpBar: false,
    },
    script: { enabled: true, language: 'python', code: scriptCode },
  };
  if (withBuildGrid) {
    components.buildGrid = {
      enabled: true,
      active: false,
      cellSize: 4,
      wallHeight: 3,
      maxDistance: 14,
      mode: 'wall',
      materialTag: 'wood',
      costVariable: 'wood',
      costAmount: 10,
      buildKey: 'MouseRight',
      rotateKey: 'KeyR',
      toggleKey: 'KeyQ',
      showGridOverlay: true,
    };
  }
  return createEntity({
    id: `${idPrefix}_player`,
    name: 'BR Player',
    tag: 'player',
    transform: { x: 0, y: 1.0, z: 12, width: 0.9, height: 1.8, depth: 0.9 },
    renderable: { type: 'capsule3d', color: '#38bdf8', visible: false },
    colliderShape: 'capsule',
    isStatic: false,
    gravityScale: 1,
    components,
  });
}

function createBrLesson1Scene(): SceneJSON {
  const entities: Entity[] = [
    createBrBaseGround('l1', 36),
    createEntity({
      id: 'l1_box_red',
      name: 'Red Box',
      tag: 'target',
      transform: { x: -4, y: 1, z: -2, width: 2, height: 2, depth: 2 },
      renderable: { type: 'box3d', color: '#ef4444' },
      isStatic: true,
    }),
    createEntity({
      id: 'l1_box_gold',
      name: 'Gold Treasure',
      tag: 'target',
      transform: { x: 0, y: 1, z: -4, width: 2, height: 2, depth: 2 },
      renderable: { type: 'box3d', color: '#eab308' },
      isStatic: true,
    }),
    createEntity({
      id: 'l1_box_blue',
      name: 'Blue Shield Crate',
      tag: 'target',
      transform: { x: 4, y: 1, z: -2, width: 2, height: 2, depth: 2 },
      renderable: { type: 'box3d', color: '#3b82f6' },
      isStatic: true,
    }),
    createBrFpsPlayer('l1', BR_LESSON1_RAYCAST_SCRIPT),
  ];
  return {
    version: 2,
    environment: { ...DEFAULT_ENVIRONMENT, skyPreset: 'day', fogEnabled: false },
    variables: { aim_target: 'なし' },
    uiWidgets: [
      createUIWidget({ id: 'l1_ch', type: 'crosshair', label: '+', x: 50, y: 50 }),
      createUIWidget({
        id: 'l1_lbl',
        type: 'label',
        label: 'Target',
        x: 38,
        y: 8,
        color: 'rgba(15,23,42,0.85)',
        textColor: '#fde68a',
        bindVariable: 'aim_target',
      }),
    ],
    entities: entities.map(serializeEntity),
  };
}

function createBrLesson2Scene(): SceneJSON {
  const entities: Entity[] = [
    createBrBaseGround('l2', 36),
    ...[-4, 0, 4].map((x, idx) =>
      createEntity({
        id: `l2_crate_${idx}`,
        name: `Target Crate ${idx + 1}`,
        tag: 'target',
        transform: { x, y: 1, z: -2, width: 2, height: 2, depth: 2 },
        renderable: { type: 'box3d', color: '#b45309' },
        isStatic: true,
        components: {
          health: {
            maxHp: 75,
            hp: 75,
            team: 'enemy',
            invincibleTime: 0,
            destroyOnZero: true,
            onZeroEvent: 'score+100',
            showWorldHpBar: true,
          },
        },
      })
    ),
    createBrFpsPlayer('l2', BR_LESSON2_DAMAGE_SCRIPT),
  ];
  return {
    version: 2,
    environment: { ...DEFAULT_ENVIRONMENT, skyPreset: 'day', fogEnabled: false },
    variables: { player_hp: 100, player_shield: 100 },
    uiWidgets: [createUIWidget({ id: 'l2_ch', type: 'crosshair', label: '+', x: 50, y: 50 })],
    entities: entities.map(serializeEntity),
  };
}

function createBrLesson3Scene(): SceneJSON {
  const entities: Entity[] = [
    createBrBaseGround('l3', 48),
    createBrFpsPlayer('l3', BR_LESSON3_SNAP_BUILD_SCRIPT),
  ];
  return {
    version: 2,
    environment: { ...DEFAULT_ENVIRONMENT, skyPreset: 'day', fogEnabled: false },
    variables: { built_count: 0 },
    uiWidgets: [
      createUIWidget({ id: 'l3_ch', type: 'crosshair', label: '+', x: 50, y: 50 }),
      createUIWidget({
        id: 'l3_cnt',
        type: 'label',
        label: 'Walls Built',
        x: 38,
        y: 8,
        color: 'rgba(15,23,42,0.85)',
        textColor: '#7dd3fc',
        bindVariable: 'built_count',
      }),
    ],
    entities: entities.map(serializeEntity),
  };
}

function createBrLesson4Scene(): SceneJSON {
  const entities: Entity[] = [
    createBrBaseGround('l4', 48),
    createBrFpsPlayer('l4', BR_LESSON4_COST_BUILD_SCRIPT),
  ];
  return {
    version: 2,
    environment: { ...DEFAULT_ENVIRONMENT, skyPreset: 'day', fogEnabled: false },
    variables: { wood: 30, build_msg: '左クリック/B で建築 (-10 Wood)' },
    uiWidgets: [
      createUIWidget({ id: 'l4_ch', type: 'crosshair', label: '+', x: 50, y: 50 }),
      createUIWidget({
        id: 'l4_wood',
        type: 'label',
        label: 'Wood',
        x: 80,
        y: 82,
        color: 'rgba(120,53,15,0.88)',
        textColor: '#fde68a',
        bindVariable: 'wood',
      }),
      createUIWidget({
        id: 'l4_msg',
        type: 'label',
        label: '',
        x: 34,
        y: 8,
        color: 'rgba(15,23,42,0.85)',
        textColor: '#f8fafc',
        bindVariable: 'build_msg',
      }),
    ],
    entities: entities.map(serializeEntity),
  };
}

function createBrLesson5Scene(): SceneJSON {
  const entities: Entity[] = [
    createBrBaseGround('l5', 60),
    createEntity({
      id: 'l5_cover',
      name: 'Cover Wall',
      tag: 'wall',
      transform: { x: 0, y: 1.5, z: 2, width: 6, height: 3, depth: 0.6 },
      renderable: { type: 'box3d', color: '#475569' },
      isStatic: true,
    }),
    createEntity({
      id: 'l5_bot_1',
      name: 'Scout Bot',
      tag: 'enemy',
      transform: { x: -8, y: 1, z: -10, width: 1.1, height: 2.0, depth: 1.1 },
      renderable: { type: 'capsule3d', color: '#ef4444' },
      colliderShape: 'capsule',
      isStatic: false,
      gravityScale: 1,
      components: {
        health: { maxHp: 80, hp: 80, team: 'enemy', invincibleTime: 0, destroyOnZero: true, onZeroEvent: 'score+200', showWorldHpBar: true },
        botAI: {
          skillPreset: 'beginner',
          moveSpeed: 4.5,
          sightRange: 28,
          attackRange: 22,
          fireInterval: 1.2,
          aimSpreadDeg: 12,
          buildOnHitChance: 0.7,
          buildCooldown: 6,
          damage: 10,
          targetTags: ['player'],
          showThoughtBubble: true,
        },
      },
    }),
    createBrFpsPlayer('l5', SHOOTING_RANGE_RIFLE_SCRIPT),
  ];
  return {
    version: 2,
    environment: { ...DEFAULT_ENVIRONMENT, skyPreset: 'day', fogEnabled: false },
    variables: { player_hp: 100, player_shield: 100, wood: 40 },
    uiWidgets: [
      createUIWidget({ id: 'l5_ch', type: 'crosshair', label: '+', x: 50, y: 50 }),
      createUIWidget({ id: 'l5_sh', type: 'bar', label: 'Shield', x: 2, y: 78, color: '#38bdf8', maxValue: 100, currentValue: 100, bindVariable: 'player_shield' }),
      createUIWidget({ id: 'l5_hp', type: 'bar', label: 'HP', x: 2, y: 88, color: '#10b981', maxValue: 100, currentValue: 100, bindVariable: 'player_hp' }),
    ],
    entities: entities.map(serializeEntity),
  };
}

function createBrLesson6Scene(): SceneJSON {
  const entities: Entity[] = [
    createBrBaseGround('l6', 84),
    createEntity({
      id: 'l6_zone',
      name: 'SafeZone',
      tag: 'zone',
      transform: { x: 0, y: 1, z: 0 },
      renderable: { type: 'empty', color: '#38bdf8', visible: false },
      isStatic: true,
      isTrigger: true,
      components: {
        safeZone: {
          centerX: 0,
          centerZ: 0,
          startRadius: 28,
          endRadius: 6,
          waitSeconds: 3,
          shrinkSeconds: 25,
          damagePerSecond: 8,
          targetTags: ['player', 'enemy'],
          visualColor: '#38bdf8',
        },
      },
    }),
    createBrFpsPlayer('l6', BR_LESSON1_RAYCAST_SCRIPT),
  ];
  return {
    version: 2,
    environment: { ...DEFAULT_ENVIRONMENT, skyPreset: 'sunset', fogEnabled: true, fogColor: '#1e1b4b', fogNear: 28, fogFar: 85 },
    variables: { player_hp: 100, player_shield: 100, storm_status: 'ZONE WAIT 3s', aim_target: '' },
    uiWidgets: [
      createUIWidget({ id: 'l6_storm', type: 'label', label: '', x: 2, y: 12, color: 'rgba(14,116,144,0.85)', textColor: '#e0f2fe', bindVariable: 'storm_status' }),
      createUIWidget({ id: 'l6_map', type: 'minimap', label: 'Zone', x: 82, y: 16, color: 'rgba(15,23,42,0.82)', trackTag: 'wall', playerTag: 'player', markerTag: 'enemy' }),
      createUIWidget({ id: 'l6_sh', type: 'bar', label: 'Shield', x: 2, y: 78, color: '#38bdf8', maxValue: 100, currentValue: 100, bindVariable: 'player_shield' }),
      createUIWidget({ id: 'l6_hp', type: 'bar', label: 'HP', x: 2, y: 88, color: '#10b981', maxValue: 100, currentValue: 100, bindVariable: 'player_hp' }),
    ],
    entities: entities.map(serializeEntity),
  };
}

function createMiniBattleRoyaleScene(): SceneJSON {
  const worldEntities: Entity[] = [];
  let partIdx = 0;

  const part = (
    name: string,
    tag: string,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    color: string,
    opts?: {
      type?: Entity['renderable']['type'];
      rotationX?: number;
      rotationY?: number;
      rotationZ?: number;
      isTrigger?: boolean;
      emissive?: string;
      emissiveIntensity?: number;
      metalness?: number;
      roughness?: number;
      opacity?: number;
      castShadow?: boolean;
      receiveShadow?: boolean;
      health?: {
        maxHp: number;
        onZeroEvent: string;
        team?: 'neutral' | 'enemy';
        damageParticle?: string;
      };
      id?: string;
    }
  ): Entity => {
    const ent = createEntity({
      id: opts?.id ?? `br_p_${partIdx++}`,
      name,
      tag,
      transform: {
        x,
        y,
        z,
        width,
        height,
        depth,
        rotationX: opts?.rotationX ?? 0,
        rotationY: opts?.rotationY ?? 0,
        rotationZ: opts?.rotationZ ?? 0,
      },
      renderable: {
        type: opts?.type ?? 'box3d',
        color,
        emissive: opts?.emissive,
        emissiveIntensity: opts?.emissiveIntensity,
        metalness: opts?.metalness ?? 0.08,
        roughness: opts?.roughness ?? 0.78,
        opacity: opts?.opacity,
        castShadow: opts?.castShadow ?? !opts?.isTrigger,
        receiveShadow: opts?.receiveShadow ?? !opts?.isTrigger,
      },
      isStatic: true,
      isTrigger: opts?.isTrigger ?? false,
      components: opts?.health
        ? {
            health: {
              maxHp: opts.health.maxHp,
              hp: opts.health.maxHp,
              team: opts.health.team ?? 'neutral',
              invincibleTime: 0,
              destroyOnZero: true,
              onZeroEvent: opts.health.onZeroEvent,
              damageParticle: opts.health.damageParticle ?? '#fde047',
              showWorldHpBar: true,
            },
          }
        : undefined,
    });
    worldEntities.push(ent);
    return ent;
  };

  // ==================== 1. VIBRANT STYLIZED ISLAND, BEACH & OCEAN ====================
  part('Turquoise Ocean', 'water', 0, -1.35, -4, 240, 0.7, 240, '#06b6d4', {
    isTrigger: true,
    opacity: 0.9,
    roughness: 0.14,
    metalness: 0.12,
    castShadow: false,
    receiveShadow: true,
    id: 'br_ocean',
  });
  part('Golden Beach Border', 'terrain', 0, -0.88, -4, 114, 0.75, 114, '#f3d98b', {
    id: 'br_beach',
    roughness: 0.92,
    castShadow: false,
  });
  // Main vibrant Fortnite emerald-lime island ground
  part('Island Meadow', 'ground', 0, -0.5, -4, 96, 1.0, 96, '#4ea832', {
    id: 'br_ground',
    roughness: 0.88,
    castShadow: false,
  });
  // Bright grassy corner hillocks (stylized Fortnite terrain silhouette)
  part('North Hill', 'terrain', -28, 1.1, -30, 28, 3.2, 24, '#65c443', { roughness: 0.9 });
  part('East Hill', 'terrain', 32, 0.9, -28, 24, 2.8, 26, '#5ebb3b', { roughness: 0.9 });
  part('South West Knoll', 'terrain', -34, 0.65, 22, 22, 2.3, 20, '#65c443', { roughness: 0.9 });
  part('South East Knoll', 'terrain', 32, 0.6, 24, 20, 2.2, 18, '#5ebb3b', { roughness: 0.9 });

  // Cobblestone Town Plaza & Dirt Roads connecting all 3 POIs
  part('Clocktower Plaza', 'decor', 0, 0.02, -16, 18, 0.08, 16, '#cbd5e1', {
    isTrigger: true,
    roughness: 0.88,
  });
  part('Central Plaza Trim', 'decor', 0, 0.04, -16, 12, 0.06, 10, '#94a3b8', {
    isTrigger: true,
    roughness: 0.88,
  });
  part('Main South Road', 'decor', 0, 0.015, 6, 6.2, 0.06, 30, '#c29b61', {
    isTrigger: true,
    roughness: 0.96,
  });
  part('West House Road', 'decor', -11, 0.015, -2, 18, 0.06, 4.8, '#c29b61', {
    isTrigger: true,
    roughness: 0.96,
  });
  part('East Retail Road', 'decor', 11, 0.015, -4, 18, 0.06, 4.8, '#c29b61', {
    isTrigger: true,
    roughness: 0.96,
  });

  // ==================== 2. FLOATING BATTLE BUS OVERHEAD (y=29..41, z=-20) ====================
  const bx = -4;
  const by = 29.5;
  const bz = -20;
  // Royal-blue armored bus chassis
  part('Battle Bus Body', 'decor', bx, by, bz, 11.5, 3.6, 4.4, '#1d4ed8', {
    isTrigger: true,
    metalness: 0.35,
    roughness: 0.38,
    id: 'br_battle_bus',
  });
  part('Battle Bus Nose', 'decor', bx + 6.4, by - 0.55, bz, 2.0, 2.3, 3.8, '#1e40af', {
    isTrigger: true,
    metalness: 0.38,
    roughness: 0.35,
  });
  // Iconic yellow trim stripe
  part('Battle Bus Stripe', 'decor', bx + 0.1, by - 0.3, bz, 11.9, 0.52, 4.55, '#facc15', {
    isTrigger: true,
    roughness: 0.4,
  });
  // Tinted side windows & front windshield
  part('Bus Side Windows', 'decor', bx - 0.2, by + 0.78, bz, 9.6, 1.18, 4.56, '#0f172a', {
    isTrigger: true,
    metalness: 0.6,
    roughness: 0.15,
  });
  part('Bus Windshield', 'decor', bx + 5.78, by + 0.72, bz, 0.32, 1.25, 3.6, '#38bdf8', {
    isTrigger: true,
    emissive: '#0284c7',
    emissiveIntensity: 0.45,
    roughness: 0.1,
  });
  // Glowing headlights
  for (const side of [-1.2, 1.2]) {
    part('Bus Headlight', 'decor', bx + 7.45, by - 0.85, bz + side, 0.35, 0.55, 0.65, '#fef08a', {
      isTrigger: true,
      emissive: '#facc15',
      emissiveIntensity: 2.0,
    });
  }
  // Wheels underneath bus
  for (const wx of [-3.6, 3.8]) {
    for (const wz of [-2.2, 2.2]) {
      part('Bus Wheel', 'decor', bx + wx, by - 1.9, bz + wz, 1.5, 1.5, 0.7, '#111827', {
        type: 'cylinder3d',
        rotationX: Math.PI / 2,
        isTrigger: true,
        roughness: 0.8,
      });
    }
  }
  // Twin rear jet thrusters + glowing cyan exhaust flames
  for (const side of [-1.15, 1.15]) {
    part('Bus Thruster', 'decor', bx - 6.3, by - 0.35, bz + side, 1.4, 1.15, 1.15, '#334155', {
      type: 'cylinder3d',
      rotationZ: Math.PI / 2,
      isTrigger: true,
      metalness: 0.65,
      roughness: 0.3,
    });
    part('Bus Flame', 'decor', bx - 8.2, by - 0.35, bz + side, 1.05, 3.2, 1.05, '#38bdf8', {
      type: 'cone3d',
      rotationZ: Math.PI / 2,
      isTrigger: true,
      emissive: '#0ea5e9',
      emissiveIntensity: 2.4,
    });
  }
  // Steel roof struts + glowing cyan burner core
  for (const sx of [-1.3, 1.3]) {
    for (const sz of [-1.0, 1.0]) {
      part('Balloon Strut', 'decor', bx + sx, by + 3.4, bz + sz, 0.22, 3.4, 0.22, '#64748b', {
        isTrigger: true,
        metalness: 0.7,
      });
    }
  }
  part('Burner Core', 'decor', bx, by + 3.5, bz, 1.3, 1.4, 1.3, '#22d3ee', {
    type: 'sphere3d',
    isTrigger: true,
    emissive: '#06b6d4',
    emissiveIntensity: 2.5,
  });
  // Huge striped blue-and-gold Hot-Air Balloon
  part('Battle Balloon', 'decor', bx, by + 8.9, bz, 9.6, 10.6, 9.6, '#1d4ed8', {
    type: 'sphere3d',
    isTrigger: true,
    roughness: 0.45,
    id: 'br_battle_balloon',
  });
  part('Balloon Gold Band', 'decor', bx, by + 8.9, bz, 9.9, 1.5, 9.9, '#facc15', {
    type: 'cylinder3d',
    isTrigger: true,
    emissive: '#ca8a04',
    emissiveIntensity: 0.35,
  });
  part('Balloon Crown Ring', 'decor', bx, by + 11.9, bz, 7.6, 1.0, 7.6, '#f8fafc', {
    type: 'cylinder3d',
    isTrigger: true,
    roughness: 0.5,
  });
  // White clouds drifting around sky
  const brClouds: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [-32, 31, -36, 18, 10],
    [28, 33, -32, 20, 11],
    [-26, 30, 8, 14, 9],
    [34, 32, 12, 16, 10],
  ];
  brClouds.forEach(([cx, cy, cz, cw, cd]) => {
    part('Sky Cloud', 'decor', cx, cy, cz, cw, 2.6, cd, '#ffffff', {
      type: 'box3d',
      isTrigger: true,
      opacity: 0.88,
      roughness: 1.0,
      castShadow: false,
    });
  });

  // ==================== 3. CENTRAL POI: TILTED-STYLE CLOCKTOWER (x=0, z=-16) ====================
  const tx = 0;
  const tz = -16;
  part('Clocktower Base', 'wall', tx, 5.5, tz, 6.8, 11, 6.8, '#b45309', { roughness: 0.85 });
  part('Clocktower Trim Low', 'wall', tx, 1.0, tz, 7.3, 2.0, 7.3, '#e2e8f0', { roughness: 0.78 });
  part('Clocktower Trim Mid', 'wall', tx, 11.2, tz, 7.4, 0.8, 7.4, '#e2e8f0', { roughness: 0.78 });
  part('Clocktower Belfry', 'wall', tx, 14.0, tz, 6.2, 5.0, 6.2, '#d97706', { roughness: 0.82 });
  part('Clocktower Spire Base', 'wall', tx, 16.9, tz, 7.2, 0.8, 7.2, '#e2e8f0', { roughness: 0.78 });
  part('Clocktower Spire', 'decor', tx, 20.5, tz, 6.8, 6.6, 6.8, '#334155', {
    type: 'cone3d',
    isTrigger: true,
    roughness: 0.65,
  });
  // Glowing golden-cream clock faces on all 4 sides
  const clockOffsets: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [0, 14.1, 3.16, 2.6, 0.25],
    [0, 14.1, -3.16, 2.6, 0.25],
    [3.16, 14.1, 0, 0.25, 2.6],
    [-3.16, 14.1, 0, 0.25, 2.6],
  ];
  clockOffsets.forEach(([ox, oy, oz, w, d]) => {
    part('Clock Face', 'decor', tx + ox, oy, tz + oz, w, 2.6, d, '#fef3c7', {
      isTrigger: true,
      emissive: '#f59e0b',
      emissiveIntensity: 0.85,
    });
  });
  // Doorway frame + wooden battle ramp beside tower
  part('Clocktower Doorway', 'decor', tx, 1.4, tz + 3.45, 2.4, 2.8, 0.3, '#1e293b', { isTrigger: true });
  part('Tower Wood Ramp', 'wall', tx - 5.6, 1.7, tz + 1.2, 3.8, 0.45, 5.8, '#b45309', {
    rotationX: 0.56,
    health: { maxHp: 90, onZeroEvent: 'dropWood:25', damageParticle: '#d97706' },
  });

  // ==================== 4. WEST POI: PLEASANT PARK BLUE HOUSE (x=-20, z=-2) ====================
  const hx = -20;
  const hz = -2;
  part('Pleasant House Floor', 'wall', hx, 0.2, hz, 10.6, 0.4, 8.6, '#e2e8f0', { roughness: 0.85 });
  part('Pleasant House Body', 'wall', hx, 3.2, hz, 9.6, 5.6, 7.6, '#3b82f6', { roughness: 0.72 });
  // Pitched red-brown gable roof (left & right slopes)
  part('House Roof Left', 'wall', hx - 2.9, 6.9, hz, 6.2, 0.65, 8.8, '#9a3412', {
    rotationZ: 0.52,
    roughness: 0.8,
  });
  part('House Roof Right', 'wall', hx + 2.9, 6.9, hz, 6.2, 0.65, 8.8, '#9a3412', {
    rotationZ: -0.52,
    roughness: 0.8,
  });
  part('House Gable Peak', 'wall', hx, 7.0, hz, 3.2, 2.2, 7.4, '#3b82f6', { roughness: 0.72 });
  // White trim windows & front door
  part('House Front Door', 'decor', hx + 0.5, 1.6, hz + 3.86, 1.8, 2.8, 0.22, '#78350f', { isTrigger: true });
  for (const wx of [-2.8, 3.1]) {
    part('House Window Frame', 'decor', hx + wx, 2.6, hz + 3.84, 2.1, 1.9, 0.18, '#f8fafc', { isTrigger: true });
    part('House Window Glass', 'decor', hx + wx, 2.6, hz + 3.9, 1.6, 1.4, 0.15, '#7dd3fc', {
      isTrigger: true,
      emissive: '#38bdf8',
      emissiveIntensity: 0.25,
      roughness: 0.12,
    });
  }
  for (const wx of [-2.5, 2.5]) {
    part('House Upper Window', 'decor', hx + wx, 4.9, hz + 3.86, 1.7, 1.2, 0.18, '#bae6fd', { isTrigger: true });
  }
  // Porch awning & pillars + white picket fence
  part('House Porch Awning', 'decor', hx + 0.5, 3.2, hz + 5.1, 5.2, 0.35, 2.4, '#f8fafc', { isTrigger: true });
  for (const px of [-1.8, 2.8]) {
    part('Porch Pillar', 'wall', hx + px, 1.6, hz + 5.9, 0.35, 3.0, 0.35, '#f8fafc');
  }
  part('Yard Fence North', 'wall', hx, 0.75, hz - 7.0, 14.0, 1.1, 0.3, '#f8fafc', {
    health: { maxHp: 45, onZeroEvent: 'dropWood:15', damageParticle: '#f8fafc' },
  });
  part('Yard Fence West', 'wall', hx - 7.0, 0.75, hz, 0.3, 1.1, 14.0, '#f8fafc', {
    health: { maxHp: 45, onZeroEvent: 'dropWood:15', damageParticle: '#f8fafc' },
  });
  part('Yard Fence South L', 'wall', hx - 4.2, 0.75, hz + 7.0, 5.6, 1.1, 0.3, '#f8fafc', {
    health: { maxHp: 45, onZeroEvent: 'dropWood:15', damageParticle: '#f8fafc' },
  });

  // ==================== 5. EAST POI: RETAIL SHOP, GAS STATION & SNIPER WATCHTOWER ====================
  const rx = 20;
  const rz = -4;
  part('Retail Shop Body', 'wall', rx, 2.8, rz, 10.0, 5.2, 7.6, '#eab308', { roughness: 0.72 });
  part('Retail Roof Trim', 'wall', rx, 5.6, rz, 10.6, 0.55, 8.2, '#f8fafc', { roughness: 0.65 });
  // Red & white striped awning
  for (let i = 0; i < 5; i++) {
    part('Shop Awning Stripe', 'decor', rx - 4 + i * 2, 3.1, rz + 4.6, 2.0, 0.35, 2.2, i % 2 === 0 ? '#ef4444' : '#f8fafc', {
      rotationX: 0.28,
      isTrigger: true,
    });
  }
  // Glowing cyan neon roof sign
  part('Retail Neon Sign', 'decor', rx, 6.8, rz + 3.8, 6.6, 1.5, 0.45, '#22d3ee', {
    isTrigger: true,
    emissive: '#06b6d4',
    emissiveIntensity: 1.5,
  });
  // Gas station pumps
  for (const gx of [rx - 3.0, rx + 3.0]) {
    part('Gas Pump', 'prop', gx, 1.1, rz + 7.8, 0.9, 2.2, 0.9, '#ef4444', {
      metalness: 0.4,
      health: { maxHp: 60, onZeroEvent: 'dropMetal:25,score+100', damageParticle: '#f87171' },
    });
  }
  // Sniper watchtower + pre-built Fortnite wooden 1×1 fort & ramp
  const sx = 18;
  const sz = 12;
  part('Watchtower Base', 'wall', sx, 2.5, sz, 4.2, 5.0, 4.2, '#a16207', {
    health: { maxHp: 120, onZeroEvent: 'dropWood:40', damageParticle: '#d97706' },
  });
  part('Watchtower Platform', 'wall', sx, 5.2, sz, 5.4, 0.5, 5.4, '#b45309');
  part('Watchtower Parapet N', 'wall', sx, 6.1, sz - 2.4, 5.4, 1.3, 0.45, '#a16207');
  part('Watchtower Parapet W', 'wall', sx - 2.4, 6.1, sz, 0.45, 1.3, 5.4, '#a16207');
  part('Prebuilt Wood Ramp', 'wall', sx - 4.8, 2.4, sz, 4.6, 0.45, 3.6, '#b45309', {
    rotationZ: 0.62,
    health: { maxHp: 90, onZeroEvent: 'dropWood:25', damageParticle: '#d97706' },
  });
  // Pre-built starter battle cover walls near center
  part('Starter Cover Wall W', 'wall', -5.5, 1.5, 11.5, 4.0, 3.0, 0.45, '#b45309', {
    health: { maxHp: 80, onZeroEvent: 'dropWood:25', damageParticle: '#d97706' },
  });
  part('Starter Cover Ramp E', 'wall', 5.8, 1.2, 11.5, 3.8, 0.45, 4.4, '#b45309', {
    rotationX: 0.55,
    health: { maxHp: 80, onZeroEvent: 'dropWood:25', damageParticle: '#d97706' },
  });

  // ==================== 6. SIGNATURE FORTNITE LOOT: LLAMA, CHESTS, SUPPLY DROP, SLURP ====================
  // Iconic Purple-Cyan Loot Llama (right ahead of player spawn at x=0, z=6!)
  const lx = 0;
  const lz = 6;
  part('Loot Llama Body', 'prop', lx, 1.55, lz, 1.35, 1.15, 1.85, '#9333ea', {
    id: 'br_loot_llama',
    health: { maxHp: 60, onZeroEvent: 'dropWood:50,dropStone:50,dropMetal:50,score+300', damageParticle: '#e879f9' },
  });
  part('Llama Saddle', 'decor', lx, 1.62, lz - 0.05, 1.48, 0.72, 0.92, '#22d3ee', {
    isTrigger: true,
    emissive: '#06b6d4',
    emissiveIntensity: 0.35,
  });
  part('Llama Neck', 'decor', lx, 2.55, lz + 0.65, 0.65, 1.25, 0.65, '#c026d3', { isTrigger: true });
  part('Llama Head', 'decor', lx, 3.15, lz + 0.95, 0.72, 0.62, 1.05, '#a855f7', { isTrigger: true });
  for (const earX of [-0.22, 0.22]) {
    part('Llama Ear', 'decor', lx + earX, 3.65, lz + 0.72, 0.16, 0.52, 0.22, '#f0abfc', { isTrigger: true });
  }
  for (const legX of [-0.42, 0.42]) {
    for (const legZ of [-0.58, 0.58]) {
      part('Llama Leg', 'decor', lx + legX, 0.55, lz + legZ, 0.34, 1.1, 0.34, '#38bdf8', { isTrigger: true });
    }
  }

  // 3 Glowing Golden Treasure Chests (Pleasant porch, Clocktower plaza, Retail watchtower)
  const chestSpots: ReadonlyArray<readonly [string, number, number, number]> = [
    ['Pleasant Chest', hx + 0.5, 0.85, hz + 5.2],
    ['Clocktower Chest', tx + 4.8, 0.6, tz + 4.2],
    ['Retail Tower Chest', sx, 5.9, sz],
  ];
  chestSpots.forEach(([label, cx, cy, cz]) => {
    part(label, 'prop', cx, cy, cz, 1.35, 1.0, 0.95, '#facc15', {
      emissive: '#f59e0b',
      emissiveIntensity: 1.25,
      metalness: 0.55,
      roughness: 0.25,
      health: { maxHp: 40, onZeroEvent: 'dropWood:40,dropStone:30,dropMetal:20,score+200', damageParticle: '#fde047' },
    });
  });

  // Blue Supply Drop Crate + Golden Balloon
  const dx = 11;
  const dz = 6;
  part('Supply Drop Crate', 'prop', dx, 1.0, dz, 2.0, 2.0, 2.0, '#0284c7', {
    id: 'br_supply_drop',
    emissive: '#0ea5e9',
    emissiveIntensity: 0.45,
    metalness: 0.45,
    health: { maxHp: 75, onZeroEvent: 'dropMetal:50,score+250', damageParticle: '#38bdf8' },
  });
  part('Supply Crate Straps', 'decor', dx, 1.0, dz, 2.12, 0.35, 2.12, '#facc15', { isTrigger: true });
  part('Supply Drop Cord', 'decor', dx, 3.8, dz, 0.14, 3.6, 0.14, '#e2e8f0', { isTrigger: true });
  part('Supply Drop Balloon', 'decor', dx, 6.8, dz, 3.6, 3.8, 3.6, '#facc15', {
    type: 'sphere3d',
    isTrigger: true,
    emissive: '#eab308',
    emissiveIntensity: 0.65,
  });

  // Glowing Cyan Slurp Barrel Cluster near Retail Shop
  const slurpSpots: ReadonlyArray<readonly [number, number]> = [
    [rx - 6.8, rz + 3.2],
    [rx - 6.2, rz + 4.4],
    [rx - 7.4, rz + 4.2],
  ];
  slurpSpots.forEach(([sx0, sz0]) => {
    part('Slurp Barrel', 'prop', sx0, 0.75, sz0, 0.95, 1.5, 0.95, '#06b6d4', {
      type: 'cylinder3d',
      emissive: '#22d3ee',
      emissiveIntensity: 1.0,
      metalness: 0.35,
      health: { maxHp: 35, onZeroEvent: 'dropMetal:20,score+100', damageParticle: '#67e8f9' },
    });
  });

  // ==================== 7. HARVESTABLE TREES, BOULDERS, CONTAINERS & BUGGY ====================
  const treeSpots: ReadonlyArray<readonly [number, number, 'pine' | 'broad']> = [
    [-11, 14, 'pine'],
    [-16, 12, 'broad'],
    [-26, 11, 'pine'],
    [-12, -16, 'pine'],
    [-28, -16, 'broad'],
    [9, -22, 'pine'],
    [28, -18, 'pine'],
    [32, 6, 'broad'],
    [26, 18, 'pine'],
    [-4, -32, 'broad'],
  ];
  treeSpots.forEach(([x, z, kind], i) => {
    part(`Harvest Tree ${i + 1}`, 'prop', x, 2.0, z, 1.05, 4.0, 1.05, '#78350f', {
      type: 'cylinder3d',
      health: { maxHp: 50, onZeroEvent: 'dropWood:30', damageParticle: '#a16207' },
    });
    if (kind === 'pine') {
      part('Pine Foliage Low', 'decor', x, 4.2, z, 4.4, 3.2, 4.4, '#15803d', { type: 'cone3d', isTrigger: true });
      part('Pine Foliage High', 'decor', x, 6.2, z, 3.2, 3.0, 3.2, '#22c55e', { type: 'cone3d', isTrigger: true });
    } else {
      part('Broadleaf Canopy', 'decor', x, 4.8, z, 4.2, 3.6, 4.2, '#22c55e', { type: 'sphere3d', isTrigger: true });
      part('Canopy Highlight', 'decor', x + 0.9, 5.5, z - 0.6, 2.8, 2.4, 2.8, '#4ade80', { type: 'sphere3d', isTrigger: true });
    }
  });

  // Stone Boulders (harvestable for Stone)
  const rockSpots: ReadonlyArray<readonly [number, number, number]> = [
    [6.8, -6.2, 2.2],
    [-9.5, -6.5, 2.5],
    [-21, -18, 2.8],
    [13, -18, 2.4],
  ];
  rockSpots.forEach(([x, z, size], i) => {
    part(`Stone Boulder ${i + 1}`, 'prop', x, size * 0.42, z, size, size * 0.85, size * 0.92, '#64748b', {
      type: 'sphere3d',
      roughness: 0.92,
      health: { maxHp: 75, onZeroEvent: 'dropStone:30', damageParticle: '#cbd5e1' },
    });
  });

  // Colorful corrugated shipping containers (harvestable for Metal)
  const containers: ReadonlyArray<readonly [string, number, number, string, number]> = [
    ['Red Container', rx + 8.5, rz - 10, '#dc2626', 0],
    ['Blue Container', rx - 7.5, rz - 11.5, '#0284c7', 0.25],
    ['Orange Container', -11, 2.5, '#ea580c', Math.PI / 2],
  ];
  containers.forEach(([label, x, z, color, ry]) => {
    part(label, 'prop', x, 1.5, z, 5.2, 3.0, 2.4, color, {
      rotationY: ry,
      metalness: 0.55,
      roughness: 0.4,
      health: { maxHp: 100, onZeroEvent: 'dropMetal:30', damageParticle: '#94a3b8' },
    });
  });

  // Stylized Off-Road Buggy parked on main plaza road
  const cx = -3.8;
  const cz = -6.2;
  part('Offroad Buggy', 'prop', cx, 0.9, cz, 2.4, 1.4, 4.2, '#f97316', {
    metalness: 0.5,
    roughness: 0.35,
    health: { maxHp: 90, onZeroEvent: 'dropMetal:30', damageParticle: '#fb923c' },
  });
  part('Buggy Cab', 'decor', cx, 1.8, cz - 0.3, 2.1, 0.95, 2.2, '#0f172a', {
    isTrigger: true,
    metalness: 0.65,
    roughness: 0.2,
  });

  // ==================== 8. EXACTLY 3 STYLIZED 8-HEAD FORTNITE BOTS (tag: 'enemy') ====================
  const botConfigs: ReadonlyArray<{
    id: string;
    name: string;
    x: number;
    z: number;
    preset: 'beginner' | 'normal' | 'pro';
    fireInterval: number;
    aimSpreadDeg: number;
    character: CharacterAppearance;
  }> = [
    {
      id: 'br_bot_1',
      name: 'Neon Drift',
      x: -14,
      z: -8,
      preset: 'beginner',
      fireInterval: 1.2,
      aimSpreadDeg: 12,
      character: {
        presetId: 'br_neon_drift',
        proportions: 'heroic',
        skinColor: '#fbbf8f',
        shirtColor: '#f8fafc',
        pantsColor: '#1e293b',
        shoeColor: '#ec4899',
        accentColor: '#facc15',
        hairColor: '#f472b6',
        eyeColor: '#22d3ee',
        faceStyle: 'determined',
        hatStyle: 'cap',
        accessory: 'backpack',
        headScale: 1.0,
        bodyWidth: 1.0,
        limbLength: 1.05,
      },
    },
    {
      id: 'br_bot_2',
      name: 'Shadow Ops',
      x: 14,
      z: -10,
      preset: 'normal',
      fireInterval: 0.7,
      aimSpreadDeg: 6,
      character: {
        presetId: 'br_shadow_ops',
        proportions: 'heroic',
        skinColor: '#e2e8f0',
        shirtColor: '#111827',
        pantsColor: '#0f172a',
        shoeColor: '#991b1b',
        accentColor: '#ef4444',
        hairColor: '#1f2937',
        eyeColor: '#f43f5e',
        faceStyle: 'visor',
        hatStyle: 'helmet',
        accessory: 'sword',
        headScale: 1.0,
        bodyWidth: 1.04,
        limbLength: 1.05,
      },
    },
    {
      id: 'br_bot_3',
      name: 'Blue Striker',
      x: 0,
      z: -25,
      preset: 'pro',
      fireInterval: 0.45,
      aimSpreadDeg: 3,
      character: {
        presetId: 'br_blue_striker',
        proportions: 'heroic',
        skinColor: '#fed7aa',
        shirtColor: '#2563eb',
        pantsColor: '#1e3a8a',
        shoeColor: '#0f172a',
        accentColor: '#facc15',
        hairColor: '#38bdf8',
        eyeColor: '#facc15',
        faceStyle: 'determined',
        hatStyle: 'helmet',
        accessory: 'cape',
        headScale: 1.0,
        bodyWidth: 1.06,
        limbLength: 1.08,
      },
    },
  ];

  const bots = botConfigs.map((b) =>
    createEntity({
      id: b.id,
      name: b.name,
      tag: 'enemy',
      transform: { x: b.x, y: 1.0, z: b.z, width: 1.0, height: 2.0, depth: 1.0 },
      renderable: {
        type: 'character3d',
        color: b.character.shirtColor,
        character: b.character,
      },
      colliderShape: 'capsule',
      isStatic: false,
      gravityScale: 1,
      components: {
        health: {
          maxHp: 100,
          hp: 100,
          maxShield: 50,
          shield: 50,
          team: 'enemy',
          invincibleTime: 0,
          destroyOnZero: true,
          onZeroEvent: 'score+250,dropWood:30',
          showWorldHpBar: true,
        },
        botAI: {
          skillPreset: b.preset,
          moveSpeed: 5.5,
          sightRange: 44,
          attackRange: 28,
          fireInterval: b.fireInterval,
          aimSpreadDeg: b.aimSpreadDeg,
          buildOnHitChance: 0.65,
          buildCooldown: 6,
          damage: 10,
          targetTags: ['player'],
          showThoughtBubble: true,
        },
      },
    })
  );

  // ==================== 9. PURPLE STORM, CONTROLLER & PLAYER ====================
  const zone = createEntity({
    id: 'br_safe_zone',
    name: 'Purple Storm SafeZone',
    tag: 'zone',
    transform: { x: 0, y: 1, z: -6 },
    renderable: { type: 'empty', color: '#9333ea', visible: false },
    isStatic: true,
    isTrigger: true,
    components: {
      safeZone: {
        centerX: 0,
        centerZ: -6,
        startRadius: 42,
        endRadius: 8,
        waitSeconds: 8,
        shrinkSeconds: 50,
        damagePerSecond: 6,
        targetTags: ['player', 'enemy'],
        visualColor: '#9333ea',
      },
    },
  });

  const controller = createEntity({
    id: 'br_match_ctrl',
    name: 'MatchController',
    tag: 'controller',
    transform: { x: 0, y: 6, z: 0 },
    renderable: { type: 'empty', color: '#a855f7', visible: false },
    isStatic: true,
    isTrigger: true,
    components: {
      script: { enabled: true, language: 'python', code: BR_MATCH_CONTROLLER_SCRIPT },
    },
  });

  const player = createBrFpsPlayer('br', SHOOTING_RANGE_RIFLE_SCRIPT, true);
  player.transform.z = 22;

  return {
    version: 2,
    environment: {
      ...DEFAULT_ENVIRONMENT,
      skyPreset: 'day',
      backgroundColor: '#5ec8ff',
      fogEnabled: true,
      fogColor: '#8ad8ff',
      fogNear: 55,
      fogFar: 175,
      ambientIntensity: 0.95,
    },
    variables: {
      player_hp: 100,
      player_shield: 100,
      wood: 60,
      stone: 20,
      metal: 10,
      alive_count: bots.length + 1,
      elim_count: 0,
      storm_status: 'ZONE WAIT 8s',
      build_mode: 'combat',
    },
    uiWidgets: [
      createUIWidget({ id: 'br_ch', type: 'crosshair', label: '+', x: 50, y: 50 }),
      createUIWidget({ id: 'br_storm', type: 'label', label: '⚡', x: 2, y: 18, color: 'rgba(107, 33, 168, 0.92)', textColor: '#f3e8ff', bindVariable: 'storm_status' }),
      createUIWidget({ id: 'br_map', type: 'minimap', label: 'Island', x: 82, y: 16, color: 'rgba(15, 23, 42, 0.88)', trackTag: 'wall', playerTag: 'player', markerTag: 'enemy' }),
      createUIWidget({ id: 'br_alive', type: 'label', label: '生存', x: 2, y: 25, color: 'rgba(15, 23, 42, 0.9)', textColor: '#f8fafc', bindVariable: 'alive_count' }),
      createUIWidget({ id: 'br_elims', type: 'label', label: '撃破', x: 2, y: 32, color: 'rgba(153, 27, 27, 0.92)', textColor: '#fecaca', bindVariable: 'elim_count' }),
      createUIWidget({ id: 'br_wood', type: 'label', label: '木', x: 2, y: 61, color: 'rgba(120, 53, 15, 0.92)', textColor: '#fde68a', bindVariable: 'wood' }),
      createUIWidget({ id: 'br_stone', type: 'label', label: '石', x: 11, y: 61, color: 'rgba(71, 85, 105, 0.92)', textColor: '#e2e8f0', bindVariable: 'stone' }),
      createUIWidget({ id: 'br_metal', type: 'label', label: '鉄', x: 20, y: 61, color: 'rgba(30, 41, 59, 0.92)', textColor: '#cbd5e1', bindVariable: 'metal' }),
      createUIWidget({ id: 'br_sh', type: 'bar', label: 'Shield', x: 2, y: 76, color: '#38bdf8', maxValue: 100, currentValue: 100, bindVariable: 'player_shield' }),
      createUIWidget({ id: 'br_hp', type: 'bar', label: 'HP', x: 2, y: 86, color: '#22c55e', maxValue: 100, currentValue: 100, bindVariable: 'player_hp' }),
      createUIWidget({ id: 'br_hotbar', type: 'hotbar', hotbarMode: 'build', label: 'Build', x: 80, y: 82 }),
    ],
    entities: [...worldEntities, ...bots, zone, controller, player].map(serializeEntity),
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
  {
    id: '3d-adventure',
    category: 'starter',
    title: '3. 動く橋とスイッチの 3D アクションを作ろう',
    goal: 'アクションステージ（弾発射・動く橋・扉）',
    badge: 'STEP 1 · アクション基本',
    summary:
      'ジャンプ台・親子追従する動く橋・床スイッチ・画面ボタン・弾発射を組み合わせた王道 3D アクションの作り方を学べます。',
    cameraMode: '3d',
    controls: 'WASD/矢印: 3D移動 | Space: ジャンプ | F: 弾発射 | 右ドラッグ: 視点回転',
    steps: [
      '▶ PLAY を押し、F キーで赤い敵（Guard Slime）を撃破しながら水色の Jump Pad で高台へ飛び乗ってみましょう。',
      '高台のオレンジスイッチを踏むか左下の「Open Gate」を押すと扉が上がり Goal へ進めます。',
      '■ STOP 後、Moving Bridge の子になっている Bridge Crystal の Parent 設定や、Gate を動かすスイッチの Inspector を確認して、動く幅や速度を改造してみましょう。',
    ],
    createSceneJSON: create3DAdventureScene,
  },

  // ==================== STEP 2: ギミック＆演出 ====================
  {
    id: 'switch-puzzle',
    category: 'gimmick',
    title: '4. スイッチと画面ボタンの連動パズルを作ろう',
    goal: 'ギミックパズル（UI ボタン × 仕掛け）',
    badge: 'STEP 2 · UI 連動',
    summary:
      'ゲーム内 UI ボタンで隠し橋を動かし、床スイッチで扉を破壊してゴールする「操作ボタンとステージ仕掛けの配線」を学べます。',
    cameraMode: '3d',
    controls: 'A/D: 移動 | Space/W: ジャンプ | 画面左下ボタンをクリック',
    steps: [
      '▶ PLAY を押し、左下の「Raise Bridge (UI)」を押して隠し橋を出現させ、オレンジのスイッチを踏んで扉を壊しましょう。',
      '■ STOP 後、右パネルの「UI」タブを開き、ボタンの Target Name や Action（moveUp / destroy / toggleVisible）がどう配線されているか確認します。',
      '「+ Button」で新しいボタンを 1 つ足して別のオブジェクトを動かせるよう改造し、▶ PLAY で確かめてみましょう。',
    ],
    createSceneJSON: createSwitchPuzzleScene,
  },
  {
    id: '2d-3d-perspective',
    category: 'gimmick',
    title: '5. 2D↔3D 視点切替のトリックパズルを作ろう',
    goal: '視点トリックゲーム（ドリーズーム活用）',
    badge: 'STEP 2 · 視点演出',
    summary:
      '2D 視点では壁に塞がれて見えるのに、3D へ切り替えると奥（Z 軸）に隠し通路が現れる立体パズルの作り方を体験できます。',
    cameraMode: '2d',
    controls: 'Sceneタブの 2D / 3D 切替 | WASD: 3D移動 | Space: ジャンプ',
    steps: [
      'まずは 2D 視点のまま、オレンジの壁が道を塞いでいるように見えることを確認します。',
      '▶ PLAY を押して左下の「🔄 2D ↔ 3D 視点切替」を押し、奥の青い隠し通路へ回り込んでコインと Goal を取りましょう。',
      '■ STOP 後、3D 視点で通路の Z 座標をずらしたり新しい足場を奥に足して、自分だけの錯覚コースを作ってみましょう。',
    ],
    createSceneJSON: createPerspectivePuzzleScene,
  },
  {
    id: 'neon-night-maze',
    category: 'gimmick',
    title: '6. 懐中電灯で進む夜のホラー迷路を作ろう',
    goal: '暗闇探索ゲーム（親子ライト・Fog・Bloom）',
    badge: 'STEP 2 · ライティング演出',
    summary:
      '夜の暗闇と霧（Fog）、プレイヤーに追従する PointLight（懐中電灯）、発光演出（Bloom）で緊張感のある迷路を作るチュートリアルです。',
    cameraMode: '3d',
    controls: 'WASD/矢印: 3D移動 | Worldタブで Fog / Ambient 調整',
    steps: [
      '▶ PLAY を押し、自分の周りの明かりだけを頼りにゴールの光を探して進みましょう。',
      '■ STOP 後、オブジェクトブラウザで「Player Flashlight」が Player の子になっていることを確認し、Light Intensity や Distance を変更します。',
      'World タブの時間帯（朝/昼/夕/夜）や Fog Near / Far、Scene タブの Bloom ON/OFF を切り替えて雰囲気の違いを比べてみましょう。',
    ],
    createSceneJSON: createNeonNightMazeScene,
  },
  {
    id: 'asset-import-lab',
    category: 'gimmick',
    title: '7. 自作ドット絵＆3Dモデル (.glb) ステージを作ろう',
    goal: 'オリジナル素材ゲーム（SpriteSheet・glTF）',
    badge: 'STEP 2 · 素材差し替え',
    summary:
      '手元のドット絵（.png スプライトシート）や 3D モデル（.glb / .gltf）をエンティティに読み込んでゲームに組み込む手順を学べます。',
    cameraMode: '3d',
    controls: 'クリック選択 → Inspector の Assets セクションで画像 / .glb を読込',
    steps: [
      'まず ▶ PLAY を押して、左の「Animated Sprite2D」が 4 フレームのドット絵で自動アニメーションするのを確認しましょう。',
      '■ STOP 後、Animated Sprite2D を選んで Inspector → Assets から自分の画像に差し替えたり、cols / rows / fps を変えて再生速度を調整します。',
      '右の「GLB Model Slot」に手元の .glb ファイルを読み込めば、そのままプレイヤーや敵の見た目として利用できます。',
    ],
    createSceneJSON: createAssetImportLabScene,
  },

  // ==================== STEP 3: 本格ゲーム設計 ====================
  {
    id: 'shooter-arena',
    category: 'design',
    title: '8. 敵を撃破する 3D シューティングを作ろう',
    goal: 'シューティングゲーム（Spawner・Prefab）',
    badge: 'STEP 3 · 弾＆Prefab設計',
    summary:
      'F キーの連射でパトロールする敵を倒し、UI ボタンから Prefab の敵を追加召喚できるシューティングの仕組みを学べます。',
    cameraMode: '3d',
    controls: 'WASD: 3D移動 | Space: ジャンプ | F: 弾発射',
    steps: [
      '▶ PLAY を押し、F キーでドローンを全滅させたあと、左下の「+ Spawn Enemy Prefab」で敵を追加召喚してみましょう。',
      '■ STOP 後、Player の Spawner 設定（cooldown / speed）や敵の Patrol 範囲を確認して連射速度などを改造します。',
      'オリジナル敵を作って Inspector の「★ Prefab」で保存すれば、UI ボタンから何度でも呼び出せるようになります。',
    ],
    createSceneJSON: createShooterArenaScene,
  },
  {
    id: 'rapier-physics-lab',
    category: 'design',
    title: '9. 物理演算で崩すタワー破壊ゲームを作ろう',
    goal: '物理パズル／破壊ゲーム（Rapier3D）',
    badge: 'STEP 3 · 剛体物理',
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
    id: 'blueprint-key-quest',
    category: 'design',
    title: '10. 鍵を集めて脱出する追跡ゲームを作ろう',
    goal: '脱出／RPG ギミック（Blueprint 条件分岐）',
    badge: 'STEP 3 · ノーコード条件',
    summary:
      '追跡 AI（Chase）から逃げつつ鍵を 3 本集め、IF keys >= 3 で封印の扉を開くノーコードイベント（Blueprint）の作り方を学べます。',
    cameraMode: '3d',
    recommendedPhysics: 'aabb',
    controls: 'WASD: 3D移動 | Space: ジャンプ | HPバーと鍵カウントが変数連動',
    steps: [
      '▶ PLAY を押し、赤い Hunter Ghost を避けて鍵を 3 本集め、紫の「Gate Seal」を踏んで脱出扉を開けましょう。',
      '■ STOP 後、Gate Seal の Inspector → Mini-Blueprint で WHEN / IF / THEN ルールを確認し、必要鍵数を変えるなど自由に改造します。',
      'World タブの Game Variables や UI タブのゲージ設定を見ると、HP・鍵数と画面表示がどう連動するか分かります。',
    ],
    createSceneJSON: createBlueprintKeyQuestScene,
  },
  {
    id: 'multi-stage-adventure',
    category: 'design',
    title: '11. Stage 1 → 2 へつながる連続冒険を作ろう',
    goal: 'マルチステージ作品（遷移・変数引継・共有）',
    badge: 'STEP 3 · 複数ステージ',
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
  {
    id: 'grand-temple-showcase',
    category: 'design',
    title: '12. 光・音・パーティクルのある神殿を作ろう',
    goal: '高演出ステージ（PBR・VFX・3D 空間音響）',
    badge: 'STEP 3 · 総合演出',
    summary:
      '星空 Skybox・金属光沢 PBR 守護像（LookAt AI）・炎 VFX・距離減衰＆左右パンの 3D 空間オーディオ・浮遊橋を統合した演出設計を学べます。',
    cameraMode: '3d',
    recommendedPhysics: 'aabb',
    controls: 'WASD: 3D移動 | Space: ジャンプ | ヘッドホン推奨（3D立体音響）',
    steps: [
      '▶ PLAY を押し、中央の紫オーブの周りを左右に動いて 3D 空間オーディオの変化や、LookAt 守護像が追ってくる演出を体験しましょう。',
      '上下する浮遊橋に乗って奥の祭壇ゴールへ到達できます。',
      '■ STOP 後、守護像の Roughness / Metalness や篝火の ParticleEmitter 設定を変えて、自分好みの世界観に調整してみましょう。',
    ],
    createSceneJSON: createGrandTempleShowcaseScene,
  },

  // ==================== STEP 4: スクリプト応用＆本格ゲーム ====================
  {
    id: 'native-blockacraft',
    category: 'script',
    title: '13. BlockaCraft（広大マイクラ風ワールド・羊＆ヤギ）',
    goal: '広大ボクセル建築世界（多バイオーム＋動物＋FPS）',
    badge: 'STEP 4 · FPS + Voxel',
    summary:
      '川・橋・村の小屋・見張り塔・羊の牧場・ヤギが棲む岩山・雪冠の遠景山脈まで広がる広大なボクセル世界です。羊や山ヤギが歩き回る中を自由に採掘・建築できます。',
    cameraMode: 'fps',
    recommendedPhysics: 'aabb',
    controls: '▶ PLAY後クリックで視点ロック | WASD移動 | Spaceジャンプ | F飛行 | 左破壊 / 右設置 | 1〜9切替',
    steps: [
      '▶ PLAY を押すと牧場の羊（レアなピンク羊も！）や木の橋・村の小屋・岩山のヤギが広がります。左クリックで破壊・右クリックで設置・1〜9 キーでブロック切替ができます。',
      'F キーで飛行モードに切り替えると、遠くの雪冠山脈や雲の上から広大なワールドを一望できます。',
      'Character Studio の「🐑 動物」カテゴリで羊や山ヤギの色を変えてさらに追加することもできます！',
    ],
    createSceneJSON: createNativeBlockaCraftScene,
  },
  {
    id: 'custom-igamelogic-breakout',
    category: 'script',
    title: '14. Script で 3D ブロック崩しを作ろう',
    goal: '自作ルールゲーム（Script 入門）',
    badge: 'STEP 4 · Script 入門',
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
  {
    id: 'custom-script-lab',
    category: 'script',
    title: '15. Script で自作ミニカー＆索敵タレットを作ろう',
    goal: '乗り物＆AI ギミック（Raycast・ChaseCamera）',
    badge: 'STEP 4 · Script 応用',
    summary:
      '専用パーツを使わず、汎用 Script・Raycast 接地・速度連動 FOV の ChaseCamera・PathFollower だけで乗り物とタレットを組んだ実践例です。',
    cameraMode: '3d',
    recommendedPhysics: 'aabb',
    controls: 'W/S:アクセル/バック | A/D:ステア | Space:Raycastジャンプ | F:弾発射 | C:後方視点',
    steps: [
      '▶ PLAY を押し、W/A/S/D で自作ミニカーを走らせ、F キーでスプライン周回中の黄色いドローンを狙撃してみましょう。',
      '■ STOP 後、Custom Car や Raycast Turret の Script「⛶ 大きく編集」を開き、Raycast 検知やカメラ追従の書き方を確認できます。',
      'Spline Drone を選ぶと、Path Follower の通過点座標をそのまま編集して飛行ルートを自由に変えられます。',
    ],
    createSceneJSON: createCustomScriptLabScene,
  },
  {
    id: 'kart-grand-prix',
    category: 'script',
    title: '16. Script で 12台・3周のカートレースを改造しよう',
    goal: '本格 3D レースゲーム（SplinePath・Minimap）',
    badge: 'STEP 4 · 集大成',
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
    id: 'br-shooting-range',
    category: 'script',
    title: '17. 射撃場＆建築を作ろう（Health + BuildGrid）',
    goal: 'バトルロワイアル基礎（HP・シールド・木箱破壊・グリッド建築）',
    badge: 'STEP 4 · バトロワ入門',
    summary:
      '画面中央からの Raycast と apply_damage() で木箱（資材ドロップ）・シールド付きダミーを撃ち壊し、集めた Wood で 4m×3m グリッド建築（壁/床/階段）を試せる射撃場です。',
    cameraMode: 'fps',
    recommendedPhysics: 'aabb',
    controls: 'クリックで視点ロック | WASD移動 | 左クリック/F:射撃 | Q:建築切替 | Z/X/C:壁/床/階段 | R:回転 | 右クリック:建築',
    steps: [
      '▶ PLAY を押して画面をクリックすると FPS 照準モードになります。左クリック（または F キー）で木箱・シールド付きダミー・移動的を撃って壊しましょう。',
      '木箱を壊して Wood が貯まったら Q キーで建築モードを ON にし、Z(壁) / X(床) / C(階段)・R(回転)・右クリックで 4m×3m グリッド上に建築できます。',
      '建てた壁は銃弾（Raycast）を遮り、撃ち続けると壊れます。■ STOP 後、Range Shooter の Build Grid や Script「⛶ 大きく編集」から数値を自由に改造しましょう！',
    ],
    createSceneJSON: createShootingRangeScene,
  },
  {
    id: 'br-lesson-1',
    category: 'script',
    title: '18. [BR #1] 光線で箱の名前を表示しよう（Raycast）',
    goal: '関数呼び出し・Raycast の基礎',
    badge: 'STEP 4 · BR #1',
    summary: '画面中央から Raycast を飛ばし、当たったオブジェクトの名前を HUD にリアルタイム表示します。',
    cameraMode: 'fps',
    recommendedPhysics: 'aabb',
    controls: 'クリックで視点ロック | WASD移動',
    steps: [
      '▶ PLAY 後、画面中央の照準を赤・黄・青の箱に向けて Target 表示が変わるのを確認します。',
      '■ STOP 後、BR Player の Script を開いて ctx.get_camera_aim_ray() と ctx.raycast() の戻り値を読んでみましょう。',
    ],
    createSceneJSON: createBrLesson1Scene,
  },
  {
    id: 'br-lesson-2',
    category: 'script',
    title: '19. [BR #2] 箱を撃って HP を減らそう（Health）',
    goal: '変数・引き算・if 文とダメージ',
    badge: 'STEP 4 · BR #2',
    summary: '左クリック/F で apply_damage(hit.entity, 25, "player", ctx) を呼び出し、3 発で箱を壊します。',
    cameraMode: 'fps',
    recommendedPhysics: 'aabb',
    controls: 'クリックで視点ロック | 左クリック/F: 射撃',
    steps: [
      '▶ PLAY 後、木箱を撃って頭上 HP バーが 25 ずつ減り、3 発で破壊されるのを確認します。',
      'スクリプトのダメージ量を 25 → 75 に変えると 1 発で壊れることを試してみましょう！',
    ],
    createSceneJSON: createBrLesson2Scene,
  },
  {
    id: 'br-lesson-3',
    category: 'script',
    title: '20. [BR #3] 4m 刻みで壁を建てよう（グリッドスナップ）',
    goal: 'round() による座標スナップ・Entity 生成',
    badge: 'STEP 4 · BR #3',
    summary: '地面のクリック位置を round(pos / 4.0) * 4.0 で 4m グリッドに揃え、create_entity() で壁を配置します。',
    cameraMode: 'fps',
    recommendedPhysics: 'aabb',
    controls: 'クリックで視点ロック | 左クリック/B: 壁を配置',
    steps: [
      '▶ PLAY 後、地面に向けてクリックし、壁がきれいな 4m マス目に揃って並ぶのを体感しましょう。',
      '4.0 を 2.0 や 6.0 に変更してグリッド幅の違いを試してみましょう。',
    ],
    createSceneJSON: createBrLesson3Scene,
  },
  {
    id: 'br-lesson-4',
    category: 'script',
    title: '21. [BR #4] 資材がないと建てられないようにしよう',
    goal: 'リソース管理・UI 変数更新',
    badge: 'STEP 4 · BR #4',
    summary: '変数 wood が 10 以上ある時だけ建築でき、足りない時は警告音とメッセージを出します。',
    cameraMode: 'fps',
    recommendedPhysics: 'aabb',
    controls: 'クリックで視点ロック | 左クリック/B: 壁を配置 (-10 Wood)',
    steps: [
      '▶ PLAY 後、Wood 30 から壁を 3 枚建て、4 枚目で「資材不足！」警告になることを確認します。',
      '消費量 10 や初期 Wood を変えてバランス調整を体験しましょう。',
    ],
    createSceneJSON: createBrLesson4Scene,
  },
  {
    id: 'br-lesson-5',
    category: 'script',
    title: '22. [BR #5] 近い時だけ撃ってくる敵を作ろう（BotAI）',
    goal: '距離判定・遮蔽判定・状態遷移',
    badge: 'STEP 4 · BR #5',
    summary: '視界・遮蔽物・被弾防御建築を備えた自律 BOT の思考バッジ（ROAM / COMBAT / DEFEND）を観察できます。',
    cameraMode: 'fps',
    recommendedPhysics: 'aabb',
    controls: 'クリックで視点ロック | WASD移動 | 左クリック/F: 射撃',
    steps: [
      '▶ PLAY 後、壁の陰に隠れると ROAM、前に出ると COMBAT、撃つと DEFEND で木壁を建てる様子を観察しましょう。',
      'Inspector で Scout Bot の skillPreset（beginner / normal / pro）を切り替えて強さを比較できます。',
    ],
    createSceneJSON: createBrLesson5Scene,
  },
  {
    id: 'br-lesson-6',
    category: 'script',
    title: '23. [BR #6] 狭まる安全地帯と外ダメージ（SafeZone）',
    goal: '毎フレーム経過時間 dt と内外判定',
    badge: 'STEP 4 · BR #6',
    summary: '半透明ストーム円柱とミニマップの現在円/最終円を見ながら、ゾーン外のシールド貫通ダメージを体感できます。',
    cameraMode: 'fps',
    recommendedPhysics: 'aabb',
    controls: 'クリックで視点ロック | WASD移動',
    steps: [
      '▶ PLAY 後、3 秒待つとストームが縮小を始めます。右上のミニマップに白線（現在円）と点線（最終円）が表示されます。',
      'あえてゾーン外へ出て、シールドが残ったまま HP だけ削られる（ignoreShield）挙動を確認しましょう。',
    ],
    createSceneJSON: createBrLesson6Scene,
  },
  {
    id: 'br-battle-royale',
    category: 'script',
    title: '24. Blocka Royale（フォートナイト風バトロワ）',
    goal: '本格フォートナイト風サンプル（全機能統合）',
    badge: 'STEP 4 · 集大成',
    summary:
      '空飛ぶバトルバス・時計塔・青い家・ショップ＆見張り塔・ルートラマ・金宝箱・補給物資・スラープ樽・紫ストーム・8頭身BOT 3体・建築・ミニマップを統合したフォートナイト風バトロワです。',
    cameraMode: 'fps',
    recommendedPhysics: 'aabb',
    controls: 'クリックで視点ロック | WASD:移動 | 左クリック/F:射撃 | V:肩越し視点 | Q:建築切替 | Z/X/C:壁/床/階段 | R:回転 | 右クリック:建築',
    steps: [
      '▶ PLAY 後、正面の紫のルートラマや金宝箱・補給物資・木/石/コンテナを撃って資材を集め、Q キーで建築モードに切り替えて戦いましょう。',
      '空に浮かぶバトルバスや紫のストームの壁を目印にしつつ、3 体の 8頭身 BOT を全員撃破すれば VICTORY ROYALE! です。',
      '■ STOP 後、MatchController の Python Script や各 BOT のスキン/強さ、SafeZone 縮小速度を自由にカスタマイズできます。',
    ],
    createSceneJSON: createMiniBattleRoyaleScene,
  },
];
