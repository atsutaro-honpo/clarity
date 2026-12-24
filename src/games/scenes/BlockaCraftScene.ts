import {
  CHARACTER_PRESETS,
  DEFAULT_ENVIRONMENT,
  VOXEL_BLOCK_META,
  type CharacterAppearance,
  type Entity,
  type SceneJSON,
  type VoxelBlockPreset,
  createEntity,
  serializeEntity,
} from '../../engine';

/**
 * チュートリアル 13: マイクラ風の広大ボクセル世界（多バイオーム＋村＋牧場＋山脈＋羊＆山ヤギ）
 */
function getCharacterPresetAppearance(presetId: string): CharacterAppearance {
  const found = CHARACTER_PRESETS.find((p) => p.id === presetId);
  return { ...(found ? found.appearance : CHARACTER_PRESETS[0].appearance) };
}

export function createNativeBlockaCraftScene(): SceneJSON {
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
