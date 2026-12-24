import {
  type Entity,
  createEntity,
} from '../../engine';

export const BR_LESSON1_RAYCAST_SCRIPT = `def on_update(self, ctx, dt, collisions, state):
    aim = ctx.get_camera_aim_ray()
    if aim is None:
        return
    hit = ctx.raycast(aim["origin"], aim["direction"], {"maxDistance": 60.0, "excludeIds": [self.id]})
    if hit is not None:
        ctx.set_variable("aim_target", hit.entity.name)
    else:
        ctx.set_variable("aim_target", "なし")
`;

export const BR_LESSON2_DAMAGE_SCRIPT = `def on_start(self, ctx, state):
    state.cd = 0.0

def on_update(self, ctx, dt, collisions, state):
    state.cd = max(0.0, state.cd - dt)
    if state.cd > 0.0:
        return
    if ctx.input.was_pressed("MouseLeft") or ctx.input.was_pressed("KeyF"):
        state.cd = 0.16
        aim = ctx.get_camera_aim_ray()
        if aim is None:
            return
        hit = ctx.raycast(aim["origin"], aim["direction"], {"maxDistance": 60.0, "excludeIds": [self.id]})
        if hit is not None:
            apply_damage(hit.entity, 25, "player", ctx)
`;

export const BR_LESSON3_SNAP_BUILD_SCRIPT = `def on_start(self, ctx, state):
    state.built = 0

def on_update(self, ctx, dt, collisions, state):
    if ctx.input.was_pressed("MouseLeft") or ctx.input.was_pressed("KeyB"):
        aim = ctx.get_camera_aim_ray()
        if aim is None:
            return
        hit = ctx.raycast(aim["origin"], aim["direction"], {"maxDistance": 30.0, "excludeIds": [self.id]})
        if hit is None:
            return
        # 4m 刻みに丸めてスナップ配置
        gx = round(hit.point.x / 4.0) * 4.0
        gz = round(hit.point.z / 4.0) * 4.0
        state.built += 1
        ctx.scene.add(create_entity({
            "name": f"SnapWall_{state.built}",
            "tag": "build_piece",
            "transform": {"x": gx, "y": 1.5, "z": gz, "width": 4.0, "height": 3.0, "depth": 0.4},
            "renderable": {"type": "box3d", "color": "#a16207"},
            "isStatic": True,
            "colliderShape": "box",
        }))
        ctx.sound.play_tone(260, 420, 0.08, "triangle", 0.12)
        ctx.set_variable("built_count", state.built)
`;

export const BR_LESSON4_COST_BUILD_SCRIPT = `def on_update(self, ctx, dt, collisions, state):
    if ctx.input.was_pressed("MouseLeft") or ctx.input.was_pressed("KeyB"):
        wood = int(ctx.get_variable("wood") or 0)
        if wood < 10:
            ctx.sound.play_tone(180, 110, 0.15, "sawtooth", 0.15)
            ctx.set_variable("build_msg", "資材不足！(Wood < 10)")
            return
        aim = ctx.get_camera_aim_ray()
        if aim is None:
            return
        hit = ctx.raycast(aim["origin"], aim["direction"], {"maxDistance": 30.0, "excludeIds": [self.id]})
        if hit is None:
            return
        gx = round(hit.point.x / 4.0) * 4.0
        gz = round(hit.point.z / 4.0) * 4.0
        ctx.set_variable("wood", wood - 10)
        ctx.set_variable("build_msg", "建築 OK! (-10 Wood)")
        ctx.scene.add(create_entity({
            "name": "CostWall",
            "tag": "build_piece",
            "transform": {"x": gx, "y": 1.5, "z": gz, "width": 4.0, "height": 3.0, "depth": 0.4},
            "renderable": {"type": "box3d", "color": "#b45309"},
            "isStatic": True,
            "colliderShape": "box",
        }))
        ctx.sound.play_tone(280, 460, 0.08, "triangle", 0.12)
`;

export const BR_MATCH_CONTROLLER_SCRIPT = `def on_start(self, ctx, state):
    state.total_bots = len(ctx.scene.find_by_tag("enemy"))
    state.finished = False
    ctx.set_variable("alive_count", state.total_bots + 1)
    ctx.set_variable("elim_count", 0)

def on_update(self, ctx, dt, collisions, state):
    if state.finished:
        return
    bots_alive = len(ctx.scene.find_by_tag("enemy"))
    player_alive = ctx.scene.find_one_by_tag("player") is not None
    elims = max(0, state.total_bots - bots_alive)
    ctx.set_variable("alive_count", bots_alive + (1 if player_alive else 0))
    ctx.set_variable("elim_count", elims)
    if bots_alive == 0 and player_alive:
        state.finished = True
        ctx.sound.play_clear()
        ctx.set_hud({"phase": "clear", "message": "VICTORY ROYALE!"})
`;

