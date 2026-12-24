import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type CharacterFaceStyle =
  | 'smile'
  | 'determined'
  | 'cute'
  | 'visor'
  | 'cyclops'
  | 'cat';

export type CharacterHatStyle =
  | 'none'
  | 'cap'
  | 'back_cap'
  | 'helmet'
  | 'crown'
  | 'ears'
  | 'antenna'
  | 'wizard';

export type CharacterAccessoryStyle =
  | 'none'
  | 'cape'
  | 'backpack'
  | 'sword'
  | 'wings';

export type CharacterAnimPreviewMode = 'auto' | 'idle' | 'walk' | 'run' | 'jump';

export type CharacterProportions = 'blocky' | 'heroic';

export interface CharacterAppearance {
  presetId?: string;
  proportions?: CharacterProportions;
  skinColor: string;
  shirtColor: string;
  pantsColor: string;
  shoeColor: string;
  accentColor: string;
  hairColor: string;
  eyeColor: string;
  faceStyle: CharacterFaceStyle;
  hatStyle: CharacterHatStyle;
  accessory: CharacterAccessoryStyle;
  headScale: number;
  bodyWidth: number;
  limbLength: number;
}

export interface CharacterPreset {
  id: string;
  label: string;
  emoji: string;
  description: string;
  appearance: CharacterAppearance;
}

export interface CharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  capePivot?: THREE.Group;
  leftWingPivot?: THREE.Group;
  rightWingPivot?: THREE.Group;
  baseBodyY: number;
  textures: THREE.Texture[];
}

export const DEFAULT_CHARACTER_APPEARANCE: CharacterAppearance = {
  presetId: 'hero',
  proportions: 'blocky',
  skinColor: '#fbbf8f',
  shirtColor: '#2563eb',
  pantsColor: '#1e293b',
  shoeColor: '#7c2d12',
  accentColor: '#facc15',
  hairColor: '#451a03',
  eyeColor: '#0f172a',
  faceStyle: 'smile',
  hatStyle: 'cap',
  accessory: 'cape',
  headScale: 1.0,
  bodyWidth: 1.0,
  limbLength: 1.0,
};

export const CHARACTER_PRESETS: readonly CharacterPreset[] = [
  {
    id: 'hero',
    label: '冒険ヒーロー',
    emoji: '🦸',
    description: 'キャップ＋マントの王道アクション主人公',
    appearance: { ...DEFAULT_CHARACTER_APPEARANCE },
  },
  {
    id: 'robot',
    label: 'サイバーロボ',
    emoji: '🤖',
    description: 'バイザー＋アンテナ＋バックパックのメカキャラ',
    appearance: {
      presetId: 'robot',
      skinColor: '#94a3b8',
      shirtColor: '#0ea5e9',
      pantsColor: '#334155',
      shoeColor: '#1e293b',
      accentColor: '#22d3ee',
      hairColor: '#475569',
      eyeColor: '#38bdf8',
      faceStyle: 'visor',
      hatStyle: 'antenna',
      accessory: 'backpack',
      headScale: 1.05,
      bodyWidth: 1.12,
      limbLength: 1.0,
    },
  },
  {
    id: 'racer',
    label: 'レーサー',
    emoji: '🏎️',
    description: 'ヘルメット装備のスピード系レーサー',
    appearance: {
      presetId: 'racer',
      skinColor: '#fed7aa',
      shirtColor: '#dc2626',
      pantsColor: '#991b1b',
      shoeColor: '#111827',
      accentColor: '#f8fafc',
      hairColor: '#78350f',
      eyeColor: '#1e293b',
      faceStyle: 'determined',
      hatStyle: 'helmet',
      accessory: 'none',
      headScale: 1.08,
      bodyWidth: 0.96,
      limbLength: 0.95,
    },
  },
  {
    id: 'cat',
    label: 'ネコキャラ',
    emoji: '🐱',
    description: 'ネコミミ＋ヒゲ顔のキュートなマスコット',
    appearance: {
      presetId: 'cat',
      skinColor: '#fef3c7',
      shirtColor: '#f97316',
      pantsColor: '#ea580c',
      shoeColor: '#fffbeb',
      accentColor: '#fda4af',
      hairColor: '#f59e0b',
      eyeColor: '#166534',
      faceStyle: 'cat',
      hatStyle: 'ears',
      accessory: 'wings',
      headScale: 1.18,
      bodyWidth: 0.92,
      limbLength: 0.92,
    },
  },
  {
    id: 'knight',
    label: '騎士ナイト',
    emoji: '⚔️',
    description: '王冠＆ソード装備のファンタジー戦士',
    appearance: {
      presetId: 'knight',
      skinColor: '#fde68a',
      shirtColor: '#64748b',
      pantsColor: '#475569',
      shoeColor: '#1e293b',
      accentColor: '#eab308',
      hairColor: '#713f12',
      eyeColor: '#1e3a8a',
      faceStyle: 'determined',
      hatStyle: 'crown',
      accessory: 'sword',
      headScale: 0.98,
      bodyWidth: 1.15,
      limbLength: 1.05,
    },
  },
  {
    id: 'mage',
    label: 'まほう使い',
    emoji: '🧙',
    description: 'とんがり帽子＋マントの魔法キャラ',
    appearance: {
      presetId: 'mage',
      skinColor: '#ffedd5',
      shirtColor: '#6d28d9',
      pantsColor: '#4c1d95',
      shoeColor: '#312e81',
      accentColor: '#c084fc',
      hairColor: '#e2e8f0',
      eyeColor: '#a855f7',
      faceStyle: 'cute',
      hatStyle: 'wizard',
      accessory: 'cape',
      headScale: 1.04,
      bodyWidth: 0.95,
      limbLength: 1.02,
    },
  },
  {
    id: 'heroic_knight',
    label: '8頭身ナイト',
    emoji: '⚔️',
    description: 'スラッとした8頭身シルエットの剣士・アクション主人公',
    appearance: {
      presetId: 'heroic_knight',
      proportions: 'heroic',
      skinColor: '#fde0c2',
      shirtColor: '#1d4ed8',
      pantsColor: '#1e293b',
      shoeColor: '#0f172a',
      accentColor: '#38bdf8',
      hairColor: '#1e293b',
      eyeColor: '#0284c7',
      faceStyle: 'determined',
      hatStyle: 'none',
      accessory: 'cape',
      headScale: 1.0,
      bodyWidth: 1.0,
      limbLength: 1.0,
    },
  },
  {
    id: 'street_runner',
    label: 'ストリート',
    emoji: '🧢',
    description: '後ろ向きキャップ＆ブーツの軽快8頭身アクションキャラ',
    appearance: {
      presetId: 'street_runner',
      proportions: 'heroic',
      skinColor: '#d9986d',
      shirtColor: '#e2e8f0',
      pantsColor: '#1f2937',
      shoeColor: '#eab308',
      accentColor: '#facc15',
      hairColor: '#9a3412',
      eyeColor: '#0f172a',
      faceStyle: 'determined',
      hatStyle: 'back_cap',
      accessory: 'none',
      headScale: 1.02,
      bodyWidth: 0.96,
      limbLength: 1.04,
    },
  },
];

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.max(min, Math.min(max, n));
}

