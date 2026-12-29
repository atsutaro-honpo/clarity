import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { applyCelShadingToRig, buildAnimeCharacterRig } from './AnimeCharacterBuilder';

export type CharacterFaceStyle =
  | 'smile'
  | 'determined'
  | 'cute'
  | 'anime_sparkle'
  | 'anime_pout'
  | 'surprised'
  | 'angry'
  | 'sad'
  | 'visor'
  | 'cyclops'
  | 'cat'
  | 'skull';

export type CharacterHatStyle =
  | 'none'
  | 'halo'
  | 'cap'
  | 'back_cap'
  | 'helmet'
  | 'crown'
  | 'ears'
  | 'antenna'
  | 'wizard'
  | 'hero_cap';

export type CharacterAccessoryStyle =
  | 'none'
  | 'cape'
  | 'hero_cape_sword'
  | 'royal_scarf'
  | 'backpack'
  | 'sword'
  | 'sword_shield'
  | 'wings';

export type CharacterAnimPreviewMode = 'auto' | 'idle' | 'walk' | 'run' | 'jump';

export interface CharacterActionPose {
  upperBody?: 'none' | 'aim' | 'glide';
  aimPitch?: number;
  recoil?: number;
}

export type CharacterProportions = 'blocky' | 'heroic' | 'chibi' | 'anime' | 'beast' | 'animal';

export interface CharacterAppearance {
  presetId?: string;
  proportions?: CharacterProportions;
  celShading?: boolean;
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
  capeLowerPivot?: THREE.Group;
  leftWingPivot?: THREE.Group;
  rightWingPivot?: THREE.Group;
  tailPivot?: THREE.Group;
  baseBodyY: number;
  textures: THREE.Texture[];
}

