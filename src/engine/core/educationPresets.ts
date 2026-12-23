export interface PhysicsFeelPreset {
  key: 'rubber' | 'ice' | 'bowling' | 'styrofoam';
  emoji: string;
  label: string;
  description: string;
  friction: number;
  restitution: number;
  gravityScale: number;
  lockRotations: boolean;
}

export const PHYSICS_FEEL_PRESETS: readonly PhysicsFeelPreset[] = [
  {
    key: 'rubber',
    emoji: '🏀',
    label: 'ゴムボール',
    description: 'よく弾み、回転しながら跳ね返る（反発 0.90 / 摩擦 0.70）',
    friction: 0.7,
    restitution: 0.9,
    gravityScale: 1.0,
    lockRotations: false,
  },
  {
    key: 'ice',
    emoji: '🧊',
    label: '氷',
    description: 'ツルツル滑って止まりにくい（摩擦 0.02 / 反発 0.05）',
    friction: 0.02,
    restitution: 0.05,
    gravityScale: 1.0,
    lockRotations: false,
  },
  {
    key: 'bowling',
    emoji: '🎳',
    label: 'ボーリング玉',
    description: '重く速く落ち、あまり弾まない（重力 2.2 / 反発 0.15）',
    friction: 0.2,
    restitution: 0.15,
    gravityScale: 2.2,
    lockRotations: false,
  },
  {
    key: 'styrofoam',
    emoji: '🪶',
    label: '発泡スチロール',
    description: '軽くフワッとゆっくり落ちる（重力 0.28 / 摩擦 0.65）',
    friction: 0.65,
    restitution: 0.25,
    gravityScale: 0.28,
    lockRotations: false,
  },
];

export interface EngineGlossaryEntry {
  clarity: string;
  unity: string;
  unreal: string;
  roleJa: string;
}

export const ENGINE_CONCEPT_GLOSSARY: readonly EngineGlossaryEntry[] = [
  { clarity: 'Entity', unity: 'GameObject', unreal: 'Actor', roleJa: '世界にあるモノ 1 つ分の入れ物' },
  { clarity: 'Behavior', unity: 'Component / MonoBehaviour', unreal: 'ActorComponent', roleJa: '動きやルールの部品（23種）' },
  { clarity: 'Scene', unity: 'Scene', unreal: 'Level / Map', roleJa: 'ステージ全体の配置と環境' },
  { clarity: 'Prefab', unity: 'Prefab', unreal: 'Blueprint Class', roleJa: '再利用できる設計図テンプレート' },
  { clarity: 'Script (Python)', unity: 'C# Script', unreal: 'Blueprint / C++', roleJa: '自由にルールを書くプログラム' },
  { clarity: 'Trigger', unity: 'Is Trigger', unreal: 'Overlap Volume', roleJa: '押し戻さず接触だけ検知する領域' },
  { clarity: 'Raycast', unity: 'Physics.Raycast', unreal: 'LineTraceByChannel', roleJa: '見えない光線で当たり判定を取る' },
  { clarity: 'SimpleAABB / Rapier', unity: 'PhysX', unreal: 'Chaos Physics', roleJa: '衝突・重力・反発を計算する物理エンジン' },
];
