import {
  DEFAULT_ENVIRONMENT,
  type CharacterAppearance,
  type Entity,
  type SceneJSON,
  createEntity,
  createUIWidget,
  serializeEntity,
} from '../../engine';
import { createBrFpsPlayer } from './BrShared';

export const BR_ROYALE_MATCH_CONTROLLER_SCRIPT = `# === Blocka Royale 試合進行コントローラ ===
# 役割: バトルバスの飛行、生存人数・撃破数の更新、Victory Royale 判定を担当
# 改造ヒント: 飛行速度を変えたいときは dx = 7.5 * dt の 7.5 を調整しよう

def on_start(self, ctx, state):
    # ゲーム開始時に1回だけ呼ばれる初期化処理
    state.total_bots = len(ctx.scene.find_by_tag("enemy"))  # 最初のボット人数を記録
    state.last_elims = 0
    state.elapsed = 0.0
    state.final_duel_shown = False
    state.finished = False
    ctx.set_variable("clarity_game_id", "br-battle-royale")
    ctx.set_variable("alive_count", state.total_bots + 1)   # +1 はプレイヤー自身
    ctx.set_variable("elim_count", 0)
    ctx.show_dialogue([
        {"speaker": "オペレーター", "text": "ゼロポイント島へ突入！SPACEで降下して装備を集め、精鋭BOTを撃破しビクロイを掴め！", "portrait": "🪂", "accentColor": "#38bdf8", "mood": "determined", "duration": 4.4},
    ], mode="comms", dialogue_id="br_intro")

def on_update(self, ctx, dt, collisions, state):
    state.elapsed = getattr(state, "elapsed", 0.0) + min(0.05, max(0.001, dt))
    # 毎フレーム呼ばれる更新処理（dt は前フレームからの経過秒数）
    # バトルバスを西→東へ飛行させる
    bus_parts = ctx.scene.find_by_tag("bus_part")
    if len(bus_parts) > 0:
        bus_body = ctx.scene.get("br_battle_bus")
        if bus_body is None or bus_body.transform.x < 68.0:
            dx = 7.5 * dt
            for bp in bus_parts:
                bp.transform.x = bp.transform.x + dx
    if state.finished:
        return
    # 生存人数と撃破数を計算して UI 変数に反映
    bots_alive = len(ctx.scene.find_by_tag("enemy"))
    player_alive = ctx.scene.find_one_by_tag("player") is not None
    elims = max(0, state.total_bots - bots_alive)
    ctx.set_variable("alive_count", bots_alive + (1 if player_alive else 0))
    ctx.set_variable("elim_count", elims)
    if elims > getattr(state, "last_elims", 0):
        state.last_elims = elims
        if elims == 1:
            ctx.unlock_achievement({
                "id": "br_first_elim",
                "title": "ファーストエリミネーション",
                "description": "最初のBOTを撃破した",
                "icon": "🎯",
            }, "br-battle-royale")
        if bots_alive == 1 and not getattr(state, "final_duel_shown", False):
            state.final_duel_shown = True
            ctx.scene.set_environment({
                "skyPreset": "sunset",
                "backgroundColor": "#7c2d12",
                "fogEnabled": True,
                "fogColor": "#9a3412",
                "fogNear": 55,
                "fogFar": 210,
                "ambientIntensity": 0.85,
            })
            ctx.show_dialogue([
                {"speaker": "オペレーター", "text": "残り敵1体！最後の決戦だ！ストームに気をつけて勝利を決めろ！", "portrait": "🔥", "accentColor": "#f97316", "mood": "determined", "duration": 3.8},
            ], mode="comms", dialogue_id="br_final_duel")
    # 敵が0人になり自分が残っていれば勝利！
    if bots_alive == 0 and player_alive:
        state.finished = True
        ctx.sound.play_clear()
        clear_time = round(state.elapsed, 2)
        hp_val = int(ctx.get_variable("player_hp") or 100)
        score = elims * 500 + hp_val * 8 + max(0, int(1000 - clear_time * 4))
        rank = "S" if (elims >= state.total_bots and hp_val >= 50) else ("A" if elims >= 2 else "B")
        achs = [{"id": "br_victory", "title": "VICTORY ROYALE!", "description": "島で最後の1人になった", "icon": "👑"}]
        if hp_val >= 80:
            achs.append({"id": "br_high_hp", "title": "圧倒的制圧", "description": "高HPを保ってビクロイ達成", "icon": "🛡️"})
        ctx.set_result({
            "gameId": "br-battle-royale",
            "title": "VICTORY ROYALE!",
            "subtitle": f"撃破数 {elims} ｜ 残りHP {hp_val}",
            "outcome": "clear",
            "rank": rank,
            "score": score,
            "timeSeconds": clear_time,
            "stats": [
                {"label": "撃破数", "value": f"{elims} ELIM"},
                {"label": "残HP", "value": hp_val},
            ],
            "achievements": achs,
            "unlockedReward": "ビクロイ王冠＆ランクXP称号",
        })
        ctx.set_hud({"phase": "clear", "score": score, "message": "VICTORY ROYALE!"})
`;

