import {
  BehaviorSystem,
  basisToEulerXYZ,
  type CollisionEvent,
  createEntity,
  createUIWidget,
  DEFAULT_ENVIRONMENT,
  type GameContext,
  type IGameLogic,
  type SceneJSON,
  serializeEntity,
  SplinePath,
  type SplineControlPoint,
} from '../engine';

const ROAD_HALF_WIDTH = 9.5;

const KART_CONTROL_POINTS: readonly SplineControlPoint[] = [
  { x: 0, y: 0, z: -2, bankDeg: 0, meta: { antiGravity: false } },
  { x: 0, y: 0, z: -38, bankDeg: 0, meta: { antiGravity: false } },
  { x: 26, y: 2.2, z: -76, bankDeg: 6, meta: { antiGravity: false } },
  { x: 76, y: 4.5, z: -86, bankDeg: 10, meta: { antiGravity: false } },
  { x: 118, y: 3.0, z: -56, bankDeg: 4, meta: { antiGravity: false } },
  { x: 122, y: 5.5, z: -4, bankDeg: 16, meta: { antiGravity: true } },
  { x: 96, y: 12.0, z: 42, bankDeg: 32, meta: { antiGravity: true } },
  { x: 52, y: 17.5, z: 68, bankDeg: 36, meta: { antiGravity: true } },
  { x: -12, y: 18.0, z: 76, bankDeg: 28, meta: { antiGravity: true } },
  { x: -74, y: 13.5, z: 62, bankDeg: 22, meta: { antiGravity: true } },
  { x: -112, y: 7.5, z: 22, bankDeg: 8, meta: { antiGravity: false } },
  { x: -102, y: 3.5, z: -28, bankDeg: 10, meta: { antiGravity: false } },
  { x: -66, y: 1.5, z: -52, bankDeg: 6, meta: { antiGravity: false } },
  { x: -42, y: 0.5, z: -20, bankDeg: 0, meta: { antiGravity: false } },
  { x: -42, y: 0.2, z: 24, bankDeg: 0, meta: { antiGravity: false } },
  { x: -24, y: 0.0, z: 54, bankDeg: 0, meta: { antiGravity: false } },
  { x: -2, y: 0.0, z: 42, bankDeg: 0, meta: { antiGravity: false } },
];

const RACER_DEFS = [
  { name: 'Luigi', color: '#16a34a', accent: '#15803d', helmet: '#22c55e', skill: 0.99, lane: -2.6 },
  { name: 'Peach', color: '#ec4899', accent: '#db2777', helmet: '#fbcfe8', skill: 0.98, lane: 2.4 },
  { name: 'Yoshi', color: '#84cc16', accent: '#65a30d', helmet: '#bef264', skill: 0.97, lane: -1.4 },
  { name: 'Toad', color: '#ef4444', accent: '#f8fafc', helmet: '#ffffff', skill: 0.96, lane: 1.5 },
  { name: 'Bowser', color: '#ea580c', accent: '#7c2d12', helmet: '#facc15', skill: 0.97, lane: 0.0 },
  { name: 'Rosalina', color: '#06b6d4', accent: '#0e7490', helmet: '#a5f3fc', skill: 0.96, lane: -3.4 },
  { name: 'Donkey', color: '#92400e', accent: '#78350f', helmet: '#fde047', skill: 0.94, lane: 3.6 },
  { name: 'Koopa', color: '#eab308', accent: '#15803d', helmet: '#fef08a', skill: 0.93, lane: -4.2 },
  { name: 'Daisy', color: '#f59e0b', accent: '#b45309', helmet: '#fef3c7', skill: 0.92, lane: 4.0 },
  { name: 'ShyGuy', color: '#dc2626', accent: '#1e293b', helmet: '#f1f5f9', skill: 0.91, lane: -0.8 },
  { name: 'Waluigi', color: '#7c3aed', accent: '#4c1d95', helmet: '#c4b5fd', skill: 0.90, lane: 2.9 },
  { name: 'Mario (YOU)', color: '#ef4444', accent: '#b91c1c', helmet: '#ffffff', skill: 1.0, lane: 0.0 },
] as const;

const BOOST_RATIOS: ReadonlyArray<readonly [number, number]> = [
  [0.10, -2.5],
  [0.24, 3.0],
  [0.42, 0.0],
  [0.57, -3.2],
  [0.74, 2.5],
  [0.91, 0.0],
];

const JUMP_RATIOS: ReadonlyArray<readonly [number, number]> = [
  [0.18, 0],
  [0.50, 0],
  [0.82, 0],
];

const BUMPER_RATIOS: ReadonlyArray<readonly [number, number]> = [
  [0.39, -3.4],
  [0.47, 3.4],
  [0.55, 0.0],
];

const ITEMBOX_RATIOS = [0.16, 0.45, 0.77];
const ITEMBOX_LATS = [-6.4, -3.2, 0, 3.2, 6.4];
const COIN_GROUPS: ReadonlyArray<readonly [number, number]> = [
  [0.08, 3.0],
  [0.31, -3.5],
  [0.62, 3.5],
  [0.86, -2.5],
];

