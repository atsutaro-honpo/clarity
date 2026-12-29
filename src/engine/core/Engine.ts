import { SoundManager } from '../audio/SoundManager';
import {
  type AlignAxis,
  type AlignMode,
  applyAxisMoves,
  bulkUpdateEntitiesInScene,
  cloneEntitiesForClipboard,
  computeAlignMoves,
  computeDistributeMoves,
  computeTerrainSnapMoves,
  duplicateEntitiesInScene,
  groupEntitiesInScene,
  pasteEntitiesIntoScene,
} from './EntityEditingOps';
import { ProjectLevelManager } from './ProjectLevelManager';
import { ParticleSystem } from '../fx/ParticleSystem';
import type { CollisionEvent } from '../physics/Collision';
import type { IPhysicsEngine } from '../physics/IPhysicsEngine';
import { raycastScene } from '../physics/Raycast';
import { SimpleAABBPhysics } from '../physics/SimpleAABBPhysics';
import type {
  CameraMode,
  CameraPose,
  CameraTargetSnapshot,
  EntityPoseSnapshot,
  FrameProfileStats,
  GizmoMode,
  IRenderer,
  RenderStats,
  ViewportClickPoint,
  VoxelActionPayload,
} from '../renderer/IRenderer';
import { ThreeRenderer } from '../renderer/ThreeRenderer';
import type { SkyShaderLabParams } from '../renderer/SkyDome';
import type { WaterShaderLabParams } from '../renderer/WaterShader';
import {
  getOrCreateVoxelChunkWorld,
  syncVoxelWorldEditsToEntity,
} from '../packs/voxel/VoxelWorldRegistry';
import {
  VOXEL_BLOCK_META,
  type VoxelBlockPreset,
} from '../renderer/VoxelTextures';
import type { VoxelBuilderBehavior } from './Behaviors';
import {
  generateTerrainScatterPoints,
  sampleSceneTerrainHeight,
  type TerrainScatterOptions,
  type TerrainScatterPoint,
} from './Terrain';
import {
  type ColliderShape,
  type CreateEntityOptions,
  type Entity,
  type EntityComponentData,
  type Renderable,
  type Transform,
  cloneEntity,
  createEntity,
  generateEntityId,
  getComponent,
  removeComponent,
  setComponent,
} from './Entity';
import type {
  ConsoleLogEntry,
  ConsoleLogLevel,
  GameContext,
  HudState,
  IGameLogic,
} from './GameContext';
import {
  ACHIEVEMENT_TOAST_VAR_KEY,
  DIALOGUE_VAR_KEY,
  RESULT_VAR_KEY,
  buildAchievementToastPayload,
  buildDialoguePayload,
  buildResultPayload,
} from './gameFoundation';
import { HistoryManager, type HistoryState } from './HistoryManager';
import { InputManager } from './InputManager';
import {
  type PrefabDefinition,
  Scene,
  type SceneJSON,
  type VariableValue,
  type WorldEnvironment,
} from './Scene';
import { isPythonRuntimeReady, preloadPythonRuntime } from './ScriptRuntime';
import {
  getPythonWorkerSnapshot,
  isPythonWorkerPlayModeEnabled,
  preloadPythonWorker,
} from './script/PythonWorkerClient';
import {
  type CreateUIWidgetOptions,
  type UIWidget,
  createUIWidget,
} from './UIWidget';

export type EngineMode = 'edit' | 'play';

export interface ProjectLevel {
  id: string;
  name: string;
  scene: SceneJSON;
}

export interface ProjectLevelSummary {
  id: string;
  name: string;
}

export interface ProjectJSON {
  format: 'blocka-project';
  version: 1;
  activeLevelId: string;
  levels: ProjectLevel[];
}

export interface EntityUpdatePatch {
  name?: string;
  tag?: string;
  transform?: Partial<Transform>;
  renderable?: Partial<Renderable>;
  isStatic?: boolean;
  isTrigger?: boolean;
  gravityScale?: number;
  colliderShape?: ColliderShape;
  friction?: number;
  restitution?: number;
  lockRotations?: boolean;
  components?: Record<string, EntityComponentData | null>;
}

export interface BulkEntityPatch {
  deltaX?: number;
  deltaY?: number;
  deltaZ?: number;
  tag?: string;
  color?: string;
  visible?: boolean;
  isStatic?: boolean;
  isTrigger?: boolean;
}

export interface EngineSnapshot {
  mode: EngineMode;
  fixedTimeStep: number;
  gridSnap: number | null;
  entities: Entity[];
  selectedEntityId: string | null;
  selectedEntityIds: string[];
  environment: WorldEnvironment;
  uiWidgets: UIWidget[];
  prefabs: PrefabDefinition[];
  variables: Record<string, VariableValue>;
  levels: ProjectLevelSummary[];
  activeLevelId: string;
  history: HistoryState;
  cameraMode: CameraMode;
  gizmoMode: GizmoMode;
  activeVoxelBlock: VoxelBlockPreset;
  bloomEnabled: boolean;
  realisticWater: boolean;
  realisticEnvironment: boolean;
  cinematicGraphics: boolean;
  debugColliders: boolean;
  muted: boolean;
  masterVolume: number;
  physicsName: string;
  isPaused: boolean;
  timeScale: number;
  xrayEnabled: boolean;
  frameProfile: FrameProfileStats;
}

export interface GameEngineOptions {
  container: HTMLElement;
  renderer?: IRenderer;
  physics?: IPhysicsEngine;
  game?: IGameLogic;
  initialCameraMode?: CameraMode;
  /** 固定タイムステップ（秒）。デフォルト 1/60 */
  fixedTimeStep?: number;
  /** 1 フレームあたりの最大固定ステップ数（スパイラル・オブ・デス防止）。デフォルト 5 */
  maxFixedSubSteps?: number;
}

const DEFAULT_HUD: HudState = {
  phase: 'title',
  score: 0,
  timeLeft: 60,
  message: 'Press START to play',
};

export class GameEngine {
  readonly scene = new Scene();
  readonly input = new InputManager();
  readonly particles = new ParticleSystem();
  readonly sound = new SoundManager();
  readonly history = new HistoryManager(50);

  private readonly container: HTMLElement;
  private readonly renderer: IRenderer;
  private physics: IPhysicsEngine;
  private game: IGameLogic | null = null;

  private readonly fixedTimeStep: number;
  private readonly maxFixedSubSteps: number;
  private accumulator = 0;
  private readonly prevPoses = new Map<string, EntityPoseSnapshot>();
  private currentCameraTarget: CameraTargetSnapshot | null = null;
  private prevCameraTarget: CameraTargetSnapshot | null = null;
  private currentCameraPose: CameraPose | null = null;
  private prevCameraPose: CameraPose | null = null;

  private mode: EngineMode = 'edit';
  private prePlaySnapshot: SceneJSON | null = null;
  private prePlayHud: HudState | null = null;
  private prePlayActiveLevelId: string | null = null;
  private prePlayLevels: ProjectLevel[] | null = null;
  private prePlayCameraMode: CameraMode | null = null;

  private lastCoalesceKey = '';
  private lastCoalesceTime = 0;
  private suppressHistory = false;

  private readonly levelManager = new ProjectLevelManager();

