import * as THREE from 'three';
import type { Entity, VisualPresetId } from '../core/Entity';
import {
  animateVisualPresetRig as animateKartVisualRig,
  buildVisualPresetRig as buildKartVisualRig,
  disposeVisualPresetRig as disposeKartVisualRig,
  getVisualPresetSignature as getKartVisualSignature,
  type VisualPresetRig,
} from './KartVisuals';
import {
  animateRoyaleVisualRig,
  buildBattleBusRig,
  buildClockTowerRig,
  buildLootLlamaRig,
  buildSlurpBarrelRig,
  buildSupplyDropRig,
  buildTreasureChestRig,
  buildWoodenCrateRig,
} from './RoyaleVisuals';
import {
  animateAdventureVisualRig,
  buildCrystalClusterRig,
  buildRelicPedestalRig,
  buildStylizedPineRig,
} from './AdventureVisuals';

export type VisualPresetCategory =
  | 'vehicle'
  | 'nature'
  | 'building'
  | 'item'
  | 'gimmick'
  | 'royale'
  | 'adventure';

export interface VisualPresetMeta {
  id: VisualPresetId;
  label: string;
  emoji: string;
  category: VisualPresetCategory;
  description: string;
  defaultColor: string;
  defaultAccent: string;
  defaultSize: { width: number; height: number; depth: number };
  /** 静的 Entity が複数並んだ際に GPU InstancedMesh 共有バッチング対象にできるか */
  instancingEligible?: boolean;
  /** Play モード時の装飾距離カリング閾値 (m)。未指定はカリングなし */
  cullDistance?: number;
}

export interface VisualPresetHandler {
  build: (entity: Entity) => VisualPresetRig;
  animate?: (rig: VisualPresetRig, entity: Entity, elapsedTime: number, dt: number) => void;
}

export const VISUAL_PRESET_CATEGORIES: ReadonlyArray<{
  key: VisualPresetCategory;
  label: string;
  emoji: string;
}> = [
  { key: 'vehicle', label: '乗り物', emoji: '🏎️' },
  { key: 'nature', label: '自然・地形', emoji: '🌴' },
  { key: 'building', label: '建築・街', emoji: '🏛️' },
  { key: 'item', label: 'アイテム', emoji: '🎁' },
  { key: 'gimmick', label: 'レース・ギミック', emoji: '🏁' },
  { key: 'royale', label: 'バトロワ', emoji: '🎯' },
  { key: 'adventure', label: '冒険・遺跡', emoji: '💎' },
];

