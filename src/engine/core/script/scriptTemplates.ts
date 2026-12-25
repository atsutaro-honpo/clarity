export interface ScriptTemplateItem {
  key: string;
  label: string;
  code: string;
}

/**
 * 全組み込みスクリプトテンプレート（CPython 3.14 / Pyodide・snake_case API 統一）
 */
export const SCRIPT_TEMPLATES: readonly ScriptTemplateItem[] = [
  {
    key: 'floating',
    label: '浮遊 & 回転 (Floating)',
    code: `import math

def on_start(self, ctx, state):
    state.base_y = self.transform.y
    state.t = 0.0

def on_update(self, ctx, dt, collisions, state):
    state.t += dt
    self.transform.y = state.base_y + math.sin(state.t * 3.0) * 0.45
    self.transform.rotationY += dt * 1.8
`,
  },
  {
    key: 'kartRacer',
    label: 'カート走行 + ドリフト + 追従カメラ (Kart Racer)',
    code: `import math

def on_start(self, ctx, state):
    state.speed = 0.0
    state.drift = 0.0
    state.boost_t = 0.0
    state.score = 0
    state.track = None
    state.road_half = 8.0
    state.yaw = self.transform.rotationY or 0.0
    state.up = {"x": 0.0, "y": 1.0, "z": 0.0}
    state.boost_pads = ctx.scene.find_by_tag("boostpad")

    road = next(
        (
            e
            for e in ctx.scene.get_all()
            if e.renderable.type == "splineRoad3d"
            and e.renderable.splineRoad is not None
            and len(e.renderable.splineRoad.controlPoints) >= 2
        ),
        None,
    )
    if road is not None:
        cfg = road.renderable.splineRoad
        state.track = SplinePath(
            cfg.controlPoints,
            closed=cfg.closed is not False,
            segments=cfg.segments or 160,
        )
        state.road_half = (cfg.roadWidth or 16.0) * 0.5
        proj = state.track.projectPosition(
            self.transform.x, self.transform.y, self.transform.z
        )
        state.last_s = proj.s
        state.yaw = math.atan2(-proj.sample.tx, -proj.sample.tz)

    state.cam = {
        "x": self.transform.x + math.sin(state.yaw) * 10.0,
        "y": self.transform.y + 4.5,
        "z": self.transform.z + math.cos(state.yaw) * 10.0,
    }

def on_update(self, ctx, dt, collisions, state):
    brake = 1.0 if ctx.input.is_any_down(["KeyS", "ArrowDown"]) else 0.0
    manual_throttle = 1.0 if ctx.input.is_any_down(["KeyW", "ArrowUp"]) else 0.0
    auto_throttle = 1.0 if ctx.input.get_axis("auto_accel") > 0.5 else 0.0
    throttle = 0.0 if brake > 0.0 else max(manual_throttle, auto_throttle)
    raw_steer = max(
        -1.0,
        min(
            1.0,
            (1.0 if ctx.input.is_any_down(["KeyD", "ArrowRight"]) else 0.0)
            - (1.0 if ctx.input.is_any_down(["KeyA", "ArrowLeft"]) else 0.0)
            + ctx.input.get_axis("steer"),
        ),
    )
    steer = (1.0 if raw_steer >= 0.0 else -1.0) * (abs(raw_steer) ** 1.25)
    drift_hold = ctx.input.is_down("Space")

    if state.boost_t > 0.0:
        state.boost_t = max(0.0, state.boost_t - dt)

    max_speed = 46.0 if state.boost_t > 0.0 else 32.0
    if throttle > 0.0:
        state.speed = min(max_speed, state.speed + 24.0 * dt)
    elif brake > 0.0:
        state.speed = max(-10.0, state.speed - 30.0 * dt)
    else:
        state.speed *= max(0.0, 1.0 - 2.4 * dt)

    if drift_hold and state.speed > 10.0 and steer != 0.0:
        state.drift += dt
    else:
        if state.drift > 0.65:
            state.boost_t = 1.1
            state.speed = min(46.0, state.speed + 10.0)
            ctx.sound.play_tone(340, 880, 0.2, "sawtooth", 0.14)
        state.drift = 0.0

    turn_rate = 2.05 if drift_hold else 1.85
    speed_factor = min(1.0, abs(state.speed) / 8.0)
    state.yaw -= steer * turn_rate * speed_factor * dt

    fx = -math.sin(state.yaw)
    fz = -math.cos(state.yaw)
    nx = self.transform.x + fx * state.speed * dt
    nz = self.transform.z + fz * state.speed * dt
    ny = self.transform.y

    if state.track is not None:
        proj = state.track.projectPosition(nx, ny, nz, state.last_s)
        state.last_s = proj.s
        s = proj.sample
        lim = state.road_half - 1.1
        lat = max(-lim, min(lim, proj.lateral))
        if abs(proj.lateral) > lim:
            track_yaw = math.atan2(-s.tx, -s.tz)
            diff = ((track_yaw - state.yaw + math.pi) % (math.pi * 2.0)) - math.pi
            state.yaw += diff * min(1.0, dt * 7.0)
            fx = -math.sin(state.yaw)
            fz = -math.cos(state.yaw)
            if state.speed > 16.0:
                state.speed *= max(0.88, 1.0 - dt * 1.8)
        nx = s.x + s.rx * lat + s.ux * 0.6
        ny = s.y + s.ry * lat + s.uy * 0.6
        nz = s.z + s.rz * lat + s.uz * 0.6
        dot = fx * s.ux + fz * s.uz
        pfx, pfy, pfz = fx - dot * s.ux, -dot * s.uy, fz - dot * s.uz
        pl = math.hypot(pfx, pfy, pfz) or 1.0
        pfx, pfy, pfz = pfx / pl, pfy / pl, pfz / pl
        rx = pfy * s.uz - pfz * s.uy
        ry = pfz * s.ux - pfx * s.uz
        rz = pfx * s.uy - pfy * s.ux
        rl = math.hypot(rx, ry, rz) or 1.0
        eul = basis_to_euler_xyz(
            rx / rl, ry / rl, rz / rl,
            s.ux, s.uy, s.uz,
            pfx, pfy, pfz,
        )
        self.transform.rotationX = eul.rotation_x
        self.transform.rotationY = eul.rotation_y
        self.transform.rotationZ = eul.rotation_z
        state.up = {"x": s.ux, "y": s.uy, "z": s.uz}
    else:
        self.transform.rotationY = state.yaw

    for pad in state.boost_pads:
        pt = pad.transform
        dx = nx - pt.x
        dy = ny - pt.y
        dz = nz - pt.z
        if abs(dy) > 2.2:
            continue
        ang = pt.rotationY or 0.0
        ca = math.cos(ang)
        sa = math.sin(ang)
        lx = dx * ca - dz * sa
        lz = dx * sa + dz * ca
        hw = (pt.width or 4.0) * 0.5 + 0.9
        hd = (pt.depth or 6.0) * 0.5 + 0.9
        if abs(lx) <= hw and abs(lz) <= hd:
            if state.boost_t < 0.7:
                ctx.sound.play_tone(340, 880, 0.2, "sawtooth", 0.14)
            state.boost_t = max(state.boost_t, 0.9)
            state.speed = max(state.speed, 44.0)
            break

    self.transform.x = nx
    self.transform.y = ny
    self.transform.z = nz
    self.vx = fx * state.speed
    self.vz = fz * state.speed

    up = state.up
    dist = 10.5
    alpha = min(1.0, dt * 8.0)
    state.cam["x"] += (nx - fx * dist + up["x"] * 4.2 - state.cam["x"]) * alpha
    state.cam["y"] += (ny + up["y"] * 4.2 - state.cam["y"]) * alpha
    state.cam["z"] += (nz - fz * dist + up["z"] * 4.2 - state.cam["z"]) * alpha
    ctx.set_camera_pose({
        "x": state.cam["x"],
        "y": state.cam["y"],
        "z": state.cam["z"],
        "lookAtX": nx + fx * 8.0 + up["x"] * 1.1,
        "lookAtY": ny + up["y"] * 1.1,
        "lookAtZ": nz + fz * 8.0 + up["z"] * 1.1,
        "upX": up["x"],
        "upY": up["y"],
        "upZ": up["z"],
        "fov": 66.0 if state.boost_t > 0.0 else 56.0,
    })
    ctx.set_variable("kart_speed", f"{round(max(0.0, state.speed) * 3.6)} km/h")
`,
  },
  {
    key: 'vehicle',
    label: '簡易カー操作 + Raycast接地 (Vehicle)',
    code: `import math

def on_start(self, ctx, state):
    state.yaw = self.transform.rotationY
    state.speed = 0.0

def on_update(self, ctx, dt, collisions, state):
    throttle = ctx.input.is_any_down(["KeyW", "ArrowUp"])
    brake = ctx.input.is_any_down(["KeyS", "ArrowDown"])
    steer = (
        (1.0 if ctx.input.is_any_down(["KeyD", "ArrowRight"]) else 0.0)
        - (1.0 if ctx.input.is_any_down(["KeyA", "ArrowLeft"]) else 0.0)
    )

    if throttle:
        state.speed = min(28.0, state.speed + 22.0 * dt)
    elif brake:
        state.speed = max(-8.0, state.speed - 28.0 * dt)
    else:
        state.speed *= max(0.0, 1.0 - 3.0 * dt)

    state.yaw -= steer * 2.1 * min(1.0, abs(state.speed) / 8.0) * dt
    self.transform.rotationY = state.yaw
    self.vx = -math.sin(state.yaw) * state.speed
    self.vz = -math.cos(state.yaw) * state.speed

    # 汎用 Raycast で足元の地面を検知し、Space でジャンプ
    hit = ctx.raycast(
        {"x": self.transform.x, "y": self.transform.y, "z": self.transform.z},
        {"x": 0.0, "y": -1.0, "z": 0.0},
        {"maxDistance": 1.0, "excludeIds": [self.id]},
    )
    if hit is not None and ctx.input.was_pressed("Space"):
        self.vy = 11.0
        ctx.sound.play_jump()
`,
  },
  {
    key: 'turret',
    label: 'Raycast 索敵タレット (Turret)',
    code: `import math

def on_start(self, ctx, state):
    state.cd = 0.0

def on_update(self, ctx, dt, collisions, state):
    state.cd = max(0.0, state.cd - dt)
    player = ctx.scene.find_one_by_tag("player")
    if player is None:
        return

    dx = player.transform.x - self.transform.x
    dz = player.transform.z - self.transform.z
    self.transform.rotationY = math.atan2(-dx, -dz)

    hit = ctx.raycast(
        {"x": self.transform.x, "y": self.transform.y, "z": self.transform.z},
        {"x": dx, "y": 0.0, "z": dz},
        {"maxDistance": 18.0, "excludeIds": [self.id], "excludeTriggers": True},
    )

    if hit is not None and hit.entity.id == player.id and state.cd <= 0.0:
        state.cd = 1.1
        length = math.hypot(dx, dz) or 1.0
        ctx.scene.add(
            create_entity({
                "name": "TurretShot",
                "tag": "bullet",
                "transform": {
                    "x": self.transform.x + (dx / length) * 1.2,
                    "y": self.transform.y,
                    "z": self.transform.z + (dz / length) * 1.2,
                    "width": 0.4,
                    "height": 0.4,
                    "depth": 0.4,
                },
                "renderable": {
                    "type": "sphere3d",
                    "color": "#f43f5e",
                    "emissive": "#e11d48",
                    "emissiveIntensity": 1.6,
                },
                "vx": (dx / length) * 14.0,
                "vz": (dz / length) * 14.0,
                "isTrigger": True,
                "components": {
                    "projectile": {
                        "lifetime": 2.2,
                        "destroyOnHit": True,
                        "destroyTargetTag": "player",
                        "score": 0,
                    }
                },
            })
        )
`,
  },
  {
    key: 'breakoutBall',
    label: 'ブロック崩しボール (Breakout Ball)',
    code: `import math

def on_start(self, ctx, state):
    state.total_bricks = len(ctx.scene.find_by_tag("brick"))
    state.score = 0

def on_update(self, ctx, dt, collisions, state):
    if self.transform.y < -6.2:
        ctx.sound.play_game_over()
        ctx.set_hud({"phase": "gameover", "message": "ボールが落下しました！"})
        return
    speed = 9.0
    length = math.hypot(self.vx, self.vy) or 1.0
    self.vx = (self.vx / length) * speed
    self.vy = (self.vy / length) * speed

def on_collide(self, other, ctx, state):
    if other.tag == "paddle":
        half_w = max(0.5, other.transform.width * 0.5)
        offset = (self.transform.x - other.transform.x) / half_w
        self.vx = offset * 7.5
        self.vy = abs(self.vy)
        ctx.sound.play_jump()
    elif other.tag == "brick":
        ctx.scene.remove(other.id)
        ctx.sound.play_coin()
        ctx.particles.emit({
            "x": other.transform.x,
            "y": other.transform.y,
            "z": other.transform.z,
            "count": 14,
            "color": other.renderable.color,
        })
        state.score = state.get("score", 0) + 100
        ctx.set_hud({"score": state.score})
        if len(ctx.scene.find_by_tag("brick")) == 0:
            ctx.sound.play_clear()
            ctx.set_hud({"phase": "clear", "message": "全ブロック破壊クリア！"})
`,
  },
  {
    key: 'patrol',
    label: '往復パトロール (Patrol)',
    code: `def on_start(self, ctx, state):
    state.origin_x = self.transform.x
    state.dir = 1
    state.bounces = 0

def on_update(self, ctx, dt, collisions, state):
    self.transform.x += state.dir * 4.0 * dt
    if self.transform.x > state.origin_x + 5.0 and state.dir > 0:
        state.dir = -1
        state.bounces += 1
        print(f"Turn left! bounces = {state.bounces}")
    elif self.transform.x < state.origin_x - 5.0 and state.dir < 0:
        state.dir = 1
        state.bounces += 1
        print(f"Turn right! bounces = {state.bounces}")
`,
  },
];