  private hud: HudState = { ...DEFAULT_HUD };
  private selectedEntityId: string | null = null;
  private selectedEntityIds = new Set<string>();
  private clipboardEntities: Entity[] = [];
  private isPaused = false;
  private timeScale = 1.0;
  private xrayEnabled = false;
  private prevDebugCollidersBeforeXRay: boolean | null = null;
  private frameProfile: FrameProfileStats = {
    physicsMs: 0,
    logicMs: 0,
    renderMs: 0,
    totalMs: 0,
  };
  private profileAccum = 0;
  private readonly profileListeners = new Set<(profile: FrameProfileStats) => void>();
  private running = false;
  private disposed = false;
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private lastEntitySignature = 0;
  private resizeObserver: ResizeObserver | null = null;
  private resizeRafId: number | null = null;
  private pendingResize: { width: number; height: number } | null = null;
  private readonly handleWindowResize = (): void => {
    const rect = this.container.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      this.renderer.resize(rect.width, rect.height);
    }
  };

  private readonly hudListeners = new Set<(hud: HudState) => void>();
  private readonly snapshotListeners = new Set<(snapshot: EngineSnapshot) => void>();
  private readonly variableListeners = new Set<(vars: Record<string, VariableValue>) => void>();
  private readonly consoleListeners = new Set<(logs: readonly ConsoleLogEntry[]) => void>();
  private readonly pointerLockListeners = new Set<(locked: boolean) => void>();
  private readonly consoleLogs: ConsoleLogEntry[] = [];
  private nextConsoleLogId = 1;
  private static readonly MAX_CONSOLE_LOGS = 200;
  private variablesDirty = false;
  private viewportClickInterceptor:
    | ((point: ViewportClickPoint, entityId: string | null) => boolean)
    | null = null;

  private readonly context: GameContext;

  constructor(options: GameEngineOptions) {
    this.container = options.container;
    this.renderer = options.renderer ?? new ThreeRenderer();
    this.physics = options.physics ?? new SimpleAABBPhysics();
    this.game = options.game ?? null;
    this.fixedTimeStep = options.fixedTimeStep ?? 1 / 60;
    this.maxFixedSubSteps = options.maxFixedSubSteps ?? 5;

    if (options.initialCameraMode) {
      this.renderer.setCameraMode(options.initialCameraMode);
    }

    this.context = {
      scene: this.scene,
      input: this.input,
      particles: this.particles,
      sound: this.sound,
      setHud: (partial) => this.setHud(partial),
      getHud: () => ({ ...this.hud }),
      shakeCamera: (intensity, duration) => this.renderer.shakeCamera(intensity, duration),
      setCameraTarget: (x, y, z = 0) => {
        if (this.currentCameraTarget) {
          this.currentCameraTarget.x = x;
          this.currentCameraTarget.y = y;
          this.currentCameraTarget.z = z;
        } else {
          this.currentCameraTarget = { x, y, z };
        }
        this.renderer.setCameraTarget(x, y, z);
      },
      setCameraPose: (pose) => {
        this.currentCameraPose = pose ? { ...pose } : null;
        if (!pose) {
          this.prevCameraPose = null;
        }
        this.renderer.setCameraPose?.(pose);
      },
      setCameraMode: (mode) => this.setCameraMode(mode),
      getCameraYaw: () => this.renderer.getCameraYaw?.() ?? 0,
      getCameraAimRay: () => this.renderer.getCameraAimRay?.() ?? null,
      getVariable: (name) => this.scene.getVariable(name),
      setVariable: (name, value) => this.setVariable(name, value),
      loadLevel: (nameOrId) => this.switchLevel(nameOrId, true),
      recordHistory: () => this.pushHistory(),
      raycast: (origin, direction, opts) => {
        const hit = raycastScene(this.scene, origin, direction, opts);
        if (this.xrayEnabled && this.renderer.recordDebugRay) {
          const dLen = Math.hypot(direction.x, direction.y, direction.z) || 1;
          const drawDist = Math.min(opts?.maxDistance ?? 24, 60);
          const endX = hit ? hit.point.x : origin.x + (direction.x / dLen) * drawDist;
          const endY = hit ? hit.point.y : origin.y + (direction.y / dLen) * drawDist;
          const endZ = hit ? hit.point.z : origin.z + (direction.z / dLen) * drawDist;
          this.renderer.recordDebugRay(
            origin.x,
            origin.y,
            origin.z,
            endX,
            endY,
            endZ,
            Boolean(hit)
          );
        }
        return hit;
      },
      getTerrainHeight: (x, z, terrainEntityId) =>
        sampleSceneTerrainHeight(this.scene.getAll(), x, z, terrainEntityId)?.y ?? null,
      showDialogue: (lines, options) => {
        const json = buildDialoguePayload(lines, options);
        if (json) this.setVariable(DIALOGUE_VAR_KEY, json);
      },
      clearDialogue: () => this.setVariable(DIALOGUE_VAR_KEY, ''),
      setResult: (payload) => this.setVariable(RESULT_VAR_KEY, buildResultPayload(payload)),
      unlockAchievement: (achievement, gameId) =>
        this.setVariable(
          ACHIEVEMENT_TOAST_VAR_KEY,
          buildAchievementToastPayload(achievement, gameId)
        ),
      log: (message, level = 'info', source = 'Script', entityId) =>
        this.appendConsoleLog(message, level, source, entityId),
    };
  }

  async start(): Promise<void> {
    if (this.running || this.disposed) {
      return;
    }

    await this.physics.init();
    if (this.disposed) {
      return;
    }

    this.renderer.init(this.container);
    this.bindRendererCallbacks();
    this.input.attach(window);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver((entries) => {
        const last = entries[entries.length - 1];
        if (!last) return;
        const { width, height } = last.contentRect;
        if (width <= 0 || height <= 0) return;
        this.pendingResize = { width, height };
        if (this.resizeRafId === null) {
          this.resizeRafId = requestAnimationFrame(() => {
            this.resizeRafId = null;
            if (this.disposed || !this.pendingResize) return;
            const { width: nextW, height: nextH } = this.pendingResize;
            this.pendingResize = null;
            this.renderer.resize(nextW, nextH);
          });
        }
      });
      this.resizeObserver.observe(this.container);
    }
    window.addEventListener('resize', this.handleWindowResize);

    if (this.game) {
      this.initGame(this.game);
    }

    this.running = true;
    this.lastTimestamp = performance.now();
    this.accumulator = 0;
    this.notifyHud();
    this.notifySnapshot();
    this.rafId = requestAnimationFrame(this.loop);
  }

  stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  dispose(): void {
    this.disposed = true;
    this.stop();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    if (this.resizeRafId !== null) {
      cancelAnimationFrame(this.resizeRafId);
      this.resizeRafId = null;
    }
    this.pendingResize = null;
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this.handleWindowResize);
    }
    this.sound.stopBgm();
    this.renderer.setCameraPose?.(null);
    this.input.detach();
    this.game?.dispose?.(this.context);
    this.physics.dispose?.();
    this.renderer.dispose();
    this.hudListeners.clear();
    this.snapshotListeners.clear();
    this.variableListeners.clear();
    this.profileListeners.clear();
    this.consoleListeners.clear();
    this.pointerLockListeners.clear();
  }

  private bindRendererCallbacks(): void {
    this.renderer.onGizmoDragStart = (_entityId) => {
      this.pushHistory();
    };

    this.renderer.onTransformChange = (payload) => {
      const entity = this.scene.get(payload.entityId);
      if (!entity) return;
      const prevTransform = { ...entity.transform };
      const dx = payload.x - prevTransform.x;
      const dy = payload.y - prevTransform.y;
      const dz = payload.z - prevTransform.z;
      entity.transform.x = payload.x;
      entity.transform.y = payload.y;
      entity.transform.z = payload.z;
      entity.transform.rotationX = payload.rotationX;
      entity.transform.rotationY = payload.rotationY;
      entity.transform.rotationZ = payload.rotationZ;
      entity.transform.scaleX = payload.scaleX;
      entity.transform.scaleY = payload.scaleY;
      entity.transform.scaleZ = payload.scaleZ;
      entity.vx = 0;
      entity.vy = 0;
      entity.vz = 0;
      entity.physicsDirty = true;

      // 選択エンティティの子孫へ移動・回転・スケール差分を伝播（重複移動防止）
      const movedIds = new Set<string>([entity.id]);
      this.scene.propagateParentTransformDelta(entity.id, prevTransform, entity.transform);
      for (const desc of this.scene.getDescendants(entity.id)) {
        movedIds.add(desc.id);
      }
      for (const otherId of this.selectedEntityIds) {
        if (movedIds.has(otherId)) continue;
        const other = this.scene.get(otherId);
        if (!other) continue;
        other.transform.x += dx;
        other.transform.y += dy;
        other.transform.z += dz;
        other.vx = 0;
        other.vy = 0;
        other.vz = 0;
        other.physicsDirty = true;
        movedIds.add(otherId);
        for (const desc of this.scene.getDescendants(otherId)) {
          if (!movedIds.has(desc.id)) {
            desc.transform.x += dx;
            desc.transform.y += dy;
            desc.transform.z += dz;
            desc.physicsDirty = true;
            movedIds.add(desc.id);
          }
        }
      }

      this.physics.syncBodies?.(this.scene);
      this.notifySnapshot();
    };

    this.renderer.onEntityClick = (entityId, shiftKey, hitPoint) => {
      if (this.mode === 'edit' && hitPoint && this.viewportClickInterceptor?.(hitPoint, entityId)) {
        return;
      }
      this.selectEntity(entityId, Boolean(shiftKey));
    };

    this.renderer.onVoxelAction = (payload) => {
      this.handleVoxelAction(payload);
    };

    this.renderer.onFpsPointerLockChange = (locked) => {
      if (
        !locked &&
        this.mode === 'play' &&
        this.hud.phase === 'playing' &&
        this.renderer.getCameraMode() === 'fps'
      ) {
        this.setPaused(true);
      }
      for (const listener of this.pointerLockListeners) {
        listener(locked);
      }
    };

    this.renderer.onSplinePointDragStart = (entityId) => {
      if (this.scene.has(entityId)) {
        this.pushHistory();
      }
    };

    this.renderer.onSplinePointChange = (payload) => {
      const entity = this.scene.get(payload.entityId);
      const roadCfg = entity?.renderable.splineRoad;
      if (!entity || !roadCfg) return;
      if (payload.pointIndex < 0 || payload.pointIndex >= roadCfg.controlPoints.length) return;

      const nextPts = roadCfg.controlPoints.map((pt, idx) =>
        idx === payload.pointIndex
          ? {
              ...pt,
              x: Number(payload.x.toFixed(2)),
              y: Number(payload.y.toFixed(2)),
              z: Number(payload.z.toFixed(2)),
              ...(pt.meta ? { meta: { ...pt.meta } } : {}),
            }
          : pt
      );
      entity.renderable = {
        ...entity.renderable,
        splineRoad: {
          ...roadCfg,
          controlPoints: nextPts,
        },
      };
      this.notifySnapshot();
    };
  }

  private handleVoxelAction(payload: VoxelActionPayload): void {
    if (this.mode !== 'play') return;
    const hitEntity = this.scene.get(payload.entityId);
    if (!hitEntity) return;

    const builderEntity = this.scene.findByComponent('voxelBuilder')[0];
    const vb = builderEntity
      ? getComponent<VoxelBuilderBehavior>(builderEntity, 'voxelBuilder')
      : undefined;
    if (!vb) return;

    // voxelWorld チャンクエンティティへの破壊 / 設置（DDA レイキャスト＋差分同期）
    if (hitEntity.renderable.type === 'voxelWorld') {
      const world = getOrCreateVoxelChunkWorld(hitEntity);
      const aimRay = this.renderer.getCameraAimRay?.();
      if (!world || !aimRay) return;
      const vHit = world.raycastVoxel(aimRay.origin, aimRay.direction, 9);
      if (!vHit) return;

      if (payload.action === 'break') {
        if (!vb.allowBreak) return;
        if (VOXEL_BLOCK_META[vHit.preset]?.unbreakable) return;
        if (!world.setBlock(vHit.x, vHit.y, vHit.z, null)) return;
        syncVoxelWorldEditsToEntity(hitEntity, world);
        this.sound.playHit();
        this.particles.emit({
          x: vHit.x + 0.5,
          y: vHit.y + 0.5,
          z: vHit.z + 0.5,
          color: VOXEL_BLOCK_META[vHit.preset].particleColor,
          count: 14,
          speedMax: 5.5,
          spreadZ: 3,
        });
        const prevFire = Number(this.scene.getVariable('weapon_fired_at') ?? 0);
        this.scene.setVariable('weapon_fired_at', (Number.isFinite(prevFire) ? prevFire : 0) + 1);
        this.notifySnapshot();
        return;
      }

      if (payload.action === 'place' && vb.allowPlace) {
        if (builderEntity) {
          const dx = Math.abs(vHit.nx + 0.5 - builderEntity.transform.x);
          const dy = Math.abs(vHit.ny + 0.5 - builderEntity.transform.y);
          const dz = Math.abs(vHit.nz + 0.5 - builderEntity.transform.z);
          if (dx < 0.85 && dy < 1.15 && dz < 0.85) return;
        }
        const preset = vb.activeBlock;
        if (!world.setBlock(vHit.nx, vHit.ny, vHit.nz, preset)) return;
        syncVoxelWorldEditsToEntity(hitEntity, world);
        this.sound.playCoin();
        const prevFire = Number(this.scene.getVariable('weapon_fired_at') ?? 0);
        this.scene.setVariable('weapon_fired_at', (Number.isFinite(prevFire) ? prevFire : 0) + 1);
        this.notifySnapshot();
        return;
      }
      return;
    }

    if (payload.action === 'break') {
      if (!vb.allowBreak) return;
      if (
        hitEntity.tag === 'player' ||
        hitEntity.tag === 'animal' ||
        hitEntity.tag === 'npc' ||
        hitEntity.tag === 'terrain' ||
        hitEntity.tag === 'water' ||
        hitEntity.tag === 'decor' ||
        hitEntity.renderable.type === 'character3d'
      ) {
        return;
      }
      const preset = hitEntity.renderable.blockPreset;
      if (preset && VOXEL_BLOCK_META[preset].unbreakable) return;

      const color = preset
        ? VOXEL_BLOCK_META[preset].particleColor
        : hitEntity.renderable.color;
      this.scene.remove(hitEntity.id);
      this.physics.syncBodies?.(this.scene);
      this.sound.playHit();
      this.particles.emit({
        x: hitEntity.transform.x,
        y: hitEntity.transform.y,
        z: hitEntity.transform.z,
        color,
        count: 14,
        speedMax: 5.5,
        spreadZ: 3,
      });
      const prevFire = Number(this.scene.getVariable('weapon_fired_at') ?? 0);
      this.scene.setVariable('weapon_fired_at', (Number.isFinite(prevFire) ? prevFire : 0) + 1);
      this.lastEntitySignature = this.computeEntitySignature();
      this.notifySnapshot();
      return;
    }

    if (payload.action === 'place' && vb.allowPlace) {
      if (
        hitEntity.renderable.type === 'character3d' ||
        hitEntity.tag === 'animal' ||
        hitEntity.tag === 'water' ||
        hitEntity.transform.width > 1.5 ||
        hitEntity.transform.depth > 1.5
      ) {
        return;
      }
      const nx = hitEntity.transform.x + payload.normalX * hitEntity.transform.width;
      const ny = hitEntity.transform.y + payload.normalY * hitEntity.transform.height;
      const nz = hitEntity.transform.z + payload.normalZ * hitEntity.transform.depth;

      // プレイヤーと重なる位置には置かない
      if (builderEntity) {
        const dx = Math.abs(nx - builderEntity.transform.x);
        const dy = Math.abs(ny - builderEntity.transform.y);
        const dz = Math.abs(nz - builderEntity.transform.z);
        if (dx < 0.85 && dy < 1.15 && dz < 0.85) {
          return;
        }
      }

      // 既に同じセルに実体ブロックが存在する場合は重複設置しない
      const alreadyOccupied = this.scene.getAll().some(
        (e) =>
          !e.isTrigger &&
          Math.abs(e.transform.x - nx) < 0.45 &&
          Math.abs(e.transform.y - ny) < 0.45 &&
          Math.abs(e.transform.z - nz) < 0.45
      );
      if (alreadyOccupied) {
        return;
      }

      const preset = vb.activeBlock;
      this.scene.add(
        createEntity({
          name: VOXEL_BLOCK_META[preset].name,
          tag: 'voxel',
          transform: { x: nx, y: ny, z: nz, width: 1, height: 1, depth: 1 },
          renderable: {
            type: 'box3d',
            color: VOXEL_BLOCK_META[preset].particleColor,
            blockPreset: preset,
          },
          isStatic: true,
        })
      );
      this.physics.syncBodies?.(this.scene);
      this.sound.playJump();
      const prevFire = Number(this.scene.getVariable('weapon_fired_at') ?? 0);
      this.scene.setVariable('weapon_fired_at', (Number.isFinite(prevFire) ? prevFire : 0) + 1);
      this.lastEntitySignature = this.computeEntitySignature();
      this.notifySnapshot();
    }
  }

  setActiveVoxelBlock(preset: VoxelBlockPreset): void {
    const builders = this.scene.findByComponent('voxelBuilder');
    for (const builder of builders) {
      const vb = getComponent<VoxelBuilderBehavior>(builder, 'voxelBuilder');
      if (vb) {
        setComponent<VoxelBuilderBehavior>(builder, 'voxelBuilder', {
          ...vb,
          activeBlock: preset,
        });
      }
    }
    this.notifySnapshot();
  }

  performVoxelAction(action: 'break' | 'place'): boolean {
    return this.renderer.performVoxelAction?.(action) ?? false;
  }

  private readonly loop = (timestamp: number): void => {
    if (!this.running || this.disposed) {
      return;
    }

    const frameDt = Math.min(Math.max((timestamp - this.lastTimestamp) / 1000, 0), 0.1);
    this.lastTimestamp = timestamp;

    const shouldSimulate =
      this.mode === 'play' && !this.isPaused && this.hud.phase === 'playing';

    let physicsMs = 0;
    let logicMs = 0;
    const loopStart = performance.now();

    if (shouldSimulate) {
      // Fixed Timestep アキュムレータ方式（timeScale スローモーション対応）
      this.accumulator += frameDt * this.timeScale;
      let steps = 0;
      while (
        this.accumulator >= this.fixedTimeStep &&
        steps < this.maxFixedSubSteps
      ) {
        this.capturePrevPoses();
        const t0 = performance.now();
        const collisions = this.physics.step(this.scene, this.fixedTimeStep);
        const t1 = performance.now();
        this.game?.update(this.context, this.fixedTimeStep, collisions);
        const t2 = performance.now();
        physicsMs += t1 - t0;
        logicMs += t2 - t1;
        this.input.endFrame();
        this.accumulator -= this.fixedTimeStep;
        steps++;

        if (this.hud.phase !== 'playing' || this.mode !== 'play') {
          this.accumulator = 0;
          break;
        }
      }

      if (steps >= this.maxFixedSubSteps) {
        // 過度な遅延時のスパイラル防止
        this.accumulator = 0;
      }
    } else {
      this.accumulator = 0;
      this.input.endFrame();
    }

    const particleDt = shouldSimulate ? frameDt * this.timeScale : frameDt;
    this.particles.update(particleDt);
    const interpolation =
      shouldSimulate && this.prevPoses.size > 0
        ? {
            alpha: Math.max(0, Math.min(1, this.accumulator / this.fixedTimeStep)),
            prevPoses: this.prevPoses,
            prevCameraTarget: this.prevCameraTarget,
            prevCameraPose: this.prevCameraPose,
          }
        : undefined;
    const r0 = performance.now();
    this.renderer.render(this.scene, this.particles.getParticles(), particleDt, interpolation);
    const r1 = performance.now();
    const renderMs = r1 - r0;
    const totalMs = r1 - loopStart;

    this.frameProfile.physicsMs = this.frameProfile.physicsMs * 0.7 + physicsMs * 0.3;
    this.frameProfile.logicMs = this.frameProfile.logicMs * 0.7 + logicMs * 0.3;
    this.frameProfile.renderMs = this.frameProfile.renderMs * 0.7 + renderMs * 0.3;
    this.frameProfile.totalMs = this.frameProfile.totalMs * 0.7 + totalMs * 0.3;
    this.profileAccum += frameDt;
    if (this.profileAccum >= 0.1) {
      this.profileAccum = 0;
      this.notifyProfile();
    }

    // Entity一覧の構成変化時のみUIスナップショットを通知（毎フレームsetStateしない）
    const signature = this.computeEntitySignature();
    if (signature !== this.lastEntitySignature) {
      this.lastEntitySignature = signature;
      this.notifySnapshot();
    } else {
      this.flushVariableNotifications();
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private capturePrevPoses(): void {
    const entities = this.scene.getAll();
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      const t = e.transform;
      let snap = this.prevPoses.get(e.id);
      if (!snap) {
        snap = {
          x: t.x,
          y: t.y,
          z: t.z,
          rx: t.rotationX,
          ry: t.rotationY,
          rz: t.rotationZ,
        };
        this.prevPoses.set(e.id, snap);
      } else {
        snap.x = t.x;
        snap.y = t.y;
        snap.z = t.z;
        snap.rx = t.rotationX;
        snap.ry = t.rotationY;
        snap.rz = t.rotationZ;
      }
    }
    if (this.prevPoses.size > entities.length * 2 + 32) {
      this.prevPoses.clear();
    }

    if (this.currentCameraTarget) {
      if (this.prevCameraTarget) {
        this.prevCameraTarget.x = this.currentCameraTarget.x;
        this.prevCameraTarget.y = this.currentCameraTarget.y;
        this.prevCameraTarget.z = this.currentCameraTarget.z;
      } else {
        this.prevCameraTarget = { ...this.currentCameraTarget };
      }
    } else {
      this.prevCameraTarget = null;
    }

    this.prevCameraPose = this.currentCameraPose ? { ...this.currentCameraPose } : null;
  }

  private resetInterpolationState(): void {
    this.prevPoses.clear();
    this.currentCameraTarget = null;
    this.prevCameraTarget = null;
    this.currentCameraPose = null;
    this.prevCameraPose = null;
  }

  private computeEntitySignature(): number {
    const entities = this.scene.getAll();
    let h = 2166136261;
    const feedStr = (s: string): void => {
      for (let j = 0; j < s.length; j++) {
        h ^= s.charCodeAt(j);
        h = Math.imul(h, 16777619);
      }
      h ^= 0xff;
      h = Math.imul(h, 16777619);
    };
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      feedStr(e.id);
      feedStr(e.name);
      feedStr(e.tag);
      h ^= 0xfe;
      h = Math.imul(h, 16777619);
    }
    return entities.length * 4294967296 + (h >>> 0);
  }

  private clearSelectionState(): void {
    this.selectedEntityId = null;
    this.selectedEntityIds.clear();
    this.renderer.attachGizmo(null);
    if (this.renderer.setSelectedEntityIds) {
      this.renderer.setSelectedEntityIds([]);
    } else {
      this.renderer.setSelectedEntityId(null);
    }
  }

  private pushHistoryCoalesced(coalesceKey: string, windowMs = 450): void {
    if (this.suppressHistory) return;
    const now = performance.now();
    if (
      coalesceKey !== this.lastCoalesceKey ||
      now - this.lastCoalesceTime > windowMs
    ) {
      this.history.push(this.scene.toJSON());
    }
    this.lastCoalesceKey = coalesceKey;
    this.lastCoalesceTime = now;
  }

  private initGame(game: IGameLogic): void {
    this.mode = 'edit';
    this.prePlaySnapshot = null;
    this.prePlayHud = null;
    this.prePlayActiveLevelId = null;
    this.prePlayLevels = null;
    this.prePlayCameraMode = null;
    this.lastCoalesceKey = '';
    this.accumulator = 0;
    this.isPaused = false;
    this.resetInterpolationState();

    this.scene.clearAll();
    this.particles.clear();
    this.history.clear();
    this.physics.reset?.();
    this.renderer.setCameraPose?.(null);
    this.clearSelectionState();
    this.hud = { ...DEFAULT_HUD };

    game.init(this.context);
    this.physics.syncBodies?.(this.scene);
    this.levelManager.resetWithInitialLevel(this.scene.toJSON(), 'Stage 1', 'level_1');
    this.lastEntitySignature = this.computeEntitySignature();
    this.notifyHud();
    this.notifySnapshot();
  }

  setGame(game: IGameLogic): void {
    this.game?.dispose?.(this.context);
    this.game = game;
    this.initGame(game);
  }

  getMode(): EngineMode {
    return this.mode;
  }

  /**
   * Edit モードから Play モードへ移行する。
   * 開始前の SceneJSON を保存し、stopPlay() 時に編集前の状態へ自動ロールバックできるようにする。
   */
  play(): void {
    this.sound.unlock();
    if (this.mode === 'play') {
      if (this.hud.phase === 'clear' || this.hud.phase === 'gameover') {
        this.restartGame();
      } else {
        this.isPaused = false;
        this.input.reset();
        this.setHud({ phase: 'playing', message: '' });
        this.notifySnapshot();
      }
      return;
    }

    this.saveCurrentLevelToStore();
    this.prePlaySnapshot = this.scene.toJSON();
    this.prePlayHud = { ...this.hud };
    this.prePlayActiveLevelId = this.levelManager.getActiveLevelId();
    this.prePlayLevels = this.levelManager.cloneLevels();
    this.prePlayCameraMode = this.renderer.getCameraMode();
    this.mode = 'play';
    this.input.reset();
    this.isPaused = false;
    this.accumulator = 0;
    this.resetInterpolationState();

    // プレイ開始時はギズモと複数選択枠を外して画面を見やすくする
    this.clearSelectionState();
    this.renderer.setFpsActive?.(true);

    this.physics.syncBodies?.(this.scene);
    this.syncCustomAudioFromEnvironment();
    if (this.scene.findByComponent('script').length > 0) {
      if (isPythonWorkerPlayModeEnabled()) {
        if (getPythonWorkerSnapshot().status !== 'ready') {
          this.appendConsoleLog('Loading Python Worker runtime (Pyodide)...', 'info', 'PythonWorker');
          void preloadPythonWorker()
            .then((ok) => {
              if (ok) {
                this.appendConsoleLog('Python Worker runtime ready!', 'info', 'PythonWorker');
              } else {
                this.appendConsoleLog(
                  'Python Worker unavailable; falling back to main-thread Python runtime.',
                  'warn',
                  'PythonWorker'
                );
                if (!isPythonRuntimeReady()) {
                  void preloadPythonRuntime().catch(() => {});
                }
              }
            })
            .catch((err) => {
              this.appendConsoleLog(
                `Python Worker load failed: ${err instanceof Error ? err.message : String(err)}`,
                'error',
                'PythonWorker'
              );
              if (!isPythonRuntimeReady()) {
                void preloadPythonRuntime().catch(() => {});
              }
            });
        }
      } else if (!isPythonRuntimeReady()) {
        this.appendConsoleLog('Loading Python runtime (Pyodide)...', 'info', 'Python');
        void preloadPythonRuntime()
          .then(() => this.appendConsoleLog('Python runtime ready!', 'info', 'Python'))
          .catch((err) =>
            this.appendConsoleLog(
              `Python runtime load failed: ${err instanceof Error ? err.message : String(err)}`,
              'error',
              'Python'
            )
          );
      }
    }
    this.sound.setBgmTempo(1.0, 1.0);
    const bgm = this.scene.getEnvironment().bgmPreset ?? 'none';
    if (bgm !== 'none' || this.scene.getEnvironment().customBgmUrl) {
      this.sound.startBgm(bgm);
    }
    this.setHud({ phase: 'playing', message: '' });
    this.appendConsoleLog('▶ Play started', 'info', 'Engine');
    this.notifySnapshot();
  }

  /**
   * Play モードを終了して Edit モードへ戻り、Play 開始前のシーン状態へ自動ロールバックする。
   */
  stopPlay(): void {
    if (this.mode !== 'play') {
      return;
    }

    this.mode = 'edit';
    this.input.reset();
    this.isPaused = false;
    this.accumulator = 0;
    this.particles.clear();
    this.sound.stopBgm();
    this.clearSelectionState();

    if (this.prePlayCameraMode) {
      this.renderer.setCameraMode(this.prePlayCameraMode);
      this.prePlayCameraMode = null;
    }

    if (this.prePlayLevels) {
      this.levelManager.restoreLevels(this.prePlayLevels, this.prePlayActiveLevelId);
      this.prePlayLevels = null;
      this.prePlayActiveLevelId = null;
    } else if (this.prePlayActiveLevelId) {
      this.levelManager.setActiveLevelId(this.prePlayActiveLevelId);
      this.prePlayActiveLevelId = null;
    }

    if (this.prePlaySnapshot) {
      this.scene.fromJSON(this.prePlaySnapshot);
      this.prePlaySnapshot = null;
    }

    this.physics.reset?.();
    this.physics.syncBodies?.(this.scene);

    if (this.prePlayHud) {
      this.hud = { ...this.prePlayHud, phase: 'title' };
      this.prePlayHud = null;
    } else {
      this.hud = { ...DEFAULT_HUD, phase: 'title' };
    }

    this.game?.onRestart?.(this.context);

    // onRestart() 内の setCameraTarget() / setCameraPose() が編集モードのカメラ位置を上書きしないよう、最後に復元する
    this.renderer.setFpsActive?.(false);
    this.renderer.setCameraPose?.(null);
    this.resetInterpolationState();

    this.lastEntitySignature = this.computeEntitySignature();
    this.notifyHud();
    this.notifySnapshot();
  }

  startGame(): void {
    this.play();
  }

  /**
   * Play 中のリトライ。Edit 時に編集した配置（prePlaySnapshot）を維持したままやり直す。
   */
  restartGame(): void {
    this.sound.unlock();
    if (!this.game) return;

    this.particles.clear();
    this.input.reset();
    this.accumulator = 0;
    this.isPaused = false;
    this.resetInterpolationState();
    this.clearSelectionState();
    this.sound.setBgmTempo(1.0, 1.0);
    this.renderer.setCameraPose?.(null);

    const activeStoredLevel = this.levelManager.findLevel(this.levelManager.getActiveLevelId());
    const snapshotToRestore = this.prePlaySnapshot ?? activeStoredLevel?.scene;

    if (snapshotToRestore) {
      this.scene.fromJSON(snapshotToRestore);
      this.physics.reset?.();
      this.physics.syncBodies?.(this.scene);
      if (this.game.onRestart) {
        this.game.onRestart(this.context);
      }
      this.mode = 'play';
      this.renderer.setFpsActive?.(true);
      this.setHud({ phase: 'playing', score: 0, message: '' });
    } else {
      this.initGame(this.game);
      this.play();
    }

    this.lastEntitySignature = this.computeEntitySignature();
    this.notifySnapshot();
  }

  async setPhysicsEngine(nextPhysics: IPhysicsEngine): Promise<void> {
    await nextPhysics.init();
    this.physics.dispose?.();
    this.physics = nextPhysics;
    this.physics.syncBodies?.(this.scene);
    this.notifySnapshot();
  }

  getPhysicsName(): string {
    return this.physics.name;
  }

  setHud(partial: Partial<HudState>): void {
    let changed = false;
    const next: HudState = { ...this.hud };

    if (partial.phase !== undefined && partial.phase !== this.hud.phase) {
      next.phase = partial.phase;
      changed = true;
    }
    if (partial.score !== undefined && partial.score !== this.hud.score) {
      next.score = partial.score;
      changed = true;
    }
    if (partial.timeLeft !== undefined) {
      const rounded = Math.max(0, Math.round(partial.timeLeft * 10) / 10);
      if (rounded !== this.hud.timeLeft) {
        next.timeLeft = rounded;
        changed = true;
      }
    }
    if (partial.message !== undefined && partial.message !== this.hud.message) {
      next.message = partial.message;
      changed = true;
    }

    if (changed) {
      this.hud = next;
      this.notifyHud();
    }
  }

  getHud(): Readonly<HudState> {
    return { ...this.hud };
  }

  setPaused(paused: boolean): void {
    if (this.isPaused === paused) return;
    this.isPaused = paused;
    this.input.reset();
    this.notifySnapshot();
  }

  setTimeScale(scale: number): void {
    const clamped = Math.max(0.1, Math.min(2.0, Number.isFinite(scale) ? scale : 1.0));
    if (this.timeScale === clamped) return;
    this.timeScale = clamped;
    this.notifySnapshot();
  }

  getTimeScale(): number {
    return this.timeScale;
  }

  /**
   * Play 中に一時停止したまま正確に 1 固定フレーム（1/60s）だけ進め、衝突イベント一覧を返す。
   */
  stepOneFrame(): CollisionEvent[] {
    if (this.mode !== 'play' || this.hud.phase !== 'playing') {
      return [];
    }
    this.isPaused = true;
    this.accumulator = 0;
    this.capturePrevPoses();
    const t0 = performance.now();
    const collisions = this.physics.step(this.scene, this.fixedTimeStep);
    const t1 = performance.now();
    this.game?.update(this.context, this.fixedTimeStep, collisions);
    const t2 = performance.now();
    this.input.endFrame();
    this.particles.update(this.fixedTimeStep);
    const r0 = performance.now();
    this.renderer.render(this.scene, this.particles.getParticles(), this.fixedTimeStep);
    const r1 = performance.now();

    this.frameProfile = {
      physicsMs: t1 - t0,
      logicMs: t2 - t1,
      renderMs: r1 - r0,
      totalMs: r1 - t0,
    };
    this.notifyProfile();
    this.lastEntitySignature = this.computeEntitySignature();
    this.notifySnapshot();
    return collisions;
  }

  setXRayEnabled(enabled: boolean): void {
    this.xrayEnabled = enabled;
    this.renderer.setXRayEnabled?.(enabled);
    if (enabled) {
      if (this.prevDebugCollidersBeforeXRay === null) {
        this.prevDebugCollidersBeforeXRay = this.renderer.isDebugCollidersVisible?.() ?? false;
      }
      this.renderer.setDebugCollidersVisible?.(true);
    } else {
      const restore = this.prevDebugCollidersBeforeXRay ?? false;
      this.prevDebugCollidersBeforeXRay = null;
      this.renderer.setDebugCollidersVisible?.(restore);
    }
    this.notifySnapshot();
  }

  isXRayEnabled(): boolean {
    return this.xrayEnabled;
  }

  getFrameProfile(): FrameProfileStats {
    return { ...this.frameProfile };
  }

  onProfileChange(listener: (profile: FrameProfileStats) => void): () => void {
    this.profileListeners.add(listener);
    listener({ ...this.frameProfile });
    return () => {
      this.profileListeners.delete(listener);
    };
  }

  private notifyProfile(): void {
    const copy = {
      physicsMs: Number(this.frameProfile.physicsMs.toFixed(2)),
      logicMs: Number(this.frameProfile.logicMs.toFixed(2)),
      renderMs: Number(this.frameProfile.renderMs.toFixed(2)),
      totalMs: Number(this.frameProfile.totalMs.toFixed(2)),
    };
    for (const listener of this.profileListeners) {
      listener(copy);
    }
  }

  selectEntity(entityId: string | null, additive = false): void {
    const validId = entityId && this.scene.has(entityId) ? entityId : null;

    if (!validId) {
      this.selectedEntityId = null;
      this.selectedEntityIds.clear();
    } else if (additive) {
      if (this.selectedEntityIds.has(validId)) {
        this.selectedEntityIds.delete(validId);
        this.selectedEntityId = Array.from(this.selectedEntityIds)[0] ?? null;
      } else {
        this.selectedEntityIds.add(validId);
        this.selectedEntityId = validId;
      }
    } else {
      this.selectedEntityIds.clear();
      this.selectedEntityIds.add(validId);
      this.selectedEntityId = validId;
    }

    const ids = Array.from(this.selectedEntityIds);
    if (this.renderer.setSelectedEntityIds) {
      this.renderer.setSelectedEntityIds(ids);
    } else {
      this.renderer.setSelectedEntityId(this.selectedEntityId);
    }
    this.renderer.attachGizmo(this.selectedEntityId);
    this.notifySnapshot();
  }

  selectEntities(entityIds: readonly string[]): void {
    const validIds = entityIds.filter((id) => this.scene.has(id));
    this.selectedEntityIds = new Set(validIds);
    this.selectedEntityId = validIds[0] ?? null;

    if (this.renderer.setSelectedEntityIds) {
      this.renderer.setSelectedEntityIds(validIds);
    } else {
      this.renderer.setSelectedEntityId(this.selectedEntityId);
    }
    this.renderer.attachGizmo(this.selectedEntityId);
    this.notifySnapshot();
  }

  selectAllEntities(): number {
    const allIds = this.scene.getAll().map((e) => e.id);
    this.selectEntities(allIds);
    return allIds.length;
  }

  removeSelectedEntities(): number {
    const ids = Array.from(this.selectedEntityIds).filter((id) => this.scene.has(id));
    if (ids.length === 0) return 0;

    this.pushHistory();
    for (const id of ids) {
      this.scene.remove(id);
    }
    this.selectedEntityId = null;
    this.selectedEntityIds.clear();
    this.renderer.setSelectedEntityIds?.([]);
    this.renderer.attachGizmo(null);
    this.physics.syncBodies?.(this.scene);
    this.lastEntitySignature = this.computeEntitySignature();
    this.notifySnapshot();
    return ids.length;
  }

  duplicateSelectedEntities(): Entity[] {
    const ids = Array.from(this.selectedEntityIds).filter((id) => this.scene.has(id));
    if (ids.length === 0) return [];

    this.pushHistory();
    const created = duplicateEntitiesInScene(this.scene, ids);
    this.selectedEntityIds = new Set(created.map((e) => e.id));
    this.selectedEntityId = created[0]?.id ?? null;
    this.renderer.setSelectedEntityIds?.(Array.from(this.selectedEntityIds));
    this.renderer.attachGizmo(this.selectedEntityId);
    this.physics.syncBodies?.(this.scene);
    this.lastEntitySignature = this.computeEntitySignature();
    this.notifySnapshot();
    return created;
  }

  copySelectedEntities(): number {
    const ids = Array.from(this.selectedEntityIds).filter((id) => this.scene.has(id));
    if (ids.length === 0) return 0;
    this.clipboardEntities = cloneEntitiesForClipboard(this.scene, ids);
    return this.clipboardEntities.length;
  }

  hasClipboardEntities(): boolean {
    return this.clipboardEntities.length > 0;
  }

  pasteEntities(offset?: { x?: number; y?: number; z?: number }): Entity[] {
    if (this.clipboardEntities.length === 0) return [];

    this.pushHistory();
    const created = pasteEntitiesIntoScene(this.scene, this.clipboardEntities, offset);
    if (created.length === 0) return [];

    this.selectedEntityIds = new Set(created.map((e) => e.id));
    this.selectedEntityId = created[0]?.id ?? null;
    this.renderer.setSelectedEntityIds?.(Array.from(this.selectedEntityIds));
    this.renderer.attachGizmo(this.selectedEntityId);
    this.physics.syncBodies?.(this.scene);
    this.lastEntitySignature = this.computeEntitySignature();
    this.notifySnapshot();
    return created;
  }

  /**
   * 選択中の複数 Entity の重心に空グループ（empty）ノードを生成し、
   * トップレベル選択要素をまとめて子要素にする（ネスト階層を破壊しない）。
   */
  groupSelectedEntities(groupName?: string): Entity | null {
    const ids = Array.from(this.selectedEntityIds).filter((id) => this.scene.has(id));
    if (ids.length === 0) return null;

    this.pushHistory();
    const groupEntity = groupEntitiesInScene(this.scene, ids, groupName);
    if (!groupEntity) return null;

    this.selectedEntityIds = new Set([groupEntity.id]);
    this.selectedEntityId = groupEntity.id;
    this.renderer.setSelectedEntityIds?.([groupEntity.id]);
    this.renderer.attachGizmo(groupEntity.id);
    this.lastEntitySignature = this.computeEntitySignature();
    this.notifySnapshot();
    return groupEntity;
  }

  /**
   * 複数の Entity に対して位置オフセットや共通プロパティを 1 回の Undo 履歴で一括適用する。
   */
  updateEntitiesBulk(ids: readonly string[], patch: BulkEntityPatch): number {
    const validIds = Array.from(new Set(ids)).filter((id) => this.scene.has(id));
    if (validIds.length === 0) return 0;

    this.pushHistory();
    const updated = bulkUpdateEntitiesInScene(this.scene, validIds, patch);
    this.physics.syncBodies?.(this.scene);
    this.lastEntitySignature = this.computeEntitySignature();
    this.notifySnapshot();
    return updated;
  }

  /**
   * 選択中の 2 個以上の Entity（子階層含む）を指定軸（X/Y/Z）の最小・中央・最大へ整列する。
   */
  alignSelectedEntities(axis: AlignAxis, mode: AlignMode): number {
    const ids = Array.from(this.selectedEntityIds);
    const moves = computeAlignMoves(this.scene, ids, axis, mode);
    if (moves.length === 0) return 0;

    this.pushHistory();
    const count = applyAxisMoves(moves, axis);
    this.physics.syncBodies?.(this.scene);
    this.lastEntitySignature = this.computeEntitySignature();
    this.notifySnapshot();
    return count;
  }

  /**
   * 選択中の 3 個以上の Entity（子階層含む）を指定軸（X/Y/Z）に沿って等間隔配置する。
   */
  distributeSelectedEntities(axis: AlignAxis): number {
    const ids = Array.from(this.selectedEntityIds);
    const moves = computeDistributeMoves(this.scene, ids, axis);
    if (moves.length === 0) return 0;

    this.pushHistory();
    const count = applyAxisMoves(moves, axis);
    this.physics.syncBodies?.(this.scene);
    this.lastEntitySignature = this.computeEntitySignature();
    this.notifySnapshot();
    return count;
  }

  /**
   * Snap one or more entities (and their child hierarchies) onto the surface of a `terrain3d` entity
   * in a single Undo step.
   */
  snapEntitiesToTerrain(ids: readonly string[], terrainEntityId?: string): number {
    const moves = computeTerrainSnapMoves(this.scene, ids, terrainEntityId);
    if (moves.length === 0) return 0;

    this.pushHistory();
    for (const { targets, deltaY } of moves) {
      for (const t of targets) {
        t.transform.y = Math.round((t.transform.y + deltaY) * 1000) / 1000;
        t.physicsDirty = true;
      }
    }

    this.physics.syncBodies?.(this.scene);
    this.lastEntitySignature = this.computeEntitySignature();
    this.notifySnapshot();
    return moves.length;
  }

  appendConsoleLog(
    message: string,
    level: ConsoleLogLevel = 'info',
    source = 'Engine',
    entityId?: string
  ): void {
    const entry: ConsoleLogEntry = {
      id: this.nextConsoleLogId++,
      timestamp: Date.now(),
      level,
      source,
      entityId,
      message,
    };
    this.consoleLogs.push(entry);
    if (this.consoleLogs.length > GameEngine.MAX_CONSOLE_LOGS) {
      this.consoleLogs.splice(0, this.consoleLogs.length - GameEngine.MAX_CONSOLE_LOGS);
    }
    this.notifyConsole();
  }

  clearConsoleLogs(): void {
    if (this.consoleLogs.length === 0) return;
    this.consoleLogs.length = 0;
    this.notifyConsole();
  }

  getConsoleLogs(): readonly ConsoleLogEntry[] {
    return this.consoleLogs.slice();
  }

  onConsoleChange(listener: (logs: readonly ConsoleLogEntry[]) => void): () => void {
    this.consoleListeners.add(listener);
    listener(this.consoleLogs.slice());
    return () => {
      this.consoleListeners.delete(listener);
    };
  }

  private notifyConsole(): void {
    const copy = this.consoleLogs.slice();
    for (const listener of this.consoleListeners) {
      listener(copy);
    }
  }

  focusSelectedEntity(): void {
    if (this.selectedEntityId) {
      this.renderer.focusOnEntity?.(this.selectedEntityId);
    }
  }

  focusEntity(entityId: string): void {
    if (!this.scene.has(entityId)) return;
    this.selectEntity(entityId);
    this.renderer.focusOnEntity?.(entityId);
  }

  setDebugCollidersVisible(visible: boolean): void {
    this.prevDebugCollidersBeforeXRay = null;
    this.renderer.setDebugCollidersVisible?.(visible);
    this.notifySnapshot();
  }

  isDebugCollidersVisible(): boolean {
    return this.renderer.isDebugCollidersVisible?.() ?? false;
  }

  getRenderStats(): RenderStats {
    return (
      this.renderer.getRenderStats?.() ?? {
        fps: 60,
        drawCalls: 0,
        triangles: 0,
        geometries: 0,
      }
    );
  }

  captureViewport(mimeType = 'image/png', cameraPose?: CameraPose): string | null {
    return this.renderer.captureViewport?.(mimeType, cameraPose) ?? null;
  }

  setViewportClickInterceptor(
    interceptor: ((point: ViewportClickPoint, entityId: string | null) => boolean) | null
  ): void {
    this.viewportClickInterceptor = interceptor;
  }

  addEntity(options: CreateEntityOptions): Entity {
    this.pushHistory();
    const entity = this.scene.add(createEntity(options));
    this.physics.syncBodies?.(this.scene);
    this.lastEntitySignature = this.computeEntitySignature();
    this.selectEntity(entity.id);
    return entity;
  }

  updateEntity(
    entityId: string,
    patch: EntityUpdatePatch,
    recordHistory = true
  ): Entity | null {
    const entity = this.scene.get(entityId);
    if (!entity) {
      return null;
    }

    if (recordHistory) {
      const patchKeys = Object.keys(patch).join(',');
      this.pushHistoryCoalesced(`update:${entityId}:${patchKeys}`);
    }

    if (patch.name !== undefined) entity.name = patch.name;
    if (patch.tag !== undefined) entity.tag = patch.tag;
    if (patch.transform) {
      const prevTransform = { ...entity.transform };
      Object.assign(entity.transform, patch.transform);
      this.scene.propagateParentTransformDelta(entity.id, prevTransform, entity.transform);
    }
    if (patch.renderable) {
      Object.assign(entity.renderable, patch.renderable);
    }
    if (patch.isStatic !== undefined) entity.isStatic = patch.isStatic;
    if (patch.isTrigger !== undefined) entity.isTrigger = patch.isTrigger;
    if (patch.gravityScale !== undefined) entity.gravityScale = patch.gravityScale;
    if (patch.colliderShape !== undefined) entity.colliderShape = patch.colliderShape;
    if (patch.friction !== undefined) entity.friction = patch.friction;
    if (patch.restitution !== undefined) entity.restitution = patch.restitution;
    if (patch.lockRotations !== undefined) entity.lockRotations = patch.lockRotations;
    if (patch.components && typeof patch.components === 'object') {
      for (const [compKey, compVal] of Object.entries(patch.components)) {
        if (compVal === null || compVal === undefined) {
          delete entity.components[compKey];
        } else {
          entity.components[compKey] = structuredClone(compVal);
        }
      }
    }

    entity.physicsDirty = true;
    this.physics.syncBodies?.(this.scene);
    this.lastEntitySignature = this.computeEntitySignature();
    this.notifySnapshot();
    return entity;
  }

  duplicateEntity(entityId: string): Entity | null {
    const original = this.scene.get(entityId);
    if (!original) {
      return null;
    }

    this.pushHistory();
    const copy = cloneEntity(original);
    copy.id = generateEntityId();
    copy.name = `${original.name} (Copy)`;
    copy.transform.x += 1;
    copy.physicsDirty = true;

    const added = this.scene.add(copy);
    this.physics.syncBodies?.(this.scene);
    this.lastEntitySignature = this.computeEntitySignature();
    this.selectEntity(added.id);
    return added;
  }

  setGridSnap(snap: number | null): void {
    this.renderer.setSnap?.(snap);
    this.notifySnapshot();
  }

  getGridSnap(): number | null {
    return this.renderer.getSnap?.() ?? null;
  }

  setEntityComponent(
    entityId: string,
    key: string,
    data: EntityComponentData,
    recordHistory = true
  ): boolean {
    const entity = this.scene.get(entityId);
    if (!entity) return false;

    if (recordHistory) {
      this.pushHistoryCoalesced(`comp:${entityId}:${key}`);
    }
    setComponent(entity, key, data);
    this.notifySnapshot();
    return true;
  }

  removeEntityComponent(entityId: string, key: string): boolean {
    const entity = this.scene.get(entityId);
    if (!entity) return false;

    this.pushHistory();
    const removed = removeComponent(entity, key);
    if (removed) {
      this.notifySnapshot();
    }
    return removed;
  }

  clearScene(options?: { all?: boolean }): void {
    this.pushHistory();
    this.clearSelectionState();
    if (options?.all) {
      this.scene.clearAll();
      this.syncCustomAudioFromEnvironment();
    } else {
      this.scene.clear();
    }
    this.particles.clear();
    this.physics.reset?.();
    this.lastEntitySignature = this.computeEntitySignature();
    this.notifySnapshot();
  }

  // --- 親子階層 ---

  setEntityParent(childId: string, parentId: string | null): boolean {
    this.pushHistory();
    const ok = this.scene.setParent(childId, parentId);
    if (ok) {
      this.notifySnapshot();
    }
    return ok;
  }

  // --- 環境設定 & サウンド制御 ---

  private syncCustomAudioFromEnvironment(): void {
    const env = this.scene.getEnvironment();
    this.sound.setCustomBgmUrl(env.customBgmUrl ?? null);
    const sfx = env.customSfxUrls ?? {};
    for (const slot of ['jump', 'coin', 'hit', 'clear', 'gameover'] as const) {
      this.sound.setCustomSfxUrl(slot, sfx[slot] ?? null);
    }
  }

  updateEnvironment(partial: Partial<WorldEnvironment>): void {
    this.pushHistoryCoalesced(`env:${Object.keys(partial).join(',')}`);
    this.scene.setEnvironment(partial);
    this.syncCustomAudioFromEnvironment();
    if (
      (partial.bgmPreset !== undefined || partial.customBgmUrl !== undefined) &&
      this.mode === 'play'
    ) {
      this.sound.startBgm(this.scene.getEnvironment().bgmPreset ?? 'none');
    }
    this.notifySnapshot();
  }

  setMuted(muted: boolean): void {
    this.sound.setMuted(muted);
    this.notifySnapshot();
  }

  setMasterVolume(volume: number): void {
    this.sound.setMasterVolume(volume);
    this.notifySnapshot();
  }

  setBgmVolume(volume: number): void {
    this.sound.setBgmVolume(volume);
  }

  getBgmVolume(): number {
    return this.sound.getBgmVolume();
  }

  setSfxVolume(volume: number): void {
    this.sound.setSfxVolume(volume);
  }

  getSfxVolume(): number {
    return this.sound.getSfxVolume();
  }

  setMouseSensitivity(scale: number): void {
    this.renderer.setMouseSensitivity?.(scale);
  }

  getMouseSensitivity(): number {
    return this.renderer.getMouseSensitivity?.() ?? 1.0;
  }

  setInvertY(invert: boolean): void {
    this.renderer.setInvertY?.(invert);
  }

  isInvertY(): boolean {
    return this.renderer.isInvertY?.() ?? false;
  }

  setFpsFov(fov: number): void {
    this.renderer.setFpsFov?.(fov);
  }

  getFpsFov(): number {
    return this.renderer.getFpsFov?.() ?? 75;
  }

  toggleShoulderView(force?: boolean): boolean {
    return this.renderer.toggleShoulderView?.(force) ?? false;
  }

  onFpsPointerLockChange(listener: (locked: boolean) => void): () => void {
    this.pointerLockListeners.add(listener);
    return () => {
      this.pointerLockListeners.delete(listener);
    };
  }

  requestFpsPointerLock(): void {
    this.setPaused(false);
    this.renderer.requestFpsPointerLock?.();
  }

  // --- ゲーム変数 ---

  setVariable(name: string, value: VariableValue): void {
    const prev = this.scene.getVariable(name);
    if (prev === value) return;
    this.scene.setVariable(name, value);
    if (this.mode === 'play') {
      this.variablesDirty = true;
      return;
    }
    this.notifySnapshot();
  }

  deleteVariable(name: string): boolean {
    const removed = this.scene.deleteVariable(name);
    if (removed) {
      this.notifySnapshot();
    }
    return removed;
  }

  // --- ゲーム内 UI ウィジェット ---

  addUIWidget(options?: CreateUIWidgetOptions): UIWidget {
    this.pushHistory();
    const widget = this.scene.addUIWidget(createUIWidget(options));
    this.notifySnapshot();
    return widget;
  }

  updateUIWidget(id: string, patch: Partial<UIWidget>): UIWidget | null {
    this.pushHistoryCoalesced(`ui:${id}:${Object.keys(patch).join(',')}`);
    const updated = this.scene.updateUIWidget(id, patch);
    if (updated) {
      this.notifySnapshot();
    }
    return updated;
  }

  removeUIWidget(id: string): boolean {
    this.pushHistory();
    const removed = this.scene.removeUIWidget(id);
    if (removed) {
      this.notifySnapshot();
    }
    return removed;
  }

  triggerUIWidget(id: string): void {
    const widget = this.scene.getUIWidget(id);
    if (!widget?.action) return;
    this.sound.unlock();

    const act = widget.action;
    const amount = act.amount ?? 3;

    if (act.type === 'shakeCamera') {
      this.renderer.shakeCamera(Math.max(0.15, amount * 0.15), 0.3);
      this.sound.playHit();
      return;
    }

    if (act.type === 'addScore') {
      this.setHud({ score: this.hud.score + amount });
      this.sound.playCoin();
      return;
    }

    if (act.type === 'restartGame') {
      this.restartGame();
      return;
    }

    if (act.type === 'loadLevel' && act.targetName) {
      this.switchLevel(act.targetName, true);
      return;
    }

    if (act.type === 'toggleCamera') {
      const nextMode: CameraMode = this.renderer.getCameraMode() === '2d' ? '3d' : '2d';
      this.setCameraMode(nextMode);
      this.sound.playJump();
      return;
    }

    if (act.type === 'spawnPrefab') {
      const name = act.prefabName ?? '';
      const player = this.scene.findByComponent('playerControl')[0];
      const pos = player
        ? { x: player.transform.x + 1.5, y: player.transform.y + 1, z: player.transform.z }
        : { x: 0, y: 1.5, z: 0 };

      const spawned =
        (name ? this.scene.instantiatePrefab(name, pos) : null) ??
        this.scene.add(
          createEntity({
            name: 'Spawned Box',
            tag: 'block',
            transform: { x: pos.x, y: pos.y, z: pos.z, width: 1, height: 1, depth: 1 },
            renderable: { type: 'box3d', color: '#a855f7' },
            gravityScale: 1,
            isStatic: false,
          })
        );
      this.physics.syncBodies?.(this.scene);
      this.particles.emit({
        x: spawned.transform.x,
        y: spawned.transform.y,
        z: spawned.transform.z,
        color: '#c084fc',
        count: 10,
      });
      this.sound.playJump();
      this.lastEntitySignature = this.computeEntitySignature();
      this.notifySnapshot();
      return;
    }

    if (act.type === 'triggerTarget' && act.targetName) {
      const targets = this.scene
        .getAll()
        .filter((e) => e.name === act.targetName || e.tag === act.targetName);

      for (const target of targets) {
        if (act.targetAction === 'destroy') {
          this.scene.remove(target.id);
        } else if (act.targetAction === 'moveDown') {
          target.transform.y -= amount;
          target.physicsDirty = true;
          this.scene.propagateParentDelta(target.id, 0, -amount, 0);
        } else if (act.targetAction === 'toggleVisible') {
          target.renderable.visible = !(target.renderable.visible ?? true);
        } else {
          target.transform.y += amount;
          target.physicsDirty = true;
          this.scene.propagateParentDelta(target.id, 0, amount, 0);
        }
      }
      this.physics.syncBodies?.(this.scene);
      this.sound.playCoin();
      this.lastEntitySignature = this.computeEntitySignature();
      this.notifySnapshot();
    }
  }

  // --- Prefab 管理 ---

  saveEntityAsPrefab(entityId: string, prefabName: string): PrefabDefinition | null {
    const entity = this.scene.get(entityId);
    if (!entity) return null;
    const def = this.scene.savePrefab(prefabName || entity.name, entity);
    this.notifySnapshot();
    return def;
  }

  registerPrefab(prefabName: string, templateEntity: Entity): PrefabDefinition {
    const def = this.scene.savePrefab(prefabName || templateEntity.name, templateEntity);
    this.notifySnapshot();
    return def;
  }

  spawnEntitiesBatch(optionsList: readonly CreateEntityOptions[]): Entity[] {
    if (optionsList.length === 0) return [];
    this.pushHistory();
    const created: Entity[] = [];
    for (const opts of optionsList) {
      const ent = this.scene.add(createEntity(opts));
      created.push(ent);
    }
    this.physics.syncBodies?.(this.scene);
    this.lastEntitySignature = this.computeEntitySignature();
    this.selectEntity(created[0]?.id ?? null);
    return created;
  }

  /**
   * Scatter entities across a `terrain3d` heightmap surface in a single Undo step while avoiding
   * existing non-terrain entities in the scene.
   */
  scatterOnTerrain(
    terrainEntityId: string | undefined,
    options: TerrainScatterOptions,
    buildAtPoint: (point: TerrainScatterPoint, index: number) => CreateEntityOptions[],
  ): { placedPoints: number; spawnedCount: number } {
    const allEntities = this.scene.getAll();
    const terrain = terrainEntityId
      ? allEntities.find((e) => e.id === terrainEntityId && e.renderable.type === 'terrain3d')
      : allEntities.find((e) => e.renderable.type === 'terrain3d');
    if (!terrain) return { placedPoints: 0, spawnedCount: 0 };

    const existingAvoid = allEntities
      .filter((e) => e.renderable.type !== 'terrain3d')
      .map((e) => ({
        x: e.transform.x,
        z: e.transform.z,
        radius: Math.max(2, Math.max(e.transform.width, e.transform.depth) * 0.65),
      }));

    const points = generateTerrainScatterPoints(terrain, {
      ...options,
      avoidPoints: [...existingAvoid, ...(options.avoidPoints ?? [])],
    });
    if (points.length === 0) return { placedPoints: 0, spawnedCount: 0 };

    const toSpawn: CreateEntityOptions[] = [];
    for (let i = 0; i < points.length; i++) {
      const built = buildAtPoint(points[i], i);
      for (const item of built) {
        toSpawn.push(item);
      }
    }
    if (toSpawn.length === 0) return { placedPoints: 0, spawnedCount: 0 };

    this.pushHistory();
    let spawnedCount = 0;
    for (const opts of toSpawn) {
      this.scene.add(createEntity(opts));
      spawnedCount++;
    }

    this.physics.syncBodies?.(this.scene);
    this.lastEntitySignature = this.computeEntitySignature();
    this.notifySnapshot();
    return { placedPoints: points.length, spawnedCount };
  }

  spawnPrefab(prefabName: string): Entity | null {
    this.pushHistory();
    const jitter = Number(((Math.random() - 0.5) * 3).toFixed(2));
    const entity = this.scene.instantiatePrefab(prefabName, { x: jitter, y: 1.5, z: 0 });
    if (!entity) return null;
    this.physics.syncBodies?.(this.scene);
    this.lastEntitySignature = this.computeEntitySignature();
    this.selectEntity(entity.id);
    return entity;
  }

  spawnPrefabAt(
    prefabName: string,
    pos: { x: number; y: number; z: number }
  ): Entity | null {
    this.pushHistory();
    const entity = this.scene.instantiatePrefab(prefabName, {
      x: pos.x,
      y: pos.y,
      z: pos.z,
    });
    if (!entity) return null;
    this.physics.syncBodies?.(this.scene);
    this.lastEntitySignature = this.computeEntitySignature();
    this.selectEntity(entity.id);
    return entity;
  }

  removePrefab(prefabName: string): boolean {
    const removed = this.scene.removePrefab(prefabName);
    if (removed) {
      this.notifySnapshot();
    }
    return removed;
  }

  removeEntity(entityId: string): boolean {
    if (!this.scene.has(entityId)) {
      return false;
    }
    this.pushHistory();
    const removed = this.scene.remove(entityId);
    if (this.selectedEntityIds.has(entityId)) {
      this.selectedEntityIds.delete(entityId);
      if (this.selectedEntityId === entityId) {
        this.selectedEntityId = Array.from(this.selectedEntityIds)[0] ?? null;
      }
      if (this.renderer.setSelectedEntityIds) {
        this.renderer.setSelectedEntityIds(Array.from(this.selectedEntityIds));
      } else {
        this.renderer.setSelectedEntityId(this.selectedEntityId);
      }
      this.renderer.attachGizmo(this.selectedEntityId);
    }
    this.physics.syncBodies?.(this.scene);
    this.lastEntitySignature = this.computeEntitySignature();
    this.notifySnapshot();
    return removed;
  }

  removeEntities(
    entityIds: readonly string[],
    options?: { includeChildren?: boolean }
  ): string[] {
    const toRemove = new Set<string>();
    for (const rawId of entityIds) {
      if (!this.scene.has(rawId)) continue;
      toRemove.add(rawId);
      if (options?.includeChildren) {
        for (const desc of this.scene.getDescendants(rawId)) {
          toRemove.add(desc.id);
        }
      }
    }
    if (toRemove.size === 0) {
      return [];
    }

    this.pushHistory();
    const removedIds: string[] = [];
    let selectionChanged = false;
    for (const id of toRemove) {
      if (this.scene.remove(id)) {
        removedIds.push(id);
        if (this.selectedEntityIds.delete(id)) {
          selectionChanged = true;
        }
        if (this.selectedEntityId === id) {
          this.selectedEntityId = null;
          selectionChanged = true;
        }
      }
    }
    if (selectionChanged) {
      if (!this.selectedEntityId) {
        this.selectedEntityId = Array.from(this.selectedEntityIds)[0] ?? null;
      }
      if (this.renderer.setSelectedEntityIds) {
        this.renderer.setSelectedEntityIds(Array.from(this.selectedEntityIds));
      } else {
        this.renderer.setSelectedEntityId(this.selectedEntityId);
      }
      this.renderer.attachGizmo(this.selectedEntityId);
    }
    this.physics.syncBodies?.(this.scene);
    this.lastEntitySignature = this.computeEntitySignature();
    this.notifySnapshot();
    return removedIds;
  }

  pushHistory(): void {
    if (this.suppressHistory) return;
    this.lastCoalesceKey = '';
    this.history.push(this.scene.toJSON());
    this.notifySnapshot();
  }

  /**
   * 複数操作を 1 回の Undo 履歴にまとめてアトミック実行する。
   * shouldRollback が true または例外発生時は実行前 SceneJSON へ自動ロールバックし、履歴を汚さない。
   */
  async runAtomicBatch<T>(
    fn: () => Promise<T> | T,
    shouldRollback?: (result: T) => boolean
  ): Promise<{ result: T; rolledBack: boolean }> {
    const beforeSnap = this.scene.toJSON();
    const prevSelectedId = this.selectedEntityId;
    const prevSelectedIds = Array.from(this.selectedEntityIds);
    const prevSuppress = this.suppressHistory;
    this.suppressHistory = true;
    this.lastCoalesceKey = '';

    const rollback = (): void => {
      this.scene.fromJSON(beforeSnap);
      this.syncCustomAudioFromEnvironment();
      this.selectedEntityIds = new Set(prevSelectedIds.filter((id) => this.scene.has(id)));
      this.selectedEntityId =
        prevSelectedId && this.scene.has(prevSelectedId)
          ? prevSelectedId
          : Array.from(this.selectedEntityIds)[0] ?? null;
      if (this.renderer.setSelectedEntityIds) {
        this.renderer.setSelectedEntityIds(Array.from(this.selectedEntityIds));
      } else {
        this.renderer.setSelectedEntityId(this.selectedEntityId);
      }
      this.renderer.attachGizmo(this.selectedEntityId);
      this.physics.syncBodies?.(this.scene);
      this.lastEntitySignature = this.computeEntitySignature();
      this.notifySnapshot();
    };

    try {
      const result = await fn();
      if (shouldRollback?.(result)) {
        rollback();
        return { result, rolledBack: true };
      }
      this.history.push(beforeSnap);
      this.lastEntitySignature = this.computeEntitySignature();
      this.notifySnapshot();
      return { result, rolledBack: false };
    } catch (err) {
      rollback();
      throw err;
    } finally {
      this.suppressHistory = prevSuppress;
    }
  }

  undo(): boolean {
    const restored = this.history.undo(this.scene.toJSON());
    if (!restored) {
      return false;
    }
    this.applySceneSnapshot(restored);
    return true;
  }

  redo(): boolean {
    const restored = this.history.redo(this.scene.toJSON());
    if (!restored) {
      return false;
    }
    this.applySceneSnapshot(restored);
    return true;
  }

  /** 作業履歴リプレイ用: 過去スナップショット〜現在の SceneJSON を古い順で取得する。 */
  getHistoryTimeline(): SceneJSON[] {
    return [...this.history.getPastSnapshots(), this.scene.toJSON()];
  }

  /** 作業履歴リプレイ用: HistoryManager スタックを壊さずに指定スナップショットをプレビュー適用する。 */
  previewHistorySnapshot(snapshot: SceneJSON): void {
    this.applySceneSnapshot(structuredClone(snapshot));
  }

  private applySceneSnapshot(snapshot: SceneJSON): void {
    this.lastCoalesceKey = '';
    this.renderer.attachGizmo(null);
    this.scene.fromJSON(snapshot);
    this.physics.reset?.();
    this.physics.syncBodies?.(this.scene);

    for (const id of Array.from(this.selectedEntityIds)) {
      if (!this.scene.has(id)) {
        this.selectedEntityIds.delete(id);
      }
    }
    if (this.selectedEntityId && !this.scene.has(this.selectedEntityId)) {
      this.selectedEntityId = Array.from(this.selectedEntityIds)[0] ?? null;
    }
    if (this.renderer.setSelectedEntityIds) {
      this.renderer.setSelectedEntityIds(Array.from(this.selectedEntityIds));
    } else {
      this.renderer.setSelectedEntityId(this.selectedEntityId);
    }
    this.renderer.attachGizmo(this.selectedEntityId);
    this.lastEntitySignature = this.computeEntitySignature();
    this.notifySnapshot();
  }

  exportSceneJSON(): string {
    return JSON.stringify(this.scene.toJSON(), null, 2);
  }

  importSceneJSON(jsonText: string): void {
    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    if (
      parsed &&
      parsed.format === 'blocka-project' &&
      Array.isArray(parsed.levels) &&
      parsed.levels.length > 0
    ) {
      this.importProjectJSON(jsonText);
      return;
    }

    const current = this.scene.toJSON();
    this.clearSelectionState();
    this.scene.fromJSON(jsonText);
    this.syncCustomAudioFromEnvironment();
    const player = this.scene.findOneByTag('player');
    if (player) {
      this.renderer.setCameraTarget(
        player.transform.x,
        player.transform.y + 1.2,
        player.transform.z
      );
    }
    this.history.push(current);
    this.lastCoalesceKey = '';
    this.physics.reset?.();
    this.physics.syncBodies?.(this.scene);
    this.saveCurrentLevelToStore();
    this.hud = { ...DEFAULT_HUD, phase: 'title', score: 0, timeLeft: 0, message: '' };
    this.lastEntitySignature = this.computeEntitySignature();
    this.notifyHud();
    this.notifySnapshot();
  }

  // --- マルチシーン / プロジェクト管理 ---

  private saveCurrentLevelToStore(): void {
    this.levelManager.saveActiveLevel(this.scene.toJSON());
  }

  addLevel(name?: string, initialScene?: SceneJSON): ProjectLevel {
    this.saveCurrentLevelToStore();
    const newLevel = this.levelManager.addLevel(name, this.scene.getEnvironment(), initialScene);
    this.switchLevel(newLevel.id, false);
    return newLevel;
  }

  renameLevel(id: string, name: string): void {
    if (!this.levelManager.renameLevel(id, name)) return;
    this.notifySnapshot();
  }

  deleteLevel(id: string): boolean {
    const res = this.levelManager.deleteLevel(id);
    if (!res.deleted) return false;
    if (res.nextActiveId) {
      this.switchLevel(res.nextActiveId, false);
    } else {
      this.notifySnapshot();
    }
    return true;
  }

  switchLevel(idOrName: string, carryVariables = false): boolean {
    const target = this.levelManager.findLevel(idOrName);
    if (!target) return false;

    const carriedVars = carryVariables ? this.scene.getVariables() : null;

    if (this.mode === 'edit') {
      this.saveCurrentLevelToStore();
    }

    this.levelManager.setActiveLevelId(target.id);
    this.resetInterpolationState();
    this.clearSelectionState();
    this.particles.clear();
    this.scene.fromJSON(target.scene);
    this.syncCustomAudioFromEnvironment();

    if (carriedVars) {
      for (const [k, v] of Object.entries(carriedVars)) {
        this.scene.setVariable(k, v);
      }
    }

    this.physics.reset?.();
    this.physics.syncBodies?.(this.scene);
    this.lastEntitySignature = this.computeEntitySignature();
    this.notifySnapshot();
    return true;
  }

  exportProjectJSON(): string {
    if (this.mode === 'edit') {
      this.saveCurrentLevelToStore();
    }
    return JSON.stringify(this.levelManager.exportProject(), null, 2);
  }

  importProjectJSON(jsonText: string): void {
    const parsed = JSON.parse(jsonText) as Partial<ProjectJSON>;
    if (
      parsed.format !== 'blocka-project' ||
      !Array.isArray(parsed.levels) ||
      parsed.levels.length === 0
    ) {
      this.importSceneJSON(jsonText);
      return;
    }

    const startId = this.levelManager.loadProject(parsed as ProjectJSON);
    this.history.clear();
    this.switchLevel(startId, false);
  }

  setCameraMode(mode: CameraMode): void {
    this.renderer.setCameraMode(mode);
    this.notifySnapshot();
  }

  getCameraMode(): CameraMode {
    return this.renderer.getCameraMode();
  }

  setGizmoMode(mode: GizmoMode): void {
    this.renderer.setGizmoMode(mode);
    this.notifySnapshot();
  }

  getGizmoMode(): GizmoMode {
    return this.renderer.getGizmoMode();
  }

  setBloomEnabled(enabled: boolean): void {
    this.renderer.setBloomEnabled(enabled);
    this.notifySnapshot();
  }

  isBloomEnabled(): boolean {
    return this.renderer.isBloomEnabled();
  }

  setRealisticWater(enabled: boolean): void {
    this.renderer.setRealisticWater?.(enabled);
    this.notifySnapshot();
  }

  setWaterShaderLab(params: Partial<WaterShaderLabParams>): void {
    this.renderer.setWaterShaderLab?.(params);
  }

  setSkyShaderLab(params: Partial<SkyShaderLabParams>): void {
    this.renderer.setSkyShaderLab?.(params);
  }

  isRealisticWater(): boolean {
    return this.renderer.isRealisticWater?.() ?? true;
  }

  setRealisticEnvironment(enabled: boolean): void {
    this.renderer.setRealisticEnvironment?.(enabled);
    this.notifySnapshot();
  }

  isRealisticEnvironment(): boolean {
    return this.renderer.isRealisticEnvironment?.() ?? true;
  }

  setCinematicGraphics(enabled: boolean): void {
    this.renderer.setCinematicGraphics?.(enabled);
    this.notifySnapshot();
  }

  isCinematicGraphics(): boolean {
    return this.renderer.isCinematicGraphics?.() ?? true;
  }

  getSnapshot(): EngineSnapshot {
    const builder = this.scene.findByComponent('voxelBuilder')[0];
    const vb = builder ? getComponent<VoxelBuilderBehavior>(builder, 'voxelBuilder') : undefined;
    return {
      mode: this.mode,
      fixedTimeStep: this.fixedTimeStep,
      gridSnap: this.renderer.getSnap?.() ?? null,
      entities: this.scene.cloneSnapshots(),
      selectedEntityId: this.selectedEntityId,
      selectedEntityIds: Array.from(this.selectedEntityIds),
      environment: this.scene.getEnvironment(),
      uiWidgets: this.scene.getUIWidgets(),
      prefabs: this.scene.getPrefabs(),
      variables: this.scene.getVariables(),
      levels: this.levelManager.getLevelSummaries(),
      activeLevelId: this.levelManager.getActiveLevelId(),
      history: this.history.getState(),
      cameraMode: this.renderer.getCameraMode(),
      gizmoMode: this.renderer.getGizmoMode(),
      activeVoxelBlock: vb?.activeBlock ?? 'grass',
      bloomEnabled: this.renderer.isBloomEnabled(),
      realisticWater: this.renderer.isRealisticWater?.() ?? true,
      realisticEnvironment: this.renderer.isRealisticEnvironment?.() ?? true,
      cinematicGraphics: this.renderer.isCinematicGraphics?.() ?? true,
      debugColliders: this.renderer.isDebugCollidersVisible?.() ?? false,
      muted: this.sound.isMuted(),
      masterVolume: this.sound.getMasterVolume(),
      physicsName: this.physics.name,
      isPaused: this.isPaused,
      timeScale: this.timeScale,
      xrayEnabled: this.xrayEnabled,
      frameProfile: { ...this.frameProfile },
    };
  }

  onHudChange(listener: (hud: HudState) => void): () => void {
    this.hudListeners.add(listener);
    listener({ ...this.hud });
    return () => {
      this.hudListeners.delete(listener);
    };
  }

  onSnapshotChange(listener: (snapshot: EngineSnapshot) => void): () => void {
    this.snapshotListeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.snapshotListeners.delete(listener);
    };
  }

  onVariablesChange(listener: (vars: Record<string, VariableValue>) => void): () => void {
    this.variableListeners.add(listener);
    listener(this.scene.getVariables());
    return () => {
      this.variableListeners.delete(listener);
    };
  }

  flushVariableNotifications(): void {
    if (this.variablesDirty) {
      this.notifyVariables();
    }
  }

  private notifyHud(): void {
    const hudCopy = { ...this.hud };
    for (const listener of this.hudListeners) {
      listener(hudCopy);
    }
  }

  private notifyVariables(): void {
    this.variablesDirty = false;
    const vars = this.scene.getVariables();
    for (const listener of this.variableListeners) {
      listener(vars);
    }
  }

  private notifySnapshot(): void {
    this.notifyVariables();
    const snapshot = this.getSnapshot();
    for (const listener of this.snapshotListeners) {
      listener(snapshot);
    }
  }
}

export { GameEngine as Engine };
