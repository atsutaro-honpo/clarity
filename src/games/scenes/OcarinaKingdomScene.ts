import {
  DEFAULT_ENVIRONMENT,
  type Entity,
  type SceneJSON,
  createEntity,
  serializeEntity,
} from '../../engine';

/**
 * Blocka Ocarina（Switch 2 リメイク版『時のオカリナ』風 3D アクションアドベンチャー）
 *
 * 再現要素:
 * - コキリの森 / ハイラル平原＆石橋 / 時の神殿＆時の台座 / 封印の聖域（万魔殿）の凝縮箱庭ワールド
 * - Switch 2 現代操作：任意ジャンプ(Space)・ダッシュ(Shift)・剣3段コンボ＆回転斬り＆ジャンプ斬り(E)
 * - Z注目ロックオン(Tab/Q)＋導きの妖精ナビィ追従＆ヒント会話(N)＋盾ガード(注目中Shift)＋回避ローリング(C)
 * - 妖精の弓(F)での弱点狙撃・ツボ割り・王家の宝箱
 * - 時のオカリナ演奏(O)：1〜5音階演奏＆ワンタッチ演奏で「太陽の歌(昼⇄夜リアルタイム変化)」「時の歌(時の扉解放)」「サリアの歌(回復)」
 * - マスターソード抜剣の聖域カットシーン＆剣気強化
 * - 甲殻魔獣ゴーマ（2フェーズ・弱点眼スタン・エネルギー弾・撃破でハートの器＆万魔殿ボス再戦 M）
 * - Switch 2 新機能「時の軌跡（オレンジ色の次目的地ガイド）」HUD＋酔いにくい速度制限付き背後カメラ
 */