export const DEFAULT_CHARACTER_APPEARANCE: CharacterAppearance = {
  presetId: 'hero',
  proportions: 'blocky',
  celShading: true,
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

const RAW_CHARACTER_PRESETS: readonly CharacterPreset[] = [
  {
    id: 'hero',
    label: '冒険ヒーロー',
    emoji: '🦸',
    description: 'キャップ＋マントの王道アクション主人公',
    appearance: { ...DEFAULT_CHARACTER_APPEARANCE },
  },
  {
    id: 'odyssey_plumber',
    label: '3頭身冒険家',
    emoji: '🎩',
    description: '赤い帽子・オーバーオール・白手袋・口ひげの3頭身アクション主人公',
    appearance: {
      presetId: 'odyssey_plumber',
      proportions: 'chibi',
      skinColor: '#fed7aa',
      shirtColor: '#dc2626',
      pantsColor: '#1d4ed8',
      shoeColor: '#78350f',
      accentColor: '#facc15',
      hairColor: '#451a03',
      eyeColor: '#0284c7',
      faceStyle: 'smile',
      hatStyle: 'cap',
      accessory: 'none',
      headScale: 1.0,
      bodyWidth: 1.04,
      limbLength: 0.96,
    },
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
    id: 'time_hero',
    label: '時の勇者（3頭身）',
    emoji: '🧝',
    description: '緑のとんがり帽子・赤い渦紋章のデクの盾・半袖チュニックの可愛い3頭身子ども勇者',
    appearance: {
      presetId: 'time_hero',
      proportions: 'chibi',
      skinColor: '#fde2c4',
      shirtColor: '#2d6a2e',
      pantsColor: '#f5f0e1',
      shoeColor: '#5c3317',
      accentColor: '#facc15',
      hairColor: '#eab308',
      eyeColor: '#2563eb',
      faceStyle: 'cute',
      hatStyle: 'hero_cap',
      accessory: 'sword_shield',
      headScale: 1.06,
      bodyWidth: 0.96,
      limbLength: 0.98,
    },
  },
  {
    id: 'deku_goblin',
    label: '森のデクゴブリン（3頭身）',
    emoji: '👺',
    description: '葉っぱの冠・長い尖り耳・光る琥珀色の瞳と木の棍棒を持つ3頭身の森モンスター',
    appearance: {
      presetId: 'deku_goblin',
      proportions: 'chibi',
      skinColor: '#65a30d',
      shirtColor: '#4d7c0f',
      pantsColor: '#78350f',
      shoeColor: '#451a03',
      accentColor: '#f59e0b',
      hairColor: '#15803d',
      eyeColor: '#f59e0b',
      faceStyle: 'determined',
      hatStyle: 'ears',
      accessory: 'sword',
      headScale: 1.06,
      bodyWidth: 1.04,
      limbLength: 0.95,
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
  {
    id: 'anime_guide',
    label: '星屑の案内人',
    emoji: '✨',
    description: 'セル陰影・輪郭線・星空マント・浮遊ヘイローのアニメ調キャラクター',
    appearance: {
      presetId: 'anime_guide',
      proportions: 'anime',
      celShading: true,
      skinColor: '#ffe4d4',
      shirtColor: '#f8fafc',
      pantsColor: '#e2e8f0',
      shoeColor: '#f8fafc',
      accentColor: '#e2a46f',
      hairColor: '#f1f5f9',
      eyeColor: '#3b4378',
      faceStyle: 'anime_sparkle',
      hatStyle: 'halo',
      accessory: 'cape',
      headScale: 1.0,
      bodyWidth: 1.0,
      limbLength: 1.0,
    },
  },
  {
    id: 'anime_pout_fairy',
    label: 'ジト目ナビ',
    emoji: '😒',
    description: 'むすっとしたジト目表情とふわっと広がる毛束のアニメ調キャラ',
    appearance: {
      presetId: 'anime_pout_fairy',
      proportions: 'anime',
      celShading: true,
      skinColor: '#ffe3d5',
      shirtColor: '#f8fafc',
      pantsColor: '#dde4f2',
      shoeColor: '#f1f5f9',
      accentColor: '#d99668',
      hairColor: '#ececf6',
      eyeColor: '#4c3a75',
      faceStyle: 'anime_pout',
      hatStyle: 'none',
      accessory: 'cape',
      headScale: 1.02,
      bodyWidth: 0.98,
      limbLength: 1.0,
    },
  },
  {
    id: 'anime_knight',
    label: 'アニメ剣士',
    emoji: '🌟',
    description: 'トゥーン輪郭線と鮮やかな瞳・剣＆盾を備えたアニメ調バトル主人公',
    appearance: {
      presetId: 'anime_knight',
      proportions: 'anime',
      celShading: true,
      skinColor: '#ffdfc9',
      shirtColor: '#2563eb',
      pantsColor: '#1e293b',
      shoeColor: '#475569',
      accentColor: '#f59e0b',
      hairColor: '#38bdf8',
      eyeColor: '#d97706',
      faceStyle: 'determined',
      hatStyle: 'none',
      accessory: 'sword_shield',
      headScale: 0.98,
      bodyWidth: 1.02,
      limbLength: 1.04,
    },
  },
];

export const CHARACTER_PRESETS: readonly CharacterPreset[] = RAW_CHARACTER_PRESETS.map((preset) => ({
  ...preset,
  appearance: {
    ...preset.appearance,
    celShading: preset.appearance.celShading ?? true,
  },
}));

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
      : input?.proportions === 'chibi'
        ? 'chibi'
        : input?.proportions === 'anime'
          ? 'anime'
          : input?.proportions === 'beast'
            ? 'beast'
            : input?.proportions === 'animal'
              ? 'animal'
              : 'blocky';
  const celShading = typeof input?.celShading === 'boolean' ? input.celShading : true;
  return {
    presetId: input?.presetId ?? base.presetId,
    proportions,
    celShading,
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
  const faces: CharacterFaceStyle[] = ['smile', 'determined', 'cute', 'anime_sparkle', 'anime_pout', 'surprised', 'angry', 'sad', 'visor', 'cyclops', 'cat'];
  const hats: CharacterHatStyle[] = ['none', 'halo', 'cap', 'helmet', 'crown', 'ears', 'antenna', 'wizard'];
  const accs: CharacterAccessoryStyle[] = ['none', 'cape', 'hero_cape_sword', 'royal_scarf', 'backpack', 'sword', 'wings'];
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
  const r = Math.random();
  const proportions: CharacterProportions = r < 0.4 ? 'anime' : r < 0.7 ? 'heroic' : 'blocky';

  return normalizeCharacterAppearance({
    presetId: 'custom',
    proportions,
    celShading: true,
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
    a.celShading ? 'toon' : 'pbr',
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
    // アニメ調の艶やかな両目（翼状上まつ毛・グラデーション虹彩・三日月ハイライト・星空キャッチライト）
    const isPout = appearance.faceStyle === 'anime_pout';
    const eyeCenters = [76, 180] as const;
    for (const cx of eyeCenters) {
      const side = cx < 128 ? -1 : 1;
      const ix = cx - side * 4;
      const eyeH = isPout ? 22 : 33;
      const eyeY = isPout ? 123 : 118;

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(cx, eyeY, 30, eyeH, 0, 0, Math.PI * 2);
      ctx.fill();

      // 虹彩グラデーション（上部ディープ・下部ブライト）
      const irisGrad = ctx.createLinearGradient(ix, eyeY - eyeH, ix, eyeY + eyeH);
      irisGrad.addColorStop(0, '#0f172a');
      irisGrad.addColorStop(0.32, appearance.eyeColor);
      irisGrad.addColorStop(0.85, appearance.eyeColor);
      irisGrad.addColorStop(1, '#e0e7ff');
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.ellipse(ix, eyeY + 1, 21, isPout ? 18 : 25, 0, 0, Math.PI * 2);
      ctx.fill();

      // 虹彩上部の深い陰影
      ctx.fillStyle = 'rgba(15,23,42,0.34)';
      ctx.beginPath();
      ctx.ellipse(ix, eyeY - (isPout ? 4 : 7), 18, 12, 0, Math.PI, Math.PI * 2);
      ctx.fill();

      // 虹彩下部の発光三日月ハイライト
      ctx.fillStyle = 'rgba(224,242,254,0.62)';
      ctx.beginPath();
      ctx.ellipse(ix, eyeY + (isPout ? 10 : 15), 13, 5.5, 0, 0, Math.PI);
      ctx.fill();

      // 瞳孔
      ctx.fillStyle = 'rgba(15,23,42,0.78)';
      ctx.beginPath();
      ctx.arc(ix, eyeY + 1, isPout ? 7.5 : 9.5, 0, Math.PI * 2);
      ctx.fill();

      // アニメ調デュアルキャッチライト＋極小スターダスト
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - 7, eyeY - (isPout ? 5 : 10), 7.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + 10, eyeY + (isPout ? 7 : 12), 4.0, 0, Math.PI * 2);
      ctx.fill();

      // 翼状に跳ねるアニメ調上まつ毛
      ctx.strokeStyle = '#1e1629';
      ctx.lineWidth = isPout ? 8.5 : 7.5;
      ctx.beginPath();
      if (isPout) {
        ctx.moveTo(cx + side * 34, eyeY - 12);
        ctx.quadraticCurveTo(cx, eyeY - 16, cx - side * 28, eyeY - 9);
      } else {
        ctx.moveTo(cx + side * 35, eyeY - 10);
        ctx.quadraticCurveTo(cx + side * 12, eyeY - 34, cx - side * 27, eyeY - 16);
      }
      ctx.stroke();

      // 二重まぶたライン
      ctx.strokeStyle = 'rgba(71,52,82,0.45)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx + side * 24, eyeY - (isPout ? 21 : 33));
      ctx.quadraticCurveTo(cx, eyeY - (isPout ? 25 : 40), cx - side * 20, eyeY - (isPout ? 20 : 30));
      ctx.stroke();
    }

    // cat以外の繊細なアニメ鼻点
    if (appearance.faceStyle !== 'cat') {
      ctx.fillStyle = 'rgba(138,75,56,0.34)';
      ctx.beginPath();
      ctx.ellipse(128, 152, 4.2, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (appearance.faceStyle === 'anime_pout') {
      // むすっとしたジト目眉＆ふんわりチーク＆小さなへの字口
      ctx.fillStyle = 'rgba(251,113,133,0.42)';
      ctx.beginPath();
      ctx.ellipse(48, 154, 21, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(208, 154, 21, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#3b2c44';
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(44, 84);
      ctx.quadraticCurveTo(78, 88, 108, 98);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(212, 84);
      ctx.quadraticCurveTo(178, 88, 148, 98);
      ctx.stroke();

      ctx.strokeStyle = '#5a3d4c';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(114, 182);
      ctx.quadraticCurveTo(128, 177, 142, 182);
      ctx.stroke();
    } else if (appearance.faceStyle === 'determined') {
      // きりっとした曲線眉
      ctx.strokeStyle = appearance.hairColor;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(44, 72);
      ctx.quadraticCurveTo(78, 76, 108, 90);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(212, 72);
      ctx.quadraticCurveTo(178, 76, 148, 90);
      ctx.stroke();

      // 頼もしい口
      ctx.strokeStyle = '#261d2e';
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(98, 184);
      ctx.quadraticCurveTo(128, 174, 158, 184);
      ctx.stroke();
    } else if (appearance.faceStyle === 'surprised') {
      // 大きく見開いた強調ハイライト＆驚きの丸口
      ctx.fillStyle = 'rgba(251,113,133,0.3)';
      ctx.beginPath();
      ctx.ellipse(46, 154, 16, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(210, 154, 16, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = appearance.hairColor;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(48, 70);
      ctx.quadraticCurveTo(76, 52, 104, 68);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(208, 70);
      ctx.quadraticCurveTo(180, 52, 152, 68);
      ctx.stroke();

      ctx.fillStyle = '#e11d48';
      ctx.beginPath();
      ctx.ellipse(128, 184, 14, 19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#261d2e';
      ctx.lineWidth = 4.5;
      ctx.stroke();
    } else if (appearance.faceStyle === 'angry') {
      // 鋭く吊り上がった怒り眉＆食いしばり口
      ctx.strokeStyle = appearance.hairColor;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(40, 64);
      ctx.lineTo(108, 96);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(216, 64);
      ctx.lineTo(148, 96);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(96, 174);
      ctx.lineTo(160, 174);
      ctx.lineTo(154, 194);
      ctx.lineTo(102, 194);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#261d2e';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(100, 184);
      ctx.lineTo(156, 184);
      ctx.stroke();
    } else if (appearance.faceStyle === 'sad') {
      // 垂れ眉＆潤んだ瞳の雫＋小さな哀しみ口
      ctx.fillStyle = 'rgba(125,211,252,0.75)';
      ctx.beginPath();
      ctx.ellipse(60, 144, 7, 11, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(196, 144, 7, 11, 0.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = appearance.hairColor;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(46, 94);
      ctx.quadraticCurveTo(76, 82, 108, 72);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(210, 94);
      ctx.quadraticCurveTo(180, 82, 148, 72);
      ctx.stroke();

      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(102, 190);
      ctx.quadraticCurveTo(128, 174, 154, 190);
      ctx.stroke();
    } else if (appearance.faceStyle === 'cute' || appearance.faceStyle === 'anime_sparkle') {
      // ふんわりアニメチーク
      ctx.fillStyle = 'rgba(251,113,133,0.58)';
      ctx.beginPath();
      ctx.ellipse(46, 154, 22, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(210, 154, 22, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      // にっこり丸い口
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(128, 175, 17, 0, Math.PI, false);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#261d2e';
      ctx.lineWidth = 4.5;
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

function buildChibiMarioRig(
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

  // Exact 3-head-tall ratio: head ~0.62, torso ~0.54, legs+boots ~0.56 (total ~1.72m pre-scale)
  const hs = a.headScale;
  const bw = a.bodyWidth;
  const ll = a.limbLength;

  const legLen = 0.56 * ll;
  const torsoH = 0.54;
  const torsoW = 0.52 * bw;
  const torsoD = 0.44 * bw;
  const headRadius = 0.31 * hs;
  const headSize = headRadius * 2;
  const armLen = 0.46 * ll;
  const hipY = legLen;

  // Varied PBR materials for crisp readability (matte fabric vs glossy buttons/boots)
  const skinMat = makeMat(a.skinColor, { roughness: 0.52, metalness: 0.02 });
  const shirtMat = makeMat(a.shirtColor, { roughness: 0.58, metalness: 0.05 });
  const denimMat = makeMat(a.pantsColor, { roughness: 0.82, metalness: 0.04 });
  const gloveMat = makeMat('#f8fafc', { roughness: 0.42, metalness: 0.04 });
  const bootMat = makeMat(a.shoeColor, { roughness: 0.36, metalness: 0.1 });
  const soleMat = makeMat('#1e293b', { roughness: 0.85, metalness: 0.05 });
  const buttonMat = makeMat(a.accentColor, {
    emissive: a.accentColor,
    emissiveIntensity: 0.25,
    roughness: 0.22,
    metalness: 0.65,
  });
  const hairMat = makeMat(a.hairColor, { roughness: 0.72, metalness: 0.05 });
  const badgeWhiteMat = makeMat('#ffffff', { roughness: 0.32, metalness: 0.04 });

  // ==================== 1. PLUMP TORSO & DENIM OVERALLS ====================
  // Red inner shirt upper chest/shoulders
  const upperShirt = new THREE.Mesh(
    new THREE.SphereGeometry(torsoW * 0.52, 20, 16),
    shirtMat
  );
  upperShirt.scale.set(1.0, 0.92, torsoD / Math.max(0.01, torsoW));
  upperShirt.position.set(0, hipY + torsoH * 0.64, 0);
  bodyGroup.add(upperShirt);

  // Plump rounded blue overalls belly & pelvis
  const belly = new THREE.Mesh(
    new THREE.SphereGeometry(torsoW * 0.55, 22, 16),
    denimMat
  );
  belly.scale.set(1.02, 0.78, (torsoD * 1.12) / Math.max(0.01, torsoW));
  belly.position.set(0, hipY + torsoH * 0.3, 0.02);
  bodyGroup.add(belly);

  // Front overall bib
  const frontBib = new THREE.Mesh(
    new RoundedBoxGeometry(torsoW * 0.66, torsoH * 0.52, 0.1, 3, 0.04),
    denimMat
  );
  frontBib.position.set(0, hipY + torsoH * 0.58, torsoD * 0.46);
  bodyGroup.add(frontBib);

  // Back overall bib (clearly visible from behind-the-back camera!)
  const backBib = new THREE.Mesh(
    new RoundedBoxGeometry(torsoW * 0.68, torsoH * 0.48, 0.1, 3, 0.04),
    denimMat
  );
  backBib.position.set(0, hipY + torsoH * 0.54, -torsoD * 0.44);
  bodyGroup.add(backBib);

  // Shoulder overall straps & iconic golden overall buttons
  for (const side of [-1, 1] as const) {
    const strap = new THREE.Mesh(
      new THREE.TorusGeometry(torsoD * 0.46, 0.045, 8, 18, Math.PI * 1.05),
      denimMat
    );
    strap.rotation.y = Math.PI * 0.5;
    strap.rotation.z = -0.05;
    strap.position.set(side * torsoW * 0.24, hipY + torsoH * 0.64, 0);
    bodyGroup.add(strap);

    const btn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.036, 16),
      buttonMat
    );
    btn.rotation.x = Math.PI * 0.5;
    btn.position.set(side * torsoW * 0.23, hipY + torsoH * 0.66, torsoD * 0.53);
    bodyGroup.add(btn);
  }

  // ==================== 2. BIG 3-HEAD-TALL EXPRESSIVE HEAD ====================
  const neckY = hipY + torsoH * 0.96;
  const headPivot = new THREE.Group();
  headPivot.rotation.order = 'YXZ';
  headPivot.position.set(0, neckY, 0);
  bodyGroup.add(headPivot);

  const headCenterY = headRadius * 0.96;

  // Rounded cheerful head sphere
  const headGeo = new THREE.SphereGeometry(headRadius, 26, 20);
  headGeo.scale(1.03, 0.98, 1.02);
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.position.y = headCenterY;
  headPivot.add(headMesh);

  // Ears
  for (const side of [-1, 1] as const) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(headRadius * 0.24, 12, 10), skinMat);
    ear.scale.set(0.55, 0.95, 0.8);
    ear.position.set(side * headRadius * 0.98, headCenterY - headRadius * 0.04, 0);
    headPivot.add(ear);
  }

  // Cheerful cartoon eyes texture patch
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
      headRadius * 1.035,
      20,
      16,
      Math.PI * 0.24,
      Math.PI * 0.52,
      Math.PI * 0.2,
      Math.PI * 0.46
    );
    facePatchGeo.scale(1.03, 0.98, 1.02);
    const facePatch = new THREE.Mesh(facePatchGeo, faceMat);
    facePatch.position.y = headCenterY + headRadius * 0.06;
    facePatch.castShadow = false;
    headPivot.add(facePatch);
  }

  // Prominent bulbous cartoon nose!
  const nose = new THREE.Mesh(new THREE.SphereGeometry(headRadius * 0.27, 16, 12), skinMat);
  nose.scale.set(1.18, 0.92, 1.05);
  nose.position.set(0, headCenterY - headRadius * 0.06, headRadius * 1.02);
  headPivot.add(nose);

  // Iconic sculpted 3D wavy mustache underneath the nose!
  const mustacheLobes: ReadonlyArray<[number, number, number, number]> = [
    [-0.42, -0.26, 0.88, 0.14],
    [-0.22, -0.29, 0.98, 0.16],
    [-0.07, -0.27, 1.02, 0.15],
    [0.07, -0.27, 1.02, 0.15],
    [0.22, -0.29, 0.98, 0.16],
    [0.42, -0.26, 0.88, 0.14],
  ];
  for (const [mx, my, mz, mr] of mustacheLobes) {
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(headRadius * mr, 10, 8), hairMat);
    lobe.scale.set(1.15, 0.86, 0.82);
    lobe.position.set(mx * headRadius, headCenterY + my * headRadius, mz * headRadius);
    headPivot.add(lobe);
  }

  // Fluffy back hair & sideburns (iconic view from behind-the-back camera!)
  const backHair = new THREE.Mesh(
    new THREE.SphereGeometry(headRadius * 1.01, 20, 14, Math.PI, Math.PI, Math.PI * 0.28, Math.PI * 0.56),
    hairMat
  );
  backHair.scale.set(1.04, 0.95, 1.06);
  backHair.position.set(0, headCenterY - headRadius * 0.06, -headRadius * 0.06);
  headPivot.add(backHair);

  // Scalloped nape hair puffs visible right below the red cap
  for (const hx of [-0.55, -0.2, 0.2, 0.55]) {
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(headRadius * 0.21, 10, 8), hairMat);
    tuft.position.set(
      hx * headRadius,
      headCenterY - headRadius * 0.42,
      -headRadius * (0.86 - Math.abs(hx) * 0.25)
    );
    headPivot.add(tuft);
  }
  for (const side of [-1, 1] as const) {
    const sideburn = new THREE.Mesh(
      new THREE.CapsuleGeometry(headRadius * 0.13, headRadius * 0.26, 4, 8),
      hairMat
    );
    sideburn.position.set(side * headRadius * 0.9, headCenterY + headRadius * 0.04, headRadius * 0.34);
    headPivot.add(sideburn);
  }

  // Iconic Puffy Red Plumber Cap (or user-selected hat!)
  if (a.hatStyle === 'cap' || a.hatStyle === 'back_cap') {
    const isBack = a.hatStyle === 'back_cap';
    const capDome = new THREE.Mesh(
      new THREE.SphereGeometry(headRadius * 1.18, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58),
      shirtMat
    );
    capDome.scale.set(1.08, 0.86, 1.12);
    capDome.position.set(0, headCenterY + headRadius * 0.24, isBack ? -0.02 : 0.01);
    headPivot.add(capDome);

    // Puffy front crown bulge
    const capCrown = new THREE.Mesh(new THREE.SphereGeometry(headRadius * 0.72, 18, 12), shirtMat);
    capCrown.scale.set(1.18, 0.85, 0.85);
    capCrown.position.set(0, headCenterY + headRadius * 0.62, isBack ? -headRadius * 0.32 : headRadius * 0.32);
    headPivot.add(capCrown);

    // Curved visor brim
    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(headRadius * 0.88, headRadius * 0.95, 0.06, 24),
      shirtMat
    );
    brim.scale.set(1.05, 1.0, 0.78);
    brim.position.set(0, headCenterY + headRadius * 0.34, isBack ? -headRadius * 0.76 : headRadius * 0.76);
    brim.rotation.x = isBack ? -0.1 : 0.1;
    headPivot.add(brim);

    // White circular front emblem badge + red emblem dot
    const badge = new THREE.Mesh(
      new THREE.CylinderGeometry(headRadius * 0.26, headRadius * 0.26, 0.035, 18),
      badgeWhiteMat
    );
    badge.rotation.x = Math.PI * 0.5;
    badge.position.set(
      0,
      headCenterY + headRadius * 0.68,
      isBack ? -headRadius * 0.93 : headRadius * 0.93
    );
    headPivot.add(badge);

    const badgeDot = new THREE.Mesh(
      new THREE.CylinderGeometry(headRadius * 0.12, headRadius * 0.12, 0.042, 12),
      shirtMat
    );
    badgeDot.rotation.x = Math.PI * 0.5;
    badgeDot.position.copy(badge.position);
    headPivot.add(badgeDot);
  } else if (a.hatStyle === 'crown') {
    const crownBand = new THREE.Mesh(
      new THREE.CylinderGeometry(headRadius * 0.64, headRadius * 0.58, headRadius * 0.36, 12),
      buttonMat
    );
    crownBand.position.set(0, headCenterY + headRadius * 1.05, 0);
    headPivot.add(crownBand);
  } else if (a.hatStyle === 'wizard') {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(headRadius * 0.92, headRadius * 1.6, 16), shirtMat);
    cone.position.set(0, headCenterY + headRadius * 1.5, 0);
    headPivot.add(cone);
  }

  // ==================== 3. CHUBBY ARMS + PUFFY WHITE GLOVES ====================
  const makeChibiArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * (torsoW * 0.54 + 0.04), hipY + torsoH * 0.78, 0);

    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), shirtMat);
    pivot.add(shoulder);

    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, armLen * 0.52, 6, 12), shirtMat);
    sleeve.position.set(side * 0.03, -armLen * 0.36, 0);
    sleeve.rotation.z = side * 0.14;
    pivot.add(sleeve);

    // Puffy white glove wrist cuff
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.034, 8, 16), gloveMat);
    cuff.rotation.x = Math.PI * 0.5;
    cuff.position.set(side * 0.06, -armLen * 0.68, 0.01);
    pivot.add(cuff);

    // Oversized puffy white cartoon glove hand!
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), gloveMat);
    glove.scale.set(1.05, 1.0, 1.12);
    glove.position.set(side * 0.06, -armLen * 0.86, 0.03);
    pivot.add(glove);

    const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), gloveMat);
    thumb.position.set(side * -0.04, -armLen * 0.82, 0.12);
    pivot.add(thumb);

    bodyGroup.add(pivot);
    return pivot;
  };

  const leftArmPivot = makeChibiArm(-1);
  const rightArmPivot = makeChibiArm(1);

  // ==================== 4. STURDY LEGS + CHUNKY BROWN BOOTS ====================
  const makeChibiLeg = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * torsoW * 0.25, hipY + 0.04, 0);

    // Short denim pant leg
    const pantLeg = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.115, legLen * 0.36, 6, 12),
      denimMat
    );
    pantLeg.position.set(0, -legLen * 0.34, 0);
    pivot.add(pantLeg);

    // Chunky rounded brown leather boot!
    const bootUpper = new THREE.Mesh(
      new THREE.SphereGeometry(0.145, 14, 12),
      bootMat
    );
    bootUpper.scale.set(1.0, 0.88, 1.38);
    bootUpper.position.set(0, -legLen * 0.82, 0.08);
    pivot.add(bootUpper);

    const bootToe = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 12, 10),
      bootMat
    );
    bootToe.scale.set(1.02, 0.78, 1.05);
    bootToe.position.set(0, -legLen * 0.84, 0.2);
    pivot.add(bootToe);

    // Dark boot sole
    const sole = new THREE.Mesh(
      new RoundedBoxGeometry(0.28, 0.065, 0.42, 2, 0.02),
      soleMat
    );
    sole.position.set(0, -legLen * 0.96, 0.11);
    pivot.add(sole);

    bodyGroup.add(pivot);
    return pivot;
  };

  const leftLegPivot = makeChibiLeg(-1);
  const rightLegPivot = makeChibiLeg(1);

  // Optional cape if customized in Character Studio
  let capePivot: THREE.Group | undefined;
  if (a.accessory === 'cape') {
    capePivot = new THREE.Group();
    capePivot.position.set(0, hipY + torsoH * 0.86, -torsoD * 0.48);
    const cape = new THREE.Mesh(
      new RoundedBoxGeometry(torsoW * 0.9, torsoH * 1.1, 0.05, 2, 0.02),
      buttonMat
    );
    cape.position.set(0, -torsoH * 0.52, -0.04);
    capePivot.add(cape);
    bodyGroup.add(capePivot);
  }

  // Fit total height cleanly to targetHeight with boot soles flush at -targetHeight / 2
  const rawHeight = legLen + torsoH + headSize * 1.08;
  const scale = Math.max(0.25, targetHeight) / Math.max(0.5, rawHeight);
  bodyGroup.scale.setScalar(scale);
  const baseBodyY = -targetHeight * 0.5;
  bodyGroup.position.y = baseBodyY;

  mergeDirectMeshesByMaterial(bodyGroup);
  mergeDirectMeshesByMaterial(headPivot);
  mergeDirectMeshesByMaterial(leftArmPivot);
  mergeDirectMeshesByMaterial(rightArmPivot);
  mergeDirectMeshesByMaterial(leftLegPivot);
  mergeDirectMeshesByMaterial(rightLegPivot);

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
    baseBodyY,
    textures,
  };
}

