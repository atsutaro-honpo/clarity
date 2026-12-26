import {
  DEFAULT_CHARACTER_APPEARANCE,
  DEFAULT_ENVIRONMENT,
  type Entity,
  type SceneJSON,
  type WorldEnvironment,
  createDefaultBehavior,
  createDefaultTerrainConfig,
  createEntity,
  createUIWidget,
  generateTerrainScatterPoints,
  sampleTerrainHeight,
  serializeEntity,
} from '../engine';

export type TimeOfDayKey = 'morning' | 'day' | 'sunset' | 'night';

export type WorldBiomeKey =
  | 'plains'
  | 'mountains_lake'
  | 'ocean_islands'
  | 'river_valley'
  | 'desert_oasis'
  | 'cityscape'
  | 'open_world_highlands'
  | 'open_world_alpine'
  | 'open_world_archipelago';

export interface TimeOfDayPreset {
  key: TimeOfDayKey;
  label: string;
  emoji: string;
  description: string;
  environment: WorldEnvironment;
}

export interface WorldBiomePreset {
  key: WorldBiomeKey;
  label: string;
  emoji: string;
  badge: string;
  description: string;
}

export const TIME_OF_DAY_PRESETS: readonly TimeOfDayPreset[] = [
  {
    key: 'morning',
    label: '朝',
    emoji: '🌅',
    description: '朝焼けグラデーション空・柔らかな朝の光・薄い朝霧',
    environment: {
      ...DEFAULT_ENVIRONMENT,
      backgroundColor: '#fde68a',
      skyPreset: 'morning',
      bgmPreset: 'chill',
      fogEnabled: true,
      fogColor: '#fed7aa',
      fogNear: 70,
      fogFar: 250,
      ambientIntensity: 0.72,
    },
  },
  {
    key: 'day',
    label: '昼',
    emoji: '☀️',
    description: '澄んだ青空・明るい太陽光・見晴らしの良い視界',
    environment: {
      ...DEFAULT_ENVIRONMENT,
      backgroundColor: '#60a5fa',
      skyPreset: 'day',
      bgmPreset: 'adventure',
      fogEnabled: true,
      fogColor: '#bae6fd',
      fogNear: 95,
      fogFar: 300,
      ambientIntensity: 0.85,
    },
  },
  {
    key: 'sunset',
    label: '夕方',
    emoji: '🌇',
    description: 'オレンジ〜紫の夕焼け空・温かい夕霧',
    environment: {
      ...DEFAULT_ENVIRONMENT,
      backgroundColor: '#ea580c',
      skyPreset: 'sunset',
      bgmPreset: 'chill',
      fogEnabled: true,
      fogColor: '#fdba74',
      fogNear: 68,
      fogFar: 235,
      ambientIntensity: 0.58,
    },
  },
  {
    key: 'night',
    label: '夜',
    emoji: '🌙',
    description: '星空と月明かり・街灯や窓の光が映える暗め環境光',
    environment: {
      ...DEFAULT_ENVIRONMENT,
      backgroundColor: '#020617',
      skyPreset: 'night',
      bgmPreset: 'dungeon',
      fogEnabled: true,
      fogColor: '#0f172a',
      fogNear: 60,
      fogFar: 225,
      ambientIntensity: 0.36,
    },
  },
];

export const WORLD_BIOME_PRESETS: readonly WorldBiomePreset[] = [
  {
    key: 'plains',
    label: '広大な平原',
    emoji: '🌾',
    badge: '200×200 草原',
    description: '見渡す限りの草原・緩やかな丘・小道・木々と岩・あずまやのある探索平原。',
  },
  {
    key: 'mountains_lake',
    label: '山脈と湖',
    emoji: '🏔️',
    badge: '山岳 + 湖',
    description: '周囲を囲む雪冠の山々・中央の澄んだ湖・木製の桟橋と針葉樹の森。',
  },
  {
    key: 'ocean_islands',
    label: '海と島々',
    emoji: '🌊',
    badge: '220×220 海原',
    description: '広大な海原・砂浜付きの4つの島・木製の橋・光る灯台を備えた南国諸島。',
  },
  {
    key: 'river_valley',
    label: '川と渓谷',
    emoji: '🏞️',
    badge: '渓谷 + 川 + 橋',
    description: '渓谷の間を流れる青い川・滝・両岸の草原・2本の橋で渡れる渓谷マップ。',
  },
  {
    key: 'desert_oasis',
    label: '砂漠とオアシス',
    emoji: '🏜️',
    badge: '200×200 砂丘',
    description: '広大な砂地と砂丘・ピラミッド遺跡・オベリスク・ヤシの木と水辺のオアシス。',
  },
  {
    key: 'cityscape',
    label: '街並み',
    emoji: '🏙️',
    badge: '道路 + ビル + 街灯',
    description: '十字道路と横断歩道・中央公園の噴水・発光する窓付きビル群・夜の街灯。',
  },
  {
    key: 'open_world_highlands',
    label: '広大ハイランド',
    emoji: '⛰️',
    badge: '360m 起伏オープンワールド',
    description: '360×360m の連続ハイトマップ丘陵・中央拠点・地形に自動配置された森と岩・丘の灯台。',
  },
  {
    key: 'open_world_alpine',
    label: '雪冠アルプス',
    emoji: '🏔️',
    badge: '420m 山岳オープンワールド',
    description: '420×420m の雪冠アルプス山脈・麓の針葉樹林・山小屋ベースキャンプ・高山湖。',
  },
  {
    key: 'open_world_archipelago',
    label: '大洋の島マップ',
    emoji: '🏝️',
    badge: '400m 海と島オープンワールド',
    description: '400×400m の隆起島ハイトマップ・周囲のリアル海面・浜辺のヤシ・山頂の灯台。',
  },
];

export function getTimeOfDayPreset(key: TimeOfDayKey): TimeOfDayPreset {
  return TIME_OF_DAY_PRESETS.find((p) => p.key === key) ?? TIME_OF_DAY_PRESETS[1];
}

function addExplorationPlayer(entities: Entity[], x: number, y: number, z: number): void {
  entities.push(
    createEntity({
      name: 'Explorer Player',
      tag: 'player',
      transform: { x, y, z, width: 0.9, height: 1.8, depth: 0.75, rotationY: Math.PI },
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
          moveSpeed: 10,
          jumpForce: 11,
        },
      },
    })
  );
}

