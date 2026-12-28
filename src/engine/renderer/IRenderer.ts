import type { Scene } from '../core/Scene';
import type { Particle } from '../fx/ParticleSystem';
import type { SkyShaderLabParams } from './SkyDome';
import type { WaterShaderLabParams } from './WaterShader';

export type CameraMode = '2d' | '3d' | 'fps';
export type GizmoMode = 'translate' | 'rotate' | 'scale';

export interface CameraAimRay {
  origin: { x: number; y: number; z: number };
  direction: { x: number; y: number; z: number };
}

export interface CameraPose {
  x: number;
  y: number;
  z: number;
  lookAtX: number;
  lookAtY: number;
  lookAtZ: number;
  upX?: number;
  upY?: number;
  upZ?: number;
  fov?: number;
}

export interface VoxelActionPayload {
  action: 'break' | 'place';
  entityId: string;
  normalX: number;
  normalY: number;
  normalZ: number;
}

export interface ViewportClickPoint {
  x: number;
  y: number;
  z: number;
}

export interface TransformChangePayload {
  entityId: string;
  x: number;
  y: number;
  z: number;
  rotationX: number;
  rotationY: number;
  rotationZ: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
}

export interface EntityPoseSnapshot {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
}

export interface CameraTargetSnapshot {
  x: number;
  y: number;
  z: number;
}

export interface RenderInterpolation {
  alpha: number;
  prevPoses: ReadonlyMap<string, EntityPoseSnapshot>;
  prevCameraTarget?: CameraTargetSnapshot | null;
  prevCameraPose?: CameraPose | null;
}

export interface SplinePointChangePayload {
  entityId: string;
  pointIndex: number;
  x: number;
  y: number;
  z: number;
}

export interface FrameProfileStats {
  physicsMs: number;
  logicMs: number;
  renderMs: number;
  totalMs: number;
}

export interface RenderStats {
  fps: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
}

export interface IRenderer {
  init(container: HTMLElement): void;
  render(
    scene: Scene,
    particles: readonly Particle[],
    dt: number,
    interpolation?: RenderInterpolation
  ): void;
  resize(width: number, height: number): void;
  setCameraMode(mode: CameraMode): void;
  getCameraMode(): CameraMode;
  setCameraTarget(x: number, y: number, z?: number): void;
  setCameraPose?(pose: CameraPose | null): void;
  getCameraYaw?(): number;
  getCameraAimRay?(): CameraAimRay | null;
  setFpsActive?(active: boolean): void;
  setMouseSensitivity?(scale: number): void;
  getMouseSensitivity?(): number;
  setInvertY?(invert: boolean): void;
  isInvertY?(): boolean;
  setFpsFov?(fov: number): void;
  getFpsFov?(): number;
  toggleShoulderView?(force?: boolean): boolean;
  requestFpsPointerLock?(): void;
  isFpsPointerLocked?(): boolean;
  onFpsPointerLockChange?: (locked: boolean) => void;
  performVoxelAction?(action: 'break' | 'place'): boolean;
  focusOnEntity?(entityId: string): void;
  shakeCamera(intensity: number, duration?: number): void;
  setBloomEnabled(enabled: boolean): void;
  isBloomEnabled(): boolean;
  setRealisticWater?(enabled: boolean): void;
  isRealisticWater?(): boolean;
  setWaterShaderLab?(params: Partial<WaterShaderLabParams>): void;
  setSkyShaderLab?(params: Partial<SkyShaderLabParams>): void;
  setRealisticEnvironment?(enabled: boolean): void;
  isRealisticEnvironment?(): boolean;
  setCinematicGraphics?(enabled: boolean): void;
  isCinematicGraphics?(): boolean;
  setDebugCollidersVisible?(visible: boolean): void;
  isDebugCollidersVisible?(): boolean;
  setXRayEnabled?(enabled: boolean): void;
  isXRayEnabled?(): boolean;
  recordDebugRay?(
    originX: number,
    originY: number,
    originZ: number,
    endX: number,
    endY: number,
    endZ: number,
    hit: boolean
  ): void;
  getRenderStats?(): RenderStats;
  captureViewport?(mimeType?: string, cameraPose?: CameraPose): string | null;
  setGizmoMode(mode: GizmoMode): void;
  getGizmoMode(): GizmoMode;
  setSnap?(translationSnap: number | null): void;
  getSnap?(): number | null;
  attachGizmo(entityId: string | null): void;
  setSelectedEntityId(entityId: string | null): void;
  setSelectedEntityIds?(entityIds: readonly string[]): void;
  onTransformChange?: (payload: TransformChangePayload) => void;
  onGizmoDragStart?: (entityId: string) => void;
  onEntityClick?: (
    entityId: string | null,
    shiftKey?: boolean,
    hitPoint?: ViewportClickPoint | null
  ) => void;
  onVoxelAction?: (payload: VoxelActionPayload) => void;
  onSplinePointDragStart?: (entityId: string) => void;
  onSplinePointChange?: (payload: SplinePointChangePayload) => void;
  dispose(): void;
}
