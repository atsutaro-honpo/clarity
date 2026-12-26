import {
  CHARACTER_PRESETS,
  type CharacterAppearance,
  type SceneJSON,
  normalizeCharacterAppearance,
} from '../engine';
import { createOpenWorldHighlandsQuestScene } from '../games/scenes/OpenWorldQuestScene';

export interface AIStudioBlueprint {
  id: string;
  emoji: string;
  title: string;
  subtitle: string;
  badge: string;
  promptHintJa: string;
  visuals?: {
    bloomEnabled?: boolean;
    realisticWater?: boolean;
    realisticEnvironment?: boolean;
  };
  scene: SceneJSON;
}

function charFromPreset(presetId: string, overrides: Partial<CharacterAppearance> = {}): CharacterAppearance {
  const found = CHARACTER_PRESETS.find((p) => p.id === presetId);
  if (!found) {
    throw new Error(`Unknown CHARACTER_PRESET: ${presetId}`);
  }
  return normalizeCharacterAppearance({
    ...found.appearance,
    ...overrides,
    presetId: found.id,
  });
}

function baseTransform(
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  depth: number,
  rotationY = 0
) {
  return {
    x,
    y,
    z,
    rotationX: 0,
    rotationY,
    rotationZ: 0,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
    width,
    height,
    depth,
  };
}

const DINO_PLAYER_SCRIPT = `import math

def on_start(self, ctx, state):
    state["warned"] = False
    ctx.set_hud({"message": "🦖 恐竜をかわしてコイン5枚とゴールを目指せ！"})

def on_update(self, ctx, dt, collisions, state):
    hud = ctx.get_hud()
    phase = hud.get("phase", "playing")
    if phase != "playing":
        return
    dino = ctx.scene.find_one_by_tag("enemy")
    if dino is None:
        return
    dx = self.transform.x - dino.transform.x
    dz = self.transform.z - dino.transform.z
    dist = math.sqrt(dx * dx + dz * dz)
    if dist < 9.0:
        if not state["warned"]:
            state["warned"] = True
            ctx.set_hud({"message": "⚠️ 恐竜が近い！ジャンプ台やオアシス側へ逃げろ！"})
    elif state["warned"] and dist > 12.0:
        state["warned"] = False
        ctx.set_hud({"message": "🦖 恐竜をかわしてコイン5枚とゴールを目指せ！"})
`;

const MEADOW_PLAYER_SCRIPT = `def on_start(self, ctx, state):
    ctx.set_variable("herded", 0)
    ctx.set_hud({"message": "🐑 動物たちを観察しながらゴールデンアップルを集めよう！"})

def on_update(self, ctx, dt, collisions, state):
    animals = ctx.scene.find_by_tag("animal")
    in_pen = 0
    for a in animals:
        if abs(a.transform.x) <= 12.0 and -16.0 <= a.transform.z <= 2.0:
            in_pen += 1
    if ctx.get_variable("herded") != in_pen:
        ctx.set_variable("herded", in_pen)
    hud = ctx.get_hud()
    if hud.get("phase", "playing") == "playing":
        ctx.set_hud({"message": f"🐑 牧場の動物: {in_pen}/{len(animals)} 頭"})
`;