function addTree(entities: Entity[], name: string, x: number, baseY: number, z: number, scale = 1, pine = false): void {
  const trunkH = 3.2 * scale;
  entities.push(
    createEntity({
      name: `${name}_Trunk`,
      tag: 'nature',
      transform: { x, y: baseY + trunkH * 0.5, z, width: 0.72 * scale, height: trunkH, depth: 0.72 * scale },
      renderable: { type: 'cylinder3d', color: '#78350f', roughness: 0.92 },
      isStatic: true,
    })
  );
  if (pine) {
    entities.push(
      createEntity({
        name: `${name}_Leaves1`,
        tag: 'nature',
        transform: { x, y: baseY + trunkH + 0.65 * scale, z, width: 3.6 * scale, height: 2.2 * scale, depth: 3.6 * scale },
        renderable: { type: 'cone3d', color: '#14532d', roughness: 0.85 },
        isStatic: true,
      }),
      createEntity({
        name: `${name}_Leaves2`,
        tag: 'nature',
        transform: { x, y: baseY + trunkH + 1.95 * scale, z, width: 2.6 * scale, height: 1.9 * scale, depth: 2.6 * scale },
        renderable: { type: 'cone3d', color: '#166534', roughness: 0.85 },
        isStatic: true,
      }),
      createEntity({
        name: `${name}_Leaves3`,
        tag: 'nature',
        transform: { x, y: baseY + trunkH + 3.05 * scale, z, width: 1.6 * scale, height: 1.6 * scale, depth: 1.6 * scale },
        renderable: { type: 'cone3d', color: '#15803d', roughness: 0.85 },
        isStatic: true,
      })
    );
  } else {
    entities.push(
      createEntity({
        name: `${name}_Crown`,
        tag: 'nature',
        transform: { x, y: baseY + trunkH + 1.2 * scale, z, width: 3.2 * scale, height: 2.6 * scale, depth: 3.2 * scale },
        renderable: { type: 'sphere3d', color: '#16a34a', roughness: 0.82 },
        isStatic: true,
        colliderShape: 'sphere',
      })
    );
  }
}

function addPalmTree(entities: Entity[], name: string, x: number, baseY: number, z: number, scale = 1): void {
  const trunkH = 4.6 * scale;
  entities.push(
    createEntity({
      name: `${name}_Trunk`,
      tag: 'nature',
      transform: { x, y: baseY + trunkH * 0.5, z, width: 0.62 * scale, height: trunkH, depth: 0.62 * scale },
      renderable: { type: 'cylinder3d', color: '#92400e', roughness: 0.9 },
      isStatic: true,
    })
  );
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + 0.4;
    entities.push(
      createEntity({
        name: `${name}_Frond_${i}`,
        tag: 'nature',
        transform: {
          x: x + Math.cos(ang) * 1.45 * scale,
          y: baseY + trunkH + 0.25 * scale,
          z: z + Math.sin(ang) * 1.45 * scale,
          rotationY: -ang,
          rotationZ: -0.22,
          width: 3.0 * scale,
          height: 0.45 * scale,
          depth: 1.05 * scale,
        },
        renderable: { type: 'sphere3d', color: '#22c55e', roughness: 0.8 },
        isStatic: true,
      })
    );
  }
}

function addMountain(entities: Entity[], name: string, x: number, z: number, baseSize: number, height: number): void {
  // 滑らかな円錐山＋雪冠
  entities.push(
    createEntity({
      name: `${name}_Body`,
      tag: 'terrain',
      transform: { x, y: height * 0.5, z, width: baseSize, height, depth: baseSize * 0.94 },
      renderable: { type: 'cone3d', color: '#475569', roughness: 0.94 },
      isStatic: true,
    }),
    createEntity({
      name: `${name}_SnowCap`,
      tag: 'terrain',
      transform: { x, y: height * 0.81, z, width: baseSize * 0.44, height: height * 0.42, depth: baseSize * 0.42 },
      renderable: { type: 'cone3d', color: '#f1f5f9', roughness: 0.9 },
      isStatic: true,
    })
  );
}

function addRock(entities: Entity[], name: string, x: number, baseY: number, z: number, size: number): void {
  entities.push(
    createEntity({
      name,
      tag: 'nature',
      transform: { x, y: baseY + size * 0.4, z, width: size * 1.2, height: size * 0.85, depth: size },
      renderable: { type: 'sphere3d', color: '#64748b', roughness: 0.95 },
      isStatic: true,
      colliderShape: 'sphere',
    })
  );
}