export const BR_ROYALE_PLAYER_SCRIPT = `# === Blocka Royale プレイヤー制御（武器・バス降下・ルート・リロード） ===
# 役割: 1:AR / 2:SG / 3:SMG の射撃とリロード、バトルバス降下、自動ルート回収を担当
# 改造ヒント:
#   - 弾数を増やす → MAG_SIZES の数値を変更
#   - リロードを速くする → RELOAD_TIMES の秒数を小さくする
#   - 武器の威力・連射速度 → on_update 下部の slot == 1/2/3 ブロックを変更
import math

# 武器スロットごとのマガジン弾数（1: AR / 2: SG / 3: SMG）
MAG_SIZES = {1: 30, 2: 6, 3: 32}
# 武器スロットごとのリロード所要時間（秒）
RELOAD_TIMES = {1: 1.45, 2: 1.65, 3: 1.25}

# レア度番号を表示用ラベルに変換するヘルパー
def _tier_label(tier):
    if tier >= 3:
        return "金★"
    if tier == 2:
        return "紫"
    return "緑"

# 現在の装備・レア度・残弾（またはリロード秒数）を画面下部 HUD に同期する
def _sync_weapon_hud(ctx, state):
    s = state.weapon_slot
    t1 = _tier_label(state.tiers[1])
    t2 = _tier_label(state.tiers[2])
    t3 = _tier_label(state.tiers[3])
    w1 = f"[1] AR({t1})" if s != 1 else f"【1: AR({t1})】"
    w2 = f"[2] SG({t2})" if s != 2 else f"【2: SG({t2})】"
    w3 = f"[3] SMG({t3})" if s != 3 else f"【3: SMG({t3})】"
    ammo_map = getattr(state, "ammo", MAG_SIZES)
    cur_ammo = int(ammo_map.get(s, MAG_SIZES.get(s, 30)))
    max_ammo = int(MAG_SIZES.get(s, 30))
    reload_t = float(getattr(state, "reload_timer", 0.0))
    ctx.set_variable("weapon_slot", s)
    ctx.set_variable("weapon_tier", state.tiers[s])
    if reload_t > 0.0:
        ctx.set_variable("weapon_hud", f"🔄 リロード中... ({reload_t:.1f}s)  ·  {w1}  {w2}  {w3}")
    else:
        ctx.set_variable("weapon_hud", f"🔫 {w1}  {w2}  {w3}  · 弾 {cur_ammo}/{max_ammo} [R]  · V視点")

# プレイヤーの HP と Shield を回復し、上限値でクランプして HUD 変数へ反映
def _heal_player(player, ctx, hp_add, sh_add):
    h = getattr(player.components, "health", None)
    if h is None:
        return
    max_hp = float(getattr(h, "maxHp", 100))
    max_sh = float(getattr(h, "maxShield", 100))
    next_hp = min(max_hp, float(getattr(h, "hp", 100)) + hp_add)
    next_sh = min(max_sh, float(getattr(h, "shield", 0)) + sh_add)
    h.hp = next_hp
    h.shield = next_sh
    ctx.set_variable("player_hp", math.ceil(next_hp))
    ctx.set_variable("player_shield", math.ceil(next_sh))

# 宝箱・ラマ・撃破時に拾えるルートアイテムをシーンへ動的生成する
def _spawn_loot(ctx, state, name, x, y, z, color, shape="box3d", emissive=None):
    state.loot_seq = state.loot_seq + 1
    ctx.scene.add(create_entity({
        "id": f"br_drop_{state.loot_seq}",
        "name": name,
        "tag": "loot_pickup",
        "transform": {"x": x, "y": y, "z": z, "width": 0.95, "height": 0.95, "depth": 0.95},
        "renderable": {
            "type": shape,
            "color": color,
            "emissive": emissive or color,
            "emissiveIntensity": 1.15,
            "metalness": 0.45,
            "roughness": 0.25,
            "castShadow": False,
        },
        "isStatic": False,
        "isTrigger": True,
        "gravityScale": 0,
    }))

# 命中・回収・撃破時のパーティクル演出をまとめて出すヘルパー
def _emit_burst(ctx, x, y, z, color, count=10, speed=5.0):
    ctx.particles.emit({
        "x": x,
        "y": y,
        "z": z,
        "color": color,
        "count": count,
        "speedMin": 1.5,
        "speedMax": speed,
        "size": 0.22,
        "life": 0.45,
        "spreadZ": 2.5,
    })

# ゲーム開始時に1回だけ呼ばれ、装備状態とバス乗車位置を初期化する
def on_start(self, ctx, state):
    state.cooldown = 0.0
    state.weapon_slot = 1
    state.tiers = {1: 1, 2: 1, 3: 1}
    state.ammo = {1: MAG_SIZES[1], 2: MAG_SIZES[2], 3: MAG_SIZES[3]}
    state.reload_timer = 0.0
    state.reload_slot = 0
    state.fire_seq = 0
    state.bus_phase = "riding"
    state.bus_timer = 0.0
    state.toast_timer = 0.0
    state.loot_seq = 0
    bus = ctx.scene.get("br_battle_bus")
    if bus is not None:
        self.transform.x = bus.transform.x
        self.transform.y = bus.transform.y - 2.6
        self.transform.z = bus.transform.z
        self.gravityScale = 0
        self.vx = 0
        self.vy = 0
        self.vz = 0
    ctx.set_variable("bus_phase", "riding")
    ctx.set_variable("weapon_fired_at", 0)
    ctx.set_variable("royale_banner", "🚌 SPACE でバトルバスから降下！")
    _sync_weapon_hud(ctx, state)

# 毎フレーム呼ばれる更新処理（dt は経過秒数）
def on_update(self, ctx, dt, collisions, state):
    if not hasattr(state, "ammo"):
        state.ammo = {1: MAG_SIZES[1], 2: MAG_SIZES[2], 3: MAG_SIZES[3]}
    if not hasattr(state, "reload_timer"):
        state.reload_timer = 0.0
    if not hasattr(state, "reload_slot"):
        state.reload_slot = 0

    if state.toast_timer > 0.0:
        state.toast_timer = max(0.0, state.toast_timer - dt)
        if state.toast_timer == 0.0 and state.bus_phase == "landed":
            ctx.set_variable("royale_banner", "")

    # 武器切替（1: AR / 2: SG / 3: SMG）
    next_slot = 0
    if ctx.input.was_pressed("Digit1"):
        next_slot = 1
    elif ctx.input.was_pressed("Digit2"):
        next_slot = 2
    elif ctx.input.was_pressed("Digit3"):
        next_slot = 3
    if next_slot > 0 and next_slot != state.weapon_slot:
        state.weapon_slot = next_slot
        state.reload_timer = 0.0
        state.reload_slot = 0
        ctx.sound.play_tone(520 + next_slot * 70, 620, 0.05, "triangle", 0.09)
        _sync_weapon_hud(ctx, state)

    # 1) バトルバス降下フェーズ
    if state.bus_phase == "riding":
        state.bus_timer = state.bus_timer + dt
        bus = ctx.scene.get("br_battle_bus")
        if bus is not None:
            self.transform.x = bus.transform.x
            self.transform.y = bus.transform.y - 2.6
            self.transform.z = bus.transform.z
        self.gravityScale = 0
        self.vx = 0
        self.vy = 0
        self.vz = 0
        auto_drop = (bus is not None and bus.transform.x >= 6.0) or state.bus_timer >= 3.5
        drop_input = (
            ctx.input.was_pressed("Space")
            or ctx.input.is_down("Space")
            or ctx.input.was_pressed("KeyE")
        )
        if drop_input or auto_drop:
            state.bus_phase = "gliding"
            self.gravityScale = 0.28
            self.vy = -5.5
            ctx.set_variable("bus_phase", "gliding")
            ctx.set_variable("royale_banner", "🪂 グライダー降下中 — WASDで着地地点を選ぼう！")
            ctx.sound.play_tone(480, 180, 0.25, "sine", 0.16)
            _emit_burst(ctx, self.transform.x, self.transform.y, self.transform.z, "#38bdf8", 14, 6.0)
        return

    if state.bus_phase == "gliding":
        self.gravityScale = 0.28
        self.vx = self.vx * 1.45
        self.vz = self.vz * 1.45
        self.vy = min(-3.2, max(self.vy, -7.2))
        if self.grounded or self.transform.y <= 1.35:
            state.bus_phase = "landed"
            self.gravityScale = 1.0
            ctx.set_variable("bus_phase", "landed")
            ctx.set_variable("royale_banner", "⚔️ 着地完了！ラマや宝箱から装備を集めよう")
            state.toast_timer = 2.6
            ctx.sound.play_tone(180, 90, 0.14, "triangle", 0.15)
        return

    # 2) ルート拾得（回転＆2.6m以内で自動回収）
    for item in ctx.scene.find_by_tag("loot_pickup"):
        item.transform.rotationY = item.transform.rotationY + dt * 2.2
        dx = item.transform.x - self.transform.x
        dz = item.transform.z - self.transform.z
        dy = abs(item.transform.y - self.transform.y)
        if math.hypot(dx, dz) <= 2.6 and dy <= 3.0:
            nm = str(item.name)
            burst_col = "#38bdf8"
            if "Gold" in nm:
                state.tiers[1] = 3
                state.weapon_slot = 1
                burst_col = "#facc15"
                ctx.set_variable("royale_banner", "✨ 金レジェンド SCAR 獲得！（威力UP）")
            elif "Epic" in nm:
                state.tiers[2] = max(state.tiers[2], 2)
                state.tiers[3] = max(state.tiers[3], 2)
                burst_col = "#c084fc"
                ctx.set_variable("royale_banner", "💜 エピック武器 獲得！（SG/SMG強化）")
            elif "Medkit" in nm:
                _heal_player(self, ctx, 50, 50)
                burst_col = "#4ade80"
                ctx.set_variable("royale_banner", "❤️ メディキット +50 HP / +50 Shield！")
            elif "Big Shield" in nm:
                _heal_player(self, ctx, 20, 50)
                burst_col = "#38bdf8"
                ctx.set_variable("royale_banner", "🧪 ビッグシールド +50 Shield！")
            else:
                _heal_player(self, ctx, 0, 25)
                burst_col = "#22d3ee"
                ctx.set_variable("royale_banner", "🧪 ミニポーション +25 Shield！")
            _emit_burst(ctx, item.transform.x, item.transform.y, item.transform.z, burst_col, 12, 5.5)
            ctx.scene.remove(item.id)
            ctx.sound.play_coin()
            state.toast_timer = 2.6
            _sync_weapon_hud(ctx, state)

    # 3) 建築モード中は射撃しない
    build_mode = str(ctx.get_variable("build_mode") or "combat")
    if build_mode != "combat":
        return

    # 4) リロード中カウントダウン（完了で残弾を満タンに回復）
    slot = state.weapon_slot
    if state.reload_timer > 0.0:
        state.reload_timer = max(0.0, state.reload_timer - dt)
        if state.reload_timer <= 0.0:
            done_slot = state.reload_slot if state.reload_slot in MAG_SIZES else slot
            state.ammo[done_slot] = MAG_SIZES[done_slot]
            state.reload_slot = 0
            ctx.sound.play_tone(640, 960, 0.09, "sine", 0.12)
        _sync_weapon_hud(ctx, state)
        return

    # [R] キーで手動リロード（残弾が減っているときのみ開始）
    if ctx.input.was_pressed("KeyR") and state.ammo.get(slot, MAG_SIZES[slot]) < MAG_SIZES[slot]:
        state.reload_timer = RELOAD_TIMES[slot]
        state.reload_slot = slot
        ctx.sound.play_tone(320, 480, 0.08, "triangle", 0.1)
        _sync_weapon_hud(ctx, state)
        return

    # 5) 射撃入力とクールダウン判定（SGは単発、AR/SMGは押しっぱなし連射）
    state.cooldown = max(0.0, state.cooldown - dt)
    tier = state.tiers[slot]
    if slot == 2:
        fire_pressed = ctx.input.was_pressed("MouseLeft")
    else:
        fire_pressed = ctx.input.is_down("MouseLeft") or ctx.input.was_pressed("MouseLeft")
    if not fire_pressed or state.cooldown > 0.0:
        return

    # 弾切れ時は空撃ち音を出して自動でリロードを開始
    cur_ammo = int(state.ammo.get(slot, MAG_SIZES[slot]))
    if cur_ammo <= 0:
        state.reload_timer = RELOAD_TIMES[slot]
        state.reload_slot = slot
        ctx.sound.play_tone(180, 120, 0.05, "square", 0.08)
        _sync_weapon_hud(ctx, state)
        return

    # 武器スロットごとの連射間隔・威力・射程・散弾パターン・SE・画面揺れ
    if slot == 1:
        state.cooldown = 0.15
        dmg = 24 + (tier - 1) * 5
        max_dist = 85.0
        pellets = [(0.0, 0.0)]
        freq_a, freq_b = 420, 140
        shake = 0.05
    elif slot == 2:
        state.cooldown = 0.68
        dmg = 14 + (tier - 1) * 3
        max_dist = 24.0
        pellets = [(0.0, 0.0), (-0.055, 0.015), (0.055, 0.015), (-0.03, -0.045), (0.03, -0.045)]
        freq_a, freq_b = 170, 55
        shake = 0.14
    else:
        state.cooldown = 0.085
        dmg = 14 + (tier - 1) * 3
        max_dist = 45.0
        alt = 0.02 if (state.fire_seq % 2 == 0) else -0.02
        pellets = [(alt, 0.01)]
        freq_a, freq_b = 580, 260
        shake = 0.035

    state.ammo[slot] = max(0, cur_ammo - 1)
    if state.ammo[slot] == 0:
        state.reload_timer = RELOAD_TIMES[slot]
        state.reload_slot = slot
    state.fire_seq = state.fire_seq + 1
    ctx.set_variable("weapon_fired_at", int(ctx.get_variable("weapon_fired_at") or 0) + 1)
    _sync_weapon_hud(ctx, state)
    ctx.sound.play_tone(freq_a, freq_b, 0.07, "square" if slot == 2 else "triangle", 0.1)

    aim = ctx.get_camera_aim_ray()
    yaw = ctx.get_camera_yaw()
    if aim is not None:
        origin = aim["origin"]
        base_dir = aim["direction"]
    else:
        origin = {
            "x": self.transform.x,
            "y": self.transform.y + self.transform.height * 0.35,
            "z": self.transform.z,
        }
        base_dir = {"x": -math.sin(yaw), "y": 0.0, "z": -math.cos(yaw)}

    rx = math.cos(yaw)
    rz = -math.sin(yaw)
    any_hit = False
    any_defeat = False
    for ox, oy in pellets:
        dx = base_dir["x"] + rx * ox
        dy = base_dir["y"] + oy
        dz = base_dir["z"] + rz * ox
        ln = math.sqrt(dx * dx + dy * dy + dz * dz)
        if ln < 1e-6:
            continue
        direction = {"x": dx / ln, "y": dy / ln, "z": dz / ln}
        hit = ctx.raycast(origin, direction, {
            "maxDistance": max_dist,
            "excludeIds": [self.id],
            "excludeTriggers": True,
        })
        if hit is None:
            continue
        any_hit = True
        _emit_burst(ctx, hit.point.x, hit.point.y, hit.point.z, "#fde047", 4, 3.8)
        res = apply_damage(hit.entity, dmg, "player", ctx, {"attackerPos": origin})
        if res["defeated"]:
            any_defeat = True
            tn = str(hit.entity.name)
            hx, hz = hit.point.x, hit.point.z
            if "Slurp" in tn:
                _heal_player(self, ctx, 10, 20)
                _emit_burst(ctx, hx, 1.0, hz, "#22d3ee", 14, 6.0)
                ctx.set_variable("royale_banner", "🧪 スラープ樽で +20 Shield / +10 HP！")
                state.toast_timer = 2.4
            elif "Llama" in tn:
                _spawn_loot(ctx, state, "Gold SCAR (金)", hx - 0.8, 0.85, hz, "#facc15", "box3d")
                _spawn_loot(ctx, state, "Big Shield (+50)", hx + 0.9, 0.85, hz, "#38bdf8", "cylinder3d")
                _emit_burst(ctx, hx, 1.6, hz, "#e879f9", 20, 7.5)
                ctx.set_variable("royale_banner", "🦙 ラマ撃破！金SCAR＆ビッグシールド出現！")
                state.toast_timer = 2.8
            elif "Supply Drop" in tn:
                _spawn_loot(ctx, state, "Gold SCAR (金)", hx - 0.7, 0.85, hz, "#facc15", "box3d")
                _spawn_loot(ctx, state, "Medkit (+50)", hx + 0.9, 0.85, hz, "#22c55e", "box3d")
                ctx.set_variable("royale_banner", "📦 補給物資オープン！金装備ドロップ！")
                state.toast_timer = 2.8
            elif "Chest" in tn:
                if state.loot_seq % 2 == 0:
                    _spawn_loot(ctx, state, "Epic SMG (紫)", hx, 0.85, hz, "#a855f7", "box3d")
                else:
                    _spawn_loot(ctx, state, "Big Shield (+50)", hx, 0.85, hz, "#38bdf8", "cylinder3d")
                ctx.set_variable("royale_banner", "✨ 宝箱オープン！ルートを拾おう！")
                state.toast_timer = 2.4
            elif hit.entity.tag == "enemy":
                _spawn_loot(ctx, state, "Medkit (+50)", hit.entity.transform.x, 0.85, hit.entity.transform.z, "#22c55e", "box3d")
                ctx.set_variable("royale_banner", f"💥 {tn} を撃破！")
                state.toast_timer = 2.4

    if any_hit:
        ctx.shake_camera(0.18 if any_defeat else shake, 0.09)
`;