export const VISUAL_PRESET_CATALOG: readonly VisualPresetMeta[] = [
  // --- 乗り物 ---
  {
    id: 'racing_kart',
    label: 'レーシングカート',
    emoji: '🏎️',
    category: 'vehicle',
    description: '光沢塗装・回転タイヤ・V型エンジン・ヘルメット搭乗ドライバー付きの3Dカート。',
    defaultColor: '#ef4444',
    defaultAccent: '#f8fafc',
    defaultSize: { width: 1.55, height: 1.1, depth: 2.35 },
  },
  {
    id: 'sailboat',
    label: 'ヨット',
    emoji: '⛵',
    category: 'vehicle',
    description: '波に揺れる白い帆船。海や湖の景観に最適です。',
    defaultColor: '#f8fafc',
    defaultAccent: '#0284c7',
    defaultSize: { width: 3.4, height: 6.2, depth: 7.4 },
    cullDistance: 240,
  },
  {
    id: 'battle_bus',
    label: 'バトルバス',
    emoji: '🚌',
    category: 'royale',
    description: '熱気球と推進ブースターを備えた空飛ぶバトルバス。',
    defaultColor: '#1d4ed8',
    defaultAccent: '#facc15',
    defaultSize: { width: 7.2, height: 2.6, depth: 2.8 },
  },

  // --- 自然・地形 ---
  {
    id: 'palm_tree',
    label: 'ヤシの木',
    emoji: '🌴',
    category: 'nature',
    description: '風に揺れる弧を描いた葉とヤシの実が付いたリゾートヤシ。',
    defaultColor: '#16a34a',
    defaultAccent: '#92400e',
    defaultSize: { width: 4.4, height: 8.2, depth: 4.4 },
    cullDistance: 200,
  },
  {
    id: 'stylized_pine',
    label: '立体針葉樹',
    emoji: '🌲',
    category: 'nature',
    description: '4段の多面体葉冠と樹皮幹で構成された山岳・森林向けの針葉樹。',
    defaultColor: '#15803d',
    defaultAccent: '#6b3e1e',
    defaultSize: { width: 3.4, height: 6.5, depth: 3.4 },
    instancingEligible: true,
    cullDistance: 190,
  },
  {
    id: 'coastal_cliff',
    label: '海岸の岩礁',
    emoji: '🪨',
    category: 'nature',
    description: '砂岩の層理と緑の頂を持つ立体的な岩山・岩礁。',
    defaultColor: '#d6b48c',
    defaultAccent: '#22c55e',
    defaultSize: { width: 9.0, height: 11.0, depth: 8.0 },
    instancingEligible: true,
    cullDistance: 260,
  },

  // --- 建築・街 ---
  {
    id: 'coastal_villa',
    label: '地中海ヴィラ',
    emoji: '🏡',
    category: 'building',
    description: 'テラコッタ屋根・アーチ窓・バルコニーを備えた海辺の街並み建築。',
    defaultColor: '#fde68a',
    defaultAccent: '#c2410c',
    defaultSize: { width: 6.8, height: 6.4, depth: 6.2 },
    instancingEligible: true,
    cullDistance: 240,
  },
  {
    id: 'clock_tower',
    label: '時計塔',
    emoji: '🕰️',
    category: 'building',
    description: '4面発光文字盤と尖塔屋根を持つ街のランドマーク時計塔。',
    defaultColor: '#b45309',
    defaultAccent: '#1e293b',
    defaultSize: { width: 6.0, height: 18.0, depth: 6.0 },
  },
  {
    id: 'spectator',
    label: '応援する観客',
    emoji: '🙌',
    category: 'building',
    description: 'コース沿いや広場で両手を振って応援する立体キャラクター。',
    defaultColor: '#38bdf8',
    defaultAccent: '#facc15',
    defaultSize: { width: 0.9, height: 1.85, depth: 0.8 },
    cullDistance: 130,
  },

  // --- レース・ギミック ---
  {
    id: 'checkered_arch',
    label: 'チェッカーゲート',
    emoji: '🏁',
    category: 'gimmick',
    description: 'スタート＆ゴールを彩る湾曲チェッカーフラッグの大型アーチ。',
    defaultColor: '#f8fafc',
    defaultAccent: '#0f172a',
    defaultSize: { width: 19.0, height: 9.5, depth: 2.2 },
  },
  {
    id: 'checkered_line',
    label: 'チェッカーライン',
    emoji: '⬜',
    category: 'gimmick',
    description: '路面に敷く白黒チェッカーのスタート＆フィニッシュライン。',
    defaultColor: '#f8fafc',
    defaultAccent: '#0f172a',
    defaultSize: { width: 16.0, height: 0.08, depth: 2.8 },
  },
  {
    id: 'boost_chevron',
    label: '発光ダッシュ板',
    emoji: '⚡',
    category: 'gimmick',
    description: '矢印が流れて光るアニメーション付きブーストパネル。',
    defaultColor: '#facc15',
    defaultAccent: '#38bdf8',
    defaultSize: { width: 4.5, height: 0.14, depth: 7.0 },
  },
  {
    id: 'jump_ramp',
    label: 'ジャンプ台',
    emoji: '🛫',
    category: 'gimmick',
    description: '傾斜付きの立体ジャンプランプ。',
    defaultColor: '#f97316',
    defaultAccent: '#facc15',
    defaultSize: { width: 5.5, height: 1.6, depth: 7.0 },
  },
  {
    id: 'lakitu_cloud',
    label: 'もくもく雲',
    emoji: '☁️',
    category: 'gimmick',
    description: '救助演出や空中ギミックに使える立体クラウド。',
    defaultColor: '#f8fafc',
    defaultAccent: '#e2e8f0',
    defaultSize: { width: 2.2, height: 1.2, depth: 1.8 },
  },

  // --- アイテム ---
  {
    id: 'rainbow_itembox',
    label: '虹色アイテム箱',
    emoji: '🌈',
    category: 'item',
    description: '七色に輝く多面体クリスタルと浮遊「？」のアイテムボックス。',
    defaultColor: '#f472b6',
    defaultAccent: '#38bdf8',
    defaultSize: { width: 1.5, height: 1.5, depth: 1.5 },
  },
  {
    id: 'gold_coin',
    label: '立体ゴールドコイン',
    emoji: '🪙',
    category: 'item',
    description: '立体レリーフ付きの輝くゴールドコイン。',
    defaultColor: '#facc15',
    defaultAccent: '#f59e0b',
    defaultSize: { width: 0.9, height: 0.9, depth: 0.28 },
    instancingEligible: true,
    cullDistance: 150,
  },
  {
    id: 'banana_peel',
    label: 'バナナの皮',
    emoji: '🍌',
    category: 'item',
    description: '3枚に開いた立体バナナの皮トラップ。',
    defaultColor: '#facc15',
    defaultAccent: '#854d0e',
    defaultSize: { width: 1.0, height: 0.9, depth: 1.0 },
  },
  {
    id: 'green_shell',
    label: 'ミドリこうら',
    emoji: '🐢',
    category: 'item',
    description: '回転する立体グリーンの甲羅プロジェクタイル。',
    defaultColor: '#22c55e',
    defaultAccent: '#f8fafc',
    defaultSize: { width: 1.1, height: 0.9, depth: 1.1 },
  },
  {
    id: 'red_shell',
    label: 'アカこうら',
    emoji: '🔴',
    category: 'item',
    description: '追尾性能を持つ光沢レッドの甲羅プロジェクタイル。',
    defaultColor: '#ef4444',
    defaultAccent: '#f8fafc',
    defaultSize: { width: 1.1, height: 0.9, depth: 1.1 },
  },
  {
    id: 'blue_shell',
    label: 'トゲゾーこうら',
    emoji: '💠',
    category: 'item',
    description: '白いトゲと翼を備えた強力なブルーシェル。',
    defaultColor: '#0284c7',
    defaultAccent: '#f8fafc',
    defaultSize: { width: 1.4, height: 1.2, depth: 1.4 },
  },

  // --- バトロワ ---
  {
    id: 'loot_llama',
    label: 'ルートラマ',
    emoji: '🦙',
    category: 'royale',
    description: '紫とピンクのピニャータ風ルートラマ。破壊すると大量の資材＆装備が出現。',
    defaultColor: '#a855f7',
    defaultAccent: '#ec4899',
    defaultSize: { width: 1.3, height: 1.9, depth: 1.8 },
  },
  {
    id: 'treasure_chest',
    label: '黄金の宝箱',
    emoji: '🧰',
    category: 'royale',
    description: '真鍮の帯と黄金の輝きが漏れる宝箱。RPGにもバトロワにも使えます。',
    defaultColor: '#f59e0b',
    defaultAccent: '#fef08a',
    defaultSize: { width: 1.4, height: 1.0, depth: 1.0 },
    instancingEligible: true,
    cullDistance: 160,
  },
  {
    id: 'supply_drop',
    label: '補給物資ドロップ',
    emoji: '📦',
    category: 'royale',
    description: 'パラシュートとビーコン付きの青色サプライクレート。',
    defaultColor: '#0284c7',
    defaultAccent: '#facc15',
    defaultSize: { width: 1.8, height: 1.8, depth: 1.8 },
  },
  {
    id: 'slurp_barrel',
    label: 'スラープ樽',
    emoji: '🧪',
    category: 'royale',
    description: '発光するシアン液体が入ったシールド回復バレル。',
    defaultColor: '#06b6d4',
    defaultAccent: '#22d3ee',
    defaultSize: { width: 1.2, height: 1.5, depth: 1.2 },
    instancingEligible: true,
    cullDistance: 150,
  },
  {
    id: 'wooden_crate',
    label: '補強木箱',
    emoji: '🪵',
    category: 'royale',
    description: '筋交いと鉄製コーナー金具付きの立体クレート。',
    defaultColor: '#b45309',
    defaultAccent: '#78350f',
    defaultSize: { width: 1.6, height: 1.6, depth: 1.6 },
    instancingEligible: true,
    cullDistance: 160,
  },

  // --- 冒険・遺跡 ---
  {
    id: 'crystal_cluster',
    label: '発光クリスタル群',
    emoji: '💎',
    category: 'adventure',
    description: '洞窟や地下神殿を幻想的に照らす多面体クリスタルクラスター。',
    defaultColor: '#a855f7',
    defaultAccent: '#38bdf8',
    defaultSize: { width: 1.8, height: 2.2, depth: 1.8 },
    instancingEligible: true,
    cullDistance: 180,
  },
  {
    id: 'relic_pedestal',
    label: '秘宝の石台座',
    emoji: '🏆',
    category: 'adventure',
    description: '古代石台座の上で黄金の秘宝ダイヤが浮遊回転するランドマーク。',
    defaultColor: '#facc15',
    defaultAccent: '#38bdf8',
    defaultSize: { width: 1.4, height: 1.8, depth: 1.4 },
    cullDistance: 180,
  },
];