const KAIJU_PLAYER_SCRIPT = `import math

def on_start(self, ctx, state):
    state["cooldown"] = 0.0
    state["won"] = False
    ctx.set_variable("boss_hp", 120)
    ctx.set_variable("boss_max_hp", 120)
    ctx.set_hud({"message": "⚡ [F] キーでネオンビーム発射！怪獣を倒せ！"})

def on_update(self, ctx, dt, collisions, state):
    if state["cooldown"] > 0.0:
        state["cooldown"] = max(0.0, state["cooldown"] - dt)

    boss = ctx.scene.find_one_by_tag("enemy")
    if boss is None:
        ctx.set_variable("boss_hp", 0)
        if not state["won"]:
            state["won"] = True
            ctx.sound.play_clear()
            ctx.set_hud({"phase": "clear", "message": "🏆 ネオン怪獣を撃破した！"})
        return

    try:
        hp = boss.components.health.hp
    except Exception:
        hp = 0
    ctx.set_variable("boss_hp", int(hp))

    if ctx.input.was_pressed("KeyF") and state["cooldown"] <= 0.0:
        state["cooldown"] = 0.25
        origin = {"x": self.transform.x, "y": self.transform.y + 0.5, "z": self.transform.z}
        dx = boss.transform.x - origin["x"]
        dy = (boss.transform.y + 0.3) - origin["y"]
        dz = boss.transform.z - origin["z"]
        length = math.sqrt(dx * dx + dy * dy + dz * dz)
        if length < 0.001:
            return
        direction = {"x": dx / length, "y": dy / length, "z": dz / length}
        ctx.particles.emit({
            "x": origin["x"] + direction["x"] * 1.2,
            "y": origin["y"] + direction["y"] * 1.2,
            "z": origin["z"] + direction["z"] * 1.2,
            "count": 10,
            "color": "#38bdf8",
            "speed": 7.0,
            "size": 0.28,
            "life": 0.35,
            "gravity": 0.0,
        })
        hit = ctx.raycast(origin, direction, {"maxDistance": 36.0, "excludeIds": [self.id]})
        if hit is not None and hit.entity.tag == "enemy":
            apply_damage(hit.entity, 20, "player", ctx)
            ctx.shake_camera(0.28, 0.16)
            ctx.particles.emit({
                "x": hit.point.x,
                "y": hit.point.y,
                "z": hit.point.z,
                "count": 16,
                "color": "#22d3ee",
                "speed": 6.5,
                "size": 0.35,
                "life": 0.45,
                "gravity": -2.0,
            })
`;