function buildPlains(entities: Entity[]): void {
  // 200x200 広大な草原
  entities.push(
    createEntity({
      name: 'Plains Ground',
      tag: 'terrain',
      transform: { x: 0, y: -1, z: 0, width: 200, height: 2, depth: 200 },
      renderable: { type: 'box3d', color: '#4d7c0f', roughness: 0.95 },
      isStatic: true,
    }),
    // 小道
    createEntity({
      name: 'Dirt Path',
      tag: 'road',
      transform: { x: 0, y: 0.04, z: 4, width: 6, height: 0.1, depth: 78 },
      renderable: { type: 'box3d', color: '#b45309', roughness: 0.96 },
      isStatic: true,
    })
  );

  // 緩やかな丘
  const hills = [
    [-38, -28, 36, 3.2],
    [42, -24, 32, 2.8],
    [-48, 34, 40, 3.8],
    [52, 32, 34, 3.0],
    [0, -64, 52, 4.5],
  ] as const;
  hills.forEach(([x, z, s, h], i) => {
    entities.push(
      createEntity({
        name: `Hill_${i}`,
        tag: 'terrain',
        transform: { x, y: 0, z, width: s, height: h * 2, depth: s * 0.82 },
        renderable: { type: 'sphere3d', color: i % 2 === 0 ? '#65a30d' : '#4d7c0f', roughness: 0.94 },
        isStatic: true,
        colliderShape: 'sphere',
      })
    );
  });

  // 木製のあずまや（広場目印）
  entities.push(
    createEntity({
      name: 'Gazebo Floor',
      tag: 'building',
      transform: { x: 0, y: 0.18, z: -18, width: 9.0, height: 0.36, depth: 9.0 },
      renderable: { type: 'cylinder3d', color: '#92400e', roughness: 0.9 },
      isStatic: true,
    }),
    createEntity({
      name: 'Gazebo Roof',
      tag: 'building',
      transform: { x: 0, y: 5.3, z: -18, width: 10.6, height: 2.6, depth: 10.6 },
      renderable: { type: 'cone3d', color: '#b91c1c', roughness: 0.78 },
      isStatic: true,
    }),
    createEntity({
      name: 'Gazebo Lantern',
      tag: 'light',
      transform: { x: 0, y: 3.4, z: -18, width: 0.6, height: 0.6, depth: 0.6 },
      renderable: { type: 'pointLight', color: '#fde68a', lightIntensity: 18, lightDistance: 24 },
      isStatic: true,
      isTrigger: true,
    })
  );
  for (const sx of [-3.4, 3.4]) {
    for (const sz of [-3.4, 3.4]) {
      entities.push(
        createEntity({
          name: `GazeboPost_${sx}_${sz}`,
          tag: 'building',
          transform: { x: sx, y: 2.25, z: -18 + sz, width: 0.45, height: 3.9, depth: 0.45 },
          renderable: { type: 'cylinder3d', color: '#78350f', roughness: 0.9 },
          isStatic: true,
        })
      );
    }
  }

  // 木々 & 岩
  const treeCoords = [
    [-16, -6, 1.15],
    [15, -10, 1.0],
    [-22, 16, 1.25],
    [24, 18, 0.95],
    [-34, -4, 1.3],
    [32, -2, 1.1],
    [-14, -42, 1.2],
    [18, -46, 1.05],
    [30, -40, 1.35],
    [-28, 42, 1.1],
    [16, 44, 1.2],
  ] as const;
  treeCoords.forEach(([x, z, sc], i) => addTree(entities, `Tree_${i}`, x, 0, z, sc, i % 3 === 0));

  [
    [-11, 8, 1.8],
    [13, 2, 1.4],
    [-20, -24, 2.2],
    [28, 28, 2.0],
  ].forEach(([x, z, sz], i) => addRock(entities, `Boulder_${i}`, x, 0, z, sz));

  addExplorationPlayer(entities, 0, 1.0, 12);
}

function buildMountainsLake(entities: Entity[]): void {
  // 湖底
  entities.push(
    createEntity({
      name: 'Lake Bed',
      tag: 'terrain',
      transform: { x: 0, y: -3.0, z: -12, width: 200, height: 2, depth: 200 },
      renderable: { type: 'box3d', color: '#78716c', roughness: 0.96 },
      isStatic: true,
    }),
    // 澄んだ湖面
    createEntity({
      name: 'Mountain Lake',
      tag: 'water',
      transform: { x: 0, y: -0.45, z: -12, width: 62, height: 0.6, depth: 56 },
      renderable: { type: 'box3d', color: '#0ea5e9', emissive: '#0284c7', emissiveIntensity: 0.18, roughness: 0.12, metalness: 0.35, opacity: 0.78 },
      isStatic: true,
      isTrigger: true,
    })
  );

  // 湖を囲む 4 面の陸地
  entities.push(
    createEntity({ name: 'South Shore', tag: 'terrain', transform: { x: 0, y: -1, z: 58, width: 200, height: 2, depth: 84 }, renderable: { type: 'box3d', color: '#3f6212', roughness: 0.94 }, isStatic: true }),
    createEntity({ name: 'North Shore', tag: 'terrain', transform: { x: 0, y: -1, z: -78, width: 200, height: 2, depth: 76 }, renderable: { type: 'box3d', color: '#3f6212', roughness: 0.94 }, isStatic: true }),
    createEntity({ name: 'West Shore', tag: 'terrain', transform: { x: -65.5, y: -1, z: -12, width: 69, height: 2, depth: 56 }, renderable: { type: 'box3d', color: '#4d7c0f', roughness: 0.94 }, isStatic: true }),
    createEntity({ name: 'East Shore', tag: 'terrain', transform: { x: 65.5, y: -1, z: -12, width: 69, height: 2, depth: 56 }, renderable: { type: 'box3d', color: '#4d7c0f', roughness: 0.94 }, isStatic: true })
  );

  // 桟橋
  entities.push(
    createEntity({ name: 'Wooden Pier', tag: 'building', transform: { x: 0, y: 0.18, z: 12, width: 4.5, height: 0.36, depth: 18 }, renderable: { type: 'box3d', color: '#92400e', roughness: 0.88 }, isStatic: true }),
    createEntity({ name: 'Pier Lantern', tag: 'light', transform: { x: 1.8, y: 1.6, z: 4, width: 0.5, height: 0.5, depth: 0.5 }, renderable: { type: 'pointLight', color: '#fde68a', lightIntensity: 16, lightDistance: 22 }, isStatic: true, isTrigger: true })
  );

  // 雪冠の山脈リング
  addMountain(entities, 'Peak_NW', -52, -66, 38, 34);
  addMountain(entities, 'Peak_N1', -12, -76, 46, 44);
  addMountain(entities, 'Peak_N2', 28, -70, 42, 38);
  addMountain(entities, 'Peak_NE', 66, -54, 34, 28);
  addMountain(entities, 'Peak_W', -74, -18, 36, 30);
  addMountain(entities, 'Peak_E', 76, -4, 34, 26);

  // 針葉樹の森
  [
    [-18, 28, 1.2],
    [16, 26, 1.1],
    [-28, 36, 1.35],
    [28, 32, 1.25],
    [-42, -8, 1.2],
    [40, -18, 1.15],
    [-38, 14, 1.05],
    [44, 16, 1.3],
    [-12, -48, 1.25],
    [18, -50, 1.15],
  ].forEach(([x, z, sc], i) => addTree(entities, `Pine_${i}`, x, 0, z, sc, true));

  addExplorationPlayer(entities, 0, 1.0, 24);
}