export const KART_CONTROLLER_SCRIPT = `# === Clarity Kart GP (Python 3 / Pyodide + SplinePath + UIWidget) ===
import json
import math
import random

CONFIG = {
    "total_laps": 3,
    "base_top_speed": 34.0,
    "coin_speed_bonus": 0.45,
    "accel_rate": 24.0,
    "brake_rate": 32.0,
    "coast_drag": 11.0,
    "gravity": -36.0,
    "hop_impulse": 7.4,
    "jump_ramp_impulse": 14.5,
    "road_half_width": 9.5,
    "fall_half_width": 18.0,
    "kart_radius": 1.15,
    "drift_times": [0.65, 1.45, 2.45],
    "mt_durations": [0.0, 0.65, 1.15, 1.75],
    "mt_powers": [0.0, 9.5, 13.0, 16.5],
    "final_lap_tempo": 1.25,
    "final_lap_pitch": 1.122,
}

CONTROL_POINTS = json.loads(r'''${JSON.stringify(KART_CONTROL_POINTS)}''')
RACERS = json.loads(r'''${JSON.stringify(RACER_DEFS)}''')
BOOST_SPECS = json.loads(r'''${JSON.stringify(BOOST_RATIOS)}''')
JUMP_SPECS = json.loads(r'''${JSON.stringify(JUMP_RATIOS)}''')
BUMPER_SPECS = json.loads(r'''${JSON.stringify(BUMPER_RATIOS)}''')

ITEM_META = {
    "banana": {"label": "バナナ", "icon": "🍌", "holdable": True, "color": "#facc15"},
    "green_shell": {"label": "ミドリこうら", "icon": "🟢", "holdable": True, "color": "#22c55e"},
    "red_shell": {"label": "アカこうら", "icon": "🔴", "holdable": True, "color": "#ef4444"},
    "mushroom": {"label": "キノコ", "icon": "🍄", "holdable": False, "color": "#f97316"},
    "star": {"label": "スター", "icon": "⭐", "holdable": False, "color": "#fde047"},
    "blue_shell": {"label": "トゲゾー", "icon": "🔵", "holdable": False, "color": "#38bdf8"},
}
ALL_ITEMS = list(ITEM_META.keys())

def get_fwd(k):
    hx = -math.sin(k.yaw)
    hz = -math.cos(k.yaw)
    dot = hx * k.up_x + hz * k.up_z
    px = hx - dot * k.up_x
    py = -dot * k.up_y
    pz = hz - dot * k.up_z
    length = math.hypot(px, py, pz) or 1.0
    return (px / length, py / length, pz / length)

def wrap_angle(a):
    return ((a + math.pi) % (math.pi * 2.0)) - math.pi

def roll_item(rank):
    r = random.random()
    if rank <= 1:
        return "banana" if r < 0.5 else ("green_shell" if r < 0.85 else "mushroom")
    if rank <= 4:
        return "red_shell" if r < 0.3 else ("green_shell" if r < 0.55 else ("banana" if r < 0.75 else "mushroom"))
    if rank <= 8:
        return "mushroom" if r < 0.35 else ("red_shell" if r < 0.65 else ("star" if r < 0.85 else "green_shell"))
    return "star" if r < 0.35 else ("blue_shell" if r < 0.6 else ("mushroom" if r < 0.85 else "red_shell"))

def set_banner(state, text, dur):
    state.banner = text
    state.banner_t = dur

def drop_coins(k, count, state):
    drop = min(count, k.coins)
    if drop <= 0:
        return
    k.coins -= drop
    for i in range(drop):
        ang = (i / drop) * math.pi * 2.0 + k.yaw
        p = state.track.projectPosition(
            k.x + math.cos(ang) * 2.5, k.y, k.z + math.sin(ang) * 2.5, k.s
        )
        pos = state.track.samplePointOffset(p.s, max(-12.0, min(12.0, p.lateral)), 0.85)
        ent = create_entity({
            "name": f"DropCoin_{state.next_id}",
            "tag": "coin",
            "transform": {
                "x": pos.x, "y": pos.y, "z": pos.z,
                "rotationX": math.pi / 2.0,
                "width": 0.9, "height": 0.22, "depth": 0.9,
            },
            "renderable": {
                "type": "cylinder3d",
                "color": "#facc15",
                "emissive": "#f59e0b",
                "emissiveIntensity": 1.8,
                "metalness": 0.65,
                "roughness": 0.25,
            },
            "isStatic": True,
            "isTrigger": True,
        })
        state.next_id += 1
        if state.ctx_ref is not None:
            state.ctx_ref.scene.add(ent)
        state.coins.append(State(entity=ent, x=pos.x, y=pos.y, z=pos.z, rot_y=0.0, respawn=0.0, dropped=True))

def spin_out(k, dur, state):
    if k.star_timer > 0 or k.invuln_timer > 0 or k.lakitu_timer > 0:
        return
    k.spin_out_timer = max(k.spin_out_timer, dur)
    k.invuln_timer = dur + 0.9
    k.speed *= 0.35
    k.is_drifting = False
    k.drift_dir = 0
    k.drift_charge = 0.0
    k.drift_level = 0
    drop_coins(k, 3, state)

def on_start(self, ctx, state):
    track = SplinePath(CONTROL_POINTS, closed=True, segments=180)
    state.track = track
    state.ctx_ref = ctx
    state.boost_pads = [
        State(s=track.totalLength * r, lat=l, len=6.5, w=4.4)
        for r, l in BOOST_SPECS
    ]
    state.jump_ramps = [
        State(s=track.totalLength * r, lat=l, len=6.0, w=11.0)
        for r, l in JUMP_SPECS
    ]
    state.bumpers = [
        State(s=track.totalLength * r, lat=l, radius=1.5)
        for r, l in BUMPER_SPECS
    ]

    by_name = {e.name: e for e in ctx.scene.get_all()}

    state.item_boxes = [
        State(entity=e, x=e.transform.x, y=e.transform.y, z=e.transform.z, rot_x=0.0, rot_y=0.0, respawn=0.0)
        for e in ctx.scene.find_by_tag("itembox")
    ]
    state.coins = [
        State(entity=e, x=e.transform.x, y=e.transform.y, z=e.transform.z, rot_y=0.0, respawn=0.0, dropped=False)
        for e in ctx.scene.find_by_tag("coin")
    ]
    state.projectiles = []
    state.next_id = 1

    karts = []
    for i, cfg in enumerate(RACERS):
        is_player = i == len(RACERS) - 1
        row = i // 2
        col = -1 if i % 2 == 0 else 1
        start_s = track.normalizeS(track.totalLength - 6.0 - row * 4.4)
        start_lat = col * 2.7
        pt = track.samplePointOffset(start_s, start_lat, 0.55)
        name = cfg["name"]
        karts.append(State(
            id="player" if is_player else f"ai_{i}",
            index=i,
            name=name,
            is_player=is_player,
            color=cfg["color"],
            accent=cfg["accent"],
            body=by_name.get(name),
            helmet=by_name.get(f"{name}_Helmet"),
            spark_l=by_name.get(f"{name}_SparkL"),
            spark_r=by_name.get(f"{name}_SparkR"),
            glow=by_name.get(f"{name}_AntiGrav"),
            held_ent=by_name.get(f"{name}_HeldItem"),
            cloud=by_name.get(f"{name}_Lakitu"),
            x=pt.x, y=pt.y, z=pt.z,
            yaw=math.atan2(-pt.sample.tx, -pt.sample.tz),
            speed=0.0, vert_off=0.0, vert_vel=0.0,
            up_x=pt.sample.ux, up_y=pt.sample.uy, up_z=pt.sample.uz,
            s=start_s, lat=start_lat, lap=1, max_cp=0,
            progress=start_s - track.totalLength, rank=i + 1,
            finished=False, finish_time=0.0,
            is_drifting=False, drift_dir=0, drift_charge=0.0, drift_level=0,
            boost_timer=0.0, boost_power=0.0, trick_timer=0.0, trick_ready=False,
            spin_timer=0.0, spin_cd=0.0, star_timer=0.0, spin_out_timer=0.0,
            invuln_timer=0.0, stall_timer=0.0, lakitu_timer=0.0, lakitu_grace=0.0,
            lakitu_start={"x": pt.x, "y": pt.y, "z": pt.z}, lakitu_s=start_s,
            cd_throttle=0.0, cd_early=False, visual_spin=0.0,
            in_anti_grav=False, surface="road",
            coins=0, item_slots=[None, None], roulette_timer=0.0, roulette_disp=None, held_item=None,
            ai_skill=cfg["skill"], ai_lane=start_lat, ai_target_lane=start_lat, ai_lane_t=1.0 + i * 0.2,
            ai_item_cd=2.5, ai_hold_t=0.0,
        ))
    state.karts = karts

    state.race_state = "countdown"
    state.countdown = 3.0
    state.last_beep = 4
    state.race_time = 0.0
    state.prev_lap = 1
    state.was_anti_grav = False
    state.banner = ""
    state.banner_t = 0.0
    state.hud_t = 0.0
    state.hue = 0.0

    p = karts[-1]
    fx, fy, fz = get_fwd(p)
    state.cam = State(
        px=p.x - fx * 10.5 + p.up_x * 4.4,
        py=p.y - fy * 10.5 + p.up_y * 4.4,
        pz=p.z - fz * 10.5 + p.up_z * 4.4,
        lx=p.x + fx * 8.0,
        ly=p.y + 1.2,
        lz=p.z + fz * 8.0,
        ux=p.up_x, uy=p.up_y, uz=p.up_z,
        fov=54.0,
    )
    ctx.sound.set_bgm_tempo(1.0, 1.0)

def on_update(self, ctx, dt, collisions, state):
    dt = float(dt)
    if not math.isfinite(dt) or dt < 0.0 or dt > 0.1:
        dt = 1.0 / 60.0
    state.ctx_ref = ctx
    track = state.track
    player = state.karts[-1]
    if state.banner_t > 0:
        state.banner_t = max(0.0, state.banner_t - dt)
        if state.banner_t == 0:
            state.banner = ""

    brake = 1.0 if ctx.input.is_any_down(["KeyS", "ArrowDown"]) else 0.0
    manual_throttle = 1.0 if ctx.input.is_any_down(["KeyW", "ArrowUp"]) else 0.0
    auto_throttle = 1.0 if ctx.input.get_axis("auto_accel") > 0.5 else 0.0
    race_throttle = 0.0 if brake > 0.0 else max(manual_throttle, auto_throttle)
    digital_steer = (
        (1.0 if ctx.input.is_any_down(["KeyD", "ArrowRight"]) else 0.0)
        - (1.0 if ctx.input.is_any_down(["KeyA", "ArrowLeft"]) else 0.0)
    )
    raw_steer = max(-1.0, min(1.0, digital_steer + ctx.input.get_axis("steer")))
    shaped_steer = (1.0 if raw_steer >= 0.0 else -1.0) * (abs(raw_steer) ** 1.3)

    p_input = State(
        throttle=race_throttle,
        manual_throttle=manual_throttle,
        brake=brake,
        steer=shaped_steer,
        hop_held=ctx.input.is_any_down(["Space", "ShiftLeft", "ShiftRight"]),
        hop_pressed=(
            ctx.input.was_pressed("Space")
            or ctx.input.was_pressed("ShiftLeft")
            or ctx.input.was_pressed("ShiftRight")
        ),
        item_held=ctx.input.is_any_down(["KeyE", "KeyF"]),
        item_pressed=ctx.input.was_pressed("KeyE") or ctx.input.was_pressed("KeyF"),
        item_released=ctx.input.was_released("KeyE") or ctx.input.was_released("KeyF"),
        look_back=ctx.input.is_any_down(["KeyC", "KeyV"]),
    )

    if state.race_state == "countdown":
        state.countdown = max(0.0, state.countdown - dt)
        sec = math.ceil(state.countdown)
        if sec < state.last_beep and sec >= 1:
            state.last_beep = sec
            ctx.sound.play_tone(440, 440, 0.14, "triangle", 0.14)
        set_banner(state, str(sec) if sec >= 1 else "GO!!", 0.3)

        for k in state.karts:
            th = p_input.manual_throttle if k.is_player else (1.0 if state.countdown <= 1.2 and k.index % 3 != 0 else 0.0)
            if th > 0.25:
                k.cd_throttle += dt
                if state.countdown > 1.85:
                    k.cd_early = True
            else:
                k.cd_throttle = max(0.0, k.cd_throttle - dt * 0.5)

        if state.countdown <= 0:
            state.race_state = "racing"
            ctx.sound.play_tone(880, 1046.5, 0.28, "square", 0.16)
            set_banner(state, "GO!!", 1.1)
            for k in state.karts:
                th = p_input.manual_throttle if k.is_player else (1.0 if k.index % 3 != 0 else 0.0)
                if k.cd_early and k.cd_throttle > 0.85:
                    k.stall_timer = 1.15
                    if k.is_player:
                        set_banner(state, "ENGINE STALL...", 1.4)
                        ctx.sound.play_tone(160, 55, 0.4, "sawtooth", 0.18)
                        ctx.shake_camera(0.45, 0.3)
                elif th > 0.25:
                    great = 0.45 <= k.cd_throttle <= 1.55
                    k.boost_timer = 1.25 if great else 0.75
                    k.boost_power = 14.5 if great else 9.0
                    k.speed = CONFIG["base_top_speed"] + (12.0 if great else 6.0)
                    if k.is_player:
                        set_banner(state, "ROCKET START!!" if great else "NICE START!", 1.5)
                        ctx.sound.play_tone(523 if great else 440, 880 if great else 660, 0.24, "sawtooth", 0.16)
                        if great:
                            ctx.shake_camera(0.35, 0.25)
    else:
        state.race_time += dt
        inputs_by_id = {}

        for k in state.karts:
            inp = p_input
            if not k.is_player or k.finished:
                diff = player.progress - k.progress
                rubber = max(-0.07, min(0.09, diff * 0.0007))
                k.ai_skill = max(0.86, min(1.04, RACERS[k.index]["skill"] + rubber))
                k.ai_lane_t -= dt
                if k.ai_lane_t <= 0:
                    k.ai_lane_t = 2.2 + (k.index % 4) * 0.6
                    k.ai_target_lane = max(
                        -6.2,
                        min(6.2, RACERS[k.index]["lane"] + math.sin(k.s * 0.05 + k.index) * 2.2),
                    )
                k.ai_lane += (k.ai_target_lane - k.ai_lane) * min(1.0, dt * 1.8)
                tgt = track.samplePointOffset(k.s + 15.0 + max(0.0, k.speed - 20.0) * 0.25, k.ai_lane, 0.55)
                fx, _fy, fz = get_fwd(k)
                fl = math.hypot(fx, fz) or 1.0
                dx, dz = tgt.x - k.x, tgt.z - k.z
                tl = math.hypot(dx, dz) or 1.0
                steer = max(-1.0, min(1.0, ((fx / fl) * (dz / tl) - (fz / fl) * (dx / tl)) * 2.8))
                s1 = track.sampleAt(k.s)
                s2 = track.sampleAt(k.s + 22.0)
                curve = s1.tx * s2.tx + s1.tz * s2.tz
                want_drift = curve < 0.92 and k.speed > 20.0 and abs(steer) > 0.28

                i_pressed = False
                i_held = False
                i_rel = False
                if k.ai_item_cd > 0:
                    k.ai_item_cd -= dt
                if k.item_slots[0] is not None and k.roulette_timer <= 0:
                    if k.held_item is not None:
                        k.ai_hold_t -= dt
                        if k.ai_hold_t <= 0:
                            i_rel = True
                            k.ai_item_cd = 1.8
                        else:
                            i_held = True
                    elif k.ai_item_cd <= 0:
                        if not ITEM_META[k.item_slots[0]]["holdable"]:
                            i_pressed = True
                            i_rel = True
                            k.ai_item_cd = 2.0
                        else:
                            i_pressed = True
                            i_held = True
                            k.ai_hold_t = 2.2
                inp = State(
                    throttle=0.65 if k.finished else 1.0,
                    brake=0.0,
                    steer=steer,
                    hop_held=want_drift or (k.is_drifting and curve < 0.96),
                    hop_pressed=(not k.is_drifting and want_drift) or (k.vert_off > 0.4 and k.trick_ready),
                    item_held=i_held,
                    item_pressed=i_pressed,
                    item_released=i_rel,
                    look_back=False,
                )
            inputs_by_id[k.id] = inp

            k.boost_timer = max(0.0, k.boost_timer - dt)
            k.trick_timer = max(0.0, k.trick_timer - dt)
            k.spin_timer = max(0.0, k.spin_timer - dt)
            k.spin_cd = max(0.0, k.spin_cd - dt)
            k.star_timer = max(0.0, k.star_timer - dt)
            k.spin_out_timer = max(0.0, k.spin_out_timer - dt)
            k.invuln_timer = max(0.0, k.invuln_timer - dt)
            k.stall_timer = max(0.0, k.stall_timer - dt)
            k.lakitu_grace = max(0.0, k.lakitu_grace - dt)

            if k.lakitu_timer > 0:
                k.lakitu_timer = max(0.0, k.lakitu_timer - dt)
                t = 1.0 - k.lakitu_timer / 1.25
                dst = track.samplePointOffset(k.lakitu_s, 0.0, 0.55)
                st_pt = k.lakitu_start
                k.x = st_pt["x"] + (dst.x - st_pt["x"]) * t
                k.y = st_pt["y"] + (dst.y - st_pt["y"]) * t + math.sin(t * math.pi) * 7.5
                k.z = st_pt["z"] + (dst.z - st_pt["z"]) * t
                k.up_x, k.up_y, k.up_z = dst.sample.ux, dst.sample.uy, dst.sample.uz
                k.yaw = math.atan2(-dst.sample.tx, -dst.sample.tz)
                k.speed = 10.0 if k.lakitu_timer == 0 else 0.0
                k.vert_off = 0.0
                k.vert_vel = 0.0
                k.s = k.lakitu_s
                k.lat = 0.0
                if k.lakitu_timer == 0:
                    k.invuln_timer = 1.5
                    k.lakitu_grace = 1.5
                continue

            prev_s = k.s
            grounded = k.vert_off <= 0.02
            locked = k.spin_out_timer > 0 or k.stall_timer > 0
            if k.spin_out_timer > 0:
                k.visual_spin += dt * 14.0
            elif k.trick_timer > 0 or k.spin_timer > 0:
                k.visual_spin += dt * 16.0
            else:
                k.visual_spin = 0.0

            if not locked and inp.hop_pressed:
                if grounded:
                    k.vert_vel = CONFIG["hop_impulse"]
                    k.vert_off = max(0.05, k.vert_off)
                    if k.is_player:
                        ctx.sound.play_tone(280, 520, 0.09, "triangle", 0.12)
                elif k.vert_off > 0.35 and k.trick_ready:
                    k.trick_ready = False
                    k.trick_timer = 0.55
                    k.boost_timer = max(k.boost_timer, 0.85)
                    k.boost_power = max(k.boost_power, 11.5)
                    if k.is_player:
                        set_banner(state, "TRICK BOOST!", 1.1)
                        ctx.sound.play_tone(523, 1046, 0.18, "triangle", 0.14)

            if not locked:
                if not k.is_drifting:
                    if inp.hop_held and k.speed >= 12.0 and abs(inp.steer) > 0.15 and k.vert_off <= 0.65:
                        k.is_drifting = True
                        k.drift_dir = 1 if inp.steer > 0 else -1
                        k.drift_charge = 0.0
                        k.drift_level = 0
                elif not inp.hop_held or k.speed < 8.0:
                    if k.drift_level > 0:
                        k.boost_timer = max(k.boost_timer, CONFIG["mt_durations"][k.drift_level])
                        k.boost_power = max(k.boost_power, CONFIG["mt_powers"][k.drift_level])
                        if k.is_player:
                            ctx.sound.play_tone(320, 880, 0.22, "sawtooth", 0.13)
                    k.is_drifting = False
                    k.drift_dir = 0
                    k.drift_charge = 0.0
                    k.drift_level = 0
                elif grounded:
                    k.drift_charge += dt * (1.38 if inp.steer * k.drift_dir > 0.15 else 0.72)
                    nl = 0
                    dt_cfg = CONFIG["drift_times"]
                    if k.drift_charge >= dt_cfg[2]:
                        nl = 3
                    elif k.drift_charge >= dt_cfg[1]:
                        nl = 2
                    elif k.drift_charge >= dt_cfg[0]:
                        nl = 1
                    if nl > k.drift_level:
                        k.drift_level = nl
                        if k.is_player:
                            f1 = 587 if nl == 1 else (784 if nl == 2 else 1046)
                            f2 = 660 if nl == 1 else (880 if nl == 2 else 1174)
                            ctx.sound.play_tone(f1, f2, 0.1, "sine", 0.13)

            bonus = max(
                11.0 if k.star_timer > 0 else 0.0,
                k.boost_power if k.boost_timer > 0 else 0.0,
                11.5 if k.spin_timer > 0 else 0.0,
            )
            max_spd = (
                (CONFIG["base_top_speed"] + min(10, k.coins) * CONFIG["coin_speed_bonus"])
                * (1.0 if k.is_player else k.ai_skill)
                + bonus
            )
            if k.surface == "offroad" and k.star_timer <= 0 and k.boost_timer <= 0:
                max_spd *= 0.6

            if locked:
                k.speed = max(0.0, k.speed - CONFIG["coast_drag"] * 2.2 * dt)
            elif k.boost_timer > 0 or k.star_timer > 0:
                k.speed += (max(k.speed, max_spd) - k.speed) * min(1.0, dt * 6.5)
            elif inp.throttle > 0:
                if k.speed < max_spd:
                    k.speed = min(max_spd, k.speed + CONFIG["accel_rate"] * inp.throttle * dt)
                else:
                    k.speed = max(max_spd, k.speed - CONFIG["coast_drag"] * 1.6 * dt)
            elif inp.brake > 0:
                k.speed = max(-10.0, k.speed - CONFIG["brake_rate"] * inp.brake * dt)
            elif k.speed > 0:
                k.speed = max(0.0, k.speed - CONFIG["coast_drag"] * dt)
            else:
                k.speed = min(0.0, k.speed + CONFIG["coast_drag"] * dt)

            spd_ratio = min(1.0, abs(k.speed) / 14.0)
            if not locked:
                if k.is_drifting and k.drift_dir != 0:
                    k.yaw -= (k.drift_dir * 1.32 + inp.steer * 0.72) * spd_ratio * dt
                else:
                    k.yaw -= inp.steer * 1.95 * spd_ratio * (-1.0 if k.speed < -0.5 else 1.0) * dt

            fx, fy, fz = get_fwd(k)
            k.x += fx * k.speed * dt
            k.y += fy * k.speed * dt
            k.z += fz * k.speed * dt
            k.vert_vel += CONFIG["gravity"] * dt
            k.vert_off += k.vert_vel * dt
            if k.vert_off <= 0:
                k.vert_off = 0.0
                k.vert_vel = 0.0
                k.trick_ready = False

            proj = track.projectPosition(k.x, k.y, k.z, k.s)
            if (
                not math.isfinite(k.x)
                or not math.isfinite(k.y)
                or not math.isfinite(k.z)
                or not math.isfinite(proj.lateral)
                or abs(proj.lateral) > 40.0
            ):
                safe_s = k.s if math.isfinite(k.s) else 0.0
                sp = track.samplePointOffset(safe_s, 0.0, 0.55)
                k.x, k.y, k.z = sp.x, sp.y, sp.z
                k.s = sp.sample.s
                k.lat = 0.0
                k.up_x, k.up_y, k.up_z = sp.sample.ux, sp.sample.uy, sp.sample.uz
                k.yaw = math.atan2(-sp.sample.tx, -sp.sample.tz)
                k.speed = min(12.0, max(0.0, k.speed)) if math.isfinite(k.speed) else 0.0
                k.vert_off = 0.0
                k.vert_vel = 0.0
                proj = track.projectPosition(k.x, k.y, k.z, k.s)
            k.s = proj.s
            k.lat = proj.lateral
            meta = getattr(proj.sample, "meta", None)
            k.in_anti_grav = bool(meta and getattr(meta, "antiGravity", False))

            abs_lat = abs(proj.lateral)
            track_yaw = math.atan2(-proj.sample.tx, -proj.sample.tz)
            if k.lakitu_grace > 0.0:
                wall_lim = CONFIG["road_half_width"] + 2.0
            elif k.in_anti_grav:
                wall_lim = 11.5
            else:
                wall_lim = 12.1

            if abs_lat > wall_lim:
                clamped_lat = wall_lim if proj.lateral > 0 else -wall_lim
                delta_lat = clamped_lat - proj.lateral
                k.x += proj.sample.rx * delta_lat
                k.y += proj.sample.ry * delta_lat
                k.z += proj.sample.rz * delta_lat
                k.lat = clamped_lat
                abs_lat = abs(clamped_lat)
                k.yaw += wrap_angle(track_yaw - k.yaw) * min(1.0, dt * 7.0)
                if k.speed > 14.0:
                    k.speed *= max(0.82, 1.0 - dt * 2.2)

            if abs_lat > CONFIG["fall_half_width"]:
                surf = "out"
            elif abs_lat > CONFIG["road_half_width"]:
                surf = "offroad"
            elif k.in_anti_grav:
                surf = "antigrav"
            else:
                surf = "road"

            if surf in ("road", "antigrav"):
                for pad in state.boost_pads:
                    if abs(track.wrappedDeltaS(pad.s, k.s)) <= pad.len * 0.5 and abs(k.lat - pad.lat) <= pad.w * 0.5:
                        surf = "boost"
                        break
                if surf != "boost":
                    for ramp in state.jump_ramps:
                        if abs(track.wrappedDeltaS(ramp.s, k.s)) <= ramp.len * 0.5 and abs(k.lat - ramp.lat) <= ramp.w * 0.5:
                            surf = "jump"
                            break
            k.surface = surf

            target_h = 0.55 + k.vert_off
            h_err = target_h - proj.heightDiff
            sf = min(1.0, dt * 16.0)
            k.x += proj.sample.ux * h_err * sf
            k.y += proj.sample.uy * h_err * sf
            k.z += proj.sample.uz * h_err * sf
            ul = min(1.0, dt * 10.0)
            ux = k.up_x + (proj.sample.ux - k.up_x) * ul
            uy = k.up_y + (proj.sample.uy - k.up_y) * ul
            uz = k.up_z + (proj.sample.uz - k.up_z) * ul
            u_len = math.hypot(ux, uy, uz) or 1.0
            k.up_x, k.up_y, k.up_z = ux / u_len, uy / u_len, uz / u_len

            if k.vert_off <= 0.4:
                if surf == "boost":
                    if k.is_player and k.boost_timer < 0.7:
                        ctx.sound.play_tone(340, 880, 0.22, "sawtooth", 0.13)
                    k.boost_timer = max(k.boost_timer, 0.9)
                    k.boost_power = max(k.boost_power, 13.5)
                elif surf == "jump" and k.vert_vel <= 2.0:
                    k.vert_vel = CONFIG["jump_ramp_impulse"]
                    k.vert_off = 0.25
                    k.trick_ready = True
                    if inp.hop_held or inp.hop_pressed:
                        k.trick_ready = False
                        k.trick_timer = 0.55
                        k.boost_timer = max(k.boost_timer, 0.9)
                        k.boost_power = max(k.boost_power, 11.5)
                        if k.is_player:
                            set_banner(state, "TRICK BOOST!", 1.1)
                            ctx.sound.play_tone(523, 1046, 0.18, "triangle", 0.14)

            if k.in_anti_grav:
                for bp in state.bumpers:
                    ds = track.wrappedDeltaS(bp.s, k.s)
                    dl = k.lat - bp.lat
                    dist = math.hypot(ds, dl)
                    min_d = bp.radius + CONFIG["kart_radius"]
                    if 1e-4 < dist < min_d:
                        p_pos = track.samplePointOffset(k.s, k.lat + (dl / dist) * (min_d - dist), 0.55)
                        k.x, k.y, k.z = p_pos.x, p_pos.y, p_pos.z
                        if k.spin_cd <= 0:
                            k.spin_timer = 0.95
                            k.spin_cd = 1.1
                            k.boost_timer = max(k.boost_timer, 0.95)
                            k.boost_power = max(k.boost_power, 12.0)
                            if k.is_player:
                                set_banner(state, "SPIN TURBO!", 1.1)
                                ctx.sound.play_tone(440, 1174, 0.2, "sine", 0.15)

            if surf == "out":
                k.lakitu_timer = 1.25
                k.lakitu_start = {"x": k.x, "y": k.y, "z": k.z}
                k.lakitu_s = proj.s
                k.is_drifting = False
                k.drift_dir = 0
                k.drift_charge = 0.0
                k.drift_level = 0
                drop_coins(k, 3, state)
                if k.is_player:
                    set_banner(state, "ジュゲム復帰中...", 1.25)
                    ctx.sound.play_tone(440, 330, 0.22, "sine", 0.12)
                continue

            quarter = int((k.s / track.totalLength) * 4)
            if quarter == k.max_cp + 1:
                k.max_cp = quarter
            if (
                track.wrappedDeltaS(prev_s, k.s) > 0
                and prev_s > track.totalLength * 0.8
                and k.s < track.totalLength * 0.2
                and k.max_cp >= 2
            ):
                k.lap += 1
                k.max_cp = 0
                if k.is_player and k.lap <= CONFIG["total_laps"]:
                    is_fin = k.lap == CONFIG["total_laps"]
                    set_banner(
                        state,
                        "FINAL LAP!!" if is_fin else f"LAP {k.lap} / {CONFIG['total_laps']}",
                        2.4 if is_fin else 1.5,
                    )
                    ctx.sound.play_tone(587, 1046 if is_fin else 784, 0.25, "square", 0.14)

            eff_s = (
                k.s - track.totalLength
                if k.lap == 1 and k.max_cp == 0 and k.s > track.totalLength * 0.75
                else k.s
            )
            k.progress = (k.lap - 1) * track.totalLength + eff_s

            if not k.finished and k.lap > CONFIG["total_laps"]:
                k.finished = True
                k.finish_time = state.race_time
                if k.is_player and state.race_state != "finished":
                    state.race_state = "finished"
                    if k.rank <= 3:
                        ctx.sound.play_clear()
                    score = max(0, (len(RACERS) - k.rank + 1) * 100 + k.coins * 10)
                    ctx.set_hud({
                        "phase": "clear",
                        "score": score,
                        "message": f"FINISH! {k.rank}位 / {len(RACERS)}台 (Time: {state.race_time:.2f}s)",
                    })

        # カート同士の衝突 & 反重力スピンターボ
        karts = state.karts
        min_pair = CONFIG["kart_radius"] * 2.0
        for i in range(len(karts)):
            a = karts[i]
            if a.lakitu_timer > 0:
                continue
            for j in range(i + 1, len(karts)):
                b = karts[j]
                if b.lakitu_timer > 0:
                    continue
                dx, dy, dz = b.x - a.x, b.y - a.y, b.z - a.z
                d = math.hypot(dx, dy, dz)
                if d >= min_pair or d < 1e-4:
                    continue
                ov = (min_pair - d) * 0.5
                a.x -= (dx / d) * ov
                a.y -= (dy / d) * ov
                a.z -= (dz / d) * ov
                b.x += (dx / d) * ov
                b.y += (dy / d) * ov
                b.z += (dz / d) * ov
                if a.star_timer > 0 and b.star_timer <= 0:
                    spin_out(b, 1.1, state)
                elif b.star_timer > 0 and a.star_timer <= 0:
                    spin_out(a, 1.1, state)
                elif a.in_anti_grav or b.in_anti_grav:
                    for target in (a, b):
                        if target.spin_cd <= 0:
                            target.spin_timer = 0.9
                            target.spin_cd = 1.2
                            target.boost_timer = max(target.boost_timer, 0.9)
                            target.boost_power = max(target.boost_power, 11.5)
                            if target.is_player:
                                set_banner(state, "SPIN TURBO!", 1.1)
                                ctx.sound.play_tone(440, 1174, 0.2, "sine", 0.15)

        # アイテムボックス
        for box in state.item_boxes:
            if box.respawn > 0:
                box.respawn = max(0.0, box.respawn - dt)
                box.entity.renderable.visible = False
                continue
            box.rot_y = (box.rot_y + dt * 2.4) % (math.pi * 2.0)
            box.rot_x = (box.rot_x + dt * 1.4) % (math.pi * 2.0)
            b_tr = box.entity.transform
            b_rd = box.entity.renderable
            b_rd.visible = True
            b_tr.rotationY = box.rot_y
            b_tr.rotationX = box.rot_x
            b_rd.emissive = f"hsl({round(state.hue)}, 85%, 60%)"
            for k in karts:
                if k.lakitu_timer > 0:
                    continue
                if math.hypot(k.x - box.x, k.y - box.y, k.z - box.z) < 2.2:
                    box.respawn = 3.5
                    if k.item_slots[0] is None or k.item_slots[1] is None:
                        if k.roulette_timer <= 0:
                            k.roulette_timer = 1.5
                            k.roulette_disp = roll_item(k.rank)
                        elif k.item_slots[1] is None:
                            k.item_slots[1] = roll_item(k.rank)
                    break

        # コイン
        for i in range(len(state.coins) - 1, -1, -1):
            c = state.coins[i]
            if c.respawn > 0:
                c.respawn = max(0.0, c.respawn - dt)
                c.entity.renderable.visible = False
                continue
            c.rot_y = (c.rot_y + dt * 4.0) % (math.pi * 2.0)
            c.entity.renderable.visible = True
            c.entity.transform.rotationY = c.rot_y
            for k in karts:
                if k.lakitu_timer > 0:
                    continue
                if math.hypot(k.x - c.x, k.y - c.y, k.z - c.z) < 1.95:
                    if k.coins < 10:
                        k.coins += 1
                    if k.is_player:
                        ctx.sound.play_coin()
                    if c.dropped:
                        ctx.scene.remove(c.entity.id)
                        state.coins.pop(i)
                    else:
                        c.respawn = 7.5
                    break

        # アイテム使用
        for k in karts:
            inp = inputs_by_id.get(k.id)
            if k.roulette_timer > 0:
                k.roulette_timer = max(0.0, k.roulette_timer - dt)
                idx = int((state.race_time * 10.0 + k.index) % len(ALL_ITEMS))
                k.roulette_disp = ALL_ITEMS[idx]
                if k.roulette_timer == 0 or (inp is not None and inp.item_pressed):
                    k.roulette_timer = 0.0
                    k.roulette_disp = None
                    got = roll_item(k.rank)
                    if k.item_slots[0] is None:
                        k.item_slots[0] = got
                    elif k.item_slots[1] is None:
                        k.item_slots[1] = got
                    if k.is_player:
                        ctx.sound.play_tone(659, 987, 0.14, "triangle", 0.14)
                    continue
            if inp is None or k.lakitu_timer > 0 or k.spin_out_timer > 0 or k.stall_timer > 0 or k.item_slots[0] is None:
                continue
            if inp.item_pressed:
                if ITEM_META[k.item_slots[0]]["holdable"]:
                    k.held_item = k.item_slots[0]
                else:
                    used = k.item_slots[0]
                    k.item_slots[0] = k.item_slots[1]
                    k.item_slots[1] = None
                    if used == "mushroom":
                        k.boost_timer = max(k.boost_timer, 1.25)
                        k.boost_power = max(k.boost_power, 15.0)
                        if k.is_player:
                            ctx.sound.play_tone(340, 880, 0.22, "sawtooth", 0.14)
                    elif used == "star":
                        k.star_timer = 7.0
                        k.invuln_timer = 7.0
                        if k.is_player:
                            set_banner(state, "SUPER STAR!!", 1.8)
                    elif used == "blue_shell":
                        fx, _fy, fz = get_fwd(k)
                        fl = math.hypot(fx, fz) or 1.0
                        ent = create_entity({
                            "name": f"BlueShell_{state.next_id}",
                            "tag": "projectile",
                            "transform": {"x": k.x, "y": k.y + 1.5, "z": k.z, "width": 1.5, "height": 1.5, "depth": 1.5},
                            "renderable": {"type": "sphere3d", "color": "#38bdf8", "emissive": "#38bdf8", "emissiveIntensity": 2.2},
                            "isStatic": True,
                            "isTrigger": True,
                        })
                        state.next_id += 1
                        ctx.scene.add(ent)
                        state.projectiles.append(State(
                            type="blue_shell", owner_id=k.id, entity=ent,
                            x=k.x, y=k.y + 1.5, z=k.z, s=k.s,
                            dir_x=fx / fl, dir_z=fz / fl, speed=62.0,
                            bounces=0, life=16.0, arm=0.3, target_id=None,
                        ))
            if k.held_item is not None and (inp.item_released or not inp.item_held):
                used = k.held_item
                k.held_item = None
                k.item_slots[0] = k.item_slots[1]
                k.item_slots[1] = None
                fx, _fy, fz = get_fwd(k)
                fl = math.hypot(fx, fz) or 1.0
                dx, dz = fx / fl, fz / fl
                px = k.x - dx * 1.9 if used == "banana" else k.x + dx * 2.1
                pz = k.z - dz * 1.9 if used == "banana" else k.z + dz * 2.1
                col = ITEM_META[used]["color"]
                ent = create_entity({
                    "name": f"Proj_{state.next_id}",
                    "tag": "projectile",
                    "transform": {"x": px, "y": k.y, "z": pz, "width": 1.05, "height": 1.05, "depth": 1.05},
                    "renderable": {"type": "sphere3d", "color": col, "emissive": col, "emissiveIntensity": 1.2},
                    "isStatic": True,
                    "isTrigger": True,
                })
                state.next_id += 1
                ctx.scene.add(ent)
                tgt = None
                if used == "red_shell":
                    tgt = next((o for o in karts if o.id != k.id and o.rank == max(1, k.rank - 1)), None)
                    if tgt is None:
                        tgt = next((o for o in karts if o.id != k.id and o.rank == 1), None)
                state.projectiles.append(State(
                    type=used, owner_id=k.id, entity=ent,
                    x=px, y=k.y, z=pz, s=k.s,
                    dir_x=dx, dir_z=dz,
                    speed=0.0 if used == "banana" else max(50.0, k.speed + 23.0),
                    bounces=5 if used == "green_shell" else 0,
                    life=32.0 if used == "banana" else 10.0,
                    arm=0.25,
                    target_id=tgt.id if tgt is not None else None,
                ))
                if k.is_player:
                    ctx.sound.play_tone(480, 260, 0.12, "triangle", 0.12)

        # 飛翔体更新
        for i in range(len(state.projectiles) - 1, -1, -1):
            p = state.projectiles[i]
            p.life -= dt
            p.arm = max(0.0, p.arm - dt)
            if p.life <= 0:
                ctx.scene.remove(p.entity.id)
                state.projectiles.pop(i)
                continue

            if p.type == "green_shell":
                p.x += p.dir_x * p.speed * dt
                p.z += p.dir_z * p.speed * dt
                tp = track.projectPosition(p.x, p.y, p.z, p.s)
                p.s = tp.s
                shell_surf = track.samplePointOffset(tp.s, tp.lateral, 0.55)
                p.y = shell_surf.y
                if abs(tp.lateral) > CONFIG["fall_half_width"] - 1.5:
                    if p.bounces <= 0:
                        ctx.scene.remove(p.entity.id)
                        state.projectiles.pop(i)
                        continue
                    p.bounces -= 1
                    dot_r = p.dir_x * shell_surf.sample.rx + p.dir_z * shell_surf.sample.rz
                    p.dir_x -= 2.0 * dot_r * shell_surf.sample.rx
                    p.dir_z -= 2.0 * dot_r * shell_surf.sample.rz
            elif p.type == "red_shell":
                tgt = next((k for k in karts if k.id == p.target_id), None)
                if tgt is not None and tgt.lakitu_timer <= 0:
                    d_t = math.hypot(tgt.x - p.x, tgt.z - p.z)
                    aim = tgt if d_t < 24.0 else track.samplePointOffset(p.s + 10.0, tgt.lat * 0.8, 0.55)
                    length = math.hypot(aim.x - p.x, aim.z - p.z) or 1.0
                    p.dir_x = (aim.x - p.x) / length
                    p.dir_z = (aim.z - p.z) / length
                p.x += p.dir_x * p.speed * dt
                p.z += p.dir_z * p.speed * dt
                tp = track.projectPosition(p.x, p.y, p.z, p.s)
                p.s = tp.s
                p.y = track.samplePointOffset(tp.s, tp.lateral, 0.55).y
            elif p.type == "blue_shell":
                leader = min(karts, key=lambda c: c.rank)
                d_l = math.hypot(leader.x - p.x, leader.y - p.y, leader.z - p.z)
                if d_l < 3.4:
                    ctx.particles.emit({
                        "x": leader.x, "y": leader.y + 0.6, "z": leader.z,
                        "count": 32, "color": "#38bdf8",
                        "speedMin": 4, "speedMax": 14, "size": 0.55, "life": 0.7, "spreadZ": 6,
                    })
                    ctx.sound.play_tone(180, 40, 0.35, "sawtooth", 0.2)
                    ctx.shake_camera(0.75, 0.45)
                    set_banner(state, "トゲゾーこうら着弾!!", 1.6)
                    for k in karts:
                        if math.hypot(k.x - leader.x, k.y - leader.y, k.z - leader.z) < 6.2:
                            spin_out(k, 1.35, state)
                    ctx.scene.remove(p.entity.id)
                    state.projectiles.pop(i)
                    continue
                p.s = track.normalizeS(p.s + p.speed * dt)
                pt = track.samplePointOffset(p.s, leader.lat * 0.5, 2.0)
                safe_dl = d_l or 1.0
                if d_l < 30.0:
                    p.x += ((leader.x - p.x) / safe_dl) * p.speed * dt
                    p.y += ((leader.y + 0.8 - p.y) / safe_dl) * p.speed * dt
                    p.z += ((leader.z - p.z) / safe_dl) * p.speed * dt
                else:
                    p.x, p.y, p.z = pt.x, pt.y, pt.z

            p.entity.transform.x = p.x
            p.entity.transform.y = p.y
            p.entity.transform.z = p.z
            hit = False
            for k in karts:
                if k.lakitu_timer > 0 or (p.owner_id == k.id and p.arm > 0):
                    continue
                if k.held_item is not None and p.type != "blue_shell":
                    kfx, kfy, kfz = get_fwd(k)
                    hx = k.x - kfx * 1.85
                    hy = k.y - kfy * 1.85 + 0.15
                    hz = k.z - kfz * 1.85
                    if math.hypot(p.x - hx, p.y - hy, p.z - hz) < 1.85:
                        k.held_item = None
                        k.item_slots[0] = k.item_slots[1]
                        k.item_slots[1] = None
                        if k.is_player:
                            set_banner(state, "GUARDED!", 1.0)
                            ctx.sound.play_tone(523, 1046, 0.16, "triangle", 0.14)
                        hit = True
                        break
                if p.type != "blue_shell" and math.hypot(p.x - k.x, p.y - k.y, p.z - k.z) < 1.75:
                    if k.star_timer <= 0:
                        spin_out(k, 1.05, state)
                    ctx.particles.emit({
                        "x": p.x, "y": p.y + 0.4, "z": p.z,
                        "count": 14, "color": "#fb923c",
                        "speedMin": 3, "speedMax": 8, "spreadZ": 4,
                    })
                    ctx.sound.play_hit()
                    hit = True
                    break
            if hit:
                ctx.scene.remove(p.entity.id)
                state.projectiles.pop(i)

        # 順位ソート & BGM テンポ更新
        sorted_karts = sorted(
            karts,
            key=lambda c: (0, c.finish_time) if c.finished else (1, -c.progress),
        )
        for idx, k in enumerate(sorted_karts):
            k.rank = idx + 1

        if player.in_anti_grav and not state.was_anti_grav:
            set_banner(state, "ANTI-GRAVITY ZONE!", 1.3)
        state.was_anti_grav = player.in_anti_grav

        if player.star_timer > 0:
            ctx.sound.set_bgm_tempo(1.45, 1.25)
        elif player.lap >= CONFIG["total_laps"]:
            ctx.sound.set_bgm_tempo(CONFIG["final_lap_tempo"], CONFIG["final_lap_pitch"])
        else:
            ctx.sound.set_bgm_tempo(1.0, 1.0)

    # 全カート見た目同期
    state.hue = (state.hue + dt * 360.0) % 360.0
    for k in state.karts:
        fx, fy, fz = get_fwd(k)
        rx = fy * k.up_z - fz * k.up_y
        ry = fz * k.up_x - fx * k.up_z
        rz = fx * k.up_y - fy * k.up_x
        yaw_v = k.yaw - (k.drift_dir if k.is_drifting else 0) * 0.28 + k.visual_spin
        hx = -math.sin(yaw_v)
        hz = -math.cos(yaw_v)
        dot = hx * k.up_x + hz * k.up_z
        vx, vy, vz = hx - dot * k.up_x, -dot * k.up_y, hz - dot * k.up_z
        vl = math.hypot(vx, vy, vz) or 1.0
        nfx, nfy, nfz = vx / vl, vy / vl, vz / vl
        vrx = nfy * k.up_z - nfz * k.up_y
        vry = nfz * k.up_x - nfx * k.up_z
        vrz = nfx * k.up_y - nfy * k.up_x
        vrl = math.hypot(vrx, vry, vrz) or 1.0
        eul = basis_to_euler_xyz(vrx / vrl, vry / vrl, vrz / vrl, k.up_x, k.up_y, k.up_z, nfx, nfy, nfz)
        eul_rx = eul.rotation_x if math.isfinite(eul.rotation_x) else 0.0
        eul_ry = eul.rotation_y if math.isfinite(eul.rotation_y) else k.yaw
        eul_rz = eul.rotation_z if math.isfinite(eul.rotation_z) else 0.0

        if k.body is not None:
            bt = k.body.transform
            bt.x = k.x
            bt.y = k.y
            bt.z = k.z
            bt.rotationX = eul_rx
            bt.rotationY = eul_ry
            bt.rotationZ = eul_rz
            br = k.body.renderable
            if k.star_timer > 0:
                br.emissive = f"hsl({round((state.hue + k.index * 30) % 360)}, 95%, 60%)"
                br.emissiveIntensity = 2.0
            else:
                br.emissive = k.accent
                br.emissiveIntensity = 0.25
        if k.helmet is not None:
            ht = k.helmet.transform
            ht.x = k.x + k.up_x * 0.65
            ht.y = k.y + k.up_y * 0.65
            ht.z = k.z + k.up_z * 0.65
            ht.rotationY = eul_ry
        s_col = (
            "#c084fc" if k.drift_level == 3 else
            ("#fb923c" if k.drift_level == 2 else
             ("#38bdf8" if k.drift_level == 1 else "#cbd5e1"))
        )
        show_spk = k.is_drifting and k.vert_off <= 0.1
        for spk, side in ((k.spark_l, -1.0), (k.spark_r, 1.0)):
            if spk is None:
                continue
            sr = spk.renderable
            sr.visible = show_spk
            if show_spk:
                st = spk.transform
                st.x = k.x - fx * 1.1 + rx * side * 0.85
                st.y = k.y - fy * 1.1 + ry * side * 0.85 - 0.1
                st.z = k.z - fz * 1.1 + rz * side * 0.85
                sr.color = s_col
                sr.emissive = s_col
                sr.emissiveIntensity = 2.5 if k.drift_level > 0 else 1.0
        if k.glow is not None:
            gr = k.glow.renderable
            gr.visible = k.in_anti_grav
            if k.in_anti_grav:
                gt = k.glow.transform
                gt.x = k.x - k.up_x * 0.28
                gt.y = k.y - k.up_y * 0.28
                gt.z = k.z - k.up_z * 0.28
                gt.rotationX = eul_rx
                gt.rotationY = eul_ry
                gt.rotationZ = eul_rz
        if k.held_ent is not None:
            hr = k.held_ent.renderable
            hr.visible = k.held_item is not None
            if k.held_item is not None:
                het = k.held_ent.transform
                het.x = k.x - fx * 1.85
                het.y = k.y - fy * 1.85 + 0.15
                het.z = k.z - fz * 1.85
                hc = ITEM_META[k.held_item]["color"]
                hr.color = hc
                hr.emissive = hc
        if k.cloud is not None:
            cr = k.cloud.renderable
            cr.visible = k.lakitu_timer > 0
            if k.lakitu_timer > 0:
                ct = k.cloud.transform
                ct.x = k.x
                ct.y = k.y + 2.2
                ct.z = k.z
        if k.is_player and show_spk and k.drift_level > 0 and random.random() < 0.45:
            ctx.particles.emit({
                "x": k.x - fx * 1.1, "y": k.y - fy * 1.1, "z": k.z - fz * 1.1,
                "count": 2, "color": s_col,
                "speedMin": 1.5, "speedMax": 4.5, "size": 0.24, "life": 0.25, "spreadZ": 2.5,
            })

    # 速度連動 FOV 追従カメラ
    pfx, pfy, pfz = get_fwd(player)
    d_sign = -1.0 if p_input.look_back else 1.0
    dist_b = 9.5 if p_input.look_back else 10.2
    pa = min(1.0, dt * 11.0)
    la = min(1.0, dt * 14.0)
    ua = min(1.0, dt * 7.0)
    cam = state.cam
    cam.px += (player.x - pfx * dist_b * d_sign + player.up_x * 4.2 - cam.px) * pa
    cam.py += (player.y - pfy * dist_b * d_sign + player.up_y * 4.2 - cam.py) * pa
    cam.pz += (player.z - pfz * dist_b * d_sign + player.up_z * 4.2 - cam.pz) * pa
    cam.lx += (player.x + pfx * 9.5 * d_sign + player.up_x * 1.1 - cam.lx) * la
    cam.ly += (player.y + pfy * 9.5 * d_sign + player.up_y * 1.1 - cam.ly) * la
    cam.lz += (player.z + pfz * 9.5 * d_sign + player.up_z * 1.1 - cam.lz) * la
    cux = cam.ux + (player.up_x - cam.ux) * ua
    cuy = cam.uy + (player.up_y - cam.uy) * ua
    cuz = cam.uz + (player.up_z - cam.uz) * ua
    cul = math.hypot(cux, cuy, cuz) or 1.0
    cam.ux, cam.uy, cam.uz = cux / cul, cuy / cul, cuz / cul
    t_fov = min(
        76.0,
        54.0 + max(0.0, min(1.4, player.speed / 38.0)) * 12.0
        + (7.5 if player.boost_timer > 0 or player.star_timer > 0 else 0.0),
    )
    cam.fov += (t_fov - cam.fov) * min(1.0, dt * 8.0)
    if not (
        math.isfinite(cam.px) and math.isfinite(cam.py) and math.isfinite(cam.pz)
        and math.isfinite(cam.lx) and math.isfinite(cam.ly) and math.isfinite(cam.lz)
        and math.isfinite(cam.ux) and math.isfinite(cam.uy) and math.isfinite(cam.uz)
    ):
        cam.px = player.x - pfx * dist_b * d_sign + player.up_x * 4.2
        cam.py = player.y - pfy * dist_b * d_sign + player.up_y * 4.2
        cam.pz = player.z - pfz * dist_b * d_sign + player.up_z * 4.2
        cam.lx = player.x + pfx * 9.5 * d_sign + player.up_x * 1.1
        cam.ly = player.y + pfy * 9.5 * d_sign + player.up_y * 1.1
        cam.lz = player.z + pfz * 9.5 * d_sign + player.up_z * 1.1
        cam.ux, cam.uy, cam.uz = 0.0, 1.0, 0.0
    ctx.set_camera_pose({
        "x": cam.px, "y": cam.py, "z": cam.pz,
        "lookAtX": cam.lx, "lookAtY": cam.ly, "lookAtZ": cam.lz,
        "upX": cam.ux, "upY": cam.uy, "upZ": cam.uz,
        "fov": cam.fov,
    })

    # 汎用 UIWidget 変数同期
    state.hud_t += dt
    if state.hud_t >= 0.08:
        state.hud_t = 0.0
        it1 = player.roulette_disp if player.roulette_timer > 0 else player.item_slots[0]
        it2 = player.item_slots[1]
        ctx.set_variable("kart_item1", f"{ITEM_META[it1]['icon']} {ITEM_META[it1]['label']}" if it1 else "□ EMPTY")
        ctx.set_variable("kart_item2", f"NEXT: {ITEM_META[it2]['icon']}" if it2 else "NEXT: □")
        ctx.set_variable("kart_guard", "🛡️ ケツ付け防御中" if player.held_item else "")
        ctx.set_variable("kart_coins", f"🪙 {player.coins} / 10")
        ctx.set_variable("kart_speed", f"{round(max(0.0, player.speed) * 3.6)} km/h")
        ctx.set_variable("kart_drift", player.drift_level)
        status = "★ STAR" if player.star_timer > 0 else ("⚡ ANTI-GRAVITY" if player.in_anti_grav else ("🔥 BOOST" if player.boost_timer > 0 else ""))
        ctx.set_variable("kart_status", status)
        lap_disp = min(CONFIG["total_laps"], player.lap)
        ctx.set_variable("kart_lap", f"LAP {lap_disp} / {CONFIG['total_laps']}")
        suf = "st" if player.rank == 1 else ("nd" if player.rank == 2 else ("rd" if player.rank == 3 else "th"))
        ctx.set_variable("kart_rank", f"{player.rank}{suf} / {len(RACERS)}")
        ctx.set_variable("kart_banner", state.banner)
        if state.race_state == "racing":
            ctx.set_hud({"score": max(0, (len(RACERS) - player.rank + 1) * 100 + player.coins * 10)})
`;