function createDekuShieldTexture(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Warm sculpted Deku tree-bark wood surface
  const bg = ctx.createRadialGradient(128, 120, 18, 128, 128, 128);
  bg.addColorStop(0, '#a47548');
  bg.addColorStop(0.65, '#7c5029');
  bg.addColorStop(1, '#4c2d14');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Organic wood grain rings
  ctx.strokeStyle = 'rgba(42, 20, 8, 0.34)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 8; i++) {
    ctx.beginPath();
    ctx.ellipse(128, 128, 22 + i * 14, 28 + i * 16, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Iconic crimson Kokiri spiral crest painted in the center (matches reference photos!)
  ctx.strokeStyle = '#b91c1c';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let t = 0; t <= 16.5; t += 0.15) {
    const r = 6 + t * 3.8;
    const x = 128 + Math.cos(t * 0.95) * r;
    const y = 126 + Math.sin(t * 0.95) * r * 1.08;
    if (t === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Inner bright crimson highlight along the swirl
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 6;
  ctx.beginPath();
  for (let t = 0; t <= 15.0; t += 0.15) {
    const r = 6 + t * 3.6;
    const x = 128 + Math.cos(t * 0.95) * r;
    const y = 126 + Math.sin(t * 0.95) * r * 1.08;
    if (t === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Three golden Kokiri emblem dots around the crest
  ctx.fillStyle = '#facc15';
  for (const [dx, dy] of [
    [128, 52],
    [76, 184],
    [180, 184],
  ] as const) {
    ctx.beginPath();
    ctx.arc(dx, dy, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 夢をみる島・知恵のかりもの×時のオカリナ子どもリンク風 3頭身勇者リグ
 * - 丸みのある可愛い3頭身プロポーション（半袖深緑チュニック・革ベルト＆ポーチ・折り返しブーツ）
 * - 背中へ垂れる長い緑のとんがり帽子＋赤い渦紋章入り木製「デクの盾」＋右手に剣
 */
function buildChibiHeroOfTimeRig(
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

  const hs = a.headScale;
  const bw = a.bodyWidth;
  const ll = a.limbLength;

  // Authentic 3-head-tall diorama ratio: head ~0.62, torso+tunic ~0.52, legs+boots ~0.54
  const legLen = 0.54 * ll;
  const torsoH = 0.52;
  const torsoW = 0.48 * bw;
  const torsoD = 0.38 * bw;
  const headRadius = 0.31 * hs;
  const headSize = headRadius * 2;
  const armLen = 0.44 * ll;
  const hipY = legLen;

  const skinMat = makeMat(a.skinColor, { roughness: 0.48, metalness: 0.02 });
  const tunicMat = makeMat(a.shirtColor || '#2d6a2e', { roughness: 0.72, metalness: 0.04 });
  const tunicDarkMat = makeMat('#1f4e22', { roughness: 0.78, metalness: 0.03 });
  const underMat = makeMat(a.pantsColor || '#f5f0e1', { roughness: 0.76, metalness: 0.02 });
  const leatherMat = makeMat(a.shoeColor || '#5c3317', { roughness: 0.52, metalness: 0.08 });
  const bootCuffMat = makeMat('#7c4a24', { roughness: 0.64, metalness: 0.06 });
  const goldMat = makeMat(a.accentColor || '#facc15', {
    emissive: '#b45309',
    emissiveIntensity: 0.25,
    roughness: 0.22,
    metalness: 0.82,
  });
  const hairMat = makeMat(a.hairColor || '#eab308', { roughness: 0.54, metalness: 0.04 });

  // ==================== 1. CUTE BELL-FLARED MEDIEVAL TUNIC, LEATHER BELT & POUCH ====================
  const upperTorso = new THREE.Mesh(
    new THREE.CylinderGeometry(torsoW * 0.44, torsoW * 0.52, torsoH * 0.72, 18),
    tunicMat
  );
  upperTorso.scale.set(1.0, 1.0, torsoD / Math.max(0.1, torsoW));
  upperTorso.position.set(0, hipY + torsoH * 0.58, 0);

  // Cute flared emerald tunic skirt covering hips
  const tunicSkirt = new THREE.Mesh(
    new THREE.CylinderGeometry(torsoW * 0.5, torsoW * 0.74, torsoH * 0.56, 20),
    tunicMat
  );
  tunicSkirt.scale.set(1.02, 1.0, (torsoD / Math.max(0.1, torsoW)) * 1.12);
  tunicSkirt.position.set(0, hipY + torsoH * 0.14, 0);

  // Cream neckline collar peeking cleanly at top of tunic
  const collar = new THREE.Mesh(new THREE.TorusGeometry(torsoW * 0.26, 0.045, 8, 16), underMat);
  collar.rotation.x = Math.PI * 0.5;
  collar.position.set(0, hipY + torsoH * 0.94, 0.01);

  // Wide brown leather belt + shiny gold square buckle + adventurer side pouch!
  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(torsoW * 0.54, torsoW * 0.56, 0.11, 20),
    leatherMat
  );
  belt.scale.set(1.02, 1.0, (torsoD / Math.max(0.1, torsoW)) * 1.12);
  belt.position.set(0, hipY + torsoH * 0.34, 0);
  const buckle = new THREE.Mesh(new RoundedBoxGeometry(0.13, 0.11, 0.05, 2, 0.015), goldMat);
  buckle.position.set(0, hipY + torsoH * 0.34, torsoD * 0.58);
  const pouch = new THREE.Mesh(new RoundedBoxGeometry(0.13, 0.14, 0.09, 2, 0.025), bootCuffMat);
  pouch.position.set(torsoW * 0.52, hipY + torsoH * 0.26, 0.04);

  // Diagonal brown leather shoulder strap across chest
  const chestStrap = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, torsoH * 0.96, torsoD * 1.06),
    leatherMat
  );
  chestStrap.position.set(0, hipY + torsoH * 0.56, 0);
  chestStrap.rotation.z = -0.52;

  bodyGroup.add(upperTorso, tunicSkirt, collar, belt, buckle, pouch, chestStrap);

  // ==================== 2. ICONIC BACK KOKIRI DEKU SHIELD (CRIMSON SWIRL) & SWORD HILT ====================
  const dekuTex = createDekuShieldTexture();
  if (dekuTex) textures.push(dekuTex);
  const dekuFrontMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    ...(dekuTex ? { map: dekuTex } : { color: '#7c5029' }),
    roughness: 0.72,
    metalness: 0.06,
  });
  const dekuBarkRimMat = makeMat('#4c2d14', { roughness: 0.86, metalness: 0.04 });

  const backShieldGroup = new THREE.Group();
  backShieldGroup.position.set(0.02, hipY + torsoH * 0.52, -torsoD * 0.62);
  backShieldGroup.rotation.y = Math.PI; // Faces backward cleanly toward behind-the-back camera!
  backShieldGroup.rotation.z = 0.08;

  const shieldRim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.08, 16), dekuBarkRimMat);
  shieldRim.rotation.x = Math.PI * 0.5;
  shieldRim.scale.set(0.95, 1.15, 1.0);
  const shieldFace = new THREE.Mesh(new THREE.CircleGeometry(0.29, 18), dekuFrontMat);
  shieldFace.scale.set(0.94, 1.14, 1.0);
  shieldFace.position.z = 0.044;
  backShieldGroup.add(shieldRim, shieldFace);
  bodyGroup.add(backShieldGroup);

  // Diagonal sword scabbard peeking out behind shoulder
  const scabbardMat = makeMat('#3b1f0b', { roughness: 0.65, metalness: 0.12 });
  const scabbard = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.66, 0.055, 2, 0.014), scabbardMat);
  scabbard.position.set(-0.08, hipY + torsoH * 0.62, -torsoD * 0.52);
  scabbard.rotation.z = -0.52;
  const scabbardPommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), goldMat);
  scabbardPommel.position.set(-0.24, hipY + torsoH * 0.92, -torsoD * 0.52);
  bodyGroup.add(scabbard, scabbardPommel);

  // ==================== 3. BIG CUTE 3-HEAD-TALL YOUNG LINK HEAD & LONG DROOPING CAP ====================
  const neckY = hipY + torsoH * 0.94;
  const headPivot = new THREE.Group();
  headPivot.rotation.order = 'YXZ';
  headPivot.position.set(0, neckY, 0);
  bodyGroup.add(headPivot);

  const headCenterY = headRadius * 0.96;

  // Soft rounded diorama head sphere
  const headGeo = new THREE.SphereGeometry(headRadius, 26, 20);
  headGeo.scale(1.02, 0.98, 1.0);
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.position.y = headCenterY;
  headPivot.add(headMesh);

  // Glossy expressive cute face patch (big anime/diorama eyes + warm rosy cheeks!)
  const faceTex = createCharacterFaceTexture({ ...a, faceStyle: 'cute' });
  if (faceTex) {
    textures.push(faceTex);
    const faceMat = new THREE.MeshStandardMaterial({
      map: faceTex,
      transparent: true,
      depthWrite: false,
      roughness: 0.35,
      metalness: 0.02,
    });
    const facePatchGeo = new THREE.SphereGeometry(
      headRadius * 1.035,
      20,
      16,
      Math.PI * 0.24,
      Math.PI * 0.52,
      Math.PI * 0.22,
      Math.PI * 0.46
    );
    facePatchGeo.scale(1.02, 0.98, 1.0);
    const facePatch = new THREE.Mesh(facePatchGeo, faceMat);
    facePatch.position.y = headCenterY + headRadius * 0.02;
    facePatch.castShadow = false;
    headPivot.add(facePatch);
  }

  // Cute tiny button nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(headRadius * 0.095, 10, 8), skinMat);
  nose.position.set(0, headCenterY - headRadius * 0.08, headRadius * 0.98);
  headPivot.add(nose);

  // Iconic long drooping Kokiri emerald cap draping down behind head (like Photo 1 & 3!)
  const capDome = new THREE.Mesh(
    new THREE.SphereGeometry(headRadius * 1.1, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58),
    tunicMat
  );
  capDome.position.set(0, headCenterY + headRadius * 0.14, -headRadius * 0.04);
  const capCuff = new THREE.Mesh(
    new THREE.TorusGeometry(headRadius * 1.04, headRadius * 0.12, 10, 24),
    tunicDarkMat
  );
  capCuff.rotation.x = Math.PI * 0.52;
  capCuff.position.set(0, headCenterY + headRadius * 0.24, -headRadius * 0.03);
  const capTailUpper = new THREE.Mesh(
    new THREE.ConeGeometry(headRadius * 0.86, headSize * 1.18, 18),
    tunicMat
  );
  capTailUpper.position.set(0, headCenterY + headRadius * 0.45, -headRadius * 1.04);
  capTailUpper.rotation.x = -Math.PI * 0.72;
  const capTailTip = new THREE.Mesh(
    new THREE.ConeGeometry(headRadius * 0.42, headSize * 0.74, 14),
    tunicMat
  );
  capTailTip.position.set(0, headCenterY - headRadius * 0.22, -headRadius * 1.72);
  capTailTip.rotation.x = -Math.PI * 0.92;
  headPivot.add(capDome, capCuff, capTailUpper, capTailTip);

  // Golden parted swept bangs, sideburns & cute long pointed Hylian elf ears
  for (const side of [-1, 1] as const) {
    const bang = new THREE.Mesh(new THREE.ConeGeometry(headRadius * 0.3, headSize * 0.44, 10), hairMat);
    bang.position.set(side * headRadius * 0.42, headCenterY + headRadius * 0.24, headRadius * 0.86);
    bang.rotation.z = side * 0.46;
    bang.rotation.x = 0.26;
    const sideburn = new THREE.Mesh(
      new THREE.CapsuleGeometry(headRadius * 0.15, headSize * 0.32, 4, 8),
      hairMat
    );
    sideburn.position.set(side * headRadius * 0.88, headCenterY - headRadius * 0.08, headRadius * 0.36);
    sideburn.rotation.z = side * 0.14;
    const elfEar = new THREE.Mesh(new THREE.ConeGeometry(headRadius * 0.15, headSize * 0.46, 10), skinMat);
    elfEar.scale.set(0.65, 1.0, 0.75);
    elfEar.position.set(side * headRadius * 1.16, headCenterY + headRadius * 0.02, -headRadius * 0.02);
    elfEar.rotation.z = side * -1.32;
    elfEar.rotation.y = side * -0.22;
    headPivot.add(bang, sideburn, elfEar);
  }

  // ==================== 4. SHORT-SLEEVED CUTE ARMS + HERO SWORD IN RIGHT HAND ====================
  const shoulderY = hipY + torsoH * 0.78;
  const armOffsetX = torsoW * 0.56;
  const createArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.rotation.order = 'YXZ';
    pivot.position.set(side * armOffsetX, shoulderY, 0);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, armLen * 0.26, 6, 12), tunicMat);
    sleeve.position.y = -armLen * 0.18;
    const bareArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, armLen * 0.44, 6, 12), skinMat);
    bareArm.position.y = -armLen * 0.5;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), skinMat);
    hand.position.y = -armLen * 0.78;
    pivot.add(sleeve, bareArm, hand);
    bodyGroup.add(pivot);
    return pivot;
  };
  const leftArmPivot = createArm(-1);
  const rightArmPivot = createArm(1);

  // Gleaming Kokiri / Hero Sword held cleanly in right hand
  const guardMat = makeMat('#1d4ed8', { metalness: 0.62, roughness: 0.28 });
  const bladeMat = makeMat('#f1f5f9', {
    emissive: '#38bdf8',
    emissiveIntensity: 0.25,
    metalness: 0.88,
    roughness: 0.14,
  });
  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.22, 10), leatherMat);
  hilt.rotation.x = Math.PI * 0.5;
  hilt.position.set(0, -armLen * 0.78, 0.08);
  const guard = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.065, 0.065, 2, 0.02), guardMat);
  guard.position.set(0, -armLen * 0.78, 0.2);
  const guardGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.04, 0), goldMat);
  guardGem.position.set(0, -armLen * 0.78, 0.23);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.022, 0.72), bladeMat);
  blade.position.set(0, -armLen * 0.78, 0.57);
  const bladeTip = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.16, 4), bladeMat);
  bladeTip.rotation.x = Math.PI * 0.5;
  bladeTip.rotation.z = Math.PI * 0.25;
  bladeTip.scale.set(1.0, 1.0, 0.35);
  bladeTip.position.set(0, -armLen * 0.78, 1.01);
  rightArmPivot.add(hilt, guard, guardGem, blade, bladeTip);

  // ==================== 5. CUTE BARE KNEES & CHUNKY CUFFED LEATHER ANKLE BOOTS ====================
  const legOffsetX = torsoW * 0.26;
  const createLeg = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * legOffsetX, hipY, 0);
    const kneeLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, legLen * 0.42, 6, 12), skinMat);
    kneeLeg.position.y = -legLen * 0.32;
    const bootCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.105, 0.12, 14), bootCuffMat);
    bootCuff.position.y = -legLen * 0.62;
    const bootBase = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 10), leatherMat);
    bootBase.scale.set(0.95, 0.78, 1.32);
    bootBase.position.set(0, -legLen + 0.095, 0.04);
    pivot.add(kneeLeg, bootCuff, bootBase);
    bodyGroup.add(pivot);
    return pivot;
  };
  const leftLegPivot = createLeg(-1);
  const rightLegPivot = createLeg(1);

  const rawHeight = legLen + torsoH + headSize * 1.08;
  const scale = Math.max(0.25, targetHeight) / Math.max(0.5, rawHeight);
  bodyGroup.scale.setScalar(scale);
  const baseBodyY = -targetHeight * 0.5;
  bodyGroup.position.y = baseBodyY;

  mergeDirectMeshesByMaterial(bodyGroup);
  mergeDirectMeshesByMaterial(headPivot);
  mergeDirectMeshesByMaterial(leftArmPivot);
  mergeDirectMeshesByMaterial(rightArmPivot);
  mergeDirectMeshesByMaterial(leftLegPivot);
  mergeDirectMeshesByMaterial(rightLegPivot);

  tagMesh(root, entityId, castShadow, receiveShadow);

  return {
    root,
    bodyGroup,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    baseBodyY,
    textures,
  };
}