export const OCARINA_HERO_SCRIPT = `
import math

def _wrap_angle(a):
    while a > math.pi:
        a -= math.pi * 2.0
    while a < -math.pi:
        a += math.pi * 2.0
    return a

def _damp_alpha(rate, dt):
    return 1.0 - math.exp(-rate * max(0.0, dt))

def _play_ocarina_note(ctx, freq, delay=0.0, dur=0.28):
    # Pure breathy ocarina timbre (sine fundamental + gentle upper harmonic)
    ctx.sound.play_tone(freq, freq * 1.004, dur, "sine", 0.22, delay)
    ctx.sound.play_tone(freq * 2.0, freq * 2.0, dur * 0.85, "triangle", 0.05, delay)

def _play_suns_song_sfx(ctx):
    notes = [880.0, 698.46, 1174.66, 880.0, 698.46, 1174.66]
    for i, f in enumerate(notes):
        _play_ocarina_note(ctx, f, i * 0.14, 0.26)

def _play_song_of_time_sfx(ctx):
    notes = [880.0, 587.33, 698.46, 880.0, 587.33, 698.46]
    for i, f in enumerate(notes):
        _play_ocarina_note(ctx, f, i * 0.19, 0.34)

def _play_sarias_song_sfx(ctx):
    notes = [698.46, 880.0, 987.77, 698.46, 880.0, 987.77]
    for i, f in enumerate(notes):
        _play_ocarina_note(ctx, f, i * 0.13, 0.22)

def _play_fanfare_major(ctx):
    # Classic item / Master Sword discovery chord arpeggio
    ctx.sound.play_tone(523.25, 523.25, 0.14, "triangle", 0.2, 0.0)
    ctx.sound.play_tone(587.33, 587.33, 0.14, "triangle", 0.2, 0.14)
    ctx.sound.play_tone(659.25, 659.25, 0.14, "triangle", 0.2, 0.28)
    ctx.sound.play_tone(783.99, 783.99, 0.55, "triangle", 0.24, 0.42)
    ctx.sound.play_tone(1046.5, 1046.5, 0.55, "sine", 0.18, 0.44)

def _play_secret_chime(ctx):
    freqs = [783.99, 739.99, 622.25, 440.0, 415.3, 659.25, 830.61, 1046.5]
    for i, f in enumerate(freqs):
        ctx.sound.play_tone(f, f, 0.11, "triangle", 0.16, i * 0.075)

def _play_sword_sfx(ctx, combo=1, master=False):
    base = 420.0 + combo * 75.0 + (120.0 if master else 0.0)
    ctx.sound.play_tone(base, 140.0, 0.12, "sawtooth", 0.16)
    if master:
        ctx.sound.play_tone(980.0, 1420.0, 0.14, "sine", 0.11)

def _play_navi_sfx(ctx):
    ctx.sound.play_tone(1180.0, 1560.0, 0.1, "sine", 0.15, 0.0)
    ctx.sound.play_tone(1420.0, 1860.0, 0.14, "sine", 0.15, 0.11)

def _apply_sky_time(ctx, state, mode):
    state.time_of_day = mode
    if mode == "night":
        ctx.scene.set_environment({
            "skyPreset": "night",
            "backgroundColor": "#0b132b",
            "fogEnabled": True,
            "fogColor": "#0f172a",
            "fogNear": 34,
            "fogFar": 125,
            "ambientIntensity": 0.48,
        })
        ctx.set_variable("oca_time", "🌙 夜 (太陽の歌で昼へ)")
    elif mode == "sunset":
        ctx.scene.set_environment({
            "skyPreset": "sunset",
            "backgroundColor": "#451a03",
            "fogEnabled": True,
            "fogColor": "#7c2d12",
            "fogNear": 32,
            "fogFar": 125,
            "ambientIntensity": 0.62,
        })
        ctx.set_variable("oca_time", "🌇 紅蓮の黄昏 (ボス覚醒)")
    else:
        ctx.scene.set_environment({
            "skyPreset": "day",
            "backgroundColor": "#9ed3c5",
            "fogEnabled": True,
            "fogColor": "#cfe4d3",
            "fogNear": 36,
            "fogFar": 155,
            "ambientIntensity": 0.92,
        })
        ctx.set_variable("oca_time", "☀️ 昼 (木漏れ日の森)")

    # Night-only hidden golden rupees appear under moonlight!
    show_night = (mode == "night")
    collected = getattr(state, "collected_rupees", set())
    for ent in ctx.scene.find_by_tag("night_rupee"):
        if ent.id not in collected:
            ent.renderable.visible = show_night

def _update_hearts_hud(ctx, state):
    full = int(state.hp)
    max_h = int(state.max_hp)
    hearts = "❤️" * max(0, full) + "🖤" * max(0, max_h - full)
    ctx.set_variable("oca_hearts", hearts)

def _update_trail_hud(ctx, state):
    # Switch 2 「時の軌跡」 dynamic next-objective guide + floating 3D story beacon!
    beacon = ctx.scene.get("oca_objective_beacon")
    bx, bz, b_col, b_vis = 0.0, 0.0, "#38bdf8", True
    if state.cleared:
        trail = "🧭 時の軌跡：冒険クリア！封印の聖域で M キーを押すと「万魔殿（ボス再戦）」に挑戦できます"
        b_vis = False
    elif state.boss_defeated:
        trail = "🧭 時の軌跡：聖域に出現した「ハートの器」を手に入れよう！"
        heart = ctx.scene.get("oca_heart_container")
        bx = heart.transform.x if heart is not None else 30.0
        bz = heart.transform.z if heart is not None else -20.5
        b_col = "#fb7185"
    elif state.has_master_sword:
        trail = "🧭 時の軌跡：東の封印聖域で「甲殻魔獣ゴーマ」を倒せ！（Tab注目→弓Fで目を狙い剣Eで連撃！）"
        boss = ctx.scene.get("oca_boss_gohma")
        bx = boss.transform.x if boss is not None else 30.0
        bz = boss.transform.z if boss is not None else -20.5
        b_col = "#ef4444"
    elif state.door_opened:
        trail = "🧭 時の軌跡：時の神殿の奥へ進み、台座から「マスターソード」を引き抜こう！（近づいてE）"
        bx, bz, b_col = 0.0, -36.5, "#38bdf8"
    elif state.has_bow:
        trail = "🧭 時の軌跡：北の「時の神殿」へ進み、オカリナ(O)で「時の歌(X)」を奏でて扉を開こう！"
        bx, bz, b_col = 0.0, -28.0, "#facc15"
    else:
        trail = "🧭 時の軌跡：コキリの森の「王家の宝箱」を開けて「妖精の弓」を入手しよう！（近づいてE）"
        chest = ctx.scene.get("oca_chest_bow")
        bx = chest.transform.x if chest is not None else -10.5
        bz = chest.transform.z if chest is not None else 12.0
        b_col = "#fde047"
    if beacon is not None:
        beacon.renderable.visible = b_vis
        beacon.renderable.color = b_col
        beacon.transform.x = bx
        beacon.transform.z = bz
    ctx.set_variable("oca_trail", trail)

def _set_tip(ctx, state, msg, duration=3.5):
    state.tip_timer = duration
    ctx.set_variable("oca_tip", msg)

def _get_lock_candidates(ctx, state):
    out = []
    for tag in ("enemy", "boss"):
        for e in ctx.scene.find_by_tag(tag):
            if e.renderable.visible:
                out.append(e)
    if not state.has_bow:
        chest = ctx.scene.get("oca_chest_bow")
        if chest is not None and chest.renderable.visible:
            out.append(chest)
    if state.door_opened and not state.has_master_sword:
        ped = ctx.scene.get("oca_master_pedestal")
        if ped is not None:
            out.append(ped)
    return out

def _open_door_of_time(self, ctx, state):
    if state.door_opened:
        return
    state.door_opened = True
    door = ctx.scene.get("oca_door_of_time")
    if door is not None:
        door.renderable.visible = False
        door.isTrigger = True
        door.transform.y = -20.0
        ctx.particles.emit({
            "x": 0.0, "y": 3.0, "z": -28.0,
            "color": "#38bdf8", "count": 40, "speedMax": 7.5, "spreadZ": 3.5,
        })
    master_aura = ctx.scene.get("oca_master_aura")
    if master_aura is not None:
        master_aura.renderable.visible = True
    _play_secret_chime(ctx)
    ctx.shake_camera(0.28, 0.45)
    state.cutscene_mode = "door"
    state.cutscene_timer = 1.9
    _set_tip(ctx, state, "⏳ 時の歌が響き渡り『時の扉』が開いた！聖堂奥のマスターソードへ進め！", 4.5)
    ctx.show_dialogue([
        {"speaker": "時の賢者ラウル", "text": "時の扉は開かれた…聖なる台座より退魔の剣『マスターソード』を抜き放つのだ。", "portrait": "⏳", "accentColor": "#38bdf8", "mood": "determined", "duration": 4.4},
    ], mode="comms", dialogue_id="oca_door_opened")
    ctx.unlock_achievement({
        "id": "oca_door_of_time",
        "title": "時の扉を開きし者",
        "description": "時の歌で聖堂の扉を開放した",
        "icon": "⏳",
    }, "blocka-ocarina")
    _update_trail_hud(ctx, state)

def _pull_master_sword(self, ctx, state):
    if state.has_master_sword:
        return
    state.has_master_sword = True
    state.cutscene_mode = "master_sword"
    state.cutscene_timer = 2.4
    state.cutscene_angle = 0.0
    self.vx = 0.0
    self.vz = 0.0
    ctx.set_variable("oca_weapon", "🗡️ マスターソード (威力2倍)")
    _play_fanfare_major(ctx)
    ctx.shake_camera(0.22, 0.4)
    ctx.particles.emit({
        "x": self.transform.x, "y": self.transform.y + 1.2, "z": self.transform.z,
        "color": "#38bdf8", "count": 48, "speedMax": 8.0, "spreadZ": 3.2,
    })
    ctx.particles.emit({
        "x": self.transform.x, "y": self.transform.y + 1.8, "z": self.transform.z,
        "color": "#fde047", "count": 32, "speedMax": 6.0, "spreadZ": 2.4,
    })
    _set_tip(ctx, state, "✨ 退魔の剣『マスターソード』を引き抜いた！東の封印聖域で甲殻魔獣ゴーマを討て！", 5.2)
    ctx.show_dialogue([
        {"speaker": "マスターソードの精霊", "text": "よくぞ目覚めさせた、時の勇者よ。その刃で東の封印聖域に巣食う魔獣を討て！", "portrait": "🗡️", "accentColor": "#38bdf8", "mood": "determined", "duration": 4.5},
    ], mode="comms", dialogue_id="oca_master_sword_pulled")
    ctx.unlock_achievement({
        "id": "oca_master_sword",
        "title": "時の勇者",
        "description": "伝説の聖剣マスターソードを抜剣した",
        "icon": "🗡️",
    }, "blocka-ocarina")
    _update_trail_hud(ctx, state)

def _trigger_ocarina_song(self, ctx, state, song_id):
    state.ocarina_mode = False
    state.ocarina_notes = []
    if song_id == "sun":
        _play_suns_song_sfx(ctx)
        next_time = "night" if state.time_of_day != "night" else "day"
        _apply_sky_time(ctx, state, next_time)
        ctx.particles.emit({
            "x": self.transform.x, "y": self.transform.y + 1.6, "z": self.transform.z,
            "color": "#fde047" if next_time == "day" else "#818cf8",
            "count": 30, "speedMax": 5.5, "spreadZ": 2.4,
        })
        if next_time == "night":
            _set_tip(ctx, state, "🌙 『太陽の歌』を奏でた！夜になり平原に隠された黄金ルピーが出現！", 4.2)
        else:
            _set_tip(ctx, state, "☀️ 『太陽の歌』を奏でた！朝日が昇りハイラル平原が照らされた！", 3.6)
    elif song_id == "time":
        _play_song_of_time_sfx(ctx)
        if not state.door_opened:
            _open_door_of_time(self, ctx, state)
        else:
            _set_tip(ctx, state, "⏳ 『時の歌』の荘厳な旋律がハイラルに響き渡る…", 3.0)
    elif song_id == "saria":
        _play_sarias_song_sfx(ctx)
        state.hp = min(state.max_hp, state.hp + 2)
        _update_hearts_hud(ctx, state)
        ctx.particles.emit({
            "x": self.transform.x, "y": self.transform.y + 1.2, "z": self.transform.z,
            "color": "#4ade80", "count": 26, "speedMax": 4.5, "spreadZ": 2.0,
        })
        _set_tip(ctx, state, "💚 『サリアの歌』を奏でた！森の癒しでハートが回復した！", 3.4)

def _damage_player(self, ctx, state, dmg, src_x, src_z):
    if state.invuln_timer > 0.0 or state.roll_timer > 0.0 or state.cutscene_timer > 0.0:
        return
    if state.shielding:
        # Shield block with metallic clang & cyan sparks!
        ctx.sound.play_tone(720.0, 1120.0, 0.1, "triangle", 0.2)
        ctx.particles.emit({
            "x": self.transform.x, "y": self.transform.y + 0.9, "z": self.transform.z,
            "color": "#38bdf8", "count": 16, "speedMax": 5.0, "spreadZ": 1.8,
        })
        dx = self.transform.x - src_x
        dz = self.transform.z - src_z
        d = max(0.01, math.hypot(dx, dz))
        self.vx = (dx / d) * 4.5
        self.vz = (dz / d) * 4.5
        state.invuln_timer = 0.35
        _set_tip(ctx, state, "🛡️ ハイリアの盾で攻撃をガード！", 1.8)
        return

    state.hp = max(0, state.hp - dmg)
    state.hits_taken += 1
    state.invuln_timer = 1.1
    _update_hearts_hud(ctx, state)
    ctx.shake_camera(0.26, 0.22)
    ctx.sound.play_tone(220.0, 110.0, 0.22, "sawtooth", 0.2)
    ctx.particles.emit({
        "x": self.transform.x, "y": self.transform.y + 0.8, "z": self.transform.z,
        "color": "#ef4444", "count": 14, "speedMax": 4.5, "spreadZ": 1.6,
    })
    dx = self.transform.x - src_x
    dz = self.transform.z - src_z
    d = max(0.01, math.hypot(dx, dz))
    self.vx = (dx / d) * 6.5
    self.vz = (dz / d) * 6.5
    self.vy = 5.2
    if state.hp <= 0:
        # Fairy revival at Kokiri safe spot so exploration never hits a dead end
        state.hp = state.max_hp
        _update_hearts_hud(ctx, state)
        self.transform.x = -14.0
        self.transform.y = 1.4
        self.transform.z = 16.0
        self.vx = 0.0
        self.vy = 0.0
        self.vz = 0.0
        _play_navi_sfx(ctx)
        _set_tip(ctx, state, "🧚 ナビィの妖精の力で回復した！オカリナ(O→V)でも回復できるよ！", 4.0)

def _damage_boss(self, ctx, state, dmg, stun_bonus=False):
    boss = ctx.scene.get("oca_boss_gohma")
    if boss is None or not boss.renderable.visible or state.boss_defeated:
        return
    if stun_bonus:
        state.boss_stun = 4.2
        ctx.sound.play_tone(640.0, 1280.0, 0.22, "triangle", 0.22)
        ctx.particles.emit({
            "x": boss.transform.x, "y": boss.transform.y + 1.8, "z": boss.transform.z,
            "color": "#fde047", "count": 28, "speedMax": 6.5, "spreadZ": 2.4,
        })
        _set_tip(ctx, state, "🎯 弱点の巨大な眼を射抜いた！ゴーマがひるんでいる今がチャンス！(剣Eで連続斬り！)", 3.5)

    actual = int(dmg * (1.8 if state.boss_stun > 0.0 else 0.7))
    state.boss_hp = max(0, state.boss_hp - max(4, actual))
    ctx.set_variable("boss_hp", state.boss_hp)
    ctx.sound.play_tone(260.0, 130.0, 0.14, "square", 0.16)
    ctx.particles.emit({
        "x": boss.transform.x, "y": boss.transform.y + 1.2, "z": boss.transform.z,
        "color": "#c084fc" if state.boss_stun <= 0.0 else "#fef08a",
        "count": 18, "speedMax": 5.5, "spreadZ": 2.2,
    })

    # Phase 2 crimson twilight awakening at 50% HP!
    if state.boss_hp <= 50 and state.boss_hp > 0 and state.boss_phase == 1:
        state.boss_phase = 2
        _apply_sky_time(ctx, state, "sunset")
        ctx.sound.set_bgm_tempo(1.26, 1.04)
        ctx.shake_camera(0.32, 0.4)
        ctx.sound.play_tone(180.0, 85.0, 0.45, "sawtooth", 0.22)
        _set_tip(ctx, state, "🔥 ゴーマが激昂し空が紅蓮に染まった！盾(Shift)と回避(C)で攻撃を凌げ！", 4.2)
        ctx.show_dialogue([
            {"speaker": "ナビィ", "text": "気をつけて！ゴーマが怒って空が赤く染まったよ！盾(Shift)と回避(C)を使って！", "portrait": "🧚", "accentColor": "#ef4444", "mood": "surprised", "duration": 3.8},
        ], mode="comms", dialogue_id="oca_gohma_phase2")

    if state.boss_hp <= 0:
        state.boss_defeated = True
        state.boss_music_active = False
        ctx.sound.set_bgm_tempo(1.0, 1.0)
        boss.renderable.visible = False
        boss.isTrigger = True
        state.lock_target_id = None
        _apply_sky_time(ctx, state, "day")
        _play_fanfare_major(ctx)
        ctx.shake_camera(0.36, 0.5)
        ctx.particles.emit({
            "x": boss.transform.x, "y": boss.transform.y + 1.6, "z": boss.transform.z,
            "color": "#fde047", "count": 55, "speedMax": 8.5, "spreadZ": 3.5,
        })
        heart = ctx.scene.get("oca_heart_container")
        if heart is not None:
            heart.transform.x = boss.transform.x
            heart.transform.y = 1.4
            heart.transform.z = boss.transform.z
            heart.renderable.visible = True
        orb = ctx.scene.get("oca_boss_orb")
        if orb is not None:
            orb.renderable.visible = False
        hud = ctx.get_hud()
        ctx.set_hud({"score": int(hud.get("score", 0)) + 1500})
        _set_tip(ctx, state, "🏆 甲殻魔獣ゴーマを撃破！『ハートの器』が出現した！", 5.0)
        _update_trail_hud(ctx, state)

def _start_boss_rematch(self, ctx, state):
    # Switch 2 新要素「万魔殿（ボス再戦）」モード!
    boss = ctx.scene.get("oca_boss_gohma")
    if boss is None:
        return
    state.boss_defeated = False
    state.boss_hp = 100
    state.boss_phase = 1
    state.boss_stun = 0.0
    state.boss_state = "stalk"
    state.boss_timer = 1.6
    boss.transform.x = 30.0
    boss.transform.y = 1.5
    boss.transform.z = -20.5
    boss.renderable.visible = True
    boss.isTrigger = False
    ctx.set_variable("boss_hp", 100)
    ctx.set_hud({"phase": "playing", "message": ""})
    _play_secret_chime(ctx)
    _set_tip(ctx, state, "⚔️ 【万魔殿】甲殻魔獣ゴーマとの再戦が開始された！", 3.8)

def on_start(self, ctx, state):
    state.hp = 5
    state.max_hp = 5
    state.rupees = 0
    state.has_bow = False
    state.door_opened = False
    state.has_master_sword = False
    state.boss_defeated = False
    state.cleared = False
    state.time_of_day = "day"
    state.collected_rupees = set()
    state.enemy_hp = {}
    state.grass_cut_count = 0
    state.hits_taken = 0
    state.ach_lore = False
    state.ach_grass_10 = False
    state.ach_night_rupee = False
    state.boss_music_active = False

    # Combat & action timers
    state.invuln_timer = 0.0
    state.attack_timer = 0.0
    state.combo_step = 0
    state.combo_window = 0.0
    state.charge_time = 0.0
    state.roll_timer = 0.0
    state.roll_dx = 0.0
    state.roll_dz = -1.0
    state.shielding = False
    state.coyote_timer = 0.0
    state.lock_target_id = None

    # Ocarina musical state
    state.ocarina_mode = False
    state.ocarina_notes = []

    # Arrow projectile state
    state.arrow_active = False
    state.arrow_timer = 0.0
    state.arrow_dx = 0.0
    state.arrow_dy = 0.0
    state.arrow_dz = -1.0

    # Cutscene camera state
    state.cutscene_mode = "none"
    state.cutscene_timer = 0.0
    state.cutscene_angle = 0.0

    # Boss AI state
    state.boss_hp = 100
    state.boss_phase = 1
    state.boss_stun = 0.0
    state.boss_state = "stalk"
    state.boss_timer = 2.0
    state.boss_orb_active = False
    state.boss_orb_dx = 0.0
    state.boss_orb_dz = 0.0
    state.boss_orb_timer = 0.0

    # Calm, cozy behind-the-back 3D camera (closer to 3-head-tall Young Link, velocity-capped!)
    init_yaw = self.transform.rotationY
    state.cam_yaw = init_yaw
    state.cam_yaw_vel = 0.0
    state.cam_dist = 7.4
    state.cam_height = 2.95
    state.cam_fov = 50.0
    state.cam_anchor_y = self.transform.y
    state.cam_recenter_timer = 0.0
    state.cam_x = self.transform.x - math.sin(init_yaw) * state.cam_dist
    state.cam_y = self.transform.y + state.cam_height
    state.cam_z = self.transform.z - math.cos(init_yaw) * state.cam_dist
    state.look_x = self.transform.x + math.sin(init_yaw) * 0.45
    state.look_y = self.transform.y + 0.92
    state.look_z = self.transform.z + math.cos(init_yaw) * 0.45
    state.tip_timer = 5.0
    state.elapsed = 0.0

    # Initialize auxiliary VFX / hidden entities
    for hid in ("oca_arrow", "oca_slash_fx", "oca_heart_container", "oca_boss_orb", "oca_lock_reticle", "oca_master_aura"):
        e = ctx.scene.get(hid)
        if e is not None:
            e.renderable.visible = False

    ctx.set_variable("clarity_game_id", "blocka-ocarina")
    ctx.sound.set_bgm_tempo(1.0, 1.0)
    _apply_sky_time(ctx, state, "day")
    _update_hearts_hud(ctx, state)
    ctx.set_variable("rupees", 0)
    ctx.set_variable("oca_weapon", "🗡️ コキリの剣")
    ctx.set_variable("boss_hp", 100)
    _update_trail_hud(ctx, state)
    _set_tip(ctx, state, "🧚 ナビィ『おはよう！デクの樹サマの森へようこそ！草を刈ったり(E)宝箱を開けて、北の時の神殿を目指そう！』", 5.8)
    ctx.show_dialogue([
        {"speaker": "ナビィ", "text": "おはよう勇者さま！デクの樹サマに闇が近づいています…まずは森の「王家の宝箱」へ向かいましょう！", "portrait": "🧚", "accentColor": "#38bdf8", "mood": "happy", "duration": 4.4},
    ], mode="comms", dialogue_id="oca_intro")

    ctx.set_camera_pose({
        "x": state.cam_x,
        "y": state.cam_y,
        "z": state.cam_z,
        "lookAtX": state.look_x,
        "lookAtY": state.look_y,
        "lookAtZ": state.look_z,
        "fov": state.cam_fov,
    })

def on_update(self, ctx, dt, collisions, state):
    state.elapsed += dt
    hud = ctx.get_hud()
    if hud.get("phase") == "clear":
        # Allow Switch 2 万魔殿 (Boss Rematch) anytime with M!
        if ctx.input.was_pressed("KeyM"):
            _start_boss_rematch(self, ctx, state)
        return
    if hud.get("phase") != "playing":
        return

    if state.invuln_timer > 0.0:
        state.invuln_timer = max(0.0, state.invuln_timer - dt)
    if state.attack_timer > 0.0:
        state.attack_timer = max(0.0, state.attack_timer - dt)
    if state.combo_window > 0.0:
        state.combo_window = max(0.0, state.combo_window - dt)
    else:
        state.combo_step = 0
    if state.roll_timer > 0.0:
        state.roll_timer = max(0.0, state.roll_timer - dt)
    if state.tip_timer > 0.0:
        state.tip_timer = max(0.0, state.tip_timer - dt)

    px, py, pz = self.transform.x, self.transform.y, self.transform.z

    # Hide slash VFX once swing ends
    slash_fx = ctx.scene.get("oca_slash_fx")
    if slash_fx is not None and state.attack_timer <= 0.0:
        slash_fx.renderable.visible = False

    # ==================== DRAMATIC CUTSCENE CAMERA (DOOR / MASTER SWORD) ====================
    if state.cutscene_timer > 0.0:
        state.cutscene_timer = max(0.0, state.cutscene_timer - dt)
        self.vx = 0.0
        self.vz = 0.0
        if state.cutscene_mode == "master_sword":
            state.cutscene_angle += dt * 1.15
            ang = self.transform.rotationY + math.pi + state.cutscene_angle
            cx = px + math.sin(ang) * 5.8
            cz = pz + math.cos(ang) * 5.8
            cy = py + 2.4 + math.sin(state.cutscene_angle * 1.5) * 0.35
            ctx.set_camera_pose({
                "x": cx, "y": cy, "z": cz,
                "lookAtX": px, "lookAtY": py + 1.35, "lookAtZ": pz,
                "fov": 46.0,
            })
        elif state.cutscene_mode == "door":
            ctx.set_camera_pose({
                "x": 0.0, "y": 5.5, "z": -15.5,
                "lookAtX": 0.0, "lookAtY": 3.6, "lookAtZ": -33.0,
                "fov": 48.0,
            })
        if state.cutscene_timer <= 0.0:
            state.cutscene_mode = "none"
        return

    # ==================== SWITCH 2 OCARINA PLAYING MODE (KeyO) ====================
    if ctx.input.was_pressed("KeyO"):
        state.ocarina_mode = not state.ocarina_mode
        state.ocarina_notes = []
        if state.ocarina_mode:
            self.vx = 0.0
            self.vz = 0.0
            _play_ocarina_note(ctx, 587.33, 0.0, 0.18)
            _set_tip(ctx, state, "🎵 【時のオカリナ演奏中】1〜5:音階 | Z:太陽の歌(昼⇄夜) | X:時の歌(神殿の扉) | V:サリアの歌(回復) | O:しまう", 99.0)
        else:
            _set_tip(ctx, state, "🎵 時のオカリナをしまった。", 2.0)

    if state.ocarina_mode:
        self.vx *= _damp_alpha(12.0, dt)
        self.vz *= _damp_alpha(12.0, dt)
        if ctx.input.was_pressed("Escape"):
            state.ocarina_mode = False
            state.ocarina_notes = []
            _set_tip(ctx, state, "🎵 時のオカリナをしまった。", 2.0)
        elif ctx.input.was_pressed("KeyZ"):
            _trigger_ocarina_song(self, ctx, state, "sun")
        elif ctx.input.was_pressed("KeyX"):
            _trigger_ocarina_song(self, ctx, state, "time")
        elif ctx.input.was_pressed("KeyV"):
            _trigger_ocarina_song(self, ctx, state, "saria")
        else:
            note_keys = [
                ("Digit1", "1", 587.33, "レ"),
                ("Digit2", "2", 698.46, "ファ"),
                ("Digit3", "3", 880.00, "ラ"),
                ("Digit4", "4", 987.77, "シ"),
                ("Digit5", "5", 1174.66, "高レ"),
            ]
            for code, sym, freq, label in note_keys:
                if ctx.input.was_pressed(code):
                    _play_ocarina_note(ctx, freq)
                    state.ocarina_notes.append(sym)
                    if len(state.ocarina_notes) > 6:
                        state.ocarina_notes = state.ocarina_notes[-6:]
                    seq = "".join(state.ocarina_notes)
                    ctx.particles.emit({
                        "x": px, "y": py + 1.5, "z": pz,
                        "color": "#38bdf8", "count": 6, "speedMax": 2.4, "spreadZ": 0.9,
                    })
                    if seq == "325325":
                        _trigger_ocarina_song(self, ctx, state, "sun")
                    elif seq == "312312":
                        _trigger_ocarina_song(self, ctx, state, "time")
                    elif seq == "234234":
                        _trigger_ocarina_song(self, ctx, state, "saria")
                    else:
                        _set_tip(ctx, state, f"🎵 演奏音 [{label}] ({seq}) — Z:太陽の歌 / X:時の歌 / V:サリアの歌 / O:終了", 99.0)
                    break
        return

    # ==================== NAVI HINT DIALOGUE (KeyN) ====================
    if ctx.input.was_pressed("KeyN"):
        _play_navi_sfx(ctx)
        if not state.has_bow:
            _set_tip(ctx, state, "🧚 ナビィ『ねえ聞いて！森の奥の「王家の宝箱」に近づいて E を押すと妖精の弓が手に入るよ！』", 4.5)
        elif not state.door_opened:
            _set_tip(ctx, state, "🧚 ナビィ『時の神殿の前で O キーを押してオカリナを構え、X で「時の歌」を吹いてみよう！』", 4.5)
        elif not state.has_master_sword:
            _set_tip(ctx, state, "🧚 ナビィ『扉が開いたよ！神殿の奥にある「マスターソード」に近づいて E で引き抜こう！』", 4.5)
        elif not state.boss_defeated:
            _set_tip(ctx, state, "🧚 ナビィ『ゴーマは Tab で注目して弓(F)で巨大な眼を撃つとひるむよ！ひるんだら E で連撃だ！』", 4.8)
        else:
            _set_tip(ctx, state, "🧚 ナビィ『すごいよ勇者さま！ハートの器を取ろう！太陽の歌(O→Z)で夜の黄金ルピー探しも楽しいよ！』", 4.5)

    # ==================== Z-TARGETING LOCK-ON (Tab / KeyQ) ====================
    if ctx.input.was_any_pressed(["Tab", "KeyQ"]):
        if state.lock_target_id is not None:
            state.lock_target_id = None
            ctx.sound.play_tone(520.0, 360.0, 0.08, "sine", 0.12)
        else:
            best = None
            best_d = 24.0
            for cand in _get_lock_candidates(ctx, state):
                d = math.hypot(cand.transform.x - px, cand.transform.z - pz)
                if d < best_d:
                    best_d = d
                    best = cand
            if best is not None:
                state.lock_target_id = best.id
                _play_navi_sfx(ctx)
                _set_tip(ctx, state, f"🎯 Z注目中：{best.name}（Shift:盾ガード / F:自動狙撃 / Tab:解除）", 2.6)
            else:
                state.cam_recenter_timer = 0.55

    lock_ent = ctx.scene.get(state.lock_target_id) if state.lock_target_id else None
    if lock_ent is None or not lock_ent.renderable.visible:
        state.lock_target_id = None
        lock_ent = None
    elif math.hypot(lock_ent.transform.x - px, lock_ent.transform.z - pz) > 29.0:
        state.lock_target_id = None
        lock_ent = None

    # Update spinning crimson-gold 3D Z-Target lock-on reticle!
    reticle = ctx.scene.get("oca_lock_reticle")
    if reticle is not None:
        if lock_ent is not None:
            reticle.renderable.visible = True
            reticle.transform.x = lock_ent.transform.x
            reticle.transform.y = lock_ent.transform.y + lock_ent.transform.height * 0.25
            reticle.transform.z = lock_ent.transform.z
        else:
            reticle.renderable.visible = False

    # ==================== MOVEMENT, SHIELD, ROLL & SWITCH 2 JUMP ====================
    if self.grounded:
        state.coyote_timer = 0.12
    else:
        state.coyote_timer = max(0.0, state.coyote_timer - dt)

    forward = 0.0
    right = 0.0
    if ctx.input.is_any_down(["KeyW", "ArrowUp"]):
        forward += 1.0
    if ctx.input.is_any_down(["KeyS", "ArrowDown"]):
        forward -= 1.0
    if ctx.input.is_any_down(["KeyD", "ArrowRight"]):
        right += 1.0
    if ctx.input.is_any_down(["KeyA", "ArrowLeft"]):
        right -= 1.0
    move_len = math.hypot(forward, right)

    shift_down = ctx.input.is_any_down(["ShiftLeft", "ShiftRight"])
    # Holding Shift while Z-targeting or standing still raises Hylian Shield; while moving freely = Dash!
    state.shielding = bool(shift_down and self.grounded and (lock_ent is not None or move_len < 0.05) and state.roll_timer <= 0.0)

    cam_fwd_x = math.sin(state.cam_yaw)
    cam_fwd_z = math.cos(state.cam_yaw)
    cam_right_x = -cam_fwd_z
    cam_right_z = cam_fwd_x

    world_x = 0.0
    world_z = 0.0
    if move_len > 0.0:
        nf = forward / move_len
        nr = right / move_len
        world_x = cam_fwd_x * nf + cam_right_x * nr
        world_z = cam_fwd_z * nf + cam_right_z * nr

    # Dodge Roll (KeyC)
    if self.grounded and state.roll_timer <= 0.0 and ctx.input.was_pressed("KeyC"):
        state.roll_timer = 0.36
        if move_len > 0.1:
            state.roll_dx = world_x
            state.roll_dz = world_z
            self.transform.rotationY = math.atan2(world_x, world_z)
        else:
            state.roll_dx = math.sin(self.transform.rotationY)
            state.roll_dz = math.cos(self.transform.rotationY)
        ctx.sound.play_tone(320.0, 200.0, 0.14, "triangle", 0.14)
        ctx.particles.emit({"x": px, "y": py - 0.6, "z": pz, "color": "#fef3c7", "count": 10, "spreadZ": 1.6})

    if state.roll_timer > 0.0:
        self.vx = state.roll_dx * 10.6
        self.vz = state.roll_dz * 10.6
    else:
        base_speed = 4.2 if state.shielding else (9.2 if (shift_down and self.grounded) else 7.2)
        target_vx = world_x * base_speed
        target_vz = world_z * base_speed
        accel_rate = (9.5 if move_len > 0.05 else 11.0) if self.grounded else 5.5
        v_alpha = _damp_alpha(accel_rate, dt)
        self.vx += (target_vx - self.vx) * v_alpha
        self.vz += (target_vz - self.vz) * v_alpha

        if lock_ent is not None:
            # Always face Z-targeted enemy/object smoothly
            to_t_yaw = math.atan2(lock_ent.transform.x - px, lock_ent.transform.z - pz)
            self.transform.rotationY = _wrap_angle(
                self.transform.rotationY + _wrap_angle(to_t_yaw - self.transform.rotationY) * _damp_alpha(12.0, dt)
            )
        elif move_len > 0.05:
            target_yaw = math.atan2(world_x, world_z)
            self.transform.rotationY = _wrap_angle(
                self.transform.rotationY + _wrap_angle(target_yaw - self.transform.rotationY) * _damp_alpha(9.5, dt)
            )

    # Switch 2 Free Jump (Space)
    if ctx.input.was_pressed("Space") and (self.grounded or state.coyote_timer > 0.0):
        self.grounded = False
        state.coyote_timer = 0.0
        self.vy = 10.6
        ctx.sound.play_jump()
        ctx.particles.emit({"x": px, "y": py - 0.7, "z": pz, "color": "#dcfce7", "count": 8, "spreadZ": 1.4})

    # ==================== INTERACT (CHEST / MASTER SWORD) & SWORD COMBAT (KeyE / KeyJ) ====================
    e_down = ctx.input.is_any_down(["KeyE", "KeyJ"])
    e_pressed = ctx.input.was_any_pressed(["KeyE", "KeyJ"])
    e_released = (not e_down) and (state.charge_time > 0.0)
    if e_down:
        state.charge_time += dt
    else:
        state.charge_time = 0.0

    do_spin = e_released and state.charge_time >= 0.42
    interacted = False

    if e_pressed:
        # 1. Open Royal Treasure Chest in Kokiri Forest
        chest = ctx.scene.get("oca_chest_bow")
        if chest is not None and not state.has_bow:
            if math.hypot(px - chest.transform.x, pz - chest.transform.z) < 2.8:
                state.has_bow = True
                state.rupees += 20
                ctx.set_variable("rupees", state.rupees)
                chest.renderable.emissiveIntensity = 0.1
                _play_fanfare_major(ctx)
                ctx.particles.emit({
                    "x": chest.transform.x, "y": chest.transform.y + 0.9, "z": chest.transform.z,
                    "color": "#fde047", "count": 32, "speedMax": 6.0, "spreadZ": 2.2,
                })
                _set_tip(ctx, state, "🏹 宝箱から『妖精の弓』と赤ルピー(20)を入手！F キーで射撃できる！", 4.5)
                ctx.unlock_achievement({
                    "id": "oca_fairy_bow",
                    "title": "妖精の弓",
                    "description": "王家の宝箱から弓を手に入れた",
                    "icon": "🏹",
                }, "blocka-ocarina")
                _update_trail_hud(ctx, state)
                interacted = True

        # 2. Pull Master Sword from Pedestal of Time!
        ped = ctx.scene.get("oca_master_pedestal")
        if not interacted and ped is not None and state.door_opened and not state.has_master_sword:
            if math.hypot(px - ped.transform.x, pz - ped.transform.z) < 3.4:
                _pull_master_sword(self, ctx, state)
                interacted = True

    if (e_pressed and not interacted and state.attack_timer <= 0.04) or do_spin:
        is_jump_slash = (not self.grounded) and (not do_spin)
        if do_spin:
            state.combo_step = 3
            state.attack_timer = 0.34
            dmg = 42 if state.has_master_sword else 22
            reach = 4.2
            ctx.sound.play_tone(540.0, 1280.0, 0.28, "sawtooth", 0.2)
            _set_tip(ctx, state, "🌀 勇者の回転斬り！！", 1.5)
        elif is_jump_slash:
            state.combo_step = 3
            state.attack_timer = 0.28
            self.vy = min(self.vy, -6.5)
            dmg = 36 if state.has_master_sword else 18
            reach = 3.6
            _play_sword_sfx(ctx, 3, state.has_master_sword)
        else:
            state.combo_step = (state.combo_step % 3) + 1
            state.combo_window = 0.62
            state.attack_timer = 0.2
            dmg = (24 if state.has_master_sword else 12) + (state.combo_step - 1) * 4
            reach = 3.4
            _play_sword_sfx(ctx, state.combo_step, state.has_master_sword)

        fx_dir_x = math.sin(self.transform.rotationY)
        fx_dir_z = math.cos(self.transform.rotationY)
        hit_x = px + fx_dir_x * 1.45
        hit_z = pz + fx_dir_z * 1.45

        if slash_fx is not None:
            slash_fx.transform.x = px if do_spin else hit_x
            slash_fx.transform.y = py + 0.15
            slash_fx.transform.z = pz if do_spin else hit_z
            slash_fx.transform.rotationY = self.transform.rotationY
            slash_fx.transform.width = 4.6 if do_spin else 2.6
            slash_fx.transform.depth = 4.6 if do_spin else 2.2
            slash_fx.renderable.color = "#38bdf8" if state.has_master_sword else "#fef08a"
            slash_fx.renderable.emissive = "#38bdf8" if state.has_master_sword else "#facc15"
            slash_fx.renderable.visible = True

        ctx.particles.emit({
            "x": hit_x, "y": py + 0.4, "z": hit_z,
            "color": "#38bdf8" if state.has_master_sword else "#fde047",
            "count": 22 if do_spin else 10, "speedMax": 5.5, "spreadZ": 2.2 if do_spin else 1.4,
        })

        # Cut lush Hyrule grass tufts for Rupees & Hearts!
        for tuft in ctx.scene.find_by_tag("grass"):
            if tuft.renderable.visible and math.hypot(tuft.transform.x - hit_x, tuft.transform.z - hit_z) < reach:
                tuft.renderable.visible = False
                state.grass_cut_count += 1
                if state.grass_cut_count >= 10 and not state.ach_grass_10:
                    state.ach_grass_10 = True
                    ctx.unlock_achievement({
                        "id": "oca_grass_cutter",
                        "title": "ハイラル草刈り名人",
                        "description": "草むらを10株以上刈り取った",
                        "icon": "🌿",
                    }, "blocka-ocarina")
                ctx.sound.play_tone(640.0, 210.0, 0.08, "triangle", 0.13)
                ctx.particles.emit({
                    "x": tuft.transform.x, "y": tuft.transform.y + 0.2, "z": tuft.transform.z,
                    "color": "#4ade80", "count": 12, "speedMax": 4.4, "spreadZ": 1.6,
                })
                if state.hp < state.max_hp and (state.grass_cut_count % 3 == 0):
                    state.hp = min(state.max_hp, state.hp + 1)
                    _update_hearts_hud(ctx, state)
                    ctx.sound.play_tone(880.0, 1320.0, 0.12, "sine", 0.14)
                    _set_tip(ctx, state, "❤️ 草むらから回復ハートを見つけた！", 2.0)
                else:
                    bonus = 5 if (state.grass_cut_count % 4 == 0) else 1
                    state.rupees += bonus
                    ctx.set_variable("rupees", state.rupees)
                    ctx.sound.play_tone(987.77, 1318.51, 0.1, "sine", 0.12)

        # Strike Sheikah Gossip Stones for Hyrule lore & resonant chime!
        gossip_messages = {
            "oca_gossip_1": "👁️ シーカーストーン『デクの樹サマが見守るコキリの森…王家の宝箱には妖精の弓が眠っているという…』",
            "oca_gossip_2": "👁️ シーカーストーン『時の神殿の前で時の歌(O→X)を奏でよ。また太陽の歌(O→Z)で夜にすると黄金のルピーが現れるという…』",
            "oca_gossip_3": "👁️ シーカーストーン『東の聖域の魔獣ゴーマは、Z注目(Tab)して妖精の弓(F)で巨大な眼を射抜くとひるむらしい…』",
        }
        for stone in ctx.scene.find_by_tag("gossip"):
            if stone.renderable.visible and math.hypot(stone.transform.x - hit_x, stone.transform.z - hit_z) < reach + 0.6:
                ctx.sound.play_tone(587.33, 587.33, 0.22, "sine", 0.18, 0.0)
                ctx.sound.play_tone(880.0, 880.0, 0.34, "triangle", 0.16, 0.12)
                ctx.particles.emit({
                    "x": stone.transform.x, "y": stone.transform.y + 0.6, "z": stone.transform.z,
                    "color": "#38bdf8", "count": 18, "speedMax": 4.8, "spreadZ": 1.6,
                })
                _set_tip(ctx, state, gossip_messages.get(stone.id, "👁️ シーカーストーンが神秘的な音色を響かせた…"), 4.6)
                if not state.ach_lore:
                    state.ach_lore = True
                    ctx.unlock_achievement({
                        "id": "oca_lore_seeker",
                        "title": "古の伝承",
                        "description": "シーカーストーンの声を聞いた",
                        "icon": "👁️",
                    }, "blocka-ocarina")

        # Smash ceramic pots!
        for pot in ctx.scene.find_by_tag("pot"):
            if pot.renderable.visible and math.hypot(pot.transform.x - hit_x, pot.transform.z - hit_z) < reach:
                pot.renderable.visible = False
                pot.isTrigger = True
                state.rupees += 5
                ctx.set_variable("rupees", state.rupees)
                state.hp = min(state.max_hp, state.hp + 1)
                _update_hearts_hud(ctx, state)
                ctx.sound.play_tone(320.0, 95.0, 0.12, "square", 0.16)
                ctx.particles.emit({
                    "x": pot.transform.x, "y": pot.transform.y + 0.3, "z": pot.transform.z,
                    "color": "#d97706", "count": 16, "speedMax": 5.0, "spreadZ": 1.8,
                })

        # Hit field enemies (Stal-Knights)
        for enemy in ctx.scene.find_by_tag("enemy"):
            if enemy.renderable.visible and math.hypot(enemy.transform.x - hit_x, enemy.transform.z - hit_z) < reach:
                ehp = int(state.enemy_hp.get(enemy.id, 36))
                ehp -= dmg
                state.enemy_hp[enemy.id] = ehp
                ctx.sound.play_tone(280.0, 140.0, 0.1, "square", 0.15)
                ctx.particles.emit({
                    "x": enemy.transform.x, "y": enemy.transform.y + 0.6, "z": enemy.transform.z,
                    "color": "#f87171", "count": 14, "speedMax": 4.5, "spreadZ": 1.5,
                })
                if ehp <= 0:
                    enemy.renderable.visible = False
                    enemy.isTrigger = True
                    state.rupees += 10
                    ctx.set_variable("rupees", state.rupees)
                    hud = ctx.get_hud()
                    ctx.set_hud({"score": int(hud.get("score", 0)) + 250})
                    ctx.sound.play_tone(520.0, 880.0, 0.16, "triangle", 0.16)

        # Hit Gohma Boss!
        boss = ctx.scene.get("oca_boss_gohma")
        if boss is not None and boss.renderable.visible:
            if math.hypot(boss.transform.x - hit_x, boss.transform.z - hit_z) < reach + 2.2:
                _damage_boss(self, ctx, state, dmg, stun_bonus=is_jump_slash)

    # Also smash pots & slice grass when dodge-rolling through them!
    if state.roll_timer > 0.0:
        for pot in ctx.scene.find_by_tag("pot"):
            if pot.renderable.visible and math.hypot(pot.transform.x - px, pot.transform.z - pz) < 1.55:
                pot.renderable.visible = False
                pot.isTrigger = True
                state.rupees += 5
                ctx.set_variable("rupees", state.rupees)
                ctx.sound.play_tone(320.0, 95.0, 0.12, "square", 0.16)
                ctx.particles.emit({
                    "x": pot.transform.x, "y": pot.transform.y + 0.3, "z": pot.transform.z,
                    "color": "#d97706", "count": 14, "speedMax": 4.5, "spreadZ": 1.6,
                })
        for tuft in ctx.scene.find_by_tag("grass"):
            if tuft.renderable.visible and math.hypot(tuft.transform.x - px, tuft.transform.z - pz) < 1.35:
                tuft.renderable.visible = False
                state.grass_cut_count += 1
                if state.grass_cut_count >= 10 and not state.ach_grass_10:
                    state.ach_grass_10 = True
                    ctx.unlock_achievement({
                        "id": "oca_grass_cutter",
                        "title": "ハイラル草刈り名人",
                        "description": "草むらを10株以上刈り取った",
                        "icon": "🌿",
                    }, "blocka-ocarina")
                state.rupees += 1
                ctx.set_variable("rupees", state.rupees)
                ctx.sound.play_tone(640.0, 210.0, 0.08, "triangle", 0.11)
                ctx.particles.emit({
                    "x": tuft.transform.x, "y": tuft.transform.y + 0.2, "z": tuft.transform.z,
                    "color": "#4ade80", "count": 10, "speedMax": 4.0, "spreadZ": 1.5,
                })

    # ==================== FAIRY BOW / SLINGSHOT SHOT (KeyF) ====================
    arrow = ctx.scene.get("oca_arrow")
    if arrow is not None:
        if ctx.input.was_pressed("KeyF") and not state.arrow_active:
            if not state.has_bow:
                _set_tip(ctx, state, "🏹 まだ妖精の弓を持っていない！コキリの森の王家の宝箱を開けよう！", 3.0)
            else:
                state.arrow_active = True
                state.arrow_timer = 1.4
                if lock_ent is not None:
                    dx = lock_ent.transform.x - px
                    dy = (lock_ent.transform.y + 0.4) - (py + 0.5)
                    dz = lock_ent.transform.z - pz
                    d = max(0.01, math.sqrt(dx * dx + dy * dy + dz * dz))
                    state.arrow_dx, state.arrow_dy, state.arrow_dz = dx / d, dy / d, dz / d
                else:
                    state.arrow_dx = math.sin(self.transform.rotationY)
                    state.arrow_dy = 0.0
                    state.arrow_dz = math.cos(self.transform.rotationY)
                arrow.transform.x = px + state.arrow_dx * 1.1
                arrow.transform.y = py + 0.55
                arrow.transform.z = pz + state.arrow_dz * 1.1
                arrow.transform.rotationY = math.atan2(state.arrow_dx, state.arrow_dz)
                arrow.renderable.visible = True
                ctx.sound.play_tone(780.0, 420.0, 0.12, "triangle", 0.15)

        if state.arrow_active:
            state.arrow_timer -= dt
            arrow.transform.x += state.arrow_dx * 32.0 * dt
            arrow.transform.y += state.arrow_dy * 32.0 * dt
            arrow.transform.z += state.arrow_dz * 32.0 * dt
            ax, ay, az = arrow.transform.x, arrow.transform.y, arrow.transform.z

            boss = ctx.scene.get("oca_boss_gohma")
            if boss is not None and boss.renderable.visible:
                if math.hypot(ax - boss.transform.x, az - boss.transform.z) < 2.6 and abs(ay - boss.transform.y) < 2.4:
                    state.arrow_active = False
                    arrow.renderable.visible = False
                    _damage_boss(self, ctx, state, 14, stun_bonus=True)

            if state.arrow_active:
                for enemy in ctx.scene.find_by_tag("enemy"):
                    if enemy.renderable.visible and math.hypot(ax - enemy.transform.x, az - enemy.transform.z) < 1.6:
                        state.arrow_active = False
                        arrow.renderable.visible = False
                        ehp = int(state.enemy_hp.get(enemy.id, 36))
                        ehp -= 18
                        state.enemy_hp[enemy.id] = ehp
                        if ehp <= 0:
                            enemy.renderable.visible = False
                            enemy.isTrigger = True
                            state.rupees += 10
                            ctx.set_variable("rupees", state.rupees)
                        ctx.sound.play_tone(520.0, 260.0, 0.1, "square", 0.14)
                        break

            if state.arrow_timer <= 0.0:
                state.arrow_active = False
                arrow.renderable.visible = False

    # ==================== RUPEES, FIELD ENEMIES, HEART CONTAINER & BOSS AI ====================
    for rtag in ("rupee", "night_rupee"):
        for r in ctx.scene.find_by_tag(rtag):
            if r.renderable.visible and math.hypot(px - r.transform.x, pz - r.transform.z) < 1.6 and abs(py - r.transform.y) < 2.0:
                r.renderable.visible = False
                state.collected_rupees.add(r.id)
                if rtag == "night_rupee" and not state.ach_night_rupee:
                    state.ach_night_rupee = True
                    ctx.unlock_achievement({
                        "id": "oca_night_rupee",
                        "title": "月夜の黄金ルピー",
                        "description": "太陽の歌で夜にして黄金ルピーを発見",
                        "icon": "🌙",
                    }, "blocka-ocarina")
                rc = str(r.renderable.color).lower()
                val = 50 if rtag == "night_rupee" else (20 if rc == "#ef4444" else (5 if rc == "#3b82f6" else 1))
                state.rupees += val
                ctx.set_variable("rupees", state.rupees)
                hud = ctx.get_hud()
                ctx.set_hud({"score": int(hud.get("score", 0)) + val * 25})
                ctx.sound.play_tone(880.0, 1320.0, 0.12, "sine", 0.14)
                ctx.particles.emit({"x": r.transform.x, "y": r.transform.y, "z": r.transform.z, "color": r.renderable.color, "count": 10, "spreadZ": 1.2})

    # Patrol & aggro for field Stal-Knights
    for enemy in ctx.scene.find_by_tag("enemy"):
        if not enemy.renderable.visible:
            continue
        dx = px - enemy.transform.x
        dz = pz - enemy.transform.z
        dist = math.hypot(dx, dz)
        if dist < 13.0 and dist > 1.35:
            spd = 3.2
            enemy.transform.x += (dx / dist) * spd * dt
            enemy.transform.z += (dz / dist) * spd * dt
            enemy.transform.rotationY = math.atan2(dx, dz)
        if dist < 1.55 and abs(py - enemy.transform.y) < 1.8:
            _damage_player(self, ctx, state, 1, enemy.transform.x, enemy.transform.z)

    # Gohma Boss AI (in East Sanctum)
    boss = ctx.scene.get("oca_boss_gohma")
    orb = ctx.scene.get("oca_boss_orb")
    if boss is not None and boss.renderable.visible and not state.boss_defeated:
        bx, bz = boss.transform.x, boss.transform.z
        b_dx = px - bx
        b_dz = pz - bz
        b_dist = math.hypot(b_dx, b_dz)
        if b_dist < 24.0:
            if not state.boss_music_active:
                state.boss_music_active = True
                ctx.sound.set_bgm_tempo(1.26 if state.boss_phase == 2 else 1.15, 1.04 if state.boss_phase == 2 else 1.0)
            if state.boss_stun > 0.0:
                state.boss_stun = max(0.0, state.boss_stun - dt)
                boss.transform.rotationY += 5.5 * dt
            else:
                boss.transform.rotationY = math.atan2(b_dx, b_dz)
                state.boss_timer -= dt
                spd_mult = 1.35 if state.boss_phase == 2 else 1.0
                if state.boss_state == "stalk":
                    # Orbit arena floor menacingly
                    ang = math.atan2(bz + 20.5, bx - 30.0) + 0.85 * spd_mult * dt
                    boss.transform.x = 30.0 + math.cos(ang) * 7.2
                    boss.transform.z = -20.5 + math.sin(ang) * 7.2
                    if state.boss_timer <= 0.0:
                        state.boss_state = "charge"
                        state.boss_timer = 1.15
                        ctx.sound.play_tone(190.0, 380.0, 0.25, "sawtooth", 0.16)
                        ctx.particles.emit({"x": bx, "y": boss.transform.y + 1.2, "z": bz, "color": "#ef4444", "count": 16, "spreadZ": 2.0})
                elif state.boss_state == "charge":
                    if b_dist > 1.8:
                        boss.transform.x += (b_dx / b_dist) * (6.4 * spd_mult) * dt
                        boss.transform.z += (b_dz / b_dist) * (6.4 * spd_mult) * dt
                    if state.boss_timer <= 0.0:
                        state.boss_state = "stalk"
                        state.boss_timer = 2.0 / spd_mult
                        # Fire dark energy orb!
                        if orb is not None and not state.boss_orb_active:
                            state.boss_orb_active = True
                            state.boss_orb_timer = 2.8
                            d_o = max(0.01, b_dist)
                            state.boss_orb_dx = b_dx / d_o
                            state.boss_orb_dz = b_dz / d_o
                            orb.transform.x = bx + state.boss_orb_dx * 2.0
                            orb.transform.y = py + 0.5
                            orb.transform.z = bz + state.boss_orb_dz * 2.0
                            orb.renderable.visible = True

                if b_dist < 2.55 and abs(py - boss.transform.y) < 2.2:
                    _damage_player(self, ctx, state, 1, bx, bz)
        elif state.boss_music_active:
            state.boss_music_active = False
            ctx.sound.set_bgm_tempo(1.0, 1.0)

    if orb is not None and state.boss_orb_active:
        state.boss_orb_timer -= dt
        orb.transform.x += state.boss_orb_dx * 11.5 * dt
        orb.transform.z += state.boss_orb_dz * 11.5 * dt
        if math.hypot(orb.transform.x - px, orb.transform.z - pz) < 1.45 and abs(orb.transform.y - py) < 1.6:
            state.boss_orb_active = False
            orb.renderable.visible = False
            _damage_player(self, ctx, state, 1, orb.transform.x, orb.transform.z)
        elif state.boss_orb_timer <= 0.0:
            state.boss_orb_active = False
            orb.renderable.visible = False

    # Collect Heart Container -> Stage Clear!
    heart = ctx.scene.get("oca_heart_container")
    if heart is not None and heart.renderable.visible:
        if math.hypot(px - heart.transform.x, pz - heart.transform.z) < 2.2:
            heart.renderable.visible = False
            state.max_hp = 6
            state.hp = 6
            state.cleared = True
            _update_hearts_hud(ctx, state)
            _update_trail_hud(ctx, state)
            _play_fanfare_major(ctx)
            hud = ctx.get_hud()
            total_score = int(hud.get("score", 0)) + 2000
            clear_time = round(state.elapsed, 2)
            rank_score = total_score + state.rupees * 15 + (600 if state.hits_taken == 0 else 0)
            rank = "S" if rank_score >= 4200 else ("A" if rank_score >= 3400 else ("B" if rank_score >= 2500 else "C"))
            achs = [
                {"id": "oca_clear", "title": "ハイラルの解放", "description": "甲殻魔獣ゴーマを討伐しハートの器を獲得", "icon": "❤️"}
            ]
            if state.hits_taken == 0:
                achs.append({"id": "oca_no_damage", "title": "無傷の英雄", "description": "ノーダメージでクリア", "icon": "🛡️"})
            if rank == "S":
                achs.append({"id": "oca_rank_s", "title": "伝説の時の勇者", "description": "クリア評価 S ランク達成", "icon": "🌟"})
            ctx.set_result({
                "gameId": "blocka-ocarina",
                "title": "HERO OF TIME CLEAR!",
                "subtitle": "時の扉と聖域に光が戻った！（Mで万魔殿ボス再戦）",
                "outcome": "clear",
                "rank": rank,
                "score": total_score,
                "timeSeconds": clear_time,
                "stats": [
                    {"label": "ルピー", "value": state.rupees},
                    {"label": "草刈り", "value": state.grass_cut_count},
                    {"label": "被ダメージ", "value": state.hits_taken},
                ],
                "achievements": achs,
                "unlockedReward": "万魔殿（ゴーマ再戦モード）",
            })
            ctx.set_hud({
                "phase": "clear",
                "score": total_score,
                "message": f"🏆 HERO OF TIME CLEAR! ハートの器を獲得！(ルピー {state.rupees} / Mで万魔殿ボス再戦)",
            })

    # ==================== NAVI FAIRY COMPANION FOLLOW ====================
    navi = ctx.scene.get("oca_navi")
    if navi is not None:
        if lock_ent is not None:
            nx = lock_ent.transform.x + math.cos(state.elapsed * 4.5) * 0.65
            ny = lock_ent.transform.y + lock_ent.transform.height * 0.55 + 0.65 + math.sin(state.elapsed * 5.0) * 0.18
            nz = lock_ent.transform.z + math.sin(state.elapsed * 4.5) * 0.65
        else:
            side_x = -math.cos(self.transform.rotationY)
            side_z = math.sin(self.transform.rotationY)
            nx = px + side_x * 1.15 - math.sin(self.transform.rotationY) * 0.45
            ny = py + 1.25 + math.sin(state.elapsed * 3.5) * 0.16
            nz = pz + side_z * 1.15 - math.cos(self.transform.rotationY) * 0.45
        na = _damp_alpha(8.5, dt)
        navi.transform.x += (nx - navi.transform.x) * na
        navi.transform.y += (ny - navi.transform.y) * na
        navi.transform.z += (nz - navi.transform.z) * na

    # Recessed Zora River splash rescue: gently hop Hero back onto the riverbank!
    if py < -0.45 and -8.0 < pz < -0.4:
        ctx.particles.emit({
            "x": px, "y": -0.1, "z": pz,
            "color": "#7dd3fc", "count": 18, "speedMax": 5.2, "spreadZ": 2.0,
        })
        ctx.sound.play_tone(320.0, 620.0, 0.14, "sine", 0.15)
        self.transform.y = 1.0
        self.transform.z = 1.2 if pz > -4.2 else -9.4
        self.vy = 4.2
        self.vx *= 0.25
        self.vz *= 0.25
        py = self.transform.y
        pz = self.transform.z

    # Keep player within natural Hyrule bounds
    if py < -8.0:
        self.transform.x = -14.0
        self.transform.y = 1.4
        self.transform.z = 16.0
        self.vy = 0.0

    # ==================== CALM BEHIND-THE-BACK & Z-TARGETING 3D CAMERA ====================
    if ctx.input.was_pressed("KeyR"):
        state.cam_recenter_timer = 0.65
    if state.cam_recenter_timer > 0.0:
        state.cam_recenter_timer = max(0.0, state.cam_recenter_timer - dt)

    if lock_ent is not None:
        # Classic Z-Targeting: camera gently aligns behind Hero facing Target
        desired_yaw = math.atan2(lock_ent.transform.x - px, lock_ent.transform.z - pz)
        yaw_err = _wrap_angle(desired_yaw - state.cam_yaw)
        target_yaw_vel = max(-2.2, min(2.2, yaw_err * 3.4))
    else:
        yaw_err = _wrap_angle(self.transform.rotationY - state.cam_yaw)
        target_yaw_vel = 0.0
        if state.cam_recenter_timer > 0.0:
            target_yaw_vel = max(-2.6, min(2.6, yaw_err * 4.2))
        elif move_len > 0.05:
            is_pure_back = (forward < -0.5) and (abs(right) < 0.2)
            if not is_pure_back and abs(yaw_err) > 0.03:
                max_rate = 1.05 if abs(right) > 0.15 else 1.2
                target_yaw_vel = max(-max_rate, min(max_rate, yaw_err * 1.15))
        elif abs(yaw_err) > 0.035 and abs(yaw_err) < math.pi * 0.65:
            target_yaw_vel = max(-0.85, min(0.85, yaw_err * 1.0))

    state.cam_yaw_vel += (target_yaw_vel - state.cam_yaw_vel) * _damp_alpha(4.8, dt)
    state.cam_yaw = _wrap_angle(state.cam_yaw + state.cam_yaw_vel * dt)

    if self.grounded:
        state.cam_anchor_y += (py - state.cam_anchor_y) * _damp_alpha(4.5, dt)
    elif py > state.cam_anchor_y + 2.8:
        state.cam_anchor_y += ((py - 2.8) - state.cam_anchor_y) * _damp_alpha(4.0, dt)
    elif py < state.cam_anchor_y - 1.2:
        state.cam_anchor_y += (py - state.cam_anchor_y) * _damp_alpha(4.8, dt)

    cfx = math.sin(state.cam_yaw)
    cfz = math.cos(state.cam_yaw)
    desired_cam_x = self.transform.x - cfx * state.cam_dist
    desired_cam_y = max(1.3, state.cam_anchor_y + state.cam_height)
    desired_cam_z = self.transform.z - cfz * state.cam_dist

    if lock_ent is not None:
        desired_look_x = (self.transform.x * 0.62 + lock_ent.transform.x * 0.38)
        desired_look_y = (state.cam_anchor_y + 1.0) * 0.65 + (lock_ent.transform.y + 0.55) * 0.35
        desired_look_z = (self.transform.z * 0.62 + lock_ent.transform.z * 0.38)
    else:
        desired_look_x = self.transform.x + cfx * 0.45
        desired_look_y = state.cam_anchor_y + 0.92
        desired_look_z = self.transform.z + cfz * 0.45

    pos_alpha = _damp_alpha(6.5, dt)
    look_alpha = _damp_alpha(8.0, dt)
    state.cam_x += (desired_cam_x - state.cam_x) * pos_alpha
    state.cam_y += (desired_cam_y - state.cam_y) * pos_alpha
    state.cam_z += (desired_cam_z - state.cam_z) * pos_alpha
    state.look_x += (desired_look_x - state.look_x) * look_alpha
    state.look_y += (desired_look_y - state.look_y) * look_alpha
    state.look_z += (desired_look_z - state.look_z) * look_alpha

    ctx.set_camera_pose({
        "x": state.cam_x,
        "y": state.cam_y,
        "z": state.cam_z,
        "lookAtX": state.look_x,
        "lookAtY": state.look_y,
        "lookAtZ": state.look_z,
        "fov": state.cam_fov,
    })
`;