export function createMiniBattleRoyaleScene(): SceneJSON {
  const worldEntities: Entity[] = [];
  let partIdx = 0;

  const part = (
    name: string,
    tag: string,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    color: string,
    opts?: {
      type?: Entity['renderable']['type'];
      rotationX?: number;
      rotationY?: number;
      rotationZ?: number;
      isTrigger?: boolean;
      emissive?: string;
      emissiveIntensity?: number;
      metalness?: number;
      roughness?: number;
      opacity?: number;
      castShadow?: boolean;
      receiveShadow?: boolean;
      isStatic?: boolean;
      health?: {
        maxHp: number;
        onZeroEvent: string;
        team?: 'neutral' | 'enemy';
        damageParticle?: string;
      };
      id?: string;
      visualPreset?: Entity['renderable']['visualPreset'];
      visualAccent?: string;
    }
  ): Entity => {
    const ent = createEntity({
      id: opts?.id ?? `br_p_${partIdx++}`,
      name,
      tag,
      transform: {
        x,
        y,
        z,
        width,
        height,
        depth,
        rotationX: opts?.rotationX ?? 0,
        rotationY: opts?.rotationY ?? 0,
        rotationZ: opts?.rotationZ ?? 0,
      },
      renderable: {
        type: opts?.type ?? 'box3d',
        color,
        emissive: opts?.emissive,
        emissiveIntensity: opts?.emissiveIntensity,
        metalness: opts?.metalness ?? 0.08,
        roughness: opts?.roughness ?? 0.78,
        opacity: opts?.opacity,
        castShadow: opts?.castShadow ?? !opts?.isTrigger,
        receiveShadow: opts?.receiveShadow ?? !opts?.isTrigger,
        visualPreset: opts?.visualPreset,
        visualAccent: opts?.visualAccent,
      },
      isStatic: opts?.isStatic ?? true,
      isTrigger: opts?.isTrigger ?? false,
      components: opts?.health
        ? {
            health: {
              maxHp: opts.health.maxHp,
              hp: opts.health.maxHp,
              team: opts.health.team ?? 'neutral',
              invincibleTime: 0,
              destroyOnZero: true,
              onZeroEvent: opts.health.onZeroEvent,
              damageParticle: opts.health.damageParticle ?? '#fde047',
              showWorldHpBar: true,
            },
          }
        : undefined,
    });
    worldEntities.push(ent);
    return ent;
  };

  // ==================== 1. VIBRANT STYLIZED ISLAND, BEACH & OCEAN ====================
  part('Turquoise Ocean', 'water', 0, -1.35, -4, 240, 0.7, 240, '#06b6d4', {
    isTrigger: true,
    opacity: 0.9,
    roughness: 0.14,
    metalness: 0.12,
    castShadow: false,
    receiveShadow: true,
    id: 'br_ocean',
  });
  part('Golden Beach Border', 'terrain', 0, -0.88, -4, 114, 0.75, 114, '#f3d98b', {
    id: 'br_beach',
    roughness: 0.92,
    castShadow: false,
  });
  // Main vibrant Fortnite emerald-lime island ground
  part('Island Meadow', 'ground', 0, -0.5, -4, 96, 1.0, 96, '#4ea832', {
    id: 'br_ground',
    roughness: 0.88,
    castShadow: false,
  });
  // Bright grassy corner hillocks (stylized Fortnite terrain silhouette)
  part('North Hill', 'terrain', -28, 1.1, -30, 28, 3.2, 24, '#65c443', { roughness: 0.9 });
  part('East Hill', 'terrain', 32, 0.9, -28, 24, 2.8, 26, '#5ebb3b', { roughness: 0.9 });
  part('South West Knoll', 'terrain', -34, 0.65, 22, 22, 2.3, 20, '#65c443', { roughness: 0.9 });
  part('South East Knoll', 'terrain', 32, 0.6, 24, 20, 2.2, 18, '#5ebb3b', { roughness: 0.9 });

  // Cobblestone Town Plaza & Dirt Roads connecting all 3 POIs
  part('Clocktower Plaza', 'decor', 0, 0.02, -16, 18, 0.08, 16, '#cbd5e1', {
    isTrigger: true,
    roughness: 0.88,
  });
  part('Central Plaza Trim', 'decor', 0, 0.04, -16, 12, 0.06, 10, '#94a3b8', {
    isTrigger: true,
    roughness: 0.88,
  });
  part('Main South Road', 'decor', 0, 0.015, 6, 6.2, 0.06, 30, '#c29b61', {
    isTrigger: true,
    roughness: 0.96,
  });
  part('West House Road', 'decor', -11, 0.015, -2, 18, 0.06, 4.8, '#c29b61', {
    isTrigger: true,
    roughness: 0.96,
  });
  part('East Retail Road', 'decor', 11, 0.015, -4, 18, 0.06, 4.8, '#c29b61', {
    isTrigger: true,
    roughness: 0.96,
  });

  // ==================== 2. FLOATING BATTLE BUS OVERHEAD (y=27.5, z=14) ====================
  const bx = -18;
  const by = 27.5;
  const bz = 14;
  // Generalized high-craft 3D Battle Bus with swaying hot-air balloon & animated booster flames
  part('Battle Bus', 'bus_part', bx, by, bz, 11.2, 3.6, 4.2, '#1d4ed8', {
    id: 'br_battle_bus',
    isTrigger: true,
    isStatic: false,
    castShadow: false,
    visualPreset: 'battle_bus',
    visualAccent: '#facc15',
  });

  // White clouds drifting around sky
  const brClouds: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [-32, 31, -36, 18, 10],
    [28, 33, -32, 20, 11],
    [-26, 30, 8, 14, 9],
    [34, 32, 12, 16, 10],
  ];
  brClouds.forEach(([cx, cy, cz, cw, cd]) => {
    part('Sky Cloud', 'decor', cx, cy, cz, cw, 2.6, cd, '#ffffff', {
      type: 'box3d',
      isTrigger: true,
      opacity: 0.88,
      roughness: 1.0,
      castShadow: false,
    });
  });

  // ==================== 3. CENTRAL POI: TILTED-STYLE CLOCKTOWER (x=0, z=-16) ====================
  const tx = 0;
  const tz = -16;
  part('Tilted Clocktower', 'wall', tx, 11.0, tz, 7.0, 22.0, 7.0, '#b45309', {
    id: 'br_clocktower',
    visualPreset: 'clock_tower',
    visualAccent: '#1e293b',
    roughness: 0.82,
  });
  part('Tower Wood Ramp', 'wall', tx - 5.6, 1.7, tz + 1.2, 3.8, 0.45, 5.8, '#b45309', {
    rotationX: 0.56,
    health: { maxHp: 90, onZeroEvent: 'dropWood:25', damageParticle: '#d97706' },
  });

  // ==================== 4. WEST POI: PLEASANT PARK BLUE HOUSE (x=-20, z=-2) ====================
  const hx = -20;
  const hz = -2;
  part('Pleasant House Floor', 'wall', hx, 0.2, hz, 10.6, 0.4, 8.6, '#e2e8f0', { roughness: 0.85 });
  part('Pleasant House Body', 'wall', hx, 3.2, hz, 9.6, 5.6, 7.6, '#3b82f6', { roughness: 0.72 });
  // Pitched red-brown gable roof (left & right slopes)
  part('House Roof Left', 'wall', hx - 2.9, 6.9, hz, 6.2, 0.65, 8.8, '#9a3412', {
    rotationZ: 0.52,
    roughness: 0.8,
  });
  part('House Roof Right', 'wall', hx + 2.9, 6.9, hz, 6.2, 0.65, 8.8, '#9a3412', {
    rotationZ: -0.52,
    roughness: 0.8,
  });
  part('House Gable Peak', 'wall', hx, 7.0, hz, 3.2, 2.2, 7.4, '#3b82f6', { roughness: 0.72 });
  // White trim windows & front door
  part('House Front Door', 'decor', hx + 0.5, 1.6, hz + 3.86, 1.8, 2.8, 0.22, '#78350f', { isTrigger: true });
  for (const wx of [-2.8, 3.1]) {
    part('House Window Frame', 'decor', hx + wx, 2.6, hz + 3.84, 2.1, 1.9, 0.18, '#f8fafc', { isTrigger: true });
    part('House Window Glass', 'decor', hx + wx, 2.6, hz + 3.9, 1.6, 1.4, 0.15, '#7dd3fc', {
      isTrigger: true,
      emissive: '#38bdf8',
      emissiveIntensity: 0.25,
      roughness: 0.12,
    });
  }
  for (const wx of [-2.5, 2.5]) {
    part('House Upper Window', 'decor', hx + wx, 4.9, hz + 3.86, 1.7, 1.2, 0.18, '#bae6fd', { isTrigger: true });
  }
  // Porch awning & pillars + white picket fence
  part('House Porch Awning', 'decor', hx + 0.5, 3.2, hz + 5.1, 5.2, 0.35, 2.4, '#f8fafc', { isTrigger: true });
  for (const px of [-1.8, 2.8]) {
    part('Porch Pillar', 'wall', hx + px, 1.6, hz + 5.9, 0.35, 3.0, 0.35, '#f8fafc');
  }
  part('Yard Fence North', 'wall', hx, 0.75, hz - 7.0, 14.0, 1.1, 0.3, '#f8fafc', {
    health: { maxHp: 45, onZeroEvent: 'dropWood:15', damageParticle: '#f8fafc' },
  });
  part('Yard Fence West', 'wall', hx - 7.0, 0.75, hz, 0.3, 1.1, 14.0, '#f8fafc', {
    health: { maxHp: 45, onZeroEvent: 'dropWood:15', damageParticle: '#f8fafc' },
  });
  part('Yard Fence South L', 'wall', hx - 4.2, 0.75, hz + 7.0, 5.6, 1.1, 0.3, '#f8fafc', {
    health: { maxHp: 45, onZeroEvent: 'dropWood:15', damageParticle: '#f8fafc' },
  });

  // ==================== 5. EAST POI: RETAIL SHOP, GAS STATION & SNIPER WATCHTOWER ====================
  const rx = 20;
  const rz = -4;
  part('Retail Shop Body', 'wall', rx, 2.8, rz, 10.0, 5.2, 7.6, '#eab308', { roughness: 0.72 });
  part('Retail Roof Trim', 'wall', rx, 5.6, rz, 10.6, 0.55, 8.2, '#f8fafc', { roughness: 0.65 });
  // Red & white striped awning
  for (let i = 0; i < 5; i++) {
    part('Shop Awning Stripe', 'decor', rx - 4 + i * 2, 3.1, rz + 4.6, 2.0, 0.35, 2.2, i % 2 === 0 ? '#ef4444' : '#f8fafc', {
      rotationX: 0.28,
      isTrigger: true,
    });
  }
  // Glowing cyan neon roof sign
  part('Retail Neon Sign', 'decor', rx, 6.8, rz + 3.8, 6.6, 1.5, 0.45, '#22d3ee', {
    isTrigger: true,
    emissive: '#06b6d4',
    emissiveIntensity: 1.5,
  });
  // Gas station pumps
  for (const gx of [rx - 3.0, rx + 3.0]) {
    part('Gas Pump', 'prop', gx, 1.1, rz + 7.8, 0.9, 2.2, 0.9, '#ef4444', {
      metalness: 0.4,
      health: { maxHp: 60, onZeroEvent: 'dropMetal:25,score+100', damageParticle: '#f87171' },
    });
  }
  // Sniper watchtower + pre-built Fortnite wooden 1×1 fort & ramp
  const sx = 18;
  const sz = 12;
  part('Watchtower Base', 'wall', sx, 2.5, sz, 4.2, 5.0, 4.2, '#a16207', {
    health: { maxHp: 120, onZeroEvent: 'dropWood:40', damageParticle: '#d97706' },
  });
  part('Watchtower Platform', 'wall', sx, 5.2, sz, 5.4, 0.5, 5.4, '#b45309');
  part('Watchtower Parapet N', 'wall', sx, 6.1, sz - 2.4, 5.4, 1.3, 0.45, '#a16207');
  part('Watchtower Parapet W', 'wall', sx - 2.4, 6.1, sz, 0.45, 1.3, 5.4, '#a16207');
  part('Prebuilt Wood Ramp', 'wall', sx - 4.8, 2.4, sz, 4.6, 0.45, 3.6, '#b45309', {
    rotationZ: 0.62,
    health: { maxHp: 90, onZeroEvent: 'dropWood:25', damageParticle: '#d97706' },
  });
  // Pre-built starter battle cover walls near center
  part('Starter Cover Wall W', 'wall', -5.5, 1.5, 11.5, 4.0, 3.0, 0.45, '#b45309', {
    health: { maxHp: 80, onZeroEvent: 'dropWood:25', damageParticle: '#d97706' },
  });
  part('Starter Cover Ramp E', 'wall', 5.8, 1.2, 11.5, 3.8, 0.45, 4.4, '#b45309', {
    rotationX: 0.55,
    health: { maxHp: 80, onZeroEvent: 'dropWood:25', damageParticle: '#d97706' },
  });

  // ==================== 6. SIGNATURE FORTNITE LOOT: LLAMA, CHESTS, SUPPLY DROP, SLURP ====================
  // Iconic Purple-Pink-Cyan Loot Llama (single high-craft visual preset rig!)
  const lx = 0;
  const lz = 6;
  part('Loot Llama', 'prop', lx, 1.25, lz, 1.4, 2.5, 1.9, '#a855f7', {
    id: 'br_loot_llama',
    rotationY: Math.PI,
    visualPreset: 'loot_llama',
    visualAccent: '#ec4899',
    health: { maxHp: 60, onZeroEvent: 'dropWood:50,dropStone:50,dropMetal:50,score+300', damageParticle: '#e879f9' },
  });

  // 3 Glowing Golden Treasure Chests (GPU-instanced visual preset!)
  const chestSpots: ReadonlyArray<readonly [string, number, number, number, number]> = [
    ['Pleasant Chest', hx + 0.5, 0.85, hz + 5.2, 0],
    ['Clocktower Chest', tx + 4.8, 0.55, tz + 4.2, -0.45],
    ['Retail Tower Chest', sx, 5.95, sz, Math.PI],
  ];
  chestSpots.forEach(([label, cx, cy, cz, ry]) => {
    part(label, 'prop', cx, cy, cz, 1.4, 1.0, 1.0, '#f59e0b', {
      rotationY: ry,
      visualPreset: 'treasure_chest',
      visualAccent: '#fef08a',
      health: { maxHp: 40, onZeroEvent: 'dropWood:40,dropStone:30,dropMetal:20,score+200', damageParticle: '#fde047' },
    });
  });

  // Blue Supply Drop Crate + Swaying Golden Parachute Canopy
  const dx = 11;
  const dz = 6;
  part('Supply Drop', 'prop', dx, 1.0, dz, 2.0, 2.0, 2.0, '#0284c7', {
    id: 'br_supply_drop',
    visualPreset: 'supply_drop',
    visualAccent: '#facc15',
    health: { maxHp: 75, onZeroEvent: 'dropMetal:50,score+250', damageParticle: '#38bdf8' },
  });

  // Glowing Cyan Slurp Barrel Cluster near Retail Shop (GPU-instanced!)
  const slurpSpots: ReadonlyArray<readonly [number, number]> = [
    [rx - 6.8, rz + 3.2],
    [rx - 6.2, rz + 4.4],
    [rx - 7.4, rz + 4.2],
  ];
  slurpSpots.forEach(([sx0, sz0]) => {
    part('Slurp Barrel', 'prop', sx0, 0.78, sz0, 1.15, 1.55, 1.15, '#06b6d4', {
      visualPreset: 'slurp_barrel',
      visualAccent: '#22d3ee',
      health: { maxHp: 35, onZeroEvent: 'dropMetal:20,score+100', damageParticle: '#67e8f9' },
    });
  });

  // Harvestable Wooden Supply Crates (GPU-instanced!)
  const crateSpots: ReadonlyArray<readonly [number, number, number]> = [
    [tx - 5.2, tz + 5.8, 0.2],
    [tx - 6.9, tz + 5.3, -0.18],
    [rx + 6.4, rz + 3.2, 0.12],
    [hx + 6.4, hz - 3.6, -0.3],
  ];
  crateSpots.forEach(([cx0, cz0, ry], i) => {
    part(`Supply Crate ${i + 1}`, 'prop', cx0, 0.8, cz0, 1.6, 1.6, 1.6, '#b45309', {
      rotationY: ry,
      visualPreset: 'wooden_crate',
      visualAccent: '#78350f',
      health: { maxHp: 45, onZeroEvent: 'dropWood:25', damageParticle: '#d97706' },
    });
  });

  // ==================== 7. HARVESTABLE TREES, COASTAL SCENERY, BOULDERS & CONTAINERS ====================
  const treeSpots: ReadonlyArray<readonly [number, number, 'pine' | 'broad']> = [
    [-11, 14, 'pine'],
    [-16, 12, 'broad'],
    [-26, 11, 'pine'],
    [-12, -16, 'pine'],
    [-28, -16, 'broad'],
    [9, -22, 'pine'],
    [28, -18, 'pine'],
    [32, 6, 'broad'],
    [26, 18, 'pine'],
    [-4, -32, 'broad'],
  ];
  treeSpots.forEach(([x, z, kind], i) => {
    if (kind === 'pine') {
      part(`Harvest Pine ${i + 1}`, 'prop', x, 3.7, z, 3.6, 7.4, 3.6, '#15803d', {
        rotationY: i * 0.9,
        visualPreset: 'stylized_pine',
        visualAccent: '#78350f',
        health: { maxHp: 50, onZeroEvent: 'dropWood:30', damageParticle: '#a16207' },
      });
    } else {
      part(`Harvest Tree ${i + 1}`, 'prop', x, 2.0, z, 1.05, 4.0, 1.05, '#78350f', {
        type: 'cylinder3d',
        health: { maxHp: 50, onZeroEvent: 'dropWood:30', damageParticle: '#a16207' },
      });
      part('Broadleaf Canopy', 'decor', x, 4.8, z, 4.2, 3.6, 4.2, '#22c55e', { type: 'sphere3d', isTrigger: true });
      part('Canopy Highlight', 'decor', x + 0.9, 5.5, z - 0.6, 2.8, 2.4, 2.8, '#4ade80', { type: 'sphere3d', isTrigger: true });
    }
  });

  // Beach Palm Trees, Headland Cliffs & Sailboats for cohesive island vista
  const beachPalms: ReadonlyArray<readonly [number, number, number]> = [
    [-46, 34, 0.3],
    [-38, 42, 1.6],
    [42, 38, 2.4],
    [48, -28, 0.8],
    [-46, -38, 2.1],
    [14, 44, 1.1],
  ];
  beachPalms.forEach(([px, pz, ry], i) => {
    part(`Beach Palm ${i + 1}`, 'decor', px, 3.8, pz, 4.4, 8.2, 4.4, '#16a34a', {
      rotationY: ry,
      isTrigger: true,
      visualPreset: 'palm_tree',
      visualAccent: '#92400e',
    });
  });

  const coastalCliffs: ReadonlyArray<readonly [number, number, number]> = [
    [-54, -44, 0.4],
    [54, -42, 1.5],
    [-55, 22, 2.2],
    [55, 26, 0.9],
  ];
  coastalCliffs.forEach(([cx0, cz0, ry], i) => {
    part(`Island Cliff ${i + 1}`, 'decor', cx0, 4.5, cz0, 12, 11, 10, '#c29b6c', {
      rotationY: ry,
      isTrigger: true,
      visualPreset: 'coastal_cliff',
      visualAccent: '#65a30d',
    });
  });

  const oceanBoats: ReadonlyArray<readonly [number, number, number]> = [
    [-72, 18, 0.6],
    [74, -18, 2.3],
    [12, -74, 1.2],
  ];
  oceanBoats.forEach(([sx0, sz0, ry], i) => {
    part(`Ocean Sailboat ${i + 1}`, 'decor', sx0, 1.9, sz0, 3.4, 6.2, 7.4, '#f8fafc', {
      rotationY: ry,
      isTrigger: true,
      castShadow: false,
      visualPreset: 'sailboat',
      visualAccent: '#0284c7',
    });
  });

  // Stone Boulders (harvestable for Stone)
  const rockSpots: ReadonlyArray<readonly [number, number, number]> = [
    [6.8, -6.2, 2.2],
    [-9.5, -6.5, 2.5],
    [-21, -18, 2.8],
    [13, -18, 2.4],
  ];
  rockSpots.forEach(([x, z, size], i) => {
    part(`Stone Boulder ${i + 1}`, 'prop', x, size * 0.42, z, size, size * 0.85, size * 0.92, '#64748b', {
      type: 'sphere3d',
      roughness: 0.92,
      health: { maxHp: 75, onZeroEvent: 'dropStone:30', damageParticle: '#cbd5e1' },
    });
  });

  // Colorful corrugated shipping containers (harvestable for Metal)
  const containers: ReadonlyArray<readonly [string, number, number, string, number]> = [
    ['Red Container', rx + 8.5, rz - 10, '#dc2626', 0],
    ['Blue Container', rx - 7.5, rz - 11.5, '#0284c7', 0.25],
    ['Orange Container', -11, 2.5, '#ea580c', Math.PI / 2],
  ];
  containers.forEach(([label, x, z, color, ry]) => {
    part(label, 'prop', x, 1.5, z, 5.2, 3.0, 2.4, color, {
      rotationY: ry,
      metalness: 0.55,
      roughness: 0.4,
      health: { maxHp: 100, onZeroEvent: 'dropMetal:30', damageParticle: '#94a3b8' },
    });
  });

  // Stylized Off-Road Buggy parked on main plaza road
  const cx = -3.8;
  const cz = -6.2;
  part('Offroad Buggy', 'prop', cx, 0.9, cz, 2.4, 1.4, 4.2, '#f97316', {
    metalness: 0.5,
    roughness: 0.35,
    health: { maxHp: 90, onZeroEvent: 'dropMetal:30', damageParticle: '#fb923c' },
  });
  part('Buggy Cab', 'decor', cx, 1.8, cz - 0.3, 2.1, 0.95, 2.2, '#0f172a', {
    isTrigger: true,
    metalness: 0.65,
    roughness: 0.2,
  });

  // Pre-placed Floor Loot Pickups (auto-pickup within 2.6m)
  const floorLoot: ReadonlyArray<readonly [string, string, number, number, string, Entity['renderable']['type']]> = [
    ['br_loot_mini', 'Mini Shield (+25)', -4, 14, '#22d3ee', 'cylinder3d'],
    ['br_loot_epic_smg', 'Epic SMG (紫)', -17, 3, '#a855f7', 'box3d'],
    ['br_loot_gold_scar', 'Gold SCAR (金)', 0, -10, '#facc15', 'box3d'],
    ['br_loot_big_shield', 'Big Shield (+50)', 15, 2, '#38bdf8', 'cylinder3d'],
  ];
  floorLoot.forEach(([id, label, x, z, color, shape]) => {
    part(label, 'loot_pickup', x, 0.85, z, 0.95, 0.95, 0.95, color, {
      id,
      type: shape,
      emissive: color,
      emissiveIntensity: 1.15,
      metalness: 0.45,
      roughness: 0.25,
      isTrigger: true,
      isStatic: false,
      castShadow: false,
    });
  });

  // ==================== 8. EXACTLY 3 STYLIZED 8-HEAD FORTNITE BOTS (tag: 'enemy') ====================
  const botConfigs: ReadonlyArray<{
    id: string;
    name: string;
    x: number;
    z: number;
    preset: 'beginner' | 'normal' | 'pro';
    fireInterval: number;
    aimSpreadDeg: number;
    character: CharacterAppearance;
  }> = [
    {
      id: 'br_bot_1',
      name: 'Neon Drift',
      x: -14,
      z: -8,
      preset: 'beginner',
      fireInterval: 1.2,
      aimSpreadDeg: 12,
      character: {
        presetId: 'br_neon_drift',
        proportions: 'heroic',
        skinColor: '#fbbf8f',
        shirtColor: '#f8fafc',
        pantsColor: '#1e293b',
        shoeColor: '#ec4899',
        accentColor: '#facc15',
        hairColor: '#f472b6',
        eyeColor: '#22d3ee',
        faceStyle: 'determined',
        hatStyle: 'cap',
        accessory: 'backpack',
        headScale: 1.0,
        bodyWidth: 1.0,
        limbLength: 1.05,
      },
    },
    {
      id: 'br_bot_2',
      name: 'Shadow Ops',
      x: 14,
      z: -10,
      preset: 'normal',
      fireInterval: 0.7,
      aimSpreadDeg: 6,
      character: {
        presetId: 'br_shadow_ops',
        proportions: 'heroic',
        skinColor: '#e2e8f0',
        shirtColor: '#111827',
        pantsColor: '#0f172a',
        shoeColor: '#991b1b',
        accentColor: '#ef4444',
        hairColor: '#1f2937',
        eyeColor: '#f43f5e',
        faceStyle: 'visor',
        hatStyle: 'helmet',
        accessory: 'sword',
        headScale: 1.0,
        bodyWidth: 1.04,
        limbLength: 1.05,
      },
    },
    {
      id: 'br_bot_3',
      name: 'Blue Striker',
      x: 0,
      z: -25,
      preset: 'pro',
      fireInterval: 0.45,
      aimSpreadDeg: 3,
      character: {
        presetId: 'br_blue_striker',
        proportions: 'heroic',
        skinColor: '#fed7aa',
        shirtColor: '#2563eb',
        pantsColor: '#1e3a8a',
        shoeColor: '#0f172a',
        accentColor: '#facc15',
        hairColor: '#38bdf8',
        eyeColor: '#facc15',
        faceStyle: 'determined',
        hatStyle: 'helmet',
        accessory: 'cape',
        headScale: 1.0,
        bodyWidth: 1.06,
        limbLength: 1.08,
      },
    },
  ];

  const bots = botConfigs.map((b) =>
    createEntity({
      id: b.id,
      name: b.name,
      tag: 'enemy',
      transform: { x: b.x, y: 1.0, z: b.z, width: 1.0, height: 2.0, depth: 1.0 },
      renderable: {
        type: 'character3d',
        color: b.character.shirtColor,
        character: b.character,
      },
      colliderShape: 'capsule',
      isStatic: false,
      gravityScale: 1,
      components: {
        health: {
          maxHp: 100,
          hp: 100,
          maxShield: 50,
          shield: 50,
          team: 'enemy',
          invincibleTime: 0,
          destroyOnZero: true,
          onZeroEvent: 'score+250,dropWood:30',
          showWorldHpBar: true,
        },
        botAI: {
          skillPreset: b.preset,
          moveSpeed: 5.5,
          sightRange: 44,
          attackRange: 28,
          fireInterval: b.fireInterval,
          aimSpreadDeg: b.aimSpreadDeg,
          buildOnHitChance: 0.65,
          buildCooldown: 6,
          damage: 10,
          targetTags: ['player'],
          showThoughtBubble: true,
        },
      },
    })
  );

  // ==================== 9. PURPLE STORM, CONTROLLER & PLAYER ====================
  const zone = createEntity({
    id: 'br_safe_zone',
    name: 'Purple Storm SafeZone',
    tag: 'zone',
    transform: { x: 0, y: 1, z: -6 },
    renderable: { type: 'empty', color: '#9333ea', visible: false },
    isStatic: true,
    isTrigger: true,
    components: {
      safeZone: {
        centerX: 0,
        centerZ: -6,
        startRadius: 42,
        endRadius: 8,
        waitSeconds: 8,
        shrinkSeconds: 50,
        damagePerSecond: 6,
        targetTags: ['player', 'enemy'],
        visualColor: '#9333ea',
      },
    },
  });

  const controller = createEntity({
    id: 'br_match_ctrl',
    name: 'MatchController',
    tag: 'controller',
    transform: { x: 0, y: 6, z: 0 },
    renderable: { type: 'empty', color: '#a855f7', visible: false },
    isStatic: true,
    isTrigger: true,
    components: {
      script: { enabled: true, language: 'python', code: BR_ROYALE_MATCH_CONTROLLER_SCRIPT },
    },
  });

  const player = createBrFpsPlayer('br', BR_ROYALE_PLAYER_SCRIPT, true);
  player.transform.x = -18;
  player.transform.y = 24.9;
  player.transform.z = 14;
  player.gravityScale = 0;
  player.renderable.character = {
    presetId: 'br_hero',
    proportions: 'heroic',
    skinColor: '#f5c7a3',
    shirtColor: '#2563eb',
    pantsColor: '#1e293b',
    shoeColor: '#f8fafc',
    accentColor: '#38bdf8',
    hairColor: '#f59e0b',
    eyeColor: '#0f172a',
    faceStyle: 'determined',
    hatStyle: 'back_cap',
    accessory: 'backpack',
    headScale: 1.0,
    bodyWidth: 1.0,
    limbLength: 1.0,
  };

  worldEntities.push(
    createEntity({
      id: 'br_center_beacon',
      name: 'ゼロポイント光柱',
      tag: 'vfx',
      transform: { x: 0, y: 12, z: 0, width: 2.8, height: 24, depth: 2.8 },
      renderable: {
        type: 'box3d',
        color: '#38bdf8',
        visualPreset: 'story_beacon',
        visualAccent: '#facc15',
      },
      isStatic: true,
      isTrigger: true,
    })
  );

  return {
    version: 2,
    environment: {
      ...DEFAULT_ENVIRONMENT,
      skyPreset: 'day',
      bgmPreset: 'royale',
      backgroundColor: '#5ec8ff',
      fogEnabled: true,
      fogColor: '#8ad8ff',
      fogNear: 55,
      fogFar: 175,
      ambientIntensity: 0.95,
    },
    variables: {
      player_hp: 100,
      player_shield: 100,
      wood: 60,
      stone: 20,
      metal: 10,
      alive_count: bots.length + 1,
      elim_count: 0,
      storm_status: 'ZONE WAIT 8s',
      build_mode: 'combat',
      prefer_shoulder_view: true,
      bus_phase: 'riding',
      weapon_slot: 1,
      weapon_tier: 1,
      weapon_fired_at: 0,
      royale_banner: '🚌 SPACE でバトルバスから降下！',
      weapon_hud: '🔫 【1: AR(緑)】  [2] SG(緑)  [3] SMG(緑)  · 弾 30/30 [R]  · V視点',
    },
    uiWidgets: [
      createUIWidget({ id: 'br_ch', type: 'crosshair', label: '+', x: 50, y: 50 }),
      createUIWidget({ id: 'br_storm', type: 'label', label: '⚡', x: 2, y: 18, color: 'rgba(107, 33, 168, 0.92)', textColor: '#f3e8ff', bindVariable: 'storm_status' }),
      createUIWidget({ id: 'br_map', type: 'minimap', label: 'Island', x: 82, y: 16, color: 'rgba(15, 23, 42, 0.88)', trackTag: 'wall', playerTag: 'player', markerTag: 'enemy' }),
      createUIWidget({ id: 'br_alive', type: 'label', label: '生存', x: 2, y: 25, color: 'rgba(15, 23, 42, 0.9)', textColor: '#f8fafc', bindVariable: 'alive_count' }),
      createUIWidget({ id: 'br_elims', type: 'label', label: '撃破', x: 2, y: 32, color: 'rgba(153, 27, 27, 0.92)', textColor: '#fecaca', bindVariable: 'elim_count' }),
      createUIWidget({ id: 'br_wood', type: 'label', label: '木', x: 2, y: 61, color: 'rgba(120, 53, 15, 0.92)', textColor: '#fde68a', bindVariable: 'wood' }),
      createUIWidget({ id: 'br_stone', type: 'label', label: '石', x: 11, y: 61, color: 'rgba(71, 85, 105, 0.92)', textColor: '#e2e8f0', bindVariable: 'stone' }),
      createUIWidget({ id: 'br_metal', type: 'label', label: '鉄', x: 20, y: 61, color: 'rgba(30, 41, 59, 0.92)', textColor: '#cbd5e1', bindVariable: 'metal' }),
      createUIWidget({ id: 'br_sh', type: 'bar', label: 'Shield', x: 2, y: 76, color: '#38bdf8', maxValue: 100, currentValue: 100, bindVariable: 'player_shield' }),
      createUIWidget({ id: 'br_hp', type: 'bar', label: 'HP', x: 2, y: 86, color: '#22c55e', maxValue: 100, currentValue: 100, bindVariable: 'player_hp' }),
      createUIWidget({ id: 'br_banner', type: 'label', label: '', x: 50, y: 12, fontSize: 15, color: 'rgba(30, 27, 75, 0.9)', textColor: '#fef08a', bindVariable: 'royale_banner' }),
      createUIWidget({ id: 'br_weapon', type: 'label', label: '', x: 50, y: 90, fontSize: 13, color: 'rgba(15, 23, 42, 0.92)', textColor: '#f8fafc', bindVariable: 'weapon_hud' }),
      createUIWidget({ id: 'br_hotbar', type: 'hotbar', hotbarMode: 'build', label: 'Build', x: 80, y: 82 }),
    ],
    entities: [...worldEntities, ...bots, zone, controller, player].map(serializeEntity),
  };
}
