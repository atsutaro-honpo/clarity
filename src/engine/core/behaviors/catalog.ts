import { type EntityComponentData, generateEntityId } from '../Entity';
import { SCRIPT_TEMPLATES, type ScriptBehavior } from '../ScriptRuntime';
import type {
  BehaviorCatalogItem,
  BehaviorKey,
  BehaviorPackId,
  BehaviorPackMeta,
  BlueprintBehavior,
  BotAIBehavior,
  BuildGridBehavior,
  ChaseBehavior,
  ChaseCameraBehavior,
  CollectibleBehavior,
  GoalBehavior,
  HazardBehavior,
  HealthBehavior,
  JumpPadBehavior,
  LookAtBehavior,
  ParticleEmitterBehavior,
  PathFollowerBehavior,
  PatrolBehavior,
  PlayerControlBehavior,
  ProjectileBehavior,
  SafeZoneBehavior,
  SoundSourceBehavior,
  SpawnerBehavior,
  SpinnerBehavior,
  TriggerActionBehavior,
  VoxelBuilderBehavior,
} from './types';

export const ALL_BEHAVIOR_PACKS: readonly BehaviorPackId[] = ['core', 'voxel', 'royale'];

export const BEHAVIOR_PACK_META: Record<BehaviorPackId, BehaviorPackMeta> = {
  core: {
    id: 'core',
    label: 'Core (汎用プリミティブ)',
    description: 'ジャンルを問わず使える最小コア。AI-Native 生成のデフォルト推奨セット。',
    isCore: true,
  },
  voxel: {
    id: 'voxel',
    label: 'Pack: Voxel / Craft',
    description: 'ボクセル破壊・設置・ホットバー建築向け拡張パック。',
    isCore: false,
  },
  royale: {
    id: 'royale',
    label: 'Pack: Battle Royale',
    description: 'グリッド建築・縮小ストーム・自律4状態BOT向け拡張パック。',
    isCore: false,
  },
};

