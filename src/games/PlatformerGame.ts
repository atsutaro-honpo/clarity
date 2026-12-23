import {
  BehaviorSystem,
  type CollisionEvent,
  type GameContext,
  type IGameLogic,
  createEntity,
} from '../engine';

/**
 * マリオ風横スクロールゲーム（汎用 BehaviorSystem 構成）
 * playerControl + patrol + hazard + collectible + spinner + goal で動作し、
 * エディタからそのまま敵速度やジャンプ力、Script 追加をカスタマイズできる。
 */
export class PlatformerGame implements IGameLogic {
  readonly name = 'Platformer';
  private readonly behaviors = new BehaviorSystem();
  private timeLeft = 60;

  init(ctx: GameContext): void {
    this.behaviors.reset();
    this.timeLeft = 60;

    ctx.scene.add(
      createEntity({
        name: 'Hero',
        tag: 'player',
        transform: { x: -8, y: -1.5, z: 0, width: 0.9, height: 1.2, depth: 0.9 },
        renderable: {
          type: 'box3d',
          color: '#38bdf8',
          emissive: '#0284c7',
          emissiveIntensity: 0.4,
        },
        gravityScale: 1,
        isStatic: false,
        components: {
          playerControl: { mode: 'platformer', moveSpeed: 6.8, jumpForce: 12.2 },
        },
      })
    );

    const platforms = [
      { name: 'Ground Start', x: -6, y: -3.5, w: 10, h: 1 },
      { name: 'Ground Mid', x: 5.5, y: -3.5, w: 8, h: 1 },
      { name: 'Ground End', x: 16, y: -3.5, w: 8, h: 1 },
      { name: 'Platform 1', x: -1.5, y: -0.8, w: 3.5, h: 0.6 },
      { name: 'Platform 2', x: 4.5, y: 1.0, w: 3.5, h: 0.6 },
      { name: 'Platform 3', x: 10.5, y: -0.5, w: 3.5, h: 0.6 },
    ];

    for (const p of platforms) {
      ctx.scene.add(
        createEntity({
          name: p.name,
          tag: 'ground',
          transform: { x: p.x, y: p.y, z: 0, width: p.w, height: p.h, depth: 2 },
          renderable: { type: 'box3d', color: '#475569' },
          isStatic: true,
        })
      );
    }

    const coins = [
      [-1.5, 0.5],
      [4.5, 2.3],
      [5.8, 2.3],
      [10.5, 0.8],
      [14.0, -1.8],
    ];
    coins.forEach(([x, y], i) => {
      ctx.scene.add(
        createEntity({
          name: `Coin ${i + 1}`,
          tag: 'coin',
          transform: { x, y, z: 0, width: 0.6, height: 0.6, depth: 0.6 },
          renderable: {
            type: 'sphere3d',
            color: '#facc15',
            emissive: '#f59e0b',
            emissiveIntensity: 1.5,
          },
          isStatic: true,
          isTrigger: true,
          components: {
            collectible: { score: 100, destroyOnCollect: true },
            spinner: { speedX: 0, speedY: 3.2, speedZ: 0 },
          },
        })
      );
    });

    const enemies = [
      { name: 'Slime 1', x: 5.5, y: -2.4, range: 3.0 },
      { name: 'Slime 2', x: 15.0, y: -2.4, range: 2.3 },
    ];
    for (const e of enemies) {
      ctx.scene.add(
        createEntity({
          name: e.name,
          tag: 'enemy',
          transform: { x: e.x, y: e.y, z: 0, width: 0.95, height: 0.9, depth: 0.95 },
          renderable: {
            type: 'box3d',
            color: '#f43f5e',
            emissive: '#e11d48',
            emissiveIntensity: 0.8,
          },
          gravityScale: 1,
          isStatic: false,
          components: {
            patrol: { axis: 'x', range: e.range, speed: 2.2, dir: -1 },
            hazard: { stompToDefeat: true, stompBounce: 9.5, score: 250 },
          },
        })
      );
    }

    ctx.scene.add(
      createEntity({
        name: 'Goal Flag',
        tag: 'goal',
        transform: { x: 18.5, y: -1.5, z: 0, width: 1.0, height: 3.0, depth: 1.0 },
        renderable: {
          type: 'box3d',
          color: '#34d399',
          emissive: '#10b981',
          emissiveIntensity: 1.7,
        },
        isStatic: true,
        isTrigger: true,
        components: {
          goal: { requireAllCollectibles: false, bonusScore: 500 },
        },
      })
    );

    ctx.setCameraTarget(-5, 0, 0);
    ctx.setHud({
      phase: 'title',
      score: 0,
      timeLeft: this.timeLeft,
      message: 'Platformer: A/D移動, Space/Wジャンプ, 敵は上から踏んで撃破！',
    });
  }

  onRestart(ctx: GameContext): void {
    this.behaviors.reset();
    this.timeLeft = 60;
    const player = ctx.scene.findOneByTag('player');
    if (player) {
      ctx.setCameraTarget(Math.max(-5, Math.min(15, player.transform.x + 2)), 0, 0);
    }
    ctx.setHud({
      score: 0,
      timeLeft: this.timeLeft,
    });
  }

  update(ctx: GameContext, dt: number, collisions: CollisionEvent[]): void {
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft <= 0) {
      ctx.sound.playGameOver();
      ctx.shakeCamera(0.45, 0.35);
      ctx.setHud({
        phase: 'gameover',
        timeLeft: 0,
        message: 'TIME UP!',
      });
      return;
    }

    this.behaviors.update(ctx, dt, collisions);
    ctx.setHud({ timeLeft: Math.round(this.timeLeft * 10) / 10 });
  }
}
