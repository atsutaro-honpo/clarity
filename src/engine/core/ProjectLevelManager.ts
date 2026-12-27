import { generateEntityId } from './Entity';
import type { ProjectJSON, ProjectLevel } from './Engine';
import type { SceneJSON, WorldEnvironment } from './Scene';

export class ProjectLevelManager {
  private levels: ProjectLevel[] = [];
  private activeLevelId = '';

  getLevels(): ProjectLevel[] {
    return this.levels;
  }

  getActiveLevelId(): string {
    return this.activeLevelId;
  }

  setActiveLevelId(id: string): void {
    this.activeLevelId = id;
  }

  getLevelSummaries(): Array<{ id: string; name: string }> {
    return this.levels.map((l) => ({ id: l.id, name: l.name }));
  }

  resetWithInitialLevel(scene: SceneJSON, name = 'Stage 1', id = 'level_1'): ProjectLevel {
    const initial: ProjectLevel = {
      id,
      name,
      scene,
    };
    this.levels = [initial];
    this.activeLevelId = id;
    return initial;
  }

  cloneLevels(): ProjectLevel[] {
    return structuredClone(this.levels);
  }

  restoreLevels(levels: ProjectLevel[], activeLevelId?: string | null): void {
    this.levels = structuredClone(levels);
    if (activeLevelId !== undefined && activeLevelId !== null) {
      this.activeLevelId = activeLevelId;
    }
  }

  saveActiveLevel(scene: SceneJSON): void {
    if (!this.activeLevelId) return;
    const level = this.levels.find((l) => l.id === this.activeLevelId);
    if (level) {
      level.scene = scene;
    }
  }

  findLevel(idOrName: string): ProjectLevel | undefined {
    return this.levels.find((l) => l.id === idOrName || l.name === idOrName);
  }

  addLevel(
    name: string | undefined,
    environment: WorldEnvironment,
    initialScene?: SceneJSON
  ): ProjectLevel {
    const id = generateEntityId('lvl');
    const levelName = name?.trim() || `Stage ${this.levels.length + 1}`;
    const sceneData: SceneJSON = initialScene
      ? structuredClone(initialScene)
      : {
          version: 2,
          environment,
          entities: [
            {
              id: generateEntityId(),
              name: 'Base Ground',
              tag: 'ground',
              transform: {
                x: 0,
                y: -2,
                z: 0,
                rotationX: 0,
                rotationY: 0,
                rotationZ: 0,
                scaleX: 1,
                scaleY: 1,
                scaleZ: 1,
                width: 24,
                height: 1,
                depth: 10,
              },
              renderable: { type: 'box3d', color: '#334155' },
              vx: 0,
              vy: 0,
              vz: 0,
              gravityScale: 0,
              isStatic: true,
              isTrigger: false,
            },
          ],
        };

    const newLevel: ProjectLevel = { id, name: levelName, scene: sceneData };
    this.levels.push(newLevel);
    return newLevel;
  }

  renameLevel(id: string, name: string): boolean {
    const level = this.levels.find((l) => l.id === id);
    if (!level || !name.trim()) return false;
    level.name = name.trim();
    return true;
  }

  deleteLevel(id: string): { deleted: boolean; nextActiveId?: string } {
    if (this.levels.length <= 1) return { deleted: false };
    const idx = this.levels.findIndex((l) => l.id === id);
    if (idx === -1) return { deleted: false };
    this.levels.splice(idx, 1);
    if (this.activeLevelId === id) {
      const next = this.levels[Math.max(0, idx - 1)];
      this.activeLevelId = '';
      return { deleted: true, nextActiveId: next.id };
    }
    return { deleted: true };
  }

  exportProject(): ProjectJSON {
    return {
      format: 'blocka-project',
      version: 1,
      activeLevelId: this.activeLevelId || this.levels[0]?.id || 'level_1',
      levels: structuredClone(this.levels),
    };
  }

  loadProject(project: ProjectJSON): string {
    this.levels = project.levels.map((l, idx) => ({
      id: l.id || `level_${idx + 1}`,
      name: l.name || `Stage ${idx + 1}`,
      scene: structuredClone(l.scene),
    }));
    const startId =
      this.levels.find((l) => l.id === project.activeLevelId)?.id ?? this.levels[0].id;
    this.activeLevelId = '';
    return startId;
  }
}
