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

const ROAD_HALF_WIDTH = 12.2;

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

const ITEMBOX_RATIOS = [0.15, 0.36, 0.60, 0.82];
const ITEMBOX_LATS = [-8.4, -4.2, 0, 4.2, 8.4];
const COIN_GROUPS: ReadonlyArray<readonly [number, number]> = [
  [0.08, 3.5],
  [0.31, -4.0],
  [0.62, 4.0],
  [0.86, -3.2],
];

// ドッスン [trackRatio, lateral, phaseOffset]
const THWOMP_RATIOS: ReadonlyArray<readonly [number, number, number]> = [
  [0.20, -4.2, 0.0],
  [0.54, 4.4, 1.4],
  [0.85, 0.0, 2.7],
];

// パックンフラワー [trackRatio, lateral, phaseOffset]
const PIRANHA_RATIOS: ReadonlyArray<readonly [number, number, number]> = [
  [0.12, 9.8, 0.0],
  [0.34, -9.8, 1.1],
  [0.63, 9.8, 2.2],
  [0.78, -9.8, 3.3],
];

export const KART_CONTROLLER_SCRIPT = `# === Clarity Kart GP (Python 3 / Pyodide + SplinePath + UIWidget) ===
# 役割: 12台レースの走行物理・ドリフトMT・アイテム・AI・カメラ・HUD を一括制御
# 改造ヒント:
#   - 最高速や加速を変える → CONFIG["base_top_speed"] / CONFIG["accel_rate"]
#   - 周回数を変える → CONFIG["total_laps"]
#   - ドリフト溜め時間・MT威力 → drift_times / mt_durations / mt_powers
import json
import math
import random

# レース全体で使うチューニング定数（ここを書き換えるだけで走りが激変！）
CONFIG = {
    "total_laps": 3,               # ゴールまでの周回数
    "base_top_speed": 34.0,        # 基本の最高速度（m/s）
    "coin_speed_bonus": 0.45,      # コイン1枚あたりの最高速ボーナス
    "accel_rate": 24.0,            # 加速度
    "brake_rate": 32.0,            # ブレーキ力
    "coast_drag": 11.0,            # アクセルを離したときの減速
    "gravity": -36.0,              # ジャンプ時の重力加速度
    "hop_impulse": 7.4,            # ドリフト開始ホップの強さ
    "jump_ramp_impulse": 14.5,     # ジャンプ台での飛び出し力
    "road_half_width": 12.2,       # 舗装路面の半幅（m）
    "fall_half_width": 21.5,       # 落下レスキュー判定の半幅（m）
    "kart_radius": 1.15,           # カート同士の当たり判定半径
    "drift_times": [0.65, 1.45, 2.45],   # Lv1(青) / Lv2(橙) / Lv3(紫) までの秒数
    "mt_durations": [0.0, 0.65, 1.15, 1.75],  # 各段階ミニターボの持続秒数
    "mt_powers": [0.0, 9.5, 13.0, 16.5],      # 各段階ミニターボの速度上乗せ
    "final_lap_tempo": 1.25,       # ファイナルラップの BGM 速度倍率
    "final_lap_pitch": 1.122,      # ファイナルラップの BGM ピッチ倍率
}

CONTROL_POINTS = json.loads(r'''${JSON.stringify(KART_CONTROL_POINTS)}''')
RACERS = json.loads(r'''${JSON.stringify(RACER_DEFS)}''')
BOOST_SPECS = json.loads(r'''${JSON.stringify(BOOST_RATIOS)}''')
JUMP_SPECS = json.loads(r'''${JSON.stringify(JUMP_RATIOS)}''')
BUMPER_SPECS = json.loads(r'''${JSON.stringify(BUMPER_RATIOS)}''')
THWOMP_SPECS = json.loads(r'''${JSON.stringify(THWOMP_RATIOS)}''')
PIRANHA_SPECS = json.loads(r'''${JSON.stringify(PIRANHA_RATIOS)}''')

ITEM_META = {
    "banana": {"label": "バナナ", "icon": "🍌", "holdable": True, "color": "#facc15"},
    "green_shell": {"label": "ミドリこうら", "icon": "🟢", "holdable": True, "color": "#22c55e"},
    "red_shell": {"label": "アカこうら", "icon": "🔴", "holdable": True, "color": "#ef4444"},
    "mushroom": {"label": "キノコ", "icon": "🍄", "holdable": False, "color": "#f97316"},
    "fire_flower": {"label": "ファイアフラワー", "icon": "🔥", "holdable": False, "color": "#fb923c"},
    "mega_mushroom": {"label": "巨大キノコ", "icon": "🍄", "holdable": False, "color": "#f59e0b"},
    "star": {"label": "スター", "icon": "⭐", "holdable": False, "color": "#fde047"},
    "bullet_bill": {"label": "キラー", "icon": "🚀", "holdable": False, "color": "#1e293b"},
    "lightning": {"label": "サンダー", "icon": "⚡", "holdable": False, "color": "#eab308"},
    "blue_shell": {"label": "トゲゾー", "icon": "🔵", "holdable": False, "color": "#38bdf8"},
}
ALL_ITEMS = list(ITEM_META.keys())

# カートの向き (yaw) と路面の法線 (up) から、坂道に沿った前方向ベクトルを求める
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

# 現在の順位に応じてアイテムを抽選する（下位ほどキラー・巨大キノコ・サンダー・スターが出やすい逆転仕様）
def roll_item(rank):
    r = random.random()
    if rank <= 1:
        return "banana" if r < 0.45 else ("green_shell" if r < 0.78 else ("fire_flower" if r < 0.92 else "mushroom"))
    if rank <= 4:
        return "red_shell" if r < 0.24 else ("fire_flower" if r < 0.44 else ("green_shell" if r < 0.62 else ("banana" if r < 0.76 else ("mega_mushroom" if r < 0.90 else "mushroom"))))
    if rank <= 8:
        return "mega_mushroom" if r < 0.22 else ("fire_flower" if r < 0.40 else ("mushroom" if r < 0.58 else ("red_shell" if r < 0.74 else ("bullet_bill" if r < 0.88 else "star"))))
    return "bullet_bill" if r < 0.28 else ("mega_mushroom" if r < 0.50 else ("star" if r < 0.68 else ("lightning" if r < 0.82 else ("blue_shell" if r < 0.92 else "mushroom"))))

def is_invincible(k):
    return k.star_timer > 0 or k.bullet_timer > 0 or k.mega_timer > 0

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
        pos = state.track.samplePointOffset(p.s, max(-14.5, min(14.5, p.lateral)), 0.85)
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
                "emissiveIntensity": 1.6,
                "metalness": 0.8,
                "roughness": 0.2,
                "visualPreset": "gold_coin",
            },
            "isStatic": True,
            "isTrigger": True,
        })
        state.next_id += 1
        if state.ctx_ref is not None:
            state.ctx_ref.scene.add(ent)
        state.coins.append(State(entity=ent, x=pos.x, y=pos.y, z=pos.z, rot_y=0.0, respawn=0.0, dropped=True))

def spin_out(k, dur, state):
    if is_invincible(k) or k.invuln_timer > 0 or k.lakitu_timer > 0:
        return
    k.spin_out_timer = max(k.spin_out_timer, dur)
    k.invuln_timer = dur + 0.9
    k.speed *= 0.35
    k.is_drifting = False
    k.drift_dir = 0
    k.drift_charge = 0.0
    k.drift_level = 0
    drop_coins(k, 3, state)

# レース開始時に1回だけ呼ばれ、コースのスプライン・ギミック・12台のスタート位置を構築する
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
    state.thwomps = []
    for idx, (ratio, lat, phase) in enumerate(THWOMP_SPECS):
        pt = track.samplePointOffset(track.totalLength * ratio, lat, 0.0)
        state.thwomps.append(State(
            body=by_name.get(f"Thwomp_{idx}"),
            eyes=by_name.get(f"ThwompEyes_{idx}"),
            x=pt.x, y=pt.y, z=pt.z,
            ux=pt.sample.ux, uy=pt.sample.uy, uz=pt.sample.uz,
            tx=pt.sample.tx, ty=pt.sample.ty, tz=pt.sample.tz,
            phase=phase, prev_slam=False, y_off=7.4,
        ))
    state.piranhas = []
    for idx, (ratio, lat, phase) in enumerate(PIRANHA_SPECS):
        pt = track.samplePointOffset(track.totalLength * ratio, lat, 0.0)
        inward = -1.0 if lat > 0 else 1.0
        state.piranhas.append(State(
            stem=by_name.get(f"PiranhaStem_{idx}"),
            head=by_name.get(f"PiranhaHead_{idx}"),
            x=pt.x, y=pt.y, z=pt.z,
            rx=pt.sample.rx * inward, ry=pt.sample.ry * inward, rz=pt.sample.rz * inward,
            ux=pt.sample.ux, uy=pt.sample.uy, uz=pt.sample.uz,
            phase=phase, stun_t=0.0, head_x=pt.x, head_y=pt.y + 1.5, head_z=pt.z, ext=0.0,
        ))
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
            is_drifting=False, drift_dir=0, drift_charge=0.0, drift_level=0, last_mt_level=0,
            boost_timer=0.0, boost_power=0.0, trick_timer=0.0, trick_ready=False,
            spin_timer=0.0, spin_cd=0.0, star_timer=0.0, spin_out_timer=0.0,
            bullet_timer=0.0, mega_timer=0.0, shrink_timer=0.0, kart_scale=1.0,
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
    state.ach_rocket = False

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
    ctx.set_variable("clarity_game_id", "kart-grand-prix")
    ctx.set_variable("kart_course_id", "riviera_gp")
    ctx.set_variable("kart_finish_time", 0)
    ctx.sound.set_bgm_tempo(1.0, 1.0)
    ctx.show_dialogue([
        {"speaker": "実況アナウンサー", "text": "リビエラ・グランプリ開幕！トンネル・赤いアーチ橋・ドッスンを突破して栄光のチェッカーを目指せ！", "portrait": "🏁", "accentColor": "#38bdf8", "mood": "happy", "duration": 4.2},
        {"speaker": "宿敵クッパ", "text": "ガハハ！俺様から1位は渡さないぞ。広くなったコースで勝負だ！", "portrait": "🐢", "accentColor": "#f97316", "side": "right", "mood": "angry", "duration": 3.6},
    ], mode="comms", dialogue_id="kart_intro")

# 毎フレーム呼ばれるレースメインループ（入力 → 物理 → 判定 → 演出 → カメラ → HUD）
def on_update(self, ctx, dt, collisions, state):
    dt = float(dt)
    # タブ切替直後など異常な dt を安全な 60FPS 値に補正
    if not math.isfinite(dt) or dt < 0.0 or dt > 0.1:
        dt = 1.0 / 60.0
    state.ctx_ref = ctx
    track = state.track
    player = state.karts[-1]
    if state.banner_t > 0:
        state.banner_t = max(0.0, state.banner_t - dt)
        if state.banner_t == 0:
            state.banner = ""

    # --- 1) プレイヤー入力（キーボード＋タッチ仮想スティック）を取得 ---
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

    # --- 2) カウントダウン（3→2→1→GO!!）＆ロケットスタート／エンスト判定 ---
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
                            if not state.ach_rocket:
                                state.ach_rocket = True
                                ctx.unlock_achievement({
                                    "id": "kart_rocket_start",
                                    "title": "ロケットスタート！",
                                    "description": "完璧なタイミングでスタートダッシュ成功",
                                    "icon": "🚀",
                                }, "kart-grand-prix")
    # --- 3) レース本編（AI操舵・ドリフト・ミニターボ・速度更新） ---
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
                        -8.2,
                        min(8.2, RACERS[k.index]["lane"] + math.sin(k.s * 0.05 + k.index) * 2.6),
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
            if k.boost_timer <= 0.0:
                k.last_mt_level = 0
            k.trick_timer = max(0.0, k.trick_timer - dt)
            k.spin_timer = max(0.0, k.spin_timer - dt)
            k.spin_cd = max(0.0, k.spin_cd - dt)
            k.star_timer = max(0.0, k.star_timer - dt)
            k.bullet_timer = max(0.0, k.bullet_timer - dt)
            k.mega_timer = max(0.0, k.mega_timer - dt)
            k.shrink_timer = max(0.0, k.shrink_timer - dt)
            k.spin_out_timer = max(0.0, k.spin_out_timer - dt)
            target_scale = 1.85 if k.mega_timer > 0 else (0.55 if k.shrink_timer > 0 else 1.0)
            k.kart_scale += (target_scale - k.kart_scale) * min(1.0, dt * 8.0)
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
                        k.last_mt_level = k.drift_level
                        if k.is_player:
                            mt_labels = {
                                1: ("💙 MINI-TURBO!", 0.85),
                                2: ("🧡 SUPER MINI-TURBO!", 1.05),
                                3: ("💜 ULTRA MINI-TURBO!", 1.25),
                            }
                            b_text, b_dur = mt_labels.get(k.drift_level, ("MINI-TURBO!", 0.85))
                            set_banner(state, b_text, b_dur)
                            ctx.sound.play_tone(320 + k.drift_level * 90, 880 + k.drift_level * 120, 0.22, "sawtooth", 0.13)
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
                26.0 if k.bullet_timer > 0 else 0.0,
                11.0 if k.star_timer > 0 else 0.0,
                10.5 if k.mega_timer > 0 else 0.0,
                k.boost_power if k.boost_timer > 0 else 0.0,
                11.5 if k.spin_timer > 0 else 0.0,
            )
            max_spd = (
                (CONFIG["base_top_speed"] + min(10, k.coins) * CONFIG["coin_speed_bonus"])
                * (1.0 if k.is_player else k.ai_skill)
                + bonus
            )
            if k.shrink_timer > 0 and not is_invincible(k):
                max_spd *= 0.78
            if k.surface == "offroad" and not is_invincible(k) and k.boost_timer <= 0:
                max_spd *= 0.6

            if k.bullet_timer > 0:
                # キラー発動中: コース中央を高速オートパイロット走行
                k.is_drifting = False
                k.drift_dir = 0
                k.drift_charge = 0.0
                k.drift_level = 0
                k.speed += (max_spd - k.speed) * min(1.0, dt * 8.5)
                b_tgt = track.samplePointOffset(k.s + 16.0, 0.0, 0.55)
                bfx, _bfy, bfz = get_fwd(k)
                bfl = math.hypot(bfx, bfz) or 1.0
                bdx, bdz = b_tgt.x - k.x, b_tgt.z - k.z
                btl = math.hypot(bdx, bdz) or 1.0
                b_steer = max(-1.0, min(1.0, ((bfx / bfl) * (bdz / btl) - (bfz / bfl) * (bdx / btl)) * 4.5))
                k.yaw -= b_steer * 3.0 * dt
            elif locked:
                k.speed = max(0.0, k.speed - CONFIG["coast_drag"] * 2.2 * dt)
            elif k.boost_timer > 0 or k.star_timer > 0 or k.mega_timer > 0:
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
            if not locked and k.bullet_timer <= 0:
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
                wall_lim = CONFIG["road_half_width"] + 2.0
            else:
                wall_lim = CONFIG["road_half_width"] + 2.6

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
                    if is_fin:
                        ctx.scene.set_environment({
                            "skyPreset": "sunset",
                            "backgroundColor": "#fb923c",
                            "fogEnabled": True,
                            "fogColor": "#fed7aa",
                            "fogNear": 150,
                            "fogFar": 460,
                            "ambientIntensity": 0.92,
                        })
                        ctx.show_dialogue([
                            {"speaker": "実況アナウンサー", "text": "ファイナルラップ突入！黄金の夕焼けがリビエラ海岸を染める！最後の逆転を狙え！", "portrait": "🌇", "accentColor": "#facc15", "mood": "determined", "duration": 4.0},
                        ], mode="comms", dialogue_id="kart_final_lap")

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
                    ctx.set_variable("kart_finish_time", round(state.race_time, 2))
                    if k.rank <= 3:
                        ctx.sound.play_clear()
                    score = max(0, (len(RACERS) - k.rank + 1) * 100 + k.coins * 10)
                    rank_grade = "S" if k.rank == 1 else ("A" if k.rank <= 3 else ("B" if k.rank <= 6 else "C"))
                    achs = [{"id": "kart_finish", "title": "リビエラ完走", "description": "3周レースをフィニッシュ", "icon": "🏁"}]
                    if k.rank <= 3:
                        achs.append({"id": "kart_podium", "title": "表彰台フィニッシュ", "description": "3位以内でゴールした", "icon": "🥉"})
                    if k.rank == 1:
                        achs.append({"id": "kart_champion", "title": "GPチャンピオン", "description": "12台の頂点に立った", "icon": "👑"})
                    if k.coins >= 10:
                        achs.append({"id": "kart_coin_master", "title": "コインMAX", "description": "コイン10枚でフィニッシュ", "icon": "🪙"})
                    for aid in ("StartAuraL", "StartAuraR"):
                        ae = next((e for e in ctx.scene.get_all() if e.name == aid), None)
                        if ae is not None:
                            ae.renderable.visible = True
                    ctx.set_result({
                        "gameId": "kart-grand-prix",
                        "title": "GRAND PRIX CHAMPION!" if k.rank == 1 else f"FINISH! {k.rank}位",
                        "subtitle": f"リビエラ・グランプリ {k.rank}位 / {len(RACERS)}台",
                        "outcome": "clear",
                        "rank": rank_grade,
                        "score": score,
                        "timeSeconds": round(state.race_time, 2),
                        "lowerTimeIsBetter": True,
                        "stats": [
                            {"label": "順位", "value": f"{k.rank} / {len(RACERS)}"},
                            {"label": "コイン", "value": f"{k.coins} / 10"},
                        ],
                        "achievements": achs,
                        "unlockedReward": "ゴールドマシン称号" if k.rank == 1 else "グランプリ完走勲章",
                    })
                    ctx.set_hud({
                        "phase": "clear",
                        "score": score,
                        "message": f"FINISH! {k.rank}位 / {len(RACERS)}台 (Time: {state.race_time:.2f}s)",
                    })

        # カート同士の衝突 & 巨大化クラッシュ / キラー吹き飛ばし / 反重力スピンターボ
        karts = state.karts
        for i in range(len(karts)):
            a = karts[i]
            if a.lakitu_timer > 0:
                continue
            for j in range(i + 1, len(karts)):
                b = karts[j]
                if b.lakitu_timer > 0:
                    continue
                min_pair = CONFIG["kart_radius"] * (a.kart_scale + b.kart_scale)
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
                a_inv = is_invincible(a)
                b_inv = is_invincible(b)
                if a_inv and not b_inv:
                    spin_out(b, 1.15, state)
                    if a.mega_timer > 0:
                        b.shrink_timer = max(b.shrink_timer, 2.5)
                        if a.is_player:
                            set_banner(state, "🍄 巨大クラッシュ!!", 1.1)
                            ctx.shake_camera(0.35, 0.25)
                    elif a.bullet_timer > 0 and a.is_player:
                        set_banner(state, "🚀 キラー激突!!", 1.0)
                elif b_inv and not a_inv:
                    spin_out(a, 1.15, state)
                    if b.mega_timer > 0:
                        a.shrink_timer = max(a.shrink_timer, 2.5)
                        if b.is_player:
                            set_banner(state, "🍄 巨大クラッシュ!!", 1.1)
                            ctx.shake_camera(0.35, 0.25)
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

        # ドッスン（周期落下＆衝撃波＋押しつぶし判定）
        for th in state.thwomps:
            cyc = (state.race_time + th.phase) % 4.2
            shake_x = 0.0
            if cyc < 1.35:
                y_off = 7.4
                slamming = False
            elif cyc < 1.9:
                y_off = 7.4
                shake_x = math.sin(cyc * 48.0) * 0.22
                slamming = False
            elif cyc < 2.12:
                t_s = (cyc - 1.9) / 0.22
                y_off = 7.4 - (7.4 - 2.2) * (t_s * t_s)
                slamming = True
            elif cyc < 3.05:
                y_off = 2.2
                slamming = True
            else:
                t_r = (cyc - 3.05) / 1.15
                y_off = 2.2 + (7.4 - 2.2) * t_r
                slamming = False
            th.y_off = y_off
            if slamming and not th.prev_slam and y_off <= 2.5:
                th.prev_slam = True
                if math.hypot(player.x - th.x, player.z - th.z) < 34.0:
                    ctx.particles.emit({
                        "x": th.x, "y": th.y + 0.4, "z": th.z,
                        "count": 18, "color": "#cbd5e1",
                        "speedMin": 3.0, "speedMax": 8.5, "size": 0.5, "life": 0.5, "spreadZ": 4.5,
                    })
                    ctx.shake_camera(0.42, 0.28)
                    ctx.sound.play_tone(120, 48, 0.24, "sawtooth", 0.16)
            elif not slamming:
                th.prev_slam = False

            bx = th.x + th.ux * y_off + shake_x
            by = th.y + th.uy * y_off
            bz = th.z + th.uz * y_off
            if th.body is not None:
                th.body.transform.x = bx
                th.body.transform.y = by
                th.body.transform.z = bz
            if th.eyes is not None:
                th.eyes.transform.x = bx - th.tx * 1.48
                th.eyes.transform.y = by + 0.25
                th.eyes.transform.z = bz - th.tz * 1.48
                th.eyes.renderable.emissiveIntensity = 3.0 if (1.35 <= cyc < 2.2) else 1.3
            if y_off < 3.6:
                for k in karts:
                    if k.lakitu_timer > 0 or is_invincible(k):
                        continue
                    if math.hypot(k.x - th.x, k.z - th.z) < 3.05 and abs(k.y - th.y) < 3.5:
                        spin_out(k, 1.25, state)
                        k.shrink_timer = max(k.shrink_timer, 1.8)
                        if k.is_player:
                            set_banner(state, "ドッスンに押しつぶされた!!", 1.3)
                            ctx.sound.play_hit()

        # パックンフラワー（土管から飛び出して噛みつき・無敵＆ファイアで撃退可能）
        for pf in state.piranhas:
            if pf.stun_t > 0:
                pf.stun_t = max(0.0, pf.stun_t - dt)
                ext = 0.0
            else:
                wave = math.sin((state.race_time + pf.phase) * 1.9)
                ext = max(0.0, (wave + 0.15) / 1.15)
            pf.ext = ext
            stem_h = 0.6 + ext * 2.4
            lean = ext * 1.85
            hx = pf.x + pf.rx * lean + pf.ux * (1.2 + stem_h)
            hy = pf.y + pf.ry * lean + pf.uy * (1.2 + stem_h)
            hz = pf.z + pf.rz * lean + pf.uz * (1.2 + stem_h)
            pf.head_x, pf.head_y, pf.head_z = hx, hy, hz
            if pf.stem is not None:
                pf.stem.transform.x = pf.x + pf.rx * (lean * 0.45) + pf.ux * (1.1 + stem_h * 0.5)
                pf.stem.transform.y = pf.y + pf.ry * (lean * 0.45) + pf.uy * (1.1 + stem_h * 0.5)
                pf.stem.transform.z = pf.z + pf.rz * (lean * 0.45) + pf.uz * (1.1 + stem_h * 0.5)
                pf.stem.transform.height = stem_h
                pf.stem.renderable.visible = ext > 0.05
            if pf.head is not None:
                pf.head.transform.x = hx
                pf.head.transform.y = hy
                pf.head.transform.z = hz
                pf.head.renderable.visible = ext > 0.05
            if ext > 0.45:
                for k in karts:
                    if k.lakitu_timer > 0:
                        continue
                    if math.hypot(k.x - hx, k.y - hy, k.z - hz) < 2.65:
                        if is_invincible(k):
                            pf.stun_t = 5.0
                            ctx.particles.emit({
                                "x": hx, "y": hy, "z": hz,
                                "count": 14, "color": "#22c55e",
                                "speedMin": 2.5, "speedMax": 7.5, "size": 0.35, "life": 0.45, "spreadZ": 3.5,
                            })
                        else:
                            spin_out(k, 1.0, state)
                            if k.is_player:
                                set_banner(state, "フラワーにかまれた!!", 1.1)
                                ctx.sound.play_hit()

        # アイテムボックス（虹色クリスタル回転＋破壊時プリズム飛散）
        for box in state.item_boxes:
            if box.respawn > 0:
                box.respawn = max(0.0, box.respawn - dt)
                box.entity.renderable.visible = False
                continue
            box.rot_y = (box.rot_y + dt * 2.2) % (math.pi * 2.0)
            box.rot_x = (box.rot_x + dt * 0.9) % (math.pi * 2.0)
            b_tr = box.entity.transform
            b_rd = box.entity.renderable
            b_rd.visible = True
            b_tr.rotationY = box.rot_y
            b_tr.rotationX = box.rot_x * 0.35
            b_rd.emissive = f"hsl({round(state.hue)}, 88%, 62%)"
            for k in karts:
                if k.lakitu_timer > 0:
                    continue
                if math.hypot(k.x - box.x, k.y - box.y, k.z - box.z) < 2.35:
                    box.respawn = 3.5
                    ctx.particles.emit({
                        "x": box.x, "y": box.y + 0.2, "z": box.z,
                        "count": 14, "color": "#f472b6",
                        "speedMin": 3.5, "speedMax": 9.5, "size": 0.34, "life": 0.45, "spreadZ": 4.0,
                    })
                    ctx.particles.emit({
                        "x": box.x, "y": box.y + 0.2, "z": box.z,
                        "count": 12, "color": "#38bdf8",
                        "speedMin": 3.0, "speedMax": 8.5, "size": 0.3, "life": 0.4, "spreadZ": 4.0,
                    })
                    if k.is_player:
                        ctx.sound.play_tone(660, 1180, 0.14, "triangle", 0.14)
                    if k.item_slots[0] is None or k.item_slots[1] is None:
                        if k.roulette_timer <= 0:
                            k.roulette_timer = 1.5
                            k.roulette_disp = roll_item(k.rank)
                        elif k.item_slots[1] is None:
                            k.item_slots[1] = roll_item(k.rank)
                    break

        # コイン（回転＆取得時ゴールドスパークル）
        for i in range(len(state.coins) - 1, -1, -1):
            c = state.coins[i]
            if c.respawn > 0:
                c.respawn = max(0.0, c.respawn - dt)
                c.entity.renderable.visible = False
                continue
            c.rot_y = (c.rot_y + dt * 4.2) % (math.pi * 2.0)
            c.entity.renderable.visible = True
            c.entity.transform.rotationY = c.rot_y
            for k in karts:
                if k.lakitu_timer > 0:
                    continue
                if math.hypot(k.x - c.x, k.y - c.y, k.z - c.z) < 1.95:
                    if k.coins < 10:
                        k.coins += 1
                    ctx.particles.emit({
                        "x": c.x, "y": c.y + 0.3, "z": c.z,
                        "count": 10, "color": "#fde047",
                        "speedMin": 2.0, "speedMax": 6.0, "size": 0.24, "life": 0.35, "spreadZ": 2.5,
                    })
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
                        k.shrink_timer = 0.0
                        if k.is_player:
                            set_banner(state, "SUPER STAR!!", 1.8)
                    elif used == "bullet_bill":
                        k.bullet_timer = 4.2
                        k.invuln_timer = max(k.invuln_timer, 4.5)
                        k.shrink_timer = 0.0
                        k.spin_out_timer = 0.0
                        if k.is_player:
                            set_banner(state, "🚀 キラー発動!! 自動高速運転!", 2.0)
                            ctx.sound.play_tone(220, 980, 0.32, "sawtooth", 0.18)
                            ctx.shake_camera(0.4, 0.3)
                    elif used == "mega_mushroom":
                        k.mega_timer = 6.2
                        k.invuln_timer = max(k.invuln_timer, 6.2)
                        k.shrink_timer = 0.0
                        if k.is_player:
                            set_banner(state, "🍄 巨大化!! ライバルを踏みつぶせ!", 2.0)
                            ctx.sound.play_tone(260, 740, 0.28, "triangle", 0.18)
                    elif used == "fire_flower":
                        fx, _fy, fz = get_fwd(k)
                        base_yaw = math.atan2(-fx, -fz)
                        for ang_off in (-0.22, 0.0, 0.22):
                            fyaw = base_yaw + ang_off
                            fdx, fdz = -math.sin(fyaw), -math.cos(fyaw)
                            fpx, fpz = k.x + fdx * 2.2, k.z + fdz * 2.2
                            ent = create_entity({
                                "name": f"Fireball_{state.next_id}",
                                "tag": "projectile",
                                "transform": {"x": fpx, "y": k.y + 0.3, "z": fpz, "width": 0.95, "height": 0.95, "depth": 0.95},
                                "renderable": {"type": "sphere3d", "color": "#f97316", "emissive": "#ef4444", "emissiveIntensity": 2.4},
                                "isStatic": True,
                                "isTrigger": True,
                            })
                            state.next_id += 1
                            ctx.scene.add(ent)
                            state.projectiles.append(State(
                                type="fireball", owner_id=k.id, entity=ent,
                                x=fpx, y=k.y + 0.3, z=fpz, s=k.s,
                                dir_x=fdx, dir_z=fdz, speed=max(54.0, k.speed + 26.0),
                                bounces=2, life=5.5, arm=0.2, target_id=None,
                            ))
                        if k.is_player:
                            set_banner(state, "🔥 ファイアフラワー!", 1.2)
                            ctx.sound.play_tone(620, 320, 0.16, "sawtooth", 0.15)
                    elif used == "lightning":
                        if k.is_player:
                            set_banner(state, "⚡ サンダー発動!! ライバル縮小!", 2.0)
                        ctx.sound.play_tone(920, 140, 0.4, "sawtooth", 0.2)
                        ctx.shake_camera(0.6, 0.35)
                        for o in karts:
                            if o.id == k.id or o.rank >= k.rank or is_invincible(o):
                                continue
                            spin_out(o, 1.1, state)
                            o.shrink_timer = 4.8
                            ctx.particles.emit({
                                "x": o.x, "y": o.y + 1.4, "z": o.z,
                                "count": 14, "color": "#fde047",
                                "speedMin": 2.0, "speedMax": 7.0, "size": 0.35, "life": 0.45, "spreadZ": 3.0,
                            })
                    elif used == "blue_shell":
                        fx, _fy, fz = get_fwd(k)
                        fl = math.hypot(fx, fz) or 1.0
                        ent = create_entity({
                            "name": f"BlueShell_{state.next_id}",
                            "tag": "projectile",
                            "transform": {"x": k.x, "y": k.y + 1.5, "z": k.z, "width": 1.5, "height": 1.5, "depth": 1.5},
                            "renderable": {"type": "sphere3d", "color": "#0284c7", "emissive": "#38bdf8", "emissiveIntensity": 2.0, "visualPreset": "blue_shell"},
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
                vp = "banana_peel" if used == "banana" else ("green_shell" if used == "green_shell" else "red_shell")
                ent = create_entity({
                    "name": f"Proj_{state.next_id}",
                    "tag": "projectile",
                    "transform": {"x": px, "y": k.y, "z": pz, "width": 1.15, "height": 1.15, "depth": 1.15},
                    "renderable": {"type": "sphere3d", "color": col, "emissive": col, "emissiveIntensity": 1.0, "visualPreset": vp},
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

            if p.type in ("green_shell", "fireball"):
                p.x += p.dir_x * p.speed * dt
                p.z += p.dir_z * p.speed * dt
                tp = track.projectPosition(p.x, p.y, p.z, p.s)
                p.s = tp.s
                shell_surf = track.samplePointOffset(tp.s, tp.lateral, 0.55)
                p.y = shell_surf.y + (abs(math.sin(state.race_time * 16.0)) * 0.65 if p.type == "fireball" else 0.0)
                if p.type == "fireball":
                    for pf in state.piranhas:
                        if pf.stun_t <= 0 and pf.ext > 0.2 and math.hypot(p.x - pf.head_x, p.z - pf.head_z) < 2.5:
                            pf.stun_t = 6.0
                            ctx.particles.emit({
                                "x": pf.head_x, "y": pf.head_y, "z": pf.head_z,
                                "count": 16, "color": "#f97316",
                                "speedMin": 3.0, "speedMax": 8.0, "size": 0.38, "life": 0.45, "spreadZ": 3.5,
                            })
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
                    if not is_invincible(k):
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
            sc = k.kart_scale
            bt = k.body.transform
            bt.x = k.x + k.up_x * ((sc - 1.0) * 0.52)
            bt.y = k.y + k.up_y * ((sc - 1.0) * 0.52)
            bt.z = k.z + k.up_z * ((sc - 1.0) * 0.52)
            bt.width = 1.85 * sc
            bt.height = 1.15 * sc
            bt.depth = 2.55 * sc
            bt.rotationX = eul_rx
            bt.rotationY = eul_ry
            bt.rotationZ = eul_rz
            br = k.body.renderable
            if k.star_timer > 0:
                br.emissive = f"hsl({round((state.hue + k.index * 30) % 360)}, 95%, 60%)"
                br.emissiveIntensity = 2.0
            elif k.bullet_timer > 0:
                br.emissive = "#f97316"
                br.emissiveIntensity = 2.4
            elif k.mega_timer > 0:
                br.emissive = "#facc15"
                br.emissiveIntensity = 1.4
            elif k.boost_timer > 0 or k.spin_timer > 0:
                br.emissive = "#fb923c"
                br.emissiveIntensity = 1.05
            else:
                br.emissive = k.accent
                br.emissiveIntensity = 0.25
        if k.helmet is not None:
            sc = k.kart_scale
            ht = k.helmet.transform
            ht.x = k.x + k.up_x * (0.65 * sc)
            ht.y = k.y + k.up_y * (0.65 * sc)
            ht.z = k.z + k.up_z * (0.65 * sc)
            ht.width = 0.82 * sc
            ht.height = 0.82 * sc
            ht.depth = 0.82 * sc
            ht.rotationY = eul_ry
        s_col = (
            "#c084fc" if k.drift_level == 3 else
            ("#fb923c" if k.drift_level == 2 else
             ("#38bdf8" if k.drift_level == 1 else "#fef08a"))
        )
        show_spk = k.is_drifting and k.vert_off <= 0.1
        for spk, side in ((k.spark_l, -1.0), (k.spark_r, 1.0)):
            if spk is None:
                continue
            sr = spk.renderable
            sr.visible = show_spk
            if show_spk:
                st = spk.transform
                st.x = k.x - fx * 1.05 + rx * side * 0.92
                st.y = k.y - fy * 1.05 + ry * side * 0.92 - 0.18
                st.z = k.z - fz * 1.05 + rz * side * 0.92
                sr.color = s_col
                sr.emissive = s_col
                sr.emissiveIntensity = 2.6 if k.drift_level > 0 else 1.2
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
                het.x = k.x - fx * 1.95
                het.y = k.y - fy * 1.95 + 0.18
                het.z = k.z - fz * 1.95
                hc = ITEM_META[k.held_item]["color"]
                hr.color = hc
                hr.emissive = hc
                hr.visualPreset = (
                    "banana_peel" if k.held_item == "banana"
                    else ("green_shell" if k.held_item == "green_shell" else "red_shell")
                )
        if k.cloud is not None:
            cr = k.cloud.renderable
            cr.visible = k.lakitu_timer > 0
            if k.lakitu_timer > 0:
                ct = k.cloud.transform
                ct.x = k.x
                ct.y = k.y + 2.2
                ct.z = k.z
        # 砂煙ドリフト・ブースト炎・スター虹トレイル演出（レース中）
        if state.race_state == "racing":
            near_player = k.is_player or math.hypot(k.x - player.x, k.z - player.z) < 42.0
            if near_player and show_spk and random.random() < (0.65 if k.is_player else 0.35):
                # リアタイヤから舞い上がる黄金色のドリフト砂煙
                ctx.particles.emit({
                    "x": k.x - fx * 1.15, "y": k.y - 0.32, "z": k.z - fz * 1.15,
                    "count": 3 if k.is_player else 2, "color": "#e2c28b",
                    "speedMin": 1.2, "speedMax": 3.8, "size": 0.42, "life": 0.42, "spreadZ": 2.4,
                })
                if k.drift_level > 0:
                    ctx.particles.emit({
                        "x": k.x - fx * 1.1 + rx * (k.drift_dir * 0.7), "y": k.y - 0.22, "z": k.z - fz * 1.1 + rz * (k.drift_dir * 0.7),
                        "count": 3 if k.drift_level == 1 else (5 if k.drift_level == 2 else 7),
                        "color": s_col,
                        "speedMin": 2.5, "speedMax": 6.0, "size": 0.26 + k.drift_level * 0.03, "life": 0.28, "spreadZ": 2.8,
                    })
            if near_player and (k.boost_timer > 0 or k.spin_timer > 0) and random.random() < (0.75 if k.is_player else 0.35):
                # ツインマフラーからの噴射炎（ドリフトMT段階と色同期: 青→橙→紫）
                mt_lvl = getattr(k, "last_mt_level", 0)
                flame_col = "#c084fc" if mt_lvl == 3 else ("#fb923c" if mt_lvl == 2 else ("#38bdf8" if mt_lvl == 1 else "#fb923c"))
                ctx.particles.emit({
                    "x": k.x - fx * 1.45, "y": k.y + 0.15, "z": k.z - fz * 1.45,
                    "count": 3, "color": flame_col,
                    "speedMin": 2.0, "speedMax": 5.5, "size": 0.34, "life": 0.24, "spreadZ": 2.0,
                })
            if near_player and k.star_timer > 0 and random.random() < 0.7:
                ctx.particles.emit({
                    "x": k.x - fx * 1.2, "y": k.y + 0.25, "z": k.z - fz * 1.2,
                    "count": 3, "color": f"hsl({round((state.hue + k.index * 45) % 360)}, 95%, 62%)",
                    "speedMin": 2.0, "speedMax": 5.5, "size": 0.35, "life": 0.36, "spreadZ": 2.5,
                })
            if near_player and k.bullet_timer > 0 and random.random() < 0.85:
                ctx.particles.emit({
                    "x": k.x - fx * 1.6, "y": k.y + 0.25, "z": k.z - fz * 1.6,
                    "count": 4, "color": "#f97316",
                    "speedMin": 3.0, "speedMax": 8.0, "size": 0.45, "life": 0.3, "spreadZ": 2.4,
                })
                ctx.particles.emit({
                    "x": k.x - fx * 1.9, "y": k.y + 0.35, "z": k.z - fz * 1.9,
                    "count": 3, "color": "#334155",
                    "speedMin": 1.5, "speedMax": 4.0, "size": 0.55, "life": 0.45, "spreadZ": 2.6,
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
        78.0,
        54.0 + max(0.0, min(1.4, player.speed / 38.0)) * 12.0
        + (9.5 if player.bullet_timer > 0 else (7.5 if player.boost_timer > 0 or player.star_timer > 0 or player.mega_timer > 0 else 0.0)),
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

    # --- 4) 汎用 UIWidget 変数へ同期（アイテム・速度・ドリフト・順位・ラップ） ---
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
        if player.bullet_timer > 0:
            status = "🚀 KILLER AUTO!"
        elif player.mega_timer > 0:
            status = "🍄 MEGA GIANT!"
        elif player.star_timer > 0:
            status = "★ STAR"
        elif player.shrink_timer > 0:
            status = "⚡ MINI"
        elif player.in_anti_grav:
            status = "⚡ ANTI-GRAVITY"
        elif player.is_drifting and player.drift_level > 0:
            status = "💜 UMT Lv3" if player.drift_level == 3 else ("🧡 SMT Lv2" if player.drift_level == 2 else "💙 MT Lv1")
        elif player.boost_timer > 0:
            mt_lvl = getattr(player, "last_mt_level", 0)
            status = "💜 ULTRA BOOST!" if mt_lvl == 3 else ("🧡 SUPER BOOST!" if mt_lvl == 2 else ("💙 MINI BOOST!" if mt_lvl == 1 else "🔥 BOOST"))
        else:
            status = ""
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

  // 1) 継ぎ目のない連続スプライン道路（高精細アスファルト＋赤白縁石＋木製海岸ガードレール＋反重力レール）
  entities.push(
    createEntity({
      name: 'GrandPrixTrack',
      tag: 'road',
      transform: { x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1 },
      renderable: {
        type: 'splineRoad3d',
        color: '#3b4252',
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
          curbWidth: 1.28,
          shoulderWidth: 2.6,
          thickness: 0.9,
          asphaltColor: '#3b4252',
          curbColorA: '#ef4444',
          curbColorB: '#f8fafc',
          shoulderColor: '#76b947',
          railHeight: 0.95,
          railColor: '#38bdf8',
          guardrailStyle: 'wood',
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

  // 2) 地中海リビエラの大地・黄金の砂浜・透き通るエメラルド湾
  const groundY = -1.6; // 陸地上面 = -0.6
  entities.push(
    // 広大なエメラルドブルーの地中海（リアル水面シェーダーが波と太陽光反射を描画！）
    createEntity({
      name: 'MediterraneanSea',
      tag: 'water',
      transform: { x: 135, y: -1.15, z: -20, width: 460, height: 0.3, depth: 560 },
      renderable: {
        type: 'box3d',
        color: '#06b6d4',
        emissive: '#0891b2',
        emissiveIntensity: 0.14,
        roughness: 0.08,
        metalness: 0.22,
        opacity: 0.88,
        roundness: 0,
      },
      isStatic: true,
      isTrigger: true,
    }),
    // 海岸線に沿った黄金色の砂浜ビーチ（西〜中央〜北湾岸）
    createEntity({
      name: 'GoldenSandyBeach',
      tag: 'terrain',
      transform: { x: 26, y: -1.72, z: -12, width: 175, height: 1.9, depth: 270 },
      renderable: { type: 'box3d', color: '#f3d5a5', roughness: 0.94, roundness: 0 },
      isStatic: true,
    }),
    // 緑豊かな地中海コースト草原（西側メイン半島＋スタート周辺）
    createEntity({
      name: 'RivieraMeadow',
      tag: 'terrain',
      transform: { x: -75, y: groundY, z: 0, width: 220, height: 2.0, depth: 360 },
      renderable: { type: 'box3d', color: '#65a30d', roughness: 0.92, roundness: 0 },
      isStatic: true,
    }),
    // 海辺の石畳プロムナード広場（スタート＆ビレッジ側）
    createEntity({
      name: 'RivieraPromenade',
      tag: 'terrain',
      transform: { x: -34, y: -0.58, z: 2, width: 64, height: 0.16, depth: 112 },
      renderable: { type: 'box3d', color: '#e7dfd3', roughness: 0.88, roundness: 0 },
      isStatic: true,
    }),
    // 湾の向こうに浮かぶリゾート砂浜の岬（イラスト中央奥のビーチ＆岩岬）
    createEntity({
      name: 'BayPeninsulaSand',
      tag: 'terrain',
      transform: { x: 58, y: -1.52, z: -128, width: 92, height: 1.8, depth: 56 },
      renderable: { type: 'box3d', color: '#f3d5a5', roughness: 0.94, roundness: 0 },
      isStatic: true,
    })
  );

  // 3) 高架・反重力区間の地中海ストーン橋脚
  for (let i = 0; i < track.samples.length; i += 10) {
    const smp = track.samples[i];
    if (smp.y < 2.2) continue;
    const deckBottomY = smp.y - 0.85;
    const pillarH = deckBottomY - (groundY + 0.3);
    if (pillarH < 1.2) continue;
    entities.push(
      createEntity({
        name: `CoastalBridgePier_${i}`,
        tag: 'building',
        transform: {
          x: smp.x,
          y: groundY + 0.3 + pillarH * 0.5,
          z: smp.z,
          width: 2.8,
          height: pillarH,
          depth: 2.8,
        },
        renderable: { type: 'cylinder3d', color: '#e7e5e4', roughness: 0.82 },
        isStatic: true,
      })
    );
  }

  // 4) 地中海パステルカラーの海辺の町（テラコッタ瓦屋根のヴィラ群＆観戦スタンド）
  const coastalVillas: ReadonlyArray<[number, number, number, number, number, string, string, number]> = [
    // スタート直線＆チェッカーアーチ左奥に広がるカラフルな海辺の街並み
    [-25, -42, 10, 9.5, 9, '#fef3c7', '#c2410c', 0.15],
    [-36, -54, 11, 11.5, 9.5, '#fecdd3', '#ea580c', 0.25],
    [-22, -62, 9.5, 8.5, 8.5, '#bae6fd', '#b45309', -0.1],
    [-46, -68, 12, 12.5, 10, '#fde68a', '#c2410c', 0.1],
    [-32, -78, 10.5, 10.5, 9, '#fed7aa', '#dc2626', 0.05],
    [-16, -86, 10, 9.0, 8.5, '#e0f2fe', '#c2410c', -0.2],
    [-28, -22, 10, 9.5, 8.5, '#ffedd5', '#ea580c', 0.0],
    [-62, -26, 12, 12.0, 10, '#fef9c3', '#c2410c', 0.3],
    [-66, 6, 11, 10.5, 9.5, '#fce7f3', '#dc2626', 0.12],
    [-62, 34, 12, 11.0, 10, '#dbeafe', '#b45309', -0.15],
    [-82, 16, 13, 13.0, 11, '#fef3c7', '#c2410c', 0.2],
    [-86, -12, 12, 11.5, 10, '#fed7aa', '#ea580c', -0.08],
    // 湾の向こうの岬リゾートヴィラ
    [48, -118, 11, 9.5, 9, '#fef3c7', '#ea580c', -0.3],
    [66, -122, 12, 11.0, 9.5, '#fecdd3', '#c2410c', -0.2],
    [82, -114, 10, 9.0, 8.5, '#bae6fd', '#b45309', -0.45],
    // 西側丘の上の別荘
    [-124, -18, 12, 11.0, 10, '#fef3c7', '#c2410c', 0.5],
    [-118, 52, 11, 10.0, 9, '#fed7aa', '#ea580c', 0.35],
  ];
  coastalVillas.forEach(([vx, vz, vw, vh, vd, wallCol, roofCol, rotY], i) => {
    if (!isClearOfTrack(vx, vz, Math.max(vw, vd) * 0.5 + ROAD_HALF_WIDTH + 3.5)) return;
    entities.push(
      createEntity({
        name: `CoastalVilla_${i}`,
        tag: 'building',
        transform: { x: vx, y: -0.6 + vh * 0.5, z: vz, rotationY: rotY, width: vw, height: vh, depth: vd },
        renderable: {
          type: 'box3d',
          color: wallCol,
          visualPreset: 'coastal_villa',
          visualAccent: roofCol,
        },
        isStatic: true,
      })
    );
  });

  // スタート右側の海辺リゾート・グランドスタンド（白日よけ屋根＋オーシャンブルー座席）
  const addCoastalGrandstand = (x: number, z: number): void => {
    const seats = [
      { dx: 0, y: 0.5, h: 1.0, w: 3.0 },
      { dx: 2.8, y: 1.4, h: 2.0, w: 3.0 },
      { dx: 5.6, y: 2.3, h: 3.0, w: 3.0 },
    ];
    seats.forEach((st, idx) => {
      entities.push(
        createEntity({
          name: `RivieraStand_Seat_${idx}`,
          tag: 'building',
          transform: { x: x + st.dx, y: -0.6 + st.y, z, width: st.w, height: st.h, depth: 28 },
          renderable: { type: 'box3d', color: idx % 2 === 0 ? '#0284c7' : '#f8fafc', roughness: 0.68 },
          isStatic: true,
        })
      );
    });
    entities.push(
      createEntity({
        name: 'RivieraStand_Canopy',
        tag: 'building',
        transform: { x: x + 2.8, y: 6.4, z, width: 9.8, height: 0.45, depth: 30 },
        renderable: { type: 'box3d', color: '#fffbeb', roughness: 0.58 },
        isStatic: true,
      }),
      createEntity({
        name: 'RivieraStand_Trim',
        tag: 'building',
        transform: { x: x + 2.8, y: 6.75, z, width: 10.0, height: 0.25, depth: 30.2 },
        renderable: { type: 'box3d', color: '#ef4444', roughness: 0.45 },
        isStatic: true,
      })
    );
  };
  addCoastalGrandstand(23.5, 22);

  // 5) 暖色の砂岩クリフ＆緑の海岸岬・湾内の岩島（イラスト左右の岩場＆湾の岬）
  const coastalCliffs: ReadonlyArray<[number, number, number, number, number, string, string]> = [
    // 左側スタート＆カーブ沿いの砂岩クリフ
    [-22, 10, 14, 9.5, 16, '#d6b38c', '#65a30d'],
    [-25, -4, 13, 8.5, 14, '#cfa77c', '#65a30d'],
    [-19, 32, 12, 7.5, 12, '#d6b38c', '#84cc16'],
    // 右手・湾の向こうの岬＆海上シー・スタック（小島）
    [42, -32, 16, 11.0, 14, '#d6b38c', '#65a30d'],
    [76, -124, 34, 20.0, 26, '#cfa77c', '#4d7c0f'],
    [106, -118, 28, 17.0, 24, '#d6b38c', '#65a30d'],
    [134, -84, 24, 15.0, 20, '#c89f74', '#4d7c0f'],
    [164, -36, 22, 14.0, 22, '#d6b38c', '#65a30d'],
    [154, 48, 30, 18.0, 26, '#cfa77c', '#4d7c0f'],
    // 湾内に浮かぶ絵になる岩島（イラスト中央右の海上の小岩島）
    [66, -18, 9, 6.5, 8, '#c89f74', '#65a30d'],
    [88, -46, 11, 8.5, 10, '#d6b38c', '#4d7c0f'],
    [54, 22, 10, 7.0, 9, '#cfa77c', '#65a30d'],
    // 西側の海岸丘陵
    [-136, 14, 42, 22.0, 38, '#c89f74', '#65a30d'],
    [-124, -76, 46, 24.0, 42, '#d6b38c', '#4d7c0f'],
    [-64, 108, 44, 20.0, 38, '#cfa77c', '#65a30d'],
    [22, 114, 40, 18.0, 34, '#d6b38c', '#65a30d'],
  ];
  coastalCliffs.forEach(([cx, cz, cw, ch, cd, rockCol, grassCol], i) => {
    if (!isClearOfTrack(cx, cz, Math.max(cw, cd) * 0.4 + ROAD_HALF_WIDTH + 3.5)) return;
    entities.push(
      createEntity({
        name: `CoastalCliff_${i}`,
        tag: 'terrain',
        transform: { x: cx, y: -0.8 + ch * 0.38, z: cz, width: cw, height: ch, depth: cd, rotationY: i * 0.7 },
        renderable: {
          type: 'box3d',
          color: rockCol,
          visualPreset: 'coastal_cliff',
          visualAccent: grassCol,
        },
        isStatic: true,
      })
    );
  });

  // 6) 南国ヤシの木並木（ビーチ・海岸フェンス沿い・岬・ビレッジ周辺に 44 本）
  const palmSpots: ReadonlyArray<[number, number, number, number]> = [
    // スタート直線＆第1コーナー両側（イラストに映る手前のヤシの木群！）
    [-19.5, 22, 1.05, 0.4], [-20.2, 6, 1.15, -0.3], [-19.8, -14, 1.1, 0.8], [-20.2, -32, 1.2, 1.2],
    [19.2, 4, 1.1, 2.7], [20.0, -14, 1.2, 2.9], [21.0, -28, 1.15, 2.4], [18.5, 42, 1.05, 3.1],
    [28, -8, 1.25, 2.1], [34, 8, 1.15, 1.8], [38, -22, 1.1, 2.6], [22, -48, 1.2, 2.2],
    // 北側ビーチ＆岬沿い
    [8, -66, 1.15, 0.9], [-8, -68, 1.1, 0.2], [20, -98, 1.3, 1.5], [44, -106, 1.25, 2.0],
    [66, -104, 1.35, 2.5], [88, -98, 1.2, 3.0], [112, -82, 1.3, 3.4], [142, -52, 1.25, 2.8],
    [48, -64, 1.15, 1.1], [68, -62, 1.2, 0.6], [92, -60, 1.15, 1.7], [96, -28, 1.25, 2.4],
    // 南・高架下ビーチ＆海辺
    [140, 16, 1.25, 3.2], [116, 62, 1.3, 3.8], [76, 92, 1.25, 4.1], [32, 98, 1.2, 4.5],
    [-12, 98, 1.15, 5.0], [-48, 86, 1.25, 5.4], [-86, 82, 1.3, 0.5], [-116, 56, 1.2, 1.0],
    // 西側ビレッジ＆コースト道路沿い
    [-126, 6, 1.25, 1.4], [-118, -36, 1.2, 1.9], [-92, -62, 1.25, 2.3], [-56, -72, 1.15, 0.8],
    [-44, -36, 1.1, 0.3], [-24, 58, 1.15, 4.8], [-58, 48, 1.2, 5.2], [52, 6, 1.15, 2.1],
    [42, 42, 1.2, 3.7], [14, 52, 1.1, 4.2], [-74, -4, 1.2, 0.9], [-56, 14, 1.15, 1.5],
  ];
  palmSpots.forEach(([px, pz, sc, rotY], i) => {
    if (!isClearOfTrack(px, pz, ROAD_HALF_WIDTH + 4.8)) return;
    entities.push(
      createEntity({
        name: `CoastalPalm_${i}`,
        tag: 'nature',
        transform: {
          x: px,
          y: -0.65,
          z: pz,
          rotationY: rotY,
          width: 4.5 * sc,
          height: 8.5 * sc,
          depth: 4.5 * sc,
        },
        renderable: {
          type: 'cylinder3d',
          color: '#22c55e',
          visualPreset: 'palm_tree',
        },
        isStatic: true,
      })
    );
  });

  // 7) ターコイズ湾に浮かぶ白いヨット群（イラストの海上のヨット！）
  const sailboats: ReadonlyArray<[number, number, number, number, string]> = [
    [62, -2, 0.95, 0.4, '#0284c7'],
    [82, -26, 1.15, -0.5, '#ef4444'],
    [48, -46, 0.85, 0.8, '#f59e0b'],
    [110, -24, 1.1, 1.1, '#0ea5e9'],
    [152, -16, 1.35, -0.3, '#0284c7'],
    [168, 22, 1.25, 0.6, '#ef4444'],
    [64, 34, 1.0, -0.8, '#10b981'],
    [104, -102, 1.2, 0.25, '#f97316'],
  ];
  sailboats.forEach(([bx, bz, sc, rotY, accent], i) => {
    if (!isClearOfTrack(bx, bz, ROAD_HALF_WIDTH + 7.5)) return;
    entities.push(
      createEntity({
        name: `RivieraSailboat_${i}`,
        tag: 'nature',
        transform: {
          x: bx,
          y: -1.05,
          z: bz,
          rotationY: rotY,
          width: 3.0 * sc,
          height: 7.5 * sc,
          depth: 6.5 * sc,
        },
        renderable: {
          type: 'box3d',
          color: '#f8fafc',
          visualPreset: 'sailboat',
          visualAccent: accent,
          castShadow: false,
        },
        isStatic: true,
        isTrigger: true,
      })
    );
  });

  // 8) 木製フェンスの向こうで手を振って応援する観客たち！
  const spectatorPalette = ['#ef4444', '#38bdf8', '#facc15', '#ec4899', '#22c55e', '#f97316', '#a855f7'];
  const spectatorSpots: ReadonlyArray<[number, number, number]> = [
    [-17.4, 18, Math.PI / 2],
    [-17.6, 12, Math.PI / 2],
    [-17.4, 5, Math.PI / 2],
    [-17.5, -8, Math.PI / 2],
    [-17.4, -18, Math.PI / 2],
    [-17.6, -26, Math.PI / 2],
    [17.4, 10, -Math.PI / 2],
    [17.5, 2, -Math.PI / 2],
    [17.4, -8, -Math.PI / 2],
    [17.6, -16, -Math.PI / 2],
    [17.4, -24, -Math.PI / 2],
    [17.8, -32, -Math.PI / 2],
  ];
  spectatorSpots.forEach(([sx, sz, rotY], i) => {
    if (!isClearOfTrack(sx, sz, ROAD_HALF_WIDTH + 4.0)) return;
    entities.push(
      createEntity({
        name: `Spectator_${i}`,
        tag: 'nature',
        transform: { x: sx, y: -0.6, z: sz, rotationY: rotY, width: 0.7, height: 1.85, depth: 0.5 },
        renderable: {
          type: 'box3d',
          color: spectatorPalette[i % spectatorPalette.length],
          visualPreset: 'spectator',
          visualAccent: spectatorPalette[(i + 3) % spectatorPalette.length],
          castShadow: false,
        },
        isStatic: true,
        isTrigger: true,
      })
    );
  });

  // 9) 遠景の地中海山脈＆青空に浮かぶ立体入道雲
  const mountains: ReadonlyArray<[number, number, number, number]> = [
    [-148, -138, 72, 54],
    [-58, -158, 80, 62],
    [38, -162, 74, 52],
    [148, -148, 68, 48],
    [-140, 134, 74, 56],
    [-172, 26, 68, 48],
  ];
  mountains.forEach(([mx, mz, ms, mh], i) => {
    entities.push(
      createEntity({
        name: `RivieraPeak_${i}`,
        tag: 'terrain',
        transform: { x: mx, y: -0.8 + mh * 0.45, z: mz, width: ms, height: mh, depth: ms * 0.9 },
        renderable: {
          type: 'cone3d',
          color: i % 2 === 0 ? '#7ea89e' : '#6b948c',
          roughness: 0.94,
        },
        isStatic: true,
      })
    );
  });

  const clouds: ReadonlyArray<[number, number, number, number, number]> = [
    [-70, 56, -120, 32, 16],
    [25, 62, -135, 38, 18],
    [125, 58, -110, 34, 16],
    [155, 64, 10, 36, 18],
    [70, 60, 125, 32, 16],
    [-85, 58, 115, 34, 18],
    [-135, 62, -20, 30, 15],
  ];
  clouds.forEach(([cx, cy, cz, cw, cd], i) => {
    entities.push(
      createEntity({
        name: `SkyCloud_${i}`,
        tag: 'decor',
        transform: { x: cx, y: cy, z: cz, width: cw, height: 7.5, depth: cd },
        renderable: { type: 'sphere3d', color: '#ffffff', roughness: 1.0, opacity: 0.92, castShadow: false },
        isStatic: true,
        isTrigger: true,
      })
    );
  });

  // 10) 湾曲チェッカーフラッグのスタート／ゴールアーチ＆チェッカーライン
  const st = track.sampleAt(0);
  const stEuler = basisToEulerXYZ(st.rx, st.ry, st.rz, st.ux, st.uy, st.uz, st.tx, st.ty, st.tz);
  entities.push(
    createEntity({
      name: 'StartLine',
      tag: 'start',
      transform: {
        x: st.x + st.ux * 0.05,
        y: st.y + st.uy * 0.05,
        z: st.z + st.uz * 0.05,
        ...stEuler,
        width: ROAD_HALF_WIDTH * 2,
        height: 0.08,
        depth: 2.5,
      },
      renderable: {
        type: 'box3d',
        color: '#f8fafc',
        visualPreset: 'checkered_line',
        castShadow: false,
      },
      isStatic: true,
    }),
    createEntity({
      name: 'StartBanner',
      tag: 'arch',
      transform: {
        x: st.x,
        y: st.y,
        z: st.z,
        ...stEuler,
        width: ROAD_HALF_WIDTH * 2 + 4.4,
        height: 8.6,
        depth: 2.2,
      },
      renderable: {
        type: 'box3d',
        color: '#f8fafc',
        visualPreset: 'checkered_arch',
      },
      isStatic: true,
    }),
    createEntity({
      name: 'StartAuraL',
      tag: 'vfx',
      transform: {
        x: st.x - st.rx * (ROAD_HALF_WIDTH + 1.8),
        y: st.y + 3.2,
        z: st.z - st.rz * (ROAD_HALF_WIDTH + 1.8),
        width: 3.2,
        height: 6.4,
        depth: 3.2,
      },
      renderable: {
        type: 'box3d',
        color: '#facc15',
        visualPreset: 'aura_pillar',
        visualAccent: '#38bdf8',
        visible: false,
      },
      isStatic: true,
      isTrigger: true,
    }),
    createEntity({
      name: 'StartAuraR',
      tag: 'vfx',
      transform: {
        x: st.x + st.rx * (ROAD_HALF_WIDTH + 1.8),
        y: st.y + 3.2,
        z: st.z + st.rz * (ROAD_HALF_WIDTH + 1.8),
        width: 3.2,
        height: 6.4,
        depth: 3.2,
      },
      renderable: {
        type: 'box3d',
        color: '#facc15',
        visualPreset: 'aura_pillar',
        visualAccent: '#38bdf8',
        visible: false,
      },
      isStatic: true,
      isTrigger: true,
    })
  );

  // 11) アニメーション付きダッシュボード・傾斜ジャンプ台・反重力バンパー
  BOOST_RATIOS.forEach(([ratio, lat], idx) => {
    const pos = track.samplePointOffset(track.totalLength * ratio, lat, 0.07);
    const eul = basisToEulerXYZ(pos.sample.rx, pos.sample.ry, pos.sample.rz, pos.sample.ux, pos.sample.uy, pos.sample.uz, pos.sample.tx, pos.sample.ty, pos.sample.tz);
    entities.push(
      createEntity({
        name: `BoostPad_${idx}`,
        tag: 'boostpad',
        transform: { x: pos.x, y: pos.y, z: pos.z, ...eul, width: 4.5, height: 0.14, depth: 6.8 },
        renderable: {
          type: 'box3d',
          color: '#f97316',
          emissive: '#fb923c',
          emissiveIntensity: 1.8,
          visualPreset: 'boost_chevron',
          castShadow: false,
        },
        isStatic: true,
      })
    );
  });

  JUMP_RATIOS.forEach(([ratio, lat], idx) => {
    const pos = track.samplePointOffset(track.totalLength * ratio, lat, 0.28);
    const eul = basisToEulerXYZ(pos.sample.rx, pos.sample.ry, pos.sample.rz, pos.sample.ux, pos.sample.uy, pos.sample.uz, pos.sample.tx, pos.sample.ty, pos.sample.tz);
    entities.push(
      createEntity({
        name: `JumpRamp_${idx}`,
        tag: 'jumpramp',
        transform: { x: pos.x, y: pos.y, z: pos.z, ...eul, width: 11, height: 1.35, depth: 6.2 },
        renderable: {
          type: 'box3d',
          color: '#facc15',
          emissive: '#f59e0b',
          emissiveIntensity: 1.0,
          visualPreset: 'jump_ramp',
        },
        isStatic: true,
      })
    );
  });

  BUMPER_RATIOS.forEach(([ratio, lat], idx) => {
    const pos = track.samplePointOffset(track.totalLength * ratio, lat, 1.5);
    entities.push(
      createEntity({
        name: `Bumper_${idx}`,
        tag: 'bumper',
        transform: { x: pos.x, y: pos.y, z: pos.z, width: 2.1, height: 2.8, depth: 2.1 },
        renderable: { type: 'capsule3d', color: '#22d3ee', emissive: '#06b6d4', emissiveIntensity: 2.2 },
        isStatic: true,
      })
    );
  });

  // 11b) 石造トンネル（ratio 0.22..0.31: 左右ロック壁＋アーチ天井＋暖色ランタン）
  const tunnelCount = 9;
  for (let i = 0; i < tunnelCount; i++) {
    const ratio = 0.22 + (i / (tunnelCount - 1)) * 0.09;
    const smp = track.sampleAt(track.totalLength * ratio);
    const eul = basisToEulerXYZ(smp.rx, smp.ry, smp.rz, smp.ux, smp.uy, smp.uz, smp.tx, smp.ty, smp.tz);
    const wallOff = ROAD_HALF_WIDTH + 2.3;
    const segLen = 8.4;
    const wallH = 8.8;
    const wallL = track.samplePointOffset(smp.s, -wallOff, wallH * 0.5 - 0.5);
    const wallR = track.samplePointOffset(smp.s, wallOff, wallH * 0.5 - 0.5);
    const roof = track.samplePointOffset(smp.s, 0, wallH - 0.2);
    entities.push(
      createEntity({
        name: `TunnelWallL_${i}`,
        tag: 'tunnel',
        transform: { x: wallL.x, y: wallL.y, z: wallL.z, ...eul, width: 2.2, height: wallH, depth: segLen },
        renderable: { type: 'box3d', color: i % 2 === 0 ? '#64748b' : '#475569', roughness: 0.92 },
        isStatic: true,
      }),
      createEntity({
        name: `TunnelWallR_${i}`,
        tag: 'tunnel',
        transform: { x: wallR.x, y: wallR.y, z: wallR.z, ...eul, width: 2.2, height: wallH, depth: segLen },
        renderable: { type: 'box3d', color: i % 2 === 0 ? '#64748b' : '#475569', roughness: 0.92 },
        isStatic: true,
      }),
      createEntity({
        name: `TunnelRoof_${i}`,
        tag: 'tunnel',
        transform: { x: roof.x, y: roof.y, z: roof.z, ...eul, width: wallOff * 2 + 2.4, height: 1.8, depth: segLen + 0.4 },
        renderable: { type: 'box3d', color: '#334155', roughness: 0.9 },
        isStatic: true,
      })
    );
    if (i % 2 === 0) {
      const lamp = track.samplePointOffset(smp.s, 0, wallH - 1.35);
      entities.push(
        createEntity({
          name: `TunnelLamp_${i}`,
          tag: 'tunnel',
          transform: { x: lamp.x, y: lamp.y, z: lamp.z, ...eul, width: 2.8, height: 0.35, depth: 0.8 },
          renderable: { type: 'box3d', color: '#fef08a', emissive: '#fbbf24', emissiveIntensity: 2.4, castShadow: false },
          isStatic: true,
          isTrigger: true,
        })
      );
    }
  }

  // 11c) 川を渡る赤いアーチ橋（ratio 0.67..0.75: 透き通る川＋両岸の橋脚＆赤い頭上アーチ）
  const riverCenter = track.sampleAt(track.totalLength * 0.71);
  const riverYaw = Math.atan2(riverCenter.rx, riverCenter.rz);
  entities.push(
    createEntity({
      name: 'KartRiverWater',
      tag: 'water',
      transform: {
        x: riverCenter.x,
        y: -0.95,
        z: riverCenter.z,
        rotationY: riverYaw,
        width: 28,
        height: 0.35,
        depth: 135,
      },
      renderable: {
        type: 'box3d',
        color: '#0ea5e9',
        emissive: '#0284c7',
        emissiveIntensity: 0.2,
        roughness: 0.1,
        metalness: 0.2,
        opacity: 0.88,
        roundness: 0,
        castShadow: false,
      },
      isStatic: true,
      isTrigger: true,
    })
  );
  [0.68, 0.71, 0.74].forEach((ratio, idx) => {
    const smp = track.sampleAt(track.totalLength * ratio);
    const eul = basisToEulerXYZ(smp.rx, smp.ry, smp.rz, smp.ux, smp.uy, smp.uz, smp.tx, smp.ty, smp.tz);
    const edge = ROAD_HALF_WIDTH + 2.1;
    const pL = track.samplePointOffset(smp.s, -edge, 4.4);
    const pR = track.samplePointOffset(smp.s, edge, 4.4);
    const beam = track.samplePointOffset(smp.s, 0, 9.4);
    entities.push(
      createEntity({
        name: `BridgePillarL_${idx}`,
        tag: 'bridge',
        transform: { x: pL.x, y: pL.y, z: pL.z, ...eul, width: 1.4, height: 11.5, depth: 1.4 },
        renderable: { type: 'box3d', color: '#dc2626', roughness: 0.45 },
        isStatic: true,
      }),
      createEntity({
        name: `BridgePillarR_${idx}`,
        tag: 'bridge',
        transform: { x: pR.x, y: pR.y, z: pR.z, ...eul, width: 1.4, height: 11.5, depth: 1.4 },
        renderable: { type: 'box3d', color: '#dc2626', roughness: 0.45 },
        isStatic: true,
      }),
      createEntity({
        name: `BridgeArchBeam_${idx}`,
        tag: 'bridge',
        transform: { x: beam.x, y: beam.y, z: beam.z, ...eul, width: edge * 2 + 1.8, height: 1.25, depth: 1.5 },
        renderable: { type: 'box3d', color: '#ef4444', emissive: '#b91c1c', emissiveIntensity: 0.25, roughness: 0.4 },
        isStatic: true,
      })
    );
  });

  // 11d) ドッスン（巨大な石塊ギミック・赤い怒り目付き）
  THWOMP_RATIOS.forEach(([ratio, lat], idx) => {
    const pos = track.samplePointOffset(track.totalLength * ratio, lat, 7.4);
    const eul = basisToEulerXYZ(pos.sample.rx, pos.sample.ry, pos.sample.rz, pos.sample.ux, pos.sample.uy, pos.sample.uz, pos.sample.tx, pos.sample.ty, pos.sample.tz);
    entities.push(
      createEntity({
        name: `Thwomp_${idx}`,
        tag: 'hazard',
        transform: { x: pos.x, y: pos.y, z: pos.z, ...eul, width: 4.0, height: 4.4, depth: 2.8 },
        renderable: { type: 'box3d', color: '#64748b', emissive: '#334155', emissiveIntensity: 0.2, roughness: 0.85 },
        isStatic: true,
        isTrigger: true,
      }),
      createEntity({
        name: `ThwompEyes_${idx}`,
        tag: 'hazard',
        transform: {
          x: pos.x - pos.sample.tx * 1.48,
          y: pos.y + 0.25,
          z: pos.z - pos.sample.tz * 1.48,
          ...eul,
          width: 2.4,
          height: 0.8,
          depth: 0.25,
        },
        renderable: { type: 'box3d', color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 1.6, castShadow: false },
        isStatic: true,
        isTrigger: true,
      })
    );
  });

  // 11e) パックンフラワー（緑の土管＋伸縮茎＋赤い花頭）
  PIRANHA_RATIOS.forEach(([ratio, lat], idx) => {
    const base = track.samplePointOffset(track.totalLength * ratio, lat, 0.9);
    entities.push(
      createEntity({
        name: `PiranhaPipe_${idx}`,
        tag: 'hazard',
        transform: { x: base.x, y: base.y, z: base.z, width: 2.1, height: 2.0, depth: 2.1 },
        renderable: { type: 'cylinder3d', color: '#16a34a', emissive: '#15803d', emissiveIntensity: 0.2, roughness: 0.35 },
        isStatic: true,
      }),
      createEntity({
        name: `PiranhaStem_${idx}`,
        tag: 'hazard',
        transform: { x: base.x, y: base.y + 1.4, z: base.z, width: 0.55, height: 1.6, depth: 0.55 },
        renderable: { type: 'cylinder3d', color: '#84cc16', roughness: 0.5, castShadow: false },
        isStatic: true,
        isTrigger: true,
      }),
      createEntity({
        name: `PiranhaHead_${idx}`,
        tag: 'hazard',
        transform: { x: base.x, y: base.y + 2.5, z: base.z, width: 1.85, height: 1.75, depth: 1.85 },
        renderable: { type: 'sphere3d', color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 0.45, roughness: 0.3 },
        isStatic: true,
        isTrigger: true,
      })
    );
  });

  // 12) 虹色に輝く多面体クリスタルアイテムボックス & エンボス金貨コイン
  ITEMBOX_RATIOS.forEach((ratio, rIdx) => {
    ITEMBOX_LATS.forEach((lat, cIdx) => {
      const pos = track.samplePointOffset(track.totalLength * ratio, lat, 1.25);
      entities.push(
        createEntity({
          name: `ItemBox_${rIdx}_${cIdx}`,
          tag: 'itembox',
          transform: { x: pos.x, y: pos.y, z: pos.z, width: 1.65, height: 1.65, depth: 1.65 },
          renderable: {
            type: 'box3d',
            color: '#e879f9',
            emissive: '#a855f7',
            emissiveIntensity: 1.4,
            opacity: 0.85,
            visualPreset: 'rainbow_itembox',
            castShadow: false,
          },
          isStatic: true,
          isTrigger: true,
        })
      );
    });
  });

  COIN_GROUPS.forEach(([ratio, lat], gIdx) => {
    for (let i = 0; i < 5; i++) {
      const pos = track.samplePointOffset(track.normalizeS(track.totalLength * ratio + i * 3.4), lat, 0.9);
      entities.push(
        createEntity({
          name: `Coin_${gIdx}_${i}`,
          tag: 'coin',
          transform: { x: pos.x, y: pos.y, z: pos.z, width: 0.95, height: 0.95, depth: 0.25 },
          renderable: {
            type: 'cylinder3d',
            color: '#facc15',
            emissive: '#f59e0b',
            emissiveIntensity: 1.2,
            metalness: 0.85,
            roughness: 0.2,
            visualPreset: 'gold_coin',
          },
          isStatic: true,
          isTrigger: true,
        })
      );
    }
  });

  // 13) 12台の高精細レーシングカート（ドライバー＆ヘルメット一体型・ホイール回転・マフラー炎）
  RACER_DEFS.forEach((cfg, i) => {
    const isPlayer = i === RACER_DEFS.length - 1;
    const row = Math.floor(i / 2);
    const col = i % 2 === 0 ? -1 : 1;
    const startS = track.normalizeS(track.totalLength - 6 - row * 4.4);
    const pt = track.samplePointOffset(startS, col * 2.7, 0.55);
    const yaw = Math.atan2(-pt.sample.tx, -pt.sample.tz);

    entities.push(
      createEntity({
        name: cfg.name,
        tag: isPlayer ? 'player' : 'ai_kart',
        transform: { x: pt.x, y: pt.y, z: pt.z, rotationY: yaw, width: 1.85, height: 1.15, depth: 2.55 },
        renderable: {
          type: 'box3d',
          color: cfg.color,
          emissive: cfg.accent,
          emissiveIntensity: 0.25,
          roughness: 0.2,
          metalness: 0.3,
          visualPreset: 'racing_kart',
          visualAccent: cfg.helmet,
        },
        isStatic: true,
      })
    );
    // ヘルメットは racing_kart 内部に一体化したため、互換用エンティティは非表示保持
    entities.push(
      createEntity({
        name: `${cfg.name}_Helmet`,
        tag: 'kart_part',
        transform: { x: pt.x, y: pt.y + 0.65, z: pt.z, width: 0.82, height: 0.82, depth: 0.82 },
        renderable: { type: 'sphere3d', color: cfg.helmet, roughness: 0.25, visible: false },
        isStatic: true,
      })
    );
    entities.push(
      createEntity({
        name: `${cfg.name}_SparkL`,
        tag: 'kart_fx',
        transform: { x: pt.x, y: pt.y, z: pt.z, width: 0.45, height: 0.45, depth: 0.45 },
        renderable: { type: 'sphere3d', color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 2.6, visible: false },
        isStatic: true,
      })
    );
    entities.push(
      createEntity({
        name: `${cfg.name}_SparkR`,
        tag: 'kart_fx',
        transform: { x: pt.x, y: pt.y, z: pt.z, width: 0.45, height: 0.45, depth: 0.45 },
        renderable: { type: 'sphere3d', color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 2.6, visible: false },
        isStatic: true,
      })
    );
    entities.push(
      createEntity({
        name: `${cfg.name}_AntiGrav`,
        tag: 'kart_fx',
        transform: { x: pt.x, y: pt.y, z: pt.z, width: 2.1, height: 0.14, depth: 2.75 },
        renderable: { type: 'box3d', color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 2.4, opacity: 0.72, visible: false },
        isStatic: true,
      })
    );
    entities.push(
      createEntity({
        name: `${cfg.name}_HeldItem`,
        tag: 'kart_fx',
        transform: { x: pt.x, y: pt.y, z: pt.z, width: 1.0, height: 1.0, depth: 1.0 },
        renderable: { type: 'sphere3d', color: '#22c55e', emissive: '#22c55e', emissiveIntensity: 1.2, visible: false },
        isStatic: true,
      })
    );
    entities.push(
      createEntity({
        name: `${cfg.name}_Lakitu`,
        tag: 'kart_fx',
        transform: { x: pt.x, y: pt.y, z: pt.z, width: 1.5, height: 0.9, depth: 1.5 },
        renderable: {
          type: 'sphere3d',
          color: '#f8fafc',
          emissive: '#cbd5e1',
          emissiveIntensity: 0.6,
          visualPreset: 'lakitu_cloud',
          visible: false,
        },
        isStatic: true,
      })
    );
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
    createUIWidget({ type: 'label', label: '', bindVariable: 'kart_item1', x: 2, y: 10, color: 'rgba(15,23,42,0.86)', textColor: '#f8fafc', fontSize: 18 }),
    createUIWidget({ type: 'label', label: '', bindVariable: 'kart_item2', x: 2, y: 18, color: 'rgba(15,23,42,0.78)', textColor: '#cbd5e1', fontSize: 13 }),
    createUIWidget({ type: 'label', label: '', bindVariable: 'kart_guard', x: 18, y: 11, color: '#065f46', textColor: '#a7f3d0', fontSize: 13 }),
    createUIWidget({ type: 'label', label: '', bindVariable: 'kart_coins', x: 2, y: 74, color: 'rgba(15,23,42,0.85)', textColor: '#facc15', fontSize: 17 }),
    createUIWidget({ type: 'label', label: '', bindVariable: 'kart_speed', x: 2, y: 81, color: 'rgba(15,23,42,0.85)', textColor: '#f8fafc', fontSize: 18 }),
    createUIWidget({ type: 'bar', label: 'DRIFT MT', bindVariable: 'kart_drift', maxValue: 3, currentValue: 0, x: 2, y: 88, color: '#38bdf8', textColor: '#e2e8f0' }),
    createUIWidget({ type: 'label', label: '', bindVariable: 'kart_status', x: 16, y: 81, color: '#1e3a5f', textColor: '#7dd3fc', fontSize: 13 }),
    createUIWidget({ type: 'label', label: '', bindVariable: 'kart_lap', x: 82, y: 10, color: 'rgba(15,23,42,0.85)', textColor: '#38bdf8', fontSize: 17 }),
    createUIWidget({ type: 'label', label: '', bindVariable: 'kart_best_hud', x: 82, y: 15, color: 'rgba(15,23,42,0.82)', textColor: '#fde047', fontSize: 13 }),
    createUIWidget({ type: 'minimap', label: 'Course Map', x: 82, y: 21, color: 'rgba(15,23,42,0.82)', trackTag: 'road', playerTag: 'player', markerTag: 'ai_kart' }),
    createUIWidget({ type: 'label', label: '', bindVariable: 'kart_rank', x: 82, y: 82, color: 'rgba(15,23,42,0.88)', textColor: '#facc15', fontSize: 28 }),
    createUIWidget({ type: 'label', label: '', bindVariable: 'kart_banner', x: 42, y: 26, color: 'rgba(15,23,42,0.74)', textColor: '#facc15', fontSize: 28 }),
  ];

  return {
    version: 2,
    environment: {
      ...DEFAULT_ENVIRONMENT,
      backgroundColor: '#38bdf8',
      skyPreset: 'day',
      bgmPreset: 'kart',
      fogEnabled: true,
      fogColor: '#bae6fd',
      fogNear: 155,
      fogFar: 480,
      ambientIntensity: 1.05,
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
      kart_best_hud: '🏆 BEST --:--.--',
      kart_course_id: 'riviera_gp',
      kart_finish_time: 0,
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
