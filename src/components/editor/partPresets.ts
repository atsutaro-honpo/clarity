import {
  DEFAULT_ENVIRONMENT,
  VOXEL_BLOCK_META,
  type CreateEntityOptions,
  type EngineSnapshot,
  type HudState,
  type VoxelBlockPreset,
  createDefaultBehavior,
  createDefaultSplineRoadConfig,
} from '../../engine';
import { DemoGame } from '../../games/DemoGame';
import { KartSampleGame } from '../../games/KartSampleGame';
import { PlatformerGame } from '../../games/PlatformerGame';
import { SandboxGame } from '../../games/SandboxGame';
import type { GameKey, PartPresetKey } from './editorStyles';

export const INITIAL_HUD: HudState = {
  phase: 'title',
  score: 0,
  timeLeft: 60,
  message: 'Initializing...',
};

export const INITIAL_SNAPSHOT: EngineSnapshot = {
  mode: 'edit',
  fixedTimeStep: 1 / 60,
  gridSnap: null,
  entities: [],
  selectedEntityId: null,
  selectedEntityIds: [],
  environment: { ...DEFAULT_ENVIRONMENT },
  uiWidgets: [],
  prefabs: [],
  variables: {},
  levels: [],
  activeLevelId: '',
  history: { canUndo: false, canRedo: false, pastCount: 0, futureCount: 0 },
  cameraMode: '3d',
  gizmoMode: 'translate',
  activeVoxelBlock: 'grass',
  bloomEnabled: true,
  realisticWater: true,
  realisticEnvironment: true,
  debugColliders: false,
  muted: false,
  masterVolume: 0.8,
  physicsName: 'SimpleAABBPhysics',
  isPaused: false,
  timeScale: 1.0,
  xrayEnabled: false,
  frameProfile: {
    physicsMs: 0,
    logicMs: 0,
    renderMs: 0,
    totalMs: 0,
  },
};

export function createGameByKey(key: GameKey) {
  if (key === 'sandbox') return new SandboxGame();
  if (key === 'kart') return new KartSampleGame();
  return key === 'demo' ? new DemoGame() : new PlatformerGame();
}

