import { describe, expect, it } from 'vitest';
import {
  GameEngine,
  SimpleAABBPhysics,
  createBlankChallenge,
  createEntity,
  createUIWidget,
  diffScenes,
  diffTextLines,
  evaluateBlankChallenge,
  generateBlankChallengePrompt,
  serializeEntity,
  type IRenderer,
  type SceneJSON,
} from '../index';
import { SandboxGame } from '../../games/SandboxGame';

function createMockRenderer(): IRenderer {
  return {
    init: () => {},
    render: () => {},
    resize: () => {},
    setCameraMode: () => {},
    getCameraMode: () => '3d',
    setCameraTarget: () => {},
    setCameraPose: () => {},
    getCameraYaw: () => 0,
    setFpsActive: () => {},
    focusOnEntity: () => {},
    shakeCamera: () => {},
    setBloomEnabled: () => {},
    isBloomEnabled: () => true,
    setDebugCollidersVisible: () => {},
    isDebugCollidersVisible: () => false,
    getRenderStats: () => ({ fps: 60, drawCalls: 1, triangles: 2, geometries: 1 }),
    setGizmoMode: () => {},
    getGizmoMode: () => 'translate',
    setSnap: () => {},
    getSnap: () => null,
    attachGizmo: () => {},
    setSelectedEntityId: () => {},
    setSelectedEntityIds: () => {},
    dispose: () => {},
  };
}

describe('AI x Education: Diff, History Replay, and Fill-in-the-blank Challenges', () => {
  it('computes compact text diffs for Python scripts', () => {
    const before = ['def on_update(self, ctx, dt, collisions, state):', '    self.vy = 10', '    return'].join('\n');
    const after = ['def on_update(self, ctx, dt, collisions, state):', '    self.vy = 14', '    log("jump")', '    return'].join('\n');
    const diff = diffTextLines(before, after);
    expect(diff.removedCount).toBe(1);
    expect(diff.addedCount).toBe(2);
    expect(diff.lines.some((l) => l.kind === 'remove' && l.text.includes('self.vy = 10'))).toBe(true);
    expect(diff.lines.some((l) => l.kind === 'add' && l.text.includes('self.vy = 14'))).toBe(true);
    expect(diff.lines.some((l) => l.kind === 'add' && l.text.includes('log("jump")'))).toBe(true);
  });

  it('produces Japanese explanations and codeDiff in diffScenes', () => {
    const heroBefore = createEntity({
      id: 'hero',
      name: 'Hero',
      tag: 'player',
      transform: { x: 0, y: 1, z: 0 },
      components: {
        script: { enabled: true, language: 'python', code: 'def on_start(self, ctx, state):\n    pass\n' },
      },
    });
    const oldBox = createEntity({ id: 'old_box', name: 'OldBox', tag: 'prop' });
    const heroAfter = createEntity({
      id: 'hero',
      name: 'Hero',
      tag: 'player',
      transform: { x: 4, y: 1, z: -2 },
      renderable: { type: 'box3d', color: '#ff0000' },
      components: {
        script: {
          enabled: true,
          language: 'python',
          code: 'def on_start(self, ctx, state):\n    ctx.set_variable("score", 10)\n',
        },
        jumpPad: { bounceForce: 15 },
      },
    });
    const wall = createEntity({ id: 'wall', name: 'Wall_1', tag: 'wall' });

    const before: SceneJSON = {
      version: 2,
      entities: [serializeEntity(heroBefore), serializeEntity(oldBox)],
      variables: { wood: 20 },
      uiWidgets: [],
    };
    const after: SceneJSON = {
      version: 2,
      entities: [serializeEntity(heroAfter), serializeEntity(wall)],
      variables: { wood: 10, score: 0 },
      uiWidgets: [createUIWidget({ id: 'w_hp', type: 'bar', label: 'HP', x: 2, y: 2 })],
    };

    const report = diffScenes(before, after);
    expect(report.hasChanges).toBe(true);
    expect(report.addedEntities.map((e) => e.name)).toEqual(['Wall_1']);
    expect(report.removedEntities.map((e) => e.name)).toEqual(['OldBox']);
    expect(report.updatedEntities).toHaveLength(1);
    expect(report.updatedEntities[0].codeDiff?.addedCount).toBe(1);
    expect(report.summaryJa).toContain('+1 追加');
    expect(report.summaryJa).toContain('-1 削除');
    expect(report.summaryJa).toContain('1 更新');
    expect(report.summaryJa).toContain('変数 2');
    expect(report.summaryJa).toContain('UI 1');
    expect(report.explanationsJa.some((line) => line.includes('Python スクリプトを更新'))).toBe(true);
    expect(report.explanationsJa.some((line) => line.includes('Behavior「jumpPad」を追加'))).toBe(true);
  });

  it('creates valid fill-in-the-blank challenges, grades user edits, and generates AI prompt', () => {
    const sample = `def on_update(self, ctx, dt, collisions, state):
    if ctx.input.is_pressed("Space"):
        self.vy = 12
    hit = ctx.raycast({"x": 0, "y": 1, "z": 0}, {"x": 0, "y": 0, "z": -1}, {"maxDistance": 10})
    if hit is not None:
        apply_damage(hit.entity, 25, "player", ctx)
`;
    const challenge = createBlankChallenge(sample, 2);
    expect(challenge).not.toBeNull();
    expect(challenge!.blanks).toHaveLength(2);
    // if ブロック直下の行は pass でインデント構文を保持
    expect(challenge!.blankedCode).toContain('pass  # TODO(穴埋め');

    // 未解答では不合格
    const emptyCheck = evaluateBlankChallenge(challenge!, challenge!.blankedCode);
    expect(emptyCheck.passed).toBe(false);
    expect(emptyCheck.solvedCount).toBe(0);

    // 元のコード（クォート/空白差あり）なら合格
    const solvedCode = sample.replace(/"player"/g, "'player'").replace('25, ', '25,');
    const passCheck = evaluateBlankChallenge(challenge!, solvedCode);
    expect(passCheck.passed).toBe(true);
    expect(passCheck.solvedCount).toBe(2);

    // 対象行がない場合は null
    expect(createBlankChallenge('x = 1\ny = x + 2\n')).toBeNull();

    const prompt = generateBlankChallengePrompt('ジャンプアクション');
    expect(prompt).toContain('ジャンプアクション');
    expect(prompt).toContain('TODO(穴埋め');
  });

  it('supports non-destructive history timeline replay without losing undo history', () => {
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer: createMockRenderer(),
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
    });
    const baseCount = engine.scene.getAll().length;
    engine.addEntity({ name: 'Step1', tag: 'prop' });
    engine.addEntity({ name: 'Step2', tag: 'prop' });

    const timeline = engine.getHistoryTimeline();
    expect(timeline.length).toBeGreaterThanOrEqual(3);
    const pastCountBefore = engine.getSnapshot().history.pastCount;

    // 過去フレームへプレビュー移動しても履歴スタック数は変わらない
    engine.previewHistorySnapshot(timeline[0]);
    expect(engine.scene.getAll().length).toBe(baseCount);
    expect(engine.getSnapshot().history.pastCount).toBe(pastCountBefore);

    // 最新へ戻すと Step1 / Step2 がそのまま存在
    engine.previewHistorySnapshot(timeline[timeline.length - 1]);
    expect(engine.scene.getAll().some((e) => e.name === 'Step1')).toBe(true);
    expect(engine.scene.getAll().some((e) => e.name === 'Step2')).toBe(true);
    engine.dispose();
  });
});
