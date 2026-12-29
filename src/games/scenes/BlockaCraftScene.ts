import {
  CHARACTER_PRESETS,
  DEFAULT_ENVIRONMENT,
  VOXEL_BLOCK_META,
  createEntity,
  createUIWidget,
  serializeEntity,
  type CharacterAppearance,
  type Entity,
  type SceneJSON,
  type VoxelBlockPreset,
} from '../../engine';

function getCharacterPresetAppearance(presetId: string): CharacterAppearance {
  const found = CHARACTER_PRESETS.find((p) => p.id === presetId);
  return { ...(found ? found.appearance : CHARACTER_PRESETS[0].appearance) };
}

export const BLOCKACRAFT_ADVENTURE_SCRIPT = `# === BlockaCraft 冒険スクリプト（剣攻撃・ノックバック・水中挙動・ゾーン表示） ===
# 役割: プレイヤー周囲のバイオーム表示、水中での浮上・減速、[E]キー剣攻撃と敵の近接被弾を制御
# 改造ヒント:
#   - 剣の攻撃力を変える → apply_damage(hit_enemy, 30, ...) の 30 を調整
#   - 吹き飛ばし力 → hit_enemy.vx = kx * 9.5 / hit_enemy.vy = 5.2 を変更
#   - 泳ぐ速さ → self.vy = 4.6 の数値を変更
import math

# プレイヤーの現在座標 (x, z) から今いるエリア名を判定するヘルパー
def _detect_zone(x, z):
    if -25 <= x <= -10 and -25 <= z <= -10:
        return "🏰 スケルトン要塞"
    if 9 <= x <= 25 and -25 <= z <= -8:
        return "🕳️ クリスタル洞窟"
    if -25 <= x <= -11 and z >= 0:
        return "🌲 古の森・苔の遺跡"
    if -6 <= x <= 20 and -6 <= z <= 18:
        return "🏘️ ブロッカタウン"
    return "⛰️ 広大ボクセル谷"

# ゲーム開始時に1回だけ呼ばれる初期化（ツールは slot=10 のツルハシから開始）
def on_start(self, ctx, state):
    state["cooldown"] = 0.0
    state["hurt_cd"] = 0.0
    state["sword_timer"] = 0.0
    state["was_underwater"] = False
    state["bubble_timer"] = 0.0
    state["all_cleared"] = False
    state["kills"] = 0
    state["elapsed"] = 0.0
    state["visited_cave"] = False
    state["visited_fortress"] = False
    state["elder_talked"] = False
    state["lord_slain"] = False
    state["total_enemies"] = len(ctx.scene.find_by_tag("enemy"))
    state["last_coins"] = len(ctx.scene.find_by_tag("coin"))
    ctx.set_variable("clarity_game_id", "native-blockacraft")
    ctx.set_variable("skeletons_left", state["total_enemies"])
    ctx.set_variable("player_hp", 100)
    ctx.set_variable("weapon_slot", 10)
    ctx.set_variable("weapon_tier", 2)
    ctx.set_variable("weapon_fired_at", 0)
    ctx.set_variable("player_underwater", False)
    ctx.set_hud({"message": "⛏️ 町・洞窟・要塞を冒険！左:掘る 右:置く [E]:剣攻撃 [F]:飛行 [1-9,0,-,=]:12種ブロック"})
    ctx.show_dialogue([
        {"speaker": "村長エルダー", "text": "よく来てくれた冒険者よ！北東のクリスタル洞窟と北西の要塞に骸骨たちが現れた。まずは要塞の黒曜石ポータルを封じてくれ！", "portrait": "🧙", "accentColor": "#38bdf8", "mood": "determined", "duration": 4.8},
    ], mode="comms", dialogue_id="mc_elder_intro")

# 毎フレーム呼ばれる更新処理（dt は前フレームからの経過秒数）
def on_update(self, ctx, dt, collisions, state):
    # 攻撃・被弾のクールダウンと、剣表示タイマーを減らす
    if state["cooldown"] > 0.0:
        state["cooldown"] = max(0.0, state["cooldown"] - dt)
    if state["hurt_cd"] > 0.0:
        state["hurt_cd"] = max(0.0, state["hurt_cd"] - dt)
    if state.get("sword_timer", 0.0) > 0.0:
        state["sword_timer"] = max(0.0, state["sword_timer"] - dt)
        if state["sword_timer"] <= 0.0:
            # 振り終わったらダイヤのツルハシ (slot=10) に戻す
            ctx.set_variable("weapon_slot", 10)

    hud = ctx.get_hud()
    if hud.get("phase", "playing") != "playing":
        return
    state["elapsed"] = state.get("elapsed", 0.0) + min(0.05, max(0.001, dt))

    px = self.transform.x
    py = self.transform.y
    pz = self.transform.z

    # 水中判定・青い視界フィルター・水泳操作
    in_water = False
    for w in ctx.scene.find_by_tag("water"):
        wt = w.transform
        if (
            abs(px - wt.x) <= wt.width * 0.5
            and abs(pz - wt.z) <= wt.depth * 0.5
            and py <= wt.y + wt.height * 0.5 + 0.25
            and py >= wt.y - wt.height * 0.5 - 1.5
        ):
            in_water = True
            break
    was_water = bool(state.get("was_underwater", False))
    if in_water != was_water:
        state["was_underwater"] = in_water
        ctx.set_variable("player_underwater", in_water)
        ctx.sound.play_tone(240 if in_water else 360, 140 if in_water else 540, 0.12, "sine", 0.14)
        ctx.particles.emit({
            "x": px,
            "y": py + 0.1,
            "z": pz,
            "count": 10,
            "color": "#38bdf8",
            "speed": 4.2,
            "size": 0.24,
            "life": 0.35,
            "gravity": -6.0,
        })
    if in_water:
        if self.vy < -2.2:
            self.vy = -2.2
        self.vx = self.vx * 0.90
        self.vz = self.vz * 0.90
        if ctx.input.is_down("Space"):
            self.vy = 4.6
            state["bubble_timer"] = state.get("bubble_timer", 0.0) + dt
            if state["bubble_timer"] >= 0.22:
                state["bubble_timer"] = 0.0
                ctx.particles.emit({
                    "x": px,
                    "y": py - 0.1,
                    "z": pz,
                    "count": 3,
                    "color": "#bae6fd",
                    "speed": 1.6,
                    "size": 0.16,
                    "life": 0.45,
                    "gravity": 3.5,
                })

    enemies = ctx.scene.find_by_tag("enemy")
    remaining = len(enemies)
    if ctx.get_variable("skeletons_left") != remaining:
        prev_rem = int(ctx.get_variable("skeletons_left") or state["total_enemies"])
        if remaining < prev_rem:
            state["kills"] = state.get("kills", 0) + (prev_rem - remaining)
            if state["kills"] >= 2 and int(ctx.get_variable("weapon_tier") or 2) < 3:
                ctx.set_variable("weapon_tier", 3)
                ctx.unlock_achievement({
                    "id": "mc_weapon_upgrade",
                    "title": "ダイヤ鍛造覚醒",
                    "description": "魔物を討伐し剣が Lv3 に強化された",
                    "icon": "⚔️",
                }, "native-blockacraft")
                ctx.show_dialogue([
                    {"speaker": "鍛冶屋ドワーフ", "text": "剣が馴染んできたな！威力アップ(Lv3)だ、そのままスケルトンロードを叩け！", "portrait": "⚒️", "accentColor": "#facc15", "mood": "happy", "duration": 3.8},
                ], mode="comms", dialogue_id="mc_blade_lv3")
        ctx.set_variable("skeletons_left", remaining)

    # スケルトンロード討伐チェック
    if not state.get("lord_slain", False) and ctx.scene.get("mc_skel_king") is None:
        state["lord_slain"] = True
        ctx.unlock_achievement({
            "id": "mc_lord_slayer",
            "title": "スケルトンロード討伐",
            "description": "要塞の魔王スケルトンロードを撃破した",
            "icon": "👑",
        }, "native-blockacraft")
        ctx.show_dialogue([
            {"speaker": "村長エルダー", "text": "なんと…スケルトンロードを討ち取ったか！残る骸骨も片付ければ村は救われるぞ！", "portrait": "🧙", "accentColor": "#facc15", "mood": "happy", "duration": 4.2},
        ], mode="comms", dialogue_id="mc_lord_down")

    # 村長NPC接近ヒント（初回のみ）
    elder = ctx.scene.get("mc_npc_elder")
    if elder is not None and not state.get("elder_talked", False):
        if math.hypot(px - elder.transform.x, pz - elder.transform.z) < 3.6:
            state["elder_talked"] = True
            ctx.show_dialogue([
                {"speaker": "村長エルダー", "text": "東の洞窟で鉱石と秘宝を、西の要塞で骸骨王を探してくれ！[E]でダイヤの剣が振れるぞ。", "portrait": "🧙", "accentColor": "#4ade80", "mood": "neutral", "duration": 4.2},
            ], mode="comms", dialogue_id="mc_elder_hint")

    # 秘宝（レリック）を拾うと HP を +25 回復
    coins = len(ctx.scene.find_by_tag("coin"))
    if coins < state["last_coins"]:
        state["last_coins"] = coins
        h = self.components.health
        if h is not None:
            h.hp = min(h.maxHp, h.hp + 25)

    # [E] キーでダイヤの剣スラッシュ（FPS 照準レイキャスト＋近接アシストでスケルトンを撃破）
    if ctx.input.was_pressed("KeyE") and state["cooldown"] <= 0.0:
        state["cooldown"] = 0.28
        state["sword_timer"] = 0.65
        ctx.set_variable("weapon_slot", 11)  # 11 = ダイヤの剣モデルに切り替え
        # weapon_fired_at を +1 するとレンダラーがスイングアニメーションを再生する
        ctx.set_variable("weapon_fired_at", int(ctx.get_variable("weapon_fired_at") or 0) + 1)
        aim = ctx.get_camera_aim_ray()
        if aim is not None:
            origin = {"x": aim["origin"]["x"], "y": aim["origin"]["y"], "z": aim["origin"]["z"]}
            direction = {"x": aim["direction"]["x"], "y": aim["direction"]["y"], "z": aim["direction"]["z"]}
        else:
            yaw = ctx.get_camera_yaw()
            origin = {"x": px, "y": py + 0.45, "z": pz}
            direction = {"x": -math.sin(yaw), "y": 0.0, "z": -math.cos(yaw)}

        ctx.particles.emit({
            "x": origin["x"] + direction["x"] * 1.4,
            "y": origin["y"] + direction["y"] * 1.4,
            "z": origin["z"] + direction["z"] * 1.4,
            "count": 10,
            "color": "#22d3ee",
            "speed": 6.5,
            "size": 0.26,
            "life": 0.32,
            "gravity": 0.0,
        })

        hit_enemy = None
        hit_pt = None
        hit = ctx.raycast(origin, direction, {"maxDistance": 16.0, "excludeIds": [self.id]})
        if hit is not None and hit.entity.tag == "enemy":
            hit_enemy = hit.entity
            hit_pt = {"x": hit.point.x, "y": hit.point.y, "z": hit.point.z}
        else:
            # 近接スラッシュ補正（5.5m 以内の前方にいるスケルトンへ命中）
            best_d = 5.5
            for e in enemies:
                dx = e.transform.x - px
                dy = e.transform.y - py
                dz = e.transform.z - pz
                dist = math.sqrt(dx * dx + dy * dy + dz * dz)
                if dist < best_d and dist > 0.01:
                    dot = (dx * direction["x"] + dz * direction["z"]) / max(0.01, math.sqrt(dx * dx + dz * dz))
                    if dot > 0.45:
                        best_d = dist
                        hit_enemy = e
                        hit_pt = {"x": e.transform.x, "y": e.transform.y + 0.4, "z": e.transform.z}

        if hit_enemy is not None:
            # 敵にダメージを与え、プレイヤーから外側へ吹き飛ばす（ノックバック）
            sword_dmg = 44 if int(ctx.get_variable("weapon_tier") or 2) >= 3 else 30
            apply_damage(hit_enemy, sword_dmg, "player", ctx, {"attackerPos": {"x": px, "y": py, "z": pz}})
            kdx = hit_enemy.transform.x - px
            kdz = hit_enemy.transform.z - pz
            kdist = math.sqrt(kdx * kdx + kdz * kdz)
            if kdist < 0.01:
                kx, kz = direction["x"], direction["z"]
                kn = max(0.01, math.sqrt(kx * kx + kz * kz))
                kx, kz = kx / kn, kz / kn
            else:
                kx, kz = kdx / kdist, kdz / kdist
            hit_enemy.vx = kx * 9.5
            hit_enemy.vy = 5.2
            hit_enemy.vz = kz * 9.5
            ctx.sound.play_hit()
            ctx.shake_camera(0.2, 0.12)
            if hit_pt is not None:
                ctx.particles.emit({
                    "x": hit_pt["x"],
                    "y": hit_pt["y"],
                    "z": hit_pt["z"],
                    "count": 12,
                    "color": "#67e8f9",
                    "speed": 6.0,
                    "size": 0.28,
                    "life": 0.36,
                    "gravity": -4.0,
                })
        else:
            ctx.sound.play_tone(520, 260, 0.09, "triangle", 0.08)

    # スケルトンの近接攻撃（即死ではなく HP ダメージ＋ノックバック）
    if state["hurt_cd"] <= 0.0:
        for e in enemies:
            dx = px - e.transform.x
            dy = py - e.transform.y
            dz = pz - e.transform.z
            dist = math.sqrt(dx * dx + dy * dy + dz * dz)
            if dist < 1.85:
                dmg = 22 if e.id == "mc_skel_king" else 14
                apply_damage(self, dmg, "enemy", ctx, {"attackerPos": {"x": e.transform.x, "y": e.transform.y, "z": e.transform.z}})
                state["hurt_cd"] = 0.85
                horiz = max(0.01, math.sqrt(dx * dx + dz * dz))
                self.vx = (dx / horiz) * 6.5
                self.vz = (dz / horiz) * 6.5
                self.vy = max(self.vy, 4.2)
                ctx.sound.play_hit()
                ctx.shake_camera(0.28, 0.18)
                break

    h_now = self.components.health
    if h_now is not None and ctx.get_variable("player_hp") != h_now.hp:
        ctx.set_variable("player_hp", h_now.hp)

    if remaining == 0 and state["total_enemies"] > 0 and not state["all_cleared"]:
        state["all_cleared"] = True
        ctx.sound.play_clear()
        ctx.scene.set_environment({
            "skyPreset": "morning",
            "backgroundColor": "#7dd3fc",
            "fogEnabled": True,
            "fogColor": "#fef3c7",
            "fogNear": 68,
            "fogFar": 225,
            "ambientIntensity": 1.05,
        })
        aura = ctx.scene.get("mc_fortress_aura")
        if aura is not None:
            aura.renderable.visible = False
        beacon = ctx.scene.get("mc_quest_beacon")
        if beacon is not None:
            beacon.renderable.color = "#4ade80"
            beacon.renderable.visualAccent = "#fef08a"
        ctx.unlock_achievement({
            "id": "mc_all_cleared",
            "title": "ブロッカタウンの英雄",
            "description": "すべてのスケルトンを討伐した",
            "icon": "🏆",
        }, "native-blockacraft")
        ctx.show_dialogue([
            {"speaker": "村長エルダー", "text": "おおっ、すべての骸骨を追い払ってくれたか！朝日とともに町に平和が戻ったぞ。自由に建築を楽しんでくれ！", "portrait": "🧙", "accentColor": "#4ade80", "mood": "happy", "duration": 5.0},
        ], mode="comms", dialogue_id="mc_victory_comms")
        ctx.set_hud({"message": "🏆 すべてのスケルトンを討伐した！要塞の秘宝ゴールへ向かおう！"})
        return

    zone = _detect_zone(px, pz)
    if zone == "🕳️ クリスタル洞窟" and not state.get("visited_cave", False):
        state["visited_cave"] = True
        ctx.unlock_achievement({
            "id": "mc_cave_found",
            "title": "洞窟探検家",
            "description": "雪冠のクリスタル洞窟に到達した",
            "icon": "💎",
        }, "native-blockacraft")
        ctx.show_dialogue([
            {"speaker": "村長エルダー", "text": "クリスタル洞窟に辿り着いたな！金やダイヤの鉱石を掘って装備を役立てよう。", "portrait": "💎", "accentColor": "#38bdf8", "mood": "surprised", "duration": 3.8},
        ], mode="comms", dialogue_id="mc_cave_intro")
    elif zone == "🏰 スケルトン要塞" and not state.get("visited_fortress", False):
        state["visited_fortress"] = True
        ctx.scene.set_environment({
            "skyPreset": "sunset",
            "backgroundColor": "#451a03",
            "fogEnabled": True,
            "fogColor": "#7c2d12",
            "fogNear": 48,
            "fogFar": 175,
            "ambientIntensity": 0.78,
        })
        ctx.unlock_achievement({
            "id": "mc_fortress_found",
            "title": "要塞突入",
            "description": "北西のスケルトン要塞に踏み込んだ",
            "icon": "🏰",
        }, "native-blockacraft")
        ctx.show_dialogue([
            {"speaker": "スケルトンロード", "text": "フハハ…愚かな人間め、この黒曜石要塞から生きて帰れると思うな！", "portrait": "☠️", "accentColor": "#a855f7", "side": "right", "mood": "angry", "duration": 4.2},
        ], mode="comms", dialogue_id="mc_fortress_intro")
    ctx.set_hud({"message": f"{zone} ｜ 💀 骸骨 残{remaining}体 ｜ 💎 秘宝 残{coins}個 ｜ [E]剣攻撃 [F]飛行"})
`;

