import { describe, expect, it } from 'vitest';
import {
  CURRICULUM_STAGES,
  SAMPLE_REMIX_MISSIONS,
  Scene,
  findLineByPattern,
  resolveMissionTarget,
  type Entity,
  type GameContext,
} from '../index';
import { TUTORIAL_SCENES } from '../../games/TutorialScenes';

function extractTutorialEntities(tutorialId: string): Entity[] {
  const tutorial = TUTORIAL_SCENES.find((t) => t.id === tutorialId);
  expect(tutorial, `Missing tutorial ${tutorialId}`).toBeDefined();

  if (tutorial!.createCustomGame) {
    const scene = new Scene();
    const game = tutorial!.createCustomGame();
    game.init({
      scene,
      setCameraTarget: () => {},
      setHud: () => {},
    } as unknown as GameContext);
    return scene.getAll();
  }
  if (tutorial!.createProjectJSON) {
    const proj = tutorial!.createProjectJSON();
    const active = proj.levels.find((l) => l.id === proj.activeLevelId) ?? proj.levels[0];
    return (active?.scene.entities ?? []) as unknown as Entity[];
  }
  if (tutorial!.createSceneJSON) {
    return tutorial!.createSceneJSON().entities as unknown as Entity[];
  }
  return [];
}

describe('LearningHub catalog', () => {
  it('defines stages 1..7 uniquely in order', () => {
    expect(CURRICULUM_STAGES).toHaveLength(7);
    expect(CURRICULUM_STAGES.map((s) => s.stage)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    for (const stage of CURRICULUM_STAGES) {
      expect(stage.titleJa.length).toBeGreaterThan(0);
      expect(stage.goalJa.length).toBeGreaterThan(0);
      expect(stage.estimatedMinutes).toBeGreaterThan(0);
    }
  });

  it('findLineByPattern matches case-insensitively and returns 1-indexed lines', () => {
    const sample = ['def on_update(self, ctx, dt):', '    BASE_SPEED = 7.6', '    return BASE_SPEED'].join('\n');
    expect(findLineByPattern(sample, 'base_speed = 7.6')).toBe(2);
    expect(findLineByPattern(sample, 'missing_token')).toBeNull();
    expect(findLineByPattern(sample, '   ')).toBeNull();
  });

  it('resolves every SAMPLE_REMIX_MISSION to a real entity and valid line number', () => {
    expect(SAMPLE_REMIX_MISSIONS.length).toBeGreaterThanOrEqual(5);

    for (const mission of SAMPLE_REMIX_MISSIONS) {
      const entities = extractTutorialEntities(mission.tutorialId);
      const resolved = resolveMissionTarget(entities, mission);
      expect(resolved, `No scripted target for mission ${mission.id}`).not.toBeNull();
      expect(
        resolved!.line,
        `Pattern "${mission.searchPattern}" not found in ${mission.id} (${resolved!.entity.name})`
      ).not.toBeNull();
      expect(resolved!.line!).toBeGreaterThanOrEqual(1);
    }
  });
});