export function createBlockaOcarinaScene(): SceneJSON {
  const entities: Entity[] = [];

  // ==================== 1. SPLIT HYRULE FIELD, RECESSED ZORA RIVER & KOKIRI FOREST ====================
  // Physically split Hyrule meadow into South (z >= -1.0) & North (z <= -7.4) banks so the Zora River
  // flows inside a real recessed stone-walled channel with zero ground/hill clipping!
  entities.push(
    createEntity({
      id: 'oca_hyrule_ground_south',
      name: 'Hyrule Meadow South',
      tag: 'ground',
      transform: { x: 4, y: -0.5, z: 35.0, width: 164, height: 1.0, depth: 72.0 },
      renderable: { type: 'box3d', color: '#4d9839', roughness: 0.92 },
      isStatic: true,
    }),
    createEntity({
      id: 'oca_hyrule_ground_north',
      name: 'Hyrule Meadow North',
      tag: 'ground',
      transform: { x: 4, y: -0.5, z: -43.4, width: 164, height: 1.0, depth: 72.0 },
      renderable: { type: 'box3d', color: '#52a23d', roughness: 0.92 },
      isStatic: true,
    })
  );

  // Lush mossy Kokiri Forest clearing strictly south of the river (z = 4.5..28.5, top y = 0.025)
  entities.push(
    createEntity({
      id: 'oca_kokiri_moss',
      name: 'Kokiri Forest Glade',
      tag: 'ground',
      transform: { x: -16, y: 0.005, z: 16.5, width: 28, height: 0.04, depth: 24 },
      renderable: { type: 'cylinder3d', color: '#35742c', roughness: 0.94 },
      isStatic: true,
      isTrigger: true,
    })
  );

  // Rolling organic Hyrule Field green hills safely north or south of the river trench
  const meadowHills: ReadonlyArray<readonly [string, number, number, number, number, string]> = [
    ['oca_hill_1', -38, 22, 24, 5.2, '#3c7e2f'],
    ['oca_hill_2', -42, -26, 26, 6.4, '#459638'],
    ['oca_hill_3', 26, 22, 26, 5.5, '#4b9e3b'],
    ['oca_hill_4', 52, 18, 24, 7.0, '#3f8a34'],
    ['oca_hill_5', -24, -46, 28, 8.2, '#3c8532'],
    ['oca_hill_6', 48, -42, 28, 7.6, '#438c35'],
  ];
  for (const [id, x, z, r, h, color] of meadowHills) {
    entities.push(
      createEntity({
        id,
        name: 'Hyrule Rolling Hill',
        tag: 'nature',
        transform: { x, y: h * 0.25, z, width: r, height: h, depth: r },
        renderable: { type: 'sphere3d', color, roughness: 0.92 },
        isStatic: true,
        isTrigger: true,
      })
    );
  }

  // Iconic Great Deku Tree guarding Kokiri Forest (south of the river, towering on the left horizon!)
  entities.push(
    createEntity({
      id: 'oca_great_deku_tree',
      name: 'デクの樹サマ (Great Deku Tree)',
      tag: 'landmark',
      transform: {
        x: -27,
        y: 9.2,
        z: 8.5,
        rotationY: 0.78,
        width: 16.2,
        height: 18.6,
        depth: 16.2,
      },
      renderable: {
        type: 'box3d',
        color: '#15803d',
        visualPreset: 'great_deku_tree',
      },
      isStatic: true,
      isTrigger: true,
    })
  );

  // 3 Cozy Sun-Dappled Kokiri Forest Mossy Tree-Root Cottages with glowing acorn lanterns!
  for (const [id, name, x, z, rotY] of [
    ['oca_kokiri_house_1', '勇者のツリーハウス', -23.0, 17.5, 1.05],
    ['oca_kokiri_house_2', 'サリアの家', -6.8, 15.8, -1.95],
    ['oca_kokiri_house_3', 'コキリ族の雑貨小屋', -19.8, 6.2, 0.65],
  ] as const) {
    entities.push(
      createEntity({
        id,
        name,
        tag: 'landmark',
        transform: { x, y: 3.3, z, rotationY: rotY, width: 6.4, height: 6.6, depth: 6.4 },
        renderable: { type: 'box3d', color: '#6b3f1f', visualPreset: 'kokiri_house' },
        isStatic: true,
      })
    );
  }

  // 2 Overhead Mossy Kokiri Forest Lantern Arches spanning the natural stone trail!
  for (const [id, x, z, rotY] of [
    ['oca_arch_1', -11.4, 11.2, 0.62],
    ['oca_arch_2', -5.4, 4.6, 0.78],
  ] as const) {
    entities.push(
      createEntity({
        id,
        name: '森のランタンアーチ',
        tag: 'decor',
        transform: { x, y: 2.6, z, rotationY: rotY, width: 8.2, height: 5.2, depth: 2.2 },
        renderable: { type: 'box3d', color: '#5c3a1e', visualPreset: 'forest_lantern_arch' },
        isStatic: true,
        isTrigger: true,
      })
    );
  }

  // 3 Kokiri Trail Signposts with Hylian runes & blooming purple wildflowers!
  for (const [id, name, x, z, rotY] of [
    ['oca_sign_1', 'コキリの森 道しるべ', -11.2, 13.8, -0.58],
    ['oca_sign_2', 'ハイラル平原・石橋案内', -4.0, 1.4, 0.15],
    ['oca_sign_3', '封印の聖域 案内板', 4.8, -15.4, -0.82],
  ] as const) {
    entities.push(
      createEntity({
        id,
        name,
        tag: 'decor',
        transform: { x, y: 0.88, z, rotationY: rotY, width: 1.5, height: 1.75, depth: 1.1 },
        renderable: { type: 'box3d', color: '#b27d46', visualPreset: 'kokiri_signpost' },
        isStatic: true,
        isTrigger: true,
      })
    );
  }

  // Foreground Kokiri mossy rocks & purple wildflower clusters flanking the stepping-stone path
  for (const [idx, bx, bz, br] of [
    [1, -11.5, 16.2, 0.95],
    [2, -16.8, 15.6, 0.85],
    [3, -9.2, 10.6, 1.05],
    [4, -14.8, 9.4, 0.9],
    [5, -7.8, 6.6, 0.85],
  ] as const) {
    entities.push(
      createEntity({
        id: `oca_moss_rock_${idx}`,
        name: `Kokiri Mossy Rock ${idx}`,
        tag: 'nature',
        transform: { x: bx, y: br * 0.28, z: bz, width: br * 1.45, height: br * 0.72, depth: br * 1.25 },
        renderable: { type: 'sphere3d', color: '#5b6b59', roughness: 0.9 },
        isStatic: true,
        isTrigger: true,
      }),
      createEntity({
        id: `oca_flower_${idx}`,
        name: `Kokiri Purple Wildflowers ${idx}`,
        tag: 'nature',
        transform: { x: bx + 0.52, y: 0.16, z: bz + 0.36, width: 0.56, height: 0.24, depth: 0.56 },
        renderable: { type: 'cylinder3d', color: idx % 2 === 0 ? '#c084fc' : '#9333ea', roughness: 0.55 },
        isStatic: true,
        isTrigger: true,
      })
    );
  }

  // Hyrule Castle & Gatehouse soaring majestically on the northern skyline!
  entities.push(
    createEntity({
      id: 'oca_hyrule_castle',
      name: 'ハイラル城 (Hyrule Castle)',
      tag: 'landmark',
      transform: { x: 14, y: 13.5, z: -58, rotationY: -0.18, width: 28, height: 28, depth: 16 },
      renderable: { type: 'box3d', color: '#f1f5f9', visualPreset: 'hyrule_castle_gate' },
      isStatic: true,
      isTrigger: true,
    })
  );

  // Lon Lon Ranch wooden fences lining the Hyrule Field King's Road (strictly outside river channel)
  for (const [id, x, z, w, d] of [
    ['oca_fence_1', 3.8, 2.8, 0.3, 6.2],
    ['oca_fence_2', 3.8, 10.5, 0.3, 6.2],
    ['oca_fence_3', -3.6, -14.2, 0.3, 7.6],
    ['oca_fence_4', 3.6, -12.6, 0.3, 4.2],
    ['oca_fence_5', 10.6, -15.4, 8.2, 0.3],
  ] as const) {
    entities.push(
      createEntity({
        id,
        name: 'Hyrule Wooden Fence',
        tag: 'decor',
        transform: { x, y: 0.65, z, width: w, height: 1.15, depth: d },
        renderable: { type: 'box3d', color: '#854d0e', roughness: 0.88 },
        isStatic: true,
      })
    );
  }

  // Zero-Z-Fighting Natural Rounded Stepping-Stone Trail through Kokiri Forest -> South Bridge!
  // Every stone sits cleanly at top y = 0.067 (above moss top 0.025 and ground top 0.00) with zero overlap!
  const steppingStones: ReadonlyArray<readonly [number, number, number, number, string]> = [
    [-14.4, 17.6, 1.5, 1.25, '#b8ad99'],
    [-13.2, 16.4, 1.45, 1.2, '#c4b9a4'],
    [-14.6, 15.6, 1.3, 1.15, '#a89d8a'],
    [-13.0, 14.8, 1.55, 1.3, '#b8ad99'],
    [-11.8, 13.8, 1.4, 1.2, '#9e9585'],
    [-13.2, 13.0, 1.5, 1.25, '#c4b9a4'],
    [-11.6, 12.1, 1.45, 1.25, '#b8ad99'],
    [-12.6, 11.0, 1.5, 1.2, '#a89d8a'],
    [-10.9, 10.4, 1.4, 1.25, '#c4b9a4'],
    [-10.0, 9.2, 1.55, 1.3, '#b8ad99'],
    [-11.3, 8.6, 1.35, 1.15, '#9e9585'],
    [-9.2, 7.8, 1.5, 1.25, '#c4b9a4'],
    [-8.0, 6.8, 1.45, 1.2, '#b8ad99'],
    [-7.0, 5.7, 1.55, 1.3, '#a89d8a'],
    [-5.8, 4.9, 1.45, 1.25, '#c4b9a4'],
    [-4.6, 3.9, 1.5, 1.25, '#b8ad99'],
    [-3.4, 3.0, 1.55, 1.25, '#9e9585'],
    [-2.2, 2.2, 1.45, 1.2, '#c4b9a4'],
    [-1.0, 1.6, 1.55, 1.3, '#b8ad99'],
    [0.1, 1.1, 1.65, 1.3, '#c4b9a4'],
    // Branch path to Kokiri Royal Chest
    [-15.6, 14.2, 1.35, 1.15, '#b8ad99'],
    [-16.8, 13.2, 1.4, 1.2, '#a89d8a'],
    [-17.8, 12.4, 1.35, 1.2, '#c4b9a4'],
    // Side stepping stones leading toward Saria's cottage porch
    [-10.4, 15.2, 1.35, 1.15, '#c4b9a4'],
    [-9.2, 15.5, 1.3, 1.1, '#a89d8a'],
  ];
  steppingStones.forEach(([sx, sz, sw, sd, scol], idx) => {
    entities.push(
      createEntity({
        id: `oca_step_stone_${idx + 1}`,
        name: `Kokiri Stepping Stone ${idx + 1}`,
        tag: 'decor',
        transform: { x: sx, y: 0.032, z: sz, width: sw, height: 0.07, depth: sd },
        renderable: { type: 'cylinder3d', color: scol, roughness: 0.88 },
        isStatic: true,
        isTrigger: true,
      })
    );
  });

  // Non-overlapping North King's Road & East Sanctum Road (strictly separate X/Z bounds, top y = 0.067)
  for (const [id, x, z, w, d] of [
    ['oca_road_north', 0.0, -15.0, 4.8, 12.0],
    ['oca_road_east', 10.6, -18.0, 16.0, 4.0],
  ] as const) {
    entities.push(
      createEntity({
        id,
        name: 'Hyrule Cobble Road',
        tag: 'decor',
        transform: { x, y: 0.032, z, width: w, height: 0.07, depth: d },
        renderable: { type: 'box3d', color: '#c4b89f', roughness: 0.88 },
        isStatic: true,
        isTrigger: true,
      })
    );
  }

  // ==================== RECESSED ZORA RIVER, STONE EMBANKMENTS & ARCHED STONE BRIDGE ====================
  // 1. Recessed Riverbed floor (top y = -1.10) spanning the 6.4m gap between South & North banks
  entities.push(
    createEntity({
      id: 'oca_river_bed',
      name: 'Zora Riverbed',
      tag: 'ground',
      transform: { x: 4, y: -1.35, z: -4.2, width: 164, height: 0.5, depth: 7.2 },
      renderable: { type: 'box3d', color: '#244552', roughness: 0.94 },
      isStatic: true,
    })
  );

  // 2. Stone Embankment Walls + Coping Curbs on South (z = -1.0) & North (z = -7.4) banks (split around bridge!)
  const bankSegments: ReadonlyArray<readonly [string, number, number]> = [
    ['w', -40.7, 74.6],
    ['e', 44.7, 82.6],
  ];
  for (const [side, bx, bw] of bankSegments) {
    entities.push(
      createEntity({
        id: `oca_bank_wall_s_${side}`,
        name: 'South Stone Embankment',
        tag: 'decor',
        transform: { x: bx, y: -0.55, z: -1.12, width: bw, height: 1.12, depth: 0.52 },
        renderable: { type: 'box3d', color: '#64748b', roughness: 0.84 },
        isStatic: true,
      }),
      createEntity({
        id: `oca_bank_curb_s_${side}`,
        name: 'South Stone Coping',
        tag: 'decor',
        transform: { x: bx, y: 0.14, z: -0.95, width: bw, height: 0.28, depth: 0.62 },
        renderable: { type: 'box3d', color: '#94a3b8', roughness: 0.78 },
        isStatic: true,
      }),
      createEntity({
        id: `oca_bank_wall_n_${side}`,
        name: 'North Stone Embankment',
        tag: 'decor',
        transform: { x: bx, y: -0.55, z: -7.28, width: bw, height: 1.12, depth: 0.52 },
        renderable: { type: 'box3d', color: '#64748b', roughness: 0.84 },
        isStatic: true,
      }),
      createEntity({
        id: `oca_bank_curb_n_${side}`,
        name: 'North Stone Coping',
        tag: 'decor',
        transform: { x: bx, y: 0.14, z: -7.45, width: bw, height: 0.28, depth: 0.62 },
        renderable: { type: 'box3d', color: '#94a3b8', roughness: 0.78 },
        isStatic: true,
      })
    );
  }

  // 3. Translucent Shimmering Water Surface (y = -0.32) + Bank Foam Strips
  entities.push(
    createEntity({
      id: 'oca_zora_river',
      name: 'Zora River',
      tag: 'water',
      transform: { x: 4, y: -0.32, z: -4.2, width: 162, height: 0.08, depth: 6.0 },
      renderable: {
        type: 'box3d',
        color: '#0ea5e9',
        emissive: '#0284c7',
        emissiveIntensity: 0.25,
        roughness: 0.12,
        opacity: 0.72,
      },
      isStatic: true,
      isTrigger: true,
    }),
    createEntity({
      id: 'oca_river_foam_s',
      name: 'River Foam South',
      tag: 'water',
      transform: { x: 4, y: -0.26, z: -1.46, width: 160, height: 0.03, depth: 0.32 },
      renderable: {
        type: 'box3d',
        color: '#e0f2fe',
        emissive: '#bae6fd',
        emissiveIntensity: 0.28,
        roughness: 0.2,
        opacity: 0.56,
      },
      isStatic: true,
      isTrigger: true,
    }),
    createEntity({
      id: 'oca_river_foam_n',
      name: 'River Foam North',
      tag: 'water',
      transform: { x: 4, y: -0.26, z: -6.94, width: 160, height: 0.03, depth: 0.32 },
      renderable: {
        type: 'box3d',
        color: '#e0f2fe',
        emissive: '#bae6fd',
        emissiveIntensity: 0.28,
        roughness: 0.2,
        opacity: 0.56,
      },
      isStatic: true,
      isTrigger: true,
    }),
    // 4. Elevated Arched Stone Bridge with step-up approaches, riverbed piers, parapets & lanterns
    createEntity({
      id: 'oca_bridge_deck',
      name: 'Hyrule Stone Bridge',
      tag: 'ground',
      transform: { x: 0, y: 0.22, z: -4.2, width: 6.8, height: 0.44, depth: 7.4 },
      renderable: { type: 'box3d', color: '#94a3b8', roughness: 0.78 },
      isStatic: true,
    }),
    createEntity({
      id: 'oca_bridge_ramp_s',
      name: 'Bridge Approach South',
      tag: 'ground',
      transform: { x: 0, y: 0.12, z: -0.15, width: 6.4, height: 0.24, depth: 1.3 },
      renderable: { type: 'box3d', color: '#9ca3af', roughness: 0.8 },
      isStatic: true,
    }),
    createEntity({
      id: 'oca_bridge_ramp_n',
      name: 'Bridge Approach North',
      tag: 'ground',
      transform: { x: 0, y: 0.12, z: -8.25, width: 6.4, height: 0.24, depth: 1.3 },
      renderable: { type: 'box3d', color: '#9ca3af', roughness: 0.8 },
      isStatic: true,
    }),
    createEntity({
      id: 'oca_bridge_pier_w',
      name: 'Bridge Stone Pier West',
      tag: 'decor',
      transform: { x: -2.6, y: -0.62, z: -4.2, width: 1.0, height: 1.24, depth: 6.0 },
      renderable: { type: 'box3d', color: '#475569', roughness: 0.86 },
      isStatic: true,
    }),
    createEntity({
      id: 'oca_bridge_pier_e',
      name: 'Bridge Stone Pier East',
      tag: 'decor',
      transform: { x: 2.6, y: -0.62, z: -4.2, width: 1.0, height: 1.24, depth: 6.0 },
      renderable: { type: 'box3d', color: '#475569', roughness: 0.86 },
      isStatic: true,
    }),
    createEntity({
      id: 'oca_bridge_rail_l',
      name: 'Bridge Parapet West',
      tag: 'decor',
      transform: { x: -3.15, y: 0.86, z: -4.2, width: 0.48, height: 0.86, depth: 8.6 },
      renderable: { type: 'box3d', color: '#cbd5e1', roughness: 0.74 },
      isStatic: true,
    }),
    createEntity({
      id: 'oca_bridge_rail_r',
      name: 'Bridge Parapet East',
      tag: 'decor',
      transform: { x: 3.15, y: 0.86, z: -4.2, width: 0.48, height: 0.86, depth: 8.6 },
      renderable: { type: 'box3d', color: '#cbd5e1', roughness: 0.74 },
      isStatic: true,
    })
  );

  // 4 Warm Amber Bridge Corner Lantern Posts
  for (const [idx, lx, lz] of [
    [1, -3.15, -0.15],
    [2, 3.15, -0.15],
    [3, -3.15, -8.25],
    [4, 3.15, -8.25],
  ] as const) {
    entities.push(
      createEntity({
        id: `oca_bridge_post_${idx}`,
        name: `Bridge Stone Pillar ${idx}`,
        tag: 'decor',
        transform: { x: lx, y: 0.9, z: lz, width: 0.72, height: 1.8, depth: 0.72 },
        renderable: { type: 'box3d', color: '#cbd5e1', roughness: 0.72 },
        isStatic: true,
      }),
      createEntity({
        id: `oca_bridge_lamp_${idx}`,
        name: `Bridge Lantern ${idx}`,
        tag: 'decor',
        transform: { x: lx, y: 1.98, z: lz, width: 0.42, height: 0.42, depth: 0.42 },
        renderable: {
          type: 'sphere3d',
          color: '#fef08a',
          emissive: '#f59e0b',
          emissiveIntensity: 1.6,
          roughness: 0.2,
        },
        isStatic: true,
        isTrigger: true,
      })
    );
  }

  // ==================== 2. TEMPLE OF TIME & MASTER SWORD SANCTUARY (NORTH) ====================
  entities.push(
    createEntity({
      id: 'oca_temple_plaza',
      name: 'Temple of Time Plaza',
      tag: 'ground',
      transform: { x: 0, y: 0.15, z: -31, width: 22, height: 0.35, depth: 20 },
      renderable: { type: 'box3d', color: '#e2e8f0', roughness: 0.7 },
      isStatic: true,
    }),
    createEntity({
      id: 'oca_temple_of_time',
      name: '時の神殿 (Temple of Time)',
      tag: 'landmark',
      transform: { x: 0, y: 7.0, z: -35, width: 15.0, height: 14.0, depth: 12.6 },
      renderable: {
        type: 'box3d',
        color: '#f1f5f9',
        visualPreset: 'temple_of_time',
      },
      isStatic: true,
      isTrigger: true,
    }),
    // Glowing Door of Time blocking the Pedestal until Song of Time is played!
    createEntity({
      id: 'oca_door_of_time',
      name: '時の扉 (Door of Time)',
      tag: 'door',
      transform: { x: 0, y: 3.2, z: -29.2, width: 5.8, height: 6.0, depth: 0.85 },
      renderable: {
        type: 'box3d',
        color: '#1e3a8a',
        emissive: '#38bdf8',
        emissiveIntensity: 0.9,
        roughness: 0.28,
        metalness: 0.55,
      },
      isStatic: true,
    }),
    // Master Sword embedded in the Pedestal of Time inside the Sanctuary!
    createEntity({
      id: 'oca_master_pedestal',
      name: 'マスターソード＆時の台座',
      tag: 'pedestal',
      transform: { x: 0, y: 1.65, z: -36.5, width: 2.6, height: 2.8, depth: 2.6 },
      renderable: {
        type: 'box3d',
        color: '#cbd5e1',
        visualPreset: 'master_sword_pedestal',
      },
      isStatic: true,
      isTrigger: true,
    }),
    // Sacred Aura Pillar behind the Master Sword (ignites once the Door of Time opens)
    createEntity({
      id: 'oca_master_aura',
      name: '聖剣のオーラ柱',
      tag: 'vfx',
      transform: { x: 0, y: 3.1, z: -36.5, width: 3.8, height: 6.2, depth: 3.8 },
      renderable: {
        type: 'box3d',
        color: '#38bdf8',
        visualPreset: 'aura_pillar',
        visualAccent: '#fde047',
        visible: false,
      },
      isStatic: true,
      isTrigger: true,
    }),
    // Dynamic 3D Quest Beacon tracking the active Switch 2 「時の軌跡」 destination!
    createEntity({
      id: 'oca_objective_beacon',
      name: '時の軌跡 光柱マーカー',
      tag: 'vfx',
      transform: { x: -10.5, y: 7.5, z: 12.0, width: 2.4, height: 15.0, depth: 2.4 },
      renderable: {
        type: 'box3d',
        color: '#fde047',
        visualPreset: 'story_beacon',
        visualAccent: '#ffffff',
      },
      isStatic: true,
      isTrigger: true,
    })
  );

  // Sacred blue-flame torches flanking the Temple entrance & Boss Sanctum
  for (const [id, x, z, em] of [
    ['oca_torch_t1', -5.2, -26.5, '#38bdf8'],
    ['oca_torch_t2', 5.2, -26.5, '#38bdf8'],
    ['oca_torch_b1', 21.5, -13.5, '#f97316'],
    ['oca_torch_b2', 38.5, -13.5, '#f97316'],
    ['oca_torch_b3', 21.5, -27.5, '#f97316'],
    ['oca_torch_b4', 38.5, -27.5, '#f97316'],
  ] as const) {
    entities.push(
      createEntity({
        id,
        name: '神殿の燭台',
        tag: 'torch',
        transform: { x, y: 1.15, z, width: 1.05, height: 2.3, depth: 1.05 },
        renderable: {
          type: 'box3d',
          color: '#64748b',
          emissive: em,
          visualPreset: 'sacred_torch',
        },
        isStatic: true,
        isTrigger: true,
      })
    );
  }

  // ==================== 3. BOSS SANCTUM / 万魔殿 (NORTH-EAST ANCIENT RUINS, CLEAR OF RIVER) ====================
  entities.push(
    createEntity({
      id: 'oca_boss_floor',
      name: '封印の聖域・万魔殿',
      tag: 'ground',
      transform: { x: 30, y: 0.12, z: -20.5, width: 23, height: 0.3, depth: 23 },
      renderable: { type: 'cylinder3d', color: '#475569', roughness: 0.82 },
      isStatic: true,
    })
  );

  // Ancient stone pillars encircling the Boss Sanctum
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.35;
    const px = 30 + Math.cos(a) * 11.0;
    const pz = -20.5 + Math.sin(a) * 11.0;
    if (Math.abs(px - 19) < 3.6 && Math.abs(pz + 18.5) < 4.0) continue; // keep entrance open
    entities.push(
      createEntity({
        id: `oca_ruin_col_${i}`,
        name: `Ancient Sanctum Pillar ${i + 1}`,
        tag: 'decor',
        transform: { x: px, y: 2.6, z: pz, width: 1.35, height: 5.2, depth: 1.35 },
        renderable: { type: 'cylinder3d', color: '#64748b', roughness: 0.85 },
        isStatic: true,
      })
    );
  }

  // Boss: 甲殻魔獣ゴーマ
  entities.push(
    createEntity({
      id: 'oca_boss_gohma',
      name: '甲殻魔獣 ゴーマ',
      tag: 'boss',
      transform: { x: 30, y: 1.5, z: -20.5, width: 4.5, height: 3.1, depth: 4.4 },
      renderable: {
        type: 'box3d',
        color: '#312e81',
        visualPreset: 'gohma_boss',
      },
      isStatic: true,
    }),
    // Boss Dark Energy Orb projectile
    createEntity({
      id: 'oca_boss_orb',
      name: 'Gohma Dark Orb',
      tag: 'projectile',
      transform: { x: 30, y: 1.4, z: -20.5, width: 0.85, height: 0.85, depth: 0.85 },
      renderable: {
        type: 'sphere3d',
        color: '#a855f7',
        emissive: '#ef4444',
        emissiveIntensity: 1.8,
        visible: false,
      },
      isStatic: true,
      isTrigger: true,
    }),
    // Heart Container reward (appears on boss defeat)
    createEntity({
      id: 'oca_heart_container',
      name: 'ハートの器',
      tag: 'reward',
      transform: { x: 30, y: 1.4, z: -20.5, width: 1.35, height: 1.35, depth: 0.7 },
      renderable: {
        type: 'box3d',
        color: '#ef4444',
        visualPreset: 'heart_container',
        visible: false,
      },
      isStatic: true,
      isTrigger: true,
    })
  );

  // ==================== 4. KOKIRI TREASURE CHEST, CUTTABLE GRASS, GOSSIP STONES, POTS & RUPEES ====================
  entities.push(
    createEntity({
      id: 'oca_chest_bow',
      name: '王家の宝箱（妖精の弓）',
      tag: 'chest',
      transform: { x: -18.5, y: 0.65, z: 11.5, rotationY: 0.45, width: 1.75, height: 1.3, depth: 1.2 },
      renderable: {
        type: 'box3d',
        color: '#7c2d12',
        emissive: '#facc15',
        emissiveIntensity: 0.42,
        visualPreset: 'ocarina_chest',
      },
      isStatic: true,
    })
  );

  // 3 Iconic Sheikah Gossip Stones (strike with sword for chimes & Hyrule secrets!)
  for (const [id, x, y, z, rotY] of [
    ['oca_gossip_1', -9.8, 0.92, 12.2, -0.55],
    ['oca_gossip_2', -7.5, 1.05, -24.5, 0.35],
    ['oca_gossip_3', 16.5, 0.92, -23.0, -0.45],
  ] as const) {
    entities.push(
      createEntity({
        id,
        name: 'シーカーストーン',
        tag: 'gossip',
        transform: { x, y, z, rotationY: rotY, width: 1.3, height: 1.9, depth: 1.15 },
        renderable: { type: 'box3d', color: '#94a3b8', visualPreset: 'gossip_stone' },
        isStatic: true,
      })
    );
  }

  // 22 Cuttable Emerald Grass Tufts across Kokiri Village & Hyrule Field (slice with E or roll C!)
  const grassCoords: ReadonlyArray<readonly [number, number]> = [
    [-16.2, 12.8], [-15.0, 12.2], [-17.4, 14.8], [-10.8, 17.0], [-9.6, 16.4],
    [-16.8, 8.2], [-15.5, 7.6], [-13.2, 6.2], [-8.4, 9.5], [-7.2, 8.8],
    [-6.5, 1.8], [-5.2, 1.4], [5.4, 5.2], [6.8, 6.0], [8.0, 4.6],
    [-6.5, -10.5], [-5.4, -11.4], [6.2, -10.2], [7.4, -11.2],
    [10.2, -14.2], [11.5, -13.4], [-9.2, -21.0],
  ];
  grassCoords.forEach(([gx, gz], idx) => {
    entities.push(
      createEntity({
        id: `oca_grass_${idx + 1}`,
        name: `ハイラルの草むら ${idx + 1}`,
        tag: 'grass',
        transform: { x: gx, y: 0.44, z: gz, width: 1.2, height: 0.9, depth: 1.2 },
        renderable: { type: 'box3d', color: '#16a34a', visualPreset: 'grass_tuft' },
        isStatic: true,
        isTrigger: true,
      })
    );
  });

  // Smashable Ceramic Pots in Kokiri Forest & Temple plaza
  for (const [id, x, z] of [
    ['oca_pot_1', -18.5, 13.5],
    ['oca_pot_2', -17.3, 13.8],
    ['oca_pot_3', -12.0, 21.0],
    ['oca_pot_4', -6.8, -23.0],
    ['oca_pot_5', 6.8, -23.0],
  ] as const) {
    entities.push(
      createEntity({
        id,
        name: 'ツボ',
        tag: 'pot',
        transform: { x, y: 0.52, z, width: 0.92, height: 1.04, depth: 0.92 },
        renderable: { type: 'box3d', color: '#b45309', visualPreset: 'ceramic_pot' },
        isStatic: true,
      })
    );
  }

  // Faceted Rupees (Green=1, Blue=5, Red=20)
  for (const [id, x, y, z, color, value] of [
    ['oca_rupee_1', -12.2, 1.0, 12.6, '#22c55e', 1],
    ['oca_rupee_2', -9.4, 1.0, 8.2, '#22c55e', 1],
    ['oca_rupee_3', -3.8, 1.0, 3.2, '#22c55e', 1],
    ['oca_rupee_4', 0.0, 1.25, -4.2, '#3b82f6', 5],
    ['oca_rupee_5', 6.0, 1.0, 8.0, '#3b82f6', 5],
    ['oca_rupee_6', -8.0, 1.0, -14.0, '#ef4444', 20],
    ['oca_rupee_7', 12.0, 1.0, -18.0, '#3b82f6', 5],
  ] as const) {
    entities.push(
      createEntity({
        id,
        name: `ルピー (${value})`,
        tag: 'rupee',
        transform: { x, y, z, width: 0.7, height: 1.05, depth: 0.5 },
        renderable: { type: 'box3d', color, visualPreset: 'hyrule_rupee' },
        isStatic: true,
        isTrigger: true,
        meta: { value },
      })
    );
  }

  // Hidden Night-Only Golden Rupees (Revealed by playing Sun's Song!)
  for (const [id, x, z] of [
    ['oca_night_rupee_1', 10, 12],
    ['oca_night_rupee_2', -12, -18],
  ] as const) {
    entities.push(
      createEntity({
        id,
        name: '夜の黄金ルピー (50)',
        tag: 'night_rupee',
        transform: { x, y: 1.25, z, width: 0.9, height: 1.35, depth: 0.65 },
        renderable: {
          type: 'box3d',
          color: '#facc15',
          emissive: '#eab308',
          emissiveIntensity: 0.8,
          visualPreset: 'hyrule_rupee',
          visible: false,
        },
        isStatic: true,
        isTrigger: true,
        meta: { value: 50 },
      })
    );
  }

  // Cute 3-Head-Tall Forest Goblin / Deku Monsters patrolling Hyrule Field!
  for (const [id, name, x, z] of [
    ['oca_enemy_1', '森のデクゴブリン', 8.5, 5.5],
    ['oca_enemy_2', 'モリブリン斥候', -7.5, -14.5],
    ['oca_enemy_3', '聖域の番兵ゴブリン', 11.5, -15.5],
  ] as const) {
    entities.push(
      createEntity({
        id,
        name,
        tag: 'enemy',
        transform: { x, y: 0.72, z, width: 0.92, height: 1.38, depth: 0.92 },
        renderable: {
          type: 'character3d',
          color: '#4d7c0f',
          character: {
            presetId: 'deku_goblin',
            proportions: 'chibi',
            skinColor: '#4d7c0f',
            shirtColor: '#7c2d12',
            pantsColor: '#365314',
            shoeColor: '#3b1f0b',
            accentColor: '#65a30d',
            hairColor: '#166534',
            eyeColor: '#f59e0b',
            faceStyle: 'angry',
            hatStyle: 'ears',
            accessory: 'royal_scarf',
            headScale: 1.1,
            bodyWidth: 1.06,
            limbLength: 0.92,
          },
        },
        isStatic: true,
        meta: { hp: 36 },
      })
    );
  }

  // ==================== 5. NATURAL HYRULE PERIMETER (TREES & MOUNTAINS, CLEAR OF RIVER) ====================
  const treeCoords: ReadonlyArray<readonly [number, number, number]> = [
    [-25, 22, 7.8], [-27, 15, 7.0], [-22, 11, 7.2], [-18, 25, 8.2], [-10, 24, 6.8],
    [-4, 21, 7.2], [-25, 2.5, 7.6], [-24, -12, 8.2], [-18, -24, 7.4], [-13, -34, 8.5],
    [13, -34, 8.5], [18, -28, 7.2], [22, 16, 7.8], [16, 22, 6.8], [28, 8, 7.5],
    [46, 5, 8.0], [44, -22, 7.6], [34, -34, 8.0], [-16, 21, 6.8], [-7, 9, 6.6],
  ];
  treeCoords.forEach(([x, z, h], idx) => {
    entities.push(
      createEntity({
        id: `oca_pine_${idx + 1}`,
        name: `Kokiri Pine ${idx + 1}`,
        tag: 'nature',
        transform: { x, y: h * 0.5, z, width: h * 0.52, height: h, depth: h * 0.52 },
        renderable: { type: 'box3d', color: '#15803d', visualPreset: 'stylized_pine' },
        isStatic: true,
        isTrigger: true,
      })
    );
  });

  // Distant Hyrule Mountain Peaks (Death Mountain silhouette in North-East!)
  const mountains: ReadonlyArray<readonly [number, number, number, number, string]> = [
    [28, -58, 28, 34, '#6b4f3a'], // Death Mountain!
    [-34, -54, 24, 24, '#4b5563'],
    [-58, -28, 22, 20, '#4b5563'],
    [58, -36, 24, 22, '#57534e'],
    [10, 46, 26, 18, '#3f6212'],
  ];
  mountains.forEach(([x, z, w, h, color], idx) => {
    entities.push(
      createEntity({
        id: `oca_mountain_${idx + 1}`,
        name: idx === 0 ? 'Death Mountain Peak' : `Hyrule Mountain ${idx + 1}`,
        tag: 'nature',
        transform: { x, y: h * 0.45, z, width: w, height: h, depth: w },
        renderable: { type: 'box3d', color, visualPreset: 'coastal_cliff' },
        isStatic: true,
        isTrigger: true,
      })
    );
  });

  // ==================== 6. CUTE 3-HEAD-TALL HERO OF TIME, NAVI FAIRY & 3D Z-TARGET RETICLE ====================
  entities.push(
    createEntity({
      id: 'oca_hero',
      name: '時の勇者 (Hero of Time)',
      tag: 'player',
      transform: {
        x: -14,
        y: 0.9,
        z: 16.5,
        rotationY: 2.58,
        width: 0.88,
        height: 1.52,
        depth: 0.88,
      },
      renderable: {
        type: 'character3d',
        color: '#2d6a2e',
        character: {
          presetId: 'time_hero',
          proportions: 'chibi',
          skinColor: '#fde2c4',
          shirtColor: '#2d6a2e',
          pantsColor: '#f5f0e1',
          shoeColor: '#5c3317',
          accentColor: '#facc15',
          hairColor: '#eab308',
          eyeColor: '#1d4ed8',
          faceStyle: 'cute',
          hatStyle: 'hero_cap',
          accessory: 'sword_shield',
          headScale: 1.05,
          bodyWidth: 1.0,
          limbLength: 0.96,
        },
      },
      gravityScale: 1,
      isStatic: false,
      components: {
        script: {
          language: 'python',
          code: OCARINA_HERO_SCRIPT,
          enabled: true,
        },
      },
    }),
    // Companion Fairy Navi
    createEntity({
      id: 'oca_navi',
      name: '導きの妖精 ナビィ',
      tag: 'companion',
      transform: { x: -13.1, y: 2.0, z: 16.2, width: 0.65, height: 0.65, depth: 0.65 },
      renderable: {
        type: 'box3d',
        color: '#e0f2fe',
        emissive: '#38bdf8',
        visualPreset: 'navi_fairy',
      },
      isStatic: true,
      isTrigger: true,
    }),
    // Live 3D Z-Target Crimson-Gold Lock-On Reticle (activates when pressing Tab/Q!)
    createEntity({
      id: 'oca_lock_reticle',
      name: 'Z注目ロックオンマーカー',
      tag: 'vfx',
      transform: { x: 0, y: -10, z: 0, width: 2.1, height: 2.4, depth: 2.1 },
      renderable: {
        type: 'box3d',
        color: '#ef4444',
        emissive: '#ef4444',
        visualPreset: 'z_target_reticle',
        visible: false,
        castShadow: false,
        receiveShadow: false,
      },
      isStatic: true,
      isTrigger: true,
    }),
    // Fairy Bow Arrow Projectile
    createEntity({
      id: 'oca_arrow',
      name: 'Fairy Arrow',
      tag: 'projectile',
      transform: { x: 0, y: -10, z: 0, width: 0.18, height: 0.18, depth: 1.25 },
      renderable: {
        type: 'box3d',
        color: '#fef08a',
        emissive: '#facc15',
        emissiveIntensity: 1.6,
        visible: false,
      },
      isStatic: true,
      isTrigger: true,
    }),
    // Sword Slash Crescent Arc VFX (Phase 1 shared VFX preset)
    createEntity({
      id: 'oca_slash_fx',
      name: 'Sword Slash Arc',
      tag: 'vfx',
      transform: { x: 0, y: -10, z: 0, width: 3.4, height: 0.35, depth: 3.2 },
      renderable: {
        type: 'box3d',
        color: '#fef08a',
        emissive: '#facc15',
        emissiveIntensity: 1.9,
        visualPreset: 'slash_arc',
        visualAccent: '#ffffff',
        visible: false,
      },
      isStatic: true,
      isTrigger: true,
    })
  );

  return {
    version: 2,
    environment: {
      ...DEFAULT_ENVIRONMENT,
      backgroundColor: '#9ed3c5',
      skyPreset: 'day',
      bgmPreset: 'hyrule_field',
      fogEnabled: true,
      fogColor: '#cfe4d3',
      fogNear: 36,
      fogFar: 155,
      ambientIntensity: 0.92,
    },
    entities: entities.map(serializeEntity),
    variables: {
      oca_hearts: '❤️❤️❤️❤️❤️',
      rupees: 0,
      oca_weapon: '🗡️ コキリの剣',
      oca_time: '☀️ 昼 (木漏れ日の森)',
      oca_trail: '🧭 時の軌跡：コキリの森の「王家の宝箱」を開けて「妖精の弓」を入手しよう！',
      oca_controls: '🟢E 剣/草刈り/調べる  🔵F 弓  🟡O オカリナ  🛡️Shift 盾  🎯Tab 注目  🧚N ナビィ',
      oca_tip: '🧚 ナビィ『おはよう！デクの樹サマの森へようこそ！草を刈ったり宝箱を開けて北の時の神殿へ進もう！』',
      boss_hp: 100,
    },
    uiWidgets: [
      {
        id: 'oca_ui_hearts',
        type: 'label',
        label: 'LIFE',
        x: 2,
        y: 3,
        color: 'rgba(15, 23, 42, 0.78)',
        textColor: '#f87171',
        bindVariable: 'oca_hearts',
      },
      {
        id: 'oca_ui_rupees',
        type: 'label',
        label: '💎 ルピー',
        x: 2,
        y: 10,
        color: 'rgba(6, 78, 59, 0.84)',
        textColor: '#4ade80',
        bindVariable: 'rupees',
      },
      {
        id: 'oca_ui_weapon',
        type: 'label',
        label: '装備',
        x: 2,
        y: 17,
        color: 'rgba(30, 58, 138, 0.82)',
        textColor: '#e0f2fe',
        bindVariable: 'oca_weapon',
      },
      {
        id: 'oca_ui_time',
        type: 'label',
        label: '時刻',
        x: 2,
        y: 24,
        color: 'rgba(15, 23, 42, 0.78)',
        textColor: '#fde68a',
        bindVariable: 'oca_time',
      },
      {
        id: 'oca_ui_trail',
        type: 'label',
        label: '',
        x: 24,
        y: 3,
        color: 'rgba(124, 45, 18, 0.9)',
        textColor: '#fef3c7',
        bindVariable: 'oca_trail',
      },
      {
        id: 'oca_ui_boss_bar',
        type: 'bar',
        label: '🕷️ 甲殻魔獣 ゴーマ HP',
        x: 34,
        y: 78,
        color: '#dc2626',
        textColor: '#f8fafc',
        bindVariable: 'boss_hp',
        maxValue: 100,
        currentValue: 100,
      },
      {
        id: 'oca_ui_controls',
        type: 'label',
        label: '',
        x: 15,
        y: 85,
        color: 'rgba(6, 78, 59, 0.86)',
        textColor: '#fef08a',
        bindVariable: 'oca_controls',
      },
      {
        id: 'oca_ui_tip',
        type: 'label',
        label: '',
        x: 15,
        y: 92,
        color: 'rgba(15, 23, 42, 0.9)',
        textColor: '#e0f2fe',
        bindVariable: 'oca_tip',
      },
      {
        id: 'oca_ui_radar',
        type: 'minimap',
        label: 'ハイラル地図',
        x: 80,
        y: 4,
        color: 'rgba(6, 78, 59, 0.84)',
        textColor: '#fde68a',
        minimapMode: 'radar',
        radarRange: 58,
        playerTag: 'player',
        markerTag: 'boss',
        landmarkTag: 'pedestal',
      },
    ],
  };
}