export const BEHAVIOR_CATALOG: readonly BehaviorCatalogItem[] = [
  {
    key: 'playerControl',
    pack: 'core',
    label: 'Player Control',
    description: 'キーボード操作で移動・ジャンプするプレイヤー機能',
    minUIMode: 'beginner',
    createDefault: (): PlayerControlBehavior => ({
      mode: 'platformer',
      moveSpeed: 7,
      jumpForce: 12.2,
      flyMode: false,
    }),
  },
  {
    key: 'voxelBuilder',
    pack: 'voxel',
    label: 'Voxel Builder (マイクラ建築)',
    description: 'FPS視点で左クリック破壊・右クリック設置・1〜9ブロック切替を行う',
    minUIMode: 'standard',
    createDefault: (): VoxelBuilderBehavior => ({
      activeBlock: 'grass',
      allowBreak: true,
      allowPlace: true,
    }),
  },
  {
    key: 'patrol',
    pack: 'core',
    label: 'Patrol (往復移動)',
    description: '指定軸に沿って一定範囲を自動往復する',
    minUIMode: 'beginner',
    createDefault: (): PatrolBehavior => ({
      axis: 'x',
      range: 3,
      speed: 2.2,
      dir: 1,
    }),
  },
  {
    key: 'chase',
    pack: 'core',
    label: 'Chase AI (追跡)',
    description: '索敵範囲内のターゲット（player等）を自動で追いかける',
    minUIMode: 'standard',
    createDefault: (): ChaseBehavior => ({
      targetTag: 'player',
      detectRange: 9,
      stopDistance: 0.9,
      speed: 3.6,
      chase3D: true,
    }),
  },
  {
    key: 'lookAt',
    pack: 'core',
    label: 'LookAt AI (視線追従)',
    description: 'ターゲット（player等）の方向を滑らかに向き続ける（タレット・彫像向け）',
    minUIMode: 'standard',
    createDefault: (): LookAtBehavior => ({
      targetTag: 'player',
      speed: 6,
      lockPitch: true,
    }),
  },
  {
    key: 'particleEmitter',
    pack: 'core',
    label: 'Particle Emitter (ミニNiagara VFX)',
    description: '炎・魔法・火花などのパーティクルを継続放出する',
    minUIMode: 'standard',
    createDefault: (): ParticleEmitterBehavior => ({
      color: '#fb923c',
      rate: 12,
      speed: 3.5,
      size: 0.25,
      life: 0.65,
      spreadZ: 2.0,
      active: true,
    }),
  },
  {
    key: 'soundSource',
    pack: 'core',
    label: '3D Sound Source (空間オーディオ)',
    description: 'プレイヤーとの距離減衰・左右パン付きで 3D 効果音を鳴らす',
    minUIMode: 'standard',
    createDefault: (): SoundSourceBehavior => ({
      frequency: 440,
      interval: 0.85,
      maxDistance: 16,
      active: true,
    }),
  },
  {
    key: 'spinner',
    pack: 'core',
    label: 'Spinner (回転)',
    description: '継続的に回転アニメーションさせる',
    minUIMode: 'beginner',
    createDefault: (): SpinnerBehavior => ({
      speedX: 0,
      speedY: 3,
      speedZ: 0,
    }),
  },
  {
    key: 'jumpPad',
    pack: 'core',
    label: 'Jump Pad (ジャンプ台)',
    description: '触れたプレイヤーを大きく上へ跳ね上げる',
    minUIMode: 'beginner',
    createDefault: (): JumpPadBehavior => ({
      bounceForce: 17,
    }),
  },
  {
    key: 'collectible',
    pack: 'core',
    label: 'Collectible (コイン/アイテム)',
    description: 'プレイヤーが触れるとスコア加算・効果音・パーティクル発生',
    minUIMode: 'beginner',
    createDefault: (): CollectibleBehavior => ({
      score: 100,
      destroyOnCollect: true,
    }),
  },
  {
    key: 'hazard',
    pack: 'core',
    label: 'Hazard (敵/トゲ)',
    description: '触れるとゲームオーバー（上から踏んで撃破も設定可能）',
    minUIMode: 'beginner',
    createDefault: (): HazardBehavior => ({
      stompToDefeat: true,
      stompBounce: 9.5,
      score: 250,
    }),
  },
  {
    key: 'goal',
    pack: 'core',
    label: 'Goal (ゴール)',
    description: 'プレイヤーが触れるとステージクリア',
    minUIMode: 'beginner',
    createDefault: (): GoalBehavior => ({
      requireAllCollectibles: false,
      bonusScore: 500,
      nextLevel: '',
    }),
  },
  {
    key: 'triggerAction',
    pack: 'core',
    label: 'Trigger Action (スイッチ連携)',
    description: '触れたら指定 Name の Entity を消す・動かす・揺らす',
    minUIMode: 'beginner',
    createDefault: (): TriggerActionBehavior => ({
      targetName: 'Door',
      action: 'moveUp',
      amount: 3,
      once: true,
      triggered: false,
    }),
  },
  {
    key: 'spawner',
    pack: 'core',
    label: 'Spawner / Shooter (弾発射・生成)',
    description: '指定キー（例: KeyF）で弾または Prefab を発射・生成する',
    minUIMode: 'standard',
    createDefault: (): SpawnerBehavior => ({
      key: 'KeyF',
      prefabName: '',
      aimMode: 'facing',
      speedX: 14,
      speedY: 0,
      speedZ: 0,
      cooldown: 0.25,
      lifetime: 2.0,
      destroyTargetTag: 'enemy',
      cooldownTimer: 0,
    }),
  },
  {
    key: 'projectile',
    pack: 'core',
    label: 'Projectile (弾・寿命付き)',
    description: '一定時間で消滅し、対象タグの敵を撃破する',
    minUIMode: 'standard',
    createDefault: (): ProjectileBehavior => ({
      lifetime: 2.0,
      destroyOnHit: true,
      destroyTargetTag: 'enemy',
      score: 150,
    }),
  },
  {
    key: 'blueprint',
    pack: 'core',
    label: 'Mini-Blueprint (変数・IF・連鎖)',
    description: 'イベント・IF条件・遅延アクション連鎖をノーコードで組む',
    minUIMode: 'standard',
    createDefault: (): BlueprintBehavior => ({
      rules: [
        {
          id: generateEntityId('rule'),
          event: 'onTouchPlayer',
          once: true,
          actions: [
            { type: 'addVar', variable: 'keys', amount: 1 },
            { type: 'playSound', sound: 'coin' },
            { type: 'destroySelf' },
          ],
        },
      ],
    }),
  },
  {
    key: 'script',
    pack: 'core',
    label: 'Custom Script (Python)',
    description: 'on_start / on_update / on_collide を Python 3 (Pyodide) で書いて自由な動作を実装する',
    minUIMode: 'engineer',
    createDefault: (): ScriptBehavior => ({
      code: SCRIPT_TEMPLATES[0].code,
      enabled: true,
      language: 'python',
    }),
  },
  {
    key: 'chaseCamera',
    pack: 'core',
    label: 'Chase Camera (背後追従・FOV)',
    description: 'この Entity の背後を滑らかに追従し、速度に応じて FOV を変化させる汎用カメラ',
    minUIMode: 'standard',
    createDefault: (): ChaseCameraBehavior => ({
      distance: 9.5,
      height: 4.0,
      lookAhead: 7.0,
      baseFov: 52,
      maxFov: 70,
      stiffness: 10,
      lookBackKey: 'KeyC',
    }),
  },
  {
    key: 'pathFollower',
    pack: 'core',
    label: 'Path Follower (スプライン経路移動)',
    description: '複数の通過点からなる 3D スプライン経路に沿って滑らかに移動する',
    minUIMode: 'engineer',
    createDefault: (): PathFollowerBehavior => ({
      points: [
        { x: -6, y: 0, z: 0 },
        { x: 0, y: 2, z: -6 },
        { x: 6, y: 0, z: 0 },
        { x: 0, y: 0, z: 6 },
      ],
      speed: 5.5,
      loop: true,
      orientToPath: true,
    }),
  },
  {
    key: 'health',
    pack: 'core',
    label: 'Health (体力・シールド)',
    description: 'HP・シールド・チーム誤射防止・無敵時間・撃破イベントを持つ共通ダメージ受付',
    minUIMode: 'beginner',
    createDefault: (): HealthBehavior => ({
      maxHp: 100,
      hp: 100,
      maxShield: 0,
      shield: 0,
      team: 'neutral',
      invincibleTime: 0,
      destroyOnZero: true,
      onZeroEvent: 'score+100',
      damageParticle: '',
      showWorldHpBar: true,
    }),
  },
  {
    key: 'buildGrid',
    pack: 'royale',
    label: 'Build Grid (建築グリッド)',
    description: '4m×3m グリッドスナップ建築（壁/床/階段・資材消費・重複防止・半透明ゴースト）',
    minUIMode: 'beginner',
    createDefault: (): BuildGridBehavior => ({
      enabled: true,
      active: true,
      cellSize: 4,
      wallHeight: 3,
      maxDistance: 14,
      mode: 'wall',
      materialTag: 'wood',
      costVariable: 'wood',
      costAmount: 10,
      buildKey: 'MouseRight',
      rotateKey: 'KeyR',
      toggleKey: 'KeyQ',
      showGridOverlay: true,
    }),
  },
  {
    key: 'safeZone',
    pack: 'royale',
    label: 'Safe Zone (縮小ストーム)',
    description: '時間経過で縮小する安全地帯とゾーン外継続ダメージ（シールド貫通）',
    minUIMode: 'beginner',
    createDefault: (): SafeZoneBehavior => ({
      centerX: 0,
      centerZ: 0,
      startRadius: 80,
      endRadius: 10,
      waitSeconds: 10,
      shrinkSeconds: 60,
      damagePerSecond: 5,
      targetTags: ['player', 'enemy'],
      visualColor: '#38bdf8',
    }),
  },
  {
    key: 'botAI',
    pack: 'royale',
    label: 'Bot AI (自律4状態FSM)',
    description: '被弾防御建築(DEFEND)・安全地帯移動(ROTATE)・交戦(COMBAT)・巡回(ROAM)を行う自律BOT',
    minUIMode: 'beginner',
    createDefault: (): BotAIBehavior => ({
      skillPreset: 'normal',
      moveSpeed: 5.5,
      sightRange: 35,
      attackRange: 25,
      fireInterval: 0.7,
      aimSpreadDeg: 6,
      buildOnHitChance: 0.6,
      buildCooldown: 6.0,
      damage: 12,
      targetTags: ['player'],
      showThoughtBubble: true,
    }),
  },
];