export const VISUAL_PRESET_IDS: readonly VisualPresetId[] = VISUAL_PRESET_CATALOG.map((m) => m.id);

const META_BY_ID = new Map<VisualPresetId, VisualPresetMeta>(
  VISUAL_PRESET_CATALOG.map((m) => [m.id, m])
);

const CUSTOM_HANDLERS = new Map<VisualPresetId, VisualPresetHandler>();

const ROYALE_BUILDERS: Partial<Record<VisualPresetId, (entity: Entity) => VisualPresetRig>> = {
  battle_bus: buildBattleBusRig,
  loot_llama: buildLootLlamaRig,
  treasure_chest: buildTreasureChestRig,
  supply_drop: buildSupplyDropRig,
  slurp_barrel: buildSlurpBarrelRig,
  clock_tower: buildClockTowerRig,
  wooden_crate: buildWoodenCrateRig,
};

const ADVENTURE_BUILDERS: Partial<Record<VisualPresetId, (entity: Entity) => VisualPresetRig>> = {
  stylized_pine: buildStylizedPineRig,
  crystal_cluster: buildCrystalClusterRig,
  relic_pedestal: buildRelicPedestalRig,
};

export function isVisualPresetId(value: unknown): value is VisualPresetId {
  return typeof value === 'string' && META_BY_ID.has(value as VisualPresetId);
}