function buildOceanIslands(entities: Entity[]): void {
  // 220x220 海原
  entities.push(
    createEntity({
      name: 'Sea Floor',
      tag: 'terrain',
      transform: { x: 0, y: -3.2, z: 0, width: 220, height: 2, depth: 220 },
      renderable: { type: 'box3d', color: '#0c4a6e', roughness: 0.96 },
      isStatic: true,
    }),
    createEntity({
      name: 'Ocean Surface',
      tag: 'water',
      transform: { x: 0, y: -0.2, z: 0, width: 220, height: 0.6, depth: 220 },
      renderable: { type: 'box3d', color: '#0284c7', emissive: '#0369a1', emissiveIntensity: 0.2, roughness: 0.1, metalness: 0.4, opacity: 0.8 },
      isStatic: true,
      isTrigger: true,
    })
  );

  // 4 つの島（砂浜 + 緑地）
  const islands = [
    { name: 'Main Island', x: 0, z: 0, w: 34, d: 34, green: 24 },
    { name: 'East Lighthouse Island', x: 46, z: -8, w: 28, d: 28, green: 19 },
    { name: 'West Cove Island', x: -46, z: -12, w: 30, d: 26, green: 20 },
    { name: 'North Lagoon Island', x: 0, z: -48, w: 32, d: 28, green: 22 },
  ];
  islands.forEach((isl) => {
    entities.push(
      createEntity({ name: `${isl.name}_Sand`, tag: 'terrain', transform: { x: isl.x, y: 0.0, z: isl.z, width: isl.w, height: 1.2, depth: isl.d }, renderable: { type: 'cylinder3d', color: '#fcd34d', roughness: 0.92 }, isStatic: true }),
      createEntity({ name: `${isl.name}_Grass`, tag: 'terrain', transform: { x: isl.x, y: 0.55, z: isl.z, width: isl.green, height: 0.6, depth: isl.green * 0.88 }, renderable: { type: 'cylinder3d', color: '#22c55e', roughness: 0.88 }, isStatic: true })
    );
  });

  // 島をつなぐ橋
  entities.push(
    createEntity({ name: 'East Bridge', tag: 'building', transform: { x: 24.5, y: 0.62, z: -4, width: 19, height: 0.35, depth: 3.6 }, renderable: { type: 'box3d', color: '#92400e', roughness: 0.88 }, isStatic: true }),
    createEntity({ name: 'West Bridge', tag: 'building', transform: { x: -24.5, y: 0.62, z: -6, width: 19, height: 0.35, depth: 3.6 }, renderable: { type: 'box3d', color: '#92400e', roughness: 0.88 }, isStatic: true }),
    createEntity({ name: 'North Bridge', tag: 'building', transform: { x: 0, y: 0.62, z: -25.5, width: 3.6, height: 0.35, depth: 21 }, renderable: { type: 'box3d', color: '#92400e', roughness: 0.88 }, isStatic: true })
  );

  // 東島の灯台
  entities.push(
    createEntity({ name: 'Lighthouse_Base', tag: 'building', transform: { x: 46, y: 3.3, z: -8, width: 4.5, height: 5, depth: 4.5 }, renderable: { type: 'cylinder3d', color: '#f8fafc', roughness: 0.7 }, isStatic: true }),
    createEntity({ name: 'Lighthouse_Mid', tag: 'building', transform: { x: 46, y: 7.8, z: -8, width: 3.8, height: 4, depth: 3.8 }, renderable: { type: 'cylinder3d', color: '#dc2626', roughness: 0.65 }, isStatic: true }),
    createEntity({ name: 'Lighthouse_Top', tag: 'building', transform: { x: 46, y: 11.4, z: -8, width: 3.2, height: 3.2, depth: 3.2 }, renderable: { type: 'cylinder3d', color: '#fef08a', emissive: '#facc15', emissiveIntensity: 1.8 }, isStatic: true }),
    createEntity({ name: 'Lighthouse_Dome', tag: 'building', transform: { x: 46, y: 13.7, z: -8, width: 3.8, height: 1.9, depth: 3.8 }, renderable: { type: 'cone3d', color: '#dc2626', roughness: 0.55 }, isStatic: true }),
    createEntity({ name: 'Lighthouse Beacon', tag: 'light', transform: { x: 46, y: 12.2, z: -8, width: 0.8, height: 0.8, depth: 0.8 }, renderable: { type: 'pointLight', color: '#fef08a', lightIntensity: 32, lightDistance: 60 }, isStatic: true, isTrigger: true })
  );

  // ヤシの木
  [
    [-8, -7, 1.0],
    [8, -6, 1.1],
    [-42, -8, 1.15],
    [-50, -16, 0.95],
    [-6, -44, 1.05],
    [7, -50, 1.2],
  ].forEach(([x, z, sc], i) => addPalmTree(entities, `Palm_${i}`, x, 0.85, z, sc));

  addExplorationPlayer(entities, 0, 1.85, 6);
}

