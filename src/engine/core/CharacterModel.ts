import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type CharacterFaceStyle =
  | 'smile'
  | 'determined'
  | 'cute'
  | 'visor'
  | 'cyclops'
  | 'cat'
  | 'skull';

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

export interface CharacterActionPose {
  upperBody?: 'none' | 'aim' | 'glide';
  aimPitch?: number;
  recoil?: number;
}

export type CharacterProportions = 'blocky' | 'heroic' | 'beast' | 'animal';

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
  tailPivot?: THREE.Group;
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
  {
    id: 'trex',
    label: 'ティラノ恐竜',
    emoji: '🦖',
    description: '大きな顎と鋭い牙・背びれ・しっぽを持つ迫力の恐竜ボス',
    appearance: {
      presetId: 'trex',
      proportions: 'beast',
      skinColor: '#fef08a',
      shirtColor: '#15803d',
      pantsColor: '#166534',
      shoeColor: '#14532d',
      accentColor: '#eab308',
      hairColor: '#14532d',
      eyeColor: '#facc15',
      faceStyle: 'determined',
      hatStyle: 'none',
      accessory: 'none',
      headScale: 1.05,
      bodyWidth: 1.05,
      limbLength: 1.0,
    },
  },
  {
    id: 'kaiju_lava',
    label: '溶岩怪獣',
    emoji: '🔥',
    description: '燃える背びれと赤い眼・太いツノを持つ巨大怪獣ボス',
    appearance: {
      presetId: 'kaiju_lava',
      proportions: 'beast',
      skinColor: '#fb923c',
      shirtColor: '#27272a',
      pantsColor: '#18181b',
      shoeColor: '#09090b',
      accentColor: '#ef4444',
      hairColor: '#450a0a',
      eyeColor: '#ef4444',
      faceStyle: 'determined',
      hatStyle: 'ears',
      accessory: 'none',
      headScale: 1.0,
      bodyWidth: 1.2,
      limbLength: 1.0,
    },
  },
  {
    id: 'kaiju_neon',
    label: '深海怪獣',
    emoji: '⚡',
    description: '蒼く発光する背びれを持つサイバー・深海系の巨大怪獣',
    appearance: {
      presetId: 'kaiju_neon',
      proportions: 'beast',
      skinColor: '#7dd3fc',
      shirtColor: '#0f172a',
      pantsColor: '#1e293b',
      shoeColor: '#020617',
      accentColor: '#22d3ee',
      hairColor: '#0e7490',
      eyeColor: '#38bdf8',
      faceStyle: 'visor',
      hatStyle: 'crown',
      accessory: 'none',
      headScale: 1.0,
      bodyWidth: 1.15,
      limbLength: 1.02,
    },
  },
  {
    id: 'dark_boss',
    label: '闇の魔王獣',
    emoji: '👹',
    description: '大きな翼と角・光る眼を持つ空中ボス系エネミー',
    appearance: {
      presetId: 'dark_boss',
      proportions: 'beast',
      skinColor: '#d8b4fe',
      shirtColor: '#3b0764',
      pantsColor: '#2e1065',
      shoeColor: '#1e1b4b',
      accentColor: '#e879f9',
      hairColor: '#581c87',
      eyeColor: '#f43f5e',
      faceStyle: 'determined',
      hatStyle: 'wizard',
      accessory: 'wings',
      headScale: 1.02,
      bodyWidth: 1.1,
      limbLength: 1.05,
    },
  },
  {
    id: 'sheep_white',
    label: 'ひつじ（白）',
    emoji: '🐑',
    description: 'もこもこ羊毛の可愛らしい牧場の羊',
    appearance: {
      presetId: 'sheep_white',
      proportions: 'animal',
      skinColor: '#e7d3b8',
      shirtColor: '#f8fafc',
      pantsColor: '#d6c3a8',
      shoeColor: '#334155',
      accentColor: '#f1f5f9',
      hairColor: '#f8fafc',
      eyeColor: '#0f172a',
      faceStyle: 'cute',
      hatStyle: 'ears',
      accessory: 'none',
      headScale: 1.0,
      bodyWidth: 1.05,
      limbLength: 1.0,
    },
  },
  {
    id: 'sheep_pink',
    label: 'レアピンクひつじ',
    emoji: '🐑',
    description: '見つけたらラッキーなピンク色の羊毛の羊',
    appearance: {
      presetId: 'sheep_pink',
      proportions: 'animal',
      skinColor: '#f5d0c5',
      shirtColor: '#f9a8d4',
      pantsColor: '#f472b6',
      shoeColor: '#475569',
      accentColor: '#fbcfe8',
      hairColor: '#f9a8d4',
      eyeColor: '#0f172a',
      faceStyle: 'cute',
      hatStyle: 'ears',
      accessory: 'none',
      headScale: 1.0,
      bodyWidth: 1.05,
      limbLength: 1.0,
    },
  },
  {
    id: 'mountain_goat',
    label: '山ヤギ',
    emoji: '🐐',
    description: '湾曲したツノとあごヒゲが自慢の元気な山ヤギ',
    appearance: {
      presetId: 'mountain_goat',
      proportions: 'animal',
      skinColor: '#e2e8f0',
      shirtColor: '#f1f5f9',
      pantsColor: '#cbd5e1',
      shoeColor: '#3f3f46',
      accentColor: '#78716c',
      hairColor: '#a8a29e',
      eyeColor: '#eab308',
      faceStyle: 'determined',
      hatStyle: 'antenna',
      accessory: 'none',
      headScale: 1.0,
      bodyWidth: 0.96,
      limbLength: 1.08,
    },
  },
  {
    id: 'skeleton',
    label: 'スケルトン',
    emoji: '💀',
    description: '洞窟や要塞を徘徊する骸骨戦士（白い頭蓋骨・あばら骨・剣装備）',
    appearance: {
      presetId: 'skeleton',
      proportions: 'blocky',
      skinColor: '#e2e8f0',
      shirtColor: '#1e293b',
      pantsColor: '#cbd5e1',
      shoeColor: '#94a3b8',
      accentColor: '#f8fafc',
      hairColor: '#cbd5e1',
      eyeColor: '#ef4444',
      faceStyle: 'skull',
      hatStyle: 'none',
      accessory: 'sword',
      headScale: 1.02,
      bodyWidth: 0.84,
      limbLength: 1.06,
    },
  },
  {
    id: 'skeleton_king',
    label: 'スケルトンロード',
    emoji: '☠️',
    description: '王冠と漆黒マントを纏う要塞の骸骨ボス',
    appearance: {
      presetId: 'skeleton_king',
      proportions: 'heroic',
      skinColor: '#f1f5f9',
      shirtColor: '#1e1b4b',
      pantsColor: '#cbd5e1',
      shoeColor: '#312e81',
      accentColor: '#a855f7',
      hairColor: '#94a3b8',
      eyeColor: '#22d3ee',
      faceStyle: 'skull',
      hatStyle: 'crown',
      accessory: 'cape',
      headScale: 1.06,
      bodyWidth: 0.96,
      limbLength: 1.08,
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
    input?.proportions === 'heroic'
      ? 'heroic'
      : input?.proportions === 'beast'
        ? 'beast'
        : input?.proportions === 'animal'
          ? 'animal'
          : 'blocky';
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
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(18, 82, 220, 74, 36);
    } else {
      ctx.rect(18, 82, 220, 74);
    }
    ctx.fill();

    // メタリック上部リムハイライト
    ctx.strokeStyle = 'rgba(226,232,240,0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(46, 87);
    ctx.lineTo(210, 87);
    ctx.stroke();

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

    // デュアル反射バー & ハイライト
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.beginPath();
    ctx.ellipse(80, 111, 28, 7, -0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.beginPath();
    ctx.ellipse(142, 121, 18, 4.5, -0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.ellipse(190, 126, 11, 4, -0.14, 0, Math.PI * 2);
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
  } else if (appearance.faceStyle === 'skull') {
    // 骸骨のくぼんだ黒い眼窩＋光る不気味な瞳
    for (const cx of [78, 178] as const) {
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.ellipse(cx, 114, 30, 26, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = appearance.eyeColor;
      ctx.beginPath();
      ctx.arc(cx, 115, 10, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - 3, 111, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 逆三角形の鼻腔
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.moveTo(128, 134);
    ctx.lineTo(116, 158);
    ctx.lineTo(140, 158);
    ctx.closePath();
    ctx.fill();

    // 骸骨の歯並び（黒い顎スリット＋白い骨の歯）
    ctx.fillStyle = '#09090b';
    ctx.fillRect(72, 176, 112, 34);
    ctx.fillStyle = '#f8fafc';
    for (let tx = 76; tx <= 168; tx += 18) {
      ctx.fillRect(tx, 179, 13, 12);
      ctx.fillRect(tx, 195, 13, 12);
    }
  } else {
    // 両目（上まつ毛ライン・グラデーション調虹彩・下部三日月ハイライト・デュアルキャッチライト）
    const eyeCenters = [78, 178] as const;
    for (const cx of eyeCenters) {
      const ix = cx + (cx < 128 ? 4 : -4);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(cx, 118, 28, 30, 0, 0, Math.PI * 2);
      ctx.fill();

      // 虹彩ベース
      ctx.fillStyle = appearance.eyeColor;
      ctx.beginPath();
      ctx.ellipse(ix, 120, 19, 23, 0, 0, Math.PI * 2);
      ctx.fill();

      // 虹彩上部の陰影
      ctx.fillStyle = 'rgba(15,23,42,0.28)';
      ctx.beginPath();
      ctx.ellipse(ix, 112, 16, 12, 0, Math.PI, Math.PI * 2);
      ctx.fill();

      // 虹彩下部の三日月リムハイライト
      ctx.fillStyle = 'rgba(255,255,255,0.48)';
      ctx.beginPath();
      ctx.ellipse(ix, 134, 12, 5.5, 0, 0, Math.PI);
      ctx.fill();

      // 瞳孔
      ctx.fillStyle = 'rgba(15,23,42,0.68)';
      ctx.beginPath();
      ctx.arc(ix, 121, 9.5, 0, Math.PI * 2);
      ctx.fill();

      // デュアルキャッチライト
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - 5, 108, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + 10, 130, 3.8, 0, Math.PI * 2);
      ctx.fill();

      // 上まつ毛アウトラインアーク
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.ellipse(cx, 116, 29, 28, 0, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    }

    // cat以外の控えめな鼻の印
    if (appearance.faceStyle !== 'cat') {
      ctx.fillStyle = 'rgba(120,53,15,0.26)';
      ctx.beginPath();
      ctx.ellipse(128, 152, 5.5, 3.5, 0, 0, Math.PI * 2);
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

function mergeDirectMeshesByMaterial(group: THREE.Group): void {
  const buckets = new Map<THREE.Material, THREE.Mesh[]>();
  for (const child of group.children) {
    if (
      child instanceof THREE.Mesh &&
      child.children.length === 0 &&
      !Array.isArray(child.material) &&
      !child.material.transparent
    ) {
      const list = buckets.get(child.material);
      if (list) {
        list.push(child);
      } else {
        buckets.set(child.material, [child]);
      }
    }
  }
  for (const [mat, meshes] of buckets) {
    if (meshes.length < 2) continue;
    const geos: THREE.BufferGeometry[] = [];
    for (const m of meshes) {
      m.updateMatrix();
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(m.matrix);
      geos.push(g);
    }
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    for (const m of meshes) {
      group.remove(m);
      m.geometry.dispose();
    }
    group.add(new THREE.Mesh(merged, mat));
  }
}

function buildBeastRig(
  a: CharacterAppearance,
  targetHeight: number,
  options: { entityId?: string; castShadow?: boolean; receiveShadow?: boolean }
): CharacterRig {
  const castShadow = options.castShadow ?? true;
  const receiveShadow = options.receiveShadow ?? true;
  const entityId = options.entityId;
  const textures: THREE.Texture[] = [];

  const root = new THREE.Group();
  if (entityId) root.userData.entityId = entityId;

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinMat = makeMat(a.shirtColor, { roughness: 0.62, metalness: 0.08 });
  const bellyMat = makeMat(a.skinColor, { roughness: 0.72, metalness: 0.04 });
  const legMat = makeMat(a.pantsColor, { roughness: 0.68, metalness: 0.08 });
  const footMat = makeMat(a.shoeColor, { roughness: 0.75, metalness: 0.05 });
  const spineMat = makeMat(a.accentColor, {
    emissive: a.accentColor,
    emissiveIntensity: 0.48,
    roughness: 0.35,
    metalness: 0.2,
  });
  const eyeMat = makeMat(a.eyeColor, {
    emissive: a.eyeColor,
    emissiveIntensity: 0.9,
    roughness: 0.15,
    metalness: 0.1,
  });
  const toothMat = makeMat('#f8fafc', { roughness: 0.25, metalness: 0.05 });
  const darkMat = makeMat(a.hairColor, { roughness: 0.65, metalness: 0.12 });

  const bodyW = 0.78 * a.bodyWidth;
  const legH = 0.66 * a.limbLength;
  const torsoH = 0.84;
  const torsoD = 0.72 * a.bodyWidth;
  const hipY = legH;

  // 胴体（少し前傾した恐竜/怪獣体型）
  const torso = new THREE.Mesh(
    new RoundedBoxGeometry(bodyW, torsoH, torsoD, 3, Math.min(bodyW, torsoD) * 0.28),
    skinMat
  );
  torso.position.set(0, hipY + torsoH * 0.52, 0.04);
  torso.rotation.x = 0.18;
  bodyGroup.add(torso);

  // 腹プレート
  const belly = new THREE.Mesh(
    new RoundedBoxGeometry(bodyW * 0.68, torsoH * 0.74, 0.16, 2, 0.06),
    bellyMat
  );
  belly.position.set(0, hipY + torsoH * 0.46, torsoD * 0.46);
  belly.rotation.x = 0.18;
  bodyGroup.add(belly);

  // 背びれ / 怪獣プレート（3枚）
  for (let i = 0; i < 4; i++) {
    const finSize = 0.18 + (i === 1 || i === 2 ? 0.07 : 0);
    const fin = new THREE.Mesh(
      new THREE.ConeGeometry(finSize * 0.48, finSize * 1.45, 5),
      spineMat
    );
    fin.position.set(0, hipY + torsoH * (0.86 - i * 0.22), -torsoD * 0.34 - i * 0.04);
    fin.rotation.x = -0.82;
    bodyGroup.add(fin);
  }

  // 太いしっぽ（tailPivot で左右に振る）
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, hipY + 0.18, -torsoD * 0.42);
  bodyGroup.add(tailPivot);

  const tailSegs: ReadonlyArray<[number, number, number, number]> = [
    [0.24, 0.44, -0.22, -0.02],
    [0.18, 0.46, -0.58, -0.04],
    [0.11, 0.48, -0.94, -0.02],
  ];
  tailSegs.forEach(([r, len, z, y], idx) => {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.68, r, len, 8), skinMat);
    seg.rotation.x = Math.PI * 0.5 + 0.06;
    seg.position.set(0, y, z);
    tailPivot.add(seg);

    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055 - idx * 0.01, 0.2 - idx * 0.03, 5), spineMat);
    spike.position.set(0, y + r * 0.95, z);
    spike.rotation.x = -0.35;
    tailPivot.add(spike);
  });

  // 頭（顎・歯・目・角・鼻孔付き）
  const headPivot = new THREE.Group();
  headPivot.position.set(0, hipY + torsoH + 0.02, torsoD * 0.22);
  bodyGroup.add(headPivot);

  const hs = a.headScale;
  const skull = new THREE.Mesh(
    new RoundedBoxGeometry(0.56 * hs, 0.42 * hs, 0.54 * hs, 3, 0.1 * hs),
    skinMat
  );
  skull.position.set(0, 0.22 * hs, 0.04 * hs);
  headPivot.add(skull);

  // 上顎（スナウト）
  const snout = new THREE.Mesh(
    new RoundedBoxGeometry(0.42 * hs, 0.22 * hs, 0.48 * hs, 2, 0.06 * hs),
    skinMat
  );
  snout.position.set(0, 0.16 * hs, 0.42 * hs);
  headPivot.add(snout);

  // 下顎
  const jaw = new THREE.Mesh(
    new RoundedBoxGeometry(0.36 * hs, 0.11 * hs, 0.42 * hs, 2, 0.04 * hs),
    bellyMat
  );
  jaw.position.set(0, -0.02 * hs, 0.36 * hs);
  jaw.rotation.x = 0.24;
  headPivot.add(jaw);

  // 鋭い白い歯（上左右3本ずつ）
  for (const side of [-1, 1]) {
    for (let t = 0; t < 3; t++) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.03 * hs, 0.095 * hs, 4), toothMat);
      tooth.rotation.x = Math.PI;
      tooth.position.set(side * 0.14 * hs, 0.02 * hs, (0.36 + t * 0.11) * hs);
      headPivot.add(tooth);
    }
  }

  // 光る目 & 眉ガード
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.062 * hs, 10, 8), eyeMat);
    eye.position.set(side * 0.22 * hs, 0.29 * hs, 0.27 * hs);
    headPivot.add(eye);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.16 * hs, 0.05 * hs, 0.12 * hs), darkMat);
    brow.position.set(side * 0.21 * hs, 0.37 * hs, 0.27 * hs);
    brow.rotation.z = side * -0.28;
    headPivot.add(brow);
  }

  // ツノ / トサカ（hatStyle で変化）
  if (a.hatStyle === 'ears' || a.hatStyle === 'wizard' || a.hatStyle === 'crown') {
    for (const side of [-1, 1]) {
      const hornH = a.hatStyle === 'wizard' ? 0.42 * hs : 0.28 * hs;
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.065 * hs, hornH, 6), spineMat);
      horn.position.set(side * 0.2 * hs, 0.52 * hs, -0.04 * hs);
      horn.rotation.z = side * -0.35;
      horn.rotation.x = -0.3;
      headPivot.add(horn);
    }
    if (a.hatStyle === 'crown') {
      const centerCrest = new THREE.Mesh(new THREE.ConeGeometry(0.08 * hs, 0.36 * hs, 5), spineMat);
      centerCrest.position.set(0, 0.58 * hs, 0.06 * hs);
      centerCrest.rotation.x = -0.2;
      headPivot.add(centerCrest);
    }
  } else if (a.hatStyle === 'helmet' || a.hatStyle === 'antenna' || a.hatStyle === 'cap') {
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.09 * hs, 0.3 * hs, 4), spineMat);
    crest.position.set(0, 0.52 * hs, 0.08 * hs);
    crest.rotation.x = -0.38;
    headPivot.add(crest);
  }

  // 腕（前向きでツメ付き）
  const createBeastArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * (bodyW * 0.5 + 0.08), hipY + torsoH * 0.68, torsoD * 0.28);
    const arm = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.34 * a.limbLength, 0.16, 2, 0.05), legMat);
    arm.position.set(0, -0.14 * a.limbLength, 0.12);
    arm.rotation.x = -0.78;
    pivot.add(arm);
    for (const c of [-0.045, 0.045]) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.09, 4), toothMat);
      claw.position.set(c, -0.24 * a.limbLength, 0.3);
      claw.rotation.x = Math.PI * 0.6;
      pivot.add(claw);
    }
    bodyGroup.add(pivot);
    return pivot;
  };
  const leftArmPivot = createBeastArm(-1);
  const rightArmPivot = createBeastArm(1);

  // 太い脚 & 3本ツメの足
  const createBeastLeg = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * (bodyW * 0.32), hipY, 0);
    const thigh = new THREE.Mesh(new RoundedBoxGeometry(0.28, legH * 0.72, 0.34, 2, 0.09), legMat);
    thigh.position.set(0, -legH * 0.32, 0);
    pivot.add(thigh);

    const foot = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.18, 0.44, 2, 0.06), footMat);
    foot.position.set(0, -legH + 0.09, 0.1);
    pivot.add(foot);

    for (const cx of [-0.09, 0, 0.09]) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.12, 4), toothMat);
      claw.rotation.x = Math.PI * 0.52;
      claw.position.set(cx, -legH + 0.06, 0.36);
      pivot.add(claw);
    }
    bodyGroup.add(pivot);
    return pivot;
  };
  const leftLegPivot = createBeastLeg(-1);
  const rightLegPivot = createBeastLeg(1);

  // オプション：怪獣・ドラゴンの翼
  let leftWingPivot: THREE.Group | undefined;
  let rightWingPivot: THREE.Group | undefined;
  if (a.accessory === 'wings') {
    const wingMat = makeMat(a.accentColor, {
      emissive: a.accentColor,
      emissiveIntensity: 0.25,
      roughness: 0.45,
      metalness: 0.15,
    });
    const makeWing = (side: -1 | 1): THREE.Group => {
      const wp = new THREE.Group();
      wp.position.set(side * bodyW * 0.38, hipY + torsoH * 0.76, -torsoD * 0.28);
      const blade = new THREE.Mesh(new RoundedBoxGeometry(0.75, 0.48, 0.06, 2, 0.03), wingMat);
      blade.position.set(side * 0.38, 0.16, -0.04);
      blade.rotation.z = side * 0.28;
      wp.add(blade);
      bodyGroup.add(wp);
      return wp;
    };
    leftWingPivot = makeWing(-1);
    rightWingPivot = makeWing(1);
  }

  // 足元を y = 0 に揃えて targetHeight に正規化
  const box = new THREE.Box3().setFromObject(root);
  const rawH = Math.max(0.2, box.max.y - box.min.y);
  const scale = targetHeight / rawH;
  root.scale.setScalar(scale);
  bodyGroup.position.y = -box.min.y;

  tagMesh(root, entityId, castShadow, receiveShadow);

  return {
    root,
    bodyGroup,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    leftWingPivot,
    rightWingPivot,
    tailPivot,
    baseBodyY: bodyGroup.position.y,
    textures,
  };
}

