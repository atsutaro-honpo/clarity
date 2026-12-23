import * as THREE from 'three';

export type VoxelBlockPreset =
  | 'grass'
  | 'dirt'
  | 'stone'
  | 'cobblestone'
  | 'wood'
  | 'planks'
  | 'leaves'
  | 'sand'
  | 'glass'
  | 'glowstone'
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
  'planks',
  'wood',
  'leaves',
  'sand',
  'glass',
  'glowstone',
];

export const VOXEL_BLOCK_META: Record<VoxelBlockPreset, VoxelBlockMeta> = {
  grass: { id: 'grass', name: '草ブロック (Grass)', particleColor: '#5ea832' },
  dirt: { id: 'dirt', name: '土 (Dirt)', particleColor: '#8b5a2b' },
  stone: { id: 'stone', name: '石 (Stone)', particleColor: '#8c8c8c' },
  cobblestone: { id: 'cobblestone', name: '丸石 (Cobblestone)', particleColor: '#7a7a7a' },
  wood: { id: 'wood', name: 'オーク原木 (Oak Log)', particleColor: '#6e4c2e' },
  planks: { id: 'planks', name: '木材 (Oak Planks)', particleColor: '#b88a4d' },
  leaves: { id: 'leaves', name: '葉 (Leaves)', particleColor: '#3b8c2a', transparent: true },
  sand: { id: 'sand', name: '砂 (Sand)', particleColor: '#e2d291' },
  glass: { id: 'glass', name: 'ガラス (Glass)', particleColor: '#bae6fd', transparent: true },
  glowstone: { id: 'glowstone', name: 'グロウストーン', particleColor: '#fcd34d', emissive: true },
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
    opts?: { transparent?: boolean; opacity?: number; emissive?: string; emissiveIntensity?: number }
  ): THREE.MeshStandardMaterial => {
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.85,
      metalness: 0.05,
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
    wood: [woodSideMat, woodSideMat, woodTopMat, woodTopMat, woodSideMat, woodSideMat],
    planks: planksMat,
    leaves: leavesMat,
    sand: sandMat,
    glass: glassMat,
    glowstone: glowMat,
    bedrock: bedrockMat,
  };

  const icons: Record<VoxelBlockPreset, string> = {
    grass: grassSideCanvas.toDataURL(),
    dirt: dirtCanvas.toDataURL(),
    stone: stoneCanvas.toDataURL(),
    cobblestone: cobbleCanvas.toDataURL(),
    wood: woodSideCanvas.toDataURL(),
    planks: planksCanvas.toDataURL(),
    leaves: leavesCanvas.toDataURL(),
    sand: sandCanvas.toDataURL(),
    glass: glassCanvas.toDataURL(),
    glowstone: glowCanvas.toDataURL(),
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