function buildRiverValley(entities: Entity[]): void {
  // 川底と川面
  entities.push(
    createEntity({ name: 'River Bed', tag: 'terrain', transform: { x: 0, y: -3.0, z: 0, width: 200, height: 2, depth: 200 }, renderable: { type: 'box3d', color: '#57534e', roughness: 0.96 }, isStatic: true }),
    createEntity({ name: 'River Water', tag: 'water', transform: { x: 0, y: -0.65, z: 0, width: 26, height: 0.6, depth: 200 }, renderable: { type: 'box3d', color: '#0ea5e9', emissive: '#0284c7', emissiveIntensity: 0.16, roughness: 0.12, metalness: 0.35, opacity: 0.78 }, isStatic: true, isTrigger: true }),
    // 両岸の草原
    createEntity({ name: 'West Bank', tag: 'terrain', transform: { x: -56.5, y: -1, z: 0, width: 87, height: 2, depth: 200 }, renderable: { type: 'box3d', color: '#4d7c0f', roughness: 0.94 }, isStatic: true }),
    createEntity({ name: 'East Bank', tag: 'terrain', transform: { x: 56.5, y: -1, z: 0, width: 87, height: 2, depth: 200 }, renderable: { type: 'box3d', color: '#4d7c0f', roughness: 0.94 }, isStatic: true })
  );

  // 2 本の橋
  [6, -38].forEach((bz, idx) => {
    entities.push(
      createEntity({ name: `River Bridge ${idx + 1}`, tag: 'building', transform: { x: 0, y: 0.2, z: bz, width: 28, height: 0.4, depth: 5.4 }, renderable: { type: 'box3d', color: '#92400e', roughness: 0.88 }, isStatic: true }),
      createEntity({ name: `Bridge Rail N ${idx + 1}`, tag: 'building', transform: { x: 0, y: 0.9, z: bz - 2.4, width: 28, height: 0.9, depth: 0.3 }, renderable: { type: 'box3d', color: '#78350f', roughness: 0.9 }, isStatic: true }),
      createEntity({ name: `Bridge Rail S ${idx + 1}`, tag: 'building', transform: { x: 0, y: 0.9, z: bz + 2.4, width: 28, height: 0.9, depth: 0.3 }, renderable: { type: 'box3d', color: '#78350f', roughness: 0.9 }, isStatic: true })
    );
  });

  // 上流の滝＆渓谷の山壁
  entities.push(
    createEntity({ name: 'Waterfall Cliff', tag: 'terrain', transform: { x: 0, y: 9, z: -92, width: 48, height: 20, depth: 16 }, renderable: { type: 'box3d', color: '#475569', roughness: 0.95 }, isStatic: true }),
    createEntity({ name: 'Waterfall Sheet', tag: 'water', transform: { x: 0, y: 8.5, z: -83.5, width: 14, height: 18, depth: 0.8 }, renderable: { type: 'box3d', color: '#7dd3fc', emissive: '#38bdf8', emissiveIntensity: 0.45, roughness: 0.1, opacity: 0.82 }, isStatic: true, isTrigger: true })
  );
  addMountain(entities, 'ValleyWall_W1', -64, -36, 36, 30);
  addMountain(entities, 'ValleyWall_W2', -68, 22, 34, 24);
  addMountain(entities, 'ValleyWall_E1', 64, -26, 38, 32);
  addMountain(entities, 'ValleyWall_E2', 66, 28, 32, 22);

  // 川沿いの木・岩
  [
    [-20, 12, 1.15],
    [22, 10, 1.2],
    [-24, -18, 1.05],
    [26, -24, 1.3],
    [-32, -52, 1.25],
    [28, -56, 1.1],
  ].forEach(([x, z, sc], i) => addTree(entities, `ValleyTree_${i}`, x, 0, z, sc, i % 2 === 0));

  [
    [-16, -4, 1.9],
    [17, -14, 1.6],
    [-18, 28, 2.2],
    [19, 24, 1.5],
  ].forEach(([x, z, sz], i) => addRock(entities, `RiverRock_${i}`, x, 0, z, sz));

  addExplorationPlayer(entities, 0, 1.4, 6);
}

function buildDesertOasis(entities: Entity[]): void {
  // 200x200 砂漠大地
  entities.push(
    createEntity({ name: 'Desert Sand', tag: 'terrain', transform: { x: 0, y: -1, z: 0, width: 200, height: 2, depth: 200 }, renderable: { type: 'box3d', color: '#eab308', roughness: 0.96 }, isStatic: true })
  );

  // 砂丘
  [
    [-52, 26, 42, 4.2],
    [54, 22, 38, 3.6],
    [-46, -64, 48, 5.2],
    [48, -60, 44, 4.4],
  ].forEach(([x, z, s, h], i) => {
    entities.push(
      createEntity({ name: `SandDune_${i}`, tag: 'terrain', transform: { x, y: 0, z, width: s, height: h * 2, depth: s * 0.72 }, renderable: { type: 'sphere3d', color: i % 2 === 0 ? '#f59e0b' : '#d97706', roughness: 0.96 }, isStatic: true, colliderShape: 'sphere' })
    );
  });

  // 階段ピラミッド遺跡
  const px = -28;
  const pz = -34;
  for (let i = 0; i < 6; i++) {
    const size = 28 - i * 4.2;
    entities.push(
      createEntity({ name: `Pyramid_Step_${i}`, tag: 'building', transform: { x: px, y: 1.5 + i * 2.8, z: pz, width: size, height: 2.8, depth: size }, renderable: { type: 'box3d', color: i % 2 === 0 ? '#d97706' : '#ca8a04', roughness: 0.9 }, isStatic: true })
    );
  }
  entities.push(
    createEntity({ name: 'Pyramid Capstone', tag: 'building', transform: { x: px, y: 18.6, z: pz, width: 5.2, height: 3.4, depth: 5.2 }, renderable: { type: 'cone3d', color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.45, metalness: 0.55, roughness: 0.3 }, isStatic: true })
  );

  // オアシスの泉
  const ox = 20;
  const oz = -14;
  entities.push(
    createEntity({ name: 'Oasis Grass Ring', tag: 'terrain', transform: { x: ox, y: 0.06, z: oz, width: 28, height: 0.12, depth: 24 }, renderable: { type: 'cylinder3d', color: '#16a34a', roughness: 0.9 }, isStatic: true }),
    createEntity({ name: 'Oasis Pool', tag: 'water', transform: { x: ox, y: 0.14, z: oz, width: 18, height: 0.18, depth: 14 }, renderable: { type: 'cylinder3d', color: '#06b6d4', emissive: '#0891b2', emissiveIntensity: 0.25, roughness: 0.08, metalness: 0.35, opacity: 0.85 }, isStatic: true, isTrigger: true }),
    createEntity({ name: 'Oasis Torch', tag: 'light', transform: { x: ox - 9, y: 2.2, z: oz + 8, width: 0.5, height: 0.5, depth: 0.5 }, renderable: { type: 'pointLight', color: '#fb923c', lightIntensity: 20, lightDistance: 26 }, isStatic: true, isTrigger: true })
  );
  addPalmTree(entities, 'OasisPalm_1', ox - 10, 0.12, oz - 7, 1.15);
  addPalmTree(entities, 'OasisPalm_2', ox + 10, 0.12, oz - 5, 1.0);
  addPalmTree(entities, 'OasisPalm_3', ox + 9, 0.12, oz + 7, 1.2);

  // オベリスク
  [-10, 2].forEach((ox2, idx) => {
    entities.push(
      createEntity({ name: `Obelisk_${idx}`, tag: 'building', transform: { x: ox2, y: 4.5, z: -20, width: 1.8, height: 9, depth: 1.8 }, renderable: { type: 'box3d', color: '#b45309', roughness: 0.85 }, isStatic: true })
    );
  });

  addExplorationPlayer(entities, 0, 1.0, 12);
}