export function createPresetOptions(
  preset: PartPresetKey,
  index: number,
  voxelType: VoxelBlockPreset = 'grass'
): CreateEntityOptions {
  const jitterX = Number(((Math.random() - 0.5) * 4).toFixed(2));
  switch (preset) {
    case 'floor':
      return {
        name: `Floor ${index}`,
        tag: 'ground',
        transform: { x: jitterX, y: -1.5, z: 0, width: 6, height: 0.7, depth: 2.5 },
        renderable: { type: 'box3d', color: '#475569' },
        isStatic: true,
      };
    case 'player':
      return {
        name: `Player ${index}`,
        tag: 'player',
        transform: { x: 0, y: 0.5, z: 0, width: 0.9, height: 1.5, depth: 0.9 },
        renderable: {
          type: 'capsule3d',
          color: '#38bdf8',
          emissive: '#0284c7',
          emissiveIntensity: 0.45,
        },
        gravityScale: 1,
        isStatic: false,
        components: { playerControl: createDefaultBehavior('playerControl') },
      };
    case 'coin':
      return {
        name: `Coin ${index}`,
        tag: 'coin',
        transform: {
          x: jitterX,
          y: 0.5,
          z: 0,
          rotationX: Math.PI / 2,
          width: 0.75,
          height: 0.2,
          depth: 0.75,
        },
        renderable: {
          type: 'cylinder3d',
          color: '#facc15',
          emissive: '#f59e0b',
          emissiveIntensity: 1.5,
          metalness: 0.65,
          roughness: 0.25,
        },
        isStatic: true,
        isTrigger: true,
        components: {
          collectible: createDefaultBehavior('collectible'),
          spinner: createDefaultBehavior('spinner'),
        },
      };
    case 'jumpPad':
      return {
        name: `JumpPad ${index}`,
        tag: 'jumppad',
        transform: { x: jitterX, y: -2.7, z: 0, width: 2.0, height: 0.35, depth: 2.0 },
        renderable: {
          type: 'cylinder3d',
          color: '#22d3ee',
          emissive: '#06b6d4',
          emissiveIntensity: 1.4,
        },
        isStatic: true,
        isTrigger: true,
        components: { jumpPad: createDefaultBehavior('jumpPad') },
      };
    case 'enemy':
      return {
        name: `Enemy ${index}`,
        tag: 'enemy',
        transform: { x: jitterX, y: -2.0, z: 0, width: 0.95, height: 0.95, depth: 0.95 },
        renderable: {
          type: 'box3d',
          color: '#f43f5e',
          emissive: '#e11d48',
          emissiveIntensity: 0.8,
        },
        gravityScale: 1,
        isStatic: false,
        components: {
          patrol: createDefaultBehavior('patrol'),
          hazard: createDefaultBehavior('hazard'),
        },
      };
    case 'switch':
      return {
        name: `Switch ${index}`,
        tag: 'switch',
        transform: { x: jitterX, y: -2.75, z: 0, width: 1.5, height: 0.3, depth: 1.5 },
        renderable: {
          type: 'cylinder3d',
          color: '#fb923c',
          emissive: '#ea580c',
          emissiveIntensity: 1.2,
        },
        isStatic: true,
        isTrigger: true,
        components: { triggerAction: createDefaultBehavior('triggerAction') },
      };
    case 'goal':
      return {
        name: `Goal ${index}`,
        tag: 'goal',
        transform: { x: jitterX + 4, y: -1.5, z: 0, width: 2.2, height: 2.2, depth: 0.65 },
        renderable: {
          type: 'torus3d',
          color: '#34d399',
          emissive: '#10b981',
          emissiveIntensity: 1.6,
        },
        isStatic: true,
        isTrigger: true,
        components: { goal: createDefaultBehavior('goal') },
      };
    case 'light':
      return {
        name: `PointLight ${index}`,
        tag: 'light',
        transform: { x: jitterX, y: 2.2, z: 0, width: 0.5, height: 0.5, depth: 0.5 },
        renderable: {
          type: 'pointLight',
          color: '#fef08a',
          lightIntensity: 18,
          lightDistance: 20,
        },
        isStatic: true,
        isTrigger: true,
      };
    case 'vfx':
      return {
        name: `VFX Emitter ${index}`,
        tag: 'vfx',
        transform: { x: jitterX, y: 0.5, z: 0, width: 0.5, height: 0.5, depth: 0.5 },
        renderable: {
          type: 'sphere3d',
          color: '#fb923c',
          emissive: '#ea580c',
          emissiveIntensity: 1.8,
        },
        isStatic: true,
        isTrigger: true,
        components: { particleEmitter: createDefaultBehavior('particleEmitter') },
      };
    case 'sphere':
      return {
        name: `Sphere ${index}`,
        tag: 'prop',
        transform: { x: jitterX, y: 1.0, z: 0, width: 1.1, height: 1.1, depth: 1.1 },
        renderable: { type: 'sphere3d', color: '#38bdf8' },
        colliderShape: 'sphere',
        gravityScale: 1,
        isStatic: false,
      };
    case 'cylinder':
      return {
        name: `Cylinder ${index}`,
        tag: 'prop',
        transform: { x: jitterX, y: 1.0, z: 0, width: 1.0, height: 2.0, depth: 1.0 },
        renderable: { type: 'cylinder3d', color: '#60a5fa' },
        isStatic: true,
      };
    case 'cone':
      return {
        name: `Cone ${index}`,
        tag: 'prop',
        transform: { x: jitterX, y: 1.0, z: 0, width: 1.4, height: 2.0, depth: 1.4 },
        renderable: { type: 'cone3d', color: '#4ade80' },
        isStatic: true,
      };
    case 'capsule':
      return {
        name: `Capsule ${index}`,
        tag: 'prop',
        transform: { x: jitterX, y: 1.0, z: 0, width: 0.9, height: 1.8, depth: 0.9 },
        renderable: { type: 'capsule3d', color: '#a78bfa' },
        isStatic: false,
        gravityScale: 1,
      };
    case 'torus':
      return {
        name: `Ring ${index}`,
        tag: 'prop',
        transform: { x: jitterX, y: 1.2, z: 0, width: 1.8, height: 1.8, depth: 0.5 },
        renderable: { type: 'torus3d', color: '#f472b6' },
        isStatic: true,
      };
    case 'water':
      return {
        name: `Water ${index}`,
        tag: 'water',
        transform: { x: jitterX, y: -0.35, z: 0, width: 16, height: 0.5, depth: 16 },
        renderable: {
          type: 'box3d',
          color: '#0ea5e9',
          roughness: 0.12,
          metalness: 0.35,
          opacity: 0.8,
        },
        isStatic: true,
        isTrigger: true,
      };
    case 'road':
      return {
        name: `SplineRoad ${index}`,
        tag: 'road',
        transform: { x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1 },
        renderable: {
          type: 'splineRoad3d',
          color: '#334155',
          receiveShadow: true,
          castShadow: false,
          splineRoad: createDefaultSplineRoadConfig(0, 0, 0),
        },
        isStatic: true,
      };
    case 'empty':
      return {
        name: `Group ${index}`,
        tag: 'group',
        transform: { x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1 },
        renderable: { type: 'empty', color: '#94a3b8' },
        isStatic: true,
        isTrigger: true,
      };
    case 'trigger':
      return {
        name: `TriggerZone ${index}`,
        tag: 'trigger',
        transform: { x: jitterX, y: 0.2, z: 0, width: 2.2, height: 1.8, depth: 2.2 },
        renderable: {
          type: 'box3d',
          color: '#fbbf24',
          emissive: '#d97706',
          emissiveIntensity: 0.8,
          opacity: 0.45,
        },
        isStatic: true,
        isTrigger: true,
        components: { blueprint: createDefaultBehavior('blueprint') },
      };
    case 'scriptNode':
      return {
        name: `ScriptObject ${index}`,
        tag: 'custom',
        transform: { x: jitterX, y: 0.8, z: 0, width: 1.3, height: 1.3, depth: 1.3 },
        renderable: {
          type: 'box3d',
          color: '#818cf8',
          emissive: '#4f46e5',
          emissiveIntensity: 0.7,
        },
        isStatic: true,
        components: { script: createDefaultBehavior('script') },
      };
    case 'voxel':
      return {
        name: `${VOXEL_BLOCK_META[voxelType].name}`,
        tag: 'voxel',
        transform: { x: Math.round(jitterX), y: 1, z: 0, width: 1, height: 1, depth: 1 },
        renderable: {
          type: 'box3d',
          color: VOXEL_BLOCK_META[voxelType].particleColor,
          blockPreset: voxelType,
        },
        isStatic: true,
      };
    case 'model':
      return {
        name: `Model3D ${index}`,
        tag: 'model',
        transform: { x: jitterX, y: 0, z: 0, width: 1.2, height: 1.2, depth: 1.2 },
        renderable: {
          type: 'model3d',
          color: '#38bdf8',
        },
        isStatic: true,
      };
    case 'voxelGrass':
    case 'voxelWood':
    case 'voxelPlanks':
    case 'voxelCobble':
    case 'voxelLeaves':
    case 'voxelGlass':
    case 'voxelGlow': {
      const presetMap: Record<string, VoxelBlockPreset> = {
        voxelGrass: 'grass',
        voxelWood: 'wood',
        voxelPlanks: 'planks',
        voxelCobble: 'cobblestone',
        voxelLeaves: 'leaves',
        voxelGlass: 'glass',
        voxelGlow: 'glowstone',
      };
      const voxelPreset: VoxelBlockPreset = presetMap[preset] ?? 'grass';
      return {
        name: `${VOXEL_BLOCK_META[voxelPreset].name}`,
        tag: 'voxel',
        transform: { x: Math.round(jitterX), y: 1, z: 0, width: 1, height: 1, depth: 1 },
        renderable: {
          type: 'box3d',
          color: VOXEL_BLOCK_META[voxelPreset].particleColor,
          blockPreset: voxelPreset,
        },
        isStatic: true,
      };
    }
    case 'box':
    default:
      return {
        name: `Block ${index}`,
        tag: 'block',
        transform: { x: jitterX, y: 1.0, z: 0, width: 1.4, height: 1.4, depth: 1.4 },
        renderable: {
          type: 'box3d',
          color: '#a855f7',
          emissive: '#7e22ce',
          emissiveIntensity: 0.35,
        },
        isStatic: true,
      };
  }
}