export function normalizeCharacterAppearance(
  input?: Partial<CharacterAppearance>
): CharacterAppearance {
  const base = DEFAULT_CHARACTER_APPEARANCE;
  const proportions: CharacterProportions =
    input?.proportions === 'heroic' ? 'heroic' : 'blocky';
  return {
    presetId: input?.presetId ?? base.presetId,
    proportions,
    skinColor: input?.skinColor || base.skinColor,
    shirtColor: input?.shirtColor || base.shirtColor,
    pantsColor: input?.pantsColor || base.pantsColor,
    shoeColor: input?.shoeColor || base.shoeColor,
    accentColor: input?.accentColor || base.accentColor,
    hairColor: input?.hairColor || base.hairColor,
    eyeColor: input?.eyeColor || base.eyeColor,
    faceStyle: input?.faceStyle ?? base.faceStyle,
    hatStyle: input?.hatStyle ?? base.hatStyle,
    accessory: input?.accessory ?? base.accessory,
    headScale: clampNum(input?.headScale, 0.7, 1.5, base.headScale),
    bodyWidth: clampNum(input?.bodyWidth, 0.7, 1.4, base.bodyWidth),
    limbLength: clampNum(input?.limbLength, 0.75, 1.4, base.limbLength),
  };
}

export function createRandomCharacterAppearance(): CharacterAppearance {
  const skins = ['#fbbf8f', '#fed7aa', '#fde68a', '#d6d3d1', '#bae6fd', '#fbcfe8'];
  const shirts = ['#2563eb', '#dc2626', '#16a34a', '#9333ea', '#ea580c', '#0891b2', '#db2777'];
  const pants = ['#1e293b', '#334155', '#1e3a8a', '#7c2d12', '#3f6212', '#4c1d95'];
  const accents = ['#facc15', '#38bdf8', '#f472b6', '#4ade80', '#fb923c', '#f8fafc'];
  const hairs = ['#451a03', '#111827', '#eab308', '#dc2626', '#f8fafc', '#0284c7'];
  const faces: CharacterFaceStyle[] = ['smile', 'determined', 'cute', 'visor', 'cyclops', 'cat'];
  const hats: CharacterHatStyle[] = ['none', 'cap', 'helmet', 'crown', 'ears', 'antenna', 'wizard'];
  const accs: CharacterAccessoryStyle[] = ['none', 'cape', 'backpack', 'sword', 'wings'];
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];

  return normalizeCharacterAppearance({
    presetId: 'custom',
    proportions: Math.random() > 0.5 ? 'heroic' : 'blocky',
    skinColor: pick(skins),
    shirtColor: pick(shirts),
    pantsColor: pick(pants),
    shoeColor: '#1e293b',
    accentColor: pick(accents),
    hairColor: pick(hairs),
    eyeColor: '#0f172a',
    faceStyle: pick(faces),
    hatStyle: pick(hats),
    accessory: pick(accs),
    headScale: Number((0.88 + Math.random() * 0.34).toFixed(2)),
    bodyWidth: Number((0.85 + Math.random() * 0.3).toFixed(2)),
    limbLength: Number((0.88 + Math.random() * 0.24).toFixed(2)),
  });
}