function buildCityscape(entities: Entity[]): void {
  // 200x200 都市グラウンド
  entities.push(
    createEntity({ name: 'City Ground', tag: 'terrain', transform: { x: 0, y: -1, z: 0, width: 200, height: 2, depth: 200 }, renderable: { type: 'box3d', color: '#334155', roughness: 0.92 }, isStatic: true }),
    // 十字道路
    createEntity({ name: 'Main Avenue NS', tag: 'road', transform: { x: 0, y: 0.04, z: 0, width: 12, height: 0.08, depth: 180 }, renderable: { type: 'box3d', color: '#0f172a', roughness: 0.88 }, isStatic: true }),
    createEntity({ name: 'Cross Street EW', tag: 'road', transform: { x: 0, y: 0.05, z: -12, width: 180, height: 0.08, depth: 12 }, renderable: { type: 'box3d', color: '#0f172a', roughness: 0.88 }, isStatic: true })
  );

  // センターライン
  for (let z = -70; z <= 70; z += 12) {
    if (Math.abs(z + 12) < 9) continue;
    entities.push(
      createEntity({ name: `LineNS_${z}`, tag: 'road', transform: { x: 0, y: 0.1, z, width: 0.35, height: 0.04, depth: 5.5 }, renderable: { type: 'box3d', color: '#f8fafc' }, isStatic: true })
    );
  }

  // ビル群（光る窓ライン付き — 夜モードで映える！）
  const bldgs = [
    { x: -18, z: -32, w: 12, h: 28, d: 12, c: '#1e293b', win: '#fde047' },
    { x: -34, z: -32, w: 14, h: 19, d: 14, c: '#334155', win: '#7dd3fc' },
    { x: 18, z: -32, w: 13, h: 34, d: 13, c: '#0f172a', win: '#38bdf8' },
    { x: 36, z: -32, w: 14, h: 22, d: 14, c: '#334155', win: '#fde047' },
    { x: -20, z: 8, w: 14, h: 24, d: 12, c: '#1e293b', win: '#fbbf24' },
    { x: -38, z: 10, w: 14, h: 15, d: 16, c: '#475569', win: '#e0f2fe' },
    { x: 20, z: 8, w: 14, h: 18, d: 14, c: '#1e293b', win: '#c084fc' },
    { x: 38, z: 10, w: 14, h: 26, d: 14, c: '#0f172a', win: '#fde047' },
    { x: -20, z: -56, w: 16, h: 38, d: 14, c: '#0f172a', win: '#38bdf8' },
    { x: 22, z: -56, w: 16, h: 30, d: 14, c: '#1e293b', win: '#fb923c' },
    { x: -22, z: 34, w: 14, h: 16, d: 14, c: '#334155', win: '#fde047' },
    { x: 22, z: 34, w: 14, h: 20, d: 14, c: '#1e293b', win: '#7dd3fc' },
  ];
  bldgs.forEach((b, i) => {
    entities.push(
      createEntity({ name: `Building_${i}`, tag: 'building', transform: { x: b.x, y: b.h * 0.5, z: b.z, width: b.w, height: b.h, depth: b.d }, renderable: { type: 'box3d', color: b.c, roughness: 0.45, metalness: 0.35 }, isStatic: true })
    );
    for (let fy = 4; fy < b.h - 2; fy += 5) {
      entities.push(
        createEntity({
          name: `WindowBand_${i}_${fy}`,
          tag: 'building',
          transform: { x: b.x, y: fy, z: b.z, width: b.w + 0.14, height: 1.4, depth: b.d + 0.14 },
          renderable: { type: 'box3d', color: b.win, emissive: b.win, emissiveIntensity: 0.95, roughness: 0.2 },
          isStatic: true,
        })
      );
    }
  });

  // 街灯（pointLight）
  for (const lz of [-44, -22, 2, 24]) {
    for (const side of [-1, 1] as const) {
      const lx = side * 7.5;
      entities.push(
        createEntity({ name: `LampPole_${side}_${lz}`, tag: 'building', transform: { x: lx, y: 2.5, z: lz, width: 0.35, height: 5, depth: 0.35 }, renderable: { type: 'cylinder3d', color: '#475569', metalness: 0.6 }, isStatic: true }),
        createEntity({ name: `StreetLamp_${side}_${lz}`, tag: 'light', transform: { x: lx, y: 5.2, z: lz, width: 0.55, height: 0.55, depth: 0.55 }, renderable: { type: 'pointLight', color: '#fef08a', lightIntensity: 18, lightDistance: 24 }, isStatic: true, isTrigger: true })
      );
    }
  }

  // 街路樹
  [-10, 10].forEach((tx, idx) => addTree(entities, `CityTree_${idx}`, tx, 0, 18, 0.75, false));

  addExplorationPlayer(entities, 0, 1.0, 14);
}

function addBoulder(entities: Entity[], name: string, x: number, baseY: number, z: number, scale = 1, color = '#64748b'): void {
  const h = 1.45 * scale;
  entities.push(
    createEntity({
      name,
      tag: 'nature',
      transform: {
        x,
        y: baseY + h * 0.42,
        z,
        width: 2.2 * scale,
        height: h,
        depth: 1.85 * scale,
      },
      renderable: { type: 'sphere3d', color, roughness: 0.94 },
      isStatic: true,
      colliderShape: 'sphere',
    })
  );
}

function addOutpostCabin(entities: Entity[], prefix: string, x: number, baseY: number, z: number, roofColor = '#991b1b'): void {
  entities.push(
    createEntity({
      name: `${prefix}_Floor`,
      tag: 'building',
      transform: { x, y: baseY + 0.2, z, width: 7.4, height: 0.4, depth: 6.8 },
      renderable: { type: 'box3d', color: '#78716c', roughness: 0.92 },
      isStatic: true,
    }),
    createEntity({
      name: `${prefix}_Body`,
      tag: 'building',
      transform: { x, y: baseY + 2.1, z, width: 5.4, height: 3.6, depth: 4.8 },
      renderable: { type: 'box3d', color: '#b45309', roughness: 0.88 },
      isStatic: true,
    }),
    createEntity({
      name: `${prefix}_Roof`,
      tag: 'building',
      transform: { x, y: baseY + 5.1, z, width: 7.6, height: 2.5, depth: 6.8 },
      renderable: { type: 'cone3d', color: roofColor, roughness: 0.84 },
      isStatic: true,
    }),
    createEntity({
      name: `${prefix}_Lantern`,
      tag: 'light',
      transform: { x: x + 2.85, y: baseY + 2.6, z: z + 2.5, width: 0.55, height: 0.55, depth: 0.55 },
      renderable: { type: 'pointLight', color: '#fde68a', lightIntensity: 14, lightDistance: 24 },
      isStatic: true,
      isTrigger: true,
    })
  );
}

