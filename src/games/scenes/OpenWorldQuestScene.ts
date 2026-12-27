import {
  CHARACTER_PRESETS,
  createDefaultTerrainConfig,
  createEntity,
  createUIWidget,
  generateTerrainScatterPoints,
  normalizeCharacterAppearance,
  sampleTerrainHeight,
  serializeEntity,
  type CharacterAppearance,
  type Entity,
  type SceneJSON,
} from '../../engine';

function presetChar(presetId: string, overrides: Partial<CharacterAppearance> = {}): CharacterAppearance {
  const found = CHARACTER_PRESETS.find((p) => p.id === presetId);
  if (!found) {
    throw new Error(`Unknown CHARACTER_PRESET: ${presetId}`);
  }
  return normalizeCharacterAppearance({
    ...found.appearance,
    ...overrides,
    presetId: found.id,
  });
}

export const OPEN_WORLD_QUEST_SCRIPT = `# === 広大ハイランド恐竜探索クエスト ===
# 役割: プレイヤーの標高・最寄りの恐竜への警告・次のレリック／山頂ゴールまでの距離を HUD 表示
# 改造ヒント: 恐竜の警告距離を変えたいときは nearest_enemy < 11.0 の 11.0 を調整しよう
import math

def on_start(self, ctx, state):
    # ゲーム開始時に1回だけ呼ばれる初期化処理
    state["warned"] = False
    ctx.set_hud({"message": "⛰️ 丘陵の恐竜をかわし、レリック5個と山頂サンクチュアリを目指せ！"})

def on_update(self, ctx, dt, collisions, state):
    # 毎フレーム呼ばれる更新処理（クリア／ゲームオーバー中は更新しない）
    hud = ctx.get_hud()
    if hud.get("phase", "playing") != "playing":
        return

    # 地形 (terrain3d) の現在地点の高さを取得して標高を表示用に計算
    px = self.transform.x
    pz = self.transform.z
    ground_y = ctx.get_terrain_height(px, pz)
    alt = int(round(self.transform.y)) if ground_y is None else int(round(ground_y))

    # 一番近い恐竜 (tag="enemy") までの水平距離を調べる
    enemies = ctx.scene.find_by_tag("enemy")
    nearest_enemy = 9999.0
    for enemy in enemies:
        d = math.sqrt((px - enemy.transform.x) ** 2 + (pz - enemy.transform.z) ** 2)
        if d < nearest_enemy:
            nearest_enemy = d

    # 11m 以内に恐竜が近づいたら危険メッセージを表示
    if nearest_enemy < 11.0:
        state["warned"] = True
        ctx.set_hud({"message": f"⚠️ 恐竜が接近中 ({int(round(nearest_enemy))}m)！丘の斜面を駆け上がって振り切れ！"})
        return

    # 残っているレリック (tag="coin") があれば最寄りを、なければ山頂ゴール (tag="goal") を案内
    coins = ctx.scene.find_by_tag("coin")
    goal = ctx.scene.find_one_by_tag("goal")
    target_label = "山頂ゴール"
    target_dist = 0
    if len(coins) > 0:
        best = 9999.0
        for c in coins:
            d = math.sqrt((px - c.transform.x) ** 2 + (pz - c.transform.z) ** 2)
            if d < best:
                best = d
        target_label = f"次のレリック ({len(coins)}個残)"
        target_dist = int(round(best))
    elif goal is not None:
        d = math.sqrt((px - goal.transform.x) ** 2 + (pz - goal.transform.z) ** 2)
        target_dist = int(round(d))

    state["warned"] = False
    ctx.set_hud({"message": f"⛰️ 標高 {alt}m ｜ {target_label}まで {target_dist}m"})
`;

/**
 * 360×360m 連続ハイトマップ地形（terrain3d）＋地形スナップ自動散布＋恐竜AI＋
 * オープンワールドレーダーミニマップを統合したプレイ可能サンプル／AI Studio設計図。
 */
