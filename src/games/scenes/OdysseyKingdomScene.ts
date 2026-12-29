import {
  createDefaultBehavior,
  createEntity,
  createUIWidget,
  serializeEntity,
  type Entity,
  type SceneJSON,
  type UIWidget,
} from '../../engine';

export const ODYSSEY_PLAYER_SCRIPT = `import math

def _play_moon_fanfare(ctx):
    notes = [(523.25, 0.0), (659.25, 0.08), (783.99, 0.16), (1046.5, 0.24)]
    for freq, delay in notes:
        ctx.sound.play_tone(freq, freq * 1.02, 0.16, "triangle", 0.18, delay)

def _play_pipe_sfx(ctx):
    ctx.sound.play_tone(460.0, 210.0, 0.12, "square", 0.14, 0.0)
    ctx.sound.play_tone(360.0, 160.0, 0.14, "square", 0.14, 0.1)

def _play_cappy_sfx(ctx):
    ctx.sound.play_tone(640.0, 980.0, 0.11, "triangle", 0.15, 0.0)

def _play_frog_sfx(ctx):
    ctx.sound.play_tone(220.0, 560.0, 0.16, "sine", 0.18, 0.0)

def _set_banner(ctx, state, msg, duration=3.2):
    state.banner_timer = duration
    ctx.set_variable("odyssey_tip", msg)

def _update_mode_hud(ctx, state):
    if state.mode == "2d_wall":
        ctx.set_variable("odyssey_mode", "📺 2D壁画モード (A/D移動 Spaceジャンプ)")
    elif state.captured == "frog":
        ctx.set_variable("odyssey_mode", "🐸 カエル変身中！(Space超大ジャンプ / Q解除)")
    elif state.moons >= 4:
        ctx.set_variable("odyssey_mode", "🎩 オデッセイ号へ戻って発進！(全6ムーン挑戦もOK)")
    else:
        ctx.set_variable("odyssey_mode", "🧢 3D冒険中 (E帽子 / Shiftヒップドロップ)")

def _award_moon(self, ctx, state, moon_id, title):
    if moon_id in state.collected_moons:
        return
    state.collected_moons.append(moon_id)
    state.moons = len(state.collected_moons)
    ctx.set_variable("moons", state.moons)
    hud = ctx.get_hud()
    ctx.set_hud({"score": int(hud.get("score") or 0) + 500})
    _play_moon_fanfare(ctx)
    ctx.shake_camera(0.25, 0.2)
    ctx.particles.emit({
        "x": self.transform.x,
        "y": self.transform.y + 1.0,
        "z": self.transform.z,
        "color": "#facc15",
        "count": 28,
        "speedMin": 3.0,
        "speedMax": 9.5,
        "size": 0.34,
        "life": 0.85,
        "spreadZ": 3.0,
    })
    _set_banner(ctx, state, f"🌙 パワームーン獲得！『{title}』 ({state.moons}/6)", 4.2)
    if state.moons == 1 and not state.ach_first_moon:
        state.ach_first_moon = True
        ctx.unlock_achievement({
            "id": "ody_first_moon",
            "title": "最初の輝き",
            "description": "パワームーンを初めて獲得した",
            "icon": "🌙",
        }, "blocka-odyssey")
        ctx.show_dialogue([
            {"speaker": "キャッピー", "text": "やったね！これがオデッセイ号の動力『パワームーン』だよ！あと3個で出航できるぞ！", "portrait": "🎩", "accentColor": "#facc15", "mood": "happy", "duration": 4.0},
        ], mode="comms", dialogue_id="ody_moon_1_dlg")
    elif state.moons == 4 and not state.ship_powered:
        state.ship_powered = True
        ship_aura = ctx.scene.get("ody_ship_aura")
        if ship_aura is not None:
            ship_aura.renderable.visible = True
        ship_beacon = ctx.scene.get("ody_ship_beacon")
        if ship_beacon is not None:
            ship_beacon.renderable.visible = True
        ctx.scene.set_environment({
            "skyPreset": "morning",
            "backgroundColor": "#7dd3fc",
            "fogEnabled": True,
            "fogColor": "#fef3c7",
            "fogNear": 65,
            "fogFar": 220,
            "ambientIntensity": 1.05,
        })
        ctx.show_dialogue([
            {"speaker": "キャッピー", "text": "オデッセイ号の灯りが戻った！広場の光柱へ戻るか、全6ムーン制覇に挑戦しよう！", "portrait": "🎩", "accentColor": "#38bdf8", "mood": "surprised", "duration": 4.4},
        ], mode="comms", dialogue_id="ody_ship_ready")
    elif state.moons >= 6 and not state.ach_all_moons:
        state.ach_all_moons = True
        ctx.unlock_achievement({
            "id": "ody_all_moons",
            "title": "ムーン完全制覇",
            "description": "王国すべてのパワームーン(6個)を集めた",
            "icon": "👑",
        }, "blocka-odyssey")
    _update_mode_hud(ctx, state)

def _collect_item(self, ctx, state, ent):
    if ent is None or not ctx.scene.has(ent.id):
        return False
    tag = ent.tag
    ex, ey, ez = ent.transform.x, ent.transform.y, ent.transform.z
    if tag == "coin":
        ctx.scene.remove(ent.id)
        state.coins += 1
        ctx.set_variable("coins", state.coins)
        hud = ctx.get_hud()
        ctx.set_hud({"score": int(hud.get("score") or 0) + 10})
        ctx.sound.play_coin()
        ctx.particles.emit({"x": ex, "y": ey, "z": ez, "color": "#fde047", "count": 8, "spreadZ": 1.6})
        return True
    if tag == "purple_coin":
        ctx.scene.remove(ent.id)
        state.purple_coins += 1
        ctx.set_variable("purple_coins", state.purple_coins)
        hud = ctx.get_hud()
        ctx.set_hud({"score": int(hud.get("score") or 0) + 50})
        ctx.sound.play_tone(784.0, 1174.0, 0.14, "triangle", 0.16)
        ctx.particles.emit({"x": ex, "y": ey, "z": ez, "color": "#c084fc", "count": 12, "spreadZ": 2.0})
        if state.purple_coins >= 8 and not state.ach_purple:
            state.ach_purple = True
            ctx.unlock_achievement({
                "id": "ody_purple_hunter",
                "title": "ローカルコイン収集家",
                "description": "紫コインを8枚以上集めた",
                "icon": "🟣",
            }, "blocka-odyssey")
        return True
    if tag == "moon":
        if not ent.renderable.visible:
            return False
        m_title = ent.name or "パワームーン"
        m_id = ent.id
        ctx.scene.remove(m_id)
        _award_moon(self, ctx, state, m_id, m_title)
        return True
    return False

def _trigger_qblock(self, ctx, state, block):
    if block is None or block.id in state.hit_qblocks:
        return
    state.hit_qblocks.append(block.id)
    bx, by, bz = block.transform.x, block.transform.y, block.transform.z
    block.transform.y = by + 0.28
    block.renderable.color = "#78716c"
    ctx.sound.play_coin()
    ctx.particles.emit({"x": bx, "y": by + 0.8, "z": bz, "color": "#fde047", "count": 16, "spreadZ": 2.2})
    if block.id == "ody_qblock_2":
        moon1 = ctx.scene.get("ody_moon_1")
        if moon1 is not None:
            moon1.renderable.visible = True
            moon1.transform.y = by + 2.0
            _play_moon_fanfare(ctx)
            _set_banner(ctx, state, "✨ ハテナブロックからパワームーンが出現！", 3.5)
    else:
        state.coins += 5
        ctx.set_variable("coins", state.coins)
        hud = ctx.get_hud()
        ctx.set_hud({"score": int(hud.get("score") or 0) + 50})
        _set_banner(ctx, state, "🪙 ハテナブロック！コイン +5", 2.0)

def _defeat_enemy(self, ctx, state, enemy):
    if enemy is None or not ctx.scene.has(enemy.id):
        return
    ex, ey, ez = enemy.transform.x, enemy.transform.y, enemy.transform.z
    ctx.scene.remove(enemy.id)
    state.defeated_enemies += 1
    hud = ctx.get_hud()
    ctx.set_hud({"score": int(hud.get("score") or 0) + 120})
    ctx.sound.play_hit()
    ctx.particles.emit({
        "x": ex,
        "y": ey + 0.4,
        "z": ez,
        "color": "#fb923c",
        "count": 18,
        "speedMin": 2.5,
        "speedMax": 7.5,
        "spreadZ": 2.5,
    })
    _set_banner(ctx, state, f"💥 敵を撃破！ ({state.defeated_enemies}体)", 1.8)

def _reveal_fortress_moon(self, ctx, state):
    if state.fortress_solved:
        return
    state.fortress_solved = True
    sw = ctx.scene.get("ody_gp_switch")
    if sw is not None:
        sw.transform.y -= 0.25
        sw.renderable.color = "#22c55e"
    moon5 = ctx.scene.get("ody_moon_5")
    if moon5 is not None:
        moon5.renderable.visible = True
    gp_ring = ctx.scene.get("ody_gp_ring")
    if gp_ring is not None:
        gp_ring.transform.x = sw.transform.x if sw is not None else self.transform.x
        gp_ring.transform.y = (sw.transform.y + 0.35) if sw is not None else self.transform.y
        gp_ring.transform.z = sw.transform.z if sw is not None else self.transform.z
        gp_ring.renderable.visible = True
    ctx.shake_camera(0.4, 0.3)
    _play_moon_fanfare(ctx)
    _set_banner(ctx, state, "💥 ヒップドロップ成功！砦のパワームーンが出現！", 3.8)
    if not state.ach_gp:
        state.ach_gp = True
        ctx.unlock_achievement({
            "id": "ody_ground_pound",
            "title": "砦のスイッチ起動",
            "description": "ヒップドロップで隠しムーンを発見",
            "icon": "💥",
        }, "blocka-odyssey")

def _release_capture(self, ctx, state):
    if state.captured is None:
        return
    frog = ctx.scene.get("ody_frog")
    if frog is not None:
        frog.renderable.visible = True
        frog.transform.x = self.transform.x - math.sin(self.transform.rotationY) * 1.8
        frog.transform.y = max(0.8, self.transform.y)
        frog.transform.z = self.transform.z - math.cos(self.transform.rotationY) * 1.8
    state.captured = None
    self.vy = max(self.vy, 9.5)
    ctx.sound.play_jump()
    ctx.particles.emit({
        "x": self.transform.x,
        "y": self.transform.y,
        "z": self.transform.z,
        "color": "#4ade80",
        "count": 16,
        "spreadZ": 2.2,
    })
    _set_banner(ctx, state, "🧢 キャプチャー解除！", 1.8)
    _update_mode_hud(ctx, state)

def _wrap_angle(rad):
    while rad > math.pi:
        rad -= math.pi * 2.0
    while rad < -math.pi:
        rad += math.pi * 2.0
    return rad

def _damp_alpha(rate, dt):
    return 1.0 - math.exp(-max(0.0, rate) * max(0.0, dt))

def on_start(self, ctx, state):
    state.moons = 0
    state.collected_moons = []
    state.hit_qblocks = []
    state.coins = 0
    state.purple_coins = 0
    state.defeated_enemies = 0
    state.fortress_solved = False
    state.mode = "3d"
    state.captured = None
    state.jump_combo = 0
    state.combo_timer = 0.0
    state.was_grounded = True
    state.coyote_timer = 0.0
    state.gp_phase = "none"
    state.gp_timer = 0.0
    state.gp_land_timer = 0.0
    state.cap_active = False
    state.cap_phase = "idle"
    state.cap_timer = 0.0
    state.cap_bounced = False
    state.cap_dx = 0.0
    state.cap_dz = -1.0
    state.cap_start_x = 0.0
    state.cap_start_y = 0.0
    state.cap_start_z = 0.0
    state.pipe_cooldown = 0.0
    state.hurt_cooldown = 0.0
    state.banner_timer = 4.5
    state.safe_x = self.transform.x
    state.safe_y = self.transform.y
    state.safe_z = self.transform.z
    state.cleared = False
    state.elapsed = 0.0
    state.ship_powered = False
    state.ach_first_moon = False
    state.ach_all_moons = False
    state.ach_purple = False
    state.ach_frog = False
    state.ach_2d = False
    state.ach_gp = False

    # Odyssey calm, close behind-the-back auto-follow camera state
    init_yaw = self.transform.rotationY
    state.cam_yaw = init_yaw
    state.cam_yaw_vel = 0.0
    state.cam_dist = 8.4
    state.cam_height = 3.3
    state.cam_fov = 52.0
    state.cam_anchor_y = self.transform.y
    state.cam_recenter_timer = 0.0
    state.cam_x = self.transform.x - math.sin(init_yaw) * state.cam_dist
    state.cam_y = self.transform.y + state.cam_height
    state.cam_z = self.transform.z - math.cos(init_yaw) * state.cam_dist
    state.look_x = self.transform.x + math.sin(init_yaw) * 0.45
    state.look_y = self.transform.y + 1.0
    state.look_z = self.transform.z + math.cos(init_yaw) * 0.45
    state.skid_timer = 0.0

    ctx.set_camera_pose({
        "x": state.cam_x,
        "y": state.cam_y,
        "z": state.cam_z,
        "lookAtX": state.look_x,
        "lookAtY": state.look_y,
        "lookAtZ": state.look_z,
        "fov": state.cam_fov,
    })
    ctx.set_variable("clarity_game_id", "blocka-odyssey")
    ctx.set_variable("moons", 0)
    ctx.set_variable("coins", 0)
    ctx.set_variable("purple_coins", 0)
    ctx.set_variable("odyssey_tip", "🌙 パワームーンを4個以上集めて赤いオデッセイ号へ戻ろう！(E:帽子投げ / Shift:ヒップドロップ / R:カメラ正面)")
    _update_mode_hud(ctx, state)
    ctx.show_dialogue([
        {"speaker": "キャッピー", "text": "オデッセイ号の動力『パワームーン』が王国に散らばったよ！帽子投げ(E)やカエル変身で4個以上集めよう！", "portrait": "🎩", "accentColor": "#ef4444", "mood": "determined", "duration": 4.4},
    ], mode="comms", dialogue_id="ody_intro")

    cappy = ctx.scene.get("ody_cappy")
    if cappy is not None:
        cappy.renderable.visible = False
    for hid in ("ody_ship_aura", "ody_ship_beacon", "ody_gp_ring"):
        h = ctx.scene.get(hid)
        if h is not None:
            h.renderable.visible = False

def on_update(self, ctx, dt, collisions, state):
    hud = ctx.get_hud()
    if hud.get("phase") != "playing":
        return
    state.elapsed += min(0.05, max(0.001, dt))

    if state.pipe_cooldown > 0.0:
        state.pipe_cooldown = max(0.0, state.pipe_cooldown - dt)
    if state.hurt_cooldown > 0.0:
        state.hurt_cooldown = max(0.0, state.hurt_cooldown - dt)
    if state.gp_land_timer > 0.0:
        state.gp_land_timer = max(0.0, state.gp_land_timer - dt)
    if state.banner_timer > 0.0:
        state.banner_timer = max(0.0, state.banner_timer - dt)

    px, py, pz = self.transform.x, self.transform.y, self.transform.z

    # Track landing & jump combo / ground pound impact
    if self.grounded:
        state.coyote_timer = 0.12
        state.cap_bounced = False
        if not state.was_grounded:
            if state.gp_phase == "slam":
                state.gp_phase = "none"
                state.gp_land_timer = 0.28
                self.gravityScale = 1.0
                ctx.shake_camera(0.32, 0.22)
                ctx.sound.play_tone(170.0, 62.0, 0.16, "sawtooth", 0.2)
                ctx.particles.emit({
                    "x": px,
                    "y": py - 0.85,
                    "z": pz,
                    "color": "#fde047",
                    "count": 20,
                    "speedMin": 3.0,
                    "speedMax": 7.0,
                    "spreadZ": 3.0,
                })
                # Check Ground Pound Switch
                sw = ctx.scene.get("ody_gp_switch")
                if sw is not None and not state.fortress_solved:
                    if math.hypot(px - sw.transform.x, pz - sw.transform.z) < 2.6 and abs(py - sw.transform.y) < 2.5:
                        _reveal_fortress_moon(self, ctx, state)
                # Stomp nearby enemies with shockwave
                for enemy in ctx.scene.find_by_tag("enemy"):
                    if math.hypot(px - enemy.transform.x, pz - enemy.transform.z) < 2.8 and abs(py - enemy.transform.y) < 2.4:
                        _defeat_enemy(self, ctx, state, enemy)
            state.combo_timer = 0.36
        else:
            if state.combo_timer > 0.0:
                state.combo_timer = max(0.0, state.combo_timer - dt)
                if state.combo_timer == 0.0:
                    state.jump_combo = 0
        # Save safe ground position on solid ground away from edges
        if state.mode == "3d" and py > -0.2:
            state.safe_x = px
            state.safe_y = py + 0.4
            state.safe_z = pz
    else:
        state.coyote_timer = max(0.0, state.coyote_timer - dt)

    state.was_grounded = self.grounded

    # Capture release (Q or Shift while captured)
    if state.captured is not None:
        if ctx.input.was_any_pressed(["KeyQ", "ShiftLeft", "ShiftRight"]):
            _release_capture(self, ctx, state)

    # Frog visual sync while captured
    if state.captured == "frog":
        frog = ctx.scene.get("ody_frog")
        if frog is not None:
            frog.renderable.visible = True
            frog.transform.x = px
            frog.transform.y = py - 0.2
            frog.transform.z = pz
            frog.transform.rotationY = self.transform.rotationY

    # ==================== 2D RETRO WALL MODE ====================
    if state.mode == "2d_wall":
        mx = 0.0
        if ctx.input.is_any_down(["KeyA", "ArrowLeft"]):
            mx -= 1.0
        if ctx.input.is_any_down(["KeyD", "ArrowRight"]):
            mx += 1.0
        self.vx = mx * 8.6
        self.vz = 0.0
        self.transform.z = -32.4
        if mx > 0.1:
            self.transform.rotationY = math.pi * 0.5
        elif mx < -0.1:
            self.transform.rotationY = -math.pi * 0.5

        if ctx.input.was_any_pressed(["Space", "KeyW", "ArrowUp"]) and (self.grounded or state.coyote_timer > 0.0):
            self.vy = 13.0
            self.grounded = False
            state.coyote_timer = 0.0
            ctx.sound.play_jump()
            ctx.particles.emit({"x": px, "y": py - 0.8, "z": pz, "color": "#fef08a", "count": 8})

        # Keep player within 2D mural bounds & lock classic side-scroll camera
        if self.transform.x < -12.5:
            self.transform.x = -12.5
        elif self.transform.x > 12.5:
            self.transform.x = 12.5

        ctx.set_camera_pose({
            "x": max(-5.0, min(5.0, self.transform.x * 0.6)),
            "y": max(4.8, self.transform.y + 1.5),
            "z": -16.5,
            "lookAtX": max(-5.0, min(5.0, self.transform.x * 0.6)),
            "lookAtY": max(4.2, self.transform.y + 1.0),
            "lookAtZ": -33.5,
            "fov": 48,
        })

        # Exit pipe check (top-right pipe) or Q to cancel out
        exit_pipe = ctx.scene.get("ody_pipe_2d_out")
        if state.pipe_cooldown <= 0.0 and exit_pipe is not None:
            if math.hypot(self.transform.x - exit_pipe.transform.x, self.transform.y - exit_pipe.transform.y) < 2.2:
                state.mode = "3d"
                state.pipe_cooldown = 1.2
                self.transform.x = 11.5
                self.transform.y = 11.2
                self.transform.z = -28.0
                self.transform.rotationY = 0.0
                self.vx = 0.0
                self.vy = 6.5
                self.vz = 4.0
                state.cam_yaw = 0.0
                state.cam_yaw_vel = 0.0
                state.cam_anchor_y = self.transform.y
                state.cam_x = self.transform.x
                state.cam_y = self.transform.y + state.cam_height
                state.cam_z = self.transform.z - state.cam_dist
                ctx.set_camera_pose(None)
                _play_pipe_sfx(ctx)
                _set_banner(ctx, state, "🟩 2D壁画から3D世界へ帰還！", 2.6)
                _update_mode_hud(ctx, state)
        if state.pipe_cooldown <= 0.0 and ctx.input.was_pressed("KeyQ"):
            state.mode = "3d"
            state.pipe_cooldown = 1.0
            self.transform.x = -10.0
            self.transform.y = 2.0
            self.transform.z = -28.5
            self.transform.rotationY = 0.0
            state.cam_yaw = 0.0
            state.cam_yaw_vel = 0.0
            state.cam_anchor_y = self.transform.y
            state.cam_x = self.transform.x
            state.cam_y = self.transform.y + state.cam_height
            state.cam_z = self.transform.z - state.cam_dist
            ctx.set_camera_pose(None)
            _play_pipe_sfx(ctx)
            _update_mode_hud(ctx, state)

    # ==================== 3D ODYSSEY MODE ====================
    else:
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
        world_x = 0.0
        world_z = 0.0
        # Camera-relative forward & right basis derived from state.cam_yaw
        cam_fwd_x = math.sin(state.cam_yaw)
        cam_fwd_z = math.cos(state.cam_yaw)
        cam_right_x = -cam_fwd_z
        cam_right_z = cam_fwd_x

        if move_len > 0.0:
            nf = forward / move_len
            nr = right / move_len
            world_x = cam_fwd_x * nf + cam_right_x * nr
            world_z = cam_fwd_z * nf + cam_right_z * nr
            if state.gp_phase == "none":
                target_yaw = math.atan2(world_x, world_z)
                diff = _wrap_angle(target_yaw - self.transform.rotationY)
                turn_rate = 9.0 if self.grounded else 6.5
                self.transform.rotationY = _wrap_angle(
                    self.transform.rotationY + diff * _damp_alpha(turn_rate, dt)
                )

        # Ground Pound state machine (Shift / C in mid-air)
        if state.gp_phase == "stall":
            self.vx = 0.0
            self.vz = 0.0
            self.vy = 0.0
            self.gravityScale = 0.0
            self.transform.rotationX += 18.0 * dt
            state.gp_timer -= dt
            if state.gp_timer <= 0.0:
                state.gp_phase = "slam"
                self.gravityScale = 1.6
                self.vy = -24.5
                self.transform.rotationX = 0.0
        elif state.gp_phase == "slam":
            self.vx = 0.0
            self.vz = 0.0
            self.vy = min(self.vy, -22.0)
        else:
            self.gravityScale = 1.0
            self.transform.rotationX = 0.0
            base_speed = 7.6 if state.captured == "frog" else 7.4
            if ctx.input.is_any_down(["ShiftLeft", "ShiftRight"]) and self.grounded and state.captured is None:
                base_speed = 9.6

            target_vx = world_x * base_speed
            target_vz = world_z * base_speed

            # Odyssey-style weighted momentum & turnaround skid dust
            if state.skid_timer > 0.0:
                state.skid_timer = max(0.0, state.skid_timer - dt)
            cur_spd = math.hypot(self.vx, self.vz)
            if self.grounded and move_len > 0.1 and cur_spd > 4.5:
                dot_dir = (self.vx * world_x + self.vz * world_z) / max(0.001, cur_spd)
                if dot_dir < -0.55 and state.skid_timer <= 0.0:
                    state.skid_timer = 0.28
                    ctx.particles.emit({
                        "x": px,
                        "y": py - 0.65,
                        "z": pz,
                        "color": "#f8fafc",
                        "count": 8,
                        "speedMin": 1.0,
                        "speedMax": 3.2,
                        "spreadZ": 1.5,
                    })

            accel_rate = (9.5 if move_len > 0.05 else 10.5) if self.grounded else (6.0 if move_len > 0.05 else 2.0)
            v_alpha = _damp_alpha(accel_rate, dt)
            self.vx += (target_vx - self.vx) * v_alpha
            self.vz += (target_vz - self.vz) * v_alpha

            # Jump / Triple Jump / Long Jump / Ground Pound Jump / Frog Super Jump
            if ctx.input.was_pressed("Space") and (self.grounded or state.coyote_timer > 0.0):
                self.grounded = False
                state.coyote_timer = 0.0
                if state.captured == "frog":
                    self.vy = 20.5
                    _play_frog_sfx(ctx)
                    ctx.particles.emit({"x": px, "y": py - 0.7, "z": pz, "color": "#4ade80", "count": 18, "speedMax": 7.0, "spreadZ": 2.5})
                elif state.gp_land_timer > 0.0:
                    # Ground Pound Jump!
                    self.vy = 15.8
                    state.gp_land_timer = 0.0
                    state.jump_combo = 0
                    ctx.sound.play_tone(420.0, 920.0, 0.2, "triangle", 0.18)
                    ctx.particles.emit({"x": px, "y": py - 0.8, "z": pz, "color": "#facc15", "count": 16, "spreadZ": 2.2})
                elif ctx.input.is_any_down(["ShiftLeft", "ShiftRight"]) and move_len > 0.1:
                    # Long Jump!
                    self.vy = 10.6
                    self.vx = world_x * 11.8
                    self.vz = world_z * 11.8
                    state.jump_combo = 0
                    ctx.sound.play_tone(340.0, 680.0, 0.16, "triangle", 0.16)
                    ctx.particles.emit({"x": px, "y": py - 0.8, "z": pz, "color": "#38bdf8", "count": 12, "spreadZ": 2.0})
                else:
                    if state.combo_timer > 0.0 and move_len > 0.1:
                        state.jump_combo = min(3, state.jump_combo + 1)
                    else:
                        state.jump_combo = 1
                    if state.jump_combo == 3:
                        self.vy = 15.6
                        state.jump_combo = 0
                        ctx.sound.play_tone(480.0, 1080.0, 0.22, "triangle", 0.19)
                        ctx.particles.emit({"x": px, "y": py - 0.8, "z": pz, "color": "#fde047", "count": 20, "spreadZ": 2.5})
                    elif state.jump_combo == 2:
                        self.vy = 13.0
                        ctx.sound.play_tone(360.0, 740.0, 0.16, "triangle", 0.16)
                        ctx.particles.emit({"x": px, "y": py - 0.8, "z": pz, "color": "#bae6fd", "count": 10, "spreadZ": 2.0})
                    else:
                        self.vy = 11.4
                        ctx.sound.play_jump()
                        ctx.particles.emit({"x": px, "y": py - 0.8, "z": pz, "color": "#e0f2fe", "count": 8, "spreadZ": 1.8})

            # Trigger Ground Pound in mid-air (Shift or C)
            if not self.grounded and state.captured is None and ctx.input.was_any_pressed(["ShiftLeft", "ShiftRight", "KeyC"]):
                state.gp_phase = "stall"
                state.gp_timer = 0.14
                self.vy = 0.0
                self.vx = 0.0
                self.vz = 0.0
                ctx.sound.play_tone(520.0, 320.0, 0.1, "triangle", 0.14)

        # Cappy Hat Throw (E / F)
        cappy = ctx.scene.get("ody_cappy")
        if cappy is not None and state.captured is None:
            if not state.cap_active and ctx.input.was_any_pressed(["KeyE", "KeyF"]):
                state.cap_active = True
                state.cap_phase = "out"
                state.cap_timer = 0.0
                ang = self.transform.rotationY
                state.cap_dx = math.sin(ang)
                state.cap_dz = math.cos(ang)
                state.cap_start_x = px
                state.cap_start_y = py + 0.35
                state.cap_start_z = pz
                cappy.transform.x = px + state.cap_dx * 1.1
                cappy.transform.y = py + 0.35
                cappy.transform.z = pz + state.cap_dz * 1.1
                cappy.renderable.visible = True
                _play_cappy_sfx(ctx)

            if state.cap_active:
                state.cap_timer += dt
                if state.cap_phase == "out":
                    cappy.transform.x += state.cap_dx * 24.0 * dt
                    cappy.transform.z += state.cap_dz * 24.0 * dt
                    dist_out = math.hypot(cappy.transform.x - state.cap_start_x, cappy.transform.z - state.cap_start_z)
                    if dist_out >= 8.8 or state.cap_timer >= 0.38:
                        state.cap_phase = "hover"
                        state.cap_timer = 0.0
                elif state.cap_phase == "hover":
                    holding = ctx.input.is_any_down(["KeyE", "KeyF"])
                    max_hold = 1.35 if holding else 0.65
                    if state.cap_timer >= max_hold:
                        state.cap_phase = "return"
                elif state.cap_phase == "return":
                    rx = px - cappy.transform.x
                    ry = (py + 0.35) - cappy.transform.y
                    rz = pz - cappy.transform.z
                    d = math.sqrt(rx * rx + ry * ry + rz * rz)
                    if d < 1.35:
                        state.cap_active = False
                        state.cap_phase = "idle"
                        cappy.renderable.visible = False
                    else:
                        step = 28.0 * dt
                        cappy.transform.x += (rx / d) * step
                        cappy.transform.y += (ry / d) * step
                        cappy.transform.z += (rz / d) * step

                # Cappy interactions: collect items, hit ? blocks, defeat enemies, capture frog, hat bounce!
                if state.cap_active:
                    cx, cy, cz = cappy.transform.x, cappy.transform.y, cappy.transform.z
                    # Hat Jump (Cap Bounce) when airborne player touches hovering Cappy!
                    if state.cap_phase == "hover" and not self.grounded and not state.cap_bounced:
                        if math.hypot(px - cx, pz - cz) < 1.45 and abs((py - 0.5) - cy) < 1.35:
                            state.cap_bounced = True
                            state.cap_active = False
                            state.cap_phase = "idle"
                            cappy.renderable.visible = False
                            self.vy = 14.5
                            ctx.sound.play_tone(520.0, 1060.0, 0.18, "triangle", 0.19)
                            ctx.particles.emit({"x": cx, "y": cy, "z": cz, "color": "#fef08a", "count": 18, "spreadZ": 2.4})
                            _set_banner(ctx, state, "🎩 帽子ジャンプ！", 1.5)

                    # Collect nearby coins / purple coins / moons with Cappy
                    for tag in ("coin", "purple_coin", "moon"):
                        for item in ctx.scene.find_by_tag(tag):
                            if math.hypot(cx - item.transform.x, cz - item.transform.z) < 1.65 and abs(cy - item.transform.y) < 1.65:
                                _collect_item(self, ctx, state, item)

                    # Hit ? blocks with Cappy
                    for qb in ctx.scene.find_by_tag("qblock"):
                        if math.hypot(cx - qb.transform.x, cz - qb.transform.z) < 1.65 and abs(cy - qb.transform.y) < 1.65:
                            _trigger_qblock(self, ctx, state, qb)

                    # Defeat enemies with Cappy
                    for enemy in ctx.scene.find_by_tag("enemy"):
                        if math.hypot(cx - enemy.transform.x, cz - enemy.transform.z) < 1.6 and abs(cy - enemy.transform.y) < 1.6:
                            _defeat_enemy(self, ctx, state, enemy)

                    # Capture Bouncy Frog with Cappy!
                    frog = ctx.scene.get("ody_frog")
                    if frog is not None and frog.renderable.visible:
                        if math.hypot(cx - frog.transform.x, cz - frog.transform.z) < 1.85 and abs(cy - frog.transform.y) < 1.85:
                            state.captured = "frog"
                            state.cap_active = False
                            state.cap_phase = "idle"
                            cappy.renderable.visible = False
                            self.transform.x = frog.transform.x
                            self.transform.y = frog.transform.y + 0.5
                            self.transform.z = frog.transform.z
                            self.vy = 10.0
                            _play_frog_sfx(ctx)
                            ctx.particles.emit({"x": frog.transform.x, "y": frog.transform.y + 0.5, "z": frog.transform.z, "color": "#4ade80", "count": 26, "spreadZ": 2.8})
                            _set_banner(ctx, state, "🐸 カエルをキャプチャー！Space で滝の山頂へ大ジャンプしよう！", 4.0)
                            if not state.ach_frog:
                                state.ach_frog = True
                                ctx.unlock_achievement({
                                    "id": "ody_frog_capture",
                                    "title": "キャプチャー！カエル",
                                    "description": "帽子投げでカエルに変身した",
                                    "icon": "🐸",
                                }, "blocka-odyssey")
                            _update_mode_hud(ctx, state)

        # Enter 2D Retro Wall Pipe!
        in_pipe = ctx.scene.get("ody_pipe_2d_in")
        if state.pipe_cooldown <= 0.0 and state.captured is None and in_pipe is not None:
            if math.hypot(px - in_pipe.transform.x, pz - in_pipe.transform.z) < 2.2 and abs(py - in_pipe.transform.y) < 2.6:
                state.mode = "2d_wall"
                state.pipe_cooldown = 1.2
                state.cap_active = False
                if cappy is not None:
                    cappy.renderable.visible = False
                self.transform.x = -8.2
                self.transform.y = 2.6
                self.transform.z = -32.4
                self.vx = 0.0
                self.vy = 2.0
                self.vz = 0.0
                _play_pipe_sfx(ctx)
                _set_banner(ctx, state, "📺 2Dレトロ壁画コース突入！右上の出口土管＆ムーンを目指せ！", 3.8)
                if not state.ach_2d:
                    state.ach_2d = True
                    ctx.unlock_achievement({
                        "id": "ody_retro_pipe",
                        "title": "壁画の世界へ",
                        "description": "2Dレトロ土管に入った",
                        "icon": "📺",
                    }, "blocka-odyssey")
                _update_mode_hud(ctx, state)

        # Sky Island Shortcut Warp Pipe back to Plaza
        sky_pipe = ctx.scene.get("ody_pipe_sky_return")
        if state.pipe_cooldown <= 0.0 and sky_pipe is not None:
            if math.hypot(px - sky_pipe.transform.x, pz - sky_pipe.transform.z) < 2.1 and abs(py - sky_pipe.transform.y) < 2.4:
                state.pipe_cooldown = 1.2
                self.transform.x = 6.0
                self.transform.y = 3.2
                self.transform.z = 8.0
                self.vy = 8.5
                _play_pipe_sfx(ctx)
                _set_banner(ctx, state, "🟩 土管ワープで広場へ帰還！", 2.0)

        # ==================== ODYSSEY CALM BEHIND-BACK FOLLOW CAMERA ====================
        # R / V triggers smooth, gentle recenter behind Mario
        if ctx.input.was_any_pressed(["KeyR", "KeyV"]):
            state.cam_recenter_timer = 0.65

        if state.cam_recenter_timer > 0.0:
            state.cam_recenter_timer = max(0.0, state.cam_recenter_timer - dt)

        # Velocity-capped & eased behind-the-back yaw tracking (prevents dizzying fast spins!)
        yaw_err = _wrap_angle(self.transform.rotationY - state.cam_yaw)
        target_yaw_vel = 0.0
        if state.cam_recenter_timer > 0.0:
            target_yaw_vel = max(-2.8, min(2.8, yaw_err * 4.5))
        elif move_len > 0.05:
            is_pure_back = (forward < -0.5) and (abs(right) < 0.2)
            if not is_pure_back and abs(yaw_err) > 0.03:
                if abs(right) > 0.15:
                    # Gentle, comfortable ~60 deg/s max swing when steering right/left
                    max_rate = 1.15 if forward > 0.1 else 0.95
                    target_yaw_vel = max(-max_rate, min(max_rate, yaw_err * 1.15))
                else:
                    target_yaw_vel = max(-1.25, min(1.25, yaw_err * 1.45))
        elif abs(yaw_err) > 0.035 and abs(yaw_err) < math.pi * 0.65:
            # Gently finish settling behind Mario after stopping a turn
            target_yaw_vel = max(-0.85, min(0.85, yaw_err * 1.0))

        state.cam_yaw_vel += (target_yaw_vel - state.cam_yaw_vel) * _damp_alpha(4.8, dt)
        state.cam_yaw = _wrap_angle(state.cam_yaw + state.cam_yaw_vel * dt)

        # Ground-relative vertical anchoring with calm deadzone so jumps never bob the horizon
        cur_y = self.transform.y
        if self.grounded:
            state.cam_anchor_y += (cur_y - state.cam_anchor_y) * _damp_alpha(4.5, dt)
        else:
            if cur_y > state.cam_anchor_y + 3.0:
                state.cam_anchor_y += ((cur_y - 3.0) - state.cam_anchor_y) * _damp_alpha(4.0, dt)
            elif cur_y < state.cam_anchor_y - 1.2:
                state.cam_anchor_y += (cur_y - state.cam_anchor_y) * _damp_alpha(4.8, dt)

        # Steady framing & constant FOV during regular 3D play (no nauseating FOV pumping)
        target_dist = 10.4 if state.captured == "frog" else 8.4
        target_height = 4.1 if state.captured == "frog" else 3.3
        target_fov = 55.0 if state.captured == "frog" else 52.0
        d_alpha = _damp_alpha(3.2, dt)
        state.cam_dist += (target_dist - state.cam_dist) * d_alpha
        state.cam_height += (target_height - state.cam_height) * d_alpha
        state.cam_fov += (target_fov - state.cam_fov) * d_alpha

        cfx = math.sin(state.cam_yaw)
        cfz = math.cos(state.cam_yaw)
        desired_cam_x = self.transform.x - cfx * state.cam_dist
        desired_cam_y = max(1.2, state.cam_anchor_y + state.cam_height)
        desired_cam_z = self.transform.z - cfz * state.cam_dist

        # Keep gaze calmly anchored on Mario (tiny forward lead prevents horizon whip during turns)
        desired_look_x = self.transform.x + cfx * 0.45
        desired_look_y = state.cam_anchor_y + 1.0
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

    # ==================== COMMON PROXIMITY & OBJECTIVE CHECKS ====================
    px, py, pz = self.transform.x, self.transform.y, self.transform.z

    # Collect coins / purple coins / moons by touching
    for tag in ("coin", "purple_coin", "moon"):
        for item in ctx.scene.find_by_tag(tag):
            if math.hypot(px - item.transform.x, pz - item.transform.z) < 1.45 and abs(py - item.transform.y) < 1.6:
                _collect_item(self, ctx, state, item)

    # Hit ? blocks from underneath while jumping upward
    if self.vy > 0.5:
        for qb in ctx.scene.find_by_tag("qblock"):
            if math.hypot(px - qb.transform.x, pz - qb.transform.z) < 1.25 and 0.4 < (qb.transform.y - py) < 2.0:
                self.vy = -1.5
                _trigger_qblock(self, ctx, state, qb)

    # Enemy stomp vs side hit
    for enemy in ctx.scene.find_by_tag("enemy"):
        dx = px - enemy.transform.x
        dz = pz - enemy.transform.z
        dy = py - enemy.transform.y
        if math.hypot(dx, dz) < 1.35 and abs(dy) < 1.45:
            if dy > 0.35 or self.vy < -1.5 or state.gp_phase == "slam":
                _defeat_enemy(self, ctx, state, enemy)
                if state.gp_phase != "slam":
                    self.vy = 13.2
            elif state.hurt_cooldown <= 0.0:
                state.hurt_cooldown = 1.2
                state.coins = max(0, state.coins - 5)
                ctx.set_variable("coins", state.coins)
                self.vy = 7.5
                self.vx = (dx / max(0.2, math.hypot(dx, dz))) * 10.0
                self.vz = (dz / max(0.2, math.hypot(dx, dz))) * 10.0
                ctx.shake_camera(0.35, 0.25)
                ctx.sound.play_hit()
                _set_banner(ctx, state, "💢 敵にぶつかった！上から踏むか帽子(E)で倒そう！", 2.4)

    # Spinning fire-bar hazard check
    for hz in ctx.scene.find_by_tag("hazard"):
        if math.hypot(px - hz.transform.x, pz - hz.transform.z) < 1.5 and abs(py - hz.transform.y) < 1.2:
            if state.hurt_cooldown <= 0.0:
                state.hurt_cooldown = 1.2
                state.coins = max(0, state.coins - 5)
                ctx.set_variable("coins", state.coins)
                self.vy = 8.5
                ctx.shake_camera(0.35, 0.25)
                ctx.sound.play_hit()

    # Odyssey Airship Victory Check! (4+ Moons)
    ship = ctx.scene.get("ody_ship")
    if ship is not None and state.moons >= 4 and not state.cleared:
        if math.hypot(px - ship.transform.x, pz - ship.transform.z) < 5.0 and abs(py - ship.transform.y) < 4.5:
            state.cleared = True
            ctx.sound.play_clear()
            _play_moon_fanfare(ctx)
            for i in range(4):
                ctx.particles.emit({
                    "x": ship.transform.x + (i - 1.5) * 2.0,
                    "y": ship.transform.y + 3.5,
                    "z": ship.transform.z,
                    "color": ["#facc15", "#38bdf8", "#f472b6", "#4ade80"][i],
                    "count": 26,
                    "speedMin": 4.0,
                    "speedMax": 10.0,
                    "size": 0.36,
                    "life": 1.1,
                    "spreadZ": 3.5,
                })
            final_msg = (
                f"👑 SUPER ODYSSEY CLEAR! 全6ムーン完全制覇 (紫コイン {state.purple_coins}枚)"
                if state.moons >= 6
                else f"🎩 ODYSSEY CLEAR! パワームーン {state.moons}/6 で発進成功！"
            )
            total_score = int(ctx.get_hud().get("score") or 0) + 1000
            clear_time = round(state.elapsed, 2)
            rank_score = total_score + state.moons * 350 + state.purple_coins * 80
            rank = "S" if (state.moons >= 6 or rank_score >= 5200) else ("A" if rank_score >= 4000 else ("B" if rank_score >= 2800 else "C"))
            achs = [
                {"id": "ody_clear", "title": "オデッセイ出航！", "description": "飛行船で次の王国へ出発した", "icon": "🎩"}
            ]
            if state.moons >= 6:
                achs.append({"id": "ody_super_clear", "title": "100% スーパークリア", "description": "全6ムーンをコンプリートした", "icon": "👑"})
            ctx.set_result({
                "gameId": "blocka-odyssey",
                "title": "SUPER ODYSSEY CLEAR!" if state.moons >= 6 else "ODYSSEY CLEAR!",
                "subtitle": final_msg,
                "outcome": "clear",
                "rank": rank,
                "score": total_score,
                "timeSeconds": clear_time,
                "stats": [
                    {"label": "ムーン", "value": f"{state.moons} / 6"},
                    {"label": "紫コイン", "value": state.purple_coins},
                    {"label": "コイン", "value": state.coins},
                    {"label": "撃破", "value": state.defeated_enemies},
                ],
                "achievements": achs,
                "unlockedReward": "ゴールド衣装＆王冠スキン称号" if state.moons >= 6 else "王国パスポート勲章",
            })
            ctx.set_hud({
                "phase": "clear",
                "score": total_score,
                "message": final_msg,
            })

    # Safe fall respawn (Odyssey style: -10 coins instead of harsh game over)
    if self.transform.y < -4.5:
        if state.mode == "2d_wall":
            self.transform.x = -8.2
            self.transform.y = 2.6
            self.transform.z = -32.4
        else:
            self.transform.x = state.safe_x
            self.transform.y = state.safe_y
            self.transform.z = state.safe_z
        self.vx = 0.0
        self.vy = 2.0
        self.vz = 0.0
        state.gp_phase = "none"
        state.coins = max(0, state.coins - 10)
        ctx.set_variable("coins", state.coins)
        ctx.sound.play_tone(240.0, 110.0, 0.25, "sine", 0.16)
        _set_banner(ctx, state, "🌊 海に落ちた！コイン -10 で復帰", 2.0)
`;

