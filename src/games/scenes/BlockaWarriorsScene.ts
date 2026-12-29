import {
  DEFAULT_ENVIRONMENT,
  type Entity,
  type SceneJSON,
  createEntity,
  createUIWidget,
  normalizeCharacterAppearance,
  sampleTerrainHeight,
  serializeEntity,
} from '../../engine';

/**
 * Blocka Warriors（ゼルダ無双風 3D 一騎当千アクション）
 *
 * - 160m×160m の高精細ハイラル戦場（terrain3d 地形＋岩＋草木＋小さい家＋川＆石橋＋砦）
 * - 3頭身（chibi）勇者・味方兵・大量の敵雑魚兵（初期36体＋増援ウェーブで100体以上撃破可能）・敵武将＆魔王将軍
 * - 1対多の群戦アクション：通常4段コンボ（J/E/Z）＋強攻撃/チャージ攻撃（K/F/X）で周囲の敵を一気に吹き飛ばし
 * - 無双乱舞（Q/R）：撃破で溜まる無双ゲージ100%で発動する黄金衝撃波
 * - ゼルダ無双風 ウィークポイント（WP）＆スマッシュ：敵将の強攻撃直後に露出する WP を削り切って特大ダメージ
 * - 拠点制圧＆戦局変化：西/東の砦を制圧して士気上昇＆敵本陣開門、味方本陣 HP が 0 で敗北
 * - 戦況ライブ演出：ミニマップ・KO カウント・コンボ・戦況ログ・増援イベント
 */