export function createOpenWorldHighlandsQuestScene(): SceneJSON {
  const entities: Entity[] = [];

  const terrain = createEntity({
    id: 'ow_terrain',
    name: 'Highland Frontier Terrain (360m)',
    tag: 'terrain',
    transform: { x: 0, y: 0, z: 0, width: 360, height: 1, depth: 360 },
    renderable: {
      type: 'terrain3d',
      color: '#5b8a42',
      terrain: createDefaultTerrainConfig({
        seed: 314,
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

  const groundAt = (x: number, z: number): number => sampleTerrainHeight(terrain, x, z) ?? 0;

  // 中央ベースキャンプ広場＆ロッジ
  entities.push(
    createEntity({
      id: 'ow_base_plaza',
      name: 'Frontier Base Plaza',
      tag: 'road',
      transform: { x: 0, y: 0.06, z: 0, width: 16, height: 0.12, depth: 16 },
      renderable: { type: 'cylinder3d', color: '#d6d3d1', roughness: 0.92 },
      isStatic: true,
    }),
    createEntity({
      id: 'ow_camp_cabin',
      name: 'Outpost Lodge Body',
      tag: 'prop',
      transform: { x: -10, y: 1.8, z: -8, width: 5.2, height: 3.6, depth: 4.4 },
      renderable: { type: 'box3d', color: '#a16207', roughness: 0.88 },
      isStatic: true,
    }),
    createEntity({
      id: 'ow_camp_roof',
      name: 'Outpost Lodge Roof',
      tag: 'prop',
      transform: { x: -10, y: 4.5, z: -8, width: 6.4, height: 2.0, depth: 5.6 },
      renderable: { type: 'cone3d', color: '#991b1b', roughness: 0.8 },
      isStatic: true,
    }),
    createEntity({
      id: 'ow_camp_jumppad',
      name: 'Highland Launch Pad',
      tag: 'gimmick',
      transform: { x: 8, y: 0.25, z: -5, width: 3.0, height: 0.5, depth: 3.0 },
      renderable: {
        type: 'cylinder3d',
        color: '#38bdf8',
        emissive: '#0ea5e9',
        emissiveIntensity: 0.65,
      },
      isStatic: true,
      components: {
        jumpPad: { bounceForce: 17 },
      },
    }),
  );

  // プレイヤー（ベースキャンプから北の丘陵へ出発）
  entities.push(
    createEntity({
      id: 'ow_player',
      name: 'Frontier Explorer',
      tag: 'player',
      transform: { x: 0, y: 0.95, z: 6, width: 0.9, height: 1.8, depth: 0.75, rotationY: Math.PI },
      renderable: {
        type: 'character3d',
        color: '#2563eb',
        character: presetChar('heroic_knight'),
      },
      gravityScale: 1,
      components: {
        playerControl: { mode: '3d', moveSpeed: 10.5, jumpForce: 13.0, flyMode: false },
        script: { enabled: true, language: 'python', code: OPEN_WORLD_QUEST_SCRIPT },
      },
    }),
  );

  // キャンプの友好的な山ヤギ
  entities.push(
    createEntity({
      id: 'ow_camp_goat',
      name: 'Highland Goat',
      tag: 'animal',
      transform: { x: 6, y: 0.65, z: 4, width: 0.9, height: 1.15, depth: 1.25 },
      renderable: {
        type: 'character3d',
        color: '#e5e7eb',
        character: presetChar('mountain_goat'),
      },
      gravityScale: 1,
      components: {
        patrol: { axis: 'x', range: 4.5, speed: 1.8, dir: 1 },
      },
    }),
  );

  // 丘陵に点在する 5 つの古代レリック（コイン）— すべて地形高さに自動スナップ
  const relicCoords: Array<[number, number]> = [
    [0, -16],
    [34, -36],
    [-40, -54],
    [54, -82],
    [-16, -96],
  ];
  relicCoords.forEach(([rx, rz], idx) => {
    const ry = groundAt(rx, rz);
    entities.push(
      createEntity({
        id: `ow_coin_${idx + 1}`,
        name: `Highland Relic ${idx + 1}`,
        tag: 'coin',
        transform: { x: rx, y: ry + 1.15, z: rz, width: 1.1, height: 1.1, depth: 1.1 },
        renderable: {
          type: 'torus3d',
          color: '#facc15',
          metalness: 0.78,
          roughness: 0.2,
          emissive: '#eab308',
          emissiveIntensity: 0.45,
        },
        isStatic: true,
        isTrigger: true,
        components: {
          collectible: { score: 200, destroyOnCollect: true },
          spinner: { speedX: 0, speedY: 2.6, speedZ: 0 },
        },
      }),
    );
  });

  // 丘陵を縄張りにする 3 体の恐竜ガーディアン（地形高さにスナップ）
  const dinoSpecs: Array<{ id: string; name: string; preset: string; color: string; x: number; z: number; speed: number }> = [
    { id: 'ow_trex_east', name: 'East Ridge T-Rex', preset: 'trex', color: '#16a34a', x: 26, z: -46, speed: 3.3 },
    { id: 'ow_trex_west', name: 'West Valley T-Rex', preset: 'trex', color: '#15803d', x: -34, z: -68, speed: 3.5 },
    { id: 'ow_guardian_north', name: 'Summit Lava Rex', preset: 'kaiju_lava', color: '#dc2626', x: 18, z: -100, speed: 3.8 },
  ];
  for (const d of dinoSpecs) {
    const dy = groundAt(d.x, d.z);
    entities.push(
      createEntity({
        id: d.id,
        name: d.name,
        tag: 'enemy',
        transform: { x: d.x, y: dy + 1.35, z: d.z, width: 1.7, height: 2.6, depth: 2.1 },
        renderable: {
          type: 'character3d',
          color: d.color,
          character: presetChar(d.preset),
        },
        gravityScale: 1,
        components: {
          chase: {
            targetTag: 'player',
            detectRange: 26,
            stopDistance: 1.1,
            speed: d.speed,
            chase3D: true,
          },
          hazard: { stompToDefeat: false, stompBounce: 8.5, score: 400 },
        },
      }),
    );
  }

  // 山頂サンクチュアリ・ゴール ＆ 遠距離から視認できる光のビーコン塔
  const goalX = 0;
  const goalZ = -118;
  const goalGroundY = groundAt(goalX, goalZ);
  entities.push(
    createEntity({
      id: 'ow_sanctuary_goal',
      name: 'Summit Sanctuary Goal',
      tag: 'goal',
      transform: { x: goalX, y: goalGroundY + 1.9, z: goalZ, width: 3.4, height: 3.6, depth: 3.4 },
      renderable: {
        type: 'box3d',
        color: '#10b981',
        emissive: '#10b981',
        emissiveIntensity: 0.75,
        opacity: 0.86,
      },
      isStatic: true,
      isTrigger: true,
      components: {
        goal: { requireAllCollectibles: false, bonusScore: 1000, nextLevel: '' },
      },
    }),
    createEntity({
      id: 'ow_sanctuary_beacon',
      name: 'Sanctuary Light Tower',
      tag: 'prop',
      transform: { x: goalX + 4.8, y: goalGroundY + 5.5, z: goalZ - 3.5, width: 1.4, height: 11.5, depth: 1.4 },
      renderable: {
        type: 'cylinder3d',
        color: '#34d399',
        emissive: '#10b981',
        emissiveIntensity: 1.2,
      },
      isStatic: true,
    }),
  );

  // ランドマーク用の見張りビーコン塔（東西の丘に 2 基）
  const landmarkCoords: Array<[number, number]> = [
    [76, -52],
    [-82, -40],
  ];
  landmarkCoords.forEach(([bx, bz], idx) => {
    const by = groundAt(bx, bz);
    entities.push(
      createEntity({
        id: `ow_hill_beacon_${idx + 1}`,
        name: `Hilltop Beacon ${idx + 1}`,
        tag: 'landmark',
        transform: { x: bx, y: by + 4.2, z: bz, width: 1.5, height: 9.0, depth: 1.5 },
        renderable: {
          type: 'cylinder3d',
          color: '#38bdf8',
          emissive: '#38bdf8',
          emissiveIntensity: 0.95,
        },
        isStatic: true,
      }),
    );
  });

  // 地形スナップ自動配置で森（52 本）＆ 巨岩（18 個）を斜面フィルタ付きで生成
  const avoidPoints: Array<{ x: number; z: number; radius: number }> = [
    { x: 0, z: 0, radius: 22 },
    { x: goalX, z: goalZ, radius: 14 },
    ...relicCoords.map(([x, z]) => ({ x, z, radius: 7 })),
    ...dinoSpecs.map((d) => ({ x: d.x, z: d.z, radius: 8 })),
    ...landmarkCoords.map(([x, z]) => ({ x, z, radius: 8 })),
  ];

  const treePts = generateTerrainScatterPoints(terrain, {
    count: 52,
    seed: 3141,
    minRadiusFromCenter: 22,
    maxRadius: 158,
    minSpacing: 12,
    maxSlopeDeg: 28,
    minLocalHeight: -4,
    maxLocalHeight: 16,
    scaleRange: [0.85, 1.45],
    avoidPoints,
  });
  treePts.forEach((pt, idx) => {
    const trunkH = 3.2 * pt.scale;
    const isPine = idx % 2 === 0;
    entities.push(
      createEntity({
        id: `ow_tree_trunk_${idx + 1}`,
        name: `Highland Tree Trunk ${idx + 1}`,
        tag: 'nature',
        transform: {
          x: pt.x,
          y: pt.y - 0.25 + trunkH * 0.5,
          z: pt.z,
          width: 0.72 * pt.scale,
          height: trunkH,
          depth: 0.72 * pt.scale,
        },
        renderable: { type: 'cylinder3d', color: '#78350f', roughness: 0.92 },
        isStatic: true,
      }),
      createEntity({
        id: `ow_tree_crown_${idx + 1}`,
        name: `Highland Tree Crown ${idx + 1}`,
        tag: 'nature',
        transform: {
          x: pt.x,
          y: pt.y - 0.25 + trunkH + (isPine ? 1.55 : 1.15) * pt.scale,
          z: pt.z,
          width: (isPine ? 3.5 : 3.2) * pt.scale,
          height: (isPine ? 3.6 : 2.6) * pt.scale,
          depth: (isPine ? 3.5 : 3.2) * pt.scale,
        },
        renderable: {
          type: isPine ? 'cone3d' : 'sphere3d',
          color: isPine ? '#15803d' : '#16a34a',
          roughness: 0.84,
        },
        isStatic: true,
        colliderShape: isPine ? 'box' : 'sphere',
      }),
    );
    avoidPoints.push({ x: pt.x, z: pt.z, radius: 5 });
  });

  const rockPts = generateTerrainScatterPoints(terrain, {
    count: 18,
    seed: 3142,
    minRadiusFromCenter: 22,
    maxRadius: 162,
    minSpacing: 14,
    maxSlopeDeg: 38,
    scaleRange: [0.85, 1.75],
    avoidPoints,
  });
  rockPts.forEach((pt, idx) => {
    const h = 1.4 * pt.scale;
    entities.push(
      createEntity({
        id: `ow_rock_${idx + 1}`,
        name: `Highland Boulder ${idx + 1}`,
        tag: 'nature',
        transform: {
          x: pt.x,
          y: pt.y - 0.2 + h * 0.45,
          z: pt.z,
          width: 2.1 * pt.scale,
          height: h,
          depth: 1.85 * pt.scale,
          rotationY: pt.rotationY,
        },
        renderable: { type: 'sphere3d', color: '#78716c', roughness: 0.95 },
        isStatic: true,
        colliderShape: 'sphere',
      }),
    );
  });

  return {
    version: 2,
    environment: {
      backgroundColor: '#38bdf8',
      skyPreset: 'day',
      bgmPreset: 'highlands',
      fogEnabled: true,
      fogColor: '#bae6fd',
      fogNear: 110,
      fogFar: 320,
      ambientIntensity: 0.78,
    },
    entities: entities.map(serializeEntity),
    uiWidgets: [
      createUIWidget({
        id: 'ow_radar_map',
        type: 'minimap',
        label: 'Highland Radar',
        x: 82,
        y: 12,
        color: 'rgba(15, 23, 42, 0.86)',
        minimapMode: 'radar',
        radarRange: 110,
        trackTag: 'coin',
        playerTag: 'player',
        markerTag: 'enemy',
      }),
      createUIWidget({
        id: 'ow_title_badge',
        type: 'label',
        label: '⛰️ 広大ハイランド恐竜探索 (360m)',
        x: 50,
        y: 10,
        color: 'rgba(15, 23, 42, 0.78)',
        textColor: '#e0f2fe',
        fontSize: 13,
      }),
    ],
  };
}