function buildAnimalRig(
  a: CharacterAppearance,
  targetHeight: number,
  options: { entityId?: string; castShadow?: boolean; receiveShadow?: boolean }
): CharacterRig {
  const castShadow = options.castShadow ?? true;
  const receiveShadow = options.receiveShadow ?? true;
  const entityId = options.entityId;
  const textures: THREE.Texture[] = [];

  const isGoat =
    a.hatStyle === 'antenna' ||
    a.hatStyle === 'crown' ||
    (a.presetId?.includes('goat') ?? false);

  const root = new THREE.Group();
  if (entityId) root.userData.entityId = entityId;

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const woolMat = makeMat(a.shirtColor, { roughness: 0.92, metalness: 0.0 });
  const skinMat = makeMat(a.skinColor, { roughness: 0.78, metalness: 0.02 });
  const legMat = makeMat(a.pantsColor, { roughness: 0.8, metalness: 0.02 });
  const hoofMat = makeMat(a.shoeColor, { roughness: 0.72, metalness: 0.08 });
  const hornMat = makeMat(a.accentColor, { roughness: 0.65, metalness: 0.1 });
  const beardMat = makeMat(a.hairColor, { roughness: 0.88, metalness: 0.0 });
  const eyeWhiteMat = makeMat('#f8fafc', { roughness: 0.2, metalness: 0.0 });
  const pupilMat = makeMat('#0f172a', { roughness: 0.15, metalness: 0.05 });
  const goatEyeMat = makeMat(a.eyeColor || '#eab308', { roughness: 0.2, metalness: 0.05 });
  const noseMat = makeMat('#f4a6b8', { roughness: 0.65, metalness: 0.0 });

  const bw = a.bodyWidth;
  const legLen = (isGoat ? 0.5 : 0.44) * a.limbLength;
  const torsoW = (isGoat ? 0.48 : 0.62) * bw;
  const torsoH = isGoat ? 0.46 : 0.56;
  const torsoD = (isGoat ? 0.84 : 0.86) * bw;
  const bodyCenterY = legLen + torsoH * 0.5;

  // Main torso
  const torso = new THREE.Mesh(
    new RoundedBoxGeometry(torsoW, torsoH, torsoD, 2, isGoat ? 0.05 : 0.1),
    woolMat
  );
  torso.position.set(0, bodyCenterY, 0);
  bodyGroup.add(torso);

  if (!isGoat) {
    // Fluffy layered wool tufts for unmistakably puffy sheep silhouette
    const tuftTop = new THREE.Mesh(
      new RoundedBoxGeometry(torsoW * 0.86, 0.12, torsoD * 0.82, 2, 0.05),
      woolMat
    );
    tuftTop.position.set(0, bodyCenterY + torsoH * 0.48, -0.02);
    bodyGroup.add(tuftTop);

    for (const side of [-1, 1] as const) {
      const tuftSide = new THREE.Mesh(
        new RoundedBoxGeometry(0.11, torsoH * 0.78, torsoD * 0.74, 2, 0.04),
        woolMat
      );
      tuftSide.position.set(side * (torsoW * 0.48), bodyCenterY + 0.01, 0);
      bodyGroup.add(tuftSide);
    }

    const chestWool = new THREE.Mesh(
      new RoundedBoxGeometry(torsoW * 0.8, torsoH * 0.72, 0.12, 2, 0.04),
      woolMat
    );
    chestWool.position.set(0, bodyCenterY, torsoD * 0.48);
    bodyGroup.add(chestWool);
  } else {
    // Sturdy mountain goat chest fluff
    const chest = new THREE.Mesh(
      new RoundedBoxGeometry(torsoW * 0.72, torsoH * 0.7, 0.18, 2, 0.05),
      skinMat
    );
    chest.position.set(0, bodyCenterY - 0.02, torsoD * 0.43);
    bodyGroup.add(chest);
  }

  // Head pivot
  const headPivot = new THREE.Group();
  headPivot.position.set(0, bodyCenterY + (isGoat ? 0.2 : 0.1), torsoD * 0.48);
  bodyGroup.add(headPivot);

  const hs = a.headScale;
  if (isGoat) {
    // Elongated blocky goat head + snout + goatee + amber eyes + curved horns
    const neck = new THREE.Mesh(
      new THREE.BoxGeometry(0.24 * hs, 0.22 * hs, 0.22 * hs),
      woolMat
    );
    neck.position.set(0, 0.02 * hs, 0.06 * hs);
    neck.rotation.x = 0.28;
    headPivot.add(neck);

    const skull = new THREE.Mesh(
      new RoundedBoxGeometry(0.32 * hs, 0.3 * hs, 0.42 * hs, 2, 0.04),
      skinMat
    );
    skull.position.set(0, 0.16 * hs, 0.22 * hs);
    headPivot.add(skull);

    const muzzle = new THREE.Mesh(
      new RoundedBoxGeometry(0.22 * hs, 0.17 * hs, 0.16 * hs, 2, 0.03),
      beardMat
    );
    muzzle.position.set(0, 0.1 * hs, 0.45 * hs);
    headPivot.add(muzzle);

    // Goatee beard
    const beard = new THREE.Mesh(
      new THREE.BoxGeometry(0.1 * hs, 0.16 * hs, 0.08 * hs),
      beardMat
    );
    beard.position.set(0, -0.02 * hs, 0.38 * hs);
    beard.rotation.x = 0.18;
    headPivot.add(beard);

    // Horizontal rectangular goat pupils
    for (const side of [-1, 1] as const) {
      const iris = new THREE.Mesh(
        new THREE.BoxGeometry(0.08 * hs, 0.065 * hs, 0.03 * hs),
        goatEyeMat
      );
      iris.position.set(side * 0.115 * hs, 0.2 * hs, 0.425 * hs);
      headPivot.add(iris);

      const pupil = new THREE.Mesh(
        new THREE.BoxGeometry(0.065 * hs, 0.024 * hs, 0.036 * hs),
        pupilMat
      );
      pupil.position.set(side * 0.115 * hs, 0.2 * hs, 0.43 * hs);
      headPivot.add(pupil);

      // Upright ears
      const ear = new THREE.Mesh(
        new THREE.BoxGeometry(0.14 * hs, 0.075 * hs, 0.07 * hs),
        skinMat
      );
      ear.position.set(side * 0.2 * hs, 0.26 * hs, 0.12 * hs);
      ear.rotation.z = side * 0.28;
      headPivot.add(ear);

      // Twin curved backward horns (2 segments each)
      const hornBase = new THREE.Mesh(
        new THREE.BoxGeometry(0.065 * hs, 0.22 * hs, 0.065 * hs),
        hornMat
      );
      hornBase.position.set(side * 0.095 * hs, 0.38 * hs, 0.1 * hs);
      hornBase.rotation.x = -0.5;
      hornBase.rotation.z = side * -0.14;
      headPivot.add(hornBase);

      const hornTip = new THREE.Mesh(
        new THREE.BoxGeometry(0.05 * hs, 0.18 * hs, 0.05 * hs),
        hornMat
      );
      hornTip.position.set(side * 0.115 * hs, 0.47 * hs, -0.02 * hs);
      hornTip.rotation.x = -1.05;
      hornTip.rotation.z = side * -0.16;
      headPivot.add(hornTip);
    }
  } else {
    // Classic cute Minecraft-inspired fluffy sheep head
    const skull = new THREE.Mesh(
      new RoundedBoxGeometry(0.38 * hs, 0.34 * hs, 0.42 * hs, 2, 0.04),
      skinMat
    );
    skull.position.set(0, 0.08 * hs, 0.18 * hs);
    headPivot.add(skull);

    // Woolly crown cap on forehead
    const woolCap = new THREE.Mesh(
      new RoundedBoxGeometry(0.42 * hs, 0.18 * hs, 0.3 * hs, 2, 0.05),
      woolMat
    );
    woolCap.position.set(0, 0.2 * hs, 0.1 * hs);
    headPivot.add(woolCap);

    // Cute pink nose/snout
    const snout = new THREE.Mesh(
      new THREE.BoxGeometry(0.16 * hs, 0.09 * hs, 0.05 * hs),
      noseMat
    );
    snout.position.set(0, -0.01 * hs, 0.39 * hs);
    headPivot.add(snout);

    for (const side of [-1, 1] as const) {
      // Wide-set Minecraft-style sheep eyes
      const sclera = new THREE.Mesh(
        new THREE.BoxGeometry(0.095 * hs, 0.07 * hs, 0.03 * hs),
        eyeWhiteMat
      );
      sclera.position.set(side * 0.11 * hs, 0.09 * hs, 0.385 * hs);
      headPivot.add(sclera);

      const pupil = new THREE.Mesh(
        new THREE.BoxGeometry(0.048 * hs, 0.056 * hs, 0.036 * hs),
        pupilMat
      );
      pupil.position.set(side * 0.132 * hs, 0.09 * hs, 0.39 * hs);
      headPivot.add(pupil);

      // Soft floppy ears
      const ear = new THREE.Mesh(
        new THREE.BoxGeometry(0.12 * hs, 0.08 * hs, 0.06 * hs),
        skinMat
      );
      ear.position.set(side * 0.22 * hs, 0.11 * hs, 0.12 * hs);
      ear.rotation.z = side * -0.45;
      headPivot.add(ear);
    }
  }

  // Quadruped legs mapped so animateCharacterRig walks in natural diagonal pairs
  const legW = isGoat ? 0.12 : 0.145;
  const legOffX = torsoW * 0.3;
  const frontZ = torsoD * 0.32;
  const backZ = -torsoD * 0.32;

  const makeQuadLeg = (x: number, z: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(x, legLen, z);
    if (!isGoat) {
      const cuff = new THREE.Mesh(
        new RoundedBoxGeometry(legW * 1.18, legLen * 0.42, legW * 1.18, 2, 0.03),
        woolMat
      );
      cuff.position.y = -legLen * 0.2;
      pivot.add(cuff);
    }
    const shin = new THREE.Mesh(
      new THREE.BoxGeometry(legW, legLen * 0.84, legW),
      legMat
    );
    shin.position.y = -legLen * 0.42;
    pivot.add(shin);

    const hoof = new THREE.Mesh(
      new THREE.BoxGeometry(legW * 1.06, legLen * 0.18, legW * 1.12),
      hoofMat
    );
    hoof.position.y = -legLen * 0.91;
    pivot.add(hoof);

    bodyGroup.add(pivot);
    return pivot;
  };

  const leftArmPivot = makeQuadLeg(-legOffX, frontZ);
  const rightArmPivot = makeQuadLeg(legOffX, frontZ);
  const leftLegPivot = makeQuadLeg(-legOffX, backZ);
  const rightLegPivot = makeQuadLeg(legOffX, backZ);

  // Tail pivot
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, bodyCenterY + (isGoat ? 0.14 : 0.06), -torsoD * 0.49);
  bodyGroup.add(tailPivot);

  const tail = new THREE.Mesh(
    new RoundedBoxGeometry(isGoat ? 0.09 : 0.16, isGoat ? 0.18 : 0.16, 0.14, 2, 0.04),
    isGoat ? beardMat : woolMat
  );
  tail.position.set(0, isGoat ? 0.06 : -0.02, -0.06);
  if (isGoat) tail.rotation.x = 0.55;
  tailPivot.add(tail);

  // Fit total height cleanly to targetHeight with hooves at -targetHeight / 2
  const rawHeight = legLen + torsoH + (isGoat ? 0.48 : 0.24) * hs;
  const scale = Math.max(0.25, targetHeight) / Math.max(0.5, rawHeight);
  bodyGroup.scale.setScalar(scale);
  bodyGroup.position.y = -targetHeight * 0.5;

  tagMesh(root, entityId, castShadow, receiveShadow);

  return {
    root,
    bodyGroup,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    tailPivot,
    baseBodyY: bodyGroup.position.y,
    textures,
  };
}