export const WARRIORS_HERO_SCRIPT = `
import math

def _wrap_angle(a):
    while a > math.pi:
        a -= math.pi * 2.0
    while a < -math.pi:
        a += math.pi * 2.0
    return a

def _damp_alpha(rate, dt):
    return 1.0 - math.exp(-rate * max(0.0, dt))

def _ground_y(ctx, x, z):
    h = ctx.get_terrain_height(x, z)
    return h if h is not None else 0.0

def _set_log(ctx, state, msg, hold=3.2):
    state.log_text = msg
    state.log_timer = hold
    ctx.set_variable("battle_log", msg)
    ctx.set_hud({"message": msg})

def _play_slash_sfx(ctx, combo, strong=False):
    if strong:
        ctx.sound.play_tone(240.0 + combo * 55.0, 95.0, 0.22, "sawtooth", 0.24)
        ctx.sound.play_tone(640.0, 220.0, 0.16, "triangle", 0.16)
    else:
        ctx.sound.play_tone(420.0 + combo * 75.0, 145.0, 0.12, "sawtooth", 0.16)

def _play_musou_sfx(ctx):
    freqs = [392.0, 523.25, 659.25, 783.99, 1046.5]
    for i, f in enumerate(freqs):
        ctx.sound.play_tone(f, f * 1.06, 0.28, "triangle", 0.22, i * 0.06)
    ctx.sound.play_tone(180.0, 62.0, 0.45, "sawtooth", 0.26, 0.1)

def _play_wps_sfx(ctx):
    ctx.sound.play_tone(523.25, 1046.5, 0.18, "triangle", 0.25, 0.0)
    ctx.sound.play_tone(659.25, 1318.5, 0.24, "sine", 0.24, 0.12)
    ctx.sound.play_tone(140.0, 48.0, 0.36, "sawtooth", 0.26, 0.14)

def _play_keep_capture_sfx(ctx):
    notes = [523.25, 659.25, 783.99, 1046.5]
    for i, f in enumerate(notes):
        ctx.sound.play_tone(f, f, 0.18, "triangle", 0.22, i * 0.1)

def _add_score(ctx, state, pts):
    state.score = getattr(state, "score", 0) + pts
    ctx.set_hud({"score": state.score})

def _spawn_burst(ctx, x, y, z, color, count=14, speed=6.5, size=0.35):
    ctx.particles.emit({
        "x": x,
        "y": y,
        "z": z,
        "color": color,
        "count": count,
        "speedMax": speed,
        "spreadZ": max(1.0, size * 5.0),
    })

def _respawn_minion(ctx, ent, home_x, home_z, spread=6.0):
    angle = (abs(hash(ent.id)) % 360) * math.pi / 180.0
    dist = 2.0 + ((abs(hash(ent.id)) // 7) % 5) * (spread / 5.0)
    nx = home_x + math.cos(angle) * dist
    nz = home_z + math.sin(angle) * dist
    ny = _ground_y(ctx, nx, nz) + ent.transform.height * 0.5
    ent.transform.x = nx
    ent.transform.y = ny
    ent.transform.z = nz
    ent.vx = 0.0
    ent.vy = 0.0
    ent.vz = 0.0
    ent.renderable.visible = True

def on_start(self, ctx, state):
    state.yaw = math.pi
    state.cam_yaw = math.pi
    state.hp = 100.0
    state.max_hp = 100.0
    state.musou = 35.0
    state.ally_base_hp = 100.0
    state.ko = 0
    state.score = 0
    state.combo = 0
    state.combo_timer = 0.0
    state.max_combo = 0
    state.elapsed = 0.0
    state.weapon_tier = 1
    state.ach_ko_30 = False
    state.ach_musou = False
    state.ach_first_keep = False
    state.attack_step = 0
    state.attack_cd = 0.0
    state.attack_window = 0.0
    state.dash_cd = 0.0
    state.invuln_timer = 0.0
    state.musou_timer = 0.0
    state.slash_timer = 0.0
    state.lock_target_id = None
    state.log_text = "⚔️ ハイラル平原の戦いが始まった！東西の砦を制圧し魔王将軍を倒せ！"
    state.log_timer = 5.0
    state.wave_timer = 7.0
    state.base_alert_cd = 0.0
    state.boss_unlocked = False
    state.victory = False
    state.defeat = False

    # 拠点管理 (west, east)
    state.keeps = {
        "west": {"name": "西の砦", "x": -34.0, "z": 4.0, "captured": False, "kills": 0, "need": 6, "officer_id": "warriors_cap_west", "flag_id": "warriors_flag_west"},
        "east": {"name": "東の砦", "x": 34.0, "z": -4.0, "captured": False, "kills": 0, "need": 6, "officer_id": "warriors_cap_east", "flag_id": "warriors_flag_east"},
    }

    # 雑魚兵ステート (id -> dict)
    state.minions = {}
    for ent in ctx.scene.find_by_tag("enemy"):
        if ent.id.startswith("warriors_mob_"):
            zone = "front"
            if ent.transform.x < -16.0:
                zone = "west"
            elif ent.transform.x > 16.0:
                zone = "east"
            elif ent.transform.z < -26.0:
                zone = "north"
            state.minions[ent.id] = {
                "hp": 30.0,
                "alive": True,
                "respawn": 0.0,
                "zone": zone,
                "stun": 0.0,
                "atk_cd": 1.2 + (abs(hash(ent.id)) % 10) * 0.15,
                "raider": (zone == "front" and (abs(hash(ent.id)) % 3 == 0)),
            }

    # 武将 / ボスステート
    state.officers = {
        "warriors_cap_west": {
            "name": "西砦の暗黒騎士",
            "keep": "west",
            "hp": 220.0,
            "max_hp": 220.0,
            "alive": True,
            "phase": "chase",
            "timer": 2.2,
            "wp": 0.0,
            "wp_max": 60.0,
            "stun": 0.0,
            "is_boss": False,
        },
        "warriors_cap_east": {
            "name": "東砦の紅蓮魔将",
            "keep": "east",
            "hp": 220.0,
            "max_hp": 220.0,
            "alive": True,
            "phase": "chase",
            "timer": 2.5,
            "wp": 0.0,
            "wp_max": 60.0,
            "stun": 0.0,
            "is_boss": False,
        },
        "warriors_boss": {
            "name": "魔王将軍ガノンドラグ",
            "keep": "north",
            "hp": 460.0,
            "max_hp": 460.0,
            "alive": True,
            "phase": "sealed",
            "timer": 2.4,
            "wp": 0.0,
            "wp_max": 100.0,
            "stun": 0.0,
            "is_boss": True,
        },
    }

    ctx.set_variable("clarity_game_id", "blocka-warriors")
    ctx.set_variable("hero_hp", 100)
    ctx.set_variable("musou_gauge", 35)
    ctx.set_variable("ally_base_hp", 100)
    ctx.set_variable("ko_count", "0 KO")
    ctx.set_variable("combo_hud", "0 HIT")
    ctx.set_variable("keeps_hud", "🚩 制圧 0/2 砦 | 士気 50%")
    ctx.set_variable("boss_hp", 100)
    ctx.set_variable("boss_wp_hud", "⚔️ 西・東の砦を制圧せよ")
    ctx.set_variable("battle_log", state.log_text)
    ctx.set_hud({"phase": "playing", "score": 0, "message": state.log_text})
    ctx.show_dialogue([
        {"speaker": "ハイラル姫", "text": "王都に魔軍が迫っています！東西の砦を制圧し、敵本陣の結界を解いてください！", "portrait": "👑", "accentColor": "#facc15", "mood": "determined", "duration": 4.2},
        {"speaker": "近衛隊長", "text": "勇者よ！J/Kでコンボを叩き込み、ゲージが溜まったらQで無双乱舞を放て！", "portrait": "🛡️", "accentColor": "#38bdf8", "mood": "neutral", "duration": 3.8},
    ], mode="comms", dialogue_id="war_act1_intro")

def _capture_keep(ctx, state, keep_key):
    kp = state.keeps[keep_key]
    if kp["captured"]:
        return
    kp["captured"] = True
    flag = ctx.scene.get(kp["flag_id"])
    if flag is not None:
        flag.renderable.color = "#2563eb"
        flag.renderable.emissive = "#38bdf8"
        flag.renderable.emissiveIntensity = 0.65
    beacon = ctx.scene.get(f"warriors_beacon_{keep_key}")
    if beacon is not None:
        beacon.renderable.color = "#38bdf8"
        beacon.renderable.visualAccent = "#bae6fd"
    _play_keep_capture_sfx(ctx)
    _spawn_burst(ctx, kp["x"], _ground_y(ctx, kp["x"], kp["z"]) + 2.2, kp["z"], "#38bdf8", 24, 9.0, 0.5)
    _add_score(ctx, state, 500)
    captured_n = sum(1 for k in state.keeps.values() if k["captured"])
    morale = 50 + captured_n * 25
    ctx.set_variable("keeps_hud", f"🚩 制圧 {captured_n}/2 砦 | 士気 {morale}%")
    _set_log(ctx, state, f"🚩 {kp['name']}を制圧！味方の士気が {morale}% に上昇！", 4.0)

    if not state.ach_first_keep:
        state.ach_first_keep = True
        ctx.unlock_achievement({
            "id": "warriors_first_keep",
            "title": "拠点制圧",
            "description": f"{kp['name']}を初めて奪還した",
            "icon": "🚩",
        }, "blocka-warriors")

    if captured_n == 1:
        ctx.show_dialogue([
            {"speaker": "ハイラル姫", "text": f"{kp['name']}の奪還に成功！味方の士気が上がっています。もう1つの砦へ向かって！", "portrait": "👑", "accentColor": "#38bdf8", "mood": "happy", "duration": 4.0},
        ], mode="comms", dialogue_id="war_act2_half")

    # 2砦制圧で魔王将軍の封印解除
    if captured_n >= 2 and not state.boss_unlocked:
        state.boss_unlocked = True
        boss_info = state.officers["warriors_boss"]
        boss_info["phase"] = "chase"
        boss_info["timer"] = 2.0
        seal = ctx.scene.get("warriors_boss_seal")
        if seal is not None:
            seal.renderable.visible = False
            seal.transform.y = -40.0
        boss_beacon = ctx.scene.get("warriors_beacon_boss")
        if boss_beacon is not None:
            boss_beacon.renderable.visible = True
        ctx.scene.set_environment({
            "skyPreset": "sunset",
            "backgroundColor": "#451a03",
            "fogEnabled": True,
            "fogColor": "#7c2d12",
            "fogNear": 48,
            "fogFar": 175,
            "ambientIntensity": 0.78,
        })
        ctx.shake_camera(0.42, 0.35)
        _set_log(ctx, state, "🔥 敵本陣の門が開いた！北から魔王将軍ガノンドラグが出陣！", 5.0)
        ctx.show_dialogue([
            {"speaker": "魔王将軍ガノンドラグ", "text": "小賢しい勇者め…この黄昏の空を貴様の終焉にしてやろう！北の本陣へ来い！", "portrait": "👹", "accentColor": "#ef4444", "side": "right", "mood": "angry", "duration": 4.6},
        ], mode="comms", dialogue_id="war_act2_boss_unsealed")

def _damage_minion(ctx, state, ent, dmg, kb_x, kb_z, kb_up, hero):
    m = state.minions.get(ent.id)
    if m is None or not m["alive"]:
        return
    m["hp"] -= dmg
    m["stun"] = 0.45
    ent.vx = kb_x
    ent.vy = kb_up
    ent.vz = kb_z
    state.combo += 1
    state.combo_timer = 3.5
    if state.combo > state.max_combo:
        state.max_combo = state.combo

    if m["hp"] <= 0.0:
        m["alive"] = False
        m["respawn"] = 5.5
        ent.renderable.visible = False
        ent.transform.y = -35.0
        state.ko += 1
        state.musou = min(100.0, state.musou + 4.5 + (0.6 if state.weapon_tier >= 2 else 0.0))
        _add_score(ctx, state, 25 + (10 if state.combo >= 10 else 0))
        # 武器覚醒マイルストーン（やりこみ強化 — 戦況ログを上書きせずライブ通信＆実績で通知）
        if state.ko == 20 and state.weapon_tier < 2:
            state.weapon_tier = 2
            ctx.show_dialogue([
                {"speaker": "近衛隊長", "text": "見事だ！武器が覚醒し Lv2 へ到達！攻撃力と無双ゲージ回収量が上昇したぞ！", "portrait": "⚔️", "accentColor": "#facc15", "mood": "happy", "duration": 3.4},
            ], mode="comms", dialogue_id="war_weapon_lv2")
        elif state.ko == 40 and state.weapon_tier < 3:
            state.weapon_tier = 3
            ctx.show_dialogue([
                {"speaker": "ハイラル姫", "text": "勇者の剣が真の輝きを取り戻しました！武器覚醒 Lv3！一気に決着を！", "portrait": "✨", "accentColor": "#38bdf8", "mood": "determined", "duration": 3.8},
            ], mode="comms", dialogue_id="war_weapon_lv3")
        if state.ko >= 30 and not state.ach_ko_30:
            state.ach_ko_30 = True
            ctx.unlock_achievement({
                "id": "warriors_ko_30",
                "title": "一騎当千の序曲",
                "description": "30体以上の魔物を撃破した",
                "icon": "⚔️",
            }, "blocka-warriors")
        _spawn_burst(ctx, hero.transform.x + kb_x * 0.12, hero.transform.y + 0.7, hero.transform.z + kb_z * 0.12, "#f97316", 7, 5.5, 0.28)
        # 拠点内撃破カウント
        for k_key, kp in state.keeps.items():
            if not kp["captured"]:
                if math.hypot(hero.transform.x - kp["x"], hero.transform.z - kp["z"]) < 20.0:
                    kp["kills"] += 1
                    if kp["kills"] >= kp["need"]:
                        _capture_keep(ctx, state, k_key)

def _damage_officer(ctx, state, oid, ent, dmg, kb_x, kb_z, hero):
    off = state.officers.get(oid)
    if off is None or not off["alive"]:
        return
    if off["phase"] == "sealed":
        _set_log(ctx, state, "🛡️ 魔王の結界！先に西と東の砦を制圧して封印を解け！", 2.5)
        return

    morale_mult = 1.0 + 0.15 * sum(1 for k in state.keeps.values() if k["captured"])
    final_dmg = dmg * morale_mult
    state.combo += 1
    state.combo_timer = 3.5

    # ウィークポイント露出中は WP ゲージを削る！
    if off["phase"] == "wp_exposed" and off["wp"] > 0.0:
        off["wp"] = max(0.0, off["wp"] - dmg * 0.85)
        final_dmg *= 1.35
        _spawn_burst(ctx, ent.transform.x, ent.transform.y + 1.4, ent.transform.z, "#fde047", 12, 7.5, 0.36)
        if off["wp"] <= 0.0:
            # ウィークポイントスマッシュ発動！
            smash_dmg = off["max_hp"] * 0.34
            off["hp"] -= smash_dmg
            off["phase"] = "chase"
            off["timer"] = 2.8
            off["stun"] = 1.1
            ent.renderable.emissive = "#000000"
            ent.renderable.emissiveIntensity = 0.0
            state.musou = min(100.0, state.musou + 24.0)
            _add_score(ctx, state, 350)
            ctx.shake_camera(0.45, 0.32)
            _play_wps_sfx(ctx)
            _spawn_burst(ctx, ent.transform.x, ent.transform.y + 1.2, ent.transform.z, "#facc15", 32, 12.0, 0.55)
            _set_log(ctx, state, f"💥 ウィークポイントスマッシュ！{off['name']}に大ダメージ！", 3.2)
            # 周囲の雑魚も吹き飛ばす
            for m_id, m in state.minions.items():
                if not m["alive"]:
                    continue
                me = ctx.scene.get(m_id)
                if me is None:
                    continue
                dx = me.transform.x - ent.transform.x
                dz = me.transform.z - ent.transform.z
                d = math.hypot(dx, dz)
                if d < 9.5:
                    nx = dx / max(0.1, d)
                    nz = dz / max(0.1, d)
                    _damage_minion(ctx, state, me, 45.0, nx * 13.0, nz * 13.0, 6.5, hero)
            final_dmg = 0.0

    off["hp"] -= final_dmg
    off["stun"] = max(off["stun"], 0.25)
    ent.vx = kb_x * 0.45
    ent.vz = kb_z * 0.45

    if off["hp"] <= 0.0:
        off["alive"] = False
        ent.renderable.visible = False
        ent.transform.y = -40.0
        state.ko += 1
        state.musou = min(100.0, state.musou + 30.0)
        _add_score(ctx, state, 1000 if off["is_boss"] else 400)
        ctx.shake_camera(0.48, 0.35)
        _spawn_burst(ctx, hero.transform.x, hero.transform.y + 1.5, hero.transform.z, "#facc15", 28, 10.0, 0.5)
        if off["is_boss"]:
            state.victory = True
            _play_keep_capture_sfx(ctx)
            clear_time = round(state.elapsed, 2)
            rank_score = state.score + int(state.ally_base_hp * 8) + max(0, int(1200 - clear_time * 6))
            rank = "S" if rank_score >= 3400 else ("A" if rank_score >= 2400 else ("B" if rank_score >= 1600 else "C"))
            achs = [
                {"id": "warriors_clear", "title": "ハイラルの救世主", "description": "魔王将軍ガノンドラグを討伐", "icon": "🏆"}
            ]
            if rank == "S":
                achs.append({"id": "warriors_rank_s", "title": "伝説の総大将", "description": "戦果 S ランクを達成", "icon": "🌟"})
            if state.ally_base_hp >= 100.0:
                achs.append({"id": "warriors_perfect_base", "title": "鉄壁の防衛", "description": "味方本陣無傷で勝利", "icon": "🛡️"})
            ctx.scene.set_environment({
                "skyPreset": "morning",
                "backgroundColor": "#7dd3fc",
                "fogEnabled": True,
                "fogColor": "#fef3c7",
                "fogNear": 60,
                "fogFar": 210,
                "ambientIntensity": 1.05,
            })
            _set_log(ctx, state, f"🏆 勝利！{off['name']}を撃破！（総撃破 {state.ko} KO）", 8.0)
            ctx.set_result({
                "gameId": "blocka-warriors",
                "title": "VICTORY! 魔王軍討伐",
                "subtitle": f"ハイラルに再び朝日が戻った！（{state.ko} KO）",
                "outcome": "clear",
                "rank": rank,
                "score": state.score,
                "timeSeconds": clear_time,
                "stats": [
                    {"label": "撃破数", "value": f"{state.ko} KO"},
                    {"label": "最大コンボ", "value": f"{state.max_combo} HIT"},
                    {"label": "武器覚醒", "value": f"Lv{state.weapon_tier}"},
                    {"label": "本陣残耐久", "value": f"{int(state.ally_base_hp)}%"},
                ],
                "achievements": achs,
                "unlockedReward": "黄金の王家マント称号" if rank == "S" else "勇者の勲章",
            })
            ctx.set_hud({"phase": "clear", "score": state.score, "message": f"🏆 勝利！魔王将軍を撃破！（{state.ko} KO）"})
        else:
            _set_log(ctx, state, f"⚔️ {off['name']}を撃破した！", 3.5)
            if off["keep"] in state.keeps:
                _capture_keep(ctx, state, off["keep"])

def _perform_attack(self, ctx, state, strong=False, musou=False):
    fx = math.sin(state.yaw)
    fz = math.cos(state.yaw)
    tier_mult = 1.0 + (state.weapon_tier - 1) * 0.22

    if musou:
        radius = 12.5
        dmg_mob = 95.0 * tier_mult
        dmg_off = 90.0 * tier_mult
        kb = 16.0
        kb_up = 7.5
        _play_musou_sfx(ctx)
        ctx.shake_camera(0.5, 0.38)
        _spawn_burst(ctx, self.transform.x, self.transform.y + 1.0, self.transform.z, "#fde047", 36, 13.0, 0.6)
        _set_log(ctx, state, "🌟 無双乱舞発動！一騎当千の黄金斬撃！", 2.8)
        if not state.ach_musou:
            state.ach_musou = True
            ctx.unlock_achievement({
                "id": "warriors_musou_master",
                "title": "無双乱舞",
                "description": "必殺技・無双乱舞を解き放った",
                "icon": "🌟",
            }, "blocka-warriors")
    elif strong:
        radius = 7.2
        dmg_mob = 55.0 * tier_mult
        dmg_off = 44.0 * tier_mult
        kb = 13.5
        kb_up = 6.2
        _play_slash_sfx(ctx, state.attack_step, True)
        ctx.shake_camera(0.22, 0.16)
        _spawn_burst(ctx, self.transform.x + fx * 2.2, self.transform.y + 0.9, self.transform.z + fz * 2.2, "#38bdf8", 18, 9.5, 0.42)
    else:
        radius = 5.4
        dmg_mob = (22.0 + state.attack_step * 5.0) * tier_mult
        dmg_off = (18.0 + state.attack_step * 4.0) * tier_mult
        kb = 7.5 + state.attack_step * 1.4
        kb_up = 3.2
        _play_slash_sfx(ctx, state.attack_step, False)
        _spawn_burst(ctx, self.transform.x + fx * 1.8, self.transform.y + 0.9, self.transform.z + fz * 1.8, "#fef08a", 8, 6.0, 0.28)

    # 斬撃ビジュアル表示
    slash = ctx.scene.get("warriors_slash_arc")
    if slash is not None:
        slash.transform.x = self.transform.x + fx * (1.2 if strong else 1.8)
        slash.transform.y = self.transform.y + 0.35
        slash.transform.z = self.transform.z + fz * (1.2 if strong else 1.8)
        slash.transform.rotationY = state.yaw
        s_scale = 2.1 if strong else 1.35
        slash.transform.scaleX = s_scale
        slash.transform.scaleZ = s_scale
        slash.renderable.color = "#38bdf8" if strong else "#fef08a"
        slash.renderable.emissive = "#0ea5e9" if strong else "#facc15"
        slash.renderable.visible = True
        state.slash_timer = 0.16 if strong else 0.11

    # 雑魚兵へ範囲ヒット
    for mid, m in state.minions.items():
        if not m["alive"]:
            continue
        ent = ctx.scene.get(mid)
        if ent is None:
            continue
        dx = ent.transform.x - self.transform.x
        dz = ent.transform.z - self.transform.z
        dist = math.hypot(dx, dz)
        if dist > radius:
            continue
        if not musou and not strong and dist > 1.8:
            dot = (dx * fx + dz * fz) / max(0.01, dist)
            if dot < -0.15:
                continue
        nx = dx / max(0.1, dist)
        nz = dz / max(0.1, dist)
        _damage_minion(ctx, state, ent, dmg_mob, nx * kb, nz * kb, kb_up, self)

    # 敵武将・ボスへヒット
    for oid, off in state.officers.items():
        if not off["alive"]:
            continue
        ent = ctx.scene.get(oid)
        if ent is None:
            continue
        dx = ent.transform.x - self.transform.x
        dz = ent.transform.z - self.transform.z
        dist = math.hypot(dx, dz)
        if dist <= radius + 1.4:
            nx = dx / max(0.1, dist)
            nz = dz / max(0.1, dist)
            _damage_officer(ctx, state, oid, ent, dmg_off, nx * kb, nz * kb, self)

def on_update(self, ctx, dt, collisions, state):
    if state.victory or state.defeat:
        return
    if ctx.get_hud().get("phase") != "playing":
        return

    dt = min(0.05, max(0.001, dt))
    state.elapsed += dt
    state.attack_cd = max(0.0, state.attack_cd - dt)
    state.attack_window = max(0.0, state.attack_window - dt)
    state.dash_cd = max(0.0, state.dash_cd - dt)
    state.invuln_timer = max(0.0, state.invuln_timer - dt)
    state.musou_timer = max(0.0, state.musou_timer - dt)
    state.base_alert_cd = max(0.0, state.base_alert_cd - dt)

    if state.combo_timer > 0.0:
        state.combo_timer -= dt
        if state.combo_timer <= 0.0:
            state.combo = 0

    if state.slash_timer > 0.0:
        state.slash_timer -= dt
        if state.slash_timer <= 0.0:
            slash = ctx.scene.get("warriors_slash_arc")
            if slash is not None:
                slash.renderable.visible = False

    # 無双リング演出
    mring = ctx.scene.get("warriors_musou_ring")
    if mring is not None:
        if state.musou_timer > 0.0:
            p = 1.0 - (state.musou_timer / 0.55)
            sc = 1.0 + p * 6.5
            mring.transform.x = self.transform.x
            mring.transform.y = self.transform.y + 0.2
            mring.transform.z = self.transform.z
            mring.transform.scaleX = sc
            mring.transform.scaleZ = sc
            mring.transform.rotationY += dt * 9.0
            mring.renderable.visible = True
        else:
            mring.renderable.visible = False

    # 入力取得（移動）
    mx = 0.0
    mz = 0.0
    if ctx.input.is_down("KeyW") or ctx.input.is_down("ArrowUp"):
        mz += 1.0
    if ctx.input.is_down("KeyS") or ctx.input.is_down("ArrowDown"):
        mz -= 1.0
    if ctx.input.is_down("KeyA") or ctx.input.is_down("ArrowLeft"):
        mx -= 1.0
    if ctx.input.is_down("KeyD") or ctx.input.is_down("ArrowRight"):
        mx += 1.0

    # カメラ基準移動
    cam_fwd_x = math.sin(state.cam_yaw)
    cam_fwd_z = math.cos(state.cam_yaw)
    cam_right_x = math.cos(state.cam_yaw)
    cam_right_z = -math.sin(state.cam_yaw)

    move_x = cam_fwd_x * mz + cam_right_x * mx
    move_z = cam_fwd_z * mz + cam_right_z * mx
    mlen = math.hypot(move_x, move_z)
    dashing = ctx.input.is_down("ShiftLeft") or ctx.input.is_down("ShiftRight")
    move_speed = 13.5 if dashing else 9.6
    if state.attack_cd > 0.08:
        move_speed *= 0.45

    if mlen > 0.01:
        nx = move_x / mlen
        nz = move_z / mlen
        self.vx = nx * move_speed
        self.vz = nz * move_speed
        target_yaw = math.atan2(nx, nz)
        diff = _wrap_angle(target_yaw - state.yaw)
        state.yaw = _wrap_angle(state.yaw + diff * _damp_alpha(14.0, dt))
        self.transform.rotationY = state.yaw
    else:
        self.vx *= 0.72
        self.vz *= 0.72

    # 回避ステップ (Shift 押し始め)
    if (ctx.input.was_pressed("ShiftLeft") or ctx.input.was_pressed("ShiftRight")) and state.dash_cd <= 0.0:
        state.dash_cd = 0.65
        state.invuln_timer = 0.32
        self.vx = math.sin(state.yaw) * 19.0
        self.vz = math.cos(state.yaw) * 19.0
        _spawn_burst(ctx, self.transform.x, self.transform.y + 0.5, self.transform.z, "#bae6fd", 8, 5.0, 0.25)

    # ジャンプ
    if ctx.input.was_pressed("Space") and self.grounded:
        self.vy = 10.5
        ctx.sound.play_jump()

    # 地形接地＆フィールド範囲クランプ（範囲外・沈み込み時のみ補正して Worker 遅延時の巻き戻しを防止）
    if self.transform.x < -72.0:
        self.transform.x = -72.0
    elif self.transform.x > 72.0:
        self.transform.x = 72.0
    if self.transform.z < -72.0:
        self.transform.z = -72.0
    elif self.transform.z > 72.0:
        self.transform.z = 72.0
    gy = _ground_y(ctx, self.transform.x, self.transform.z)
    floor_y = gy + self.transform.height * 0.5
    if self.transform.y < floor_y - 0.02 and self.vy <= 0.0:
        self.transform.y = floor_y
        self.vy = 0.0
        self.grounded = True

    # 通常攻撃 (J / E / Z)
    if (ctx.input.was_pressed("KeyJ") or ctx.input.was_pressed("KeyE") or ctx.input.was_pressed("KeyZ")) and state.attack_cd <= 0.0:
        if state.attack_window > 0.0:
            state.attack_step = (state.attack_step % 4) + 1
        else:
            state.attack_step = 1
        state.attack_cd = 0.2
        state.attack_window = 0.85
        self.vx += math.sin(state.yaw) * 4.5
        self.vz += math.cos(state.yaw) * 4.5
        _perform_attack(self, ctx, state, strong=False, musou=False)

    # 強攻撃 / チャージ攻撃 (K / F / X)
    if (ctx.input.was_pressed("KeyK") or ctx.input.was_pressed("KeyF") or ctx.input.was_pressed("KeyX")) and state.attack_cd <= 0.0:
        state.attack_cd = 0.38
        state.attack_window = 0.0
        state.attack_step = 0
        self.vx += math.sin(state.yaw) * 7.5
        self.vz += math.cos(state.yaw) * 7.5
        _perform_attack(self, ctx, state, strong=True, musou=False)

    # 無双乱舞 (Q / R)
    if (ctx.input.was_pressed("KeyQ") or ctx.input.was_pressed("KeyR")) and state.musou >= 100.0:
        state.musou = 0.0
        state.musou_timer = 0.55
        state.invuln_timer = 1.25
        state.attack_cd = 0.45
        _perform_attack(self, ctx, state, strong=True, musou=True)

    # 敵雑魚兵 AI & 増援リスポーン
    state.wave_timer -= dt
    if state.wave_timer <= 0.0:
        state.wave_timer = 14.0
        if not state.keeps["west"]["captured"] or not state.keeps["east"]["captured"]:
            _set_log(ctx, state, "⚠️ 敵の増援部隊が出現！味方本陣の防衛に注意！", 3.2)

    ally_base_x = 0.0
    ally_base_z = 44.0

    for mid, m in state.minions.items():
        ent = ctx.scene.get(mid)
        if ent is None:
            continue
        if not m["alive"]:
            m["respawn"] -= dt
            if m["respawn"] <= 0.0:
                spawn_x, spawn_z = 0.0, -40.0
                if m["zone"] == "west" and not state.keeps["west"]["captured"]:
                    spawn_x, spawn_z = -34.0, 4.0
                elif m["zone"] == "east" and not state.keeps["east"]["captured"]:
                    spawn_x, spawn_z = 34.0, -4.0
                m["hp"] = 30.0
                m["alive"] = True
                m["stun"] = 0.0
                _respawn_minion(ctx, ent, spawn_x, spawn_z, 7.0)
            continue

        m["stun"] = max(0.0, m["stun"] - dt)
        m["atk_cd"] = max(0.0, m["atk_cd"] - dt)
        if m["stun"] > 0.0:
            ent.vx *= 0.88
            ent.vz *= 0.88
        else:
            dx_h = self.transform.x - ent.transform.x
            dz_h = self.transform.z - ent.transform.z
            d_hero = math.hypot(dx_h, dz_h)

            if m["raider"] and d_hero > 15.0:
                tx = ally_base_x - ent.transform.x
                tz = ally_base_z - ent.transform.z
                td = math.hypot(tx, tz)
                if td > 4.5:
                    ent.vx = (tx / td) * 3.8
                    ent.vz = (tz / td) * 3.8
                    ent.transform.rotationY = math.atan2(tx, tz)
                else:
                    ent.vx = 0.0
                    ent.vz = 0.0
                    if m["atk_cd"] <= 0.0:
                        m["atk_cd"] = 2.4
                        state.ally_base_hp = max(0.0, state.ally_base_hp - 2.5)
                        if state.base_alert_cd <= 0.0:
                            state.base_alert_cd = 6.0
                            _set_log(ctx, state, f"🚨 味方本陣が攻撃を受けている！（残り耐久 {int(state.ally_base_hp)}%）", 3.5)
            elif d_hero < 22.0 and d_hero > 1.8:
                ent.vx = (dx_h / d_hero) * 4.2
                ent.vz = (dz_h / d_hero) * 4.2
                ent.transform.rotationY = math.atan2(dx_h, dz_h)
            else:
                ent.vx *= 0.75
                ent.vz *= 0.75
                if d_hero <= 2.1 and m["atk_cd"] <= 0.0 and state.invuln_timer <= 0.0:
                    m["atk_cd"] = 1.9
                    state.hp = max(0.0, state.hp - 3.5)
                    state.invuln_timer = 0.45
                    ctx.sound.play_hit()

        # 雑魚兵の地形接地
        mgy = _ground_y(ctx, ent.transform.x, ent.transform.z)
        mfloor = mgy + ent.transform.height * 0.5
        if ent.transform.y < mfloor:
            ent.transform.y = mfloor
            if ent.vy < 0.0:
                ent.vy = 0.0

    # 敵武将 / 魔王将軍 AI（強撃予兆 → 強攻撃 → ウィークポイント露出！）
    nearest_off = None
    nearest_off_ent = None
    nearest_off_dist = 999.0
    wp_ring = ctx.scene.get("warriors_wp_ring")
    wp_target_ent = None

    for oid, off in state.officers.items():
        if not off["alive"]:
            continue
        ent = ctx.scene.get(oid)
        if ent is None:
            continue
        dx = self.transform.x - ent.transform.x
        dz = self.transform.z - ent.transform.z
        dist = math.hypot(dx, dz)
        if dist < nearest_off_dist and off["phase"] != "sealed":
            nearest_off_dist = dist
            nearest_off = off
            nearest_off_ent = ent

        off["stun"] = max(0.0, off["stun"] - dt)
        if off["phase"] == "sealed":
            ent.vx = 0.0
            ent.vz = 0.0
        elif off["phase"] == "chase":
            if off["stun"] <= 0.0 and dist < 34.0 and dist > 2.8:
                spd = 5.4 if off["is_boss"] else 4.6
                ent.vx = (dx / dist) * spd
                ent.vz = (dz / dist) * spd
                ent.transform.rotationY = math.atan2(dx, dz)
            else:
                ent.vx *= 0.78
                ent.vz *= 0.78
            if dist < 9.5:
                off["timer"] -= dt
                if off["timer"] <= 0.0:
                    off["phase"] = "telegraph"
                    off["timer"] = 0.85
                    ent.renderable.emissive = "#ef4444"
                    ent.renderable.emissiveIntensity = 1.2
                    _set_log(ctx, state, f"⚠️ {off['name']}が強攻撃の構え！回避してウィークポイントを狙え！", 2.0)
        elif off["phase"] == "telegraph":
            ent.vx = 0.0
            ent.vz = 0.0
            ent.transform.rotationY = math.atan2(dx, dz)
            off["timer"] -= dt
            if off["timer"] <= 0.0:
                ent.renderable.emissive = "#facc15"
                ent.renderable.emissiveIntensity = 0.9
                _spawn_burst(ctx, ent.transform.x, ent.transform.y + 1.0, ent.transform.z, "#ef4444", 18, 9.0, 0.45)
                if dist < 5.5 and state.invuln_timer <= 0.0:
                    dmg_hit = 14.0 if off["is_boss"] else 9.0
                    state.hp = max(0.0, state.hp - dmg_hit)
                    state.invuln_timer = 0.7
                    ctx.shake_camera(0.32, 0.24)
                    ctx.sound.play_hit()
                off["phase"] = "wp_exposed"
                off["wp"] = off["wp_max"]
                off["timer"] = 4.2
                _set_log(ctx, state, f"⚡ {off['name']}のウィークポイント露出！今だ、連撃で削り切れ！", 2.5)
        elif off["phase"] == "wp_exposed":
            ent.vx *= 0.7
            ent.vz *= 0.7
            wp_target_ent = ent
            off["timer"] -= dt
            if off["timer"] <= 0.0:
                off["phase"] = "chase"
                off["wp"] = 0.0
                off["timer"] = 2.6
                ent.renderable.emissive = "#000000"
                ent.renderable.emissiveIntensity = 0.0

        ogy = _ground_y(ctx, ent.transform.x, ent.transform.z)
        ofloor = ogy + ent.transform.height * 0.5
        if ent.transform.y < ofloor:
            ent.transform.y = ofloor
            if ent.vy < 0.0:
                ent.vy = 0.0

    # ウィークポイント黄金リング更新
    if wp_ring is not None:
        if wp_target_ent is not None:
            wp_ring.transform.x = wp_target_ent.transform.x
            wp_ring.transform.y = wp_target_ent.transform.y + wp_target_ent.transform.height * 0.85
            wp_ring.transform.z = wp_target_ent.transform.z
            wp_ring.transform.rotationY += dt * 4.5
            wp_ring.renderable.visible = True
        else:
            wp_ring.renderable.visible = False

    # 敗北判定（勇者 HP 0 または 味方本陣陥落）
    if state.hp <= 0.0 or state.ally_base_hp <= 0.0:
        state.defeat = True
        reason = "味方本陣が陥落した…" if state.ally_base_hp <= 0.0 else "勇者が力尽きた…"
        ctx.sound.play_game_over()
        _set_log(ctx, state, f"💀 敗北…{reason}", 8.0)
        ctx.set_result({
            "gameId": "blocka-warriors",
            "title": "DEFEAT…",
            "subtitle": reason,
            "outcome": "gameover",
            "score": state.score,
            "timeSeconds": round(state.elapsed, 2),
            "stats": [
                {"label": "撃破数", "value": f"{state.ko} KO"},
                {"label": "最大コンボ", "value": f"{state.max_combo} HIT"},
            ],
        })
        ctx.set_hud({"phase": "gameover", "score": state.score, "message": f"💀 敗北…{reason}"})
        return

    # 滑らかな背後追従カメラ（酔いにくい速度制限付き）
    if mlen > 0.01:
        cam_diff = _wrap_angle(state.yaw - state.cam_yaw)
        state.cam_yaw = _wrap_angle(state.cam_yaw + cam_diff * _damp_alpha(2.4, dt))
    cam_dist = 11.5
    cam_x = self.transform.x - math.sin(state.cam_yaw) * cam_dist
    cam_z = self.transform.z - math.cos(state.cam_yaw) * cam_dist
    cam_gy = _ground_y(ctx, cam_x, cam_z)
    cam_y = max(self.transform.y + 5.2, cam_gy + 3.2)
    ctx.set_camera_pose({
        "x": cam_x,
        "y": cam_y,
        "z": cam_z,
        "lookAtX": self.transform.x + math.sin(state.cam_yaw) * 3.0,
        "lookAtY": self.transform.y + 1.3,
        "lookAtZ": self.transform.z + math.cos(state.cam_yaw) * 3.0,
    })

    # HUD 変数更新
    ctx.set_variable("hero_hp", int(round(state.hp)))
    ctx.set_variable("musou_gauge", int(round(state.musou)))
    ctx.set_variable("ally_base_hp", int(round(state.ally_base_hp)))
    ctx.set_variable("ko_count", f"{state.ko} KO" + (" 🌟無双OK[Q]" if state.musou >= 100.0 else ""))
    ctx.set_variable("combo_hud", f"{state.combo} HIT")

    if nearest_off is not None and nearest_off_ent is not None:
        hp_pct = max(0, min(100, int(round((nearest_off["hp"] / nearest_off["max_hp"]) * 100.0))))
        ctx.set_variable("boss_hp", hp_pct)
        if nearest_off["phase"] == "wp_exposed":
            wp_pct = int(round((nearest_off["wp"] / nearest_off["wp_max"]) * 100.0))
            ctx.set_variable("boss_wp_hud", f"⚡ {nearest_off['name']} WP露出 {wp_pct}%！")
        else:
            ctx.set_variable("boss_wp_hud", f"👹 {nearest_off['name']} (HP {hp_pct}%)")
    elif state.boss_unlocked:
        boss = state.officers["warriors_boss"]
        hp_pct = max(0, min(100, int(round((boss["hp"] / boss["max_hp"]) * 100.0))))
        ctx.set_variable("boss_hp", hp_pct)
        ctx.set_variable("boss_wp_hud", f"👹 {boss['name']} (北の本陣)")
    else:
        ctx.set_variable("boss_hp", 100)
        ctx.set_variable("boss_wp_hud", "⚔️ 東西の砦を制圧して敵本陣を開け")
`;

