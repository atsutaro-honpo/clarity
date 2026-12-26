import * as THREE from 'three';

export type VoxelBlockPreset =
  | 'grass'
  | 'dirt'
  | 'stone'
  | 'cobblestone'
  | 'stone_brick'
  | 'mossy_cobble'
  | 'wood'
  | 'planks'
  | 'brick'
  | 'leaves'
  | 'sand'
  | 'snow'
  | 'glass'
  | 'glowstone'
  | 'obsidian'
  | 'gold_ore'
  | 'diamond_ore'
  | 'lava'
  | 'bookshelf'
  | 'bedrock';

export interface VoxelBlockMeta {
  id: VoxelBlockPreset;
  name: string;
  particleColor: string;
  transparent?: boolean;
  emissive?: boolean;
  unbreakable?: boolean;
}

export const VOXEL_HOTBAR_PRESETS: readonly VoxelBlockPreset[] = [
  'grass',
  'dirt',
  'cobblestone',
  'stone_brick',
  'planks',
  'wood',
  'brick',
  'leaves',
  'glass',
  'glowstone',
  'obsidian',
  'diamond_ore',
];

export const VOXEL_HOTBAR_KEY_CODES: readonly string[] = [
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
  'Digit5',
  'Digit6',
  'Digit7',
  'Digit8',
  'Digit9',
  'Digit0',
  'Minus',
  'Equal',
];

export const VOXEL_HOTBAR_KEY_LABELS: readonly string[] = [
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '0',
  '-',
  '=',
];

export const VOXEL_BLOCK_META: Record<VoxelBlockPreset, VoxelBlockMeta> = {
  grass: { id: 'grass', name: '草ブロック (Grass)', particleColor: '#5ea832' },
  dirt: { id: 'dirt', name: '土 (Dirt)', particleColor: '#8b5a2b' },
  stone: { id: 'stone', name: '石 (Stone)', particleColor: '#8c8c8c' },
  cobblestone: { id: 'cobblestone', name: '丸石 (Cobblestone)', particleColor: '#7a7a7a' },
  stone_brick: { id: 'stone_brick', name: '石レンガ (Stone Bricks)', particleColor: '#7c8594' },
  mossy_cobble: { id: 'mossy_cobble', name: '苔むした丸石 (Mossy)', particleColor: '#5a7d52' },
  wood: { id: 'wood', name: 'オーク原木 (Oak Log)', particleColor: '#6e4c2e' },
  planks: { id: 'planks', name: '木材 (Oak Planks)', particleColor: '#b88a4d' },
  brick: { id: 'brick', name: 'レンガ (Bricks)', particleColor: '#b44c3c' },
  leaves: { id: 'leaves', name: '葉 (Leaves)', particleColor: '#3b8c2a', transparent: true },
  sand: { id: 'sand', name: '砂 (Sand)', particleColor: '#e2d291' },
  snow: { id: 'snow', name: '雪ブロック (Snow)', particleColor: '#f1f5f9' },
  glass: { id: 'glass', name: 'ガラス (Glass)', particleColor: '#bae6fd', transparent: true },
  glowstone: { id: 'glowstone', name: 'グロウストーン', particleColor: '#fcd34d', emissive: true },
  obsidian: { id: 'obsidian', name: '黒曜石 (Obsidian)', particleColor: '#312e81' },
  gold_ore: { id: 'gold_ore', name: '金鉱石 (Gold Ore)', particleColor: '#facc15' },
  diamond_ore: { id: 'diamond_ore', name: 'ダイヤ鉱石 (Diamond)', particleColor: '#22d3ee', emissive: true },
  lava: { id: 'lava', name: 'マグマ (Lava)', particleColor: '#f97316', emissive: true },
  bookshelf: { id: 'bookshelf', name: '本棚 (Bookshelf)', particleColor: '#a16207' },
  bedrock: { id: 'bedrock', name: '岩盤 (Bedrock)', particleColor: '#2b2b2b', unbreakable: true },
};

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createPixelCanvas(
  painter: (ctx: CanvasRenderingContext2D, rand: () => number) => void,
  seed: number
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d')!;
  painter(ctx, seededRandom(seed));
  return canvas;
}

function canvasToTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function fillNoise(
  ctx: CanvasRenderingContext2D,
  rand: () => number,
  palette: readonly string[]
): void {
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

export interface VoxelMaterialPack {
  materials: Record<VoxelBlockPreset, THREE.Material | THREE.Material[]>;
  icons: Record<VoxelBlockPreset, string>;
  dispose: () => void;
}

let cachedIcons: Record<VoxelBlockPreset, string> | null = null;

export function createVoxelMaterialPack(): VoxelMaterialPack {
  const textures: THREE.Texture[] = [];
  const allMaterials: THREE.Material[] = [];

  const registerTex = (canvas: HTMLCanvasElement): THREE.CanvasTexture => {
    const tex = canvasToTexture(canvas);
    textures.push(tex);
    return tex;
  };

  const makeMat = (
    tex: THREE.Texture,
    opts?: {
      transparent?: boolean;
      opacity?: number;
      emissive?: string;
      emissiveIntensity?: number;
      roughness?: number;
      metalness?: number;
    }
  ): THREE.MeshStandardMaterial => {
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: opts?.roughness ?? 0.85,
      metalness: opts?.metalness ?? 0.05,
      transparent: opts?.transparent ?? false,
      opacity: opts?.opacity ?? 1,
      alphaTest: opts?.transparent ? 0.1 : 0,
      emissive: opts?.emissive ? new THREE.Color(opts.emissive) : new THREE.Color('#000000'),
      emissiveIntensity: opts?.emissiveIntensity ?? 0,
    });
    allMaterials.push(mat);
    return mat;
  };

  const dirtCanvas = createPixelCanvas(
    (ctx, rand) => fillNoise(ctx, rand, ['#865934', '#794f2d', '#93643b', '#6d4525']),
    101
  );
  const dirtMat = makeMat(registerTex(dirtCanvas));

  const grassTopCanvas = createPixelCanvas(
    (ctx, rand) => fillNoise(ctx, rand, ['#5ea832', '#52992b', '#6cb63d', '#4b8d27']),
    102
  );
  const grassSideCanvas = createPixelCanvas((ctx, rand) => {
    fillNoise(ctx, rand, ['#865934', '#794f2d', '#93643b', '#6d4525']);
    const greens = ['#5ea832', '#52992b', '#6cb63d'];
    for (let x = 0; x < 16; x++) {
      const depth = 3 + Math.floor(rand() * 3);
      for (let y = 0; y < depth; y++) {
        ctx.fillStyle = greens[Math.floor(rand() * greens.length)];
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }, 103);
  const grassTopMat = makeMat(registerTex(grassTopCanvas));
  const grassSideMat = makeMat(registerTex(grassSideCanvas));

  const stoneCanvas = createPixelCanvas(
    (ctx, rand) => fillNoise(ctx, rand, ['#8a8a8a', '#7e7e7e', '#949494', '#737373']),
    104
  );
  const stoneMat = makeMat(registerTex(stoneCanvas));

  const cobbleCanvas = createPixelCanvas((ctx, rand) => {
    fillNoise(ctx, rand, ['#7d7d7d', '#8c8c8c', '#6e6e6e', '#999999']);
    ctx.fillStyle = '#4c4c4c';
    for (const y of [0, 5, 10, 15]) ctx.fillRect(0, y, 16, 1);
    for (const [x, y, h] of [
      [4, 0, 5],
      [11, 0, 5],
      [2, 5, 5],
      [8, 5, 5],
      [14, 5, 5],
      [5, 10, 5],
      [12, 10, 5],
    ]) {
      ctx.fillRect(x, y, 1, h);
    }
  }, 105);
  const cobbleMat = makeMat(registerTex(cobbleCanvas));

  const stoneBrickCanvas = createPixelCanvas((ctx, rand) => {
    fillNoise(ctx, rand, ['#7b838f', '#89929e', '#6f7783', '#969faa']);
    ctx.fillStyle = '#484f59';
    ctx.fillRect(0, 0, 16, 1);
    ctx.fillRect(0, 8, 16, 1);
    ctx.fillRect(0, 0, 1, 8);
    ctx.fillRect(8, 0, 1, 8);
    ctx.fillRect(4, 8, 1, 8);
    ctx.fillRect(12, 8, 1, 8);
    // subtle top bevel highlight
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(1, 1, 7, 1);
    ctx.fillRect(9, 1, 7, 1);
    ctx.fillRect(5, 9, 7, 1);
  }, 114);
  const stoneBrickMat = makeMat(registerTex(stoneBrickCanvas));

  const mossyCobbleCanvas = createPixelCanvas((ctx, rand) => {
    fillNoise(ctx, rand, ['#787a78', '#868986', '#676967', '#557947', '#4a6b3d']);
    ctx.fillStyle = '#3f453d';
    for (const y of [0, 5, 10, 15]) ctx.fillRect(0, y, 16, 1);
    for (const [x, y, h] of [
      [4, 0, 5],
      [11, 0, 5],
      [2, 5, 5],
      [9, 5, 5],
      [6, 10, 5],
      [13, 10, 5],
    ]) {
      ctx.fillRect(x, y, 1, h);
    }
    const moss = ['#3f7c2f', '#4e963a', '#2f6122'];
    for (let i = 0; i < 36; i++) {
      const mx = Math.floor(rand() * 16);
      const my = Math.floor(rand() * 16);
      ctx.fillStyle = moss[Math.floor(rand() * moss.length)];
      ctx.fillRect(mx, my, 1, 1);
    }
  }, 115);
  const mossyCobbleMat = makeMat(registerTex(mossyCobbleCanvas));

  const woodSideCanvas = createPixelCanvas((ctx, rand) => {
    const bark = ['#68492c', '#5a3e24', '#735131', '#4f351e'];
    for (let x = 0; x < 16; x++) {
      const base = bark[x % bark.length];
      for (let y = 0; y < 16; y++) {
        ctx.fillStyle = rand() < 0.28 ? bark[Math.floor(rand() * bark.length)] : base;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }, 106);
  const woodTopCanvas = createPixelCanvas((ctx) => {
    ctx.fillStyle = '#68492c';
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = '#b9935a';
    ctx.fillRect(2, 2, 12, 12);
    ctx.fillStyle = '#9a7542';
    ctx.fillRect(4, 4, 8, 8);
    ctx.fillStyle = '#b9935a';
    ctx.fillRect(6, 6, 4, 4);
  }, 107);
  const woodSideMat = makeMat(registerTex(woodSideCanvas));
  const woodTopMat = makeMat(registerTex(woodTopCanvas));

  const planksCanvas = createPixelCanvas((ctx, rand) => {
    fillNoise(ctx, rand, ['#b98b4f', '#ad8046', '#c49658', '#a3773f']);
    ctx.fillStyle = '#7c572b';
    for (const y of [0, 4, 8, 12]) ctx.fillRect(0, y, 16, 1);
    ctx.fillRect(7, 0, 1, 4);
    ctx.fillRect(12, 4, 1, 4);
    ctx.fillRect(4, 8, 1, 4);
    ctx.fillRect(10, 12, 1, 4);
  }, 108);
  const planksMat = makeMat(registerTex(planksCanvas));

  const brickCanvas = createPixelCanvas((ctx, rand) => {
    fillNoise(ctx, rand, ['#a94438', '#993a2f', '#ba4e41', '#8e342a']);
    ctx.fillStyle = '#d6cfc2';
    for (const y of [0, 4, 8, 12]) ctx.fillRect(0, y, 16, 1);
    for (const [x, y] of [
      [0, 0],
      [8, 0],
      [4, 4],
      [12, 4],
      [0, 8],
      [8, 8],
      [4, 12],
      [12, 12],
    ]) {
      ctx.fillRect(x, y, 1, 4);
    }
  }, 116);
  const brickMat = makeMat(registerTex(brickCanvas));

  const leavesCanvas = createPixelCanvas((ctx, rand) => {
    const greens = ['#357a25', '#43942f', '#2d681f', '#4ca636'];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        if (rand() < 0.16) continue;
        ctx.fillStyle = greens[Math.floor(rand() * greens.length)];
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }, 109);
  const leavesMat = makeMat(registerTex(leavesCanvas), { transparent: true, opacity: 0.95 });

  const sandCanvas = createPixelCanvas(
    (ctx, rand) => fillNoise(ctx, rand, ['#e5d594', '#dccb88', '#ede0a4', '#d1bf7c']),
    110
  );
  const sandMat = makeMat(registerTex(sandCanvas));

  const snowCanvas = createPixelCanvas(
    (ctx, rand) => fillNoise(ctx, rand, ['#f8fafc', '#eef6ff', '#e2e8f0', '#ffffff']),
    117
  );
  const snowMat = makeMat(registerTex(snowCanvas), { roughness: 0.92 });

  const glassCanvas = createPixelCanvas((ctx) => {
    ctx.clearRect(0, 0, 16, 16);
    ctx.fillStyle = 'rgba(186, 230, 253, 0.22)';
    ctx.fillRect(1, 1, 14, 14);
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, 16, 16);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillRect(3, 3, 2, 2);
    ctx.fillRect(5, 5, 2, 1);
    ctx.fillRect(11, 10, 2, 2);
  }, 111);
  const glassMat = makeMat(registerTex(glassCanvas), { transparent: true, opacity: 0.75 });

  const glowCanvas = createPixelCanvas(
    (ctx, rand) => fillNoise(ctx, rand, ['#fcd34d', '#f59e0b', '#fef08a', '#d97706']),
    112
  );
  const glowMat = makeMat(registerTex(glowCanvas), {
    emissive: '#f59e0b',
    emissiveIntensity: 1.1,
  });

  const obsidianCanvas = createPixelCanvas((ctx, rand) => {
    fillNoise(ctx, rand, ['#141024', '#1d1636', '#0e0b1a', '#261c47']);
    const flecks = ['#581c87', '#7e22ce', '#3b0764', '#4c1d95'];
    for (let i = 0; i < 24; i++) {
      const fx = Math.floor(rand() * 15);
      const fy = Math.floor(rand() * 15);
      ctx.fillStyle = flecks[Math.floor(rand() * flecks.length)];
      ctx.fillRect(fx, fy, 1 + (i % 2), 1);
    }
  }, 118);
  const obsidianMat = makeMat(registerTex(obsidianCanvas), {
    roughness: 0.35,
    metalness: 0.35,
    emissive: '#3b0764',
    emissiveIntensity: 0.22,
  });

  const goldOreCanvas = createPixelCanvas((ctx, rand) => {
    fillNoise(ctx, rand, ['#848484', '#787878', '#8f8f8f', '#6e6e6e']);
    const gold = ['#facc15', '#eab308', '#fef08a', '#ca8a04'];
    const specks: ReadonlyArray<readonly [number, number]> = [
      [2, 3], [3, 3], [3, 4],
      [10, 2], [11, 2], [11, 3],
      [5, 9], [6, 9], [6, 10], [7, 10],
      [12, 11], [13, 11], [12, 12],
      [2, 12], [3, 13],
    ];
    specks.forEach(([x, y], i) => {
      ctx.fillStyle = gold[i % gold.length];
      ctx.fillRect(x, y, 1, 1);
    });
  }, 119);
  const goldOreMat = makeMat(registerTex(goldOreCanvas), {
    roughness: 0.55,
    metalness: 0.35,
    emissive: '#a16207',
    emissiveIntensity: 0.16,
  });

  const diamondOreCanvas = createPixelCanvas((ctx, rand) => {
    fillNoise(ctx, rand, ['#7e8287', '#70747a', '#8a8e94', '#666a70']);
    const gems = ['#22d3ee', '#67e8f9', '#06b6d4', '#cffafe'];
    const specks: ReadonlyArray<readonly [number, number]> = [
      [3, 2], [4, 2], [4, 3],
      [11, 4], [12, 4], [11, 5],
      [6, 8], [7, 8], [7, 9], [8, 9],
      [2, 11], [3, 11], [3, 12],
      [11, 12], [12, 12], [12, 13],
    ];
    specks.forEach(([x, y], i) => {
      ctx.fillStyle = gems[i % gems.length];
      ctx.fillRect(x, y, 1, 1);
    });
  }, 120);
  const diamondOreMat = makeMat(registerTex(diamondOreCanvas), {
    roughness: 0.45,
    metalness: 0.25,
    emissive: '#0891b2',
    emissiveIntensity: 0.32,
  });

  const lavaCanvas = createPixelCanvas((ctx, rand) => {
    fillNoise(ctx, rand, ['#dc2626', '#ea580c', '#f97316', '#b91c1c']);
    const hot = ['#facc15', '#fef08a', '#fb923c'];
    for (let i = 0; i < 34; i++) {
      const lx = Math.floor(rand() * 14);
      const ly = Math.floor(rand() * 15);
      ctx.fillStyle = hot[Math.floor(rand() * hot.length)];
      ctx.fillRect(lx, ly, 2, 1);
    }
  }, 121);
  const lavaMat = makeMat(registerTex(lavaCanvas), {
    emissive: '#ea580c',
    emissiveIntensity: 1.25,
    roughness: 0.4,
  });

  const bookshelfSideCanvas = createPixelCanvas((ctx, rand) => {
    // Top/middle/bottom plank shelves
    fillNoise(ctx, rand, ['#b98b4f', '#ad8046', '#c49658']);
    ctx.fillStyle = '#291d14';
    ctx.fillRect(0, 2, 16, 5);
    ctx.fillRect(0, 9, 16, 5);
    const spines = ['#b91c1c', '#1d4ed8', '#15803d', '#a16207', '#7e22ce', '#0f766e', '#e2e8f0'];
    for (const rowY of [2, 9]) {
      for (let bx = 0; bx < 16; bx += 2) {
        const tall = rand() > 0.25 ? 5 : 4;
        ctx.fillStyle = spines[Math.floor(rand() * spines.length)];
        ctx.fillRect(bx, rowY + (5 - tall), 2, tall);
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(bx + 1, rowY + (5 - tall), 1, tall);
      }
    }
  }, 122);
  const bookshelfSideMat = makeMat(registerTex(bookshelfSideCanvas));

  const bedrockCanvas = createPixelCanvas(
    (ctx, rand) => fillNoise(ctx, rand, ['#262626', '#3d3d3d', '#171717', '#4a4a4a']),
    113
  );
  const bedrockMat = makeMat(registerTex(bedrockCanvas));

  const materials: Record<VoxelBlockPreset, THREE.Material | THREE.Material[]> = {
    grass: [grassSideMat, grassSideMat, grassTopMat, dirtMat, grassSideMat, grassSideMat],
    dirt: dirtMat,
    stone: stoneMat,
    cobblestone: cobbleMat,
    stone_brick: stoneBrickMat,
    mossy_cobble: mossyCobbleMat,
    wood: [woodSideMat, woodSideMat, woodTopMat, woodTopMat, woodSideMat, woodSideMat],
    planks: planksMat,
    brick: brickMat,
    leaves: leavesMat,
    sand: sandMat,
    snow: snowMat,
    glass: glassMat,
    glowstone: glowMat,
    obsidian: obsidianMat,
    gold_ore: goldOreMat,
    diamond_ore: diamondOreMat,
    lava: lavaMat,
    bookshelf: [bookshelfSideMat, bookshelfSideMat, planksMat, planksMat, bookshelfSideMat, bookshelfSideMat],
    bedrock: bedrockMat,
  };

  const icons: Record<VoxelBlockPreset, string> = {
    grass: grassSideCanvas.toDataURL(),
    dirt: dirtCanvas.toDataURL(),
    stone: stoneCanvas.toDataURL(),
    cobblestone: cobbleCanvas.toDataURL(),
    stone_brick: stoneBrickCanvas.toDataURL(),
    mossy_cobble: mossyCobbleCanvas.toDataURL(),
    wood: woodSideCanvas.toDataURL(),
    planks: planksCanvas.toDataURL(),
    brick: brickCanvas.toDataURL(),
    leaves: leavesCanvas.toDataURL(),
    sand: sandCanvas.toDataURL(),
    snow: snowCanvas.toDataURL(),
    glass: glassCanvas.toDataURL(),
    glowstone: glowCanvas.toDataURL(),
    obsidian: obsidianCanvas.toDataURL(),
    gold_ore: goldOreCanvas.toDataURL(),
    diamond_ore: diamondOreCanvas.toDataURL(),
    lava: lavaCanvas.toDataURL(),
    bookshelf: bookshelfSideCanvas.toDataURL(),
    bedrock: bedrockCanvas.toDataURL(),
  };
  cachedIcons = icons;

  return {
    materials,
    icons,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      allMaterials.forEach((m) => m.dispose());
    },
  };
}

export function getVoxelBlockIcons(): Record<VoxelBlockPreset, string> {
  if (cachedIcons) return cachedIcons;
  const pack = createVoxelMaterialPack();
  const icons = { ...pack.icons };
  pack.dispose();
  return icons;
}