function addHillBeacon(entities: Entity[], name: string, x: number, baseY: number, z: number): void {
  entities.push(
    createEntity({
      name: `${name}_Tower`,
      tag: 'building',
      transform: { x, y: baseY + 3.2, z, width: 1.8, height: 6.4, depth: 1.8 },
      renderable: { type: 'cylinder3d', color: '#e2e8f0', roughness: 0.72 },
      isStatic: true,
    }),
    createEntity({
      name: `${name}_Crystal`,
      tag: 'light',
      transform: { x, y: baseY + 6.9, z, width: 1.3, height: 1.3, depth: 1.3 },
      renderable: {
        type: 'sphere3d',
        color: '#38bdf8',
        emissive: '#38bdf8',
        emissiveIntensity: 1.2,
        roughness: 0.2,
      },
      isStatic: true,
    })
  );
}

function buildOpenWorldHighlands(entities: Entity[]): void {
  const terrain = createEntity({
    name: 'Highlands Terrain (360m)',
    tag: 'terrain',
    transform: { x: 0, y: 0, z: 0, width: 360, height: 1, depth: 360 },
    renderable: {
      type: 'terrain3d',
      color: '#5b8a42',
      terrain: createDefaultTerrainConfig({
        seed: 108,
        width: 360,
        depth: 360,
        heightScale: 24,
        frequency: 0.01,
        octaves: 4,
        segments: 112,
        biome: 'grassland',
        flatCenterRadius: 20,
        seaLevel: -5,
      }),
      castShadow: false,
      receiveShadow: true,
    },
    isStatic: true,
  });
  entities.push(terrain);

  // 中央ベース広場 & 山小屋
  entities.push(
    createEntity({
      name: 'Base Plaza',
      tag: 'road',
      transform: { x: 0, y: 0.06, z: 0, width: 18, height: 0.12, depth: 18 },
      renderable: { type: 'cylinder3d', color: '#d6d3d1', roughness: 0.92 },
      isStatic: true,
    })
  );
  addOutpostCabin(entities, 'HighlandOutpost', -10, 0, -10, '#991b1b');

  // 遠くの丘に目印ビーコンを 3 基配置（地形高さにスナップ）
  const beaconCoords: Array<[number, number]> = [
    [72, -64],
    [-84, 58],
    [60, 88],
  ];
  const avoidPoints: Array<{ x: number; z: number; radius: number }> = [
    { x: 0, z: 0, radius: 22 },
  ];
  beaconCoords.forEach(([bx, bz], idx) => {
    const by = sampleTerrainHeight(terrain, bx, bz) ?? 0;
    addHillBeacon(entities, `HighlandBeacon_${idx + 1}`, bx, by - 0.3, bz);
    avoidPoints.push({ x: bx, z: bz, radius: 9 });
  });

  // 斜面＆標高フィルタ付きの地形スナップ自動配置（森 65 本 + 岩 25 個）
  const treePts = generateTerrainScatterPoints(terrain, {
    count: 65,
    seed: 1081,
    minRadiusFromCenter: 22,
    maxRadius: 162,
    minSpacing: 11,
    maxSlopeDeg: 28,
    minLocalHeight: -4,
    maxLocalHeight: 16,
    scaleRange: [0.85, 1.45],
    avoidPoints,
  });
  treePts.forEach((pt, idx) => {
    addTree(entities, `HighlandTree_${idx + 1}`, pt.x, pt.y - 0.25, pt.z, pt.scale, idx % 3 === 0);
    avoidPoints.push({ x: pt.x, z: pt.z, radius: 5 });
  });

  const rockPts = generateTerrainScatterPoints(terrain, {
    count: 25,
    seed: 1082,
    minRadiusFromCenter: 20,
    maxRadius: 165,
    minSpacing: 13,
    maxSlopeDeg: 38,
    scaleRange: [0.8, 1.8],
    avoidPoints,
  });
  rockPts.forEach((pt, idx) => {
    addBoulder(entities, `HighlandBoulder_${idx + 1}`, pt.x, pt.y - 0.2, pt.z, pt.scale, '#78716c');
  });

  addExplorationPlayer(entities, 2, 1.2, 6);
}

function buildOpenWorldAlpine(entities: Entity[]): void {
  const terrain = createEntity({
    name: 'Alpine Peaks Terrain (420m)',
    tag: 'terrain',
    transform: { x: 0, y: 0, z: 0, width: 420, height: 1, depth: 420 },
    renderable: {
      type: 'terrain3d',
      color: '#5b8a42',
      terrain: createDefaultTerrainConfig({
        seed: 256,
        width: 420,
        depth: 420,
        heightScale: 36,
        frequency: 0.0095,
        octaves: 5,
        segments: 120,
        biome: 'alpine',
        flatCenterRadius: 20,
        seaLevel: -6,
      }),
      castShadow: false,
      receiveShadow: true,
    },
    isStatic: true,
  });
  entities.push(terrain);

  // 高山ベースキャンプ＆小さな氷河池
  addOutpostCabin(entities, 'AlpineLodge', -9, 0, -9, '#1e3a8a');
  entities.push(
    createEntity({
      name: 'Alpine Glacial Pond',
      tag: 'water',
      transform: { x: 11, y: 0.08, z: -7, width: 12, height: 0.16, depth: 10 },
      renderable: {
        type: 'cylinder3d',
        color: '#38bdf8',
        roughness: 0.1,
        metalness: 0.35,
        opacity: 0.82,
      },
      isStatic: true,
      isTrigger: true,
    })
  );

  const avoidPoints: Array<{ x: number; z: number; radius: number }> = [
    { x: 0, z: 0, radius: 22 },
  ];

  // 雪線より下に針葉樹林を自動配置
  const pinePts = generateTerrainScatterPoints(terrain, {
    count: 72,
    seed: 2561,
    minRadiusFromCenter: 22,
    maxRadius: 185,
    minSpacing: 11,
    maxSlopeDeg: 30,
    minLocalHeight: -8,
    maxLocalHeight: 16,
    scaleRange: [0.9, 1.55],
    avoidPoints,
  });
  pinePts.forEach((pt, idx) => {
    addTree(entities, `AlpinePine_${idx + 1}`, pt.x, pt.y - 0.3, pt.z, pt.scale, true);
    avoidPoints.push({ x: pt.x, z: pt.z, radius: 5 });
  });

  // 高標高の岩場にも巨岩を自動配置
  const rockPts = generateTerrainScatterPoints(terrain, {
    count: 30,
    seed: 2562,
    minRadiusFromCenter: 22,
    maxRadius: 190,
    minSpacing: 14,
    maxSlopeDeg: 40,
    scaleRange: [0.9, 2.0],
    avoidPoints,
  });
  rockPts.forEach((pt, idx) => {
    addBoulder(entities, `AlpineRock_${idx + 1}`, pt.x, pt.y - 0.25, pt.z, pt.scale, '#64748b');
  });

  addExplorationPlayer(entities, 2, 1.2, 8);
}