export function getCharacterSignature(input?: Partial<CharacterAppearance>): string {
  const a = normalizeCharacterAppearance(input);
  return [
    a.proportions ?? 'blocky',
    a.skinColor,
    a.shirtColor,
    a.pantsColor,
    a.shoeColor,
    a.accentColor,
    a.hairColor,
    a.eyeColor,
    a.faceStyle,
    a.hatStyle,
    a.accessory,
    a.headScale.toFixed(2),
    a.bodyWidth.toFixed(2),
    a.limbLength.toFixed(2),
  ].join('|');
}

function createCharacterFaceTexture(appearance: CharacterAppearance): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // 背景透明（下の滑らかな球体ヘッドの肌色を見せる）
  ctx.clearRect(0, 0, size, size);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (appearance.faceStyle === 'visor') {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(24, 88, 208, 62, 31);
    } else {
      ctx.rect(24, 88, 208, 62);
    }
    ctx.fill();

    ctx.fillStyle = appearance.accentColor;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(36, 100, 184, 38, 19);
    } else {
      ctx.rect(36, 100, 184, 38);
    }
    ctx.fill();

    // グロー反射ハイライト
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.beginPath();
    ctx.ellipse(82, 112, 26, 7, -0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(190, 126, 10, 4, -0.14, 0, Math.PI * 2);
    ctx.fill();
  } else if (appearance.faceStyle === 'cyclops') {
    // 大きな丸いひとつ目
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(128, 114, 54, 48, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.22)';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = appearance.eyeColor;
    ctx.beginPath();
    ctx.ellipse(128, 116, 28, 30, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(128, 116, 13, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(116, 103, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(140, 129, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // 口
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(100, 182);
    ctx.quadraticCurveTo(128, 198, 156, 182);
    ctx.stroke();
  } else {
    // 両目（丸みのある白目・瞳・大小ハイライト）
    const eyeCenters = [78, 178] as const;
    for (const cx of eyeCenters) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(cx, 118, 28, 30, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = appearance.eyeColor;
      ctx.beginPath();
      ctx.ellipse(cx + (cx < 128 ? 4 : -4), 120, 19, 23, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(15,23,42,0.55)';
      ctx.beginPath();
      ctx.arc(cx + (cx < 128 ? 4 : -4), 122, 9.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - 5, 108, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + 10, 130, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

    if (appearance.faceStyle === 'determined') {
      // きりっとした曲線眉
      ctx.strokeStyle = appearance.hairColor;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(46, 76);
      ctx.quadraticCurveTo(78, 78, 106, 92);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(210, 76);
      ctx.quadraticCurveTo(178, 78, 150, 92);
      ctx.stroke();

      // 頼もしい口
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(96, 184);
      ctx.quadraticCurveTo(128, 174, 160, 184);
      ctx.stroke();
    } else if (appearance.faceStyle === 'cute') {
      // ふんわりチーク
      ctx.fillStyle = 'rgba(251,113,133,0.65)';
      ctx.beginPath();
      ctx.ellipse(46, 154, 20, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(210, 154, 20, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      // にっこり丸い口
      ctx.fillStyle = '#e11d48';
      ctx.beginPath();
      ctx.arc(128, 176, 18, 0, Math.PI, false);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 5;
      ctx.stroke();
    } else if (appearance.faceStyle === 'cat') {
      // チーク
      ctx.fillStyle = 'rgba(251,113,133,0.5)';
      ctx.beginPath();
      ctx.ellipse(46, 154, 17, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(210, 154, 17, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // 丸い猫鼻
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.ellipse(128, 154, 12, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      // ω口
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(96, 176);
      ctx.quadraticCurveTo(112, 192, 128, 172);
      ctx.quadraticCurveTo(144, 192, 160, 176);
      ctx.stroke();

      // 柔らかなカーブのヒゲ
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 4.5;
      for (const side of [-1, 1] as const) {
        const x0 = side === -1 ? 56 : 200;
        ctx.beginPath();
        ctx.moveTo(x0, 144);
        ctx.quadraticCurveTo(x0 + side * 22, 138, x0 + side * 42, 136);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x0, 158);
        ctx.quadraticCurveTo(x0 + side * 22, 162, x0 + side * 42, 168);
        ctx.stroke();
      }
    } else {
      // smile
      ctx.fillStyle = 'rgba(251,113,133,0.38)';
      ctx.beginPath();
      ctx.ellipse(48, 156, 16, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(208, 156, 16, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.moveTo(92, 176);
      ctx.quadraticCurveTo(128, 206, 164, 176);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeMat(
  color: string,
  opts: { emissive?: string; emissiveIntensity?: number; roughness?: number; metalness?: number } = {}
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color('#000000'),
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    roughness: opts.roughness ?? 0.52,
    metalness: opts.metalness ?? 0.12,
  });
}

function tagMesh(mesh: THREE.Object3D, entityId?: string, castShadow = true, receiveShadow = true): void {
  mesh.traverse((child) => {
    if (entityId) {
      child.userData.entityId = entityId;
    }
    if (child instanceof THREE.Mesh) {
      child.castShadow = castShadow;
      child.receiveShadow = receiveShadow;
    }
  });
}

export function buildCharacterRig(
  input: Partial<CharacterAppearance> | undefined,
  targetHeight = 1.8,
  options: { entityId?: string; castShadow?: boolean; receiveShadow?: boolean } = {}
): CharacterRig {
  const a = normalizeCharacterAppearance(input);
  const castShadow = options.castShadow ?? true;
  const receiveShadow = options.receiveShadow ?? true;
  const entityId = options.entityId;
  const textures: THREE.Texture[] = [];

  const root = new THREE.Group();
  if (entityId) root.userData.entityId = entityId;

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // 基本プロポーション（未スケーリング基準高 ~ 1.8m）
  const isHeroic = a.proportions === 'heroic';
  const legLen = (isHeroic ? 0.94 : 0.68) * a.limbLength;
  const armLen = (isHeroic ? 0.68 : 0.62) * a.limbLength;
  const torsoW = (isHeroic ? 0.42 : 0.58) * a.bodyWidth;
  const torsoH = isHeroic ? 0.58 : 0.62;
  const torsoD = (isHeroic ? 0.24 : 0.34) * (0.85 + (a.bodyWidth - 1) * 0.45);
  const limbW = isHeroic
    ? Math.max(0.095, 0.125 * (0.85 + (a.bodyWidth - 1) * 0.5))
    : Math.max(0.16, 0.21 * (0.85 + (a.bodyWidth - 1) * 0.5));
  const headSize = (isHeroic ? 0.24 : 0.48) * a.headScale;

  const skinMat = makeMat(a.skinColor);
  const shirtMat = makeMat(a.shirtColor);
  const pantsMat = makeMat(a.pantsColor);
  const shoeMat = makeMat(a.shoeColor, { roughness: 0.7 });
  const accentMat = makeMat(a.accentColor, { emissive: a.accentColor, emissiveIntensity: 0.15 });
  const hairMat = makeMat(a.hairColor, { roughness: 0.75 });

  // 胴体（ブロック調: 角丸フォルム / 8頭身: くびれ・肩幅のある軽量テーパー形状）
  const hipY = legLen;
  const torsoCenterY = hipY + torsoH * 0.5;
  if (isHeroic) {
    const chestH = torsoH * 0.6;
    const chestGeo = new THREE.CylinderGeometry(torsoW * 0.52, torsoW * 0.36, chestH, 16);
    chestGeo.scale(1, 1, (torsoD * 1.15) / Math.max(0.01, torsoW));
    const chestMesh = new THREE.Mesh(chestGeo, shirtMat);
    chestMesh.position.y = hipY + torsoH * 0.68;
    const waistH = torsoH * 0.44;
    const waistGeo = new THREE.CylinderGeometry(torsoW * 0.37, torsoW * 0.46, waistH, 16);
    waistGeo.scale(1, 1, (torsoD * 1.05) / Math.max(0.01, torsoW));
    const waistMesh = new THREE.Mesh(waistGeo, pantsMat);
    waistMesh.position.y = hipY + torsoH * 0.22;
    const strap = new THREE.Mesh(
      new THREE.CylinderGeometry(torsoW * 0.49, torsoW * 0.48, 0.055, 16),
      accentMat
    );
    strap.scale.set(1, 1, (torsoD * 1.16) / Math.max(0.01, torsoW));
    strap.position.y = hipY + torsoH * 0.42;
    const buckle = new THREE.Mesh(
      new RoundedBoxGeometry(0.09, 0.065, 0.04, 2, 0.012),
      makeMat('#e2e8f0', { metalness: 0.75, roughness: 0.28 })
    );
    buckle.position.set(0, hipY + torsoH * 0.42, torsoD * 0.56);
    const pouch = new THREE.Mesh(
      new THREE.SphereGeometry(0.062, 10, 8),
      makeMat('#c08457', { roughness: 0.75 })
    );
    pouch.scale.set(0.9, 1.15, 0.85);
    pouch.position.set(torsoW * 0.45, hipY + 0.14, torsoD * 0.12);
    bodyGroup.add(chestMesh, waistMesh, strap, buckle, pouch);
  } else {
    const torsoRadius = Math.min(torsoW, torsoD) * 0.42;
    const torsoMesh = new THREE.Mesh(
      new RoundedBoxGeometry(torsoW, torsoH, torsoD, 4, torsoRadius),
      shirtMat
    );
    torsoMesh.position.y = torsoCenterY;
    bodyGroup.add(torsoMesh);

    // ベルト／アクセントライン（滑らかな楕円リング）
    const beltGeo = new THREE.CylinderGeometry(torsoW * 0.52, torsoW * 0.52, 0.085, 24);
    beltGeo.scale(1, 1, (torsoD + 0.03) / Math.max(0.01, torsoW));
    const beltMesh = new THREE.Mesh(beltGeo, accentMat);
    beltMesh.position.y = hipY + 0.1;
    bodyGroup.add(beltMesh);
  }

  // 頭（角のない滑らかな球体）
  const neckY = hipY + torsoH;
  const headPivot = new THREE.Group();
  headPivot.position.set(0, neckY, 0);
  bodyGroup.add(headPivot);

  const neckGeo = new THREE.CylinderGeometry(headSize * 0.16, headSize * 0.2, 0.12, 16);
  const neckMesh = new THREE.Mesh(neckGeo, skinMat);
  neckMesh.position.y = 0.02;
  headPivot.add(neckMesh);

  const headRadius = headSize * 0.52;
  const headCenterY = headSize * 0.52;
  const headGeo = new THREE.SphereGeometry(headRadius, 24, 20);
  headGeo.scale(1, 0.96, 1);
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.position.y = headCenterY;
  headPivot.add(headMesh);

  // 顔パッチ（+Z 方向の前面球面に密着した透過アンチエイリアス顔テクスチャ）
  const faceTex = createCharacterFaceTexture(a);
  if (faceTex) {
    textures.push(faceTex);
    const faceMat = new THREE.MeshStandardMaterial({
      map: faceTex,
      transparent: true,
      depthWrite: false,
      roughness: 0.45,
      metalness: 0.02,
    });
    const facePatchGeo = new THREE.SphereGeometry(
      headRadius * 1.015,
      20,
      16,
      Math.PI * 0.25,
      Math.PI * 0.5,
      Math.PI * 0.24,
      Math.PI * 0.52
    );
    facePatchGeo.scale(1, 0.96, 1);
    const facePatch = new THREE.Mesh(facePatchGeo, faceMat);
    facePatch.position.y = headCenterY;
    facePatch.castShadow = false;
    headPivot.add(facePatch);
  }

  // 髪キャップ（頭上と後頭部を丸く覆う）
  const hairCapGeo = new THREE.SphereGeometry(headRadius * 1.035, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.48);
  hairCapGeo.scale(1, 0.97, 1);
  const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
  hairCap.position.y = headCenterY + headRadius * 0.03;
  headPivot.add(hairCap);

  // 後ろ髪ボリューム
  if (a.hatStyle === 'none' || a.hatStyle === 'cap' || a.hatStyle === 'crown') {
    const backHairGeo = new THREE.SphereGeometry(headRadius * 0.96, 20, 14, Math.PI, Math.PI, Math.PI * 0.28, Math.PI * 0.52);
    backHairGeo.scale(1, 0.95, 1.08);
    const backHair = new THREE.Mesh(backHairGeo, hairMat);
    backHair.position.set(0, headCenterY - headRadius * 0.02, -headRadius * 0.08);
    headPivot.add(backHair);

    // 前髪の丸み房
    for (const bx of [-0.14, 0, 0.14]) {
      const bang = new THREE.Mesh(
        new THREE.SphereGeometry(headRadius * 0.23, 12, 10),
        hairMat
      );
      bang.scale.set(1.1, 0.72, 0.78);
      bang.position.set(
        bx * headSize,
        headCenterY + headRadius * 0.62,
        headRadius * 0.76 - Math.abs(bx) * 0.16 * headSize
      );
      headPivot.add(bang);
    }
  }

  // 帽子／頭飾り（すべて滑らかな曲面）
  if (a.hatStyle === 'cap') {
    const capDomeGeo = new THREE.SphereGeometry(headRadius * 1.08, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const capDome = new THREE.Mesh(capDomeGeo, accentMat);
    capDome.scale.set(1, 0.85, 1.02);
    capDome.position.set(0, headCenterY + headRadius * 0.22, -headRadius * 0.02);

    const brimGeo = new THREE.CylinderGeometry(headRadius * 0.85, headRadius * 0.9, 0.055, 24);
    brimGeo.scale(1.0, 1, 0.72);
    const brim = new THREE.Mesh(brimGeo, accentMat);
    brim.position.set(0, headCenterY + headRadius * 0.34, headRadius * 0.68);
    brim.rotation.x = 0.08;
    headPivot.add(capDome, brim);
  } else if (a.hatStyle === 'back_cap') {
    const capDomeGeo = new THREE.SphereGeometry(headRadius * 1.08, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const capDome = new THREE.Mesh(capDomeGeo, accentMat);
    capDome.scale.set(1, 0.84, 1.02);
    capDome.position.set(0, headCenterY + headRadius * 0.22, -headRadius * 0.02);

    const backBrimGeo = new THREE.CylinderGeometry(headRadius * 0.82, headRadius * 0.88, 0.05, 20);
    backBrimGeo.scale(1.0, 1, 0.72);
    const backBrim = new THREE.Mesh(backBrimGeo, accentMat);
    backBrim.position.set(0, headCenterY + headRadius * 0.34, -headRadius * 0.7);
    backBrim.rotation.x = -0.1;
    headPivot.add(capDome, backBrim);

    // 8頭身キャラ向けの軽量おさげ（左右ツインテール）
    if (isHeroic) {
      for (const side of [-1, 1] as const) {
        const braid = new THREE.Mesh(
          new THREE.CapsuleGeometry(headRadius * 0.18, headSize * 0.68, 5, 10),
          hairMat
        );
        braid.position.set(side * headRadius * 0.82, headCenterY - headSize * 0.42, -headRadius * 0.16);
        braid.rotation.z = side * -0.18;
        headPivot.add(braid);
      }
    }
  } else if (a.hatStyle === 'helmet') {
    const shellGeo = new THREE.SphereGeometry(headRadius * 1.15, 26, 18, 0, Math.PI * 2, 0, Math.PI * 0.58);
    const shell = new THREE.Mesh(shellGeo, makeMat(a.shirtColor, { roughness: 0.22, metalness: 0.35 }));
    shell.position.set(0, headCenterY + headRadius * 0.1, 0);

    const stripeGeo = new THREE.TorusGeometry(headRadius * 1.15, headRadius * 0.1, 12, 28, Math.PI * 0.95);
    const stripe = new THREE.Mesh(stripeGeo, accentMat);
    stripe.rotation.y = Math.PI * 0.5;
    stripe.rotation.z = Math.PI * 0.025;
    stripe.position.set(0, headCenterY + headRadius * 0.12, 0);
    headPivot.add(shell, stripe);
  } else if (a.hatStyle === 'crown') {
    const ringGeo = new THREE.CylinderGeometry(headRadius * 0.8, headRadius * 0.72, headSize * 0.16, 24);
    const ring = new THREE.Mesh(ringGeo, makeMat(a.accentColor, { emissive: a.accentColor, emissiveIntensity: 0.25, metalness: 0.75, roughness: 0.25 }));
    ring.position.set(0, headCenterY + headRadius * 0.86, 0);
    headPivot.add(ring);
    const spikeCount = 5;
    for (let i = 0; i < spikeCount; i++) {
      const ang = (i / spikeCount) * Math.PI * 2;
      const sx = Math.cos(ang) * headRadius * 0.66;
      const sz = Math.sin(ang) * headRadius * 0.66;
      const spike = new THREE.Mesh(
        new THREE.ConeGeometry(headRadius * 0.14, headSize * 0.2, 12),
        accentMat
      );
      spike.position.set(sx, headCenterY + headRadius * 1.05, sz);
      const gem = new THREE.Mesh(
        new THREE.SphereGeometry(headRadius * 0.075, 10, 8),
        makeMat('#fef08a', { emissive: '#facc15', emissiveIntensity: 0.9 })
      );
      gem.position.set(sx, headCenterY + headRadius * 1.18, sz);
      headPivot.add(spike, gem);
    }
  } else if (a.hatStyle === 'ears') {
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(
        new THREE.ConeGeometry(headRadius * 0.28, headSize * 0.36, 16),
        shirtMat
      );
      ear.scale.set(1, 1, 0.7);
      ear.position.set(side * headRadius * 0.56, headCenterY + headRadius * 0.92, 0.02);
      ear.rotation.z = side * -0.32;
      const inner = new THREE.Mesh(
        new THREE.ConeGeometry(headRadius * 0.16, headSize * 0.22, 14),
        accentMat
      );
      inner.scale.set(1, 1, 0.55);
      inner.position.set(side * headRadius * 0.54, headCenterY + headRadius * 0.88, headRadius * 0.08);
      inner.rotation.z = side * -0.32;
      headPivot.add(ear, inner);
    }
  } else if (a.hatStyle === 'antenna') {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(headRadius * 0.16, headRadius * 0.22, headSize * 0.1, 16),
      pantsMat
    );
    base.position.set(0, headCenterY + headRadius * 0.92, 0);
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.032, headSize * 0.38, 12),
      pantsMat
    );
    stem.position.set(0, headCenterY + headRadius * 1.18, 0);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(headSize * 0.125, 16, 14),
      makeMat(a.accentColor, { emissive: a.accentColor, emissiveIntensity: 1.4 })
    );
    bulb.position.set(0, headCenterY + headRadius * 1.42, 0);
    headPivot.add(base, stem, bulb);
  } else if (a.hatStyle === 'wizard') {
    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(headRadius * 1.52, headRadius * 1.58, 0.055, 28),
      shirtMat
    );
    brim.position.set(0, headCenterY + headRadius * 0.72, 0);
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(headRadius * 0.88, 0.045, 12, 28),
      accentMat
    );
    band.rotation.x = Math.PI * 0.5;
    band.position.set(0, headCenterY + headRadius * 0.8, 0);
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(headRadius * 0.88, headSize * 0.94, 24),
      shirtMat
    );
    cone.position.set(0, headCenterY + headRadius * 1.58, -0.05);
    cone.rotation.x = -0.14;
    headPivot.add(brim, band, cone);
  }

  // 両腕（肩の丸ジョイント＋カプセル腕＋丸い手）
  const shoulderY = hipY + torsoH - 0.1;
  const armOffsetX = torsoW * 0.5 + limbW * 0.36;

  const createArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * armOffsetX, shoulderY, 0);
    const shoulder = new THREE.Mesh(
      new THREE.SphereGeometry(limbW * 0.56, 14, 12),
      shirtMat
    );
    const sleeveLen = Math.max(0.06, armLen * 0.52 - limbW * 0.45);
    const sleeve = new THREE.Mesh(
      new THREE.CapsuleGeometry(limbW * 0.48, sleeveLen, 8, 16),
      shirtMat
    );
    sleeve.position.y = -armLen * 0.28;
    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(limbW * 0.48, 16, 14),
      skinMat
    );
    hand.position.y = -armLen * 0.78;
    const forearmLen = Math.max(0.04, armLen * 0.36 - limbW * 0.35);
    const forearm = new THREE.Mesh(
      new THREE.CapsuleGeometry(limbW * 0.4, forearmLen, 8, 14),
      skinMat
    );
    forearm.position.y = -armLen * 0.56;
    pivot.add(shoulder, sleeve, forearm, hand);
    if (isHeroic) {
      const glove = new THREE.Mesh(
        new THREE.CylinderGeometry(limbW * 0.47, limbW * 0.49, 0.08, 12),
        pantsMat
      );
      glove.position.y = -armLen * 0.72;
      pivot.add(glove);
    }
    bodyGroup.add(pivot);
    return pivot;
  };

  const leftArmPivot = createArm(-1);
  const rightArmPivot = createArm(1);

  // 両脚（股関節から靴底 y = 0 まで・カプセル脚＋丸みのある靴）
  const legOffsetX = Math.max(limbW * 0.58, torsoW * 0.24);
  const createLeg = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * legOffsetX, hipY, 0);
    const hipJoint = new THREE.Mesh(
      new THREE.SphereGeometry(limbW * 0.52, 12, 10),
      pantsMat
    );
    const pantRadius = limbW * 0.5;
    const pantCyl = Math.max(0.06, legLen * 0.76 - pantRadius * 1.4);
    const pant = new THREE.Mesh(
      new THREE.CapsuleGeometry(pantRadius, pantCyl, 8, 16),
      pantsMat
    );
    pant.position.y = -legLen * 0.4;
    const shoeH = legLen * (isHeroic ? 0.16 : 0.26);
    const shoe = new THREE.Mesh(
      new RoundedBoxGeometry(limbW * 1.12, shoeH, limbW * 1.48, 3, shoeH * 0.42),
      shoeMat
    );
    shoe.position.set(0, -legLen + shoeH * 0.5, limbW * 0.14);
    pivot.add(hipJoint, pant, shoe);
    if (isHeroic) {
      const bootShaft = new THREE.Mesh(
        new THREE.CylinderGeometry(limbW * 0.56, limbW * 0.52, legLen * 0.14, 12),
        shoeMat
      );
      bootShaft.position.y = -legLen + shoeH + legLen * 0.05;
      pivot.add(bootShaft);
      if (side === -1) {
        const thighStrap = new THREE.Mesh(
          new THREE.CylinderGeometry(limbW * 0.55, limbW * 0.55, 0.045, 12),
          pantsMat
        );
        thighStrap.position.y = -legLen * 0.28;
        const thighPouch = new THREE.Mesh(
          new RoundedBoxGeometry(0.06, 0.08, 0.075, 2, 0.015),
          accentMat
        );
        thighPouch.position.set(-limbW * 0.58, -legLen * 0.28, 0);
        pivot.add(thighStrap, thighPouch);
      }
    }
    bodyGroup.add(pivot);
    return pivot;
  };

  const leftLegPivot = createLeg(-1);
  const rightLegPivot = createLeg(1);

  // 装備／アクセサリー（丸みのある滑らかなパーツ）
  let capePivot: THREE.Group | undefined;
  let leftWingPivot: THREE.Group | undefined;
  let rightWingPivot: THREE.Group | undefined;

  if (a.accessory === 'cape') {
    capePivot = new THREE.Group();
    capePivot.position.set(0, neckY - 0.06, -torsoD * 0.46);
    const capeH = torsoH + legLen * 0.42;
    const capeMesh = new THREE.Mesh(
      new RoundedBoxGeometry(torsoW * 0.96, capeH, 0.065, 3, 0.03),
      accentMat
    );
    capeMesh.position.set(0, -capeH * 0.5, -0.02);
    capePivot.add(capeMesh);
    bodyGroup.add(capePivot);
  } else if (a.accessory === 'backpack') {
    const pack = new THREE.Mesh(
      new RoundedBoxGeometry(torsoW * 0.74, torsoH * 0.74, 0.28, 4, 0.08),
      pantsMat
    );
    pack.position.set(0, torsoCenterY, -torsoD * 0.5 - 0.1);
    const thrusterL = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.09, 0.24, 14),
      hairMat
    );
    thrusterL.position.set(-torsoW * 0.22, torsoCenterY - torsoH * 0.34, -torsoD * 0.5 - 0.11);
    const thrusterR = thrusterL.clone();
    thrusterR.position.x = torsoW * 0.22;
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(torsoW * 0.14, 16, 12),
      makeMat(a.accentColor, { emissive: a.accentColor, emissiveIntensity: 1.25 })
    );
    core.scale.set(1, 1, 0.55);
    core.position.set(0, torsoCenterY + 0.04, -torsoD * 0.5 - 0.24);
    bodyGroup.add(pack, thrusterL, thrusterR, core);
  } else if (a.accessory === 'sword') {
    const hilt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.042, 0.26, 12),
      hairMat
    );
    hilt.rotation.x = Math.PI * 0.5;
    hilt.position.set(0, -armLen * 0.84, 0.12);
    const guard = new THREE.Mesh(
      new RoundedBoxGeometry(0.28, 0.085, 0.075, 3, 0.03),
      accentMat
    );
    guard.position.set(0, -armLen * 0.84, 0.26);
    const blade = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.042, 0.62, 6, 12),
      makeMat('#e2e8f0', { emissive: a.accentColor, emissiveIntensity: 0.3, metalness: 0.78, roughness: 0.18 })
    );
    blade.rotation.x = Math.PI * 0.5;
    blade.scale.set(0.65, 1, 1.35);
    blade.position.set(0, -armLen * 0.84, 0.64);
    rightArmPivot.add(hilt, guard, blade);
  } else if (a.accessory === 'wings') {
    const wingMat = accentMat;
    const createWing = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * torsoW * 0.22, torsoCenterY + 0.12, -torsoD * 0.44);
      const upper = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 16, 12),
        wingMat
      );
      upper.scale.set(1.25, 0.52, 0.16);
      upper.position.set(side * 0.34, 0.14, -0.05);
      upper.rotation.z = side * 0.28;
      const lower = new THREE.Mesh(
        new THREE.SphereGeometry(0.23, 14, 10),
        wingMat
      );
      lower.scale.set(1.15, 0.46, 0.14);
      lower.position.set(side * 0.26, -0.06, -0.04);
      lower.rotation.z = side * -0.18;
      pivot.add(upper, lower);
      return pivot;
    };
    leftWingPivot = createWing(-1);
    rightWingPivot = createWing(1);
    bodyGroup.add(leftWingPivot, rightWingPivot);
  }

  // 全高を targetHeight にフィットさせ、足底が y = -targetHeight / 2 に来るように配置
  const baseHeight = legLen + torsoH + headSize;
  const scale = Math.max(0.25, targetHeight) / Math.max(0.5, baseHeight);
  bodyGroup.scale.setScalar(scale);
  const baseBodyY = -targetHeight * 0.5;
  bodyGroup.position.y = baseBodyY;

  tagMesh(root, entityId, castShadow, receiveShadow);

  return {
    root,
    bodyGroup,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    capePivot,
    leftWingPivot,
    rightWingPivot,
    baseBodyY,
    textures,
  };
}