/**
 * 森のゴブリン・デクナッツ風 3頭身モンスターリグ
 * - ころんとした3頭身シルエット・頭頂部の葉っぱ冠・長い尖り耳・木の実の口吻・光る琥珀色の瞳・木の棍棒
 */
function buildChibiDekuGoblinRig(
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

  const hs = a.headScale;
  const bw = a.bodyWidth;
  const ll = a.limbLength;

  const legLen = 0.48 * ll;
  const torsoH = 0.5;
  const torsoW = 0.52 * bw;
  const torsoD = 0.44 * bw;
  const headRadius = 0.32 * hs;
  const headSize = headRadius * 2;
  const armLen = 0.44 * ll;
  const hipY = legLen;

  const barkSkinMat = makeMat(a.skinColor || '#65a30d', { roughness: 0.72, metalness: 0.04 });
  const woodMaskMat = makeMat('#6b3f1e', { roughness: 0.85, metalness: 0.04 });
  const leafDarkMat = makeMat('#15803d', { roughness: 0.76, metalness: 0.04 });
  const leafBrightMat = makeMat('#4ade80', { roughness: 0.68, metalness: 0.04 });
  const clothMat = makeMat(a.pantsColor || '#78350f', { roughness: 0.82, metalness: 0.04 });
  const eyeGlowMat = makeMat(a.eyeColor || '#f59e0b', {
    emissive: a.eyeColor || '#f59e0b',
    emissiveIntensity: 1.5,
    roughness: 0.15,
  });

  // Plump forest goblin body + mossy leaf skirt + wooden shoulder collar
  const belly = new THREE.Mesh(new THREE.SphereGeometry(torsoW * 0.54, 18, 14), barkSkinMat);
  belly.scale.set(1.0, 0.96, torsoD / Math.max(0.1, torsoW));
  belly.position.set(0, hipY + torsoH * 0.52, 0);
  const leafSkirt = new THREE.Mesh(new THREE.ConeGeometry(torsoW * 0.68, torsoH * 0.48, 8), clothMat);
  leafSkirt.position.set(0, hipY + torsoH * 0.18, 0);
  const leafCollar = new THREE.Mesh(new THREE.CylinderGeometry(torsoW * 0.42, torsoW * 0.58, 0.12, 8), leafDarkMat);
  leafCollar.position.set(0, hipY + torsoH * 0.88, 0);
  bodyGroup.add(belly, leafSkirt, leafCollar);

  // Expressive 3-head-tall Deku / Goblin Head
  const neckY = hipY + torsoH * 0.9;
  const headPivot = new THREE.Group();
  headPivot.rotation.order = 'YXZ';
  headPivot.position.set(0, neckY, 0);
  bodyGroup.add(headPivot);

  const headCenterY = headRadius * 0.94;
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(headRadius, 22, 16), woodMaskMat);
  headMesh.scale.set(1.05, 0.95, 1.0);
  headMesh.position.y = headCenterY;
  headPivot.add(headMesh);

  // Signature Deku Scrub tubular wooden snout + glowing mischievous amber eyes!
  const snout = new THREE.Mesh(new THREE.CylinderGeometry(headRadius * 0.24, headRadius * 0.16, headRadius * 0.56, 12), woodMaskMat);
  snout.rotation.x = Math.PI * 0.5;
  snout.position.set(0, headCenterY - headRadius * 0.12, headRadius * 0.98);
  const snoutHole = new THREE.Mesh(
    new THREE.CircleGeometry(headRadius * 0.16, 10),
    makeMat('#1c1917', { roughness: 0.95 })
  );
  snoutHole.position.set(0, headCenterY - headRadius * 0.12, headRadius * 1.27);
  headPivot.add(snout, snoutHole);

  for (const side of [-1, 1] as const) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(headRadius * 0.17, 12, 10), eyeGlowMat);
    eye.scale.set(1.15, 0.92, 0.6);
    eye.position.set(side * headRadius * 0.36, headCenterY + headRadius * 0.14, headRadius * 0.88);
    // Long mischievous pointed forest-goblin ears!
    const ear = new THREE.Mesh(new THREE.ConeGeometry(headRadius * 0.22, headSize * 0.56, 8), barkSkinMat);
    ear.scale.set(0.7, 1.0, 0.65);
    ear.position.set(side * headRadius * 1.2, headCenterY + headRadius * 0.12, -headRadius * 0.04);
    ear.rotation.z = side * -1.18;
    headPivot.add(eye, ear);
  }

  // Lush leafy sprout crown on top of the Deku Goblin's head!
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2;
    const leaf = new THREE.Mesh(
      new THREE.ConeGeometry(headRadius * 0.26, headSize * 0.52, 5),
      i % 2 === 0 ? leafBrightMat : leafDarkMat
    );
    leaf.scale.set(1.1, 1.0, 0.35);
    leaf.position.set(Math.cos(ang) * headRadius * 0.34, headCenterY + headRadius * 1.08, Math.sin(ang) * headRadius * 0.34);
    leaf.rotation.y = -ang + Math.PI * 0.5;
    leaf.rotation.z = -0.62;
    headPivot.add(leaf);
  }

  // Agile stubby arms + knobby wooden forest club in right hand
  const shoulderY = hipY + torsoH * 0.74;
  const armOffsetX = torsoW * 0.54;
  const createArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.rotation.order = 'YXZ';
    pivot.position.set(side * armOffsetX, shoulderY, 0);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, armLen * 0.56, 6, 10), barkSkinMat);
    arm.position.y = -armLen * 0.38;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), barkSkinMat);
    hand.position.y = -armLen * 0.74;
    pivot.add(arm, hand);
    bodyGroup.add(pivot);
    return pivot;
  };
  const leftArmPivot = createArm(-1);
  const rightArmPivot = createArm(1);

  // Wooden forest Boko-style club!
  const clubShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.038, 0.76, 8), woodMaskMat);
  clubShaft.rotation.x = Math.PI * 0.42;
  clubShaft.position.set(0, -armLen * 0.72, 0.34);
  const clubTip = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), woodMaskMat);
  clubTip.position.set(0, -armLen * 0.62, 0.7);
  rightArmPivot.add(clubShaft, clubTip);

  // Stubby forest feet
  const legOffsetX = torsoW * 0.28;
  const createLeg = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * legOffsetX, hipY, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, legLen * 0.46, 6, 10), barkSkinMat);
    leg.position.y = -legLen * 0.42;
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), woodMaskMat);
    foot.scale.set(1.0, 0.68, 1.35);
    foot.position.set(0, -legLen + 0.08, 0.04);
    pivot.add(leg, foot);
    bodyGroup.add(pivot);
    return pivot;
  };
  const leftLegPivot = createLeg(-1);
  const rightLegPivot = createLeg(1);

  const rawHeight = legLen + torsoH + headSize * 1.12;
  const scale = Math.max(0.25, targetHeight) / Math.max(0.5, rawHeight);
  bodyGroup.scale.setScalar(scale);
  const baseBodyY = -targetHeight * 0.5;
  bodyGroup.position.y = baseBodyY;

  mergeDirectMeshesByMaterial(bodyGroup);
  mergeDirectMeshesByMaterial(headPivot);
  mergeDirectMeshesByMaterial(leftArmPivot);
  mergeDirectMeshesByMaterial(rightArmPivot);
  mergeDirectMeshesByMaterial(leftLegPivot);
  mergeDirectMeshesByMaterial(rightLegPivot);

  tagMesh(root, entityId, castShadow, receiveShadow);

  return {
    root,
    bodyGroup,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    baseBodyY,
    textures,
  };
}

