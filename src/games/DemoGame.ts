import {
  BehaviorSystem,
  type CollisionEvent,
  type GameContext,
  type IGameLogic,
  createEntity,
} from '../engine';

/**
 * 見下ろし型デモゲーム（汎用 BehaviorSystem: playerControl + collectible + spinner + goal 構成）
 * エディタ上で各オブジェクトのパラメータ変更や Custom Script 追加がそのまま行える。
 */
export class DemoGame implements IGameLogic {
  readonly name = 'Top-Down Demo';
  private readonly behaviors = new BehaviorSystem();
  private timeLeft = 45;

  init(ctx: GameContext): void {
    this.behaviors.reset();
    this.timeLeft = 45;

    ctx.scene.add(
      createEntity({
        name: 'Player',
        tag: 'player',
        transform: { x: -5, y: 0, z: 0, width: 1, height: 1, depth: 1 },
        renderable: {
          type: 'box3d',
          color: '#38bdf8',
          emissive: '#0284c7',
          emissiveIntensity: 0.45,
        },
        gravityScale: 0,
        isStatic: false,
        components: {
          playerControl: { mode: 'topdown', moveSpeed: 7.5, jumpForce: 0 },
        },
      })
    );

    const walls = [
      { name: 'Wall Top', x: 0, y: 5.5, w: 18, h: 1 },
      { name: 'Wall Bottom', x: 0, y: -5.5, w: 18, h: 1 },
      { name: 'Wall Left', x: -8.5, y: 0, w: 1, h: 12 },
      { name: 'Wall Right', x: 8.5, y: 0, w: 1, h: 12 },
      { name: 'Obstacle A', x: -1.5, y: 1.5, w: 1.4, h: 4.5 },
      { name: 'Obstacle B', x: 2.5, y: -1.5, w: 1.4, h: 4.5 },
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

    const coinPositions = [
      [-4.5, 3.2],
      [-4.5, -3.2],
      [0.5, 3.4],
      [0.5, -3.2],
      [5.0, 3.0],
    ];
    coinPositions.forEach(([x, y], index) => {
      ctx.scene.add(
        createEntity({
          name: `Coin ${index + 1}`,
          tag: 'coin',
          transform: { x, y, z: 0, width: 0.65, height: 0.65, depth: 0.65 },
          renderable: {
            type: 'sphere3d',
            color: '#facc15',
            emissive: '#f59e0b',
            emissiveIntensity: 1.4,
          },
          isStatic: true,
          isTrigger: true,
          components: {
            collectible: { score: 100, destroyOnCollect: true },
            spinner: { speedX: 0, speedY: 3.0, speedZ: 0 },
          },
        })
      );
    });

    ctx.scene.add(
      createEntity({
        name: 'Goal Portal',
        tag: 'goal',
        transform: { x: 6.2, y: -2.8, z: 0, width: 1.3, height: 1.3, depth: 1.3 },
        renderable: {
          type: 'box3d',
          color: '#34d399',
          emissive: '#10b981',
          emissiveIntensity: 1.6,
        },
        isStatic: true,
        isTrigger: true,
        components: {
          goal: { requireAllCollectibles: true, bonusScore: 300 },
        },
      })
    );

    ctx.setCameraTarget(0, 0, 0);
    ctx.setHud({
      phase: 'title',
      score: 0,
      timeLeft: this.timeLeft,
      message: 'Top-Down Demo: 全コインを集めてゴールへ！ (BehaviorSystem 駆動)',
    });
  }

  onRestart(ctx: GameContext): void {
    this.behaviors.reset();
    this.timeLeft = 45;
    ctx.setCameraTarget(0, 0, 0);
    ctx.setHud({
      score: 0,
      timeLeft: this.timeLeft,
    });
  }

  update(ctx: GameContext, dt: number, collisions: CollisionEvent[]): void {
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft <= 0) {
      ctx.sound.playGameOver();
      ctx.shakeCamera(0.4, 0.3);
      ctx.setHud({
        phase: 'gameover',
        timeLeft: 0,
        message: 'TIME UP! もう一度挑戦しよう',
      });
      return;
    }

    this.behaviors.update(ctx, dt, collisions);
    ctx.setHud({ timeLeft: Math.round(this.timeLeft * 10) / 10 });
  }
}