export function createBrBaseGround(idPrefix: string, size = 48): Entity {
  return createEntity({
    id: `${idPrefix}_ground`,
    name: 'Arena Ground',
    tag: 'ground',
    transform: { x: 0, y: -0.5, z: 0, width: size, height: 1, depth: size },
    renderable: { type: 'box3d', color: '#3f6212', receiveShadow: true, castShadow: false },
    isStatic: true,
    colliderShape: 'box',
  });
}

export function createBrFpsPlayer(idPrefix: string, scriptCode: string, withBuildGrid = false): Entity {
  const components: Entity['components'] = {
    playerControl: { mode: 'fps', moveSpeed: 8.5, jumpForce: 11.5, flyMode: false },
    health: {
      maxHp: 100,
      hp: 100,
      maxShield: 100,
      shield: 100,
      team: 'player',
      invincibleTime: 0,
      destroyOnZero: false,
      onZeroEvent: 'gameOver',
      showWorldHpBar: false,
    },
    script: { enabled: true, language: 'python', code: scriptCode },
  };
  if (withBuildGrid) {
    components.buildGrid = {
      enabled: true,
      active: false,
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
    };
  }
  return createEntity({
    id: `${idPrefix}_player`,
    name: 'BR Player',
    tag: 'player',
    transform: { x: 0, y: 1.0, z: 12, width: 0.9, height: 1.8, depth: 0.9 },
    renderable: { type: 'capsule3d', color: '#38bdf8', visible: false },
    colliderShape: 'capsule',
    isStatic: false,
    gravityScale: 1,
    components,
  });
}


export const SHOOTING_RANGE_RIFLE_SCRIPT = `# === Shooting Range Rifle (Raycast + apply_damage 入門) ===
import math

def count_targets(ctx):
    return sum(
        1
        for e in ctx.scene.get_all()
        if e.tag == "target" and getattr(e.components, "health", None) is not None
    )

def on_start(self, ctx, state):
    state.cooldown = 0.0
    state.cleared = False
    state.initial_targets = count_targets(ctx)
    if ctx.get_variable("wood") is None:
        ctx.set_variable("wood", 0)
    ctx.set_variable("targets_left", state.initial_targets)

def on_update(self, ctx, dt, collisions, state):
    if state.cooldown > 0.0:
        state.cooldown = max(0.0, state.cooldown - dt)

    remaining = count_targets(ctx)
    ctx.set_variable("targets_left", remaining)
    if not state.cleared and state.initial_targets > 0 and remaining == 0:
        state.cleared = True
        ctx.sound.play_clear()
        ctx.set_hud({
            "phase": "clear",
            "message": "ALL TARGETS CLEARED!",
        })
        return

    fire_pressed = ctx.input.was_pressed("MouseLeft") or ctx.input.was_pressed("KeyF")
    if not fire_pressed or state.cooldown > 0.0:
        return

    state.cooldown = 0.16
    aim = ctx.get_camera_aim_ray()
    yaw = ctx.get_camera_yaw()
    if aim is not None:
        origin = aim["origin"]
        direction = aim["direction"]
    else:
        origin = {
            "x": self.transform.x,
            "y": self.transform.y + self.transform.height * 0.35,
            "z": self.transform.z,
        }
        direction = {
            "x": -math.sin(yaw),
            "y": 0.0,
            "z": -math.cos(yaw),
        }

    hit = ctx.raycast(origin, direction, {
        "maxDistance": 80.0,
        "excludeIds": [self.id],
        "excludeTriggers": True,
    })

    if hit is None:
        ctx.sound.play_tone(220, 220, 0.05, "triangle", 0.08)
        return

    ctx.particles.emit({
        "x": hit.point.x,
        "y": hit.point.y,
        "z": hit.point.z,
        "color": "#fde047",
        "count": 5,
        "speedMin": 1.0,
        "speedMax": 4.0,
        "size": 0.12,
        "life": 0.25,
        "spreadZ": 1.5,
    })

    res = apply_damage(hit.entity, 25, "player", ctx, {"attackerPos": origin})
    if res["applied"]:
        ctx.shake_camera(0.16 if res["defeated"] else 0.06, 0.09)
        ctx.set_variable("targets_left", count_targets(ctx))
`;