function buildOpenWorldArchipelago(entities: Entity[]): void {
  const terrain = createEntity({
    name: 'Archipelago Island Terrain (400m)',
    tag: 'terrain',
    transform: { x: 0, y: 0, z: 0, width: 400, height: 1, depth: 400 },
    renderable: {
      type: 'terrain3d',
      color: '#5b8a42',
      terrain: createDefaultTerrainConfig({
        seed: 707,
        width: 400,
        depth: 400,
        heightScale: 28,
        frequency: 0.011,
        octaves: 4,
        segments: 112,
        biome: 'island',
        flatCenterRadius: 16,
        seaLevel: -1.8,
      }),
      castShadow: false,
      receiveShadow: true,
    },
    isStatic: true,
  });
  entities.push(terrain);

  // 島の周囲を囲む広大なリアル海面
  entities.push(
    createEntity({
      name: 'Open World Ocean',
      tag: 'water',
      transform: { x: 0, y: -2.0, z: 0, width: 460, height: 0.4, depth: 460 },
      renderable: {
        type: 'box3d',
        color: '#0284c7',
        roughness: 0.12,
        metalness: 0.35,
        opacity: 0.86,
      },
      isStatic: true,
      isTrigger: true,
    })
  );

  // 中央コテージ & 高台の灯台
  addOutpostCabin(entities, 'IslandCamp', -8, 0, -7, '#0f766e');
  const lhY = sampleTerrainHeight(terrain, 44, -38) ?? 4;
  addHillBeacon(entities, 'IslandLighthouse', 44, lhY - 0.3, -38);

  const avoidPoints: Array<{ x: number; z: number; radius: number }> = [
    { x: 0, z: 0, radius: 18 },
    { x: 44, z: -38, radius: 10 },
  ];

  // 海抜 -1.2m〜4m の砂浜・沿岸帯にヤシの木を配置
  const palmPts = generateTerrainScatterPoints(terrain, {
    count: 34,
    seed: 7071,
    minRadiusFromCenter: 18,
    maxRadius: 175,
    minSpacing: 11,
    maxSlopeDeg: 28,
    minLocalHeight: -1.2,
    maxLocalHeight: 4.5,
    scaleRange: [0.85, 1.35],
    avoidPoints,
  });
  palmPts.forEach((pt, idx) => {
    addPalmTree(entities, `IslandPalm_${idx + 1}`, pt.x, pt.y - 0.25, pt.z, pt.scale);
    avoidPoints.push({ x: pt.x, z: pt.z, radius: 6 });
  });

  // 内陸の丘陵帯に広葉樹と岩を配置
  const hillTreePts = generateTerrainScatterPoints(terrain, {
    count: 40,
    seed: 7072,
    minRadiusFromCenter: 18,
    maxRadius: 150,
    minSpacing: 10,
    maxSlopeDeg: 30,
    minLocalHeight: 4.0,
    maxLocalHeight: 24,
    scaleRange: [0.9, 1.4],
    avoidPoints,
  });
  hillTreePts.forEach((pt, idx) => {
    addTree(entities, `IslandTree_${idx + 1}`, pt.x, pt.y - 0.25, pt.z, pt.scale, false);
    avoidPoints.push({ x: pt.x, z: pt.z, radius: 5 });
  });

  const rockPts = generateTerrainScatterPoints(terrain, {
    count: 20,
    seed: 7073,
    minRadiusFromCenter: 18,
    maxRadius: 170,
    minSpacing: 12,
    maxSlopeDeg: 38,
    minLocalHeight: -1.5,
    maxLocalHeight: 26,
    scaleRange: [0.8, 1.7],
    avoidPoints,
  });
  rockPts.forEach((pt, idx) => {
    addBoulder(entities, `IslandRock_${idx + 1}`, pt.x, pt.y - 0.2, pt.z, pt.scale, '#78716c');
  });

  addExplorationPlayer(entities, 2, 1.2, 6);
}

export function createWorldPresetScene(
  biome: WorldBiomeKey,
  timeOfDay: TimeOfDayKey = 'day'
): SceneJSON {
  const entities: Entity[] = [];

  switch (biome) {
    case 'plains':
      buildPlains(entities);
      break;
    case 'mountains_lake':
      buildMountainsLake(entities);
      break;
    case 'ocean_islands':
      buildOceanIslands(entities);
      break;
    case 'river_valley':
      buildRiverValley(entities);
      break;
    case 'desert_oasis':
      buildDesertOasis(entities);
      break;
    case 'cityscape':
      buildCityscape(entities);
      break;
    case 'open_world_highlands':
      buildOpenWorldHighlands(entities);
      break;
    case 'open_world_alpine':
      buildOpenWorldAlpine(entities);
      break;
    case 'open_world_archipelago':
      buildOpenWorldArchipelago(entities);
      break;
  }

  const timePreset = getTimeOfDayPreset(timeOfDay);
  const isOpenWorld = biome.startsWith('open_world_');
  return {
    version: 2,
    environment: { ...timePreset.environment },
    entities: entities.map(serializeEntity),
    ...(isOpenWorld
      ? {
          uiWidgets: [
            createUIWidget({
              id: `${biome}_radar`,
              type: 'minimap',
              label: 'Terrain Radar',
              x: 82,
              y: 12,
              color: 'rgba(15, 23, 42, 0.84)',
              minimapMode: 'radar',
              radarRange: 115,
              trackTag: 'road',
              playerTag: 'player',
              markerTag: 'enemy',
            }),
          ],
        }
      : {}),
  };
}
