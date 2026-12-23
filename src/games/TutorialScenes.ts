import {
  DEFAULT_ENVIRONMENT,
  SCRIPT_TEMPLATES,
  VOXEL_BLOCK_META,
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
 * チュートリアル 10: マイクラ風ボクセル世界（エディタ標準 Entity + Behavior + UIWidget で完全構築）
 */
function createNativeBlockaCraftScene(): SceneJSON {
  const entities = [];
  let idx = 0;

  const addBlock = (x: number, y: number, z: number, preset: VoxelBlockPreset) => {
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

  // 1. 地形（9x9 の丘陵グラス＋岩盤）
  const r = 4;
  for (let x = -r; x <= r; x++) {
    for (let z = -r; z <= r; z++) {
      const hill = x >= 2 && z <= -1 ? 1 : 0;
      addBlock(x, -1, z, 'bedrock');
      addBlock(x, 0, z, hill > 0 ? 'dirt' : 'grass');
      if (hill > 0) {
        addBlock(x, 1, z, 'grass');
      }
    }
  }

  // 2. オークの木
  const tx = -3;
  const tz = -3;
  addBlock(tx, 1, tz, 'wood');
  addBlock(tx, 2, tz, 'wood');
  addBlock(tx, 3, tz, 'wood');
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      if (dx === 0 && dz === 0) continue;
      addBlock(tx + dx, 3, tz + dz, 'leaves');
    }
  }
  addBlock(tx, 4, tz, 'leaves');

  // 3. スターター小屋（室内高3ブロックで頭がつかえず快適に入れる設計）
  for (let dx = 0; dx <= 2; dx++) {
    for (let dz = 0; dz <= 2; dz++) {
      const isEdge = dx === 0 || dx === 2 || dz === 0 || dz === 2;
      if (isEdge) {
        const isDoorway = dx === 0 && dz === 1;
        if (!isDoorway) {
          addBlock(2 + dx, 2, -3 + dz, 'planks');
          addBlock(2 + dx, 3, -3 + dz, dx === 2 && dz === 1 ? 'glass' : 'planks');
        }
        addBlock(2 + dx, 4, -3 + dz, 'planks');
      }
      addBlock(2 + dx, 5, -3 + dz, 'wood');
    }
  }
  addBlock(3, 4, -2, 'glowstone');

  // 4. 一人称マイクラプレイヤー（PlayerControl fps + VoxelBuilder）
  const player = createEntity({
    id: 'mc_player',
    name: 'Craft Player',
    tag: 'player',
    transform: { x: -1, y: 2.0, z: 3, width: 0.7, height: 1.5, depth: 0.7 },
    renderable: { type: 'box3d', color: '#38bdf8' },
    gravityScale: 1,
    isStatic: false,
    components: {
      playerControl: { mode: 'fps', moveSpeed: 5.5, jumpForce: 9.8, flyMode: false },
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
      fogColor: '#9fd0ff',
      fogNear: 16,
      fogFar: 48,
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
  const bots = [
    { id: 'br_bot_1', name: 'Bot Alpha', x: -16, z: -14, preset: 'beginner' as const, fireInterval: 1.2, aimSpreadDeg: 12 },
    { id: 'br_bot_2', name: 'Bot Bravo', x: 16, z: -12, preset: 'normal' as const, fireInterval: 0.7, aimSpreadDeg: 6 },
    { id: 'br_bot_3', name: 'Bot Charlie', x: 0, z: -24, preset: 'pro' as const, fireInterval: 0.45, aimSpreadDeg: 3 },
  ].map((b) =>
    createEntity({
      id: b.id,
      name: b.name,
      tag: 'enemy',
      transform: { x: b.x, y: 1, z: b.z, width: 1.1, height: 2.0, depth: 1.1 },
      renderable: { type: 'capsule3d', color: '#ef4444' },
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
          sightRange: 38,
          attackRange: 26,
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

  const props: Entity[] = [
    createEntity({
      id: 'br_wood_1', name: 'Wood Stack', tag: 'prop',
      transform: { x: -6, y: 1, z: 6, width: 2.2, height: 2, depth: 2.2 },
      renderable: { type: 'box3d', color: '#a16207' }, isStatic: true,
      components: { health: { maxHp: 50, hp: 50, team: 'neutral', invincibleTime: 0, destroyOnZero: true, onZeroEvent: 'dropWood:30', showWorldHpBar: true } },
    }),
    createEntity({
      id: 'br_stone_1', name: 'Stone Boulder', tag: 'prop',
      transform: { x: 6, y: 1, z: 6, width: 2.4, height: 2, depth: 2.4 },
      renderable: { type: 'box3d', color: '#64748b' }, isStatic: true,
      components: { health: { maxHp: 75, hp: 75, team: 'neutral', invincibleTime: 0, destroyOnZero: true, onZeroEvent: 'dropStone:30', showWorldHpBar: true } },
    }),
    createEntity({
      id: 'br_metal_1', name: 'Metal Container', tag: 'prop',
      transform: { x: 0, y: 1.5, z: -2, width: 4.5, height: 3, depth: 2.4 },
      renderable: { type: 'box3d', color: '#475569', metalness: 0.65, roughness: 0.35 }, isStatic: true,
      components: { health: { maxHp: 100, hp: 100, team: 'neutral', invincibleTime: 0, destroyOnZero: true, onZeroEvent: 'dropMetal:30', showWorldHpBar: true } },
    }),
  ];

  const zone = createEntity({
    id: 'br_safe_zone',
    name: 'Storm SafeZone',
    tag: 'zone',
    transform: { x: 0, y: 1, z: 0 },
    renderable: { type: 'empty', color: '#38bdf8', visible: false },
    isStatic: true,
    isTrigger: true,
    components: {
      safeZone: {
        centerX: 0,
        centerZ: -4,
        startRadius: 36,
        endRadius: 8,
        waitSeconds: 8,
        shrinkSeconds: 50,
        damagePerSecond: 6,
        targetTags: ['player', 'enemy'],
        visualColor: '#38bdf8',
      },
    },
  });

  const controller = createEntity({
    id: 'br_match_ctrl',
    name: 'MatchController',
    tag: 'controller',
    transform: { x: 0, y: 6, z: 0 },
    renderable: { type: 'empty', color: '#38bdf8', visible: false },
    isStatic: true,
    isTrigger: true,
    components: {
      script: { enabled: true, language: 'python', code: BR_MATCH_CONTROLLER_SCRIPT },
    },
  });

  const player = createBrFpsPlayer('br', SHOOTING_RANGE_RIFLE_SCRIPT, true);

  return {
    version: 2,
    environment: { ...DEFAULT_ENVIRONMENT, skyPreset: 'day', fogEnabled: true, fogColor: '#bae6fd', fogNear: 35, fogFar: 120 },
    variables: {
      player_hp: 100,
      player_shield: 100,
      wood: 60,
      stone: 0,
      metal: 0,
      alive_count: bots.length + 1,
      elim_count: 0,
      storm_status: 'ZONE WAIT 8s',
      build_mode: 'combat',
    },
    uiWidgets: [
      createUIWidget({ id: 'br_ch', type: 'crosshair', label: '+', x: 50, y: 50 }),
      createUIWidget({ id: 'br_storm', type: 'label', label: '', x: 2, y: 12, color: 'rgba(14,116,144,0.9)', textColor: '#e0f2fe', bindVariable: 'storm_status' }),
      createUIWidget({ id: 'br_map', type: 'minimap', label: 'Island', x: 82, y: 16, color: 'rgba(15,23,42,0.88)', trackTag: 'prop', playerTag: 'player', markerTag: 'enemy' }),
      createUIWidget({ id: 'br_alive', type: 'label', label: '生存', x: 2, y: 19, color: 'rgba(15,23,42,0.88)', textColor: '#f8fafc', bindVariable: 'alive_count' }),
      createUIWidget({ id: 'br_elims', type: 'label', label: '撃破', x: 2, y: 26, color: 'rgba(153,27,27,0.9)', textColor: '#fecaca', bindVariable: 'elim_count' }),
      createUIWidget({ id: 'br_sh', type: 'bar', label: 'Shield', x: 2, y: 78, color: '#38bdf8', maxValue: 100, currentValue: 100, bindVariable: 'player_shield' }),
      createUIWidget({ id: 'br_hp', type: 'bar', label: 'HP', x: 2, y: 88, color: '#10b981', maxValue: 100, currentValue: 100, bindVariable: 'player_hp' }),
      createUIWidget({ id: 'br_wood', type: 'label', label: '木', x: 2, y: 69, color: 'rgba(120,53,15,0.9)', textColor: '#fde68a', bindVariable: 'wood' }),
      createUIWidget({ id: 'br_hotbar', type: 'hotbar', hotbarMode: 'build', label: 'Build', x: 80, y: 82 }),
    ],
    entities: [createBrBaseGround('br', 88), ...props, ...bots, zone, controller, player].map(serializeEntity),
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
    title: '13. マイクラ風の 3D ボクセル建築ゲームを作ろう',
    goal: 'ボクセル建築世界（FPS・破壊/設置・Hotbar）',
    badge: 'STEP 4 · FPS + Voxel',
    summary:
      '標準の Voxel ブロック・FPS カメラ・VoxelBuilder・Hotbar UI だけで作られた建築世界です。改造してそのまま自分のワールドにできます。',
    cameraMode: 'fps',
    recommendedPhysics: 'aabb',
    controls: '▶ PLAY後クリックで視点ロック | WASD移動 | Spaceジャンプ | F飛行 | 左破壊 / 右設置 | 1〜9切替',
    steps: [
      '▶ PLAY を押して画面をクリックすると一人称視点になり、左クリックで破壊・右クリックで設置・1〜9 キーでブロック切替ができます。',
      'ESC → ■ STOP で編集モードに戻り、Scene タブの 3D 視点と左の「🌳 Objects（タグ別: voxel 折りたたみ）」を使えば全体を見渡して建築を編集できます。',
      'World タブで時間帯を「夕方」や「夜」に切り替えると、グロウストーンの光が際立つ街づくりも楽しめます！',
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
    title: '24. ミニ・バトルロワイアル（建築 × SafeZone × BOT）',
    goal: 'フラッグシップ 3D TPS/FPS サンプル（全機能統合）',
    badge: 'STEP 4 · 集大成',
    summary: 'Health・BuildGrid・SafeZone・3 体の自律 BotAI・ミニマップ円描画・ヒットマーカー・VICTORY ROYALE! を統合したプレイ可能なミニ・バトロワです。',
    cameraMode: 'fps',
    recommendedPhysics: 'aabb',
    controls: 'クリックで視点ロック | WASD:移動 | 左クリック/F:射撃 | Q:建築切替 | Z/X/C:壁/床/階段 | R:回転 | 右クリック:建築',
    steps: [
      '▶ PLAY 後、木・石・鉄を壊して資材を集め、Q キーで建築モードに切り替えて遮蔽壁や階段を建てながら戦いましょう。',
      '右上のミニマップの白円（現在の安全地帯）の内側を保ちつつ、3 体の BOT をすべて撃破すれば VICTORY ROYALE! です。',
      '■ STOP 後、MatchController の Python Script や各 BOT の skillPreset / SafeZone 縮小速度を自由にカスタマイズできます。',
    ],
    createSceneJSON: createMiniBattleRoyaleScene,
  },
];