export function createKartGrandPrixScene(): SceneJSON {
  const track = new SplinePath(KART_CONTROL_POINTS, { closed: true, segments: 220 });
  const entities = [];

  // 1) 継ぎ目のない連続スプライン道路（アスファルト＋赤白縁石＋路肩芝＋立体デッキ＋反重力レール）
  entities.push(
    createEntity({
      name: 'GrandPrixTrack',
      tag: 'road',
      transform: { x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1 },
      renderable: {
        type: 'splineRoad3d',
        color: '#334155',
        receiveShadow: true,
        castShadow: false,
        splineRoad: {
          controlPoints: KART_CONTROL_POINTS.map((p) => ({
            ...p,
            ...(p.meta ? { meta: { ...p.meta } } : {}),
          })),
          closed: true,
          segments: 240,
          roadWidth: ROAD_HALF_WIDTH * 2,
          curbWidth: 1.25,
          shoulderWidth: 2.5,
          thickness: 0.9,
          asphaltColor: '#334155',
          curbColorA: '#ef4444',
          curbColorB: '#f8fafc',
          shoulderColor: '#4ade80',
          railHeight: 0.95,
          railColor: '#38bdf8',
        },
      },
      isStatic: true,
    })
  );

  // コースから十分離れているか確認する配置ヘルパー
  const isClearOfTrack = (x: number, z: number, minClearance: number): boolean => {
    const r2 = minClearance * minClearance;
    for (let i = 0; i < track.samples.length; i += 2) {
      const s = track.samples[i];
      const dx = x - s.x;
      const dz = z - s.z;
      if (dx * dx + dz * dz < r2) return false;
    }
    return true;
  };

  // 2) 昼の広大な大地＆都市舗装プラザ（空中浮遊感を解消）
  const groundY = -1.6; // 上面 = -0.6
  entities.push(
    createEntity({
      name: 'DaytimeMeadow',
      tag: 'terrain',
      transform: { x: 0, y: groundY, z: 0, width: 420, height: 2.0, depth: 420 },
      renderable: { type: 'box3d', color: '#65a30d', roughness: 0.94, roundness: 0 },
      isStatic: true,
    }),
    createEntity({
      name: 'CityPlaza',
      tag: 'terrain',
      transform: { x: -42, y: -0.62, z: 8, width: 120, height: 0.16, depth: 126 },
      renderable: { type: 'box3d', color: '#cbd5e1', roughness: 0.9, roundness: 0 },
      isStatic: true,
    })
  );

  // 3) 高架・反重力区間のコンクリート橋脚（地面まで伸びる円柱ピラー）
  for (let i = 0; i < track.samples.length; i += 10) {
    const smp = track.samples[i];
    if (smp.y < 2.2) continue;
    const deckBottomY = smp.y - 0.85;
    const pillarH = deckBottomY - (groundY + 0.5);
    if (pillarH < 1.2) continue;
    entities.push(
      createEntity({
        name: `HighwayPillar_${i}`,
        tag: 'building',
        transform: {
          x: smp.x,
          y: groundY + 0.5 + pillarH * 0.5,
          z: smp.z,
          width: 2.8,
          height: pillarH,
          depth: 2.8,
        },
        renderable: { type: 'cylinder3d', color: '#e2e8f0', roughness: 0.82 },
        isStatic: true,
      })
    );
  }

  // 4) 街中エリア（スタート周辺の観客席・爽やかな昼ビル群・街灯・街路樹）
  const addGrandstand = (name: string, x: number, z: number, side: -1 | 1): void => {
    const seatSteps = [
      { dx: 0, y: 0.6, h: 1.2, w: 3.4 },
      { dx: side * 3.0, y: 1.6, h: 2.2, w: 3.2 },
      { dx: side * 5.8, y: 2.6, h: 3.2, w: 3.2 },
    ];
    seatSteps.forEach((st, idx) => {
      entities.push(
        createEntity({
          name: `${name}_Seat_${idx}`,
          tag: 'building',
          transform: { x: x + st.dx, y: -0.6 + st.y, z, width: st.w, height: st.h, depth: 34 },
          renderable: { type: 'box3d', color: idx % 2 === 0 ? '#0ea5e9' : '#f8fafc', roughness: 0.7 },
          isStatic: true,
        })
      );
    });
    entities.push(
      createEntity({
        name: `${name}_Roof`,
        tag: 'building',
        transform: { x: x + side * 3.2, y: 7.4, z, width: 10.6, height: 0.7, depth: 36 },
        renderable: { type: 'box3d', color: '#f8fafc', roughness: 0.6 },
        isStatic: true,
      }),
      createEntity({
        name: `${name}_Trim`,
        tag: 'building',
        transform: { x: x + side * 3.2, y: 7.85, z, width: 10.8, height: 0.28, depth: 36.2 },
        renderable: { type: 'box3d', color: '#0284c7', roughness: 0.5 },
        isStatic: true,
      })
    );
  };
  addGrandstand('Grandstand_R', 17.5, 18, 1);

  const cityBuildings: ReadonlyArray<[number, number, number, number, number, string, string]> = [
    [-58, 22, 16, 30, 16, '#f8fafc', '#38bdf8'],
    [-76, 4, 18, 42, 16, '#e0f2fe', '#0284c7'],
    [-62, -16, 15, 26, 15, '#fef3c7', '#60a5fa'],
    [-82, -34, 18, 36, 16, '#f1f5f9', '#0ea5e9'],
    [-50, -82, 18, 32, 18, '#fee2e2', '#7dd3fc'],
    [-22, -78, 16, 24, 14, '#f8fafc', '#38bdf8'],
    [16, -28, 14, 22, 14, '#e0f2fe', '#0ea5e9'],
    [34, -26, 16, 34, 16, '#f8fafc', '#38bdf8'],
    [52, -36, 15, 28, 15, '#fef9c3', '#60a5fa'],
    [34, 2, 16, 26, 14, '#fce7f3', '#38bdf8'],
    [-46, 56, 18, 28, 16, '#e0f2fe', '#0284c7'],
    [-78, 46, 16, 20, 16, '#f8fafc', '#7dd3fc'],
  ];
  cityBuildings.forEach(([bx, bz, bw, bh, bd, col, winCol], i) => {
    if (!isClearOfTrack(bx, bz, Math.max(bw, bd) * 0.5 + ROAD_HALF_WIDTH + 4)) return;
    entities.push(
      createEntity({
        name: `CityBldg_${i}`,
        tag: 'building',
        transform: { x: bx, y: -0.6 + bh * 0.5, z: bz, width: bw, height: bh, depth: bd },
        renderable: { type: 'box3d', color: col, roughness: 0.45, metalness: 0.15, roundness: 0.08 },
        isStatic: true,
      })
    );
    for (let fy = 4; fy < bh - 3; fy += 5.5) {
      entities.push(
        createEntity({
          name: `CityWin_${i}_${fy}`,
          tag: 'building',
          transform: { x: bx, y: -0.6 + fy, z: bz, width: bw + 0.16, height: 2.0, depth: bd + 0.16 },
          renderable: { type: 'box3d', color: winCol, roughness: 0.18, metalness: 0.35, roundness: 0.02 },
          isStatic: true,
        })
      );
    }
  });

  // 街灯（スタート直線沿い）
  for (const lz of [-18, -2, 14, 30, 44]) {
    const lx = -13.8;
    if (!isClearOfTrack(lx, lz, ROAD_HALF_WIDTH + 2.2)) continue;
    entities.push(
      createEntity({
        name: `StreetLampPole_${lz}`,
        tag: 'building',
        transform: { x: lx, y: 2.4, z: lz, width: 0.38, height: 6.0, depth: 0.38 },
        renderable: { type: 'cylinder3d', color: '#475569', metalness: 0.55 },
        isStatic: true,
      }),
      createEntity({
        name: `StreetLampHead_${lz}`,
        tag: 'building',
        transform: { x: lx, y: 5.5, z: lz, width: 0.9, height: 0.9, depth: 0.9 },
        renderable: { type: 'sphere3d', color: '#fef9c3', emissive: '#fde047', emissiveIntensity: 0.9 },
        isStatic: true,
      })
    );
  }

  // 5) 郊外・自然エリア（湖・緩やかな丘・可愛い家々・森・遠景山脈）
  const addSuburbHouse = (name: string, x: number, z: number, roofColor: string): void => {
    if (!isClearOfTrack(x, z, ROAD_HALF_WIDTH + 9)) return;
    entities.push(
      createEntity({
        name: `${name}_Wall`,
        tag: 'building',
        transform: { x, y: 1.5, z, width: 6.5, height: 4.2, depth: 5.8 },
        renderable: { type: 'box3d', color: '#fef3c7', roughness: 0.82 },
        isStatic: true,
      }),
      createEntity({
        name: `${name}_Roof`,
        tag: 'building',
        transform: { x, y: 5.1, z, width: 8.6, height: 3.2, depth: 8.0 },
        renderable: { type: 'cone3d', color: roofColor, roughness: 0.72 },
        isStatic: true,
      })
    );
  };
  addSuburbHouse('SuburbHouse_1', 64, -4, '#ef4444');
  addSuburbHouse('SuburbHouse_2', 78, -22, '#2563eb');
  addSuburbHouse('SuburbHouse_3', 84, -46, '#f97316');
  addSuburbHouse('SuburbHouse_4', 34, -106, '#16a34a');
  addSuburbHouse('SuburbHouse_5', 14, -110, '#ef4444');
  addSuburbHouse('SuburbHouse_6', -14, 96, '#2563eb');

  // 郊外の爽やかな湖
  entities.push(
    createEntity({
      name: 'SuburbLake',
      tag: 'water',
      transform: { x: 58, y: -0.5, z: -50, width: 42, height: 0.16, depth: 34 },
      renderable: {
        type: 'cylinder3d',
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.12,
        roughness: 0.1,
        metalness: 0.35,
        opacity: 0.86,
      },
      isStatic: true,
      isTrigger: true,
    })
  );

  // 緑の丘ドーム
  const hills: ReadonlyArray<[number, number, number, number]> = [
    [138, -88, 52, 16],
    [146, -24, 44, 14],
    [122, 68, 56, 18],
    [18, 108, 48, 14],
    [-86, 98, 52, 16],
    [-138, 12, 46, 14],
    [-124, -84, 54, 18],
    [68, -132, 50, 16],
  ];
  hills.forEach(([hx, hz, hs, hh], i) => {
    if (!isClearOfTrack(hx, hz, ROAD_HALF_WIDTH + hs * 0.25)) return;
    entities.push(
      createEntity({
        name: `SuburbHill_${i}`,
        tag: 'terrain',
        transform: { x: hx, y: -0.6, z: hz, width: hs, height: hh, depth: hs * 0.86 },
        renderable: { type: 'sphere3d', color: i % 2 === 0 ? '#4d7c0f' : '#65a30d', roughness: 0.92 },
        isStatic: true,
      })
    );
  });

  // 並木・森（広葉樹 & 針葉樹）
  const addSceneryTree = (x: number, z: number, scale: number, pine: boolean, idx: number): void => {
    if (!isClearOfTrack(x, z, ROAD_HALF_WIDTH + 6.5)) return;
    const trunkH = 3.2 * scale;
    entities.push(
      createEntity({
        name: `SceneryTree_${idx}_Trunk`,
        tag: 'nature',
        transform: { x, y: -0.6 + trunkH * 0.5, z, width: 0.72 * scale, height: trunkH, depth: 0.72 * scale },
        renderable: { type: 'cylinder3d', color: '#78350f', roughness: 0.92 },
        isStatic: true,
      })
    );
    if (pine) {
      entities.push(
        createEntity({
          name: `SceneryTree_${idx}_Pine1`,
          tag: 'nature',
          transform: { x, y: -0.6 + trunkH + 1.0 * scale, z, width: 3.6 * scale, height: 2.6 * scale, depth: 3.6 * scale },
          renderable: { type: 'cone3d', color: '#15803d', roughness: 0.85 },
          isStatic: true,
        }),
        createEntity({
          name: `SceneryTree_${idx}_Pine2`,
          tag: 'nature',
          transform: { x, y: -0.6 + trunkH + 2.5 * scale, z, width: 2.4 * scale, height: 2.2 * scale, depth: 2.4 * scale },
          renderable: { type: 'cone3d', color: '#16a34a', roughness: 0.85 },
          isStatic: true,
        })
      );
    } else {
      entities.push(
        createEntity({
          name: `SceneryTree_${idx}_Crown`,
          tag: 'nature',
          transform: { x, y: -0.6 + trunkH + 1.3 * scale, z, width: 3.4 * scale, height: 2.8 * scale, depth: 3.4 * scale },
          renderable: { type: 'sphere3d', color: idx % 3 === 0 ? '#22c55e' : '#16a34a', roughness: 0.82 },
          isStatic: true,
        })
      );
    }
  };
  const treeSpots: ReadonlyArray<[number, number, number]> = [
    [16, 46, 1.1], [28, 36, 1.2], [44, 18, 1.0], [58, 12, 1.3],
    [82, 10, 1.15], [92, -16, 1.25], [96, -34, 1.1], [78, -62, 1.35],
    [52, -16, 1.0], [28, -56, 1.2], [12, -96, 1.3], [-14, -98, 1.15],
    [48, -102, 1.2], [72, -104, 1.35], [108, -82, 1.4], [142, -48, 1.3],
    [144, 18, 1.2], [124, 58, 1.35], [88, 92, 1.3], [46, 98, 1.2],
    [8, 96, 1.15], [-38, 92, 1.3], [-76, 82, 1.25], [-116, 62, 1.35],
    [-124, -12, 1.2], [-108, -58, 1.3], [-82, -74, 1.25], [-46, -104, 1.15],
  ];
  treeSpots.forEach(([tx, tz, sc], i) => addSceneryTree(tx, tz, sc, i % 2 === 1, i));

  // 遠景の山脈（雪冠付き円錐山）
  const mountains: ReadonlyArray<[number, number, number, number]> = [
    [-145, -135, 68, 56],
    [-60, -155, 76, 64],
    [36, -158, 72, 58],
    [136, -142, 66, 54],
    [172, -52, 64, 48],
    [168, 54, 70, 52],
    [98, 142, 74, 56],
    [-16, 152, 68, 52],
    [-132, 134, 72, 58],
    [-168, 28, 64, 46],
  ];
  mountains.forEach(([mx, mz, ms, mh], i) => {
    entities.push(
      createEntity({
        name: `DistantPeak_${i}`,
        tag: 'terrain',
        transform: { x: mx, y: -0.6 + mh * 0.5, z: mz, width: ms, height: mh, depth: ms * 0.94 },
        renderable: { type: 'cone3d', color: '#64748b', roughness: 0.95 },
        isStatic: true,
      }),
      createEntity({
        name: `DistantSnow_${i}`,
        tag: 'terrain',
        transform: { x: mx, y: -0.6 + mh * 0.81, z: mz, width: ms * 0.44, height: mh * 0.42, depth: ms * 0.42 },
        renderable: { type: 'cone3d', color: '#f8fafc', roughness: 0.88 },
        isStatic: true,
      })
    );
  });

  // スタートゲート
  const st = track.sampleAt(0);
  const stEuler = basisToEulerXYZ(st.rx, st.ry, st.rz, st.ux, st.uy, st.uz, st.tx, st.ty, st.tz);
  entities.push(
    createEntity({
      name: 'StartLine',
      tag: 'start',
      transform: { x: st.x + st.ux * 0.05, y: st.y + st.uy * 0.05, z: st.z + st.uz * 0.05, ...stEuler, width: ROAD_HALF_WIDTH * 2, height: 0.06, depth: 2.2 },
      renderable: { type: 'box3d', color: '#f8fafc', emissive: '#e2e8f0', emissiveIntensity: 0.4, roundness: 0 },
      isStatic: true,
    })
  );
  for (const side of [-1, 1] as const) {
    entities.push(
      createEntity({
        name: `StartPillar_${side}`,
        tag: 'arch',
        transform: {
          x: st.x + st.rx * side * (ROAD_HALF_WIDTH + 0.6) + st.ux * 4.2,
          y: st.y + st.ry * side * (ROAD_HALF_WIDTH + 0.6) + st.uy * 4.2,
          z: st.z + st.rz * side * (ROAD_HALF_WIDTH + 0.6) + st.uz * 4.2,
          ...stEuler,
          width: 1.2,
          height: 8.4,
          depth: 1.2,
        },
        renderable: { type: 'cylinder3d', color: '#dc2626' },
        isStatic: true,
      })
    );
  }
  entities.push(
    createEntity({
      name: 'StartBanner',
      tag: 'arch',
      transform: { x: st.x + st.ux * 8.2, y: st.y + st.uy * 8.2, z: st.z + st.uz * 8.2, ...stEuler, width: ROAD_HALF_WIDTH * 2 + 2.4, height: 1.6, depth: 1.4 },
      renderable: { type: 'box3d', color: '#ef4444', emissive: '#b91c1c', emissiveIntensity: 0.8 },
      isStatic: true,
    })
  );

  // ダッシュボード・ジャンプ台・バンパー
  BOOST_RATIOS.forEach(([ratio, lat], idx) => {
    const pos = track.samplePointOffset(track.totalLength * ratio, lat, 0.08);
    const eul = basisToEulerXYZ(pos.sample.rx, pos.sample.ry, pos.sample.rz, pos.sample.ux, pos.sample.uy, pos.sample.uz, pos.sample.tx, pos.sample.ty, pos.sample.tz);
    entities.push(createEntity({ name: `BoostPad_${idx}`, tag: 'boostpad', transform: { x: pos.x, y: pos.y, z: pos.z, ...eul, width: 4.4, height: 0.14, depth: 6.5 }, renderable: { type: 'box3d', color: '#f97316', emissive: '#fb923c', emissiveIntensity: 2.0 }, isStatic: true }));
  });

  JUMP_RATIOS.forEach(([ratio, lat], idx) => {
    const pos = track.samplePointOffset(track.totalLength * ratio, lat, 0.28);
    const eul = basisToEulerXYZ(pos.sample.rx, pos.sample.ry, pos.sample.rz, pos.sample.ux, pos.sample.uy, pos.sample.uz, pos.sample.tx, pos.sample.ty, pos.sample.tz);
    entities.push(createEntity({ name: `JumpRamp_${idx}`, tag: 'jumpramp', transform: { x: pos.x, y: pos.y, z: pos.z, ...eul, rotationX: eul.rotationX + 0.18, width: 11, height: 0.55, depth: 6 }, renderable: { type: 'box3d', color: '#eab308', emissive: '#facc15', emissiveIntensity: 1.5 }, isStatic: true }));
  });

  BUMPER_RATIOS.forEach(([ratio, lat], idx) => {
    const pos = track.samplePointOffset(track.totalLength * ratio, lat, 1.5);
    entities.push(createEntity({ name: `Bumper_${idx}`, tag: 'bumper', transform: { x: pos.x, y: pos.y, z: pos.z, width: 2.1, height: 2.8, depth: 2.1 }, renderable: { type: 'capsule3d', color: '#22d3ee', emissive: '#06b6d4', emissiveIntensity: 2.2 }, isStatic: true }));
  });

  // アイテムボックス & コイン
  ITEMBOX_RATIOS.forEach((ratio, rIdx) => {
    ITEMBOX_LATS.forEach((lat, cIdx) => {
      const pos = track.samplePointOffset(track.totalLength * ratio, lat, 1.15);
      entities.push(createEntity({ name: `ItemBox_${rIdx}_${cIdx}`, tag: 'itembox', transform: { x: pos.x, y: pos.y, z: pos.z, width: 1.45, height: 1.45, depth: 1.45 }, renderable: { type: 'box3d', color: '#c084fc', emissive: '#a855f7', emissiveIntensity: 1.6, opacity: 0.88 }, isStatic: true, isTrigger: true }));
    });
  });

  COIN_GROUPS.forEach(([ratio, lat], gIdx) => {
    for (let i = 0; i < 5; i++) {
      const pos = track.samplePointOffset(track.normalizeS(track.totalLength * ratio + i * 3.4), lat, 0.85);
      entities.push(createEntity({ name: `Coin_${gIdx}_${i}`, tag: 'coin', transform: { x: pos.x, y: pos.y, z: pos.z, rotationX: Math.PI / 2, width: 0.9, height: 0.22, depth: 0.9 }, renderable: { type: 'cylinder3d', color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 1.8, metalness: 0.65, roughness: 0.25 }, isStatic: true, isTrigger: true }));
    }
  });

  // 12台カート + パーツ Entity
  RACER_DEFS.forEach((cfg, i) => {
    const isPlayer = i === RACER_DEFS.length - 1;
    const row = Math.floor(i / 2);
    const col = i % 2 === 0 ? -1 : 1;
    const startS = track.normalizeS(track.totalLength - 6 - row * 4.4);
    const pt = track.samplePointOffset(startS, col * 2.7, 0.55);
    const yaw = Math.atan2(-pt.sample.tx, -pt.sample.tz);

    entities.push(createEntity({ name: cfg.name, tag: isPlayer ? 'player' : 'ai_kart', transform: { x: pt.x, y: pt.y, z: pt.z, rotationY: yaw, width: 1.55, height: 0.72, depth: 2.35 }, renderable: { type: 'box3d', color: cfg.color, emissive: cfg.accent, emissiveIntensity: 0.25, roughness: 0.3, metalness: 0.35, roundness: 0.28 }, isStatic: true }));
    entities.push(createEntity({ name: `${cfg.name}_Helmet`, tag: 'kart_part', transform: { x: pt.x, y: pt.y + 0.65, z: pt.z, width: 0.82, height: 0.82, depth: 0.82 }, renderable: { type: 'sphere3d', color: cfg.helmet, roughness: 0.25 }, isStatic: true }));
    entities.push(createEntity({ name: `${cfg.name}_SparkL`, tag: 'kart_fx', transform: { x: pt.x, y: pt.y, z: pt.z, width: 0.45, height: 0.45, depth: 0.45 }, renderable: { type: 'sphere3d', color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 2.4, visible: false }, isStatic: true }));
    entities.push(createEntity({ name: `${cfg.name}_SparkR`, tag: 'kart_fx', transform: { x: pt.x, y: pt.y, z: pt.z, width: 0.45, height: 0.45, depth: 0.45 }, renderable: { type: 'sphere3d', color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 2.4, visible: false }, isStatic: true }));
    entities.push(createEntity({ name: `${cfg.name}_AntiGrav`, tag: 'kart_fx', transform: { x: pt.x, y: pt.y, z: pt.z, width: 1.9, height: 0.16, depth: 2.6 }, renderable: { type: 'box3d', color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 2.2, visible: false }, isStatic: true }));
    entities.push(createEntity({ name: `${cfg.name}_HeldItem`, tag: 'kart_fx', transform: { x: pt.x, y: pt.y, z: pt.z, width: 0.9, height: 0.9, depth: 0.9 }, renderable: { type: 'sphere3d', color: '#22c55e', emissive: '#22c55e', emissiveIntensity: 1.2, visible: false }, isStatic: true }));
    entities.push(createEntity({ name: `${cfg.name}_Lakitu`, tag: 'kart_fx', transform: { x: pt.x, y: pt.y, z: pt.z, width: 1.4, height: 0.85, depth: 1.4 }, renderable: { type: 'sphere3d', color: '#f8fafc', emissive: '#cbd5e1', emissiveIntensity: 0.8, visible: false }, isStatic: true }));
  });

  // 汎用 Custom Script コントローラ Entity
  entities.push(
    createEntity({
      name: 'KartRaceController',
      tag: 'controller',
      transform: { x: 0, y: 8, z: 32 },
      renderable: { type: 'box3d', color: '#38bdf8', visible: false },
      isStatic: true,
      isTrigger: true,
      components: {
        script: { enabled: true, language: 'python', code: KART_CONTROLLER_SCRIPT },
      },
    })
  );

  // 汎用 UIWidget 群（ラベル・ゲージ・Minimap）
  const uiWidgets = [
    createUIWidget({ type: 'label', label: '', bindVariable: 'kart_item1', x: 2, y: 10, color: 'rgba(15,23,42,0.85)', textColor: '#f8fafc', fontSize: 18 }),
    createUIWidget({ type: 'label', label: '', bindVariable: 'kart_item2', x: 2, y: 18, color: 'rgba(15,23,42,0.75)', textColor: '#cbd5e1', fontSize: 13 }),
    createUIWidget({ type: 'label', label: '', bindVariable: 'kart_guard', x: 18, y: 11, color: '#065f46', textColor: '#a7f3d0', fontSize: 13 }),
    createUIWidget({ type: 'label', label: '', bindVariable: 'kart_coins', x: 2, y: 74, color: 'rgba(15,23,42,0.84)', textColor: '#facc15', fontSize: 17 }),
    createUIWidget({ type: 'label', label: '', bindVariable: 'kart_speed', x: 2, y: 81, color: 'rgba(15,23,42,0.84)', textColor: '#f8fafc', fontSize: 18 }),
    createUIWidget({ type: 'bar', label: 'DRIFT MT', bindVariable: 'kart_drift', maxValue: 3, currentValue: 0, x: 2, y: 88, color: '#38bdf8', textColor: '#e2e8f0' }),
    createUIWidget({ type: 'label', label: '', bindVariable: 'kart_status', x: 16, y: 81, color: '#1e3a5f', textColor: '#7dd3fc', fontSize: 13 }),
    createUIWidget({ type: 'label', label: '', bindVariable: 'kart_lap', x: 82, y: 10, color: 'rgba(15,23,42,0.84)', textColor: '#38bdf8', fontSize: 17 }),
    createUIWidget({ type: 'minimap', label: 'Course Map', x: 82, y: 17, color: 'rgba(15,23,42,0.8)', trackTag: 'road', playerTag: 'player', markerTag: 'ai_kart' }),
    createUIWidget({ type: 'label', label: '', bindVariable: 'kart_rank', x: 82, y: 82, color: 'rgba(15,23,42,0.88)', textColor: '#facc15', fontSize: 28 }),
    createUIWidget({ type: 'label', label: '', bindVariable: 'kart_banner', x: 42, y: 26, color: 'rgba(15,23,42,0.72)', textColor: '#facc15', fontSize: 28 }),
  ];

  return {
    version: 2,
    environment: {
      ...DEFAULT_ENVIRONMENT,
      backgroundColor: '#60a5fa',
      skyPreset: 'day',
      bgmPreset: 'adventure',
      fogEnabled: true,
      fogColor: '#dbeafe',
      fogNear: 120,
      fogFar: 420,
      ambientIntensity: 0.92,
    },
    entities: entities.map(serializeEntity),
    uiWidgets,
    variables: {
      kart_item1: '□ EMPTY',
      kart_item2: 'NEXT: □',
      kart_guard: '',
      kart_coins: '🪙 0 / 10',
      kart_speed: '0 km/h',
      kart_drift: 0,
      kart_status: '',
      kart_lap: 'LAP 1 / 3',
      kart_rank: '12th / 12',
      kart_banner: '',
    },
  };
}