export const CORE_BEHAVIOR_CATALOG: readonly BehaviorCatalogItem[] = BEHAVIOR_CATALOG.filter(
  (item) => item.pack === 'core'
);

export const GENRE_BEHAVIOR_CATALOG: readonly BehaviorCatalogItem[] = BEHAVIOR_CATALOG.filter(
  (item) => item.pack !== 'core'
);

export function getBehaviorCatalogByPack(pack: BehaviorPackId): readonly BehaviorCatalogItem[] {
  return BEHAVIOR_CATALOG.filter((item) => item.pack === pack);
}

export function getBehaviorCatalogForPacks(
  packs: readonly BehaviorPackId[]
): readonly BehaviorCatalogItem[] {
  const allowed = new Set(packs);
  return BEHAVIOR_CATALOG.filter((item) => allowed.has(item.pack));
}

export function getBehaviorPack(key: BehaviorKey): BehaviorPackId {
  const item = BEHAVIOR_CATALOG.find((b) => b.key === key);
  if (!item) {
    throw new Error(`Unknown behavior key: ${key}`);
  }
  return item.pack;
}

export function createDefaultBehavior(key: BehaviorKey): EntityComponentData {
  const item = BEHAVIOR_CATALOG.find((b) => b.key === key);
  if (!item) {
    throw new Error(`Unknown behavior key: ${key}`);
  }
  return item.createDefault();
}