function makeChibiChar(
  overrides: Parameters<typeof normalizeCharacterAppearance>[0]
) {
  return normalizeCharacterAppearance({
    proportions: 'chibi',
    ...overrides,
  });
}

export function createBlockaWarriorsScene(): SceneJSON {
  const entities: Entity[] = [];

  // 1. 160m×160m 高精細ハイラル戦場 terrain3d
  const terrain = createEntity({
    id: 'warriors_terrain',
    name: 'Hyrule Battlefield Terrain',
    tag: 'terrain',
    isStatic: true,
    transform: { x: 0, y: 0, z: 0, width: 160, height: 1, depth: 160 },
    renderable: {
      type: 'terrain3d',
      color: '#4ea832',
      terrain: {
        seed: 2026,
        width: 160,
        depth: 160,
        heightScale: 6.5,
        frequency: 0.018,
        octaves: 4,
        segments: 48,
        biome: 'grassland',
        flatCenterRadius: 34,
      },
    },
  });
  entities.push(terrain);

  const gy = (x: number, z: number): number => sampleTerrainHeight(terrain, x, z) ?? 0;

  // 2. 清流の川と石橋（中央を東西に流れるアクセント水辺）
  entities.push(
    createEntity({
      id: 'warriors_river',
      name: 'Battlefield River',
      tag: 'water',
      isStatic: true,
      isTrigger: true,
      transform: { x: 0, y: -0.35, z: -18, width: 156, height: 0.5, depth: 8.5 },
      renderable: {
        type: 'box3d',
        color: '#0284c7',
        opacity: 0.78,
        roughness: 0.12,
        metalness: 0.25,
      },
    }),
    createEntity({
      id: 'warriors_bridge',
      name: 'Stone Bridge',
      tag: 'ground',
      isStatic: true,
      transform: { x: 0, y: gy(0, -18) + 0.35, z: -18, width: 12, height: 0.9, depth: 12 },
      renderable: { type: 'box3d', color: '#94a3b8', roughness: 0.85 },
    })
  );

  // 3. 味方本陣（南）＆ 敵本陣（北）＆ 東西の砦（ランドマーク）
  const allyBaseZ = 44;
  entities.push(
    createEntity({
      id: 'warriors_ally_gate',
      name: '味方本陣 城門',
      tag: 'keep',
      isStatic: true,
      transform: { x: 0, y: gy(0, allyBaseZ + 4) + 3.2, z: allyBaseZ + 4, width: 14, height: 6.4, depth: 4 },
      renderable: { type: 'box3d', color: '#cbd5e1', visualPreset: 'hyrule_castle_gate', visualAccent: '#2563eb' },
    }),
    createEntity({
      id: 'warriors_ally_flag',
      name: '味方本陣旗',
      tag: 'prop',
      isStatic: true,
      transform: { x: 0, y: gy(0, allyBaseZ) + 3.5, z: allyBaseZ, width: 1.4, height: 7.0, depth: 1.4 },
      renderable: { type: 'cylinder3d', color: '#2563eb', emissive: '#38bdf8', emissiveIntensity: 0.6 },
    }),
    createEntity({
      id: 'warriors_enemy_gate',
      name: '敵本陣 魔王城門',
      tag: 'keep',
      isStatic: true,
      transform: { x: 0, y: gy(0, -48) + 4.2, z: -48, width: 16, height: 8.4, depth: 6 },
      renderable: { type: 'box3d', color: '#334155', visualPreset: 'temple_of_time', visualAccent: '#dc2626' },
    }),
    createEntity({
      id: 'warriors_boss_seal',
      name: '魔王本陣の封印結界',
      tag: 'prop',
      isStatic: true,
      transform: { x: 0, y: gy(0, -39) + 2.8, z: -39, width: 14, height: 5.5, depth: 1.2 },
      renderable: {
        type: 'box3d',
        color: '#9333ea',
        emissive: '#a855f7',
        emissiveIntensity: 1.1,
        opacity: 0.55,
      },
    })
  );

  // 東西の砦（石壁 + 旗 + かがり火）
  const keeps: ReadonlyArray<{ key: 'west' | 'east'; label: string; x: number; z: number }> = [
    { key: 'west', label: '西の砦', x: -34, z: 4 },
    { key: 'east', label: '東の砦', x: 34, z: -4 },
  ];
  for (const kp of keeps) {
    const ky = gy(kp.x, kp.z);
    entities.push(
      createEntity({
        id: `warriors_keep_${kp.key}`,
        name: kp.label,
        tag: 'keep',
        isStatic: true,
        transform: { x: kp.x, y: ky + 2.4, z: kp.z - 6, width: 11, height: 4.8, depth: 3.2 },
        renderable: { type: 'box3d', color: '#94a3b8', visualPreset: 'hyrule_castle_gate', visualAccent: '#dc2626' },
      }),
      createEntity({
        id: `warriors_flag_${kp.key}`,
        name: `${kp.label} 拠点旗`,
        tag: 'prop',
        isStatic: true,
        transform: { x: kp.x, y: ky + 3.2, z: kp.z, width: 1.2, height: 6.4, depth: 1.2 },
        renderable: { type: 'cylinder3d', color: '#dc2626', emissive: '#ef4444', emissiveIntensity: 0.7 },
      }),
      createEntity({
        id: `warriors_beacon_${kp.key}`,
        name: `${kp.label} 光柱マーカー`,
        tag: 'vfx',
        isStatic: true,
        isTrigger: true,
        transform: { x: kp.x, y: ky + 7.5, z: kp.z, width: 2.6, height: 15.0, depth: 2.6 },
        renderable: {
          type: 'box3d',
          color: '#ef4444',
          visualPreset: 'story_beacon',
          visualAccent: '#facc15',
        },
      }),
      createEntity({
        id: `warriors_torch_${kp.key}_a`,
        name: `${kp.label} かがり火A`,
        tag: 'prop',
        isStatic: true,
        transform: { x: kp.x - 5.2, y: gy(kp.x - 5.2, kp.z + 4) + 1.4, z: kp.z + 4, width: 1.2, height: 2.8, depth: 1.2 },
        renderable: { type: 'box3d', color: '#f97316', visualPreset: 'sacred_torch', emissive: '#fb923c', emissiveIntensity: 0.8 },
      }),
      createEntity({
        id: `warriors_torch_${kp.key}_b`,
        name: `${kp.label} かがり火B`,
        tag: 'prop',
        isStatic: true,
        transform: { x: kp.x + 5.2, y: gy(kp.x + 5.2, kp.z + 4) + 1.4, z: kp.z + 4, width: 1.2, height: 2.8, depth: 1.2 },
        renderable: { type: 'box3d', color: '#f97316', visualPreset: 'sacred_torch', emissive: '#fb923c', emissiveIntensity: 0.8 },
      })
    );
  }

  // 4. 小さい家（村落：kokiri_house × 4 + coastal_villa × 2）
  const houses: ReadonlyArray<{ id: string; name: string; x: number; z: number; ry: number; preset: 'kokiri_house' | 'coastal_villa'; w: number; h: number; d: number }> = [
    { id: 'warriors_house_1', name: '南西の小さい家1', x: -24, z: 36, ry: 0.5, preset: 'kokiri_house', w: 5.5, h: 4.5, d: 5.5 },
    { id: 'warriors_house_2', name: '南西の小さい家2', x: -34, z: 29, ry: 1.1, preset: 'kokiri_house', w: 5.0, h: 4.2, d: 5.0 },
    { id: 'warriors_house_3', name: '南東の小さい家1', x: 24, z: 35, ry: -0.6, preset: 'kokiri_house', w: 5.5, h: 4.5, d: 5.5 },
    { id: 'warriors_house_4', name: '東の森の小さい家', x: 46, z: 16, ry: -1.4, preset: 'kokiri_house', w: 4.8, h: 4.0, d: 4.8 },
    { id: 'warriors_villa_1', name: '見張りの民家（西）', x: -46, z: -20, ry: 0.8, preset: 'coastal_villa', w: 6.5, h: 5.2, d: 5.5 },
    { id: 'warriors_villa_2', name: '見張りの民家（東）', x: 48, z: -26, ry: -0.9, preset: 'coastal_villa', w: 6.5, h: 5.2, d: 5.5 },
  ];
  for (const h of houses) {
    entities.push(
      createEntity({
        id: h.id,
        name: h.name,
        tag: 'prop',
        isStatic: true,
        transform: { x: h.x, y: gy(h.x, h.z) + h.h * 0.45, z: h.z, width: h.w, height: h.h, depth: h.d, rotationY: h.ry },
        renderable: { type: 'box3d', color: '#d97706', visualPreset: h.preset },
      })
    );
  }

  // 5. 岩・巨岩（coastal_cliff × 16）
  const rocks: ReadonlyArray<[number, number, number]> = [
    [-16, 22, 2.8], [18, 20, 3.0], [-48, 12, 4.2], [50, 6, 4.0],
    [-22, -10, 3.2], [22, -12, 3.0], [-52, -6, 4.5], [52, -14, 4.4],
    [-14, -32, 3.4], [15, -34, 3.6], [-32, -38, 4.0], [32, -36, 4.2],
    [-40, 40, 3.6], [42, 38, 3.8], [-12, 48, 3.2], [14, 48, 3.2],
  ];
  rocks.forEach(([rx, rz, sz], idx) => {
    entities.push(
      createEntity({
        id: `warriors_rock_${idx}`,
        name: `戦場の岩 ${idx + 1}`,
        tag: 'prop',
        isStatic: true,
        transform: {
          x: rx,
          y: gy(rx, rz) + sz * 0.4,
          z: rz,
          width: sz * 1.25,
          height: sz,
          depth: sz * 1.15,
          rotationY: idx * 0.85,
        },
        renderable: { type: 'box3d', color: '#64748b', visualPreset: 'coastal_cliff' },
      })
    );
  });

  // 6. 草木（stylized_pine × 26 + grass_tuft × 32 + great_deku_tree × 1）
  entities.push(
    createEntity({
      id: 'warriors_great_tree',
      name: '守護の大樹',
      tag: 'prop',
      isStatic: true,
      transform: { x: -54, y: gy(-54, 34) + 7.5, z: 34, width: 12, height: 15, depth: 12 },
      renderable: { type: 'box3d', color: '#15803d', visualPreset: 'great_deku_tree' },
    })
  );

  const trees: ReadonlyArray<[number, number, number]> = [
    [-28, 44, 5.8], [-18, 46, 5.2], [20, 44, 5.5], [32, 44, 6.0],
    [-42, 24, 6.2], [-48, 22, 5.4], [42, 24, 5.8], [52, 22, 6.4],
    [-22, 16, 4.8], [22, 14, 5.0], [-46, 2, 6.0], [46, -2, 6.0],
    [-26, -26, 5.6], [26, -26, 5.6], [-44, -32, 6.2], [44, -32, 6.2],
    [-20, -48, 6.4], [20, -48, 6.4], [-38, -46, 5.8], [38, -46, 5.8],
    [-58, 10, 6.5], [58, 10, 6.5], [-58, -18, 6.5], [58, -18, 6.5],
    [-14, 30, 4.6], [14, 30, 4.6],
  ];
  trees.forEach(([tx, tz, h], idx) => {
    entities.push(
      createEntity({
        id: `warriors_tree_${idx}`,
        name: `戦場の木 ${idx + 1}`,
        tag: 'prop',
        isStatic: true,
        transform: {
          x: tx,
          y: gy(tx, tz) + h * 0.45,
          z: tz,
          width: h * 0.55,
          height: h,
          depth: h * 0.55,
          rotationY: idx * 1.1,
        },
        renderable: { type: 'box3d', color: '#166534', visualPreset: 'stylized_pine' },
      })
    );
  });

  // 草むら（GPU インスタンシング対象・視認性＆自然密度アップ）
  for (let i = 0; i < 32; i++) {
    const angle = i * 2.39996;
    const radius = 10 + (i % 8) * 6.5;
    const gx = Math.cos(angle) * radius;
    const gz = Math.sin(angle) * radius;
    if (Math.abs(gz + 18) < 5.5) continue; // 川の上は除外
    entities.push(
      createEntity({
        id: `warriors_grass_${i}`,
        name: `草原の草 ${i + 1}`,
        tag: 'prop',
        isStatic: true,
        isTrigger: true,
        transform: {
          x: gx,
          y: gy(gx, gz) + 0.45,
          z: gz,
          width: 1.4,
          height: 0.9,
          depth: 1.4,
          rotationY: angle,
        },
        renderable: { type: 'box3d', color: '#22c55e', visualPreset: 'grass_tuft' },
      })
    );
  }

  // 7. プレイヤー勇者（3頭身 chibi・剣＆盾・勇者帽）
  const heroZ = 28;
  entities.push(
    createEntity({
      id: 'warriors_hero',
      name: '勇者リンクル（3頭身）',
      tag: 'player',
      isStatic: false,
      gravityScale: 1,
      transform: { x: 0, y: gy(0, heroZ) + 0.9, z: heroZ, width: 1.0, height: 1.65, depth: 1.0, rotationY: Math.PI },
      renderable: {
        type: 'character3d',
        color: '#16a34a',
        character: makeChibiChar({
          skinColor: '#fde68a',
          shirtColor: '#16a34a',
          pantsColor: '#f8fafc',
          shoeColor: '#78350f',
          hairColor: '#facc15',
          hatStyle: 'hero_cap',
          accessory: 'hero_cape_sword',
          faceStyle: 'determined',
        }),
      },
      components: {
        script: {
          enabled: true,
          language: 'python',
          code: WARRIORS_HERO_SCRIPT,
        },
      },
    })
  );

  // 斬撃・無双乱舞・ウィークポイント・魔王光柱用 VFX エンティティ（Phase 1 共通プリセット）
  entities.push(
    createEntity({
      id: 'warriors_slash_arc',
      name: '斬撃エフェクト',
      tag: 'vfx',
      isStatic: true,
      isTrigger: true,
      transform: { x: 0, y: -30, z: 0, width: 5.2, height: 0.45, depth: 4.8 },
      renderable: {
        type: 'box3d',
        color: '#fef08a',
        emissive: '#facc15',
        emissiveIntensity: 1.8,
        visualPreset: 'slash_arc',
        visualAccent: '#ffffff',
        visible: false,
      },
    }),
    createEntity({
      id: 'warriors_musou_ring',
      name: '無双乱舞リング',
      tag: 'vfx',
      isStatic: true,
      isTrigger: true,
      transform: { x: 0, y: -30, z: 0, width: 4.2, height: 0.5, depth: 4.2 },
      renderable: {
        type: 'box3d',
        color: '#fde047',
        emissive: '#f59e0b',
        emissiveIntensity: 2.0,
        visualPreset: 'shockwave_ring',
        visualAccent: '#f97316',
        visible: false,
      },
    }),
    createEntity({
      id: 'warriors_wp_ring',
      name: 'ウィークポイントオーラ',
      tag: 'vfx',
      isStatic: true,
      isTrigger: true,
      transform: { x: 0, y: -30, z: 0, width: 2.8, height: 4.8, depth: 2.8 },
      renderable: {
        type: 'box3d',
        color: '#facc15',
        emissive: '#fef08a',
        emissiveIntensity: 1.8,
        visualPreset: 'aura_pillar',
        visualAccent: '#ef4444',
        visible: false,
      },
    }),
    createEntity({
      id: 'warriors_beacon_boss',
      name: '魔王本陣 光柱マーカー',
      tag: 'vfx',
      isStatic: true,
      isTrigger: true,
      transform: { x: 0, y: gy(0, -44) + 9.0, z: -44, width: 3.4, height: 18.0, depth: 3.4 },
      renderable: {
        type: 'box3d',
        color: '#a855f7',
        visualPreset: 'story_beacon',
        visualAccent: '#facc15',
        visible: false,
      },
    })
  );

  // 8. 味方防衛隊（3頭身 chibi・青甲冑）
  const allies: ReadonlyArray<[string, number, number]> = [
    ['味方本陣 隊長', 0, 39],
    ['ハイラル近衛兵A', -4.5, 40],
    ['ハイラル近衛兵B', 4.5, 40],
  ];
  allies.forEach(([name, ax, az], idx) => {
    entities.push(
      createEntity({
        id: `warriors_ally_${idx}`,
        name,
        tag: 'ally',
        isStatic: true,
        transform: { x: ax, y: gy(ax, az) + 0.8, z: az, width: 0.95, height: 1.55, depth: 0.95, rotationY: Math.PI },
        renderable: {
          type: 'character3d',
          color: '#2563eb',
          character: makeChibiChar({
            shirtColor: '#2563eb',
            pantsColor: '#1e3a8a',
            shoeColor: '#334155',
            hatStyle: 'helmet',
            accessory: 'sword_shield',
            faceStyle: 'determined',
          }),
        },
      })
    );
  });

  // 9. 大量の敵雑魚兵（初期 36 体・3頭身 chibi 魔物兵・増援リスポーン対応）
  const mobClusters: ReadonlyArray<{ cx: number; cz: number; count: number; spread: number; color: string }> = [
    { cx: 0, cz: 10, count: 10, spread: 8.0, color: '#dc2626' },      // 中央前線
    { cx: -34, cz: 4, count: 10, spread: 7.5, color: '#b91c1c' },     // 西の砦
    { cx: 34, cz: -4, count: 10, spread: 7.5, color: '#991b1b' },     // 東の砦
    { cx: 0, cz: -34, count: 6, spread: 7.0, color: '#581c87' },      // 敵本陣前衛
  ];
  let mobIdx = 0;
  for (const cl of mobClusters) {
    for (let i = 0; i < cl.count; i++) {
      const a = (i / cl.count) * Math.PI * 2 + mobIdx * 0.27;
      const r = 2.0 + (i % 3) * (cl.spread / 3);
      const mx = cl.cx + Math.cos(a) * r;
      const mz = cl.cz + Math.sin(a) * r;
      entities.push(
        createEntity({
          id: `warriors_mob_${mobIdx}`,
          name: `魔物兵 #${mobIdx + 1}`,
          tag: 'enemy',
          isStatic: false,
          gravityScale: 1,
          transform: { x: mx, y: gy(mx, mz) + 0.78, z: mz, width: 0.9, height: 1.45, depth: 0.9 },
          renderable: {
            type: 'character3d',
            color: cl.color,
            character: makeChibiChar({
              skinColor: '#86efac',
              shirtColor: cl.color,
              pantsColor: '#1f2937',
              shoeColor: '#111827',
              hairColor: '#18181b',
              hatStyle: 'helmet',
              accessory: 'sword',
              faceStyle: 'determined',
            }),
          },
        })
      );
      mobIdx++;
    }
  }

  // 10. 敵武将 2 体 + 魔王将軍（大型 3 頭身 chibi）
  entities.push(
    createEntity({
      id: 'warriors_cap_west',
      name: '西砦の暗黒騎士',
      tag: 'enemy',
      isStatic: false,
      gravityScale: 1,
      transform: { x: -34, y: gy(-34, 4) + 1.15, z: 4, width: 1.35, height: 2.25, depth: 1.35 },
      renderable: {
        type: 'character3d',
        color: '#7f1d1d',
        character: makeChibiChar({
          skinColor: '#cbd5e1',
          shirtColor: '#7f1d1d',
          pantsColor: '#0f172a',
          shoeColor: '#1e293b',
          hatStyle: 'helmet',
          accessory: 'cape',
          faceStyle: 'visor',
        }),
      },
    }),
    createEntity({
      id: 'warriors_cap_east',
      name: '東砦の紅蓮魔将',
      tag: 'enemy',
      isStatic: false,
      gravityScale: 1,
      transform: { x: 34, y: gy(34, -4) + 1.15, z: -4, width: 1.35, height: 2.25, depth: 1.35 },
      renderable: {
        type: 'character3d',
        color: '#9a3412',
        character: makeChibiChar({
          skinColor: '#fca5a5',
          shirtColor: '#9a3412',
          pantsColor: '#1c1917',
          shoeColor: '#0c0a09',
          hatStyle: 'crown',
          accessory: 'royal_scarf',
          faceStyle: 'angry',
        }),
      },
    }),
    createEntity({
      id: 'warriors_boss',
      name: '魔王将軍ガノンドラグ',
      tag: 'enemy',
      isStatic: false,
      gravityScale: 1,
      transform: { x: 0, y: gy(0, -44) + 1.5, z: -44, width: 1.75, height: 2.9, depth: 1.75 },
      renderable: {
        type: 'character3d',
        color: '#3b0764',
        character: makeChibiChar({
          skinColor: '#4d7c0f',
          shirtColor: '#3b0764',
          pantsColor: '#09090b',
          shoeColor: '#18181b',
          hairColor: '#dc2626',
          hatStyle: 'crown',
          accessory: 'cape',
          faceStyle: 'angry',
        }),
      },
    })
  );

  // 11. 戦況ライブ HUD（ミニマップ・HP・無双ゲージ・本陣HP・KO・コンボ・ボスWP・戦況ログ）
  const uiWidgets = [
    createUIWidget({
      id: 'warriors_minimap',
      type: 'minimap',
      label: '戦場マップ',
      x: 84,
      y: 6,
      color: '#0f172a',
      textColor: '#f8fafc',
      trackTag: 'terrain',
      playerTag: 'player',
      markerTag: 'enemy',
      landmarkTag: 'keep',
      minimapMode: 'overview',
    }),
    createUIWidget({
      id: 'warriors_ui_hp',
      type: 'bar',
      label: '❤️ 勇者HP',
      x: 3,
      y: 6,
      color: '#22c55e',
      textColor: '#ffffff',
      maxValue: 100,
      currentValue: 100,
      bindVariable: 'hero_hp',
    }),
    createUIWidget({
      id: 'warriors_ui_musou',
      type: 'bar',
      label: '🌟 無双ゲージ [Q/R]',
      x: 3,
      y: 13,
      color: '#facc15',
      textColor: '#0f172a',
      maxValue: 100,
      currentValue: 35,
      bindVariable: 'musou_gauge',
    }),
    createUIWidget({
      id: 'warriors_ui_base',
      type: 'bar',
      label: '🏰 味方本陣HP',
      x: 3,
      y: 20,
      color: '#3b82f6',
      textColor: '#ffffff',
      maxValue: 100,
      currentValue: 100,
      bindVariable: 'ally_base_hp',
    }),
    createUIWidget({
      id: 'warriors_ui_ko',
      type: 'label',
      label: '0 KO',
      x: 3,
      y: 27,
      color: '#1e293b',
      textColor: '#fde047',
      fontSize: 16,
      bindVariable: 'ko_count',
    }),
    createUIWidget({
      id: 'warriors_ui_combo',
      type: 'label',
      label: '0 HIT',
      x: 16,
      y: 27,
      color: '#7c2d12',
      textColor: '#fdba74',
      fontSize: 15,
      bindVariable: 'combo_hud',
    }),
    createUIWidget({
      id: 'warriors_ui_keeps',
      type: 'label',
      label: '🚩 制圧 0/2 砦 | 士気 50%',
      x: 3,
      y: 34,
      color: '#0f172a',
      textColor: '#93c5fd',
      fontSize: 13,
      bindVariable: 'keeps_hud',
    }),
    createUIWidget({
      id: 'warriors_ui_boss_hp',
      type: 'bar',
      label: '👹 敵将 / 魔王HP',
      x: 35,
      y: 6,
      color: '#ef4444',
      textColor: '#ffffff',
      maxValue: 100,
      currentValue: 100,
      bindVariable: 'boss_hp',
    }),
    createUIWidget({
      id: 'warriors_ui_boss_wp',
      type: 'label',
      label: '⚔️ 東西の砦を制圧せよ',
      x: 35,
      y: 13,
      color: '#451a03',
      textColor: '#fef08a',
      fontSize: 13,
      bindVariable: 'boss_wp_hud',
    }),
    createUIWidget({
      id: 'warriors_ui_log',
      type: 'label',
      label: '⚔️ 戦況ログ',
      x: 24,
      y: 88,
      color: '#0f172a',
      textColor: '#f8fafc',
      fontSize: 13,
      bindVariable: 'battle_log',
    }),
  ];

  return {
    version: 2,
    environment: {
      ...DEFAULT_ENVIRONMENT,
      backgroundColor: '#7dd3fc',
      skyPreset: 'day',
      bgmPreset: 'hyrule_field',
      fogEnabled: true,
      fogColor: '#d9f99d',
      fogNear: 55,
      fogFar: 185,
      ambientIntensity: 0.95,
    },
    variables: {
      hero_hp: 100,
      musou_gauge: 35,
      ally_base_hp: 100,
      ko_count: '0 KO',
      combo_hud: '0 HIT',
      keeps_hud: '🚩 制圧 0/2 砦 | 士気 50%',
      boss_hp: 100,
      boss_wp_hud: '⚔️ 東西の砦を制圧せよ',
      battle_log: '⚔️ ハイラル平原の戦いが始まった！東西の砦を制圧し魔王将軍を倒せ！',
    },
    uiWidgets,
    entities: entities.map(serializeEntity),
  };
}