export function buildCharacterRig(
  input: Partial<CharacterAppearance> | undefined,
  targetHeight = 1.8,
  options: { entityId?: string; castShadow?: boolean; receiveShadow?: boolean } = {}
): CharacterRig {
  const a = normalizeCharacterAppearance(input);
  if (a.proportions === 'beast') {
    return buildBeastRig(a, targetHeight, options);
  }
  if (a.proportions === 'animal') {
    return buildAnimalRig(a, targetHeight, options);
  }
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
  const torsoW = (isHeroic ? 0.45 : 0.58) * a.bodyWidth;
  const torsoH = isHeroic ? 0.58 : 0.62;
  const torsoD = (isHeroic ? 0.26 : 0.34) * (0.85 + (a.bodyWidth - 1) * 0.45);
  const limbW = isHeroic
    ? Math.max(0.11, 0.145 * (0.85 + (a.bodyWidth - 1) * 0.5))
    : Math.max(0.16, 0.21 * (0.85 + (a.bodyWidth - 1) * 0.5));
  const headSize = (isHeroic ? 0.275 : 0.48) * a.headScale;

  const skinMat = makeMat(a.skinColor, { roughness: 0.48, metalness: 0.04 });
  const shirtMat = makeMat(a.shirtColor, { roughness: 0.46, metalness: 0.14 });
  const pantsMat = makeMat(a.pantsColor, { roughness: 0.56, metalness: 0.12 });
  const shoeMat = makeMat(a.shoeColor, { roughness: 0.62, metalness: 0.12 });
  const soleMat = makeMat('#0f172a', { roughness: 0.78, metalness: 0.1 });
  const accentMat = makeMat(a.accentColor, {
    emissive: a.accentColor,
    emissiveIntensity: 0.22,
    metalness: 0.35,
    roughness: 0.32,
  });
  const hairMat = makeMat(a.hairColor, { roughness: 0.68, metalness: 0.08 });

  // 胴体（ブロック調: 角丸フォルム / 8頭身: くびれ・肩幅のある軽量テーパー形状）
  const hipY = legLen;
  const torsoCenterY = hipY + torsoH * 0.5;
  if (isHeroic) {
    const chestH = torsoH * 0.6;
    const chestGeo = new THREE.CylinderGeometry(torsoW * 0.52, torsoW * 0.36, chestH, 16);
    chestGeo.scale(1, 1, (torsoD * 1.15) / Math.max(0.01, torsoW));
    const chestMesh = new THREE.Mesh(chestGeo, shirtMat);
    chestMesh.position.y = hipY + torsoH * 0.68;

    // 襟（立ち襟）＆ Vネック内側タブ
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(torsoW * 0.29, torsoW * 0.33, 0.085, 16),
      shirtMat
    );
    collar.position.set(0, hipY + torsoH - 0.01, -0.01);
    const collarTrim = new THREE.Mesh(
      new THREE.TorusGeometry(torsoW * 0.29, 0.016, 8, 18),
      accentMat
    );
    collarTrim.rotation.x = Math.PI * 0.5;
    collarTrim.position.set(0, hipY + torsoH + 0.025, -0.01);
    const vNeckTab = new THREE.Mesh(
      new RoundedBoxGeometry(0.09, 0.11, 0.035, 2, 0.01),
      pantsMat
    );
    vNeckTab.position.set(0, hipY + torsoH * 0.88, torsoD * 0.5);

    // 胸の中央エンブレム（ダークベゼル台座＋ダイヤ型発光アクセント）
    const emblemBezel = new THREE.Mesh(
      new RoundedBoxGeometry(0.105, 0.105, 0.036, 2, 0.014),
      pantsMat
    );
    emblemBezel.rotation.z = Math.PI * 0.25;
    emblemBezel.position.set(0, hipY + torsoH * 0.68, torsoD * 0.555);
    const emblem = new THREE.Mesh(
      new RoundedBoxGeometry(0.076, 0.076, 0.042, 2, 0.012),
      accentMat
    );
    emblem.rotation.z = Math.PI * 0.25;
    emblem.position.set(0, hipY + torsoH * 0.68, torsoD * 0.575);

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
      new RoundedBoxGeometry(0.095, 0.068, 0.044, 2, 0.012),
      makeMat('#e2e8f0', { metalness: 0.78, roughness: 0.25 })
    );
    buckle.position.set(0, hipY + torsoH * 0.42, torsoD * 0.57);
    const hipPouch = new THREE.Mesh(
      new RoundedBoxGeometry(0.052, 0.078, 0.065, 2, 0.014),
      pantsMat
    );
    hipPouch.position.set(torsoW * 0.47, hipY + torsoH * 0.36, torsoD * 0.08);
    bodyGroup.add(
      chestMesh,
      collar,
      collarTrim,
      vNeckTab,
      emblemBezel,
      emblem,
      waistMesh,
      strap,
      buckle,
      hipPouch
    );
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

  // 骸骨キャラ用の立体あばら骨＆胸骨ディテール
  if (a.faceStyle === 'skull') {
    const boneMat = makeMat(a.skinColor, { roughness: 0.65, metalness: 0.05 });
    const sternum = new THREE.Mesh(
      new RoundedBoxGeometry(torsoW * 0.16, torsoH * 0.64, torsoD * 0.2, 2, 0.02),
      boneMat
    );
    sternum.position.set(0, hipY + torsoH * 0.56, torsoD * 0.48);
    bodyGroup.add(sternum);

    for (let rib = 0; rib < 3; rib++) {
      const ribY = hipY + torsoH * (0.36 + rib * 0.2);
      const ribW = torsoW * (0.86 + rib * 0.06);
      const ribBar = new THREE.Mesh(
        new RoundedBoxGeometry(ribW, 0.055, torsoD * 1.08, 2, 0.022),
        boneMat
      );
      ribBar.position.set(0, ribY, 0.02);
      bodyGroup.add(ribBar);
    }
  }

  // 頭（角のない滑らかな球体）
  const neckY = hipY + torsoH;
  const headPivot = new THREE.Group();
  headPivot.rotation.order = 'YXZ';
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

  const isSkull = a.faceStyle === 'skull';

  // 3Dの耳（ヘルメット装着時・骸骨以外）
  if (a.hatStyle !== 'helmet' && !isSkull) {
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(
        new THREE.SphereGeometry(headRadius * 0.22, 10, 8),
        skinMat
      );
      ear.scale.set(0.55, 0.95, 0.8);
      ear.position.set(side * headRadius * 0.95, headCenterY - headRadius * 0.04, 0.01);
      headPivot.add(ear);
    }
  }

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

  // 髪キャップ（骸骨キャラは素の頭蓋骨にするためスキップ）
  if (!isSkull) {
    const hairCapGeo = new THREE.SphereGeometry(headRadius * 1.035, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.4);
    hairCapGeo.scale(1, 0.97, 1);
    const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
    hairCap.rotation.x = -0.18;
    hairCap.position.y = headCenterY + headRadius * 0.05;
    headPivot.add(hairCap);

    // 後ろ髪ボリューム
    if (a.hatStyle === 'none' || a.hatStyle === 'cap' || a.hatStyle === 'crown') {
      const backHairGeo = new THREE.SphereGeometry(headRadius * 0.96, 20, 14, Math.PI, Math.PI, Math.PI * 0.28, Math.PI * 0.52);
      backHairGeo.scale(1, 0.95, 1.08);
      const backHair = new THREE.Mesh(backHairGeo, hairMat);
      backHair.position.set(0, headCenterY - headRadius * 0.02, -headRadius * 0.08);
      headPivot.add(backHair);

      // 前髪の丸み房（眉の上で止める）
      for (const bx of [-0.14, 0, 0.14]) {
        const bang = new THREE.Mesh(
          new THREE.SphereGeometry(headRadius * 0.23, 12, 10),
          hairMat
        );
        bang.scale.set(1.1, 0.72, 0.78);
        bang.position.set(
          bx * headSize,
          headCenterY + headRadius * 0.74,
          headRadius * 0.7 - Math.abs(bx) * 0.16 * headSize
        );
        headPivot.add(bang);
      }

      // 立体ヘア房・もみあげ（hatStyle === 'none'）
      if (a.hatStyle === 'none') {
        for (const side of [-1, 1] as const) {
          const crownLock = new THREE.Mesh(
            new THREE.ConeGeometry(headRadius * 0.24, headSize * 0.4, 8),
            hairMat
          );
          crownLock.position.set(
            side * headRadius * 0.34,
            headCenterY + headRadius * 1.06,
            -headRadius * 0.1
          );
          crownLock.rotation.z = side * -0.45;
          crownLock.rotation.x = -0.35;
          headPivot.add(crownLock);

          const sideburn = new THREE.Mesh(
            new THREE.CapsuleGeometry(headRadius * 0.11, headSize * 0.22, 4, 8),
            hairMat
          );
          sideburn.position.set(side * headRadius * 0.85, headCenterY + headRadius * 0.02, headRadius * 0.38);
          sideburn.rotation.z = side * 0.14;
          headPivot.add(sideburn);
        }
        const topTuft = new THREE.Mesh(
          new THREE.ConeGeometry(headRadius * 0.22, headSize * 0.46, 8),
          hairMat
        );
        topTuft.position.set(0.02, headCenterY + headRadius * 1.12, headRadius * 0.12);
        topTuft.rotation.x = -0.52;
        topTuft.rotation.z = -0.22;
        headPivot.add(topTuft);
      }
    }
  }

  // 帽子／頭飾り（すべて滑らかな曲面）
  if (a.hatStyle === 'cap') {
    const capDomeGeo = new THREE.SphereGeometry(headRadius * 1.08, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const capDome = new THREE.Mesh(capDomeGeo, accentMat);
    capDome.scale.set(1, 0.85, 1.02);
    capDome.position.set(0, headCenterY + headRadius * 0.32, -headRadius * 0.02);

    const brimGeo = new THREE.CylinderGeometry(headRadius * 0.85, headRadius * 0.9, 0.055, 24);
    brimGeo.scale(1.0, 1, 0.72);
    const brim = new THREE.Mesh(brimGeo, accentMat);
    brim.position.set(0, headCenterY + headRadius * 0.42, headRadius * 0.68);
    brim.rotation.x = 0.08;

    const capButton = new THREE.Mesh(
      new THREE.SphereGeometry(headRadius * 0.12, 10, 8),
      shirtMat
    );
    capButton.scale.set(1, 0.6, 1);
    capButton.position.set(0, headCenterY + headRadius * 1.15, -headRadius * 0.02);
    headPivot.add(capDome, brim, capButton);

    for (const side of [-1, 1] as const) {
      const templeLock = new THREE.Mesh(
        new THREE.CapsuleGeometry(headRadius * 0.1, headSize * 0.18, 4, 8),
        hairMat
      );
      templeLock.position.set(side * headRadius * 0.86, headCenterY + headRadius * 0.22, headRadius * 0.34);
      templeLock.rotation.z = side * 0.18;
      headPivot.add(templeLock);
    }
  } else if (a.hatStyle === 'back_cap') {
    const capDomeGeo = new THREE.SphereGeometry(headRadius * 1.08, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const capDome = new THREE.Mesh(capDomeGeo, accentMat);
    capDome.scale.set(1, 0.84, 1.02);
    capDome.position.set(0, headCenterY + headRadius * 0.32, -headRadius * 0.02);

    const backBrimGeo = new THREE.CylinderGeometry(headRadius * 0.82, headRadius * 0.88, 0.05, 20);
    backBrimGeo.scale(1.0, 1, 0.72);
    const backBrim = new THREE.Mesh(backBrimGeo, accentMat);
    backBrim.position.set(0, headCenterY + headRadius * 0.42, -headRadius * 0.7);
    backBrim.rotation.x = -0.1;

    const capButton = new THREE.Mesh(
      new THREE.SphereGeometry(headRadius * 0.12, 10, 8),
      shirtMat
    );
    capButton.scale.set(1, 0.6, 1);
    capButton.position.set(0, headCenterY + headRadius * 1.15, -headRadius * 0.02);
    headPivot.add(capDome, backBrim, capButton);

    for (const side of [-1, 1] as const) {
      const templeLock = new THREE.Mesh(
        new THREE.CapsuleGeometry(headRadius * 0.1, headSize * 0.18, 4, 8),
        hairMat
      );
      templeLock.position.set(side * headRadius * 0.86, headCenterY + headRadius * 0.22, headRadius * 0.34);
      templeLock.rotation.z = side * 0.18;
      headPivot.add(templeLock);
    }

    // 8頭身キャラ向けの軽量おさげ（短め・後頭部寄りでバックパックと干渉しにくい）
    if (isHeroic) {
      for (const side of [-1, 1] as const) {
        const braid = new THREE.Mesh(
          new THREE.CapsuleGeometry(headRadius * 0.15, headSize * 0.38, 4, 8),
          hairMat
        );
        braid.position.set(side * headRadius * 0.8, headCenterY - headSize * 0.22, -headRadius * 0.34);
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

    // 眉アーマーリッジ
    const browRidge = new THREE.Mesh(
      new RoundedBoxGeometry(headRadius * 1.48, headRadius * 0.22, headRadius * 0.36, 2, headRadius * 0.06),
      makeMat(a.shirtColor, { roughness: 0.26, metalness: 0.42 })
    );
    browRidge.position.set(0, headCenterY + headRadius * 0.36, headRadius * 0.96);
    browRidge.rotation.x = 0.14;
    headPivot.add(shell, stripe, browRidge);

    // タクティカルサイドイヤーポッド
    for (const side of [-1, 1] as const) {
      const pod = new THREE.Mesh(
        new THREE.CylinderGeometry(headRadius * 0.28, headRadius * 0.32, headRadius * 0.24, 14),
        pantsMat
      );
      pod.rotation.z = Math.PI * 0.5;
      pod.position.set(side * headRadius * 1.14, headCenterY + headRadius * 0.08, 0);
      const podRing = new THREE.Mesh(
        new THREE.TorusGeometry(headRadius * 0.2, headRadius * 0.04, 8, 16),
        accentMat
      );
      podRing.rotation.y = Math.PI * 0.5;
      podRing.position.set(side * headRadius * 1.25, headCenterY + headRadius * 0.08, 0);
      headPivot.add(pod, podRing);
    }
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
    pivot.rotation.order = 'YXZ';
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
      // 肩アーマー（ポールドロン）＆アクセントトリム
      const pauldron = new THREE.Mesh(
        new THREE.SphereGeometry(limbW * 0.74, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
        pantsMat
      );
      pauldron.scale.set(1.18, 0.85, 1.08);
      pauldron.position.set(side * limbW * 0.16, limbW * 0.12, 0);
      pauldron.rotation.z = side * -0.4;
      const pauldronTrim = new THREE.Mesh(
        new THREE.TorusGeometry(limbW * 0.66, 0.015, 8, 16),
        accentMat
      );
      pauldronTrim.rotation.x = Math.PI * 0.5;
      pauldronTrim.rotation.y = side * -0.4;
      pauldronTrim.position.set(side * limbW * 0.16, -limbW * 0.02, 0);

      // タクティカルブレーサー＆カフスリング
      const bracer = new THREE.Mesh(
        new THREE.CylinderGeometry(limbW * 0.49, limbW * 0.51, 0.13, 12),
        pantsMat
      );
      bracer.position.y = -armLen * 0.64;
      const cuffRing = new THREE.Mesh(
        new THREE.TorusGeometry(limbW * 0.5, 0.014, 8, 14),
        accentMat
      );
      cuffRing.rotation.x = Math.PI * 0.5;
      cuffRing.position.y = -armLen * 0.57;
      const glove = new THREE.Mesh(
        new THREE.CylinderGeometry(limbW * 0.47, limbW * 0.49, 0.08, 12),
        pantsMat
      );
      glove.position.y = -armLen * 0.74;
      pivot.add(pauldron, pauldronTrim, bracer, cuffRing, glove);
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
    const shoeH = legLen * (isHeroic ? 0.16 : 0.26);
    const shoe = new THREE.Mesh(
      new RoundedBoxGeometry(limbW * 1.12, shoeH, limbW * 1.48, 3, shoeH * 0.42),
      shoeMat
    );
    shoe.position.set(0, -legLen + shoeH * 0.5, limbW * 0.14);
    pivot.add(hipJoint, shoe);
    if (isHeroic) {
      // アスレチックなテーパー太もも・ふくらはぎ
      const thigh = new THREE.Mesh(
        new THREE.CapsuleGeometry(limbW * 0.55, Math.max(0.05, legLen * 0.34 - limbW * 0.5), 6, 12),
        pantsMat
      );
      thigh.position.y = -legLen * 0.23;
      const calf = new THREE.Mesh(
        new THREE.CapsuleGeometry(limbW * 0.48, Math.max(0.05, legLen * 0.32 - limbW * 0.45), 6, 12),
        pantsMat
      );
      calf.position.y = -legLen * 0.58;

      // フラッシュフィットなダークニーガード＋アクセントトリム
      const kneeGuard = new THREE.Mesh(
        new RoundedBoxGeometry(limbW * 0.78, legLen * 0.085, 0.036, 2, 0.014),
        pantsMat
      );
      kneeGuard.position.set(0, -legLen * 0.43, limbW * 0.46);
      const kneeTrim = new THREE.Mesh(
        new RoundedBoxGeometry(limbW * 0.62, 0.022, 0.04, 2, 0.008),
        accentMat
      );
      kneeTrim.position.set(0, -legLen * 0.43, limbW * 0.47);

      // 厚底コントラストソール＆2トーンヒール/タンタブ
      const sole = new THREE.Mesh(
        new RoundedBoxGeometry(limbW * 1.2, shoeH * 0.34, limbW * 1.56, 2, shoeH * 0.1),
        soleMat
      );
      sole.position.set(0, -legLen + shoeH * 0.17, limbW * 0.14);
      const heelTab = new THREE.Mesh(
        new RoundedBoxGeometry(limbW * 0.62, shoeH * 0.6, 0.045, 2, 0.012),
        accentMat
      );
      heelTab.position.set(0, -legLen + shoeH * 0.9, -limbW * 0.54);
      const tongueTab = new THREE.Mesh(
        new RoundedBoxGeometry(limbW * 0.58, shoeH * 0.42, 0.05, 2, 0.012),
        accentMat
      );
      tongueTab.position.set(0, -legLen + shoeH * 1.18, limbW * 0.45);
      const bootShaft = new THREE.Mesh(
        new THREE.CylinderGeometry(limbW * 0.56, limbW * 0.52, legLen * 0.14, 12),
        shoeMat
      );
      bootShaft.position.y = -legLen + shoeH + legLen * 0.05;
      pivot.add(thigh, calf, kneeGuard, kneeTrim, sole, heelTab, tongueTab, bootShaft);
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
    } else {
      const pantRadius = limbW * 0.5;
      const pantCyl = Math.max(0.06, legLen * 0.76 - pantRadius * 1.4);
      const pant = new THREE.Mesh(
        new THREE.CapsuleGeometry(pantRadius, pantCyl, 8, 16),
        pantsMat
      );
      pant.position.y = -legLen * 0.4;
      pivot.add(pant);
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
    // マント留め金具（左右ツインクラスプ）
    const claspMat = makeMat('#f8fafc', { metalness: 0.78, roughness: 0.22 });
    for (const side of [-1, 1] as const) {
      const clasp = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 10, 8),
        claspMat
      );
      clasp.scale.set(1.1, 0.85, 0.65);
      clasp.position.set(side * torsoW * 0.34, 0.01, 0.03);
      capePivot.add(clasp);
    }
    bodyGroup.add(capePivot);
  } else if (a.accessory === 'backpack') {
    const gearMat = makeMat('#334155', { roughness: 0.42, metalness: 0.45 });
    const pack = new THREE.Mesh(
      new RoundedBoxGeometry(torsoW * 0.74, torsoH * 0.74, 0.28, 4, 0.08),
      pantsMat
    );
    pack.position.set(0, torsoCenterY, -torsoD * 0.5 - 0.1);
    const topHandle = new THREE.Mesh(
      new THREE.TorusGeometry(torsoW * 0.16, 0.018, 8, 14, Math.PI),
      accentMat
    );
    topHandle.position.set(0, torsoCenterY + torsoH * 0.38, -torsoD * 0.5 - 0.09);
    for (const side of [-1, 1] as const) {
      const packStrap = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, torsoH * 0.68, torsoD * 1.18),
        gearMat
      );
      packStrap.position.set(side * torsoW * 0.28, torsoCenterY + 0.04, -0.02);
      bodyGroup.add(packStrap);
    }
    const thrusterL = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.078, 0.18, 12),
      gearMat
    );
    thrusterL.position.set(-torsoW * 0.22, torsoCenterY - torsoH * 0.26, -torsoD * 0.5 - 0.11);
    const thrusterR = thrusterL.clone();
    thrusterR.position.x = torsoW * 0.22;
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(torsoW * 0.14, 16, 12),
      makeMat(a.accentColor, { emissive: a.accentColor, emissiveIntensity: 1.25 })
    );
    core.scale.set(1, 1, 0.55);
    core.position.set(0, torsoCenterY + 0.04, -torsoD * 0.5 - 0.24);
    bodyGroup.add(pack, topHandle, thrusterL, thrusterR, core);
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

  // 各ピボット配下の同一マテリアルメッシュを結合しドローコールを削減
  mergeDirectMeshesByMaterial(bodyGroup);
  mergeDirectMeshesByMaterial(headPivot);
  mergeDirectMeshesByMaterial(leftArmPivot);
  mergeDirectMeshesByMaterial(rightArmPivot);
  mergeDirectMeshesByMaterial(leftLegPivot);
  mergeDirectMeshesByMaterial(rightLegPivot);
  if (capePivot) mergeDirectMeshesByMaterial(capePivot);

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
  modeOverride: CharacterAnimPreviewMode = 'auto',
  pose?: CharacterActionPose
): void {
  // 副軸を毎フレーム初期化し、aim / glide から通常アニメへ戻った際の残留回転を防ぐ
  rig.bodyGroup.rotation.y = 0;
  rig.bodyGroup.rotation.z = 0;
  rig.headPivot.rotation.y = 0;
  rig.headPivot.rotation.z = 0;
  rig.leftArmPivot.rotation.y = 0;
  rig.leftArmPivot.rotation.z = 0;
  rig.rightArmPivot.rotation.y = 0;
  rig.rightArmPivot.rotation.z = 0;
  rig.leftLegPivot.rotation.y = 0;
  rig.leftLegPivot.rotation.z = 0;
  rig.rightLegPivot.rotation.y = 0;
  rig.rightLegPivot.rotation.z = 0;

  if (pose?.upperBody === 'glide') {
    const sway = Math.sin(time * 2.6) * 0.08;
    const kick = Math.sin(time * 4.2) * 0.09;
    rig.leftArmPivot.rotation.set(-2.68, 0, -0.16);
    rig.rightArmPivot.rotation.set(-2.68, 0, 0.16);
    rig.leftLegPivot.rotation.set(0.36 + kick, 0, -0.05);
    rig.rightLegPivot.rotation.set(0.22 - kick, 0, 0.05);
    rig.bodyGroup.position.y = rig.baseBodyY + Math.sin(time * 3.1) * 0.03;
    rig.bodyGroup.rotation.set(0.28, 0, sway);
    rig.headPivot.rotation.x = -0.18;
    if (rig.capePivot) {
      rig.capePivot.rotation.x = 0.86 + Math.sin(time * 8) * 0.1;
    }
    if (rig.leftWingPivot && rig.rightWingPivot) {
      const flap = Math.sin(time * 12) * 0.35;
      rig.leftWingPivot.rotation.y = 0.3 + flap;
      rig.rightWingPivot.rotation.y = -0.3 - flap;
    }
    if (rig.tailPivot) {
      rig.tailPivot.rotation.y = Math.sin(time * 6) * 0.2;
      rig.tailPivot.rotation.x = -0.18;
    }
    return;
  }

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
    if (rig.tailPivot) {
      rig.tailPivot.rotation.y = Math.sin(time * 10) * 0.25;
      rig.tailPivot.rotation.x = -0.25;
    }
  } else if (mode === 'walk' || mode === 'run') {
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
    rig.bodyGroup.rotation.x = isRun ? 0.15 : 0.04;
    if (!rig.tailPivot) {
      rig.bodyGroup.rotation.y = Math.sin(phase) * (isRun ? 0.08 : 0.035);
      rig.leftArmPivot.rotation.z = -0.05;
      rig.rightArmPivot.rotation.z = 0.05;
    }
    rig.headPivot.rotation.x = isRun ? -0.08 : 0;
    if (rig.capePivot) {
      rig.capePivot.rotation.x = (isRun ? 0.62 : 0.34) + Math.sin(phase * 1.4) * 0.09;
    }
    if (rig.leftWingPivot && rig.rightWingPivot) {
      const flap = Math.sin(time * (isRun ? 14 : 9)) * 0.28;
      rig.leftWingPivot.rotation.y = 0.25 + flap;
      rig.rightWingPivot.rotation.y = -0.25 - flap;
    }
    if (rig.tailPivot) {
      rig.tailPivot.rotation.y = Math.sin(phase) * (isRun ? 0.38 : 0.26);
      rig.tailPivot.rotation.x = isRun ? 0.1 : 0;
    }
  } else {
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
    if (rig.tailPivot) {
      rig.tailPivot.rotation.y = Math.sin(time * 2.2) * 0.18;
      rig.tailPivot.rotation.x = 0;
    }
  }

  // 上半身のみエイムポーズを上書きし、脚の移動アニメは維持する
  if (pose?.upperBody === 'aim') {
    const pitch = Math.max(-0.9, Math.min(0.9, pose.aimPitch ?? 0));
    const kick = Math.max(0, Math.min(1, pose.recoil ?? 0));
    // 肩越しTPSでカメラ側（+X world = hero local -X）の leftArmPivot で銃を構え、rightArmPivot で前方を支える
    rig.leftArmPivot.rotation.set(-1.46 - pitch + kick * 0.26, 0.08, -0.04);
    rig.rightArmPivot.rotation.set(-1.34 - pitch + kick * 0.2, -0.48, 0.08);
    rig.headPivot.rotation.x = -pitch * 0.55;
    rig.headPivot.rotation.y = -0.04;
  }
}

export function disposeCharacterRig(rig: CharacterRig): void {
  for (const tex of rig.textures) {
    tex.dispose();
  }
  rig.textures.length = 0;
}