/**
 * チュートリアル 13: BlockaCraft（広大ボクセル冒険ワールド）
 * 52×52 の破壊・建築可能な多バイオーム谷に、
 * レンガの町（広場噴水・民家・本棚の図書館・マグマ鍛冶屋・羊牧場）・
 * 雪冠のクリスタル洞窟（金＆ダイヤ鉱石脈・地底マグマ・骸骨兵）・
 * 石レンガ＆黒曜石のスケルトン要塞（ネザー風ポータル・スケルトンロード）・
 * 古の森の苔遺跡＆ジャンプ台・12種ホットバー・レーダーミニマップを統合。
 */
export function createNativeBlockaCraftScene(): SceneJSON {
  const entities: Entity[] = [];
  const placed = new Map<string, number>();
  let idx = 0;

  const keyOf = (x: number, y: number, z: number) => `${x},${y},${z}`;

  const addBlock = (
    x: number,
    y: number,
    z: number,
    preset: VoxelBlockPreset,
    replace = false
  ) => {
    const k = keyOf(x, y, z);
    const existingIndex = placed.get(k);
    if (existingIndex !== undefined) {
      if (!replace) return;
      entities[existingIndex] = createEntity({
        id: entities[existingIndex].id,
        name: VOXEL_BLOCK_META[preset].name,
        tag: 'voxel',
        transform: { x, y, z, width: 1, height: 1, depth: 1 },
        renderable: {
          type: 'box3d',
          color: VOXEL_BLOCK_META[preset].particleColor,
          blockPreset: preset,
        },
        isStatic: true,
      });
      return;
    }
    placed.set(k, entities.length);
    entities.push(
      createEntity({
        id: `mc_blk_${idx++}`,
        name: VOXEL_BLOCK_META[preset].name,
        tag: 'voxel',
        transform: { x, y, z, width: 1, height: 1, depth: 1 },
        renderable: {
          type: 'box3d',
          color: VOXEL_BLOCK_META[preset].particleColor,
          blockPreset: preset,
        },
        isStatic: true,
      })
    );
  };

  const removeBlockAt = (x: number, y: number, z: number) => {
    const k = keyOf(x, y, z);
    const existingIndex = placed.get(k);
    if (existingIndex === undefined) return;
    entities[existingIndex] = null as unknown as Entity;
    placed.delete(k);
  };

  const addDecorBlock = (
    id: string,
    name: string,
    tag: 'terrain' | 'decor' | 'water' | 'landmark',
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    color: string,
    opts?: {
      isTrigger?: boolean;
      opacity?: number;
      roughness?: number;
      emissive?: string;
      emissiveIntensity?: number;
      rotationY?: number;
      visualPreset?: Entity['renderable']['visualPreset'];
      visualAccent?: string;
    }
  ) => {
    entities.push(
      createEntity({
        id,
        name,
        tag,
        transform: { x, y, z, width, height, depth, rotationY: opts?.rotationY ?? 0 },
        renderable: {
          type: 'box3d',
          color,
          opacity: opts?.opacity,
          roughness: opts?.roughness ?? 0.92,
          emissive: opts?.emissive,
          emissiveIntensity: opts?.emissiveIntensity,
          castShadow: tag !== 'water' && tag !== 'decor',
          receiveShadow: tag !== 'water',
          visualPreset: opts?.visualPreset,
          visualAccent: opts?.visualAccent,
        },
        isStatic: true,
        isTrigger: opts?.isTrigger ?? false,
      })
    );
  };

  const GRID_MIN_X = -26;
  const GRID_MAX_X = 25;
  const GRID_MIN_Z = -26;
  const GRID_MAX_Z = 25;

  const riverCenterX = (z: number) => -8.2 + Math.sin(z * 0.14) * 1.5;

  // 52×52 破壊・建築可能な多バイオーム谷の高さマップ
  const getHeight = (x: number, z: number): number => {
    // 1. ブロッカタウン平坦エリア（町広場・民家・図書館・鍛冶屋・羊牧場）
    if (x >= -5 && x <= 19 && z >= -6 && z <= 17) return 0;
    // 2. 北西スケルトン要塞の高台プラトー
    if (x >= -24 && x <= -11 && z >= -24 && z <= -11) return 2;
    // 3. 洞窟入口前のアプローチ広場
    if (x >= 11 && x <= 18 && z >= -10 && z <= -7) return 0;

    // 4. 谷を蛇行する川
    const rDist = Math.abs(x - riverCenterX(z));
    if (rDist < 1.55) return -1;
    if (rDist < 2.35) return 0;

    // 5. 北東の雪冠クリスタル洞窟マウンテン（最大標高 y=8）
    const mx = x - 16.5;
    const mz = z + 16.5;
    const mDist = Math.hypot(mx, mz);
    if (mDist < 10.6) {
      if (mDist < 2.8) return 8;
      if (mDist < 4.8) return 7;
      if (mDist < 6.8) return 6;
      if (mDist < 8.6) return 4;
      return 2;
    }

    // 6. 西の森の緩やかな丘陵
    const hillWave =
      Math.sin(x * 0.2 + 0.5) * Math.cos(z * 0.19 - 0.3) * 1.5 +
      Math.cos((x - z) * 0.13) * 0.7;
    if (x <= -12 && z >= 0) {
      return Math.max(0, Math.min(2, Math.round(0.75 + hillWave * 0.55)));
    }
    if (z <= -13 && x >= -5 && x <= 6) {
      return Math.max(0, Math.min(3, Math.round(1.1 + hillWave * 0.6)));
    }
    return Math.max(0, Math.min(2, Math.round(0.25 + hillWave * 0.45)));
  };

  const heights = new Map<string, number>();
  for (let x = GRID_MIN_X; x <= GRID_MAX_X; x++) {
    for (let z = GRID_MIN_Z; z <= GRID_MAX_Z; z++) {
      heights.set(`${x},${z}`, getHeight(x, z));
    }
  }
  const hAt = (x: number, z: number) => heights.get(`${x},${z}`) ?? 0;

  // ==================== 1. 基本ボクセル地形（隙間ゼロ） ====================
  for (let x = GRID_MIN_X; x <= GRID_MAX_X; x++) {
    for (let z = GRID_MIN_Z; z <= GRID_MAX_Z; z++) {
      const h = hAt(x, z);
      const rDist = Math.abs(x - riverCenterX(z));
      const isRiverBed = h === -1;
      const isBank = !isRiverBed && rDist < 2.45;
      const isFortressPlateau = x >= -24 && x <= -11 && z >= -24 && z <= -11;
      const isSnowPeak = h >= 7;
      const isMountain = h >= 4 && h < 7;

      let topPreset: VoxelBlockPreset = 'grass';
      if (isRiverBed || isBank) topPreset = 'sand';
      else if (isSnowPeak) topPreset = 'snow';
      else if (isMountain) topPreset = (x + z) % 3 === 0 ? 'cobblestone' : 'stone';
      else if (isFortressPlateau) topPreset = (x + z) % 4 === 0 ? 'mossy_cobble' : 'stone_brick';

      addBlock(x, h, z, topPreset);

      // 周囲との段差側面を石・土で隙間なく埋める
      const minNeighbor = Math.min(
        hAt(x - 1, z),
        hAt(x + 1, z),
        hAt(x, z - 1),
        hAt(x, z + 1)
      );
      const fillBottom = Math.max(-1, Math.min(h - 1, minNeighbor));
      for (let fy = h - 1; fy >= fillBottom; fy--) {
        addBlock(x, fy, z, h >= 3 || isFortressPlateau ? 'stone' : 'dirt');
      }
    }
  }

  // 蛇行する川の水面
  for (let z = GRID_MIN_Z; z <= GRID_MAX_Z; z += 4) {
    const cx = riverCenterX(z + 1.5);
    addDecorBlock(
      `mc_river_water_${z}`,
      'River Water',
      'water',
      cx,
      -0.25,
      z + 1.5,
      5.2,
      0.5,
      4.4,
      '#38bdf8',
      { isTrigger: true, opacity: 0.72, roughness: 0.15 }
    );
  }

  // ==================== 2. 🕳️ クリスタル洞窟（北東の山腹に掘られた実在の地下空洞） ====================
  // 洞窟の床（y=0）と天井・岩壁を整え、内部（y=1..4）をくり抜く
  for (let cx = 11; cx <= 21; cx++) {
    for (let cz = -21; cz <= -10; cz++) {
      // 床面は石と苔丸石
      const isLavaPool = (cx === 19 || cx === 20) && (cz === -18 || cz === -17);
      addBlock(cx, 0, cz, isLavaPool ? 'lava' : (cx + cz) % 4 === 0 ? 'mossy_cobble' : 'stone', true);

      // 内部空間 y=1..4 をくり抜き（入口通路も含む）
      const isInnerRoom = cx >= 12 && cx <= 20 && cz >= -20 && cz <= -11;
      const isEntranceTunnel = cx >= 13 && cx <= 16 && cz >= -11 && cz <= -8;
      if (isInnerRoom || isEntranceTunnel) {
        const ceilingY = isEntranceTunnel ? 3 : 4;
        for (let cy = 1; cy <= ceilingY; cy++) {
          removeBlockAt(cx, cy, cz);
        }
        // 天井を石で塞ぐ（山の高さが足りなければ蓋をする）
        addBlock(cx, ceilingY + 1, cz, (cx + cz) % 3 === 0 ? 'mossy_cobble' : 'stone');
      } else {
        // 洞窟の岩壁を y=1..4 までしっかり積む
        for (let wy = 1; wy <= 4; wy++) {
          addBlock(cx, wy, cz, (cx + wy + cz) % 5 === 0 ? 'mossy_cobble' : 'stone');
        }
      }
    }
  }
  // 入口アーチ（z=-9, x=12..17）を苔丸石＆グロウストーンランタンで演出
  for (let ey = 1; ey <= 4; ey++) {
    addBlock(12, ey, -9, 'mossy_cobble', true);
    addBlock(17, ey, -9, 'mossy_cobble', true);
  }
  for (let ex = 12; ex <= 17; ex++) {
    addBlock(ex, 4, -9, 'stone_brick', true);
  }
  addBlock(12, 3, -8, 'glowstone', true);
  addBlock(17, 3, -8, 'glowstone', true);
  // 洞窟入口の通路内（z=-9..-8）を確実に開通
  for (let ex = 13; ex <= 16; ex++) {
    for (let ey = 1; ey <= 3; ey++) {
      removeBlockAt(ex, ey, -9);
      removeBlockAt(ex, ey, -8);
    }
    addBlock(ex, 0, -9, 'cobblestone', true);
    addBlock(ex, 0, -8, 'cobblestone', true);
  }
  // 洞窟内の吊りグロウストーン＆鉱石脈（金鉱石・ダイヤ鉱石を壁に埋め込み！）
  addBlock(14, 4, -13, 'glowstone', true);
  addBlock(18, 4, -15, 'glowstone', true);
  addBlock(14, 4, -18, 'glowstone', true);
  const caveOres: ReadonlyArray<readonly [number, number, number, VoxelBlockPreset]> = [
    [11, 1, -13, 'gold_ore'],
    [11, 2, -14, 'gold_ore'],
    [11, 1, -18, 'diamond_ore'],
    [11, 2, -19, 'diamond_ore'],
    [14, 1, -21, 'diamond_ore'],
    [15, 2, -21, 'diamond_ore'],
    [17, 1, -21, 'gold_ore'],
    [18, 2, -21, 'diamond_ore'],
    [21, 1, -14, 'gold_ore'],
    [21, 2, -15, 'gold_ore'],
    [21, 1, -19, 'diamond_ore'],
    [21, 2, -20, 'gold_ore'],
  ];
  for (const [ox, oy, oz, preset] of caveOres) {
    addBlock(ox, oy, oz, preset, true);
  }

  // ==================== 3. 🏘️ ブロッカタウン（広場噴水・レンガ民家・図書館・鍛冶屋・牧場） ====================
  // 3-A. 石畳の中央広場＆噴水（x: 2..8, z: 6..12）
  for (let px = 2; px <= 8; px++) {
    for (let pz = 6; pz <= 12; pz++) {
      addBlock(px, 0, pz, (px + pz) % 2 === 0 ? 'cobblestone' : 'stone_brick', true);
    }
  }
  // 広場から町施設・洞窟・橋への小道
  for (let z = -7; z <= 13; z++) {
    addBlock(9, 0, z, 'cobblestone', true);
  }
  for (let x = 10; x <= 14; x++) {
    addBlock(x, 0, -7, 'cobblestone', true);
  }
  for (let x = -5; x <= 10; x++) {
    addBlock(x, 0, 9, 'cobblestone', true);
  }
  // 中央噴水（x=5, z=9）
  for (let fx = 4; fx <= 6; fx++) {
    for (let fz = 8; fz <= 10; fz++) {
      if (fx === 5 && fz === 9) continue;
      addBlock(fx, 1, fz, 'stone_brick', true);
    }
  }
  addBlock(5, 1, 9, 'stone_brick', true);
  addBlock(5, 2, 9, 'glowstone', true);
  addDecorBlock('mc_town_fountain_water', 'Fountain Water', 'water', 5, 1.35, 9, 2.2, 0.35, 2.2, '#38bdf8', {
    isTrigger: true,
    opacity: 0.78,
    roughness: 0.12,
  });
  // 広場の四隅街灯
  for (const [lx, lz] of [[2, 6], [8, 6], [2, 12], [8, 12]] as const) {
    addBlock(lx, 1, lz, 'wood', true);
    addBlock(lx, 2, lz, 'wood', true);
    addBlock(lx, 3, lz, 'glowstone', true);
  }

  // 3-B. レンガ造りのタウンハウス（x: 11..16, z: 4..9）
  for (let dx = 0; dx <= 5; dx++) {
    for (let dz = 0; dz <= 5; dz++) {
      const bx = 11 + dx;
      const bz = 4 + dz;
      addBlock(bx, 0, bz, 'planks', true);
      const isEdge = dx === 0 || dx === 5 || dz === 0 || dz === 5;
      const isCorner = (dx === 0 || dx === 5) && (dz === 0 || dz === 5);
      const isDoor = dx === 0 && (dz === 2 || dz === 3);
      const isWindow =
        (dz === 5 && (dx === 2 || dx === 3)) ||
        (dz === 0 && (dx === 2 || dx === 3)) ||
        (dx === 5 && (dz === 2 || dz === 3));
      if (isEdge && !isDoor) {
        addBlock(bx, 1, bz, isCorner ? 'stone_brick' : 'brick', true);
        addBlock(bx, 2, bz, isCorner ? 'stone_brick' : isWindow ? 'glass' : 'brick', true);
        addBlock(bx, 3, bz, isCorner ? 'stone_brick' : 'brick', true);
      }
      if (isEdge) {
        addBlock(bx, 4, bz, 'wood', true);
      }
    }
  }
  for (let dx = 1; dx <= 4; dx++) {
    for (let dz = 1; dz <= 4; dz++) {
      addBlock(11 + dx, 4, 4 + dz, 'planks', true);
      if (dx >= 2 && dx <= 3 && dz >= 2 && dz <= 3) {
        addBlock(11 + dx, 5, 4 + dz, 'brick', true);
      } else {
        addBlock(11 + dx, 5, 4 + dz, 'wood', true);
      }
    }
  }
  // レンガの煙突＆室内照明
  addBlock(15, 6, 5, 'brick', true);
  addBlock(15, 7, 5, 'brick', true);
  addBlock(13, 3, 6, 'glowstone', true);

  // 3-C. 本棚ぎっしりの図書館＆エンチャント小屋（x: 11..16, z: -4..1）
  for (let dx = 0; dx <= 5; dx++) {
    for (let dz = 0; dz <= 5; dz++) {
      const bx = 11 + dx;
      const bz = -4 + dz;
      addBlock(bx, 0, bz, 'planks', true);
      const isEdge = dx === 0 || dx === 5 || dz === 0 || dz === 5;
      const isCorner = (dx === 0 || dx === 5) && (dz === 0 || dz === 5);
      const isDoor = dx === 0 && (dz === 2 || dz === 3);
      const isWindow =
        (dz === 0 && (dx === 2 || dx === 3)) ||
        (dz === 5 && (dx === 2 || dx === 3));
      if (isEdge && !isDoor) {
        addBlock(bx, 1, bz, isCorner ? 'wood' : 'planks', true);
        addBlock(bx, 2, bz, isCorner ? 'wood' : isWindow ? 'glass' : 'planks', true);
        addBlock(bx, 3, bz, isCorner ? 'wood' : 'planks', true);
      }
      if (isEdge) {
        addBlock(bx, 4, bz, 'wood', true);
      }
    }
  }
  for (let dx = 1; dx <= 4; dx++) {
    for (let dz = 1; dz <= 4; dz++) {
      const isSkylight = (dx === 2 || dx === 3) && (dz === 2 || dz === 3);
      addBlock(11 + dx, 4, -4 + dz, isSkylight ? 'glass' : 'planks', true);
    }
  }
  // 室内の本棚ウォール（bookshelf ブロック！）
  for (let dz = 1; dz <= 4; dz++) {
    addBlock(15, 1, -4 + dz, 'bookshelf', true);
    addBlock(15, 2, -4 + dz, 'bookshelf', true);
  }
  addBlock(12, 1, -3, 'bookshelf', true);
  addBlock(14, 1, -3, 'bookshelf', true);
  addBlock(13, 1, -1, 'obsidian', true);
  addBlock(13, 3, -1, 'glowstone', true);

  // 3-D. マグマ炉つき鍛冶屋（x: 2..7, z: -5..-1）
  for (let fx = 2; fx <= 7; fx++) {
    for (let fz = -5; fz <= -1; fz++) {
      addBlock(fx, 0, fz, 'stone_brick', true);
      const isBackOrSide = fz === -5 || fx === 2 || fx === 7;
      if (isBackOrSide) {
        addBlock(fx, 1, fz, 'cobblestone', true);
        addBlock(fx, 2, fz, fz === -5 && fx >= 4 && fx <= 5 ? 'stone_brick' : 'cobblestone', true);
        addBlock(fx, 3, fz, 'stone_brick', true);
      }
      addBlock(fx, 4, fz, 'stone_brick', true);
    }
  }
  // 安全な石縁に囲まれたマグマ溶鉱炉（lava）
  addBlock(4, 1, -4, 'lava', true);
  addBlock(5, 1, -4, 'lava', true);
  addBlock(3, 1, -4, 'stone_brick', true);
  addBlock(6, 1, -4, 'stone_brick', true);
  addBlock(4, 5, -4, 'cobblestone', true);
  addBlock(4, 6, -4, 'cobblestone', true);
  addBlock(2, 2, -1, 'glowstone', true);
  addBlock(7, 2, -1, 'glowstone', true);

  // 3-E. 柵つき羊牧場（x: -5..0, z: 2..7）
  for (let px = -5; px <= 0; px++) {
    for (let pz = 2; pz <= 7; pz++) {
      const isEdge = px === -5 || px === 0 || pz === 2 || pz === 7;
      if (!isEdge) continue;
      if (pz === 7 && (px === -3 || px === -2)) continue;
      const isPost = (px === -5 || px === 0) && (pz === 2 || pz === 7);
      addBlock(px, 1, pz, isPost ? 'wood' : 'planks', true);
      if (isPost) {
        addBlock(px, 2, pz, 'glowstone', true);
      }
    }
  }

  // ==================== 4. 🌉 2 本の橋（南の木橋＆北の要塞石橋） ====================
  // 南の木橋（町 ↔ 西の森、z: 5..7, x: -11..-6）
  for (let bx = -11; bx <= -6; bx++) {
    for (let bz = 5; bz <= 7; bz++) {
      addBlock(bx, 1, bz, 'planks', true);
      if ((bz === 5 || bz === 7) && (bx === -11 || bx === -6)) {
        addBlock(bx, 2, bz, 'wood', true);
        addBlock(bx, 3, bz, 'glowstone', true);
      }
    }
  }
  // 北の石橋（町北側 ↔ スケルトン要塞、z: -14..-12, x: -11..-4）
  for (let bx = -11; bx <= -5; bx++) {
    for (let bz = -14; bz <= -12; bz++) {
      addBlock(bx, 2, bz, 'stone_brick', true);
      if ((bz === -14 || bz === -12) && (bx === -11 || bx === -8 || bx === -5)) {
        addBlock(bx, 3, bz, 'stone_brick', true);
        addBlock(bx, 4, bz, 'glowstone', true);
      }
    }
  }
  // 東側アプローチ階段（y=0 -> 1 -> 2）
  for (let bz = -14; bz <= -12; bz++) {
    addBlock(-4, 1, bz, 'stone_brick', true);
    addBlock(-3, 0, bz, 'cobblestone', true);
  }

  // ==================== 5. 🏰 黒曜石と石レンガのスケルトン要塞（x: -23..-12, z: -23..-12, baseY=2） ====================
  const fx0 = -23;
  const fx1 = -12;
  const fz0 = -23;
  const fz1 = -12;
  const fy0 = 2;

  // 外周城壁（石レンガ＋苔丸石＋胸壁）
  for (let x = fx0; x <= fx1; x++) {
    for (let z = fz0; z <= fz1; z++) {
      const isWall = x === fx0 || x === fx1 || z === fz0 || z === fz1;
      if (!isWall) continue;
      // 東門（石橋側）＆南門（森側）を開口
      const isEastGate = x === fx1 && z >= -18 && z <= -16;
      const isSouthGate = z === fz1 && x >= -19 && x <= -17;
      for (let wy = 1; wy <= 4; wy++) {
        if ((isEastGate || isSouthGate) && wy <= 3) continue;
        const preset: VoxelBlockPreset = (x + wy + z) % 5 === 0 ? 'mossy_cobble' : 'stone_brick';
        addBlock(x, fy0 + wy, z, preset, true);
      }
      // 胸壁（ギザギザの城壁上部）
      if ((x + z) % 2 === 0) {
        addBlock(x, fy0 + 5, z, 'stone_brick', true);
      }
    }
  }
  // 4隅の見張り塔（高さ y=9 + 頂上にマグマ＆グロウストーン篝火！）
  const fortressCorners: ReadonlyArray<readonly [number, number]> = [
    [fx0, fz0],
    [fx1 - 2, fz0],
    [fx0, fz1 - 2],
    [fx1 - 2, fz1 - 2],
  ];
  for (const [tx, tz] of fortressCorners) {
    for (let dx = 0; dx <= 2; dx++) {
      for (let dz = 0; dz <= 2; dz++) {
        const isEdge = dx === 0 || dx === 2 || dz === 0 || dz === 2;
        if (isEdge) {
          for (let wy = 1; wy <= 6; wy++) {
            addBlock(tx + dx, fy0 + wy, tz + dz, wy === 6 ? 'obsidian' : 'stone_brick', true);
          }
        }
        addBlock(tx + dx, fy0 + 6, tz + dz, 'stone_brick', true);
      }
    }
    addBlock(tx + 1, fy0 + 7, tz + 1, 'lava', true);
  }

  // 中庭の「黒曜石の古代ポータル」（x: -20..-16, y: 3..7, z: -21）
  for (let px = -20; px <= -16; px++) {
    for (let py = 1; py <= 5; py++) {
      const isFrame = px === -20 || px === -16 || py === 1 || py === 5;
      if (isFrame) {
        addBlock(px, fy0 + py, -21, 'obsidian', true);
      }
    }
  }
  addDecorBlock(
    'mc_obsidian_portal_core',
    'Obsidian Portal Gate',
    'landmark',
    -18,
    fy0 + 3,
    -21,
    2.9,
    2.9,
    0.35,
    '#a855f7',
    { isTrigger: true, opacity: 0.72, emissive: '#9333ea', emissiveIntensity: 1.5 }
  );
  // 要塞宝物庫の鉱石ブロック（隠し財宝！）
  addBlock(-21, fy0 + 1, -18, 'gold_ore', true);
  addBlock(-21, fy0 + 2, -18, 'diamond_ore', true);
  addBlock(-21, fy0 + 1, -17, 'diamond_ore', true);
  addBlock(-14, fy0 + 1, -21, 'gold_ore', true);

  // ==================== 6. 🌲 古の森の苔遺跡 ＆ オーク・パインの木々 ====================
  // 苔むした古代遺跡（x: -20..-16, z: 11..15）
  const ruinBaseY = hAt(-18, 13);
  for (let rx = -20; rx <= -16; rx++) {
    for (let rz = 11; rz <= 15; rz++) {
      addBlock(rx, ruinBaseY, rz, (rx + rz) % 2 === 0 ? 'mossy_cobble' : 'stone_brick', true);
    }
  }
  for (const [px, pz, h] of [[-20, 11, 4], [-16, 11, 3], [-20, 15, 3], [-16, 15, 4]] as const) {
    for (let py = 1; py <= h; py++) {
      addBlock(px, ruinBaseY + py, pz, py === h ? 'glowstone' : 'mossy_cobble', true);
    }
  }
  // 遺跡横のジャンプ台（森の木々の上へ大ジャンプ！）
  entities.push(
    createEntity({
      id: 'mc_forest_jumppad',
      name: 'Forest Launch Pad',
      tag: 'gimmick',
      transform: { x: -14, y: hAt(-14, 13) + 0.75, z: 13, width: 2.2, height: 0.5, depth: 2.2 },
      renderable: {
        type: 'cylinder3d',
        color: '#22d3ee',
        emissive: '#06b6d4',
        emissiveIntensity: 0.7,
      },
      isStatic: true,
      components: {
        jumpPad: { bounceForce: 15.5 },
      },
    })
  );

  // オークの木ビルダー
  const buildOakTree = (tx: number, tz: number, trunkH = 3) => {
    const baseY = hAt(tx, tz);
    if (baseY < 0 || baseY >= 4) return;
    for (let dy = 1; dy <= trunkH; dy++) {
      addBlock(tx, baseY + dy, tz, 'wood');
    }
    const crownY = baseY + trunkH;
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
        if (dx === 0 && dz === 0) continue;
        addBlock(tx + dx, crownY, tz + dz, 'leaves');
      }
    }
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        addBlock(tx + dx, crownY + 1, tz + dz, 'leaves');
      }
    }
    addBlock(tx, crownY + 2, tz, 'leaves');
  };

  const treeSpots: ReadonlyArray<readonly [number, number, number]> = [
    [-22, 20, 4],
    [-15, 20, 3],
    [-23, 8, 4],
    [-14, 2, 3],
    [-21, -2, 4],
    [-15, -6, 3],
    [-2, -16, 4],
    [3, -20, 3],
    [21, 14, 4],
    [21, 4, 3],
    [21, -4, 4],
    [13, 18, 3],
    [4, 21, 4],
    [-5, 20, 3],
  ];
  for (const [tx, tz, th] of treeSpots) {
    buildOakTree(tx, tz, th);
  }

  // null 化されたくり抜きブロックを除外
  const cleanEntities = entities.filter((e): e is Entity => e !== null);
  entities.length = 0;
  entities.push(...cleanEntities);

  // ==================== 7. 💎 5 つの秘宝（町・図書館・洞窟・森遺跡・要塞）＆ 宝箱・クリスタル群・要塞ゴール ====================
  const treasureSpots: ReadonlyArray<{ id: string; name: string; x: number; y: number; z: number }> = [
    { id: 'mc_relic_town', name: 'Town Brick House Relic', x: 13.5, y: 1.35, z: 6.5 },
    { id: 'mc_relic_library', name: 'Enchanted Library Relic', x: 13, y: 2.25, z: -1 },
    { id: 'mc_relic_cave', name: 'Crystal Cavern Relic', x: 16, y: 1.35, z: -19 },
    { id: 'mc_relic_ruin', name: 'Ancient Forest Relic', x: -18, y: ruinBaseY + 1.35, z: 13 },
    { id: 'mc_relic_fortress', name: 'Fortress Courtyard Relic', x: -15, y: fy0 + 1.35, z: -20 },
  ];
  for (const t of treasureSpots) {
    entities.push(
      createEntity({
        id: t.id,
        name: t.name,
        tag: 'coin',
        transform: { x: t.x, y: t.y, z: t.z, width: 1.15, height: 1.65, depth: 1.15 },
        renderable: {
          type: 'box3d',
          color: '#facc15',
          visualPreset: 'relic_pedestal',
          visualAccent: '#38bdf8',
        },
        isStatic: true,
        isTrigger: true,
        components: {
          collectible: { score: 250, destroyOnCollect: true },
        },
      })
    );
  }

  // クリスタル洞窟内の発光クリスタル群（GPU InstancedMesh 自動集約）
  const caveCrystals: ReadonlyArray<readonly [number, number, number]> = [
    [13.4, -12.6, 0.3],
    [18.6, -13.2, 1.4],
    [13.2, -17.6, 2.2],
    [19.2, -17.8, 0.7],
    [14.4, -20.2, 1.9],
    [18.0, -20.4, 2.8],
  ];
  caveCrystals.forEach(([cx, cz, ry], i) => {
    addDecorBlock(`mc_cave_crystal_${i}`, `Cavern Crystal ${i + 1}`, 'landmark', cx, 1.45, cz, 1.7, 2.1, 1.7, '#a855f7', {
      isTrigger: true,
      rotationY: ry,
      visualPreset: 'crystal_cluster',
      visualAccent: '#38bdf8',
    });
  });

  // 町・遺跡・要塞の宝箱＆補給木箱ランドマーク（GPU InstancedMesh 自動集約）
  const chestLandmarks: ReadonlyArray<readonly [string, number, number, number, number]> = [
    ['Town Square Chest', 6.5, 1.0, 5.5, 0.3],
    ['Forest Ruin Chest', -19.2, ruinBaseY + 1.0, 14.2, -0.5],
    ['Fortress Vault Chest', -20.5, fy0 + 1.0, -19.5, 0.8],
  ];
  chestLandmarks.forEach(([label, cx, cy, cz, ry], i) => {
    addDecorBlock(`mc_chest_prop_${i}`, label, 'landmark', cx, cy, cz, 1.3, 0.95, 0.95, '#f59e0b', {
      isTrigger: true,
      rotationY: ry,
      visualPreset: 'treasure_chest',
      visualAccent: '#fef08a',
    });
  });

  const marketCrates: ReadonlyArray<readonly [number, number, number]> = [
    [8.6, 10.6, 0.15],
    [9.9, 10.8, -0.2],
    [4.4, 8.2, 0.35],
  ];
  marketCrates.forEach(([cx, cz, ry], i) => {
    addDecorBlock(`mc_town_crate_${i}`, `Town Supply Crate ${i + 1}`, 'decor', cx, 1.1, cz, 1.2, 1.2, 1.2, '#b45309', {
      isTrigger: true,
      rotationY: ry,
      visualPreset: 'wooden_crate',
      visualAccent: '#78350f',
    });
  });

  // スケルトン要塞の最終ゴール（黒曜石ポータル前のエメラルド秘宝台座）
  entities.push(
    createEntity({
      id: 'mc_fortress_goal',
      name: 'Fortress Portal Goal',
      tag: 'goal',
      transform: { x: -18, y: fy0 + 1.8, z: -18.5, width: 2.2, height: 2.6, depth: 2.2 },
      renderable: {
        type: 'box3d',
        color: '#10b981',
        visualPreset: 'relic_pedestal',
        visualAccent: '#34d399',
      },
      isStatic: true,
      isTrigger: true,
      components: {
        goal: { requireAllCollectibles: false, bonusScore: 1000, nextLevel: '' },
      },
    })
  );

  // ==================== 8. 💀 骸骨の敵（スケルトン兵 5体 + スケルトンロード 1体） ====================
  const skeletonConfigs: ReadonlyArray<{
    id: string;
    name: string;
    presetId: 'skeleton' | 'skeleton_king';
    x: number;
    y: number;
    z: number;
    hp: number;
    speed: number;
    detectRange: number;
    scaleY: number;
  }> = [
    // 洞窟内のスケルトン兵 2 体
    { id: 'mc_skel_cave_1', name: 'Cavern Skeleton A', presetId: 'skeleton', x: 15, y: 1.5, z: -14, hp: 60, speed: 2.7, detectRange: 11, scaleY: 1.8 },
    { id: 'mc_skel_cave_2', name: 'Cavern Skeleton B', presetId: 'skeleton', x: 17, y: 1.5, z: -18, hp: 60, speed: 2.9, detectRange: 12, scaleY: 1.8 },
    // 森の遺跡のスケルトン兵 1 体
    { id: 'mc_skel_forest', name: 'Ruin Skeleton', presetId: 'skeleton', x: -18, y: ruinBaseY + 1.5, z: 9, hp: 60, speed: 2.8, detectRange: 12, scaleY: 1.8 },
    // 要塞中庭のスケルトン兵 2 体
    { id: 'mc_skel_fort_1', name: 'Fortress Guard A', presetId: 'skeleton', x: -15, y: fy0 + 1.5, z: -15, hp: 60, speed: 3.0, detectRange: 14, scaleY: 1.8 },
    { id: 'mc_skel_fort_2', name: 'Fortress Guard B', presetId: 'skeleton', x: -20, y: fy0 + 1.5, z: -15, hp: 60, speed: 3.0, detectRange: 14, scaleY: 1.8 },
    // 要塞のボス「スケルトンロード」
    { id: 'mc_skel_king', name: 'Skeleton Lord', presetId: 'skeleton_king', x: -18, y: fy0 + 1.8, z: -16.5, hp: 150, speed: 3.3, detectRange: 16, scaleY: 2.2 },
  ];

  for (const sk of skeletonConfigs) {
    const app = getCharacterPresetAppearance(sk.presetId);
    if (sk.presetId === 'skeleton_king') {
      app.accessory = 'cape';
      app.accentColor = '#9333ea';
    }
    entities.push(
      createEntity({
        id: sk.id,
        name: sk.name,
        tag: 'enemy',
        transform: {
          x: sk.x,
          y: sk.y,
          z: sk.z,
          width: sk.presetId === 'skeleton_king' ? 1.05 : 0.85,
          height: sk.scaleY,
          depth: sk.presetId === 'skeleton_king' ? 0.95 : 0.8,
        },
        renderable: {
          type: 'character3d',
          color: app.skinColor,
          character: app,
        },
        gravityScale: 1,
        isStatic: false,
        components: {
          health: {
            maxHp: sk.hp,
            hp: sk.hp,
            maxShield: 0,
            shield: 0,
            team: 'enemy',
            invincibleTime: 0.14,
            destroyOnZero: true,
            onZeroEvent: sk.presetId === 'skeleton_king' ? 'score+800' : 'score+200',
            damageParticle: '#e2e8f0',
            showWorldHpBar: true,
          },
          chase: {
            targetTag: 'player',
            detectRange: sk.detectRange,
            stopDistance: 1.2,
            speed: sk.speed,
            chase3D: true,
          },
        },
      })
    );
  }

  // ブロッカタウンの村長 NPC（物語クエストガイド）＋要塞オーラ柱＆誘導光柱
  entities.push(
    createEntity({
      id: 'mc_npc_elder',
      name: '村長エルダー',
      tag: 'npc',
      transform: {
        x: 3.5,
        y: hAt(4, 9) + 1.0,
        z: 9.0,
        rotationY: -0.6,
        width: 0.85,
        height: 1.75,
        depth: 0.85,
      },
      renderable: {
        type: 'character3d',
        color: '#2563eb',
        character: {
          ...getCharacterPresetAppearance('mage'),
          faceStyle: 'smile',
          hatStyle: 'wizard',
          accessory: 'royal_scarf',
          accentColor: '#facc15',
          hairColor: '#e2e8f0',
        },
      },
      isStatic: true,
      isTrigger: true,
    }),
    createEntity({
      id: 'mc_fortress_aura',
      name: 'スケルトンロード オーラ柱',
      tag: 'vfx',
      transform: { x: -18, y: fy0 + 3.2, z: -16.5, width: 3.4, height: 6.4, depth: 3.4 },
      renderable: {
        type: 'box3d',
        color: '#a855f7',
        visualPreset: 'aura_pillar',
        visualAccent: '#ef4444',
      },
      isStatic: true,
      isTrigger: true,
    }),
    createEntity({
      id: 'mc_quest_beacon',
      name: 'スケルトン要塞 光柱マーカー',
      tag: 'vfx',
      transform: { x: -18, y: fy0 + 9.0, z: -16.5, width: 2.8, height: 18.0, depth: 2.8 },
      renderable: {
        type: 'box3d',
        color: '#a855f7',
        visualPreset: 'story_beacon',
        visualAccent: '#facc15',
      },
      isStatic: true,
      isTrigger: true,
    })
  );

  // ==================== 9. 🐑 羊＆山ヤギ（牧場＋雪冠の山腹） ====================
  const animalConfigs: ReadonlyArray<{
    id: string;
    name: string;
    presetId: 'sheep_white' | 'sheep_pink' | 'mountain_goat';
    x: number;
    z: number;
    axis: 'x' | 'z';
    range: number;
    speed: number;
  }> = [
    { id: 'mc_sheep_1', name: 'White Sheep A', presetId: 'sheep_white', x: -3.2, z: 3.8, axis: 'x', range: 0.9, speed: 1.5 },
    { id: 'mc_sheep_2', name: 'White Sheep B', presetId: 'sheep_white', x: -1.6, z: 4.6, axis: 'z', range: 0.9, speed: 1.4 },
    { id: 'mc_sheep_3', name: 'Pink Sheep', presetId: 'sheep_pink', x: -2.8, z: 5.5, axis: 'x', range: 0.8, speed: 1.6 },
    { id: 'mc_sheep_4', name: 'Town Meadow Sheep', presetId: 'sheep_white', x: -1.5, z: 11.5, axis: 'x', range: 2.2, speed: 1.7 },
    { id: 'mc_goat_1', name: 'Mountain Goat A', presetId: 'mountain_goat', x: 16.5, z: -16.5, axis: 'x', range: 1.4, speed: 2.1 },
    { id: 'mc_goat_2', name: 'Mountain Goat B', presetId: 'mountain_goat', x: 19.5, z: -13.5, axis: 'z', range: 1.3, speed: 2.3 },
    { id: 'mc_goat_3', name: 'Snow Peak Goat', presetId: 'mountain_goat', x: 14.5, z: -20.5, axis: 'x', range: 1.2, speed: 2.0 },
  ];

  for (const cfg of animalConfigs) {
    const app = getCharacterPresetAppearance(cfg.presetId);
    const groundY = hAt(Math.round(cfg.x), Math.round(cfg.z));
    entities.push(
      createEntity({
        id: cfg.id,
        name: cfg.name,
        tag: 'animal',
        transform: {
          x: cfg.x,
          y: groundY + 1.15,
          z: cfg.z,
          width: 0.9,
          height: 1.15,
          depth: 1.25,
        },
        renderable: {
          type: 'character3d',
          color: app.shirtColor,
          character: app,
        },
        gravityScale: 1,
        isStatic: false,
        components: {
          patrol: {
            axis: cfg.axis,
            range: cfg.range,
            speed: cfg.speed,
            origin: cfg.axis === 'x' ? cfg.x : cfg.z,
            dir: 1,
          },
        },
      })
    );
  }

  // ==================== 10. 広大な遠景パノラマ（岩盤・草原・海・雪冠山脈・雲） ====================
  // minY=-4 の 128×128 voxelWorld より確実に下へ配置して Z-fighting を防止
  addDecorBlock('mc_bedrock_foundation', 'Bedrock Foundation', 'terrain', 0, -5.5, 0, 320, 1, 320, '#1f2937');
  // 128×128 破壊エリア [-64..+64] の外側だけを取り囲む遠景草原（ボクセル面との重なり・チカチカ防止）
  addDecorBlock('mc_outer_north', 'Outer Plains North', 'terrain', 0, -0.55, -112, 320, 1.0, 96, '#4ea832');
  addDecorBlock('mc_outer_south', 'Outer Plains South', 'terrain', 0, -0.55, 112, 320, 1.0, 96, '#56b538');
  addDecorBlock('mc_outer_west', 'Outer Plains West', 'terrain', -112, -0.55, 0, 96, 1.0, 128, '#4d9f31');
  addDecorBlock('mc_outer_east', 'Outer Plains East', 'terrain', 112, -0.55, 0, 96, 1.0, 128, '#4d9f31');
  addDecorBlock('mc_outer_sea', 'Outer Ocean', 'water', 104, -0.15, 104, 76, 0.4, 76, '#0ea5e9', {
    isTrigger: true,
    opacity: 0.78,
    roughness: 0.12,
  });

  const distantMountains: ReadonlyArray<{ x: number; z: number; w: number; h: number; d: number; snow?: boolean }> = [
    { x: -60, z: -68, w: 38, h: 18, d: 30, snow: true },
    { x: -16, z: -76, w: 46, h: 25, d: 34, snow: true },
    { x: 34, z: -72, w: 42, h: 28, d: 32, snow: true },
    { x: 74, z: -48, w: 34, h: 22, d: 36, snow: true },
    { x: 78, z: 4, w: 32, h: 16, d: 32, snow: false },
    { x: -78, z: -24, w: 32, h: 18, d: 36, snow: false },
    { x: -74, z: 32, w: 28, h: 13, d: 32, snow: false },
    { x: -28, z: 80, w: 38, h: 15, d: 28, snow: false },
    { x: 28, z: 84, w: 34, h: 14, d: 26, snow: false },
  ];
  distantMountains.forEach((m, i) => {
    addDecorBlock(`mc_dist_mt_${i}`, `Distant Mountain ${i + 1}`, 'terrain', m.x, m.h * 0.5 - 0.5, m.z, m.w, m.h, m.d, '#64748b');
    addDecorBlock(`mc_dist_mt_mid_${i}`, `Mountain Ledge ${i + 1}`, 'terrain', m.x, m.h * 0.9, m.z, m.w * 0.68, m.h * 0.42, m.d * 0.68, '#475569');
    if (m.snow) {
      addDecorBlock(`mc_dist_mt_snow_${i}`, `Snow Peak ${i + 1}`, 'terrain', m.x, m.h * 1.16, m.z, m.w * 0.46, m.h * 0.28, m.d * 0.46, '#f1f5f9');
    }
  });

  const distantTrees: ReadonlyArray<readonly [number, number]> = [
    [-34, -34], [-44, -22], [-36, 32], [-46, 40], [34, -32], [44, -22], [38, 34], [48, 24], [6, -42], [-6, 40],
  ];
  distantTrees.forEach(([tx, tz], i) => {
    addDecorBlock(`mc_dist_pine_${i}`, `Distant Pine ${i + 1}`, 'decor', tx, 5.2, tz, 4.8, 10.5, 4.8, '#166534', {
      isTrigger: true,
      rotationY: i * 0.7,
      visualPreset: 'stylized_pine',
      visualAccent: '#6b3e1e',
    });
  });

  // 遠景の海に浮かぶヨット（Blocka Kart GP / Royale と統一した高品質ビジュアル）
  addDecorBlock('mc_outer_boat_1', 'Valley Cove Sailboat A', 'decor', 92, 2.8, 92, 3.4, 6.2, 7.4, '#f8fafc', {
    isTrigger: true,
    rotationY: 0.75,
    visualPreset: 'sailboat',
    visualAccent: '#0284c7',
  });
  addDecorBlock('mc_outer_boat_2', 'Valley Cove Sailboat B', 'decor', 114, 2.8, 114, 3.4, 6.2, 7.4, '#f8fafc', {
    isTrigger: true,
    rotationY: 2.1,
    visualPreset: 'sailboat',
    visualAccent: '#0284c7',
  });

  const cloudSpots: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [-42, 30, -48, 20, 11],
    [6, 31, -44, 24, 12],
    [46, 29, -34, 18, 10],
    [-28, 28, -10, 16, 10],
    [22, 32, -8, 22, 12],
    [-54, 30, 22, 18, 10],
    [-8, 29, 28, 18, 10],
    [42, 30, 32, 22, 12],
    [14, 31, 60, 24, 11],
    [-36, 29, 62, 18, 10],
  ];
  cloudSpots.forEach(([x, y, z, w, d], i) => {
    addDecorBlock(`mc_cloud_${i}`, `Blocky Cloud ${i + 1}`, 'decor', x, y, z, w, 2.2, d, '#ffffff', {
      isTrigger: true,
      opacity: 0.92,
      roughness: 1.0,
    });
  });

  // ==================== 11. 一人称プレイヤー（採掘・12種建築・Eキー剣攻撃・HP制・HUD連動） ====================
  const playerSpawnY = hAt(0, 14) + 1.6;
  entities.push(
    createEntity({
      id: 'mc_player',
      name: 'Craft Adventurer',
      tag: 'player',
      transform: { x: 0, y: playerSpawnY, z: 14, width: 0.7, height: 1.5, depth: 0.7 },
      renderable: { type: 'box3d', color: '#38bdf8' },
      gravityScale: 1,
      isStatic: false,
      components: {
        playerControl: { mode: 'fps', moveSpeed: 6.4, jumpForce: 10.4, flyMode: false },
        voxelBuilder: { activeBlock: 'stone_brick', allowBreak: true, allowPlace: true },
        health: {
          maxHp: 100,
          hp: 100,
          maxShield: 0,
          shield: 0,
          team: 'player',
          invincibleTime: 0.7,
          destroyOnZero: false,
          onZeroEvent: 'gameover',
          damageParticle: '#f43f5e',
          showWorldHpBar: false,
        },
        script: { enabled: true, language: 'python', code: BLOCKACRAFT_ADVENTURE_SCRIPT },
      },
    })
  );

  // ==================== 8. 外周 128×128 (8×8 チャンク) フロンティア・ボクセルワールド ====================
  // 中央 52×52 の町・洞窟・要塞を空けつつ、東=砂漠オアシス / 北=雪原山脈 / 西=苔むす森 / 南=草原＆砂浜をシームレス接続
  entities.push(
    createEntity({
      id: 'mc_outer_voxel_world',
      name: 'BlockaCraft 128x128 Frontier Chunks',
      tag: 'voxel_world',
      isStatic: true,
      transform: { x: 0, y: 0, z: 0, width: 128, height: 64, depth: 128 },
      renderable: {
        type: 'voxelWorld',
        color: '#4ea832',
        voxelWorld: {
          seed: 2026,
          chunkSize: 16,
          minChunkX: -4,
          maxChunkX: 3,
          minChunkZ: -4,
          maxChunkZ: 3,
          minY: -4,
          height: 32,
          biomePreset: 'blockacraft_frontier',
          excludeBounds: {
            minX: GRID_MIN_X,
            maxX: GRID_MAX_X,
            minZ: GRID_MIN_Z,
            maxZ: GRID_MAX_Z,
          },
          edits: {},
        },
      },
    })
  );

  return {
    version: 2,
    environment: {
      ...DEFAULT_ENVIRONMENT,
      backgroundColor: '#7db8ff',
      skyPreset: 'day',
      bgmPreset: 'craft',
      fogEnabled: true,
      fogColor: '#a8d5ff',
      fogNear: 64,
      fogFar: 210,
      ambientIntensity: 0.95,
    },
    entities: entities.map(serializeEntity),
    variables: {
      skeletons_left: skeletonConfigs.length,
      player_hp: 100,
      weapon_slot: 10,
      weapon_tier: 2,
      weapon_fired_at: 0,
      player_underwater: false,
    },
    uiWidgets: [
      createUIWidget({
        id: 'mc_ui_hp',
        type: 'bar',
        label: '❤️ HP',
        x: 16,
        y: 12,
        color: '#22c55e',
        textColor: '#ffffff',
        maxValue: 100,
        currentValue: 100,
        bindVariable: 'player_hp',
      }),
      {
        id: 'mc_ui_crosshair',
        type: 'crosshair',
        label: 'Crosshair',
        x: 50,
        y: 50,
        color: '#ffffff',
        textColor: '#ffffff',
      },
      {
        id: 'mc_ui_hotbar',
        type: 'hotbar',
        label: 'Voxel Hotbar',
        x: 50,
        y: 92,
        color: '#18181b',
        textColor: '#ffffff',
      },
      createUIWidget({
        id: 'mc_ui_radar',
        type: 'minimap',
        label: 'BlockaCraft Radar',
        x: 82,
        y: 12,
        color: 'rgba(15, 23, 42, 0.84)',
        minimapMode: 'radar',
        radarRange: 44,
        trackTag: 'coin',
        playerTag: 'player',
        markerTag: 'enemy',
      }),
    ],
  };
}
