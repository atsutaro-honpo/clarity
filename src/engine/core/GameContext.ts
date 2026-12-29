import type { SoundManager } from '../audio/SoundManager';
import type { ParticleSystem } from '../fx/ParticleSystem';
import type { CollisionEvent } from '../physics/Collision';
import type { CameraMode, CameraPose } from '../renderer/IRenderer';
import type { RaycastHit, RaycastOptions, Vec3 } from '../physics/Raycast';
import type { InputManager } from './InputManager';
import type { Scene, VariableValue } from './Scene';
import type {
  DialogueLine,
  DialogueMode,
  GameAchievementDef,
  GameResultPayload,
} from './gameFoundation';

export type GamePhase = 'title' | 'playing' | 'clear' | 'gameover';

export type ConsoleLogLevel = 'info' | 'warn' | 'error';

export interface ConsoleLogEntry {
  id: number;
  timestamp: number;
  level: ConsoleLogLevel;
  source: string;
  entityId?: string;
  message: string;
}

export interface HudState {
  phase: GamePhase;
  score: number;
  timeLeft: number;
  message: string;
}

export interface GameContext {
  readonly scene: Scene;
  readonly input: InputManager;
  readonly particles: ParticleSystem;
  readonly sound: SoundManager;
  setHud(partial: Partial<HudState>): void;
  getHud(): Readonly<HudState>;
  shakeCamera(intensity: number, duration?: number): void;
  setCameraTarget(x: number, y: number, z?: number): void;
  setCameraPose?(pose: CameraPose | null): void;
  setCameraMode(mode: CameraMode): void;
  getCameraYaw(): number;
  getCameraAimRay?(): { origin: Vec3; direction: Vec3 } | null;
  getVariable(name: string): VariableValue | undefined;
  setVariable(name: string, value: VariableValue): void;
  loadLevel(nameOrId: string): boolean;
  recordHistory(): void;
  raycast?(origin: Vec3, direction: Vec3, options?: RaycastOptions): RaycastHit | null;
  getTerrainHeight?(x: number, z: number, terrainEntityId?: string): number | null;
  showDialogue?(lines: readonly DialogueLine[], options?: { id?: string; mode?: DialogueMode }): void;
  clearDialogue?(): void;
  setResult?(payload: GameResultPayload): void;
  unlockAchievement?(achievement: GameAchievementDef, gameId?: string): void;
  log?(message: string, level?: ConsoleLogLevel, source?: string, entityId?: string): void;
}

export interface IGameLogic {
  readonly name: string;
  init(ctx: GameContext): void;
  update(ctx: GameContext, dt: number, collisions: CollisionEvent[]): void;
  onRestart?(ctx: GameContext): void;
  dispose?(ctx: GameContext): void;
}