export const AI_STUDIO_BLUEPRINTS: readonly AIStudioBlueprint[] = [
  {
    id: 'dino_escape',
    emoji: '🦖',
    title: '恐竜サバイバル遺跡',
    subtitle: '夕焼けの草原オアシスで T-Rex をかわしてコインとゴールを狙う 3D アクション',
    badge: 'beast + Water + Python',
    promptHintJa: '夕焼けの遺跡とオアシスがあり、恐竜(trex)から逃げながらコイン5枚を集めてゴールする3Dゲームを作って',
    visuals: { bloomEnabled: true, realisticWater: true, realisticEnvironment: true },
    scene: {
      version: 2,
      environment: {
        backgroundColor: '#ea580c',
        skyPreset: 'sunset',
        bgmPreset: 'adventure',
        fogEnabled: true,
        fogColor: '#fdba74',
        fogNear: 38,
        fogFar: 145,
        ambientIntensity: 0.68,
      },
      entities: [
        {
          id: 'dino_ground',
          name: 'Ruins Ground',
          tag: 'terrain',
          transform: baseTransform(0, -0.5, 0, 64, 1, 64),
          renderable: { type: 'box3d', color: '#84cc16' },
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 0,
          isStatic: true,
          isTrigger: false,
        },
        {
          id: 'dino_oasis',
          name: 'Oasis Water',
          tag: 'water',
          transform: baseTransform(12, 0.08, -4, 14, 0.2, 12),
          renderable: { type: 'box3d', color: '#06b6d4', opacity: 0.85 },
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 0,
          isStatic: true,
          isTrigger: true,
        },
        {
          id: 'dino_player',
          name: 'Hero Knight',
          tag: 'player',
          transform: baseTransform(0, 0.9, 14, 0.9, 1.8, 0.75, Math.PI),
          renderable: {
            type: 'character3d',
            color: '#2563eb',
            character: charFromPreset('heroic_knight'),
          },
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 1,
          isStatic: false,
          isTrigger: false,
          components: {
            playerControl: { mode: '3d', moveSpeed: 8.5, jumpForce: 12.6, flyMode: false },
            script: { enabled: true, language: 'python', code: DINO_PLAYER_SCRIPT },
          },
        },
        {
          id: 'dino_trex',
          name: 'T-Rex Chaser',
          tag: 'enemy',
          transform: baseTransform(-8, 1.25, -4, 1.6, 2.5, 2.0),
          renderable: {
            type: 'character3d',
            color: '#16a34a',
            character: charFromPreset('trex'),
          },
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 1,
          isStatic: false,
          isTrigger: false,
          components: {
            chase: {
              targetTag: 'player',
              detectRange: 22,
              stopDistance: 1.0,
              speed: 3.1,
              chase3D: true,
            },
            hazard: { stompToDefeat: false, stompBounce: 8.5, score: 300 },
          },
        },
        {
          id: 'dino_jumppad',
          name: 'Stone Jump Pad',
          tag: 'gimmick',
          transform: baseTransform(-10, 0.25, 8, 2.8, 0.5, 2.8),
          renderable: {
            type: 'cylinder3d',
            color: '#f59e0b',
            emissive: '#f59e0b',
            emissiveIntensity: 0.65,
          },
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 0,
          isStatic: true,
          isTrigger: false,
          components: { jumpPad: { bounceForce: 16 } },
        },
        {
          id: 'dino_pillar_l',
          name: 'Ruin Pillar West',
          tag: 'prop',
          transform: baseTransform(-14, 3.0, -14, 2.4, 6.0, 2.4),
          renderable: { type: 'box3d', color: '#a8a29e' },
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 0,
          isStatic: true,
          isTrigger: false,
        },
        {
          id: 'dino_pillar_r',
          name: 'Ruin Pillar East',
          tag: 'prop',
          transform: baseTransform(14, 3.0, -14, 2.4, 6.0, 2.4),
          renderable: { type: 'box3d', color: '#a8a29e' },
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 0,
          isStatic: true,
          isTrigger: false,
        },
        ...[
          [-4, 1.0, 8],
          [4, 1.0, 5],
          [0, 1.0, 0],
          [6, 1.0, -9],
          [-6, 1.0, -12],
        ].map(([x, y, z], idx) => ({
          id: `dino_coin_${idx + 1}`,
          name: `Relic Coin ${idx + 1}`,
          tag: 'coin',
          transform: baseTransform(x, y, z, 0.9, 0.9, 0.9),
          renderable: {
            type: 'torus3d' as const,
            color: '#facc15',
            metalness: 0.75,
            roughness: 0.2,
            emissive: '#eab308',
            emissiveIntensity: 0.35,
          },
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 0,
          isStatic: true,
          isTrigger: true,
          components: {
            collectible: { score: 100, destroyOnCollect: true },
            spinner: { speedX: 0, speedY: 2.8, speedZ: 0 },
          },
        })),
        {
          id: 'dino_goal',
          name: 'Sanctuary Goal',
          tag: 'goal',
          transform: baseTransform(0, 1.5, -20, 3.0, 3.0, 3.0),
          renderable: {
            type: 'box3d',
            color: '#10b981',
            emissive: '#10b981',
            emissiveIntensity: 0.7,
            opacity: 0.85,
          },
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 0,
          isStatic: true,
          isTrigger: true,
          components: {
            goal: { requireAllCollectibles: false, bonusScore: 500, nextLevel: '' },
          },
        },
      ],
      uiWidgets: [
        {
          id: 'dino_banner',
          type: 'label',
          label: '🦖 恐竜サバイバル遺跡',
          x: 50,
          y: 12,
          color: 'rgba(15, 23, 42, 0.78)',
          textColor: '#fef3c7',
          fontSize: 14,
        },
      ],
    },
  },
  {
    id: 'meadow_herder',
    emoji: '🐑',
    title: 'もこもこ牧場ダッシュ',
    subtitle: '白羊・ピンク羊・山ヤギが歩き回る青空牧場でアイテムを集める和みワールド',
    badge: 'animal + Surface + Python',
    promptHintJa: '白羊・ピンク羊・山ヤギがいる明るい牧場で、木や柵に囲まれたエリアを冒険するゲームを作って',
    visuals: { bloomEnabled: false, realisticWater: true, realisticEnvironment: true },
    scene: {
      version: 2,
      environment: {
        backgroundColor: '#60a5fa',
        skyPreset: 'day',
        bgmPreset: 'chill',
        fogEnabled: true,
        fogColor: '#bae6fd',
        fogNear: 50,
        fogFar: 180,
        ambientIntensity: 0.85,
      },
      entities: [
        {
          id: 'meadow_ground',
          name: 'Meadow Grass',
          tag: 'terrain',
          transform: baseTransform(0, -0.5, 0, 68, 1, 68),
          renderable: { type: 'box3d', color: '#4ade80' },
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 0,
          isStatic: true,
          isTrigger: false,
        },
        {
          id: 'meadow_pond',
          name: 'Pasture Pond',
          tag: 'water',
          transform: baseTransform(-16, 0.08, 6, 12, 0.2, 10),
          renderable: { type: 'box3d', color: '#38bdf8', opacity: 0.85 },
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 0,
          isStatic: true,
          isTrigger: true,
        },
        {
          id: 'meadow_player',
          name: 'Pasture Runner',
          tag: 'player',
          transform: baseTransform(0, 0.9, 14, 0.9, 1.8, 0.75, Math.PI),
          renderable: {
            type: 'character3d',
            color: '#f97316',
            character: charFromPreset('street_runner'),
          },
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 1,
          isStatic: false,
          isTrigger: false,
          components: {
            playerControl: { mode: '3d', moveSpeed: 8.2, jumpForce: 12.2, flyMode: false },
            script: { enabled: true, language: 'python', code: MEADOW_PLAYER_SCRIPT },
          },
        },
        {
          id: 'meadow_sheep_white',
          name: 'Fluffy White Sheep',
          tag: 'animal',
          transform: baseTransform(-4, 0.6, -6, 0.9, 1.15, 1.25),
          renderable: {
            type: 'character3d',
            color: '#f8fafc',
            character: charFromPreset('sheep_white'),
          },
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 1,
          isStatic: false,
          isTrigger: false,
          components: {
            patrol: { axis: 'x', range: 4, speed: 1.5, dir: 1 },
          },
        },
        {
          id: 'meadow_sheep_pink',
          name: 'Pink Sheep',
          tag: 'animal',
          transform: baseTransform(4, 0.6, -9, 0.9, 1.15, 1.25),
          renderable: {
            type: 'character3d',
            color: '#f9a8d4',
            character: charFromPreset('sheep_pink'),
          },
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 1,
          isStatic: false,
          isTrigger: false,
          components: {
            patrol: { axis: 'z', range: 3.5, speed: 1.4, dir: -1 },
          },
        },
        {
          id: 'meadow_goat',
          name: 'Mountain Goat',
          tag: 'animal',
          transform: baseTransform(0, 0.6, -3, 0.9, 1.15, 1.25),
          renderable: {
            type: 'character3d',
            color: '#e5e7eb',
            character: charFromPreset('mountain_goat'),
          },
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 1,
          isStatic: false,
          isTrigger: false,
          components: {
            patrol: { axis: 'x', range: 5, speed: 2.0, dir: -1 },
          },
        },
        {
          id: 'meadow_fence_back',
          name: 'Pasture Fence North',
          tag: 'prop',
          transform: baseTransform(0, 0.75, -17, 26, 1.5, 0.6),
          renderable: { type: 'box3d', color: '#92400e' },
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 0,
          isStatic: true,
          isTrigger: false,
        },
        {
          id: 'meadow_fence_left',
          name: 'Pasture Fence West',
          tag: 'prop',
          transform: baseTransform(-13, 0.75, -7, 0.6, 1.5, 20),
          renderable: { type: 'box3d', color: '#92400e' },
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 0,
          isStatic: true,
          isTrigger: false,
        },
        {
          id: 'meadow_fence_right',
          name: 'Pasture Fence East',
          tag: 'prop',
          transform: baseTransform(13, 0.75, -7, 0.6, 1.5, 20),
          renderable: { type: 'box3d', color: '#92400e' },
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 0,
          isStatic: true,
          isTrigger: false,
        },
        ...[
          [18, -10],
          [18, 8],
          [-20, -14],
        ].flatMap(([tx, tz], idx) => [
          {
            id: `meadow_tree_trunk_${idx + 1}`,
            name: `Tree Trunk ${idx + 1}`,
            tag: 'prop',
            transform: baseTransform(tx, 1.5, tz, 0.9, 3.0, 0.9),
            renderable: { type: 'cylinder3d' as const, color: '#78350f' },
            vx: 0,
            vy: 0,
            vz: 0,
            gravityScale: 0,
            isStatic: true,
            isTrigger: false,
          },
          {
            id: `meadow_tree_crown_${idx + 1}`,
            name: `Tree Crown ${idx + 1}`,
            tag: 'prop',
            transform: baseTransform(tx, 4.2, tz, 3.2, 3.0, 3.2),
            renderable: { type: 'sphere3d' as const, color: '#15803d' },
            vx: 0,
            vy: 0,
            vz: 0,
            gravityScale: 0,
            isStatic: true,
            isTrigger: false,
          },
        ]),
        ...[
          [-5, 1.0, 6],
          [5, 1.0, 6],
          [-8, 1.0, -12],
          [8, 1.0, -12],
        ].map(([x, y, z], idx) => ({
          id: `meadow_apple_${idx + 1}`,
          name: `Golden Apple ${idx + 1}`,
          tag: 'coin',
          transform: baseTransform(x, y, z, 0.8, 0.8, 0.8),
          renderable: {
            type: 'sphere3d' as const,
            color: '#facc15',
            metalness: 0.5,
            roughness: 0.25,
          },
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 0,
          isStatic: true,
          isTrigger: true,
          components: {
            collectible: { score: 150, destroyOnCollect: true },
            spinner: { speedX: 0, speedY: 2.0, speedZ: 0 },
          },
        })),
      ],
      variables: {
        herded: 0,
      },
      uiWidgets: [
        {
          id: 'meadow_count_label',
          type: 'label',
          label: '🐑 牧場の動物',
          bindVariable: 'herded',
          x: 50,
          y: 12,
          color: 'rgba(6, 78, 59, 0.78)',
          textColor: '#ecfdf5',
          fontSize: 14,
        },
      ],
    },
  },
  {
    id: 'kaiju_arena',
    emoji: '⚡',
    title: 'ネオン怪獣アリーナ',
    subtitle: '夜の Bloom アリーナでネオン怪獣ボスを Raycast ビーム（F キー）で討伐！',
    badge: 'Bloom + Raycast + HP',
    promptHintJa: '夜のネオンアリーナで、巨大怪獣ボス(kaiju_neon)に F キーの Raycast ビームを当てて HP を削り倒すボス戦を作って',
    visuals: { bloomEnabled: true, realisticWater: false, realisticEnvironment: true },
    scene: {
      version: 2,
      environment: {
        backgroundColor: '#020617',
        skyPreset: 'night',
        bgmPreset: 'dungeon',
        fogEnabled: true,
        fogColor: '#0f172a',
        fogNear: 35,
        fogFar: 130,
        ambientIntensity: 0.48,
      },
      entities: [
        {
          id: 'kaiju_floor',
          name: 'Neon Arena Deck',
          tag: 'terrain',
          transform: baseTransform(0, -0.5, 0, 56, 1, 56),
          renderable: { type: 'box3d', color: '#1e293b', metalness: 0.35, roughness: 0.65 },
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 0,
          isStatic: true,
          isTrigger: false,
        },
        {
          id: 'kaiju_player',
          name: 'Beam Knight',
          tag: 'player',
          transform: baseTransform(0, 0.9, 13, 0.9, 1.8, 0.75, Math.PI),
          renderable: {
            type: 'character3d',
            color: '#38bdf8',
            character: charFromPreset('heroic_knight'),
          },
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 1,
          isStatic: false,
          isTrigger: false,
          components: {
            playerControl: { mode: '3d', moveSpeed: 9.0, jumpForce: 12.6, flyMode: false },
            script: { enabled: true, language: 'python', code: KAIJU_PLAYER_SCRIPT },
          },
        },
        {
          id: 'kaiju_boss',
          name: 'Neon Kaiju',
          tag: 'enemy',
          transform: baseTransform(0, 1.5, -8, 2.2, 3.0, 2.4),
          renderable: {
            type: 'character3d',
            color: '#06b6d4',
            character: charFromPreset('kaiju_neon'),
          },
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 1,
          isStatic: false,
          isTrigger: false,
          components: {
            health: {
              maxHp: 120,
              hp: 120,
              maxShield: 0,
              shield: 0,
              team: 'enemy',
              invincibleTime: 0.12,
              destroyOnZero: true,
              onZeroEvent: 'score+1000',
              damageParticle: '#22d3ee',
              showWorldHpBar: true,
            },
            patrol: { axis: 'x', range: 8, speed: 2.8, dir: 1 },
          },
        },
        ...[
          [-16, -16],
          [16, -16],
          [-16, 16],
          [16, 16],
        ].map(([x, z], idx) => ({
          id: `kaiju_pylon_${idx + 1}`,
          name: `Neon Pylon ${idx + 1}`,
          tag: 'prop',
          transform: baseTransform(x, 4.0, z, 1.6, 8.0, 1.6),
          renderable: {
            type: 'cylinder3d' as const,
            color: '#0ea5e9',
            emissive: idx % 2 === 0 ? '#38bdf8' : '#a855f7',
            emissiveIntensity: 1.5,
            metalness: 0.4,
            roughness: 0.3,
          },
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 0,
          isStatic: true,
          isTrigger: false,
        })),
      ],
      variables: {
        boss_hp: 120,
        boss_max_hp: 120,
      },
      uiWidgets: [
        {
          id: 'kaiju_hp_bar',
          type: 'bar',
          label: '⚡ ネオン怪獣 HP',
          x: 50,
          y: 11,
          color: '#22d3ee',
          textColor: '#f8fafc',
          maxValue: 120,
          currentValue: 120,
          bindVariable: 'boss_hp',
        },
        {
          id: 'kaiju_hint',
          type: 'label',
          label: 'F キーでネオンビーム発射！',
          x: 50,
          y: 20,
          color: 'rgba(15, 23, 42, 0.72)',
          textColor: '#bae6fd',
          fontSize: 12,
        },
      ],
    },
  },
  {
    id: 'open_world_dino_frontier',
    emoji: '⛰️',
    title: '広大ハイランド恐竜探索',
    subtitle: '360mの連続起伏マップ＋地形スナップ森・恐竜3体・標高レーダーミニマップのオープンワールド',
    badge: 'terrain3d + Radar + Python',
    promptHintJa: '360mの広大な起伏ハイトマップ地形(terrain3d)に木と岩を自動配置し、恐竜をかわしながらレーダーミニマップで5つのレリックと山頂ゴールを目指すオープンワールドを作って',
    visuals: { bloomEnabled: true, realisticWater: true, realisticEnvironment: true },
    scene: createOpenWorldHighlandsQuestScene(),
  },
];
