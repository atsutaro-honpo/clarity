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
  animateActionVfxRig,
  buildAuraPillarRig,
  buildShockwaveRingRig,
  buildSlashArcRig,
  buildStoryBeaconRig,
} from './ActionVfxVisuals';
import {
  animateAdventureVisualRig,
  buildCrystalClusterRig,
  buildRelicPedestalRig,
  buildStylizedPineRig,
} from './AdventureVisuals';
import {
  animateOdysseyVisualRig,
  buildBouncyFrogRig,
  buildCappyHatRig,
  buildOdysseyAirshipRig,
  buildPowerMoonRig,
  buildPurpleCoinRig,
  buildQuestionBlockRig,
  buildWarpPipeRig,
} from './OdysseyVisuals';
import {
  animateOcarinaVisualRig,
  buildCeramicPotRig,
  buildForestLanternArchRig,
  buildGohmaBossRig,
  buildGossipStoneRig,
  buildGrassTuftRig,
  buildGreatDekuTreeRig,
  buildHeartContainerRig,
  buildHyruleCastleGateRig,
  buildHyruleRupeeRig,
  buildKokiriHouseRig,
  buildKokiriSignpostRig,
  buildMasterSwordPedestalRig,
  buildNaviFairyRig,
  buildOcarinaChestRig,
  buildSacredTorchRig,
  buildTempleOfTimeRig,
  buildZTargetReticleRig,
} from './OcarinaVisuals';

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
  {
    id: 'odyssey_airship',
    label: 'オデッセイ飛行船',
    emoji: '🎩',
    category: 'vehicle',
    description: '赤いシルクハット型の飛行船。黄金のムーングローブと乗船タラップ付き。',
    defaultColor: '#dc2626',
    defaultAccent: '#facc15',
    defaultSize: { width: 7.2, height: 5.4, depth: 7.2 },
  },
  {
    id: 'power_moon',
    label: 'パワームーン',
    emoji: '🌙',
    category: 'item',
    description: '黄金に輝く立体の三日月ムーン。オーラ星が周囲を周回します。',
    defaultColor: '#facc15',
    defaultAccent: '#fef08a',
    defaultSize: { width: 1.35, height: 1.5, depth: 0.7 },
  },
  {
    id: 'cappy_hat',
    label: '冒険ハット (投げ帽子)',
    emoji: '🧢',
    category: 'item',
    description: '目の付いた赤い冒険帽子。投げると高速回転しながら飛んで戻ります。',
    defaultColor: '#ef4444',
    defaultAccent: '#fef08a',
    defaultSize: { width: 1.15, height: 0.65, depth: 1.15 },
  },
  {
    id: 'warp_pipe',
    label: 'ワープ土管',
    emoji: '🟩',
    category: 'gimmick',
    description: '光沢のあるクラシックな緑の立体土管。ワープや2D壁画入口に最適。',
    defaultColor: '#16a34a',
    defaultAccent: '#4ade80',
    defaultSize: { width: 2.1, height: 2.4, depth: 2.1 },
    instancingEligible: true,
    cullDistance: 200,
  },
  {
    id: 'question_block',
    label: 'ハテナブロック',
    emoji: '❓',
    category: 'gimmick',
    description: '下から叩いたり帽子を当てたりできる黄金の「？」ブロック。',
    defaultColor: '#f59e0b',
    defaultAccent: '#ffffff',
    defaultSize: { width: 1.35, height: 1.35, depth: 1.35 },
    instancingEligible: true,
    cullDistance: 190,
  },
  {
    id: 'bouncy_frog',
    label: 'キャプチャーガエル',
    emoji: '🐸',
    category: 'adventure',
    description: '帽子を当ててキャプチャーすると超高ジャンプできる黄金リング付きのカエル。',
    defaultColor: '#22c55e',
    defaultAccent: '#facc15',
    defaultSize: { width: 1.25, height: 1.25, depth: 1.3 },
  },
  {
    id: 'purple_coin',
    label: 'ローカルコイン (紫)',
    emoji: '🟣',
    category: 'item',
    description: '王国ごとのやり込み収集に使える六角形の紫コイン。',
    defaultColor: '#a855f7',
    defaultAccent: '#e9d5ff',
    defaultSize: { width: 0.9, height: 0.9, depth: 0.35 },
    cullDistance: 160,
  },
  // --- 時のオカリナ風ファンタジー冒険パーツ ---
  {
    id: 'master_sword_pedestal',
    label: 'マスターソード＆時の台座',
    emoji: '🗡️',
    category: 'adventure',
    description: '黄金の紋章が刻まれた八角形の石台座に刺さる伝説の聖剣と光のオーラ。',
    defaultColor: '#cbd5e1',
    defaultAccent: '#38bdf8',
    defaultSize: { width: 2.4, height: 2.6, depth: 2.4 },
  },
  {
    id: 'temple_of_time',
    label: '時の神殿',
    emoji: '⛪',
    category: 'building',
    description: '白亜の石柱・双塔・黄金のバラ窓ステンドグラスを備えた荘厳な聖堂。',
    defaultColor: '#f1f5f9',
    defaultAccent: '#facc15',
    defaultSize: { width: 14.0, height: 13.5, depth: 12.0 },
    cullDistance: 280,
  },
  {
    id: 'ocarina_chest',
    label: '王家の宝箱',
    emoji: '🧰',
    category: 'item',
    description: '黄金の帯と輝く錠前を備えたダンジョン攻略用の豪華な宝箱。',
    defaultColor: '#7c2d12',
    defaultAccent: '#facc15',
    defaultSize: { width: 1.6, height: 1.2, depth: 1.1 },
  },
  {
    id: 'navi_fairy',
    label: '導きの妖精',
    emoji: '🧚',
    category: 'adventure',
    description: '蒼く輝く光の玉と羽ばたく4枚の羽を持つ相棒の妖精。',
    defaultColor: '#e0f2fe',
    defaultAccent: '#38bdf8',
    defaultSize: { width: 0.65, height: 0.65, depth: 0.65 },
  },
  {
    id: 'hyrule_rupee',
    label: 'ルピー結晶',
    emoji: '💎',
    category: 'item',
    description: '六角柱カットの輝く宝石ルピー（色で緑・青・赤・金を自由に表現）。',
    defaultColor: '#22c55e',
    defaultAccent: '#bbf7d0',
    defaultSize: { width: 0.65, height: 0.95, depth: 0.45 },
    cullDistance: 170,
  },
  {
    id: 'ceramic_pot',
    label: 'ダンジョンのツボ',
    emoji: '🏺',
    category: 'gimmick',
    description: '剣やローリングで叩き割って中身を出せる素焼きのツボ。',
    defaultColor: '#b45309',
    defaultAccent: '#78350f',
    defaultSize: { width: 0.9, height: 1.0, depth: 0.9 },
    instancingEligible: true,
    cullDistance: 160,
  },
  {
    id: 'heart_container',
    label: 'ハートの器',
    emoji: '❤️',
    category: 'item',
    description: '黄金の縁取りに包まれたルビー色のハートの器。ボス撃破報酬に最適。',
    defaultColor: '#ef4444',
    defaultAccent: '#facc15',
    defaultSize: { width: 1.2, height: 1.2, depth: 0.6 },
  },
  {
    id: 'sacred_torch',
    label: '神殿の燭台',
    emoji: '🔥',
    category: 'gimmick',
    description: '揺らめく炎が灯る石造りのダンジョン燭台。',
    defaultColor: '#64748b',
    defaultAccent: '#f97316',
    defaultSize: { width: 1.0, height: 2.1, depth: 1.0 },
    cullDistance: 210,
  },
  {
    id: 'gohma_boss',
    label: '甲殻魔獣ゴーマ（ボス）',
    emoji: '🕷️',
    category: 'adventure',
    description: '6本の装甲脚と赤く光る巨大な弱点眼を持つダンジョンボス。',
    defaultColor: '#312e81',
    defaultAccent: '#ef4444',
    defaultSize: { width: 4.4, height: 3.0, depth: 4.2 },
  },
  {
    id: 'great_deku_tree',
    label: 'デクの樹サマ（大樹の守護神）',
    emoji: '🌳',
    category: 'nature',
    description: '巨大な根・賢者の顔・光る瞳・アーチ状の洞窟口を持つ森の守護大樹。',
    defaultColor: '#15803d',
    defaultAccent: '#6b4226',
    defaultSize: { width: 16.0, height: 18.0, depth: 16.0 },
    cullDistance: 300,
  },
  {
    id: 'kokiri_house',
    label: 'コキリの家（切り株コテージ）',
    emoji: '🛖',
    category: 'building',
    description: '丸い切り株の壁・暖かく光る丸窓・緑の葉の屋根を備えた森の民家。',
    defaultColor: '#7c4a24',
    defaultAccent: '#16a34a',
    defaultSize: { width: 6.4, height: 6.6, depth: 6.4 },
    instancingEligible: true,
    cullDistance: 240,
  },
  {
    id: 'hyrule_castle_gate',
    label: 'ハイラル城＆城門',
    emoji: '🏰',
    category: 'building',
    description: '白亜の城壁・青い尖塔・金の紋章がそびえる王国の象徴的な城。',
    defaultColor: '#f1f5f9',
    defaultAccent: '#1d4ed8',
    defaultSize: { width: 24.0, height: 26.0, depth: 14.0 },
    cullDistance: 360,
  },
  {
    id: 'gossip_stone',
    label: 'シーカーストーン',
    emoji: '👁️',
    category: 'gimmick',
    description: '蒼く輝く紋章が刻まれた雫型の古代石碑。剣で叩くと音色を奏でます。',
    defaultColor: '#94a3b8',
    defaultAccent: '#38bdf8',
    defaultSize: { width: 1.25, height: 1.85, depth: 1.1 },
    cullDistance: 200,
  },
  {
    id: 'grass_tuft',
    label: '刈れる草むら',
    emoji: '🌿',
    category: 'nature',
    description: '風に揺れる立体草むら。剣で刈ってルピーやハートを見つける定番ギミックに最適。',
    defaultColor: '#16a34a',
    defaultAccent: '#4ade80',
    defaultSize: { width: 1.15, height: 0.85, depth: 1.15 },
    cullDistance: 150,
  },
  {
    id: 'kokiri_signpost',
    label: 'コキリの道しるべ看板＆花',
    emoji: '🪧',
    category: 'nature',
    description: '古代文字が刻まれた木製立て札と、足元に咲く紫の森の野花クラスター。',
    defaultColor: '#b27d46',
    defaultAccent: '#9333ea',
    defaultSize: { width: 1.5, height: 1.75, depth: 1.1 },
    instancingEligible: true,
    cullDistance: 180,
  },
  {
    id: 'forest_lantern_arch',
    label: '森のランタンアーチ',
    emoji: '🏮',
    category: 'nature',
    description: '苔むした大木の枝アーチから暖かな琥珀色のどんぐりランタンが揺れる森の門。',
    defaultColor: '#5c3a1e',
    defaultAccent: '#f97316',
    defaultSize: { width: 8.2, height: 5.2, depth: 2.2 },
    cullDistance: 220,
  },
  {
    id: 'z_target_reticle',
    label: 'Z注目ロックオンマーカー',
    emoji: '🎯',
    category: 'gimmick',
    description: 'Z注目した敵の周囲を高速回転する赤金の立体ロックオン三角マーカー。',
    defaultColor: '#ef4444',
    defaultAccent: '#fef08a',
    defaultSize: { width: 2.1, height: 2.4, depth: 2.1 },
  },
  // --- アクション＆ストーリー共通 VFX プリセット ---
  {
    id: 'slash_arc',
    label: '剣閃アーク (斬撃軌跡)',
    emoji: '⚔️',
    category: 'gimmick',
    description: '白熱コアと外縁オーラが輝く三日月型の斬撃トレイル。コンボ・強攻撃の演出に最適。',
    defaultColor: '#38bdf8',
    defaultAccent: '#f8fafc',
    defaultSize: { width: 3.2, height: 0.35, depth: 3.2 },
  },
  {
    id: 'shockwave_ring',
    label: '衝撃波リング',
    emoji: '💥',
    category: 'gimmick',
    description: '地面へ広がって消える発光衝撃波リング。無双乱舞・ボス強打・着地演出に最適。',
    defaultColor: '#facc15',
    defaultAccent: '#f97316',
    defaultSize: { width: 4.5, height: 0.4, depth: 4.5 },
  },
  {
    id: 'story_beacon',
    label: '物語の光柱 (クエスト誘導)',
    emoji: '✨',
    category: 'adventure',
    description: '目的地や神殿を空から照らす透過光柱と回転する魔法陣・ダイヤマーカー。',
    defaultColor: '#38bdf8',
    defaultAccent: '#facc15',
    defaultSize: { width: 2.4, height: 14.0, depth: 2.4 },
    cullDistance: 360,
  },
  {
    id: 'aura_pillar',
    label: 'オーラ・パワー柱',
    emoji: '🔥',
    category: 'adventure',
    description: '渦巻く3連リングと光の円錐が立ち昇る覚醒・表彰台・聖剣演出用のオーラ。',
    defaultColor: '#facc15',
    defaultAccent: '#fb7185',
    defaultSize: { width: 2.8, height: 5.2, depth: 2.8 },
    cullDistance: 240,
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

const ODYSSEY_BUILDERS: Partial<Record<VisualPresetId, (entity: Entity) => VisualPresetRig>> = {
  odyssey_airship: buildOdysseyAirshipRig,
  power_moon: buildPowerMoonRig,
  cappy_hat: buildCappyHatRig,
  warp_pipe: buildWarpPipeRig,
  question_block: buildQuestionBlockRig,
  bouncy_frog: buildBouncyFrogRig,
  purple_coin: buildPurpleCoinRig,
};

const ACTION_VFX_BUILDERS: Partial<Record<VisualPresetId, (entity: Entity) => VisualPresetRig>> = {
  slash_arc: buildSlashArcRig,
  shockwave_ring: buildShockwaveRingRig,
  story_beacon: buildStoryBeaconRig,
  aura_pillar: buildAuraPillarRig,
};

const OCARINA_BUILDERS: Partial<Record<VisualPresetId, (entity: Entity) => VisualPresetRig>> = {
  master_sword_pedestal: buildMasterSwordPedestalRig,
  temple_of_time: buildTempleOfTimeRig,
  ocarina_chest: buildOcarinaChestRig,
  navi_fairy: buildNaviFairyRig,
  hyrule_rupee: buildHyruleRupeeRig,
  ceramic_pot: buildCeramicPotRig,
  heart_container: buildHeartContainerRig,
  sacred_torch: buildSacredTorchRig,
  gohma_boss: buildGohmaBossRig,
  great_deku_tree: buildGreatDekuTreeRig,
  kokiri_house: buildKokiriHouseRig,
  hyrule_castle_gate: buildHyruleCastleGateRig,
  gossip_stone: buildGossipStoneRig,
  grass_tuft: buildGrassTuftRig,
  kokiri_signpost: buildKokiriSignpostRig,
  forest_lantern_arch: buildForestLanternArchRig,
  z_target_reticle: buildZTargetReticleRig,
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

  let rig: VisualPresetRig | null;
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
        const odysseyBuilder = ODYSSEY_BUILDERS[preset];
        if (odysseyBuilder) {
          rig = odysseyBuilder(entity);
        } else {
          const vfxBuilder = ACTION_VFX_BUILDERS[preset];
          if (vfxBuilder) {
            rig = vfxBuilder(entity);
          } else {
            const ocarinaBuilder = OCARINA_BUILDERS[preset];
            if (ocarinaBuilder) {
              rig = ocarinaBuilder(entity);
            } else {
              return buildKartVisualRig(entity, options);
            }
          }
        }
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
  if (animateOdysseyVisualRig(rig, entity, elapsedTime, dt)) return;
  if (animateActionVfxRig(rig, entity, elapsedTime)) return;
  if (animateOcarinaVisualRig(rig, entity, elapsedTime)) return;
  animateKartVisualRig(rig, entity, elapsedTime, dt);
}

export function disposeVisualPresetRig(rig: VisualPresetRig): void {
  disposeKartVisualRig(rig);
}

export type { VisualPresetRig };
