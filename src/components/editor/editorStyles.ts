import type React from 'react';

export type GameKey = 'sandbox' | 'platformer' | 'demo' | 'kart';
export type PhysicsKey = 'aabb' | 'rapier';
export type UIExperienceMode = 'beginner' | 'standard' | 'engineer';

export const UI_EXPERIENCE_MODES: ReadonlyArray<{
  key: UIExperienceMode;
  label: string;
  emoji: string;
  help: string;
}> = [
  {
    key: 'beginner',
    label: '入門',
    emoji: '🌱',
    help: '基本の配置・カメラ・チュートリアルに絞った、迷わないシンプル画面です。',
  },
  {
    key: 'standard',
    label: '標準',
    emoji: '🧭',
    help: 'ゲーム制作に必要なパーツ・UI・ワールド設定をバランスよく表示します。',
  },
  {
    key: 'engineer',
    label: 'エンジニア',
    emoji: '🛠️',
    help: '物理エンジン切替・当たり判定可視化・Snap・パフォーマンス統計など全機能を表示します。',
  },
];
export type PartPresetKey =
  | 'floor'
  | 'box'
  | 'sphere'
  | 'cylinder'
  | 'cone'
  | 'capsule'
  | 'torus'
  | 'water'
  | 'road'
  | 'empty'
  | 'trigger'
  | 'light'
  | 'vfx'
  | 'model'
  | 'scriptNode'
  | 'voxel'
  | 'player'
  | 'coin'
  | 'jumpPad'
  | 'enemy'
  | 'switch'
  | 'goal'
  | 'voxelGrass'
  | 'voxelWood'
  | 'voxelPlanks'
  | 'voxelCobble'
  | 'voxelLeaves'
  | 'voxelGlass'
  | 'voxelGlow';

export type EditorTab = 'scene' | 'ui' | 'world' | 'tutorial';

export const PRIMITIVE_PRESETS: ReadonlyArray<readonly [PartPresetKey, string, string]> = [
  ['floor', '+ Floor', '動かない地面・足場ブロック（Static）を配置します。'],
  ['box', '+ Box', '汎用 3D ボックス（自動角丸付き）を配置します。'],
  ['sphere', '+ Sphere', '球体コライダー付きの汎用 3D スフィアを配置します。'],
  ['cylinder', '+ Cylinder', '木の幹・柱・台座などに使える円柱を配置します。'],
  ['cone', '+ Cone', '屋根・山・針葉樹などに使える円錐を配置します。'],
  ['capsule', '+ Capsule', '丸みのあるカプセル形状を配置します。'],
  ['torus', '+ Ring', 'ゴールリングや装飾に使えるトーラス（輪）を配置します。'],
  ['water', '💧 Water', '波・空の反射・波紋付きのリアル水面（池・海・川）を配置します。'],
  ['road', '🛣️ Road', '継ぎ目のない連続スプライン道路（コース）を配置します。Inspector でカーブや高さを編集できます。'],
  ['empty', '📁 Group', '見た目も当たり判定も持たない整理用の空グループ親ノードを配置します。'],
  ['trigger', '+ Trigger', 'すり抜けセンサー領域（Blueprint 付き）を配置します。'],
  ['light', '+ Light', '周囲を照らす点光源（PointLight）を配置します。'],
  ['vfx', '🔥 VFX', 'パーティクル発生装置（ParticleEmitter 付き）を配置します。'],
  ['model', '+ 3DModel', '手元の .glb / .gltf 3Dモデルを読み込めるスロットを配置します。'],
  ['scriptNode', '📜 Script', 'Python 3 (Pyodide) を直接書いて動かせる汎用 Script オブジェクトを配置します。'],
];

export const GAMEPLAY_PRESETS: ReadonlyArray<readonly [PartPresetKey, string, string]> = [
  ['player', '+ Player', 'キーボードで移動・ジャンプできる操作キャラ（PlayerControl 付き）を配置します。'],
  ['coin', '+ Coin', '触れるとスコア加算して消える回転コイン（Collectible + Spinner 付き）を配置します。'],
  ['jumpPad', '+ JumpPad', '踏むと高く飛び上がるジャンプ台（JumpPad 付き）を配置します。'],
  ['enemy', '+ Enemy', '往復移動し、上から踏んで倒せる敵（Patrol + Hazard 付き）を配置します。'],
  ['switch', '+ Switch', '踏むと指定名のオブジェクトを動かすスイッチ（TriggerAction 付き）を配置します。'],
  ['goal', '+ Goal', '触れるとステージクリアになるゴール地点（Goal 付き）を配置します。'],
];

export const panelStyle: React.CSSProperties = {
  width: 'clamp(310px, 34vw, 430px)',
  flexShrink: 0,
  height: '100%',
  background: '#161b26',
  borderLeft: '1px solid #263145',
  display: 'flex',
  flexDirection: 'column',
  overflowY: 'auto',
  overflowX: 'hidden',
  padding: 14,
  gap: 12,
  fontSize: 15,
  lineHeight: 1.45,
  userSelect: 'none',
};

export const sectionStyle: React.CSSProperties = {
  background: '#1d2433',
  border: '1px solid #2b374d',
  borderRadius: 8,
  padding: 12,
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
};

export const sectionTitleStyle: React.CSSProperties = {
  fontSize: 13,
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: 0.8,
  color: '#cbd5e1',
};

export const rowStyle: React.CSSProperties = {
  display: 'flex',
  gap: 6,
  flexWrap: 'wrap',
  alignItems: 'center',
};

export const inputStyle: React.CSSProperties = {
  width: '100%',
  background: '#0b101b',
  color: '#f1f5f9',
  border: '1px solid #334155',
  borderRadius: 5,
  padding: '6px 8px',
  fontSize: 14,
};

export const labelStyle: React.CSSProperties = {
  fontSize: 13,
  color: '#cbd5e1',
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  flex: 1,
  minWidth: 64,
};

export function buttonStyle(active = false, disabled = false): React.CSSProperties {
  return {
    flex: 1,
    minWidth: 64,
    padding: '7px 10px',
    borderRadius: 6,
    border: `1px solid ${active ? '#38bdf8' : '#334155'}`,
    background: active ? '#0c4a6e' : '#0f172a',
    color: disabled ? '#64748b' : '#f1f5f9',
    cursor: disabled ? 'not-allowed' : 'pointer',
    fontSize: 14,
    lineHeight: 1.25,
    fontWeight: 600,
    opacity: disabled ? 0.55 : 1,
  };
}

export function parseNum(value: string, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}