export function getVisualPresetMeta(id: VisualPresetId): VisualPresetMeta | undefined {
  return META_BY_ID.get(id);
}

/**
 * 拡張用：外部パックやゲームモジュールからカスタム3Dビジュアルプリセットのビルダーを差し替え／登録できる。
 */
export function registerVisualPreset(id: VisualPresetId, handler: VisualPresetHandler): void {
  CUSTOM_HANDLERS.set(id, handler);
}

export function getVisualPresetSignature(entity: Entity): string {
  return getKartVisualSignature(entity);
}

export function buildVisualPresetRig(
  entity: Entity,
  options: { castShadow?: boolean; receiveShadow?: boolean } = {}
): VisualPresetRig | null {
  const preset = entity.renderable.visualPreset;
  if (!preset) return null;

  let rig: VisualPresetRig | null = null;
  const custom = CUSTOM_HANDLERS.get(preset);
  if (custom) {
    rig = custom.build(entity);
  } else {
    const royaleBuilder = ROYALE_BUILDERS[preset];
    if (royaleBuilder) {
      rig = royaleBuilder(entity);
    } else {
      const adventureBuilder = ADVENTURE_BUILDERS[preset];
      if (adventureBuilder) {
        rig = adventureBuilder(entity);
      } else {
        return buildKartVisualRig(entity, options);
      }
    }
  }

  if (rig) {
    const castShadow = options.castShadow ?? entity.renderable.castShadow ?? true;
    const receiveShadow = options.receiveShadow ?? entity.renderable.receiveShadow ?? true;
    rig.group.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = castShadow;
        child.receiveShadow = receiveShadow;
      }
    });
  }
  return rig;
}

export function animateVisualPresetRig(
  rig: VisualPresetRig,
  entity: Entity,
  elapsedTime: number,
  dt: number
): void {
  const custom = CUSTOM_HANDLERS.get(rig.preset);
  if (custom?.animate) {
    custom.animate(rig, entity, elapsedTime, dt);
    return;
  }
  if (animateRoyaleVisualRig(rig, entity, elapsedTime, dt)) return;
  if (animateAdventureVisualRig(rig, entity, elapsedTime, dt)) return;
  animateKartVisualRig(rig, entity, elapsedTime, dt);
}

export function disposeVisualPresetRig(rig: VisualPresetRig): void {
  disposeKartVisualRig(rig);
}

export type { VisualPresetRig };
