import {
  BehaviorSystem,
  type CollisionEvent,
  type GameContext,
  type IGameLogic,
  createEntity,
} from '../engine';

/**
 * 何もない広い空間からパーツを配置し、Behavior コンポーネントを載せて
 * 自由にゲームを作れるサンドボックス（Blank World）モード。
 */
export class SandboxGame implements IGameLogic {
  readonly name = 'Blank Sandbox';
  private readonly behaviors = new BehaviorSystem();

  init(ctx: GameContext): void {
    this.behaviors.reset();

    // 広い基準フロアだけ 1 枚配置（Clear World で完全な無空間にも可能）
    ctx.scene.add(
      createEntity({
        name: 'Base Ground',
        tag: 'ground',
        transform: { x: 0, y: -3.5, z: 0, width: 32, height: 1, depth: 8 },
        renderable: { type: 'box3d', color: '#334155' },
        isStatic: true,
      })
    );

    ctx.setCameraTarget(0, 0, 0);
    ctx.setHud({
      phase: 'title',
      score: 0,
      timeLeft: 0,
      message: 'Blank World: 右パネルのパーツパレットと + Add Behavior で自由にゲームを作成！',
    });
  }

  onRestart(ctx: GameContext): void {
    this.behaviors.reset();
    ctx.setCameraTarget(0, 0, 0);
    ctx.setHud({
      score: 0,
      timeLeft: 0,
    });
  }

  update(ctx: GameContext, dt: number, collisions: CollisionEvent[]): void {
    this.behaviors.update(ctx, dt, collisions);
  }
}
