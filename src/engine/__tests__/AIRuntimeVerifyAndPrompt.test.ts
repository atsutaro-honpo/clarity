import { describe, expect, it } from 'vitest';
import {
  ALL_BEHAVIOR_PACKS,
  DEFAULT_ENVIRONMENT,
  buildAISelfRepairPrompt,
  buildWebAIBuilderPrompt,
  generateAISpecMarkdown,
  getSceneSummary,
  verifySceneRuntimePlaytest,
  type SceneJSON,
  type SerializedEntityV2,
} from '../index';

function makeEntity(
  id: string,
  name: string,
  tag: string,
  opts: {
    x: number;
    y: number;
    z: number;
    width: number;
    height: number;
    depth: number;
    color: string;
    isStatic: boolean;
    isTrigger?: boolean;
    components?: SerializedEntityV2['components'];
  }
): SerializedEntityV2 {
  return {
    id,
    name,
    tag,
    transform: {
      x: opts.x,
      y: opts.y,
      z: opts.z,
      rotationX: 0,
      rotationY: 0,
      rotationZ: 0,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
      width: opts.width,
      height: opts.height,
      depth: opts.depth,
    },
    renderable: {
      type: 'box3d',
      color: opts.color,
    },
    vx: 0,
    vy: 0,
    vz: 0,
    gravityScale: opts.isStatic ? 0 : 1,
    isStatic: opts.isStatic,
    isTrigger: opts.isTrigger ?? false,
    components: opts.components ?? {},
  };
}

function makePlayableScene(overrides?: Partial<SceneJSON>): SceneJSON {
  return {
    version: 2,
    entities: [
      makeEntity('ground', 'Ground', 'ground', {
        x: 0,
        y: -1,
        z: 0,
        width: 30,
        height: 2,
        depth: 30,
        color: '#22c55e',
        isStatic: true,
      }),
      makeEntity('player', 'Hero', 'player', {
        x: 0,
        y: 1.5,
        z: 0,
        width: 1,
        height: 1.5,
        depth: 1,
        color: '#38bdf8',
        isStatic: false,
        components: {
          playerControl: {
            mode: '3d',
            moveSpeed: 7,
            jumpForce: 11,
            gravity: 24,
          },
        },
      }),
      makeEntity('coin_1', 'GoldCoin', 'coin', {
        x: 3,
        y: 1.2,
        z: 0,
        width: 0.6,
        height: 0.6,
        depth: 0.6,
        color: '#facc15',
        isStatic: true,
        isTrigger: true,
        components: {
          collectible: { scoreValue: 10 },
        },
      }),
    ],
    environment: {
      ...DEFAULT_ENVIRONMENT,
      backgroundColor: '#87ceeb',
      bgmPreset: 'none',
    },
    ...overrides,
  };
}

describe('AIRuntimeVerifyAndPrompt', () => {
  it('trims spec prompt significantly in compact remix mode while preserving essential rules', () => {
    const scene = makePlayableScene();
    const summary = getSceneSummary(scene);

    const fullRemix = buildWebAIBuilderPrompt({
      mode: 'remix',
      goalJa: '敵を1体追加して少し難しくしてください',
      includePacks: ALL_BEHAVIOR_PACKS,
      currentSummary: summary,
      compactSpec: false,
    });
    const compactRemix = buildWebAIBuilderPrompt({
      mode: 'remix',
      goalJa: '敵を1体追加して少し難しくしてください',
      includePacks: ALL_BEHAVIOR_PACKS,
      currentSummary: summary,
      compactSpec: true,
      jsonOnlyOutput: true,
    });

    expect(compactRemix.length).toBeLessThan(fullRemix.length * 0.75);
    expect(compactRemix).toContain('抜粋');
    expect(compactRemix).toContain('JSON');
    expect(compactRemix).toContain('敵を1体追加して少し難しくしてください');

    // Python キーワードを含めると Python セクションが自動抜粋される
    const compactPythonRemix = buildWebAIBuilderPrompt({
      mode: 'remix',
      goalJa: 'Python スクリプトでボスAIを書いて',
      includePacks: ALL_BEHAVIOR_PACKS,
      currentSummary: summary,
      compactSpec: true,
    });
    expect(compactPythonRemix).toContain('Python');

    // generateAISpecMarkdown の抜粋オプション直接テスト
    const minimalSpec = generateAISpecMarkdown({ compact: true, sections: ['format'] });
    const fullSpec = generateAISpecMarkdown();
    expect(minimalSpec.length).toBeLessThan(fullSpec.length * 0.5);
  });

  it('passes headless runtime playtest for a healthy playable scene and moves the player on simulated input', async () => {
    const scene = makePlayableScene();
    const result = await verifySceneRuntimePlaytest(scene, { frames: 60 });

    expect(result.ok).toBe(true);
    expect(result.framesRun).toBe(60);
    expect(result.scriptErrors).toHaveLength(0);
    expect(result.issues.filter((i) => i.severity === 'error')).toHaveLength(0);
    expect(result.playerMovedDistance).toBeGreaterThan(0.5);
    expect(result.hud.phase).toBe('playing');
  });

  it('detects player falling out of the world when floor is missing', async () => {
    const noFloorScene = makePlayableScene({
      entities: [
        makeEntity('player', 'FallingHero', 'player', {
          x: 0,
          y: 2,
          z: 0,
          width: 1,
          height: 1.5,
          depth: 1,
          color: '#38bdf8',
          isStatic: false,
          components: {
            playerControl: { mode: '3d', moveSpeed: 6, jumpForce: 10, gravity: 35 },
          },
        }),
      ],
    });

    const result = await verifySceneRuntimePlaytest(noFloorScene, { frames: 120 });
    expect(result.ok).toBe(false);
    expect(result.issues.some((i) => i.code === 'player_fell_out_of_world')).toBe(true);
  });

  it('detects Python runtime errors and instant gameover during headless playtest and includes them in self-repair prompt', async () => {
    const brokenScriptScene = makePlayableScene({
      entities: [
        ...makePlayableScene().entities,
        makeEntity('buggy_controller', 'BuggyController', 'controller', {
          x: 10,
          y: 1,
          z: 0,
          width: 1,
          height: 1,
          depth: 1,
          color: '#f43f5e',
          isStatic: true,
          components: {
            script: {
              enabled: true,
              code: [
                'def on_update(self, ctx, dt, collisions, state):',
                '    ctx.set_hud({"phase": "gameover", "message": "instant fail"})',
                '    x = 1 / 0',
              ].join('\n'),
            },
          },
        }),
      ],
    });

    const result = await verifySceneRuntimePlaytest(brokenScriptScene, { frames: 60 });
    expect(result.ok).toBe(false);
    expect(result.issues.some((i) => i.code === 'instant_game_over')).toBe(true);
    expect(result.scriptErrors.length).toBeGreaterThan(0);
    expect(result.scriptErrors[0]?.error).toMatch(/ZeroDivisionError|division by zero/i);

    const repairPrompt = buildAISelfRepairPrompt({
      runtimeIssues: result.issues.map((i) => ({
        severity: i.severity,
        code: i.code,
        message: i.message,
      })),
      scriptErrors: result.scriptErrors.map((s) => ({
        entityName: s.entityName,
        error: s.error,
        teacherAdvice: s.teacherAdvice,
      })),
    });
    expect(repairPrompt).toContain('自動プレイテスト');
    expect(repairPrompt).toContain('instant_game_over');
    expect(repairPrompt).toContain('BuggyController');
  }, 15000);
});
