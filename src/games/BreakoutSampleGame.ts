import {
  BehaviorSystem,
  type CollisionEvent,
  type GameContext,
  type IGameLogic,
  createEntity,
} from '../engine';

const PADDLE_SCRIPT = `def on_update(self, ctx, dt, collisions, state):
    direction = 0.0
    if ctx.input.is_any_down(["KeyA", "ArrowLeft"]):
        direction -= 1.0
    if ctx.input.is_any_down(["KeyD", "ArrowRight"]):
        direction += 1.0
    self.transform.x = max(-5.0, min(5.0, self.transform.x + direction * 10.5 * dt))
    self.physicsDirty = True
`;

const BALL_SCRIPT = `import math

def on_start(self, ctx, state):
    state.score = 0

def on_update(self, ctx, dt, collisions, state):
    for ev in collisions:
        is_a = ev.entityA.id == self.id
        is_b = ev.entityB.id == self.id
        if not is_a and not is_b:
            continue

        other = ev.entityB if is_a else ev.entityA
        nx = ev.normalX if is_a else -ev.normalX
        ny = ev.normalY if is_a else -ev.normalY

        if abs(nx) > 0.5:
            sign_x = 1.0 if nx >= 0.0 else -1.0
            self.vx = sign_x * max(4.5, abs(self.vx))
        if abs(ny) > 0.5:
            sign_y = 1.0 if ny >= 0.0 else -1.0
            self.vy = sign_y * max(6.5, abs(self.vy))

        if other.tag == "paddle":
            hit_offset = self.transform.x - other.transform.x
            self.vx = hit_offset * 4.2
            self.vy = abs(self.vy) or 6.8
            ctx.sound.play_jump()
        elif other.tag == "brick" and ctx.scene.has(other.id):
            ctx.scene.remove(other.id)
            state.score += 100
            ctx.sound.play_coin()
            ctx.shake_camera(0.14, 0.1)
            ctx.particles.emit({
                "x": other.transform.x,
                "y": other.transform.y,
                "z": other.transform.z,
                "color": other.renderable.color,
                "count": 14,
            })

    speed = math.hypot(self.vx, self.vy)
    if 0.01 < speed < 7.5:
        scale = 8.4 / speed
        self.vx *= scale
        self.vy *= scale

    if len(ctx.scene.find_by_tag("brick")) == 0:
        ctx.sound.play_clear()
        ctx.set_hud({
            "phase": "clear",
            "score": state.score,
            "message": f"ALL CLEAR! Score: {state.score}",
        })
        return

    if self.transform.y < -6.2:
        ctx.sound.play_game_over()
        ctx.set_hud({
            "phase": "gameover",
            "score": state.score,
            "message": "ボールを落としてしまった！",
        })
        return

    ctx.set_hud({"score": state.score})
`;

/**
 * エディタ内 Custom Script（ScriptRuntime + BehaviorSystem）で作られた 3D ブロック崩し。
 * STOP 後に Paddle や Ball を選択すると、Inspector からスクリプトコードを書き換えて改造できる。
 */
export class BreakoutSampleGame implements IGameLogic {
  readonly name = 'Breakout (Custom Script)';
  private readonly behaviors = new BehaviorSystem();

  init(ctx: GameContext): void {
    this.behaviors.reset();

    const walls = [
      { name: 'Top Wall', x: 0, y: 5.5, w: 14, h: 0.7 },
      { name: 'Left Wall', x: -6.8, y: 0, w: 0.7, h: 12 },
      { name: 'Right Wall', x: 6.8, y: 0, w: 0.7, h: 12 },
    ];
    for (const w of walls) {
      ctx.scene.add(
        createEntity({
          name: w.name,
          tag: 'wall',
          transform: { x: w.x, y: w.y, z: 0, width: w.w, height: w.h, depth: 1.2 },
          renderable: { type: 'box3d', color: '#334155' },
          isStatic: true,
        })
      );
    }

    ctx.scene.add(
      createEntity({
        name: 'Paddle',
        tag: 'paddle',
        transform: { x: 0, y: -4.4, z: 0, width: 2.8, height: 0.45, depth: 1 },
        renderable: { type: 'box3d', color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.7 },
        isStatic: true,
        components: {
          script: { enabled: true, code: PADDLE_SCRIPT, language: 'python' },
        },
      })
    );

    ctx.scene.add(
      createEntity({
        name: 'Ball',
        tag: 'ball',
        transform: { x: 0, y: -3.2, z: 0, width: 0.55, height: 0.55, depth: 0.55 },
        renderable: { type: 'sphere3d', color: '#fde047', emissive: '#f59e0b', emissiveIntensity: 1.4 },
        vx: 4.5,
        vy: 6.8,
        gravityScale: 0,
        isStatic: false,
        components: {
          script: { enabled: true, code: BALL_SCRIPT, language: 'python' },
        },
      })
    );

    const colors = ['#f43f5e', '#fb923c', '#34d399'];
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 5; col++) {
        ctx.scene.add(
          createEntity({
            name: `Brick ${row + 1}-${col + 1}`,
            tag: 'brick',
            transform: {
              x: -4.4 + col * 2.2,
              y: 3.4 - row * 1.1,
              z: 0,
              width: 1.9,
              height: 0.65,
              depth: 1.0,
            },
            renderable: {
              type: 'box3d',
              color: colors[row],
              emissive: colors[row],
              emissiveIntensity: 0.45,
            },
            isStatic: true,
          })
        );
      }
    }

    ctx.setCameraTarget(0, 0.2, 0);
    ctx.setHud({
      phase: 'title',
      score: 0,
      timeLeft: 0,
      message: 'Breakout (Custom Script): A/D操作 · STOP後 Paddle/Ball の Script を直接改造可能！',
    });
  }

  onRestart(ctx: GameContext): void {
    this.behaviors.reset();
    ctx.setCameraTarget(0, 0.2, 0);
    ctx.setHud({ score: 0, timeLeft: 0 });
  }

  update(ctx: GameContext, dt: number, collisions: CollisionEvent[]): void {
    this.behaviors.update(ctx, dt, collisions);
  }
}
