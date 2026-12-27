import {
  CHARACTER_PRESETS,
  DEFAULT_CHARACTER_APPEARANCE,
  SCRIPT_TEMPLATES,
  type CreateEntityOptions,
  createDefaultBehavior,
  createDefaultSplineRoadConfig,
  createDefaultTerrainConfig,
  generateEntityId,
} from '../engine';

export type AssetCategory = 'nature' | 'building' | 'character' | 'gameplay';

export interface AssetCatalogItem {
  id: string;
  name: string;
  emoji: string;
  category: AssetCategory;
  description: string;
  accentColor: string;
  buildEntities: (x: number, y: number, z: number) => CreateEntityOptions[];
}

export const ASSET_CATEGORIES: ReadonlyArray<{
  key: AssetCategory;
  label: string;
  emoji: string;
}> = [
  { key: 'nature', label: '自然', emoji: '🌲' },
  { key: 'building', label: '建築・街', emoji: '🏠' },
  { key: 'character', label: 'キャラ・敵', emoji: '🧑' },
  { key: 'gameplay', label: 'ギミック', emoji: '🎮' },
];

export const ASSET_CATALOG: readonly AssetCatalogItem[] = [
  // ==================== 自然 ====================
  {
    id: 'tree_oak',
    name: '広葉樹',
    emoji: '🌳',
    category: 'nature',
    description: '丸い葉冠と幹の親子セット。幹を動かすと全体が移動します。',
    accentColor: '#16a34a',
    buildEntities: (x, y, z) => {
      const rootId = generateEntityId('oak');
      return [
        {
          id: rootId,
          name: 'Oak Tree',
          tag: 'nature',
          transform: { x, y: y + 1.6, z, width: 0.72, height: 3.2, depth: 0.72 },
          renderable: { type: 'cylinder3d', color: '#78350f', roughness: 0.92 },
          isStatic: true,
        },
        {
          name: 'Oak Crown',
          tag: 'nature',
          parentId: rootId,
          transform: { x, y: y + 4.0, z, width: 3.2, height: 2.6, depth: 3.2 },
          renderable: { type: 'sphere3d', color: '#16a34a', roughness: 0.82 },
          isStatic: true,
          colliderShape: 'sphere',
        },
      ];
    },
  },
  {
    id: 'tree_pine',
    name: '針葉樹',
    emoji: '🌲',
    category: 'nature',
    description: '3 段の葉を持つ山岳・森林向けの針葉樹セット。',
    accentColor: '#14532d',
    buildEntities: (x, y, z) => {
      const rootId = generateEntityId('pine');
      return [
        {
          id: rootId,
          name: 'Pine Tree',
          tag: 'nature',
          transform: { x, y: y + 1.5, z, width: 0.65, height: 3.0, depth: 0.65 },
          renderable: { type: 'cylinder3d', color: '#78350f', roughness: 0.92 },
          isStatic: true,
        },
        {
          name: 'Pine Tier 1',
          tag: 'nature',
          parentId: rootId,
          transform: { x, y: y + 3.4, z, width: 3.3, height: 2.0, depth: 3.3 },
          renderable: { type: 'cone3d', color: '#14532d', roughness: 0.86 },
          isStatic: true,
        },
        {
          name: 'Pine Tier 2',
          tag: 'nature',
          parentId: rootId,
          transform: { x, y: y + 4.65, z, width: 2.4, height: 1.8, depth: 2.4 },
          renderable: { type: 'cone3d', color: '#166534', roughness: 0.86 },
          isStatic: true,
        },
        {
          name: 'Pine Tier 3',
          tag: 'nature',
          parentId: rootId,
          transform: { x, y: y + 5.75, z, width: 1.5, height: 1.5, depth: 1.5 },
          renderable: { type: 'cone3d', color: '#15803d', roughness: 0.86 },
          isStatic: true,
        },
      ];
    },
  },
  {
    id: 'tree_palm',
    name: 'ヤシの木',
    emoji: '🌴',
    category: 'nature',
    description: '海辺・島・砂漠のオアシスに合うヤシの木セット。',
    accentColor: '#22c55e',
    buildEntities: (x, y, z) => {
      const rootId = generateEntityId('palm');
      const fronds: CreateEntityOptions[] = [0, 1, 2, 3].map((i) => {
        const ang = (i * Math.PI) / 2 + 0.4;
        return {
          name: `Palm Frond ${i + 1}`,
          tag: 'nature',
          parentId: rootId,
          transform: {
            x: x + Math.cos(ang) * 1.35,
            y: y + 4.6,
            z: z + Math.sin(ang) * 1.35,
            rotationY: -ang,
            rotationZ: -0.22,
            width: 2.9,
            height: 0.42,
            depth: 1.05,
          },
          renderable: { type: 'sphere3d', color: '#22c55e', roughness: 0.8 },
          isStatic: true,
        };
      });
      return [
        {
          id: rootId,
          name: 'Palm Tree',
          tag: 'nature',
          transform: { x, y: y + 2.25, z, width: 0.58, height: 4.5, depth: 0.58 },
          renderable: { type: 'cylinder3d', color: '#92400e', roughness: 0.9 },
          isStatic: true,
        },
        ...fronds,
      ];
    },
  },
  {
    id: 'boulder',
    name: '岩',
    emoji: '🪨',
    category: 'nature',
    description: '草原や渓谷のアクセントになる自然岩（球体コライダー）。',
    accentColor: '#64748b',
    buildEntities: (x, y, z) => [
      {
        name: 'Boulder',
        tag: 'nature',
        transform: { x, y: y + 0.65, z, width: 2.0, height: 1.4, depth: 1.7 },
        renderable: { type: 'sphere3d', color: '#64748b', roughness: 0.95 },
        isStatic: true,
        colliderShape: 'sphere',
      },
    ],
  },
  {
    id: 'bush',
    name: '茂み',
    emoji: '🌿',
    category: 'nature',
    description: '道沿いや庭に置けるグリーンの植え込み。',
    accentColor: '#15803d',
    buildEntities: (x, y, z) => [
      {
        name: 'Bush',
        tag: 'nature',
        transform: { x, y: y + 0.5, z, width: 1.7, height: 1.1, depth: 1.5 },
        renderable: { type: 'sphere3d', color: '#15803d', roughness: 0.88 },
        isStatic: true,
        colliderShape: 'sphere',
      },
    ],
  },
  {
    id: 'pond',
    name: '水たまり / 池',
    emoji: '💧',
    category: 'nature',
    description: '半透明の青い小さな池（すり抜け Trigger）。',
    accentColor: '#0ea5e9',
    buildEntities: (x, y, z) => [
      {
        name: 'Small Pond',
        tag: 'water',
        transform: { x, y: y + 0.08, z, width: 7.5, height: 0.16, depth: 6.0 },
        renderable: {
          type: 'cylinder3d',
          color: '#0ea5e9',
          emissive: '#0284c7',
          emissiveIntensity: 0.18,
          roughness: 0.1,
          metalness: 0.35,
          opacity: 0.78,
        },
        isStatic: true,
        isTrigger: true,
      },
    ],
  },
  {
    id: 'open_world_terrain',
    name: '広大ハイトマップ地形 (240m)',
    emoji: '🏔️',
    category: 'nature',
    description: '1 Entity で 240×240m の丘・谷・山脈を生成。中央平坦スポーン＆斜面物理対応。',
    accentColor: '#15803d',
    buildEntities: (x, y, z) => [
      {
        name: 'OpenWorld Terrain',
        tag: 'ground',
        transform: { x, y, z, width: 240, height: 1, depth: 240 },
        renderable: {
          type: 'terrain3d',
          color: '#5b8a42',
          terrain: createDefaultTerrainConfig({
            seed: 42,
            width: 240,
            depth: 240,
            heightScale: 18,
            biome: 'grassland',
            flatCenterRadius: 18,
            segments: 96,
          }),
          castShadow: false,
          receiveShadow: true,
        },
        isStatic: true,
      },
    ],
  },

  // ==================== 建築・街 ====================
  {
    id: 'house_cabin',
    name: '木の家',
    emoji: '🏠',
    category: 'building',
    description: '壁・三角屋根・ドア・光る窓を親子でまとめたログハウス。',
    accentColor: '#b45309',
    buildEntities: (x, y, z) => {
      const rootId = generateEntityId('house');
      return [
        {
          id: rootId,
          name: 'Cabin House',
          tag: 'building',
          transform: { x, y: y + 1.9, z, width: 5.2, height: 3.8, depth: 4.8 },
          renderable: { type: 'box3d', color: '#b45309', roughness: 0.88 },
          isStatic: true,
        },
        {
          name: 'Cabin Roof',
          tag: 'building',
          parentId: rootId,
          transform: { x, y: y + 4.9, z, width: 7.4, height: 2.4, depth: 6.8 },
          renderable: { type: 'cone3d', color: '#991b1b', roughness: 0.82 },
          isStatic: true,
        },
        {
          name: 'Cabin Door',
          tag: 'building',
          parentId: rootId,
          transform: { x, y: y + 1.05, z: z + 2.45, width: 1.2, height: 2.1, depth: 0.18 },
          renderable: { type: 'box3d', color: '#451a03', roughness: 0.9 },
          isStatic: true,
        },
        {
          name: 'Cabin Window',
          tag: 'building',
          parentId: rootId,
          transform: { x: x + 1.5, y: y + 2.2, z: z + 2.45, width: 1.1, height: 1.0, depth: 0.14 },
          renderable: { type: 'box3d', color: '#fef08a', emissive: '#facc15', emissiveIntensity: 0.9 },
          isStatic: true,
        },
      ];
    },
  },
  {
    id: 'gazebo',
    name: 'あずまや',
    emoji: '⛩️',
    category: 'building',
    description: '床・柱・屋根・ランタン付きの木製休憩所。',
    accentColor: '#dc2626',
    buildEntities: (x, y, z) => {
      const rootId = generateEntityId('gazebo');
      const posts: CreateEntityOptions[] = [];
      for (const sx of [-2.4, 2.4]) {
        for (const sz of [-2.4, 2.4]) {
          posts.push({
            name: `Gazebo Post`,
            tag: 'building',
            parentId: rootId,
            transform: { x: x + sx, y: y + 1.9, z: z + sz, width: 0.38, height: 3.4, depth: 0.38 },
            renderable: { type: 'cylinder3d', color: '#78350f', roughness: 0.9 },
            isStatic: true,
          });
        }
      }
      return [
        {
          id: rootId,
          name: 'Gazebo',
          tag: 'building',
          transform: { x, y: y + 0.18, z, width: 6.6, height: 0.36, depth: 6.6 },
          renderable: { type: 'cylinder3d', color: '#92400e', roughness: 0.9 },
          isStatic: true,
        },
        ...posts,
        {
          name: 'Gazebo Roof',
          tag: 'building',
          parentId: rootId,
          transform: { x, y: y + 4.55, z, width: 7.8, height: 2.1, depth: 7.8 },
          renderable: { type: 'cone3d', color: '#b91c1c', roughness: 0.8 },
          isStatic: true,
        },
      ];
    },
  },
  {
    id: 'bridge',
    name: '木製の橋',
    emoji: '🌉',
    category: 'building',
    description: '川や段差に渡せる手すり付きの木橋セット。',
    accentColor: '#92400e',
    buildEntities: (x, y, z) => {
      const rootId = generateEntityId('bridge');
      return [
        {
          id: rootId,
          name: 'Wooden Bridge',
          tag: 'building',
          transform: { x, y: y + 0.2, z, width: 10, height: 0.4, depth: 4.0 },
          renderable: { type: 'box3d', color: '#92400e', roughness: 0.88 },
          isStatic: true,
        },
        {
          name: 'Bridge Rail L',
          tag: 'building',
          parentId: rootId,
          transform: { x, y: y + 0.85, z: z - 1.85, width: 10, height: 0.85, depth: 0.25 },
          renderable: { type: 'box3d', color: '#78350f', roughness: 0.9 },
          isStatic: true,
        },
        {
          name: 'Bridge Rail R',
          tag: 'building',
          parentId: rootId,
          transform: { x, y: y + 0.85, z: z + 1.85, width: 10, height: 0.85, depth: 0.25 },
          renderable: { type: 'box3d', color: '#78350f', roughness: 0.9 },
          isStatic: true,
        },
      ];
    },
  },
  {
    id: 'streetlamp',
    name: '街灯 (光源)',
    emoji: '🏮',
    category: 'building',
    description: '夜モードで周囲を照らす PointLight 付き街灯。',
    accentColor: '#facc15',
    buildEntities: (x, y, z) => {
      const rootId = generateEntityId('lamp');
      return [
        {
          id: rootId,
          name: 'Street Lamp',
          tag: 'building',
          transform: { x, y: y + 2.2, z, width: 0.32, height: 4.4, depth: 0.32 },
          renderable: { type: 'cylinder3d', color: '#475569', metalness: 0.6 },
          isStatic: true,
        },
        {
          name: 'Lamp Light',
          tag: 'light',
          parentId: rootId,
          transform: { x, y: y + 4.55, z, width: 0.55, height: 0.55, depth: 0.55 },
          renderable: { type: 'pointLight', color: '#fef08a', lightIntensity: 18, lightDistance: 24 },
          isStatic: true,
          isTrigger: true,
        },
      ];
    },
  },
  {
    id: 'fence',
    name: '木の柵',
    emoji: '🚧',
    category: 'building',
    description: '牧場や道の境界に並べられる木製フェンス。',
    accentColor: '#a16207',
    buildEntities: (x, y, z) => [
      {
        name: 'Wood Fence',
        tag: 'building',
        transform: { x, y: y + 0.55, z, width: 4.2, height: 1.1, depth: 0.3 },
        renderable: { type: 'box3d', color: '#a16207', roughness: 0.9 },
        isStatic: true,
      },
    ],
  },
  {
    id: 'treasure_chest',
    name: '宝箱',
    emoji: '🧰',
    category: 'building',
    description: '触れると +500 点で取得できる光る宝箱（Collectible）。',
    accentColor: '#f59e0b',
    buildEntities: (x, y, z) => [
      {
        name: 'Treasure Chest',
        tag: 'coin',
        transform: { x, y: y + 0.55, z, width: 1.4, height: 1.1, depth: 1.0 },
        renderable: { type: 'box3d', color: '#b45309', emissive: '#f59e0b', emissiveIntensity: 0.35, metalness: 0.35 },
        isStatic: true,
        isTrigger: true,
        components: {
          collectible: { ...createDefaultBehavior('collectible'), score: 500 },
        },
      },
    ],
  },

  // ==================== キャラ・敵 ====================
  {
    id: 'char_hero',
    name: 'ヒーロー',
    emoji: '🦸',
    category: 'character',
    description: 'WASD + Space で動かせる character3d プレイヤー。',
    accentColor: '#2563eb',
    buildEntities: (x, y, z) => [
      {
        name: 'Hero Player',
        tag: 'player',
        transform: { x, y: y + 1.0, z, width: 0.9, height: 1.8, depth: 0.75 },
        renderable: {
          type: 'character3d',
          color: '#2563eb',
          character: { ...DEFAULT_CHARACTER_APPEARANCE },
        },
        gravityScale: 1,
        components: {
          playerControl: {
            ...createDefaultBehavior('playerControl'),
            mode: '3d',
            moveSpeed: 9.5,
            jumpForce: 11,
          },
        },
      },
    ],
  },
  {
    id: 'char_npc',
    name: 'NPC (まほう使い)',
    emoji: '🧙',
    category: 'character',
    description: '街や広場を散策させる character3d 村人・NPC。',
    accentColor: '#7c3aed',
    buildEntities: (x, y, z) => {
      const mage = CHARACTER_PRESETS.find((p) => p.id === 'mage')?.appearance ?? DEFAULT_CHARACTER_APPEARANCE;
      return [
        {
          name: 'Village Mage',
          tag: 'npc',
          transform: { x, y: y + 1.0, z, width: 0.9, height: 1.8, depth: 0.75 },
          renderable: {
            type: 'character3d',
            color: mage.shirtColor,
            character: { ...mage },
          },
          gravityScale: 1,
          components: {
            lookAt: createDefaultBehavior('lookAt'),
          },
        },
      ];
    },
  },
  {
    id: 'enemy_slime',
    name: 'スライム敵',
    emoji: '👾',
    category: 'character',
    description: '左右にパトロールし、上から踏んで倒せる定番の敵。',
    accentColor: '#ef4444',
    buildEntities: (x, y, z) => [
      {
        name: 'Guard Slime',
        tag: 'enemy',
        transform: { x, y: y + 0.65, z, width: 1.25, height: 1.15, depth: 1.25 },
        renderable: { type: 'sphere3d', color: '#ef4444', emissive: '#991b1b', emissiveIntensity: 0.35 },
        isStatic: true,
        colliderShape: 'sphere',
        components: {
          patrol: { ...createDefaultBehavior('patrol'), axis: 'x', distance: 5, speed: 3.2 },
          hazard: createDefaultBehavior('hazard'),
        },
      },
    ],
  },
  {
    id: 'enemy_ghost',
    name: '追跡ゴースト',
    emoji: '👻',
    category: 'character',
    description: 'プレイヤーを追いかけてくる Chase AI 付きモンスター。',
    accentColor: '#a855f7',
    buildEntities: (x, y, z) => [
      {
        name: 'Hunter Ghost',
        tag: 'enemy',
        transform: { x, y: y + 1.0, z, width: 1.2, height: 1.4, depth: 1.2 },
        renderable: { type: 'sphere3d', color: '#c084fc', emissive: '#7e22ce', emissiveIntensity: 0.85, opacity: 0.88 },
        colliderShape: 'sphere',
        components: {
          chase: { ...createDefaultBehavior('chase'), speed: 3.6, range: 18, chase3D: true },
          hazard: createDefaultBehavior('hazard'),
        },
      },
    ],
  },
  {
    id: 'enemy_turret',
    name: '索敵タレット',
    emoji: '🎯',
    category: 'character',
    description: 'Raycast でプレイヤーを見つけて弾を撃つ Script 付き砲台。',
    accentColor: '#f43f5e',
    buildEntities: (x, y, z) => {
      const turretTpl = SCRIPT_TEMPLATES.find((t) => t.key === 'turret')?.code ?? '';
      return [
        {
          name: 'Raycast Turret',
          tag: 'enemy',
          transform: { x, y: y + 0.9, z, width: 1.2, height: 1.8, depth: 1.2 },
          renderable: { type: 'cylinder3d', color: '#334155', emissive: '#e11d48', emissiveIntensity: 0.5 },
          isStatic: true,
          components: {
            script: { enabled: true, language: 'python', code: turretTpl },
          },
        },
      ];
    },
  },

  // ==================== ギミック ====================
  {
    id: 'gimmick_coin',
    name: '回転コイン',
    emoji: '🪙',
    category: 'gameplay',
    description: '触れると +100 点で消える回転ゴールドコイン。',
    accentColor: '#facc15',
    buildEntities: (x, y, z) => [
      {
        name: 'Gold Coin',
        tag: 'coin',
        transform: { x, y: y + 1.0, z, rotationX: Math.PI / 2, width: 0.9, height: 0.22, depth: 0.9 },
        renderable: { type: 'cylinder3d', color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.95, metalness: 0.65, roughness: 0.25 },
        isStatic: true,
        isTrigger: true,
        colliderShape: 'sphere',
        components: {
          collectible: { ...createDefaultBehavior('collectible'), score: 100 },
          spinner: { ...createDefaultBehavior('spinner'), speedY: 2.6 },
        },
      },
    ],
  },
  {
    id: 'gimmick_jumppad',
    name: 'ジャンプ台',
    emoji: '⬆️',
    category: 'gameplay',
    description: '踏むと高く飛び上がれる水色のバネ台。',
    accentColor: '#22d3ee',
    buildEntities: (x, y, z) => [
      {
        name: 'Jump Pad',
        tag: 'jumppad',
        transform: { x, y: y + 0.22, z, width: 2.6, height: 0.44, depth: 2.6 },
        renderable: { type: 'cylinder3d', color: '#22d3ee', emissive: '#0891b2', emissiveIntensity: 0.95 },
        isStatic: true,
        isTrigger: true,
        components: {
          jumpPad: { ...createDefaultBehavior('jumpPad'), bounceVelocity: 16 },
        },
      },
    ],
  },
  {
    id: 'gimmick_goal',
    name: 'ゴール',
    emoji: '🏁',
    category: 'gameplay',
    description: '触れるとステージクリアになる発光クリスタル。',
    accentColor: '#4ade80',
    buildEntities: (x, y, z) => [
      {
        name: 'Goal Crystal',
        tag: 'goal',
        transform: { x, y: y + 1.5, z, width: 2.2, height: 2.2, depth: 0.65 },
        renderable: { type: 'torus3d', color: '#4ade80', emissive: '#22c55e', emissiveIntensity: 1.35, opacity: 0.94 },
        isStatic: true,
        isTrigger: true,
        components: {
          goal: createDefaultBehavior('goal'),
          spinner: { ...createDefaultBehavior('spinner'), speedY: 1.6 },
        },
      },
    ],
  },

  // ==================== レース / コース ====================
  {
    id: 'race_track',
    name: '連続道路コース',
    emoji: '🛣️',
    category: 'building',
    description: '継ぎ目のない連続スプライン道路（縁石・白線・路肩付き）。Inspector でカーブ・高さ・バンクを編集できます。',
    accentColor: '#334155',
    buildEntities: (x, y, z) => [
      {
        name: 'Race Track',
        tag: 'road',
        transform: { x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1 },
        renderable: {
          type: 'splineRoad3d',
          color: '#334155',
          receiveShadow: true,
          castShadow: false,
          splineRoad: createDefaultSplineRoadConfig(x, y, z),
        },
        isStatic: true,
      },
    ],
  },
  {
    id: 'race_kart',
    name: 'カート車両',
    emoji: '🏎️',
    category: 'character',
    description: '配置してすぐ ▶ Play で走れる角丸カート＋ヘルメットセット（ドリフト＆道路追従 Script 付き）。',
    accentColor: '#ef4444',
    buildEntities: (x, y, z) => {
      const rootId = generateEntityId('kart');
      const kartTpl = SCRIPT_TEMPLATES.find((t) => t.key === 'kartRacer')?.code ?? '';
      return [
        {
          id: rootId,
          name: 'Player Kart',
          tag: 'player',
          transform: { x, y: y + 0.55, z, width: 1.6, height: 0.72, depth: 2.4 },
          renderable: {
            type: 'box3d',
            color: '#ef4444',
            emissive: '#b91c1c',
            emissiveIntensity: 0.25,
            roughness: 0.3,
            metalness: 0.35,
            roundness: 0.28,
          },
          isStatic: true,
          components: {
            script: { enabled: true, language: 'python', code: kartTpl },
          },
        },
        {
          name: 'Driver Helmet',
          tag: 'kart_part',
          parentId: rootId,
          transform: { x, y: y + 1.2, z: z - 0.1, width: 0.85, height: 0.85, depth: 0.85 },
          renderable: { type: 'sphere3d', color: '#f8fafc', roughness: 0.25 },
          isStatic: true,
        },
      ];
    },
  },
  {
    id: 'race_start_gate',
    name: 'スタートゲート',
    emoji: '🏁',
    category: 'building',
    description: '横断バナー・左右円柱・白スタートラインの親子セット。',
    accentColor: '#dc2626',
    buildEntities: (x, y, z) => {
      const rootId = generateEntityId('startgate');
      return [
        {
          id: rootId,
          name: 'Start Gate Banner',
          tag: 'arch',
          transform: { x, y: y + 8.0, z, width: 19.6, height: 1.6, depth: 1.3 },
          renderable: { type: 'box3d', color: '#ef4444', emissive: '#b91c1c', emissiveIntensity: 0.5 },
          isStatic: true,
        },
        {
          name: 'Start Gate Pillar L',
          tag: 'arch',
          parentId: rootId,
          transform: { x: x - 9.2, y: y + 4.0, z, width: 1.2, height: 8.0, depth: 1.2 },
          renderable: { type: 'cylinder3d', color: '#dc2626' },
          isStatic: true,
        },
        {
          name: 'Start Gate Pillar R',
          tag: 'arch',
          parentId: rootId,
          transform: { x: x + 9.2, y: y + 4.0, z, width: 1.2, height: 8.0, depth: 1.2 },
          renderable: { type: 'cylinder3d', color: '#dc2626' },
          isStatic: true,
        },
        {
          name: 'Start Line',
          tag: 'start',
          parentId: rootId,
          transform: { x, y: y + 0.05, z, width: 16.5, height: 0.06, depth: 2.0 },
          renderable: { type: 'box3d', color: '#f8fafc', roundness: 0 },
          isStatic: true,
        },
      ];
    },
  },
  {
    id: 'race_grandstand',
    name: '観客席',
    emoji: '🏟️',
    category: 'building',
    description: 'サーキット脇に置ける青白 3 段ベンチ＋日よけ屋根セット。',
    accentColor: '#0ea5e9',
    buildEntities: (x, y, z) => {
      const rootId = generateEntityId('stand');
      return [
        {
          id: rootId,
          name: 'Grandstand',
          tag: 'building',
          transform: { x, y: y + 0.6, z, width: 3.4, height: 1.2, depth: 28 },
          renderable: { type: 'box3d', color: '#0ea5e9', roughness: 0.7 },
          isStatic: true,
        },
        {
          name: 'Grandstand Mid',
          tag: 'building',
          parentId: rootId,
          transform: { x: x + 2.9, y: y + 1.1, z, width: 3.2, height: 2.2, depth: 28 },
          renderable: { type: 'box3d', color: '#f8fafc', roughness: 0.7 },
          isStatic: true,
        },
        {
          name: 'Grandstand Top',
          tag: 'building',
          parentId: rootId,
          transform: { x: x + 5.7, y: y + 1.6, z, width: 3.2, height: 3.2, depth: 28 },
          renderable: { type: 'box3d', color: '#0ea5e9', roughness: 0.7 },
          isStatic: true,
        },
        {
          name: 'Grandstand Roof',
          tag: 'building',
          parentId: rootId,
          transform: { x: x + 3.0, y: y + 6.8, z, width: 10.2, height: 0.7, depth: 30 },
          renderable: { type: 'box3d', color: '#f8fafc', roughness: 0.6 },
          isStatic: true,
        },
      ];
    },
  },
  {
    id: 'race_boost_pad',
    name: 'ブースト床',
    emoji: '⚡',
    category: 'gameplay',
    description: 'カートが踏むと急加速する光るダッシュパネル（boostpad）。',
    accentColor: '#f97316',
    buildEntities: (x, y, z) => [
      {
        name: 'Boost Pad',
        tag: 'boostpad',
        transform: { x, y: y + 0.08, z, width: 4.4, height: 0.14, depth: 6.5 },
        renderable: {
          type: 'box3d',
          color: '#f97316',
          emissive: '#fb923c',
          emissiveIntensity: 1.8,
          visualPreset: 'boost_chevron',
          visualAccent: '#38bdf8',
        },
        isStatic: true,
        isTrigger: true,
      },
    ],
  },
  // ==================== 高品質 3D ビジュアルアセット ====================
  {
    id: 'preset_palm_tree',
    name: 'リゾートヤシの木 (3D)',
    emoji: '🌴',
    category: 'nature',
    description: '風に揺れる立体ヤシの葉とヤシの実が付いた高品質プロシージャル3Dモデル。',
    accentColor: '#16a34a',
    buildEntities: (x, y, z) => [
      {
        name: 'Resort Palm',
        tag: 'nature',
        transform: { x, y: y + 4.1, z, width: 4.4, height: 8.2, depth: 4.4 },
        renderable: {
          type: 'box3d',
          color: '#16a34a',
          visualPreset: 'palm_tree',
          visualAccent: '#92400e',
        },
        isStatic: true,
      },
    ],
  },
  {
    id: 'preset_stylized_pine',
    name: '立体針葉樹 (3D)',
    emoji: '🌲',
    category: 'nature',
    description: '4段の多面体葉冠が風に揺れる高品質アルプス針葉樹。',
    accentColor: '#15803d',
    buildEntities: (x, y, z) => [
      {
        name: 'Stylized Pine',
        tag: 'nature',
        transform: { x, y: y + 3.25, z, width: 3.4, height: 6.5, depth: 3.4 },
        renderable: {
          type: 'box3d',
          color: '#15803d',
          visualPreset: 'stylized_pine',
          visualAccent: '#6b3e1e',
        },
        isStatic: true,
      },
    ],
  },
  {
    id: 'preset_coastal_villa',
    name: '地中海ヴィラ (3D)',
    emoji: '🏡',
    category: 'building',
    description: 'テラコッタ屋根・アーチ窓・バルコニーを備えた海辺の街並み建築。',
    accentColor: '#f59e0b',
    buildEntities: (x, y, z) => [
      {
        name: 'Coastal Villa',
        tag: 'building',
        transform: { x, y: y + 3.2, z, width: 6.8, height: 6.4, depth: 6.2 },
        renderable: {
          type: 'box3d',
          color: '#fde68a',
          visualPreset: 'coastal_villa',
          visualAccent: '#c2410c',
        },
        isStatic: true,
      },
    ],
  },
  {
    id: 'preset_clock_tower',
    name: '時計塔 (3D)',
    emoji: '🕰️',
    category: 'building',
    description: '4面発光文字盤と尖塔屋根を持つランドマーク時計塔。',
    accentColor: '#b45309',
    buildEntities: (x, y, z) => [
      {
        name: 'Clock Tower',
        tag: 'building',
        transform: { x, y: y + 9.0, z, width: 6.0, height: 18.0, depth: 6.0 },
        renderable: {
          type: 'box3d',
          color: '#b45309',
          visualPreset: 'clock_tower',
          visualAccent: '#1e293b',
        },
        isStatic: true,
      },
    ],
  },
  {
    id: 'preset_sailboat',
    name: '白いヨット (3D)',
    emoji: '⛵',
    category: 'building',
    description: '波に合わせて優雅に揺れる白い帆船モデル。',
    accentColor: '#0284c7',
    buildEntities: (x, y, z) => [
      {
        name: 'Sailboat',
        tag: 'nature',
        transform: { x, y: y + 1.2, z, width: 3.4, height: 6.2, depth: 7.4 },
        renderable: {
          type: 'box3d',
          color: '#f8fafc',
          visualPreset: 'sailboat',
          visualAccent: '#0284c7',
        },
        isStatic: true,
      },
    ],
  },
  {
    id: 'preset_rainbow_itembox',
    name: '虹色アイテム箱 (3D)',
    emoji: '🌈',
    category: 'gameplay',
    description: '七色に輝く多面体クリスタルと浮遊「？」のアイテムボックス。',
    accentColor: '#f472b6',
    buildEntities: (x, y, z) => [
      {
        name: 'Rainbow ItemBox',
        tag: 'itembox',
        transform: { x, y: y + 1.1, z, width: 1.5, height: 1.5, depth: 1.5 },
        renderable: {
          type: 'box3d',
          color: '#f472b6',
          emissive: '#38bdf8',
          emissiveIntensity: 1.2,
          visualPreset: 'rainbow_itembox',
          visualAccent: '#38bdf8',
        },
        isStatic: true,
        isTrigger: true,
      },
    ],
  },
  {
    id: 'preset_treasure_chest',
    name: '黄金の宝箱 (3D)',
    emoji: '🧰',
    category: 'gameplay',
    description: '真鍮バンドと黄金の輝きが漏れる宝箱。',
    accentColor: '#f59e0b',
    buildEntities: (x, y, z) => [
      {
        name: 'Treasure Chest',
        tag: 'chest',
        transform: { x, y: y + 0.5, z, width: 1.4, height: 1.0, depth: 1.0 },
        renderable: {
          type: 'box3d',
          color: '#f59e0b',
          visualPreset: 'treasure_chest',
          visualAccent: '#fef08a',
        },
        isStatic: true,
      },
    ],
  },
  {
    id: 'preset_loot_llama',
    name: 'ルートラマ (3D)',
    emoji: '🦙',
    category: 'gameplay',
    description: 'カラフルなピニャータ風の立体ルートラマ。',
    accentColor: '#a855f7',
    buildEntities: (x, y, z) => [
      {
        name: 'Loot Llama',
        tag: 'llama',
        transform: { x, y: y + 0.95, z, width: 1.3, height: 1.9, depth: 1.8 },
        renderable: {
          type: 'box3d',
          color: '#a855f7',
          visualPreset: 'loot_llama',
          visualAccent: '#ec4899',
        },
        isStatic: true,
      },
    ],
  },
  {
    id: 'preset_slurp_barrel',
    name: 'スラープ樽 (3D)',
    emoji: '🧪',
    category: 'gameplay',
    description: '光るシアン液体が詰まった回復バレル。',
    accentColor: '#06b6d4',
    buildEntities: (x, y, z) => [
      {
        name: 'Slurp Barrel',
        tag: 'slurp',
        transform: { x, y: y + 0.75, z, width: 1.2, height: 1.5, depth: 1.2 },
        renderable: {
          type: 'cylinder3d',
          color: '#06b6d4',
          visualPreset: 'slurp_barrel',
          visualAccent: '#22d3ee',
        },
        isStatic: true,
      },
    ],
  },
  {
    id: 'preset_crystal_cluster',
    name: '発光クリスタル群 (3D)',
    emoji: '💎',
    category: 'nature',
    description: '洞窟や地下遺跡を幻想的に彩る発光クリスタルクラスター。',
    accentColor: '#a855f7',
    buildEntities: (x, y, z) => [
      {
        name: 'Crystal Cluster',
        tag: 'nature',
        transform: { x, y: y + 1.1, z, width: 1.8, height: 2.2, depth: 1.8 },
        renderable: {
          type: 'box3d',
          color: '#a855f7',
          visualPreset: 'crystal_cluster',
          visualAccent: '#38bdf8',
        },
        isStatic: true,
      },
    ],
  },
  {
    id: 'preset_relic_pedestal',
    name: '秘宝の石台座 (3D)',
    emoji: '🏆',
    category: 'gameplay',
    description: '黄金の秘宝ダイヤが浮遊回転する古代の石台座。',
    accentColor: '#facc15',
    buildEntities: (x, y, z) => [
      {
        name: 'Relic Pedestal',
        tag: 'goal',
        transform: { x, y: y + 0.9, z, width: 1.4, height: 1.8, depth: 1.4 },
        renderable: {
          type: 'box3d',
          color: '#facc15',
          visualPreset: 'relic_pedestal',
          visualAccent: '#38bdf8',
        },
        isStatic: true,
        isTrigger: true,
      },
    ],
  },
  {
    id: 'preset_odyssey_airship',
    name: 'オデッセイ飛行船 (3D)',
    emoji: '🎩',
    category: 'building',
    description: '赤いシルクハット型の飛行船。黄金のムーングローブと乗船タラップ付き。',
    accentColor: '#dc2626',
    buildEntities: (x, y, z) => [
      {
        name: 'Odyssey Airship',
        tag: 'prop',
        transform: { x, y: y + 2.7, z, width: 7.2, height: 5.4, depth: 7.2 },
        renderable: {
          type: 'box3d',
          color: '#dc2626',
          visualPreset: 'odyssey_airship',
          visualAccent: '#facc15',
        },
        isStatic: true,
      },
    ],
  },
  {
    id: 'preset_power_moon',
    name: 'パワームーン (3D)',
    emoji: '🌙',
    category: 'gameplay',
    description: '黄金に輝く立体の三日月ムーン（Collectible）。',
    accentColor: '#facc15',
    buildEntities: (x, y, z) => [
      {
        name: 'Power Moon',
        tag: 'moon',
        transform: { x, y: y + 1.1, z, width: 1.35, height: 1.5, depth: 0.7 },
        renderable: {
          type: 'box3d',
          color: '#facc15',
          visualPreset: 'power_moon',
          visualAccent: '#fef08a',
        },
        isStatic: true,
        isTrigger: true,
        components: {
          collectible: { ...createDefaultBehavior('collectible'), score: 500 },
        },
      },
    ],
  },
  {
    id: 'preset_warp_pipe',
    name: 'ワープ土管 (3D)',
    emoji: '🟩',
    category: 'gameplay',
    description: 'クラシックな光沢グリーンの立体ワープ土管。',
    accentColor: '#16a34a',
    buildEntities: (x, y, z) => [
      {
        name: 'Warp Pipe',
        tag: 'pipe',
        transform: { x, y: y + 1.2, z, width: 2.1, height: 2.4, depth: 2.1 },
        renderable: {
          type: 'box3d',
          color: '#16a34a',
          visualPreset: 'warp_pipe',
          visualAccent: '#4ade80',
        },
        isStatic: true,
      },
    ],
  },
  {
    id: 'preset_question_block',
    name: 'ハテナブロック (3D)',
    emoji: '❓',
    category: 'gameplay',
    description: '叩いたり帽子を当てて遊べる黄金の「？」ブロック。',
    accentColor: '#f59e0b',
    buildEntities: (x, y, z) => [
      {
        name: 'Question Block',
        tag: 'qblock',
        transform: { x, y: y + 2.6, z, width: 1.35, height: 1.35, depth: 1.35 },
        renderable: {
          type: 'box3d',
          color: '#f59e0b',
          visualPreset: 'question_block',
          visualAccent: '#ffffff',
        },
        isStatic: true,
      },
    ],
  },
  {
    id: 'preset_bouncy_frog',
    name: 'キャプチャーガエル (3D)',
    emoji: '🐸',
    category: 'character',
    description: '帽子でキャプチャーして大ジャンプできるカエルキャラ。',
    accentColor: '#22c55e',
    buildEntities: (x, y, z) => [
      {
        name: 'Bouncy Frog',
        tag: 'capture_frog',
        transform: { x, y: y + 0.65, z, width: 1.25, height: 1.25, depth: 1.3 },
        renderable: {
          type: 'box3d',
          color: '#22c55e',
          visualPreset: 'bouncy_frog',
          visualAccent: '#facc15',
        },
        isStatic: true,
      },
    ],
  },
];

export function getAssetById(id: string): AssetCatalogItem | undefined {
  return ASSET_CATALOG.find((item) => item.id === id);
}