export function createBlockaOdysseyScene(): SceneJSON {
  const entities: Entity[] = [];

  const addSolid = (
    id: string,
    name: string,
    tag: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    extra: Partial<Parameters<typeof createEntity>[0]> = {}
  ): void => {
    entities.push(
      createEntity({
        id,
        name,
        tag,
        transform: { x, y, z, width: w, height: h, depth: d },
        renderable: { type: 'box3d', color, roughness: 0.72, metalness: 0.05 },
        isStatic: true,
        ...extra,
      })
    );
  };

  // ==================== 1. OCEAN & MAIN KINGDOM ISLAND ====================
  entities.push(
    createEntity({
      id: 'ody_ocean',
      name: 'Sky Kingdom Ocean',
      tag: 'water',
      transform: { x: 0, y: -2.2, z: -8, width: 240, height: 0.5, depth: 240 },
      renderable: {
        type: 'box3d',
        color: '#0ea5e9',
        roughness: 0.15,
        metalness: 0.1,
        opacity: 0.85,
      },
      isStatic: true,
      isTrigger: true,
    })
  );

  // Main lush kingdom grassy island + sandy shore rim
  addSolid('ody_island_sand', 'Sandy Rim', 'terrain', 0, -1.35, -8, 86, 1.4, 86, '#fde68a');
  addSolid('ody_island_grass', 'Kingdom Plaza Grass', 'terrain', 0, -0.5, -8, 78, 1.0, 78, '#4ade80');
  // Cobblestone plaza center & pathway cross
  addSolid('ody_plaza_pad', 'Odyssey Landing Pad', 'terrain', 0, 0.06, 14, 14, 0.14, 14, '#e2e8f0');
  addSolid('ody_plaza_center', 'Central Stone Square', 'terrain', 0, 0.05, -4, 18, 0.12, 18, '#cbd5e1');
  addSolid('ody_path_ns', 'North-South Boulevard', 'terrain', 0, 0.04, -7, 6.5, 0.1, 44, '#e2e8f0');
  addSolid('ody_path_ew', 'East-West Boulevard', 'terrain', 0, 0.04, 2, 52, 0.1, 5.5, '#e2e8f0');

  // ==================== 2. ODYSSEY AIRSHIP & PLAYER & CAPPY ====================
  entities.push(
    createEntity({
      id: 'ody_ship',
      name: 'Odyssey Airship',
      tag: 'goal',
      transform: { x: 0, y: 2.8, z: 16.5, width: 7.4, height: 5.5, depth: 7.4 },
      renderable: {
        type: 'box3d',
        color: '#dc2626',
        visualPreset: 'odyssey_airship',
        visualAccent: '#facc15',
      },
      isStatic: true,
    }),
    // Power-up Aura & Return Beacon when 4+ Moons are collected!
    createEntity({
      id: 'ody_ship_aura',
      name: 'オデッセイ出航オーラ',
      tag: 'vfx',
      transform: { x: 0, y: 3.6, z: 16.5, width: 8.6, height: 7.2, depth: 8.6 },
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
      id: 'ody_ship_beacon',
      name: 'オデッセイ帰還光柱',
      tag: 'vfx',
      transform: { x: 0, y: 9.5, z: 16.5, width: 3.4, height: 19.0, depth: 3.4 },
      renderable: {
        type: 'box3d',
        color: '#facc15',
        visualPreset: 'story_beacon',
        visualAccent: '#ffffff',
        visible: false,
      },
      isStatic: true,
      isTrigger: true,
    }),
    createEntity({
      id: 'ody_gp_ring',
      name: 'ヒップドロップ衝撃波',
      tag: 'vfx',
      transform: { x: 0, y: -20, z: 0, width: 4.8, height: 0.4, depth: 4.8 },
      renderable: {
        type: 'box3d',
        color: '#4ade80',
        visualPreset: 'shockwave_ring',
        visualAccent: '#facc15',
        visible: false,
      },
      isStatic: true,
      isTrigger: true,
    })
  );

  // 3-Head-Tall Mario-style Odyssey Adventurer!
  entities.push(
    createEntity({
      id: 'ody_player',
      name: 'Odyssey Explorer',
      tag: 'player',
      transform: {
        x: 0,
        y: 0.95,
        z: 6.5,
        rotationY: Math.PI,
        width: 0.88,
        height: 1.48,
        depth: 0.82,
      },
      renderable: {
        type: 'character3d',
        color: '#dc2626',
        character: {
          presetId: 'odyssey_plumber',
          proportions: 'chibi',
          skinColor: '#fed7aa',
          hairColor: '#451a03',
          shirtColor: '#dc2626',
          pantsColor: '#1d4ed8',
          shoeColor: '#78350f',
          accentColor: '#facc15',
          eyeColor: '#0284c7',
          faceStyle: 'smile',
          hatStyle: 'cap',
          accessory: 'none',
          headScale: 1.0,
          bodyWidth: 1.04,
          limbLength: 0.96,
        },
      },
      gravityScale: 1,
      components: {
        script: {
          enabled: true,
          language: 'python',
          code: ODYSSEY_PLAYER_SCRIPT,
        },
      },
    })
  );

  // Flying Cappy Hat projectile entity
  entities.push(
    createEntity({
      id: 'ody_cappy',
      name: 'Cappy Hat',
      tag: 'cappy',
      transform: { x: 0, y: 2.0, z: 5.0, width: 1.2, height: 0.65, depth: 1.2 },
      renderable: {
        type: 'box3d',
        color: '#ef4444',
        visualPreset: 'cappy_hat',
        visualAccent: '#fef08a',
        visible: false,
      },
      isStatic: true,
      isTrigger: true,
    })
  );

  // ==================== 3. CENTRAL PLAZA ? BLOCKS & MOON #1 ====================
  for (let i = 0; i < 3; i++) {
    const bx = (i - 1) * 2.8;
    entities.push(
      createEntity({
        id: `ody_qblock_${i + 1}`,
        name: i === 1 ? 'Moon ? Block' : `Coin ? Block ${i + 1}`,
        tag: 'qblock',
        transform: { x: bx, y: 3.3, z: -4.5, width: 1.4, height: 1.4, depth: 1.4 },
        renderable: {
          type: 'box3d',
          color: '#f59e0b',
          visualPreset: 'question_block',
          visualAccent: '#ffffff',
        },
        isStatic: true,
      })
    );
  }
  addSolid('ody_brick_1', 'Plaza Brick L', 'prop', -1.4, 3.3, -4.5, 1.35, 1.35, 1.35, '#b45309');
  addSolid('ody_brick_2', 'Plaza Brick R', 'prop', 1.4, 3.3, -4.5, 1.35, 1.35, 1.35, '#b45309');

  // Moon #1 (hidden until center ? block is struck!)
  entities.push(
    createEntity({
      id: 'ody_moon_1',
      name: '広場のハテナムーン',
      tag: 'moon',
      transform: { x: 0, y: 5.4, z: -4.5, width: 1.4, height: 1.6, depth: 0.8 },
      renderable: {
        type: 'box3d',
        color: '#facc15',
        visualPreset: 'power_moon',
        visualAccent: '#fef08a',
        visible: false,
      },
      isStatic: true,
      isTrigger: true,
    })
  );

  // ==================== 4. METRO CLOCK TOWER (EAST) & MOON #2 ====================
  entities.push(
    createEntity({
      id: 'ody_clock_tower',
      name: 'Metro Clock Tower',
      tag: 'building',
      transform: { x: 25, y: 6.5, z: -4, width: 6.5, height: 13.0, depth: 6.5 },
      renderable: {
        type: 'box3d',
        color: '#cbd5e1',
        visualPreset: 'clock_tower',
        visualAccent: '#ef4444',
      },
      isStatic: true,
    })
  );
  // Red steel girder climbing ledges wrapping up the tower
  addSolid('ody_tower_step_1', 'Tower Girder 1', 'terrain', 19.5, 2.2, -1.5, 4.2, 0.5, 3.4, '#dc2626');
  addSolid('ody_tower_step_2', 'Tower Girder 2', 'terrain', 19.5, 5.2, -6.5, 4.2, 0.5, 3.4, '#dc2626');
  addSolid('ody_tower_step_3', 'Tower Girder 3', 'terrain', 25.0, 8.2, -9.8, 4.6, 0.5, 3.4, '#dc2626');
  addSolid('ody_tower_step_4', 'Tower Girder 4', 'terrain', 30.2, 11.0, -4.0, 3.8, 0.5, 4.4, '#dc2626');
  addSolid('ody_tower_roof', 'Tower Roof Pad', 'terrain', 25.0, 13.2, -4.0, 7.2, 0.5, 7.2, '#f1f5f9');

  // Helpful Jump Pad at Tower Base
  entities.push(
    createEntity({
      id: 'ody_tower_pad',
      name: 'Tower Bounce Pad',
      tag: 'gimmick',
      transform: { x: 18.0, y: 0.3, z: 3.5, width: 2.6, height: 0.5, depth: 2.6 },
      renderable: { type: 'cylinder3d', color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.45 },
      isStatic: true,
      components: {
        jumpPad: { ...createDefaultBehavior('jumpPad'), bounceForce: 17.0 },
      },
    })
  );

  // Moon #2 atop the Clock Tower!
  entities.push(
    createEntity({
      id: 'ody_moon_2',
      name: '時計塔のてっぺんムーン',
      tag: 'moon',
      transform: { x: 25.0, y: 14.9, z: -4.0, width: 1.4, height: 1.6, depth: 0.8 },
      renderable: {
        type: 'box3d',
        color: '#facc15',
        visualPreset: 'power_moon',
        visualAccent: '#fef08a',
      },
      isStatic: true,
      isTrigger: true,
    })
  );

  // ==================== 5. SKY ATHLETIC ISLAND (NORTH-EAST) & MOON #3 ====================
  // Launch pad from east meadow to Sky Island
  entities.push(
    createEntity({
      id: 'ody_sky_launch_pad',
      name: 'Sky Launch Pad',
      tag: 'gimmick',
      transform: { x: 24, y: 0.3, z: -15, width: 3.0, height: 0.5, depth: 3.0 },
      renderable: { type: 'cylinder3d', color: '#22d3ee', emissive: '#06b6d4', emissiveIntensity: 0.5 },
      isStatic: true,
      components: {
        jumpPad: { ...createDefaultBehavior('jumpPad'), bounceForce: 18.5 },
      },
    })
  );
  addSolid('ody_sky_plat_1', 'Sky Terrace Start', 'terrain', 24, 6.2, -21, 7.5, 0.9, 7.5, '#34d399');
  // Moving Sky Lift
  entities.push(
    createEntity({
      id: 'ody_sky_lift',
      name: 'Sky Moving Lift',
      tag: 'platform',
      transform: { x: 24, y: 7.4, z: -29, width: 4.8, height: 0.7, depth: 4.8 },
      renderable: { type: 'box3d', color: '#f59e0b', emissive: '#b45309', emissiveIntensity: 0.25 },
      isStatic: true,
      components: {
        patrol: { ...createDefaultBehavior('patrol'), axis: 'z', distance: 4.5, speed: 3.4 },
      },
    })
  );
  addSolid('ody_sky_plat_2', 'Sky Spinner Arena', 'terrain', 24, 8.6, -38, 10.5, 1.0, 10.5, '#60a5fa');
  // Spinning Mario Fire-Bar!
  entities.push(
    createEntity({
      id: 'ody_firebar',
      name: 'Spinning Fire Bar',
      tag: 'hazard',
      transform: { x: 24, y: 9.7, z: -38, width: 8.6, height: 0.55, depth: 0.55 },
      renderable: { type: 'box3d', color: '#ef4444', emissive: '#f97316', emissiveIntensity: 0.85 },
      isStatic: true,
      isTrigger: true,
      components: {
        spinner: { ...createDefaultBehavior('spinner'), axis: 'y', speed: 1.75 },
      },
    })
  );
  // Moon #3 on Sky Island!
  entities.push(
    createEntity({
      id: 'ody_moon_3',
      name: '空中アスレチックムーン',
      tag: 'moon',
      transform: { x: 24, y: 11.4, z: -41.5, width: 1.4, height: 1.6, depth: 0.8 },
      renderable: {
        type: 'box3d',
        color: '#facc15',
        visualPreset: 'power_moon',
        visualAccent: '#fef08a',
      },
      isStatic: true,
      isTrigger: true,
    })
  );
  // Return Warp Pipe on Sky Island
  entities.push(
    createEntity({
      id: 'ody_pipe_sky_return',
      name: 'Sky Return Pipe',
      tag: 'pipe',
      transform: { x: 28, y: 10.1, z: -35, width: 2.1, height: 2.2, depth: 2.1 },
      renderable: {
        type: 'box3d',
        color: '#16a34a',
        visualPreset: 'warp_pipe',
        visualAccent: '#4ade80',
      },
      isStatic: true,
    })
  );

  // ==================== 6. CASCADE WATERFALL PEAK & BOUNCY FROG (NORTH-WEST) & MOON #4 ====================
  addSolid('ody_cliff_tier_1', 'Waterfall Cliff Base', 'terrain', -25, 2.2, -23, 18, 4.6, 16, '#84cc16');
  addSolid('ody_cliff_tier_2', 'Waterfall Cliff Mid', 'terrain', -26, 6.8, -25, 13, 4.8, 12, '#65a30d');
  addSolid('ody_cliff_tier_3', 'Waterfall Summit', 'terrain', -27, 11.6, -26, 9.5, 5.0, 9.5, '#4ade80');
  // Sparkling blue waterfall cascade slabs
  entities.push(
    createEntity({
      id: 'ody_waterfall_sheet',
      name: 'Cascade Waterfall',
      tag: 'water',
      transform: { x: -24, y: 7.0, z: -18.2, width: 4.5, height: 14.0, depth: 0.6 },
      renderable: {
        type: 'box3d',
        color: '#38bdf8',
        emissive: '#0ea5e9',
        emissiveIntensity: 0.4,
        opacity: 0.82,
      },
      isStatic: true,
      isTrigger: true,
    })
  );
  // Bouncy Frog waiting near waterfall base to be Captured with Cappy!
  entities.push(
    createEntity({
      id: 'ody_frog',
      name: 'Bouncy Frog (Capture)',
      tag: 'capture_frog',
      transform: { x: -16.5, y: 0.75, z: -16.0, width: 1.4, height: 1.35, depth: 1.4 },
      renderable: {
        type: 'box3d',
        color: '#22c55e',
        visualPreset: 'bouncy_frog',
        visualAccent: '#facc15',
      },
      isStatic: true,
      isTrigger: true,
    })
  );
  // Moon #4 on top of Cascade Waterfall Summit!
  entities.push(
    createEntity({
      id: 'ody_moon_4',
      name: 'カエル大ジャンプの滝ムーン',
      tag: 'moon',
      transform: { x: -27, y: 15.6, z: -26, width: 1.4, height: 1.6, depth: 0.8 },
      renderable: {
        type: 'box3d',
        color: '#facc15',
        visualPreset: 'power_moon',
        visualAccent: '#fef08a',
      },
      isStatic: true,
      isTrigger: true,
    })
  );

  // ==================== 7. GOOMBA FORTRESS & GROUND POUND SWITCH (WEST) & MOON #5 ====================
  addSolid('ody_fort_floor', 'Fortress Courtyard', 'terrain', -26, 0.35, 6, 17, 0.8, 17, '#94a3b8');
  addSolid('ody_fort_wall_w', 'Fortress Wall W', 'building', -34, 2.6, 6, 1.4, 4.5, 17, '#64748b');
  addSolid('ody_fort_wall_n', 'Fortress Wall N', 'building', -26, 2.6, -2, 17, 4.5, 1.4, '#64748b');
  addSolid('ody_fort_wall_s', 'Fortress Wall S', 'building', -26, 2.6, 14, 17, 4.5, 1.4, '#64748b');

  // Glowing crimson Ground Pound Switch in fortress center
  entities.push(
    createEntity({
      id: 'ody_gp_switch',
      name: 'Ground Pound Switch',
      tag: 'gp_switch',
      transform: { x: -26, y: 0.9, z: 6, width: 2.6, height: 0.4, depth: 2.6 },
      renderable: {
        type: 'cylinder3d',
        color: '#ef4444',
        emissive: '#dc2626',
        emissiveIntensity: 0.65,
      },
      isStatic: true,
    })
  );

  // 3 Patrolling Goomba-style enemies guarding the Fortress
  const fortressEnemies = [
    { id: 'ody_enemy_1', x: -22, z: 3.0, axis: 'z' as const, dist: 3.5 },
    { id: 'ody_enemy_2', x: -29, z: 9.0, axis: 'x' as const, dist: 3.5 },
    { id: 'ody_enemy_3', x: -26, z: 1.5, axis: 'x' as const, dist: 4.0 },
  ];
  for (const en of fortressEnemies) {
    entities.push(
      createEntity({
        id: en.id,
        name: 'Fortress Goomba',
        tag: 'enemy',
        transform: { x: en.x, y: 1.35, z: en.z, width: 1.2, height: 1.2, depth: 1.2 },
        renderable: {
          type: 'sphere3d',
          color: '#b45309',
          emissive: '#78350f',
          emissiveIntensity: 0.25,
        },
        isStatic: true,
        colliderShape: 'sphere',
        components: {
          patrol: { ...createDefaultBehavior('patrol'), axis: en.axis, distance: en.dist, speed: 3.0 },
        },
      })
    );
  }

  // Moon #5 (spawns above switch when Ground Pounded!)
  entities.push(
    createEntity({
      id: 'ody_moon_5',
      name: '砦のヒップドロップムーン',
      tag: 'moon',
      transform: { x: -26, y: 3.4, z: 6, width: 1.4, height: 1.6, depth: 0.8 },
      renderable: {
        type: 'box3d',
        color: '#facc15',
        visualPreset: 'power_moon',
        visualAccent: '#fef08a',
        visible: false,
      },
      isStatic: true,
      isTrigger: true,
    })
  );

  // ==================== 8. 8-BIT 2D RETRO MURAL WALL & WARP PIPES (NORTH) & MOON #6 ====================
  // Tall stone backdrop mural wall
  addSolid('ody_2d_wall_back', '2D Retro Mural Wall', 'building', 0, 6.2, -34.2, 28, 12.8, 1.4, '#334155');
  // Upper exit terrace behind top of wall
  addSolid('ody_2d_upper_terrace', '2D Exit Terrace', 'terrain', 11.5, 9.6, -28.0, 7.5, 1.0, 8.0, '#4ade80');
  // 2D Retro Brick Ledges attached to the front face of the mural wall (z = -32.4)
  addSolid('ody_2d_floor', '2D Retro Floor', 'terrain', 0, 0.35, -32.4, 26, 0.8, 2.4, '#b45309');
  addSolid('ody_2d_ledge_1', '2D Brick Ledge 1', 'terrain', -4.2, 3.0, -32.4, 4.6, 0.9, 2.2, '#d97706');
  addSolid('ody_2d_ledge_2', '2D Brick Ledge 2', 'terrain', 1.6, 5.4, -32.4, 5.2, 0.9, 2.2, '#d97706');
  addSolid('ody_2d_ledge_3', '2D Brick Ledge 3', 'terrain', 8.0, 7.6, -32.4, 6.2, 0.9, 2.2, '#d97706');

  // 2D Retro ? Block decoration & reward
  entities.push(
    createEntity({
      id: 'ody_qblock_2d',
      name: '2D Retro ? Block',
      tag: 'qblock',
      transform: { x: 1.6, y: 8.4, z: -32.4, width: 1.35, height: 1.35, depth: 1.35 },
      renderable: {
        type: 'box3d',
        color: '#f59e0b',
        visualPreset: 'question_block',
        visualAccent: '#ffffff',
      },
      isStatic: true,
    })
  );

  // 2D Entry & Exit Green Warp Pipes
  entities.push(
    createEntity({
      id: 'ody_pipe_2d_in',
      name: '2D Mural Entry Pipe',
      tag: 'pipe',
      transform: { x: -10.5, y: 1.6, z: -31.8, width: 2.1, height: 2.4, depth: 2.1 },
      renderable: {
        type: 'box3d',
        color: '#16a34a',
        visualPreset: 'warp_pipe',
        visualAccent: '#4ade80',
      },
      isStatic: true,
    })
  );
  entities.push(
    createEntity({
      id: 'ody_pipe_2d_out',
      name: '2D Mural Exit Pipe',
      tag: 'pipe',
      transform: { x: 10.2, y: 9.2, z: -32.2, width: 2.0, height: 2.2, depth: 2.0 },
      renderable: {
        type: 'box3d',
        color: '#eab308',
        visualPreset: 'warp_pipe',
        visualAccent: '#fef08a',
      },
      isStatic: true,
    })
  );

  // Moon #6 inside the 2D Retro Mural course!
  entities.push(
    createEntity({
      id: 'ody_moon_6',
      name: '2Dレトロ壁画の秘密ムーン',
      tag: 'moon',
      transform: { x: 4.8, y: 9.4, z: -32.4, width: 1.4, height: 1.6, depth: 0.8 },
      renderable: {
        type: 'box3d',
        color: '#facc15',
        visualPreset: 'power_moon',
        visualAccent: '#fef08a',
      },
      isStatic: true,
      isTrigger: true,
    })
  );

  // ==================== 9. GOLD COINS, PURPLE REGIONAL COINS & SCENERY ====================
  const goldCoinPositions: Array<[number, number, number]> = [
    [0, 1.3, 1.5],
    [0, 1.3, -1.2],
    [0, 1.3, -9.5],
    [0, 1.3, -13.0],
    [0, 1.3, -16.5],
    [10, 1.3, 2.0],
    [14, 1.3, 2.0],
    [-10, 1.3, 2.0],
    [-14, 1.3, 2.0],
    [-4.2, 4.6, -32.4],
    [1.6, 7.0, -32.4],
    [24, 7.8, -21],
  ];
  goldCoinPositions.forEach(([x, y, z], idx) => {
    entities.push(
      createEntity({
        id: `ody_coin_${idx + 1}`,
        name: `Gold Coin ${idx + 1}`,
        tag: 'coin',
        transform: { x, y, z, width: 0.85, height: 0.85, depth: 0.35 },
        renderable: {
          type: 'box3d',
          color: '#facc15',
          visualPreset: 'gold_coin',
          visualAccent: '#fef08a',
        },
        isStatic: true,
        isTrigger: true,
      })
    );
  });

  const purpleCoinPositions: Array<[number, number, number]> = [
    [19.5, 3.6, -1.5],
    [25.0, 9.6, -9.8],
    [27.5, 14.8, -4.0],
    [-25.0, 5.8, -22.0],
    [-26.0, 10.6, -24.5],
    [-29.0, 2.1, 2.5],
    [24.0, 10.2, -35.0],
    [8.0, 9.2, -32.4],
  ];
  purpleCoinPositions.forEach(([x, y, z], idx) => {
    entities.push(
      createEntity({
        id: `ody_pcoin_${idx + 1}`,
        name: `Purple Coin ${idx + 1}`,
        tag: 'purple_coin',
        transform: { x, y, z, width: 0.9, height: 0.9, depth: 0.35 },
        renderable: {
          type: 'box3d',
          color: '#a855f7',
          visualPreset: 'purple_coin',
          visualAccent: '#e9d5ff',
        },
        isStatic: true,
        isTrigger: true,
      })
    );
  });

  // Joyful kingdom scenery: palms, pines, fluffy Lakitu clouds, coastal cliffs
  const palmPositions: Array<[number, number]> = [
    [14, 18],
    [-14, 18],
    [32, 14],
    [-33, -12],
    [16, -24],
  ];
  palmPositions.forEach(([x, z], idx) => {
    entities.push(
      createEntity({
        id: `ody_palm_${idx + 1}`,
        name: `Kingdom Palm ${idx + 1}`,
        tag: 'nature',
        transform: { x, y: 4.0, z, width: 4.4, height: 8.2, depth: 4.4 },
        renderable: {
          type: 'box3d',
          color: '#16a34a',
          visualPreset: 'palm_tree',
          visualAccent: '#92400e',
        },
        isStatic: true,
        isTrigger: true,
      })
    );
  });

  const pinePositions: Array<[number, number, number]> = [
    [-18, 3.2, -26],
    [-32, 3.2, -26],
    [-20, 3.2, 18],
    [22, 3.2, 20],
  ];
  pinePositions.forEach(([x, y, z], idx) => {
    entities.push(
      createEntity({
        id: `ody_pine_${idx + 1}`,
        name: `Kingdom Pine ${idx + 1}`,
        tag: 'nature',
        transform: { x, y, z, width: 3.4, height: 6.5, depth: 3.4 },
        renderable: {
          type: 'box3d',
          color: '#15803d',
          visualPreset: 'stylized_pine',
          visualAccent: '#6b3e1e',
        },
        isStatic: true,
        isTrigger: true,
      })
    );
  });

  const cloudPositions: Array<[number, number, number]> = [
    [-28, 22, -38],
    [8, 25, -45],
    [36, 23, -24],
    [-36, 21, 16],
  ];
  cloudPositions.forEach(([x, y, z], idx) => {
    entities.push(
      createEntity({
        id: `ody_cloud_${idx + 1}`,
        name: `Sky Cloud ${idx + 1}`,
        tag: 'nature',
        transform: { x, y, z, width: 5.5, height: 2.6, depth: 3.8 },
        renderable: {
          type: 'box3d',
          color: '#ffffff',
          visualPreset: 'lakitu_cloud',
          visualAccent: '#38bdf8',
        },
        isStatic: true,
        isTrigger: true,
      })
    );
  });

  // ==================== 10. UI WIDGETS (MOON HUD & RADAR) ====================
  const uiWidgets: UIWidget[] = [
    createUIWidget({
      id: 'ody_ui_moons',
      type: 'label',
      label: '🌙 ムーン (/6)',
      bindVariable: 'moons',
      x: 11,
      y: 12,
      color: 'rgba(15, 23, 42, 0.84)',
      textColor: '#facc15',
      fontSize: 13,
    }),
    createUIWidget({
      id: 'ody_ui_coins',
      type: 'label',
      label: '🪙 コイン',
      bindVariable: 'coins',
      x: 24,
      y: 12,
      color: 'rgba(15, 23, 42, 0.84)',
      textColor: '#fde047',
      fontSize: 13,
    }),
    createUIWidget({
      id: 'ody_ui_pcoins',
      type: 'label',
      label: '🟣 紫コイン',
      bindVariable: 'purple_coins',
      x: 36,
      y: 12,
      color: 'rgba(15, 23, 42, 0.84)',
      textColor: '#e9d5ff',
      fontSize: 13,
    }),
    createUIWidget({
      id: 'ody_ui_mode',
      type: 'label',
      label: '',
      bindVariable: 'odyssey_mode',
      x: 20,
      y: 19,
      color: 'rgba(12, 74, 110, 0.82)',
      textColor: '#e0f2fe',
      fontSize: 12,
    }),
    createUIWidget({
      id: 'ody_ui_tip',
      type: 'label',
      label: '',
      bindVariable: 'odyssey_tip',
      x: 50,
      y: 91,
      color: 'rgba(15, 23, 42, 0.82)',
      textColor: '#fef9c3',
      fontSize: 12,
    }),
    createUIWidget({
      id: 'ody_ui_radar',
      type: 'minimap',
      label: 'Odyssey Radar',
      x: 84,
      y: 14,
      color: 'rgba(15, 23, 42, 0.86)',
      minimapMode: 'radar',
      radarRange: 75,
      trackTag: 'coin',
      playerTag: 'player',
      markerTag: 'moon',
      landmarkTag: 'goal',
    }),
  ];

  return {
    version: 2,
    environment: {
      backgroundColor: '#38bdf8',
      skyPreset: 'day',
      bgmPreset: 'adventure',
      fogEnabled: true,
      fogColor: '#7dd3fc',
      fogNear: 75,
      fogFar: 220,
      ambientIntensity: 1.05,
    },
    variables: {
      moons: 0,
      coins: 0,
      purple_coins: 0,
      odyssey_mode: '🧢 3D冒険中 (E帽子 / Shiftヒップドロップ)',
      odyssey_tip: '🌙 パワームーンを4個以上集めて赤いオデッセイ号へ戻ろう！',
    },
    uiWidgets,
    entities: entities.map(serializeEntity),
  };
}