export function animateCharacterRig(
  rig: CharacterRig,
  time: number,
  speedXZ: number,
  vy: number,
  grounded: boolean,
  modeOverride: CharacterAnimPreviewMode = 'auto'
): void {
  let mode: Exclude<CharacterAnimPreviewMode, 'auto'>;
  if (modeOverride !== 'auto') {
    mode = modeOverride;
  } else if (!grounded && Math.abs(vy) > 0.35) {
    mode = 'jump';
  } else if (speedXZ > 7.5) {
    mode = 'run';
  } else if (speedXZ > 0.45) {
    mode = 'walk';
  } else {
    mode = 'idle';
  }

  if (mode === 'jump') {
    rig.leftArmPivot.rotation.x = -2.1;
    rig.rightArmPivot.rotation.x = -1.6;
    rig.leftLegPivot.rotation.x = 0.55;
    rig.rightLegPivot.rotation.x = -0.45;
    rig.bodyGroup.position.y = rig.baseBodyY + 0.04;
    rig.bodyGroup.rotation.x = 0.08;
    rig.headPivot.rotation.x = -0.05;
    if (rig.capePivot) rig.capePivot.rotation.x = 0.72;
    if (rig.leftWingPivot && rig.rightWingPivot) {
      const flap = Math.sin(time * 16) * 0.45;
      rig.leftWingPivot.rotation.y = 0.35 + flap;
      rig.rightWingPivot.rotation.y = -0.35 - flap;
    }
    return;
  }

  if (mode === 'walk' || mode === 'run') {
    const isRun = mode === 'run';
    const freq = isRun ? 13 : 8.5;
    const amp = isRun ? 0.95 : 0.62;
    const phase = time * freq;
    const swing = Math.sin(phase) * amp;

    rig.leftArmPivot.rotation.x = swing;
    rig.rightArmPivot.rotation.x = -swing;
    rig.leftLegPivot.rotation.x = -swing;
    rig.rightLegPivot.rotation.x = swing;
    rig.bodyGroup.position.y = rig.baseBodyY + Math.abs(Math.cos(phase)) * (isRun ? 0.08 : 0.04);
    rig.bodyGroup.rotation.x = isRun ? 0.12 : 0.04;
    rig.headPivot.rotation.x = isRun ? -0.08 : 0;
    if (rig.capePivot) {
      rig.capePivot.rotation.x = (isRun ? 0.62 : 0.34) + Math.sin(phase * 1.4) * 0.09;
    }
    if (rig.leftWingPivot && rig.rightWingPivot) {
      const flap = Math.sin(time * (isRun ? 14 : 9)) * 0.28;
      rig.leftWingPivot.rotation.y = 0.25 + flap;
      rig.rightWingPivot.rotation.y = -0.25 - flap;
    }
    return;
  }

  // idle
  const breath = Math.sin(time * 2.4);
  rig.leftArmPivot.rotation.x = breath * 0.06;
  rig.rightArmPivot.rotation.x = -breath * 0.06;
  rig.leftLegPivot.rotation.x = 0;
  rig.rightLegPivot.rotation.x = 0;
  rig.bodyGroup.position.y = rig.baseBodyY + Math.max(0, breath) * 0.018;
  rig.bodyGroup.rotation.x = 0;
  rig.headPivot.rotation.x = breath * 0.025;
  if (rig.capePivot) {
    rig.capePivot.rotation.x = 0.08 + Math.sin(time * 2) * 0.03;
  }
  if (rig.leftWingPivot && rig.rightWingPivot) {
    const flap = Math.sin(time * 3.5) * 0.12;
    rig.leftWingPivot.rotation.y = 0.15 + flap;
    rig.rightWingPivot.rotation.y = -0.15 - flap;
  }
}

export function disposeCharacterRig(rig: CharacterRig): void {
  for (const tex of rig.textures) {
    tex.dispose();
  }
  rig.textures.length = 0;
}