export function buildCharacterRig(
  input: Partial<CharacterAppearance> | undefined,
  targetHeight = 1.8,
  options: { entityId?: string; castShadow?: boolean; receiveShadow?: boolean } = {}
): CharacterRig {
  const a = normalizeCharacterAppearance(input);
  if (a.proportions === 'anime') {
    return buildAnimeCharacterRig(a, targetHeight, options);
  }
  if (a.proportions === 'chibi') {
    let rig: CharacterRig;
    if (a.hatStyle === 'hero_cap' || a.accessory === 'sword_shield' || a.presetId === 'time_hero') {
      rig = buildChibiHeroOfTimeRig(a, targetHeight, options);
    } else if (a.presetId === 'deku_goblin' || a.hatStyle === 'ears') {
      rig = buildChibiDekuGoblinRig(a, targetHeight, options);
    } else {
      rig = buildChibiMarioRig(a, targetHeight, options);
    }
    if (a.celShading) applyCelShadingToRig(rig);
    return rig;
  }
  if (a.proportions === 'beast') {
    const rig = buildBeastRig(a, targetHeight, options);
    if (a.celShading) applyCelShadingToRig(rig);
    return rig;
  }
  if (a.proportions === 'animal') {
    const rig = buildAnimalRig(a, targetHeight, options);
    if (a.celShading) applyCelShadingToRig(rig);
    return rig;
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
    if (a.hatStyle === 'none' || a.hatStyle === 'halo' || a.hatStyle === 'cap' || a.hatStyle === 'crown') {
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
  } else if (a.hatStyle === 'hero_cap') {
    // Iconic Hero of Time long drooping pointed emerald cap + golden swept bangs + pointed Hylian ears
    const capMat = makeMat(a.shirtColor, { roughness: 0.66, metalness: 0.04 });
    const capBandMat = makeMat(a.shirtColor, { roughness: 0.78, metalness: 0.02 });
    const capDome = new THREE.Mesh(
      new THREE.SphereGeometry(headRadius * 1.1, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.58),
      capMat
    );
    capDome.position.set(0, headCenterY + headRadius * 0.14, -headRadius * 0.04);
    const capCuff = new THREE.Mesh(
      new THREE.TorusGeometry(headRadius * 1.05, headRadius * 0.125, 10, 24),
      capBandMat
    );
    capCuff.rotation.x = Math.PI * 0.52;
    capCuff.position.set(0, headCenterY + headRadius * 0.24, -headRadius * 0.03);
    // Fuller, unmistakably long drooping pointed tail trailing behind the Hero
    const capTailUpper = new THREE.Mesh(
      new THREE.ConeGeometry(headRadius * 0.84, headSize * 1.24, 18),
      capMat
    );
    capTailUpper.position.set(0, headCenterY + headRadius * 0.64, -headRadius * 1.12);
    capTailUpper.rotation.x = -Math.PI * 0.66;
    const capTailTip = new THREE.Mesh(
      new THREE.ConeGeometry(headRadius * 0.4, headSize * 0.78, 14),
      capMat
    );
    capTailTip.position.set(0, headCenterY + headRadius * 0.05, -headRadius * 2.02);
    capTailTip.rotation.x = -Math.PI * 0.88;
    headPivot.add(capDome, capCuff, capTailUpper, capTailTip);

    // Parted golden bangs & sideburns + prominent pointed Hylian elf ears
    for (const side of [-1, 1] as const) {
      const bang = new THREE.Mesh(
        new THREE.ConeGeometry(headRadius * 0.28, headSize * 0.42, 10),
        hairMat
      );
      bang.position.set(side * headRadius * 0.44, headCenterY + headRadius * 0.26, headRadius * 0.88);
      bang.rotation.z = side * 0.45;
      bang.rotation.x = 0.28;
      const sideburn = new THREE.Mesh(
        new THREE.CapsuleGeometry(headRadius * 0.145, headSize * 0.34, 4, 8),
        hairMat
      );
      sideburn.position.set(side * headRadius * 0.9, headCenterY - headRadius * 0.08, headRadius * 0.38);
      sideburn.rotation.z = side * 0.14;
      const elfEar = new THREE.Mesh(
        new THREE.ConeGeometry(headRadius * 0.16, headSize * 0.44, 10),
        skinMat
      );
      elfEar.scale.set(0.65, 1, 0.78);
      elfEar.position.set(side * headRadius * 1.18, headCenterY + headRadius * 0.04, -headRadius * 0.04);
      elfEar.rotation.z = side * -1.28;
      elfEar.rotation.y = side * -0.25;
      headPivot.add(bang, sideburn, elfEar);
    }
  } else if (a.hatStyle === 'halo') {
    const haloRing = new THREE.Mesh(
      new THREE.TorusGeometry(headRadius * 0.72, headRadius * 0.085, 10, 28),
      makeMat(a.accentColor, { emissive: a.accentColor, emissiveIntensity: 0.35, metalness: 0.65, roughness: 0.28 })
    );
    haloRing.rotation.x = Math.PI * 0.48;
    haloRing.rotation.z = -0.14;
    haloRing.position.set(0, headCenterY + headRadius * 1.24, -headRadius * 0.06);
    headPivot.add(haloRing);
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
    const isHeroOfTime =
      a.hatStyle === 'hero_cap' ||
      a.accessory === 'sword_shield' ||
      a.accessory === 'hero_cape_sword';
    if (isHeroOfTime) {
      // Classic Hylian Hero cream undershirt sleeve + warm brown leather gauntlet bracer!
      const leatherBracerMat = makeMat(a.shoeColor || '#78350f', { roughness: 0.72, metalness: 0.08 });
      const underSleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(limbW * 0.43, limbW * 0.42, armLen * 0.28, 12),
        pantsMat
      );
      underSleeve.position.y = -armLen * 0.48;
      const leatherGauntlet = new THREE.Mesh(
        new THREE.CylinderGeometry(limbW * 0.5, limbW * 0.46, armLen * 0.22, 12),
        leatherBracerMat
      );
      leatherGauntlet.position.y = -armLen * 0.66;
      const gauntletCuff = new THREE.Mesh(
        new THREE.TorusGeometry(limbW * 0.51, 0.016, 8, 14),
        accentMat
      );
      gauntletCuff.rotation.x = Math.PI * 0.5;
      gauntletCuff.position.y = -armLen * 0.56;
      pivot.add(underSleeve, leatherGauntlet, gauntletCuff);
    } else if (isHeroic) {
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

  // 装備／アクセサリー（丸みのある滑らかなパーツ＋2段揺れマント＆王家スカーフ）
  let capePivot: THREE.Group | undefined;
  let capeLowerPivot: THREE.Group | undefined;
  let leftWingPivot: THREE.Group | undefined;
  let rightWingPivot: THREE.Group | undefined;

  const buildArticulatedCape = (): void => {
    capePivot = new THREE.Group();
    capePivot.position.set(0, neckY - 0.06, -torsoD * 0.46);
    const upperH = (torsoH + legLen * 0.42) * 0.56;
    const lowerH = (torsoH + legLen * 0.42) * 0.52;
    const upperCape = new THREE.Mesh(
      new RoundedBoxGeometry(torsoW * 0.96, upperH, 0.065, 3, 0.03),
      accentMat
    );
    upperCape.position.set(0, -upperH * 0.5, -0.02);
    capePivot.add(upperCape);

    capeLowerPivot = new THREE.Group();
    capeLowerPivot.position.set(0, -upperH + 0.03, -0.02);
    const lowerCape = new THREE.Mesh(
      new RoundedBoxGeometry(torsoW * 1.12, lowerH, 0.055, 3, 0.028),
      accentMat
    );
    lowerCape.position.set(0, -lowerH * 0.5, 0);
    capeLowerPivot.add(lowerCape);
    capePivot.add(capeLowerPivot);

    // マント留め金具（左右ツインクラスプ）
    const claspMat = makeMat('#f8fafc', { metalness: 0.78, roughness: 0.22 });
    for (const side of [-1, 1] as const) {
      const clasp = new THREE.Mesh(
        new THREE.SphereGeometry(0.048, 10, 8),
        claspMat
      );
      clasp.scale.set(1.1, 0.85, 0.65);
      clasp.position.set(side * torsoW * 0.34, 0.01, 0.03);
      capePivot.add(clasp);
    }
    bodyGroup.add(capePivot);
  };

  if (a.accessory === 'cape') {
    buildArticulatedCape();
  } else if (a.accessory === 'royal_scarf') {
    // 首周りの厚手カラー＋後ろで2本に分かれてたなびく王家スカーフ
    const collarRing = new THREE.Mesh(
      new THREE.TorusGeometry(torsoW * 0.36, 0.085, 10, 20),
      accentMat
    );
    collarRing.rotation.x = Math.PI * 0.5;
    collarRing.position.set(0, neckY - 0.03, 0);
    bodyGroup.add(collarRing);

    capePivot = new THREE.Group();
    capePivot.position.set(0, neckY - 0.05, -torsoD * 0.44);
    for (const side of [-1, 1] as const) {
      const tailUpper = new THREE.Mesh(
        new RoundedBoxGeometry(0.18, 0.48, 0.045, 2, 0.018),
        accentMat
      );
      tailUpper.position.set(side * 0.14, -0.22, -0.02);
      tailUpper.rotation.z = side * 0.16;
      capePivot.add(tailUpper);
    }
    capeLowerPivot = new THREE.Group();
    capeLowerPivot.position.set(0, -0.44, -0.02);
    for (const side of [-1, 1] as const) {
      const tailLower = new THREE.Mesh(
        new RoundedBoxGeometry(0.16, 0.46, 0.038, 2, 0.016),
        accentMat
      );
      tailLower.position.set(side * 0.21, -0.22, 0);
      tailLower.rotation.z = side * 0.24;
      capeLowerPivot.add(tailLower);
    }
    capePivot.add(capeLowerPivot);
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
  } else if (a.accessory === 'sword_shield' || a.accessory === 'hero_cape_sword') {
    if (a.accessory === 'hero_cape_sword') {
      buildArticulatedCape();
    }
    // Master / Hero Sword in right hand (royal-blue winged crossguard + polished steel blade)
    const swordGuardMat = makeMat('#1d4ed8', { metalness: 0.62, roughness: 0.28 });
    const swordGemMat = makeMat('#facc15', { emissive: '#eab308', emissiveIntensity: 0.45, metalness: 0.75, roughness: 0.2 });
    const bladeMat = makeMat('#e2e8f0', { emissive: '#38bdf8', emissiveIntensity: 0.24, metalness: 0.88, roughness: 0.16 });
    const gripMat = makeMat('#3b1f0b', { roughness: 0.78, metalness: 0.08 });

    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.26, 12), gripMat);
    hilt.rotation.x = Math.PI * 0.5;
    hilt.position.set(0, -armLen * 0.84, 0.1);
    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), swordGemMat);
    pommel.position.set(0, -armLen * 0.84, -0.04);
    const guardCore = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.075, 0.075, 2, 0.02), swordGuardMat);
    guardCore.position.set(0, -armLen * 0.84, 0.24);
    const guardGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.046, 0), swordGemMat);
    guardGem.scale.set(1.0, 1.2, 0.6);
    guardGem.position.set(0, -armLen * 0.84, 0.27);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.024, 0.86), bladeMat);
    blade.position.set(0, -armLen * 0.84, 0.69);
    const bladeTip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.18, 4), bladeMat);
    bladeTip.rotation.x = Math.PI * 0.5;
    bladeTip.rotation.z = Math.PI * 0.25;
    bladeTip.scale.set(1.0, 1.0, 0.35);
    bladeTip.position.set(0, -armLen * 0.84, 1.2);
    rightArmPivot.add(hilt, pommel, guardCore, guardGem, blade, bladeTip);

    // Hylian-style Royal Crest Shield mounted on left forearm
    const shieldBlueMat = makeMat('#1e3a8a', { metalness: 0.42, roughness: 0.34 });
    const shieldRimMat = makeMat('#cbd5e1', { metalness: 0.82, roughness: 0.22 });
    const shieldGoldMat = makeMat('#facc15', { emissive: '#ca8a04', emissiveIntensity: 0.25, metalness: 0.78, roughness: 0.24 });
    const shieldRedMat = makeMat('#dc2626', { roughness: 0.42, metalness: 0.22 });

    const shieldGroup = new THREE.Group();
    shieldGroup.position.set(-limbW * 0.58, -armLen * 0.64, 0.14);
    shieldGroup.rotation.y = -0.32;
    const shieldBody = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.5, 0.045, 2, 0.015), shieldBlueMat);
    const shieldRim = new THREE.Mesh(new RoundedBoxGeometry(0.43, 0.55, 0.032, 2, 0.014), shieldRimMat);
    shieldRim.position.z = -0.008;
    const shieldLowerPoint = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.2, 4), shieldRimMat);
    shieldLowerPoint.rotation.z = Math.PI;
    shieldLowerPoint.rotation.y = Math.PI * 0.25;
    shieldLowerPoint.scale.set(1.0, 1.0, 0.18);
    shieldLowerPoint.position.set(0, -0.34, -0.002);
    // Golden triangular emblem + crimson wing motif
    const triTop = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.09, 3), shieldGoldMat);
    triTop.scale.set(1, 1, 0.25);
    triTop.position.set(0, 0.11, 0.028);
    const triLeft = triTop.clone();
    triLeft.position.set(-0.055, 0.02, 0.028);
    const triRight = triTop.clone();
    triRight.position.set(0.055, 0.02, 0.028);
    const birdCrest = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.075, 0.022, 2, 0.008), shieldRedMat);
    birdCrest.position.set(0, -0.1, 0.028);
    shieldGroup.add(shieldBody, shieldRim, shieldLowerPoint, triTop, triLeft, triRight, birdCrest);
    leftArmPivot.add(shieldGroup);

    // Diagonal leather scabbard, baldric strap, flared medieval emerald tunic skirt, waist belt & white collar!
    const scabbardMat = makeMat('#1e3a8a', { roughness: 0.48, metalness: 0.3 });
    const leatherMat = makeMat('#78350f', { roughness: 0.72, metalness: 0.08 });
    const tunicSkirtMat = makeMat(a.shirtColor, { roughness: 0.72, metalness: 0.04 });

    // Flared emerald medieval tunic skirt covering hips/upper thighs (unmistakable Link silhouette!)
    const tunicSkirt = new THREE.Mesh(
      new THREE.CylinderGeometry(torsoW * 0.52, torsoW * 0.72, torsoH * 0.48, 18),
      tunicSkirtMat
    );
    tunicSkirt.scale.set(1.04, 1.0, (torsoD / Math.max(0.2, torsoW)) * 1.18);
    tunicSkirt.position.set(0, hipY - torsoH * 0.06, 0);

    // Wide brown leather waist belt + gleaming gold buckle
    const waistBelt = new THREE.Mesh(
      new THREE.CylinderGeometry(torsoW * 0.54, torsoW * 0.56, torsoH * 0.15, 18),
      leatherMat
    );
    waistBelt.scale.set(1.04, 1.0, (torsoD / Math.max(0.2, torsoW)) * 1.18);
    waistBelt.position.set(0, hipY + torsoH * 0.14, 0);
    const beltBuckle = new THREE.Mesh(
      new RoundedBoxGeometry(0.13, 0.11, 0.04, 2, 0.012),
      shieldGoldMat
    );
    beltBuckle.position.set(0, hipY + torsoH * 0.14, torsoD * 0.62);

    // Cream/white medieval undershirt V-collar peeking at neckline
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(torsoW * 0.3, torsoW * 0.34, 0.08, 14),
      pantsMat
    );
    collar.position.set(0, hipY + torsoH + 0.01, 0.02);

    const scabbard = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.78, 0.06, 2, 0.015), scabbardMat);
    scabbard.position.set(-0.02, torsoCenterY + 0.06, -torsoD * 0.58);
    scabbard.rotation.z = -0.48;
    const scabbardTip = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.11, 0.07, 2, 0.014), shieldGoldMat);
    scabbardTip.position.set(-0.2, torsoCenterY - 0.27, -torsoD * 0.58);
    scabbardTip.rotation.z = -0.48;
    const baldric = new THREE.Mesh(new THREE.BoxGeometry(0.085, torsoH * 1.06, torsoD * 1.14), leatherMat);
    baldric.position.set(0, torsoCenterY, 0);
    baldric.rotation.z = -0.48;
    bodyGroup.add(tunicSkirt, waistBelt, beltBuckle, collar, scabbard, scabbardTip, baldric);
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
  if (capeLowerPivot) mergeDirectMeshesByMaterial(capeLowerPivot);

  tagMesh(root, entityId, castShadow, receiveShadow);

  const rig: CharacterRig = {
    root,
    bodyGroup,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    capePivot,
    capeLowerPivot,
    leftWingPivot,
    rightWingPivot,
    baseBodyY,
    textures,
  };
  if (a.celShading) {
    applyCelShadingToRig(rig);
  }
  return rig;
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
    if (rig.capeLowerPivot) {
      rig.capeLowerPivot.rotation.x = 0.28 + Math.sin(time * 10 - 0.7) * 0.16;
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
    if (rig.capeLowerPivot) rig.capeLowerPivot.rotation.x = 0.24 + Math.sin(time * 11) * 0.14;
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
    if (rig.capeLowerPivot) {
      rig.capeLowerPivot.rotation.x =
        (isRun ? 0.28 : 0.12) + Math.sin(phase * 1.4 - 0.8) * (isRun ? 0.18 : 0.1);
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
    if (rig.capeLowerPivot) {
      rig.capeLowerPivot.rotation.x = 0.04 + Math.sin(time * 2 - 0.6) * 0.05;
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
