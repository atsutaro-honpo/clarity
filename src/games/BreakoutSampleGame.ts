import {
  BehaviorSystem,
  type CollisionEvent,
  type GameContext,
  type IGameLogic,
  createEntity,
} from '../engine';

const PADDLE_SCRIPT = `# === ブロック崩し: パドル操作 ===
# 役割: A/D または ←/→ キーでパドルを左右に動かし、ステージ外へ出ないよう制限する
# 改造ヒント: 移動スピードを変えたいときは 10.5 の数値を大きく／小さくしよう
def on_update(self, ctx, dt, collisions, state):
    direction = 0.0
    if ctx.input.is_any_down(["KeyA", "ArrowLeft"]):
        direction -= 1.0
    if ctx.input.is_any_down(["KeyD", "ArrowRight"]):
        direction += 1.0
    # -5.0〜5.0 の範囲に制限して移動（dt を掛けるとフレームレートに依存しない）
    self.transform.x = max(-5.0, min(5.0, self.transform.x + direction * 10.5 * dt))
    self.physicsDirty = True  # transform を直接変えたら物理エンジンにも同期を依頼
`;

const BALL_SCRIPT = `# === ブロック崩し: ボール反射・破壊・クリア／ゲームオーバー判定 ===
# 役割: 衝突相手に応じて跳ね返り方向を計算し、ブロック破壊でスコア加算＆演出を行う
# 改造ヒント:
#   - 最低速度を上げる → speed < 7.5 と 8.4 を大きくする
#   - 1ブロックの点数 → state.score += 100 の 100 を変更
import math

def on_start(self, ctx, state):
    # ゲーム開始時にスコア・コンボ・経過時間を初期化
    state.score = 0
    state.combo = 0
    state.max_combo = 0
    state.elapsed = 0.0
    state.ach_combo = False
    ctx.set_variable("clarity_game_id", "custom-igamelogic-breakout")

def on_update(self, ctx, dt, collisions, state):
    state.elapsed = getattr(state, "elapsed", 0.0) + min(0.05, max(0.001, dt))
    # このフレームに起きたすべての衝突イベントを確認
    for ev in collisions:
        is_a = ev.entityA.id == self.id
        is_b = ev.entityB.id == self.id
        if not is_a and not is_b:
            continue

        # 自分以外の衝突相手と、自分向きの法線ベクトル (nx, ny) を求める
        other = ev.entityB if is_a else ev.entityA
        nx = ev.normalX if is_a else -ev.normalX
        ny = ev.normalY if is_a else -ev.normalY

        # 壁やブロックに当たったら速度の向きを反転
        if abs(nx) > 0.5:
            sign_x = 1.0 if nx >= 0.0 else -1.0
            self.vx = sign_x * max(4.5, abs(self.vx))
        if abs(ny) > 0.5:
            sign_y = 1.0 if ny >= 0.0 else -1.0
            self.vy = sign_y * max(6.5, abs(self.vy))

        if other.tag == "paddle":
            # パドルの中心からズレた位置に当たるほど横角度を付ける
            hit_offset = self.transform.x - other.transform.x
            self.vx = hit_offset * 4.2
            self.vy = abs(self.vy) or 6.8
            state.combo = 0
            ctx.sound.play_jump()
        elif other.tag == "brick" and ctx.scene.has(other.id):
            # ブロックを消してコンボ倍率スコア・効果音・画面揺れ・破片パーティクルを出す
            ctx.scene.remove(other.id)
            state.combo = getattr(state, "combo", 0) + 1
            if state.combo > getattr(state, "max_combo", 0):
                state.max_combo = state.combo
            pts = 100 + (state.combo - 1) * 50
            state.score += pts
            if state.combo >= 5 and not getattr(state, "ach_combo", False):
                state.ach_combo = True
                ctx.unlock_achievement({
                    "id": "breakout_combo_5",
                    "title": "5連ブレイク！",
                    "description": "パドルに戻さず5連続破壊",
                    "icon": "🔥",
                }, "custom-igamelogic-breakout")
            ctx.sound.play_coin()
            ctx.shake_camera(0.14, 0.1)
            ctx.particles.emit({
                "x": other.transform.x,
                "y": other.transform.y,
                "z": other.transform.z,
                "color": other.renderable.color,
                "count": 14,
            })

    # ボールが遅くなりすぎないよう最低速度をキープ
    speed = math.hypot(self.vx, self.vy)
    if 0.01 < speed < 7.5:
        scale = 8.4 / speed
        self.vx *= scale
        self.vy *= scale

    # ブロックが 0 個になったら全クリ！
    if len(ctx.scene.find_by_tag("brick")) == 0:
        ctx.sound.play_clear()
        clear_time = round(state.elapsed, 2)
        rank = "S" if state.score >= 2200 else ("A" if state.score >= 1800 else ("B" if state.score >= 1500 else "C"))
        ctx.set_result({
            "gameId": "custom-igamelogic-breakout",
            "title": "ALL CLEAR!",
            "subtitle": f"Score: {state.score} (Max Combo: {state.max_combo})",
            "outcome": "clear",
            "rank": rank,
            "score": state.score,
            "timeSeconds": clear_time,
            "stats": [
                {"label": "最大コンボ", "value": f"{state.max_combo} HIT"},
            ],
            "achievements": [
                {"id": "breakout_clear", "title": "ブレイクマスター", "description": "全ブロックを破壊した", "icon": "🧱"}
            ],
            "unlockedReward": "ゴールドボール称号" if rank == "S" else "ブレイク勲章",
        })
        ctx.set_hud({
            "phase": "clear",
            "score": state.score,
            "message": f"ALL CLEAR! Score: {state.score}",
        })
        return

    # 画面下端より落ちたらゲームオーバー
    if self.transform.y < -6.2:
        ctx.sound.play_game_over()
        ctx.set_result({
            "gameId": "custom-igamelogic-breakout",
            "title": "GAME OVER",
            "subtitle": "ボールを落としてしまった！",
            "outcome": "gameover",
            "score": state.score,
            "timeSeconds": round(state.elapsed, 2),
        })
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