/**
 * 汎用パーツ（Entity + Custom Script + UIWidget Minimap）だけで構成されたマリオカート風レース。
 * 編集モードで KartRaceController を選んで「大きく編集」すると全ルール・数値を自在に改造できる。
 */
export class KartSampleGame implements IGameLogic {
  readonly name = 'Blocka Kart GP (Generic Script)';
  private readonly behaviors = new BehaviorSystem();

  init(ctx: GameContext): void {
    this.behaviors.reset();
    ctx.scene.fromJSON(createKartGrandPrixScene());
    const player = ctx.scene.findOneByTag('player');
    if (player) {
      ctx.setCameraTarget(player.transform.x, player.transform.y + 1.5, player.transform.z);
    }
    ctx.setHud({
      phase: 'title',
      score: 0,
      timeLeft: 0,
      message: 'Blocka Kart GP (汎用パーツ+Script製): ▶ PLAYで12台レース！STOP後 KartRaceController を改造可能',
    });
  }

  onRestart(ctx: GameContext): void {
    this.behaviors.reset();
    ctx.sound.setBgmTempo(1.0, 1.0);
    const player = ctx.scene.findOneByTag('player');
    if (player) {
      ctx.setCameraTarget(player.transform.x, player.transform.y + 1.5, player.transform.z);
    }
    ctx.setHud({ score: 0, timeLeft: 0 });
  }

  update(ctx: GameContext, dt: number, collisions: CollisionEvent[]): void {
    this.behaviors.update(ctx, dt, collisions);
  }
}
