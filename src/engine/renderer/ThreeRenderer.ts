import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  animateCharacterRig,
  buildCharacterRig,
  disposeCharacterRig,
  getCharacterSignature,
  type CharacterActionPose,
  type CharacterAppearance,
  type CharacterRig,
} from '../core/CharacterModel';
import { getComponent, type ColliderShape, type Entity, type SpriteSheetConfig } from '../core/Entity';
import type { BotAIBehavior, BotAIState } from '../core/behaviors/botAI';
import type { BuildGridBehavior } from '../core/behaviors/buildGrid';
import type { HealthBehavior } from '../core/behaviors/health';
import type { SafeZoneBehavior } from '../core/behaviors/safeZone';
import type { Scene, SkyPreset } from '../core/Scene';
import type { Particle } from '../fx/ParticleSystem';
import type {
  CameraMode,
  CameraPose,
  GizmoMode,
  IRenderer,
  RenderInterpolation,
  RenderStats,
  SplinePointChangePayload,
  TransformChangePayload,
  ViewportClickPoint,
  VoxelActionPayload,
} from './IRenderer';
import { computeFocusCameraPosition, createPrimitiveGeometry, lerpAngle } from './PrimitiveGeometries';
import { getStaticBatchBucket, type StaticBatchBucketSpec } from './StaticBatchUtils';
import {
  type SkyDomeAssets,
  type SkyShaderLabParams,
  createSkyDome,
  createSkyEnvironmentMap,
  disposeSkyDomeAssets,
  getSkyDirectionalLightConfig,
  getSkyStylizedFillConfig,
  getSkySunDirection,
  updateSkyDomeUniforms,
} from './SkyDome';
import {
  SurfaceTexturePack,
  type SurfaceKind,
  computeTileRepeat,
  detectSurfaceKind,
} from './SurfaceTextures';
import {
  buildSplineRoadMesh,
  disposeSplineRoadRig,
  getSplineRoadSignature,
  type SplineRoadRig,
} from './SplineRoadMesh';
import {
  type VoxelBlockPreset,
  type VoxelMaterialPack,
  createVoxelMaterialPack,
} from './VoxelTextures';
import {
  type WaterEnvironmentState,
  type WaterRig,
  type WaterShaderLabParams,
  buildRealisticWaterRig,
  disposeWaterRig,
  isWaterEntity,
  updateWaterUniforms,
} from './WaterShader';

interface CachedModel {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

interface EntityMeshRecord {
  object: THREE.Object3D;
  renderType: Entity['renderable']['type'];
  modelUrl?: string;
  textureUrl?: string;
  blockPreset?: VoxelBlockPreset;
  roundness?: number;
  pixelated?: boolean;
  width: number;
  height: number;
  depth: number;
  // スプライトシート UV アニメーション用
  clonedTexture?: THREE.Texture;
  spriteTime: number;
  lastSpriteFrame: number;
  // glTF AnimationMixer 用
  mixer?: THREE.AnimationMixer;
  activeAction?: THREE.AnimationAction;
  activeClipName?: string;
  // character3d プロシージャルキャラ用
  characterSignature?: string;
  characterRig?: CharacterRig;
  characterAnimTime?: number;
  // splineRoad3d 連続道路用
  splineRoadSignature?: string;
  splineRoadRig?: SplineRoadRig;
  // water シェーダー用
  waterRig?: WaterRig;
  isWaterMesh?: boolean;
  // プロシージャル地面/自然物質感用
  surfaceKind?: SurfaceKind | null;
  // マテリアル差分更新キャッシュ（毎フレームの文字列パース回避）
  lastColor?: string;
  lastEmissive?: string;
  lastEmissiveIntensity?: number;
  lastRoughness?: number;
  lastMetalness?: number;
  lastOpacity?: number;
  lastTransparent?: boolean;
}

const MIN_FOV_DEG = 4;
const MAX_FOV_DEG = 50;
const HALF_VISIBLE_HEIGHT = 7;
const MIN_HALF_VISIBLE_WIDTH = 9.5;
const BASE_ASPECT_3D = 1.4;
const TRANSITION_DURATION = 0.65;
const CLICK_THRESHOLD_PX = 5;
const MAX_PARTICLES = 512;
const LIGHT_OFFSET = new THREE.Vector3(12, 22, 14);
const LIGHT_FORWARD = LIGHT_OFFSET.clone().normalize();
const LIGHT_RIGHT = new THREE.Vector3(0, 1, 0).cross(LIGHT_FORWARD).normalize();
const LIGHT_UP = LIGHT_FORWARD.clone().cross(LIGHT_RIGHT).normalize();

const DEFAULT_SHOULDER_HERO_APPEARANCE: CharacterAppearance = {
  presetId: 'br_hero',
  proportions: 'heroic',
  skinColor: '#f5c7a3',
  shirtColor: '#2563eb',
  pantsColor: '#1e293b',
  shoeColor: '#f8fafc',
  accentColor: '#38bdf8',
  hairColor: '#f59e0b',
  eyeColor: '#0f172a',
  faceStyle: 'determined',
  hatStyle: 'back_cap',
  accessory: 'backpack',
  headScale: 1.0,
  bodyWidth: 1.0,
  limbLength: 1.0,
};

export class ThreeRenderer implements IRenderer {
  private renderer: THREE.WebGLRenderer | null = null;
  private threeScene = new THREE.Scene();

  private orthoCamera!: THREE.OrthographicCamera;
  private perspCamera!: THREE.PerspectiveCamera;
  private activeCamera!: THREE.Camera;

  private ambientLight: THREE.AmbientLight | null = null;
  private hemiLight: THREE.HemisphereLight | null = null;
  private dirLight: THREE.DirectionalLight | null = null;
  private rimLight: THREE.DirectionalLight | null = null;
  private shadowFloor: THREE.Mesh | null = null;
  private skyDomeAssets: SkyDomeAssets | null = null;
  private skyShaderLab: SkyShaderLabParams = {
    debugLayer: 0,
    cloudScale: 1.0,
    sunGlowScale: 1.0,
  };
  private lastSkyPreset: SkyPreset = 'none';
  private lastSkyRealistic = true;
  private envMapTarget: THREE.WebGLRenderTarget | null = null;
  private lastIblKey = '';
  private surfacePack: SurfaceTexturePack | null = null;
  private lastEnvKey = '';

  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;

  private orbitControls: OrbitControls | null = null;
  private transformControls: TransformControls | null = null;
  private transformHelper: THREE.Object3D | null = null;

  // アセット & ジオメトリ共有キャッシュ
  private readonly gltfLoader = new GLTFLoader();
  private readonly modelCache = new Map<string, CachedModel>();
  private readonly loadingModels = new Set<string>();

  private readonly textureLoader = new THREE.TextureLoader();
  private readonly textureCache = new Map<string, THREE.Texture>();
  private readonly loadingTextures = new Set<string>();

  private readonly geometryCache = new Map<string, THREE.BufferGeometry>();
  private voxelPack: VoxelMaterialPack | null = null;
  private voxelHighlightBox: THREE.LineSegments | null = null;

  private readonly entityMeshes = new Map<string, EntityMeshRecord>();
  // 静的 Voxel ブロック用 InstancedMesh 自動バッチング（ドローコール大幅削減）
  private readonly voxelBatches = new Map<
    VoxelBlockPreset,
    { mesh: THREE.InstancedMesh; entityIds: string[]; capacity: number; sig?: number }
  >();
  // 汎用静的プリミティブ用 InstancedMesh 自動バッチング（ドローコール＆三角形数を大幅削減）
  private readonly staticBatches = new Map<
    string,
    {
      mesh: THREE.InstancedMesh;
      material: THREE.MeshStandardMaterial;
      entityIds: string[];
      capacity: number;
      sig?: number;
    }
  >();
  private readonly batchEuler = new THREE.Euler();
  private readonly batchQuat = new THREE.Quaternion();
  private readonly batchColor = new THREE.Color();
  private readonly instancedEntityBounds = new Map<
    string,
    { x: number; y: number; z: number; sx: number; sy: number; sz: number }
  >();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();

  private selectionBoxes: THREE.BoxHelper[] = [];
  private selectedEntityId: string | null = null;
  private selectedEntityIds = new Set<string>();
  private attachedEntityId: string | null = null;

  // コライダー可視化グループ（オブジェクト再利用・ゼロアロケーション更新）
  private debugCollidersVisible = false;
  private readonly colliderDebugGroup = new THREE.Group();
  private readonly colliderDebugMap = new Map<
    string,
    { shape: ColliderShape; isTrigger: boolean; obj: THREE.Object3D }
  >();
  // 3D 頭上 HP / シールドバー（ジオメトリ共有・ビルボード更新）
  private readonly worldHpBarGroup = new THREE.Group();
  private readonly hpBarPlaneGeo = new THREE.PlaneGeometry(1, 1);
  private readonly hpBarBgMat = new THREE.MeshBasicMaterial({
    color: '#0f172a',
    transparent: true,
    opacity: 0.78,
  });
  private readonly hpBarShieldMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
  });
  private readonly worldHpBarMap = new Map<
    string,
    {
      group: THREE.Group;
      hpBg: THREE.Mesh;
      hpFill: THREE.Mesh;
      hpMat: THREE.MeshBasicMaterial;
      shieldBg: THREE.Mesh;
      shieldFill: THREE.Mesh;
    }
  >();
  // BuildGrid 建築ゴースト＆足元グリッド（再利用・シーン非汚染）
  private readonly buildGhostGroup = new THREE.Group();
  private readonly buildGhostBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  private readonly buildGhostEdgesGeo = new THREE.EdgesGeometry(this.buildGhostBoxGeo);
  private readonly buildGhostFillMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  private readonly buildGhostWireMat = new THREE.LineBasicMaterial({
    color: '#7dd3fc',
    transparent: true,
    opacity: 0.9,
  });
  private readonly buildGhostMesh = new THREE.Mesh(this.buildGhostBoxGeo, this.buildGhostFillMat);
  private readonly buildGhostWire = new THREE.LineSegments(
    this.buildGhostEdgesGeo,
    this.buildGhostWireMat
  );
  private readonly buildGridHelper = new THREE.GridHelper(32, 8, '#38bdf8', '#1e3a5f');
  private buildGridHelperCellSize = 4;
  // SafeZone 半透明ストーム円柱＋発光グラウンドリング（再利用・シーン非汚染）
  private readonly safeZoneGeo = new THREE.CylinderGeometry(1, 1, 1, 48, 1, true);
  private safeZoneTex: THREE.CanvasTexture | null = null;
  private readonly safeZoneMat = new THREE.MeshBasicMaterial({
    color: '#9333ea',
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  private readonly safeZoneMesh = new THREE.Mesh(this.safeZoneGeo, this.safeZoneMat);
  private readonly safeZoneRingGeo = new THREE.RingGeometry(0.985, 1.018, 64);
  private readonly safeZoneRingMat = new THREE.MeshBasicMaterial({
    color: '#d8b4fe',
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  private readonly safeZoneRingMesh = new THREE.Mesh(this.safeZoneRingGeo, this.safeZoneRingMat);
  // BotAI 頭上思考バッジ（状態別 CanvasTexture キャッシュ + 10Hz 間引き更新）
  private readonly botBubbleGroup = new THREE.Group();
  private readonly botBubbleMaterials = new Map<BotAIState, THREE.SpriteMaterial>();
  private readonly botBubbleMap = new Map<string, { sprite: THREE.Sprite; state: BotAIState }>();
  private botBubbleAccum = 0;
  // X線デバッグ表示（速度/重力矢印・Raycast 光線リングバッファ・SpatialHashGrid 枠 — ゼロアロケーション再利用）
  private xrayEnabled = false;
  private static readonly MAX_XRAY_VECTOR_VERTS = 1024;
  private static readonly MAX_XRAY_RAYS = 48;
  private readonly xrayGroup = new THREE.Group();
  private readonly xrayVectorPositions = new Float32Array(ThreeRenderer.MAX_XRAY_VECTOR_VERTS * 3);
  private readonly xrayVectorColors = new Float32Array(ThreeRenderer.MAX_XRAY_VECTOR_VERTS * 3);
  private readonly xrayVectorGeo = new THREE.BufferGeometry();
  private readonly xrayVectorMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    depthTest: false,
  });
  private readonly xrayVectorsLine = new THREE.LineSegments(
    this.xrayVectorGeo,
    this.xrayVectorMat
  );
  private readonly xrayRayPositions = new Float32Array(ThreeRenderer.MAX_XRAY_RAYS * 2 * 3);
  private readonly xrayRayColors = new Float32Array(ThreeRenderer.MAX_XRAY_RAYS * 2 * 3);
  private readonly xrayRayGeo = new THREE.BufferGeometry();
  private readonly xrayRayMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    depthTest: false,
  });
  private readonly xrayRaysLine = new THREE.LineSegments(this.xrayRayGeo, this.xrayRayMat);
  private readonly xrayHitPositions = new Float32Array(ThreeRenderer.MAX_XRAY_RAYS * 3);
  private readonly xrayHitGeo = new THREE.BufferGeometry();
  private readonly xrayHitMat = new THREE.PointsMaterial({
    color: '#4ade80',
    size: 0.32,
    depthTest: false,
  });
  private readonly xrayHitDots = new THREE.Points(this.xrayHitGeo, this.xrayHitMat);
  private readonly xrayGridHelper = new THREE.GridHelper(64, 16, '#22d3ee', '#0e7490');
  private readonly debugRays: Array<{
    ox: number;
    oy: number;
    oz: number;
    ex: number;
    ey: number;
    ez: number;
    hit: boolean;
    ttl: number;
  }> = [];
  private debugRayWriteIdx = 0;
  // splineRoad3d 制御点 3D ドラッグハンドル
  private readonly splineHandleGroup = new THREE.Group();
  private splineHandleMeshes: THREE.Mesh[] = [];
  private activeSplineRoadId: string | null = null;
  private activeSplinePointIndex: number | null = null;
  private readonly splineHandleGeo = new THREE.SphereGeometry(1.15, 16, 12);
  private readonly splineHandleNormalMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0284c7',
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  private readonly splineHandleAntiGravMat = new THREE.MeshStandardMaterial({
    color: '#c084fc',
    emissive: '#7e22ce',
    emissiveIntensity: 1.0,
    roughness: 0.25,
  });
  private readonly splineHandleActiveMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    emissive: '#ea580c',
    emissiveIntensity: 1.2,
    roughness: 0.2,
  });
  private readonly debugBoxEdgesGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
  private readonly debugSphereGeo = new THREE.SphereGeometry(0.5, 12, 8);
  private readonly debugCapsuleGeo = new THREE.CapsuleGeometry(0.5, 1.0, 6, 12);
  private readonly debugSolidMat = new THREE.LineBasicMaterial({ color: '#22c55e' });
  private readonly debugTriggerMat = new THREE.LineBasicMaterial({ color: '#facc15' });
  private readonly debugSphereSolidMat = new THREE.MeshBasicMaterial({
    color: '#22c55e',
    wireframe: true,
  });
  private readonly debugSphereTriggerMat = new THREE.MeshBasicMaterial({
    color: '#facc15',
    wireframe: true,
  });

  // パフォーマンス計測
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;

  private particleMesh: THREE.InstancedMesh | null = null;
  private readonly tempMatrix = new THREE.Matrix4();
  private readonly tempPos = new THREE.Vector3();
  private readonly tempQuat = new THREE.Quaternion();
  private readonly tempScale = new THREE.Vector3();
  private readonly tempColor = new THREE.Color();
  private readonly tempDelta = new THREE.Vector3();

  private cameraMode: CameraMode = '2d';
  private fpsActive = false;
  private fpsYaw = 0;
  private fpsPitch = -0.1;
  /** V キーで切替える肩越し（三人称）視点。FPS 系サンプルで自キャラを表示する */
  private shoulderView = false;
  private shoulderHeroRig: CharacterRig | null = null;
  private shoulderHeroSig = '';
  private shoulderAnimTime = 0;
  private shoulderWeaponHolder: THREE.Group | null = null;
  private shoulderWeaponGroup: THREE.Group | null = null;
  private shoulderWeaponKey = '';
  private appliedPreferShoulder = false;
  private fpsWeaponGroup: THREE.Group | null = null;
  private fpsWeaponKey = '';
  private lastWeaponFireAt = 0;
  private weaponRecoil = 0;
  private gliderMesh: THREE.Group | null = null;
  private readonly shoulderDir = new THREE.Vector3();
  private readonly shoulderRight = new THREE.Vector3();
  private readonly weaponUp = new THREE.Vector3();
  private readonly weaponOffset = new THREE.Vector3();
  private readonly weaponRecoilEuler = new THREE.Euler();
  private readonly weaponRecoilQuat = new THREE.Quaternion();
  private fpsTouchLookId: number | null = null;
  private fpsTouchLastX = 0;
  private fpsTouchLastY = 0;
  private readonly savedPreFpsCamPos = new THREE.Vector3(8, 8, 16);
  private readonly savedPreFpsTarget = new THREE.Vector3(0, 1, 0);
  private hasSavedPreFpsPose = false;
  private transitionProgress = 0; // 0 = 2D, 1 = 3D
  private cameraTarget = new THREE.Vector3(0, 1, 0);
  private prevCameraTarget = new THREE.Vector3(0, 1, 0);
  private readonly effectiveCameraTarget = new THREE.Vector3(0, 1, 0);
  private readonly snappedShadowTarget = new THREE.Vector3();
  private cameraPoseOverride: CameraPose | null = null;

  private shakeIntensity = 0;
  private shakeTimeLeft = 0;
  private shakeDuration = 0;

  private bloomEnabled = true;
  private realisticWater = true;
  private realisticEnvironment = true;
  private waterTime = 0;
  private currentSkyPreset: SkyPreset = 'none';
  private currentBgColor = '#101624';
  private currentFogEnabled = false;
  private currentFogColor = '#101624';
  private currentFogNear = 18;
  private currentFogFar = 65;
  private readonly playerWorldPos = new THREE.Vector3();
  private readonly aimOriginVec = new THREE.Vector3();
  private readonly aimDirVec = new THREE.Vector3();
  private playerHorizontalSpeed = 0;
  private playerVy = 0;
  private playerGrounded = true;
  private playerHeight = 1.8;
  private playerCharacter: CharacterAppearance | undefined;
  private hasPlayerInScene = false;
  private readonly waterEnvState: WaterEnvironmentState = {
    skyPreset: 'none',
    backgroundColor: '#101624',
    fogEnabled: false,
    fogColor: '#101624',
    fogNear: 18,
    fogFar: 65,
    sunDir: LIGHT_FORWARD.clone(),
    sunColor: '#ffffff',
    sunIntensity: 1.6,
    playerPos: new THREE.Vector3(),
    playerSpeed: 0,
    hasPlayer: false,
    shaderLab: {
      debugLayer: 0,
      waveScale: 1.0,
      fresnelScale: 1.0,
    },
  };
  private gizmoMode: GizmoMode = 'translate';
  private translationSnap: number | null = null;
  private isDraggingGizmo = false;

  private pointerDownPos: { x: number; y: number; button: number } | null = null;
  private width = 800;
  private height = 600;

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

  init(container: HTMLElement): void {
    this.width = Math.max(1, container.clientWidth || 800);
    this.height = Math.max(1, container.clientHeight || 600);

    // WebGLRenderer with ACESFilmicToneMapping & PCFSoftShadowMap
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    const isTouchDevice =
      typeof window !== 'undefined' &&
      ((navigator.maxTouchPoints ?? 0) > 0 || window.matchMedia?.('(pointer: coarse)')?.matches === true);
    const pixelRatio = Math.min(window.devicePixelRatio || 1, isTouchDevice ? 1.5 : 2);
    this.renderer.setPixelRatio(pixelRatio);
    // updateStyle=false にし、CSS 100% + absolute で親コンテナ縮小時にキャンバスが突っ張らないようにする
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = isTouchDevice ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.info.autoReset = false;
    this.renderer.domElement.style.position = 'absolute';
    this.renderer.domElement.style.inset = '0';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Scene background & environment
    this.threeScene.background = new THREE.Color('#101624');
    this.setupLightsAndFloor();

    // Voxel 16x16 ピクセルアートマテリアル & ターゲット枠
    this.voxelPack = createVoxelMaterialPack();
    this.surfacePack = new SurfaceTexturePack();
    const edgesGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.01, 1.01, 1.01));
    const edgesMat = new THREE.LineBasicMaterial({ color: '#111111' });
    this.voxelHighlightBox = new THREE.LineSegments(edgesGeo, edgesMat);
    this.voxelHighlightBox.visible = false;
    this.threeScene.add(this.voxelHighlightBox);
    this.colliderDebugGroup.visible = this.debugCollidersVisible;
    this.threeScene.add(this.colliderDebugGroup);
    this.threeScene.add(this.worldHpBarGroup);
    this.buildGhostGroup.add(this.buildGhostMesh, this.buildGhostWire);
    this.buildGhostGroup.visible = false;
    this.buildGridHelper.visible = false;
    const gridMats = Array.isArray(this.buildGridHelper.material)
      ? this.buildGridHelper.material
      : [this.buildGridHelper.material];
    for (const gm of gridMats) {
      gm.transparent = true;
      gm.opacity = 0.35;
    }
    this.threeScene.add(this.buildGhostGroup);
    this.threeScene.add(this.buildGridHelper);
    if (typeof document !== 'undefined' && !this.safeZoneTex) {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const g = c.getContext('2d');
      if (g) {
        const grad = g.createLinearGradient(0, 0, 0, 128);
        grad.addColorStop(0, 'rgba(255,255,255,0.22)');
        grad.addColorStop(0.5, 'rgba(255,255,255,0.72)');
        grad.addColorStop(1, 'rgba(255,255,255,0.95)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 128, 128);
        g.strokeStyle = 'rgba(255,255,255,0.55)';
        g.lineWidth = 4;
        for (let i = -128; i < 256; i += 24) {
          g.beginPath();
          g.moveTo(i, 0);
          g.lineTo(i + 56, 128);
          g.stroke();
        }
        g.fillStyle = 'rgba(255,255,255,0.32)';
        g.fillRect(0, 108, 128, 10);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(24, 3);
      tex.needsUpdate = true;
      this.safeZoneTex = tex;
      this.safeZoneMat.map = tex;
      this.safeZoneMat.needsUpdate = true;
    }
    this.safeZoneMesh.visible = false;
    this.threeScene.add(this.safeZoneMesh);
    this.safeZoneRingMesh.rotation.x = -Math.PI / 2;
    this.safeZoneRingMesh.visible = false;
    this.threeScene.add(this.safeZoneRingMesh);
    this.threeScene.add(this.botBubbleGroup);
    this.xrayVectorGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.xrayVectorPositions, 3)
    );
    this.xrayVectorGeo.setAttribute(
      'color',
      new THREE.BufferAttribute(this.xrayVectorColors, 3)
    );
    this.xrayVectorGeo.setDrawRange(0, 0);
    this.xrayVectorsLine.frustumCulled = false;

    this.xrayRayGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.xrayRayPositions, 3)
    );
    this.xrayRayGeo.setAttribute(
      'color',
      new THREE.BufferAttribute(this.xrayRayColors, 3)
    );
    this.xrayRayGeo.setDrawRange(0, 0);
    this.xrayRaysLine.frustumCulled = false;

    this.xrayHitGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.xrayHitPositions, 3)
    );
    this.xrayHitGeo.setDrawRange(0, 0);
    this.xrayHitDots.frustumCulled = false;

    const xrayGridMats = Array.isArray(this.xrayGridHelper.material)
      ? this.xrayGridHelper.material
      : [this.xrayGridHelper.material];
    for (const gm of xrayGridMats) {
      gm.transparent = true;
      gm.opacity = 0.25;
    }
    this.xrayGroup.add(this.xrayVectorsLine, this.xrayRaysLine, this.xrayHitDots, this.xrayGridHelper);
    this.xrayGroup.visible = false;
    this.threeScene.add(this.xrayGroup);
    this.threeScene.add(this.splineHandleGroup);

    // Cameras
    const aspect = this.width / this.height;
    const { halfW, halfH } = this.computeOrthoHalfExtents(aspect);
    this.orthoCamera = new THREE.OrthographicCamera(
      -halfW,
      halfW,
      halfH,
      -halfH,
      0.1,
      500
    );
    this.orthoCamera.position.set(this.cameraTarget.x, this.cameraTarget.y, 20);
    this.orthoCamera.lookAt(this.cameraTarget);

    this.perspCamera = new THREE.PerspectiveCamera(
      this.computeResponsiveFov(aspect),
      aspect,
      0.1,
      900
    );
    this.perspCamera.position.set(
      this.cameraTarget.x + 8,
      this.cameraTarget.y + 7,
      16
    );
    this.perspCamera.lookAt(this.cameraTarget);
    this.prevCameraTarget.copy(this.cameraTarget);

    this.transitionProgress = this.cameraMode === '3d' ? 1 : 0;
    this.activeCamera = this.cameraMode === '3d' ? this.perspCamera : this.orthoCamera;

    // Post-processing: EffectComposer (MSAA + HDR) -> RenderPass -> UnrealBloomPass -> OutputPass
    const composerTarget = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(this.width * pixelRatio)),
      Math.max(1, Math.floor(this.height * pixelRatio)),
      {
        type: THREE.HalfFloatType,
        samples: 4,
      }
    );
    this.composer = new EffectComposer(this.renderer, composerTarget);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(this.width, this.height);
    this.renderPass = new RenderPass(this.threeScene, this.activeCamera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(this.width, this.height),
      0.38,
      0.35,
      0.96
    );
    this.bloomPass.enabled = this.bloomEnabled;
    const outputPass = new OutputPass();

    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(outputPass);

    // OrbitControls (only enabled in full 3D mode)
    this.orbitControls = new OrbitControls(this.perspCamera, this.renderer.domElement);
    this.orbitControls.enableDamping = true;
    this.orbitControls.dampingFactor = 0.08;
    this.orbitControls.target.copy(this.cameraTarget);
    this.orbitControls.enabled = this.cameraMode === '3d';

    // TransformControls (using getHelper() for Three.js 0.170 compatibility)
    this.transformControls = new TransformControls(
      this.activeCamera,
      this.renderer.domElement
    );
    this.transformControls.setMode(this.gizmoMode);
    this.transformControls.setTranslationSnap(this.translationSnap);
    this.transformControls.setRotationSnap(this.translationSnap ? Math.PI / 12 : null);
    this.transformHelper = this.transformControls.getHelper();
    this.threeScene.add(this.transformHelper);

    this.transformControls.addEventListener('dragging-changed', (event) => {
      const dragging = Boolean((event as unknown as { value: boolean }).value);
      this.isDraggingGizmo = dragging;
      if (this.orbitControls) {
        this.orbitControls.enabled =
          !dragging && this.cameraMode === '3d' && this.transitionProgress >= 1;
      }
      if (dragging) {
        if (this.activeSplineRoadId !== null && this.activeSplinePointIndex !== null) {
          this.onSplinePointDragStart?.(this.activeSplineRoadId);
        } else if (this.attachedEntityId) {
          this.onGizmoDragStart?.(this.attachedEntityId);
        }
      }
    });

    this.transformControls.addEventListener('objectChange', () => {
      if (!this.isDraggingGizmo) {
        return;
      }
      if (this.activeSplineRoadId !== null && this.activeSplinePointIndex !== null) {
        const handleMesh = this.splineHandleMeshes[this.activeSplinePointIndex];
        if (!handleMesh) return;
        this.onSplinePointChange?.({
          entityId: this.activeSplineRoadId,
          pointIndex: this.activeSplinePointIndex,
          x: handleMesh.position.x,
          y: handleMesh.position.y - 0.9,
          z: handleMesh.position.z,
        });
        return;
      }
      if (!this.attachedEntityId) {
        return;
      }
      const rec = this.entityMeshes.get(this.attachedEntityId);
      if (!rec) return;

      const obj = rec.object;
      this.onTransformChange?.({
        entityId: this.attachedEntityId,
        x: obj.position.x,
        y: obj.position.y,
        z: obj.position.z,
        rotationX: obj.rotation.x,
        rotationY: obj.rotation.y,
        rotationZ: obj.rotation.z,
        scaleX: obj.scale.x,
        scaleY: obj.scale.y,
        scaleZ: obj.scale.z,
      });
    });

    // Particle InstancedMesh
    const pGeo = new THREE.SphereGeometry(0.5, 8, 8);
    const pMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.count = 0;
    this.particleMesh.frustumCulled = false;
    this.threeScene.add(this.particleMesh);

    // Raycaster & FPS PointerLock / Touch-look events
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('pointercancel', this.handlePointerCancel);
    this.renderer.domElement.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('mousemove', this.handleFpsMouseMove);
    window.addEventListener('keydown', this.handleShoulderKey);
  }

  private setupLightsAndFloor(): void {
    const ambient = new THREE.AmbientLight('#e0f2fe', 0.72);
    this.threeScene.add(ambient);
    this.ambientLight = ambient;

    const hemi = new THREE.HemisphereLight('#bae6fd', '#86efac', 0.7);
    this.threeScene.add(hemi);
    this.hemiLight = hemi;

    const dirLight = new THREE.DirectionalLight('#fff6d6', 1.92);
    dirLight.position.copy(this.cameraTarget).add(LIGHT_OFFSET);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.bias = -0.0005;
    dirLight.shadow.normalBias = 0.02;
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 90;
    dirLight.shadow.camera.left = -26;
    dirLight.shadow.camera.right = 26;
    dirLight.shadow.camera.top = 26;
    dirLight.shadow.camera.bottom = -26;
    dirLight.target.position.copy(this.cameraTarget);
    this.threeScene.add(dirLight);
    this.threeScene.add(dirLight.target);
    this.dirLight = dirLight;

    // 逆光リムライト（シャドウマップなし・追加ドローコール/シャドウパスなし）
    const rimLight = new THREE.DirectionalLight('#7dd3fc', 0.64);
    rimLight.position.set(this.cameraTarget.x - 14, this.cameraTarget.y + 15, this.cameraTarget.z - 18);
    rimLight.castShadow = false;
    rimLight.target.position.copy(this.cameraTarget);
    this.threeScene.add(rimLight);
    this.threeScene.add(rimLight.target);
    this.rimLight = rimLight;

    // ShadowMaterial の床（カメラ追従で広域ステージでも影切れを防止）
    const shadowFloorGeo = new THREE.PlaneGeometry(120, 120);
    const shadowFloorMat = new THREE.ShadowMaterial({ opacity: 0.28 });
    const shadowFloor = new THREE.Mesh(shadowFloorGeo, shadowFloorMat);
    shadowFloor.rotation.x = -Math.PI / 2;
    shadowFloor.position.set(this.cameraTarget.x, -4.01, this.cameraTarget.z);
    shadowFloor.receiveShadow = true;
    shadowFloor.name = '__shadow_floor__';
    this.threeScene.add(shadowFloor);
    this.shadowFloor = shadowFloor;

    // Subtle editor grid
    const grid = new THREE.GridHelper(60, 60, '#2a3a52', '#1a2538');
    grid.position.y = -4;
    this.threeScene.add(grid);
  }

  private readonly handleContextMenu = (event: MouseEvent): void => {
    if (this.cameraMode === 'fps' && this.fpsActive) {
      event.preventDefault();
    }
  };

  private readonly handleShoulderKey = (event: KeyboardEvent): void => {
    if (event.code !== 'KeyV' || event.repeat) return;
    if (this.cameraMode !== 'fps' || !this.fpsActive) return;
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    this.toggleShoulderView();
  };

  toggleShoulderView(force?: boolean): boolean {
    this.shoulderView = force ?? !this.shoulderView;
    if (this.shoulderHeroRig) this.shoulderHeroRig.root.visible = this.shoulderView;
    return this.shoulderView;
  }

  isShoulderView(): boolean {
    return this.shoulderView;
  }

  private disposeGroupMeshes(group: THREE.Group | null): void {
    if (!group) return;
    group.parent?.remove(group);
    group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        if (Array.isArray(o.material)) {
          o.material.forEach((m) => m.dispose());
        } else {
          o.material.dispose();
        }
      }
    });
  }

  private disposeShoulderHero(): void {
    if (this.shoulderWeaponGroup) {
      this.disposeGroupMeshes(this.shoulderWeaponGroup);
      this.shoulderWeaponGroup = null;
      this.shoulderWeaponKey = '';
    }
    this.shoulderWeaponHolder = null;
    if (this.shoulderHeroRig) {
      disposeCharacterRig(this.shoulderHeroRig);
      this.disposeGroupMeshes(this.shoulderHeroRig.root);
      this.shoulderHeroRig = null;
      this.shoulderHeroSig = '';
    }
  }

  private getWeaponTierColor(tier: number): string {
    if (tier >= 3) return '#facc15';
    if (tier === 2) return '#a855f7';
    return '#22c55e';
  }

  private ensureShoulderHeroRig(appearance?: CharacterAppearance): CharacterRig {
    const resolved = appearance ?? DEFAULT_SHOULDER_HERO_APPEARANCE;
    const sig = getCharacterSignature(resolved);
    if (this.shoulderHeroRig && this.shoulderHeroSig === sig) {
      return this.shoulderHeroRig;
    }
    this.disposeShoulderHero();
    const rig = buildCharacterRig(resolved, 1.9, { castShadow: true, receiveShadow: true });
    // 肩越しTPSで右肩側（+X world = hero local -X）の leftArmPivot に武器ホルダーを装着
    const holder = new THREE.Group();
    holder.position.set(0, -0.53, 0.06);
    holder.rotation.order = 'YXZ';
    // 腕ローカル -Y（前方）← 武器 -Z、腕ローカル +Z（上）← 武器 +Y、腕ローカル -X（右）← 武器 +X
    holder.rotation.set(-Math.PI / 2, Math.PI, 0);
    rig.leftArmPivot.add(holder);
    this.threeScene.add(rig.root);
    this.shoulderHeroRig = rig;
    this.shoulderHeroSig = sig;
    this.shoulderWeaponHolder = holder;
    return rig;
  }

  private mergeStaticGroupByMaterial(group: THREE.Group): THREE.Group {
    const buckets = new Map<THREE.Material, THREE.Mesh[]>();
    for (const child of group.children) {
      if (child instanceof THREE.Mesh && child.children.length === 0 && !Array.isArray(child.material)) {
        const list = buckets.get(child.material);
        if (list) list.push(child);
        else buckets.set(child.material, [child]);
      }
    }
    for (const [mat, meshes] of buckets) {
      if (meshes.length < 2) continue;
      const geos: THREE.BufferGeometry[] = [];
      for (const m of meshes) {
        m.updateMatrix();
        const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        geo.applyMatrix4(m.matrix);
        geos.push(geo);
      }
      const merged = mergeGeometries(geos, false);
      for (const geo of geos) geo.dispose();
      if (!merged) continue;
      for (const m of meshes) {
        group.remove(m);
        m.geometry.dispose();
      }
      const combined = new THREE.Mesh(merged, mat);
      combined.castShadow = false;
      combined.receiveShadow = false;
      group.add(combined);
    }
    return group;
  }

  private buildFpsWeaponModel(slot: number, tier: number, isBuilding: boolean): THREE.Group {
    const g = new THREE.Group();
    const accent = this.getWeaponTierColor(tier);
    const mats = new Map<string, THREE.MeshStandardMaterial>();
    const getMat = (
      color: string,
      roughness: number,
      metalness: number,
      emissive?: string,
      emissiveIntensity = 0
    ): THREE.MeshStandardMaterial => {
      const mFinal = emissive ? Math.min(metalness, 0.25) : metalness;
      const key = `${color}|${roughness}|${mFinal}|${emissive ?? ''}|${emissiveIntensity}`;
      let mat = mats.get(key);
      if (!mat) {
        mat = new THREE.MeshStandardMaterial({
          color,
          roughness,
          metalness: mFinal,
          emissive: emissive ? new THREE.Color(emissive) : undefined,
          emissiveIntensity,
        });
        mats.set(key, mat);
      }
      return mat;
    };
    const mkBox = (
      w: number,
      h: number,
      d: number,
      color: string,
      x: number,
      y: number,
      z: number,
      emissive?: string,
      emissiveIntensity = 0,
      metalness = 0.55,
      roughness = 0.34
    ): THREE.Mesh => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        getMat(color, roughness, metalness, emissive, emissiveIntensity)
      );
      m.position.set(x, y, z);
      m.castShadow = false;
      m.receiveShadow = false;
      g.add(m);
      return m;
    };
    const mkCyl = (
      rt: number,
      rb: number,
      len: number,
      color: string,
      x: number,
      y: number,
      z: number,
      emissive?: string,
      emissiveIntensity = 0
    ): THREE.Mesh => {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(rt, rb, len, 10),
        getMat(color, 0.28, 0.72, emissive, emissiveIntensity)
      );
      m.rotation.x = Math.PI / 2;
      m.position.set(x, y, z);
      m.castShadow = false;
      m.receiveShadow = false;
      g.add(m);
      return m;
    };
    const addHoloSight = (y: number, z: number): void => {
      mkBox(0.056, 0.012, 0.075, '#0f172a', 0, y, z);
      mkBox(0.008, 0.044, 0.055, '#1e293b', -0.026, y + 0.026, z);
      mkBox(0.008, 0.044, 0.055, '#1e293b', 0.026, y + 0.026, z);
      mkBox(0.06, 0.009, 0.055, '#1e293b', 0, y + 0.048, z);
      mkBox(0.01, 0.01, 0.01, accent, 0, y + 0.026, z, accent, 1.4);
    };

    if (isBuilding) {
      mkBox(0.28, 0.2, 0.025, '#0f172a', 0, 0, 0);
      mkBox(0.24, 0.16, 0.03, '#38bdf8', 0, 0, -0.005, '#0ea5e9', 0.85);
      mkBox(0.22, 0.008, 0.036, '#e0f2fe', 0, 0.025, -0.008, '#7dd3fc', 1.1);
      mkBox(0.008, 0.14, 0.036, '#e0f2fe', 0, 0, -0.008, '#7dd3fc', 1.1);
      mkBox(0.06, 0.06, 0.05, '#fef08a', -0.08, -0.08, 0.02, '#facc15', 0.45);
      return this.mergeStaticGroupByMaterial(g);
    }

    if (slot === 2) {
      // Pump Shotgun（円筒バレル・チューブマガジン・ティアーポンプ）
      mkBox(0.11, 0.11, 0.42, '#334155', 0, 0, -0.08);
      mkCyl(0.028, 0.028, 0.48, '#0f172a', 0, 0.038, -0.44);
      mkCyl(0.022, 0.022, 0.36, '#1e293b', 0, -0.016, -0.38);
      mkBox(0.082, 0.065, 0.22, accent, 0, -0.026, -0.34, accent, 0.28);
      mkBox(0.04, 0.016, 0.42, '#475569', 0, 0.064, -0.2);
      mkBox(0.018, 0.022, 0.018, accent, 0, 0.078, -0.62, accent, 1.0);
      mkBox(0.076, 0.15, 0.16, '#1e293b', 0, -0.085, 0.08);
      mkBox(0.068, 0.088, 0.2, '#475569', 0, -0.022, 0.22);
      return this.mergeStaticGroupByMaterial(g);
    }

    if (slot === 3) {
      // Compact SMG（円筒サプレッサーバレル・ホロサイト・延長マグ）
      mkBox(0.084, 0.1, 0.32, '#1e293b', 0, 0, -0.07);
      mkCyl(0.02, 0.022, 0.28, '#0f172a', 0, 0.02, -0.32);
      mkCyl(0.027, 0.027, 0.08, '#334155', 0, 0.02, -0.45);
      mkBox(0.042, 0.19, 0.068, accent, 0, -0.12, -0.13, accent, 0.3);
      mkBox(0.088, 0.022, 0.26, accent, 0, 0.052, -0.07, accent, 0.35);
      addHoloSight(0.066, -0.05);
      mkBox(0.032, 0.042, 0.16, '#475569', 0, 0.01, 0.16);
      return this.mergeStaticGroupByMaterial(g);
    }

    // Slot 1: Assault Rifle / Gold SCAR（円筒バレル・マズル・レール・ホロサイト・チークパッド）
    mkBox(0.09, 0.105, 0.44, '#334155', 0, 0, -0.11);
    mkBox(0.096, 0.028, 0.38, accent, 0, 0.058, -0.12, accent, 0.32);
    // ハンドガードサイドレール
    mkBox(0.016, 0.024, 0.26, '#0f172a', -0.05, 0.01, -0.22);
    mkBox(0.016, 0.024, 0.26, '#0f172a', 0.05, 0.01, -0.22);
    // 円筒バレル＆マズルブレーキ
    mkCyl(0.019, 0.021, 0.4, '#0f172a', 0, 0.018, -0.47);
    mkCyl(0.028, 0.026, 0.065, '#475569', 0, 0.018, -0.66);
    addHoloSight(0.075, -0.06);
    // 傾斜マガジン
    const mag = mkBox(0.048, 0.19, 0.078, '#1e293b', 0, -0.12, -0.17);
    mag.rotation.x = 0.22;
    // ピストルグリップ
    const grip = mkBox(0.048, 0.12, 0.06, '#0f172a', 0, -0.09, 0.05);
    grip.rotation.x = -0.24;
    // ストック＆チークパッド
    mkBox(0.068, 0.088, 0.2, '#475569', 0, -0.018, 0.19);
    mkBox(0.058, 0.032, 0.14, '#1e293b', 0, 0.038, 0.18);
    return this.mergeStaticGroupByMaterial(g);
  }

  private buildGliderMesh(): THREE.Group {
    const g = new THREE.Group();
    const mats = new Map<string, THREE.MeshStandardMaterial>();
    const getMat = (
      color: string,
      roughness: number,
      metalness: number,
      emissive?: string,
      emissiveIntensity = 0
    ): THREE.MeshStandardMaterial => {
      const mFinal = emissive ? 0.2 : metalness;
      const key = `${color}|${roughness}|${mFinal}|${emissive ?? ''}|${emissiveIntensity}`;
      let mat = mats.get(key);
      if (!mat) {
        mat = new THREE.MeshStandardMaterial({
          color,
          roughness,
          metalness: mFinal,
          emissive: emissive ? new THREE.Color(emissive) : undefined,
          emissiveIntensity,
        });
        mats.set(key, mat);
      }
      return mat;
    };
    const mk = (
      w: number,
      h: number,
      d: number,
      color: string,
      x: number,
      y: number,
      z: number,
      rz = 0,
      ry = 0,
      emissive?: string,
      emissiveIntensity = 0
    ): THREE.Mesh => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        getMat(color, 0.36, 0.32, emissive, emissiveIntensity)
      );
      m.position.set(x, y, z);
      m.rotation.set(0, ry, rz);
      m.castShadow = false;
      g.add(m);
      return m;
    };
    // 後退翼デルタキャノピー＋ゴールドリッジ
    mk(3.2, 0.12, 1.38, '#0284c7', 0, 0.92, -0.04);
    mk(0.95, 0.15, 1.48, '#facc15', 0, 0.95, -0.02);
    mk(1.75, 0.1, 1.12, '#38bdf8', -1.88, 0.76, 0.22, 0.24, 0.22);
    mk(1.75, 0.1, 1.12, '#38bdf8', 1.88, 0.76, 0.22, -0.24, -0.22);
    // ウィングレット先端フィン
    mk(0.08, 0.42, 0.82, '#facc15', -2.72, 0.82, 0.42, 0.32, 0.22);
    mk(0.08, 0.42, 0.82, '#facc15', 2.72, 0.82, 0.42, -0.32, -0.22);
    // ツイン発光シアン・ジェットポッド（後端）
    const podMat = getMat('#1e293b', 0.3, 0.65);
    const jetMat = getMat('#67e8f9', 0.2, 0.2, '#22d3ee', 1.5);
    for (const side of [-1, 1] as const) {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.62, 12), podMat);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(side * 0.95, 0.8, 0.62);
      g.add(pod);

      const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.14, 10), jetMat);
      jet.rotation.x = Math.PI / 2;
      jet.position.set(side * 0.95, 0.8, 0.94);
      g.add(jet);
    }
    // 支柱＆グリップクロスバー（y = 0 がヒーローの両手に一致）
    mk(0.075, 0.96, 0.075, '#334155', -0.46, 0.46, 0, -0.1);
    mk(0.075, 0.96, 0.075, '#334155', 0.46, 0.46, 0, 0.1);
    mk(1.24, 0.08, 0.08, '#f8fafc', 0, 0.0, 0);
    return this.mergeStaticGroupByMaterial(g);
  }

  private readonly handleFpsMouseMove = (event: MouseEvent): void => {
    if (
      !this.renderer ||
      this.cameraMode !== 'fps' ||
      !this.fpsActive ||
      document.pointerLockElement !== this.renderer.domElement
    ) {
      return;
    }
    const sensitivity = 0.0022;
    this.fpsYaw -= event.movementX * sensitivity;
    this.fpsPitch = Math.max(
      -Math.PI / 2 + 0.03,
      Math.min(Math.PI / 2 - 0.03, this.fpsPitch - event.movementY * sensitivity)
    );
  };

  private raycastCenterVoxel(maxDist = 6.5): {
    entityId: string;
    position: THREE.Vector3;
    scale: THREE.Vector3;
    normal: THREE.Vector3;
  } | null {
    this.pointerNdc.set(0, 0);
    this.raycaster.setFromCamera(this.pointerNdc, this.perspCamera);
    this.raycaster.far = maxDist;

    const targets: THREE.Object3D[] = [];
    for (const rec of this.entityMeshes.values()) {
      if (rec.object.visible) {
        targets.push(rec.object);
      }
    }
    for (const batch of this.voxelBatches.values()) {
      if (batch.mesh.count > 0) {
        targets.push(batch.mesh);
      }
    }
    for (const batch of this.staticBatches.values()) {
      if (batch.mesh.count > 0) {
        targets.push(batch.mesh);
      }
    }

    const intersects = this.raycaster.intersectObjects(targets, true);
    this.raycaster.far = Infinity;

    for (const hit of intersects) {
      if (hit.distance < 0.35 || hit.distance > maxDist) continue;

      const normal = hit.face
        ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld).round()
        : new THREE.Vector3(0, 1, 0);

      // InstancedMesh ヒット判定（ボクセル・静的プリミティブ共通）
      if (hit.object instanceof THREE.InstancedMesh && hit.instanceId !== undefined) {
        let matchedId: string | undefined;
        for (const batch of this.voxelBatches.values()) {
          if (batch.mesh === hit.object) {
            matchedId = batch.entityIds[hit.instanceId];
            break;
          }
        }
        if (!matchedId) {
          for (const batch of this.staticBatches.values()) {
            if (batch.mesh === hit.object) {
              matchedId = batch.entityIds[hit.instanceId];
              break;
            }
          }
        }
        const b = matchedId ? this.instancedEntityBounds.get(matchedId) : undefined;
        if (matchedId && b) {
          return {
            entityId: matchedId,
            position: new THREE.Vector3(b.x, b.y, b.z),
            scale: new THREE.Vector3(b.sx, b.sy, b.sz),
            normal,
          };
        }
        continue;
      }

      const entityId = this.findEntityIdInAncestors(hit.object);
      if (!entityId) continue;
      const rec = this.entityMeshes.get(entityId);
      if (!rec) continue;

      return {
        entityId,
        position: rec.object.position.clone(),
        scale: rec.object.scale.clone(),
        normal,
      };
    }
    return null;
  }

  performVoxelAction(action: 'break' | 'place'): boolean {
    if (!this.renderer || this.cameraMode !== 'fps' || !this.fpsActive) {
      return false;
    }
    const hit = this.raycastCenterVoxel(6.5);
    if (!hit) {
      return false;
    }
    this.onVoxelAction?.({
      action,
      entityId: hit.entityId,
      normalX: hit.normal.x,
      normalY: hit.normal.y,
      normalZ: hit.normal.z,
    });
    return true;
  }

  private readonly handlePointerDown = (event: PointerEvent): void => {
    // FPS プレイモード時は PointerLock 要求またはブロック破壊/設置（タッチ時はドラッグ視点回転）を実行
    if (this.cameraMode === 'fps' && this.fpsActive && this.renderer) {
      if (event.pointerType === 'touch') {
        if (this.fpsTouchLookId === null) {
          this.fpsTouchLookId = event.pointerId;
          this.fpsTouchLastX = event.clientX;
          this.fpsTouchLastY = event.clientY;
        }
        return;
      }
      if (document.pointerLockElement !== this.renderer.domElement) {
        if (event.button === 0) {
          this.renderer.domElement.requestPointerLock?.();
        }
        return;
      }
      if (event.button === 0 || event.button === 2) {
        this.performVoxelAction(event.button === 0 ? 'break' : 'place');
      }
      return;
    }

    if (event.button !== 0) return;
    this.pointerDownPos = { x: event.clientX, y: event.clientY, button: event.button };
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (
      this.cameraMode !== 'fps' ||
      !this.fpsActive ||
      event.pointerType !== 'touch' ||
      this.fpsTouchLookId !== event.pointerId
    ) {
      return;
    }
    const dx = event.clientX - this.fpsTouchLastX;
    const dy = event.clientY - this.fpsTouchLastY;
    this.fpsTouchLastX = event.clientX;
    this.fpsTouchLastY = event.clientY;
    const sensitivity = 0.0055;
    this.fpsYaw -= dx * sensitivity;
    this.fpsPitch = Math.max(
      -Math.PI / 2 + 0.03,
      Math.min(Math.PI / 2 - 0.03, this.fpsPitch - dy * sensitivity)
    );
  };

  private readonly handlePointerCancel = (event: PointerEvent): void => {
    if (this.fpsTouchLookId === event.pointerId) {
      this.fpsTouchLookId = null;
    }
    this.pointerDownPos = null;
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    if (this.fpsTouchLookId === event.pointerId) {
      this.fpsTouchLookId = null;
    }
    if (!this.pointerDownPos || event.button !== 0 || !this.renderer) {
      this.pointerDownPos = null;
      return;
    }

    const dx = event.clientX - this.pointerDownPos.x;
    const dy = event.clientY - this.pointerDownPos.y;
    this.pointerDownPos = null;

    // 5px 未満の左クリックのみ判定（OrbitControls 回転との誤爆防止）
    if (Math.hypot(dx, dy) >= CLICK_THRESHOLD_PX || this.isDraggingGizmo) {
      return;
    }

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.activeCamera);

    // splineRoad3d 制御点ハンドルを最優先で判定
    if (this.splineHandleGroup.visible && this.splineHandleMeshes.length > 0) {
      const handleHits = this.raycaster.intersectObjects(this.splineHandleMeshes, false);
      if (handleHits.length > 0) {
        const hitObj = handleHits[0].object;
        const pointIndex = hitObj.userData?.splinePointIndex;
        const roadId = hitObj.userData?.splineRoadId;
        if (typeof pointIndex === 'number' && typeof roadId === 'string') {
          this.activeSplineRoadId = roadId;
          this.activeSplinePointIndex = pointIndex;
          this.attachedEntityId = null;
          this.transformControls?.setMode('translate');
          this.transformControls?.attach(hitObj);
          this.refreshSplineHandleMaterials();
          return;
        }
      }
    }

    const targets: THREE.Object3D[] = [];
    for (const rec of this.entityMeshes.values()) {
      targets.push(rec.object);
    }
    for (const batch of this.voxelBatches.values()) {
      if (batch.mesh.count > 0) {
        targets.push(batch.mesh);
      }
    }
    for (const batch of this.staticBatches.values()) {
      if (batch.mesh.count > 0) {
        targets.push(batch.mesh);
      }
    }

    const intersects = this.raycaster.intersectObjects(targets, true);
    let hitEntityId: string | null = null;
    let hitPoint: ViewportClickPoint | null = null;
    for (const hit of intersects) {
      if (hit.object instanceof THREE.InstancedMesh && hit.instanceId !== undefined) {
        for (const batch of this.voxelBatches.values()) {
          if (batch.mesh === hit.object) {
            hitEntityId = batch.entityIds[hit.instanceId] ?? null;
            break;
          }
        }
        if (!hitEntityId) {
          for (const batch of this.staticBatches.values()) {
            if (batch.mesh === hit.object) {
              hitEntityId = batch.entityIds[hit.instanceId] ?? null;
              break;
            }
          }
        }
        if (hitEntityId) {
          hitPoint = { x: hit.point.x, y: hit.point.y, z: hit.point.z };
          break;
        }
        continue;
      }
      const entityId = this.findEntityIdInAncestors(hit.object);
      if (entityId) {
        hitEntityId = entityId;
        hitPoint = { x: hit.point.x, y: hit.point.y, z: hit.point.z };
        break;
      }
    }

    if (!hitPoint) {
      const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const planeHit = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(groundPlane, planeHit)) {
        hitPoint = { x: planeHit.x, y: planeHit.y, z: planeHit.z };
      }
    }

    this.onEntityClick?.(hitEntityId, event.shiftKey, hitPoint);
  };

  private findEntityIdInAncestors(object: THREE.Object3D | null): string | null {
    let current: THREE.Object3D | null = object;
    while (current) {
      const entityId = current.userData?.entityId;
      if (typeof entityId === 'string' && entityId.length > 0) {
        return entityId;
      }
      current = current.parent;
    }
    return null;
  }

  /**
   * 狭い画面でも左右が見切れないよう、最低横幅 MIN_HALF_VISIBLE_WIDTH を保証する。
   */
  private computeOrthoHalfExtents(aspect: number): { halfW: number; halfH: number } {
    const safeAspect = Math.max(0.2, aspect);
    let halfH = HALF_VISIBLE_HEIGHT;
    let halfW = halfH * safeAspect;
    if (halfW < MIN_HALF_VISIBLE_WIDTH) {
      halfW = MIN_HALF_VISIBLE_WIDTH;
      halfH = halfW / safeAspect;
    }
    return { halfW, halfH };
  }

  /**
   * 狭い画面（横幅縮小時）でも 3D 空間全体が見渡せるよう垂直 FOV を自動補正する。
   */
  private computeResponsiveFov(aspect: number): number {
    const safeAspect = Math.max(0.35, aspect);
    if (safeAspect >= BASE_ASPECT_3D) {
      return MAX_FOV_DEG;
    }
    const baseRad = THREE.MathUtils.degToRad(MAX_FOV_DEG);
    const tanHalfH = Math.tan(baseRad / 2) * (BASE_ASPECT_3D / safeAspect);
    const compensatedDeg = THREE.MathUtils.radToDeg(2 * Math.atan(tanHalfH));
    return Math.min(82, Math.max(MAX_FOV_DEG, compensatedDeg));
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    const aspect = this.width / this.height;

    if (this.orthoCamera) {
      const { halfW, halfH } = this.computeOrthoHalfExtents(aspect);
      this.orthoCamera.left = -halfW;
      this.orthoCamera.right = halfW;
      this.orthoCamera.top = halfH;
      this.orthoCamera.bottom = -halfH;
      this.orthoCamera.updateProjectionMatrix();
    }

    if (this.perspCamera) {
      this.perspCamera.aspect = aspect;
      if (this.transitionProgress >= 1) {
        this.perspCamera.fov = this.computeResponsiveFov(aspect);
      }
      this.perspCamera.updateProjectionMatrix();
    }

    this.renderer?.setSize(this.width, this.height, false);
    this.composer?.setSize(this.width, this.height);
    this.bloomPass?.setSize(this.width, this.height);
  }

  setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    if (mode !== '3d' && this.orbitControls) {
      this.orbitControls.enabled = false;
    }
    if (mode !== 'fps' && this.renderer && document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    if (mode !== 'fps' && this.voxelHighlightBox) {
      this.voxelHighlightBox.visible = false;
    }
  }

  getCameraMode(): CameraMode {
    return this.cameraMode;
  }

  getCameraYaw(): number {
    return this.fpsYaw;
  }

  getCameraAimRay(): { origin: { x: number; y: number; z: number }; direction: { x: number; y: number; z: number } } | null {
    const cam = this.cameraMode === '2d' ? this.orthoCamera : this.perspCamera;
    if (!cam) return null;
    cam.getWorldPosition(this.aimOriginVec);
    cam.getWorldDirection(this.aimDirVec);
    return {
      origin: {
        x: this.aimOriginVec.x,
        y: this.aimOriginVec.y,
        z: this.aimOriginVec.z,
      },
      direction: {
        x: this.aimDirVec.x,
        y: this.aimDirVec.y,
        z: this.aimDirVec.z,
      },
    };
  }

  setFpsActive(active: boolean): void {
    if (active && !this.fpsActive) {
      if (this.perspCamera && this.orbitControls) {
        this.savedPreFpsCamPos.copy(this.perspCamera.position);
        this.savedPreFpsTarget.copy(
          this.cameraMode === '3d' ? this.orbitControls.target : this.cameraTarget
        );
        this.hasSavedPreFpsPose = true;
      }
      this.fpsYaw = 0;
      this.fpsPitch = -0.08;
    }

    const wasActive = this.fpsActive;
    this.fpsActive = active;

    if (!active) {
      if (this.renderer && document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
      this.appliedPreferShoulder = false;
      this.shoulderView = false;
      this.lastWeaponFireAt = 0;
      this.weaponRecoil = 0;
      if (this.shoulderHeroRig) this.shoulderHeroRig.root.visible = false;
      if (this.fpsWeaponGroup) this.fpsWeaponGroup.visible = false;
      if (this.gliderMesh) this.gliderMesh.visible = false;
      if (this.voxelHighlightBox) {
        this.voxelHighlightBox.visible = false;
      }
      if (wasActive && this.hasSavedPreFpsPose && this.perspCamera && this.orbitControls) {
        const aspect = this.width / Math.max(1, this.height);
        this.perspCamera.position.copy(this.savedPreFpsCamPos);
        this.perspCamera.rotation.order = 'XYZ';
        this.perspCamera.fov = this.computeResponsiveFov(aspect);
        this.perspCamera.far = 500;
        this.perspCamera.updateProjectionMatrix();
        this.orbitControls.target.copy(this.savedPreFpsTarget);
        this.cameraTarget.copy(this.savedPreFpsTarget);
        this.prevCameraTarget.copy(this.savedPreFpsTarget);
        this.orbitControls.update();
        this.hasSavedPreFpsPose = false;
      }
    }
  }

  setCameraTarget(x: number, y: number, z = 0): void {
    this.cameraTarget.set(x, y, z);
  }

  setCameraPose(pose: CameraPose | null): void {
    this.cameraPoseOverride = pose ? { ...pose } : null;
    if (!pose && this.perspCamera) {
      const aspect = this.width / Math.max(1, this.height);
      this.perspCamera.up.set(0, 1, 0);
      this.perspCamera.fov = this.computeResponsiveFov(aspect);
      this.perspCamera.far = 500;
      this.perspCamera.updateProjectionMatrix();
    }
  }

  shakeCamera(intensity: number, duration = 0.22): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDuration = Math.max(0.01, duration);
    this.shakeTimeLeft = Math.max(this.shakeTimeLeft, duration);
  }

  setBloomEnabled(enabled: boolean): void {
    this.bloomEnabled = enabled;
    if (this.bloomPass) {
      this.bloomPass.enabled = enabled;
    }
  }

  isBloomEnabled(): boolean {
    return this.bloomEnabled;
  }

  setRealisticWater(enabled: boolean): void {
    this.realisticWater = enabled;
  }

  isRealisticWater(): boolean {
    return this.realisticWater;
  }

  setRealisticEnvironment(enabled: boolean): void {
    if (this.realisticEnvironment === enabled) return;
    this.realisticEnvironment = enabled;
    // 次フレームで空ドーム・IBL・地面質感を再同期する
    this.lastEnvKey = '';
    this.lastIblKey = '';
  }

  isRealisticEnvironment(): boolean {
    return this.realisticEnvironment;
  }

  setDebugCollidersVisible(visible: boolean): void {
    this.debugCollidersVisible = visible;
    this.colliderDebugGroup.visible = visible;
  }

  isDebugCollidersVisible(): boolean {
    return this.debugCollidersVisible;
  }

  setWaterShaderLab(params: Partial<WaterShaderLabParams>): void {
    this.waterEnvState.shaderLab = {
      debugLayer: params.debugLayer ?? this.waterEnvState.shaderLab?.debugLayer ?? 0,
      waveScale: params.waveScale ?? this.waterEnvState.shaderLab?.waveScale ?? 1.0,
      fresnelScale: params.fresnelScale ?? this.waterEnvState.shaderLab?.fresnelScale ?? 1.0,
    };
  }

  setSkyShaderLab(params: Partial<SkyShaderLabParams>): void {
    this.skyShaderLab = {
      debugLayer: params.debugLayer ?? this.skyShaderLab.debugLayer,
      cloudScale: params.cloudScale ?? this.skyShaderLab.cloudScale,
      sunGlowScale: params.sunGlowScale ?? this.skyShaderLab.sunGlowScale,
    };
  }

  setXRayEnabled(enabled: boolean): void {
    this.xrayEnabled = enabled;
    this.xrayGroup.visible = enabled;
    if (!enabled) {
      this.debugRays.length = 0;
      this.debugRayWriteIdx = 0;
      this.xrayVectorGeo.setDrawRange(0, 0);
      this.xrayRayGeo.setDrawRange(0, 0);
      this.xrayHitGeo.setDrawRange(0, 0);
    }
  }

  isXRayEnabled(): boolean {
    return this.xrayEnabled;
  }

  recordDebugRay(
    originX: number,
    originY: number,
    originZ: number,
    endX: number,
    endY: number,
    endZ: number,
    hit: boolean
  ): void {
    if (!this.xrayEnabled) return;
    const slot = {
      ox: originX,
      oy: originY,
      oz: originZ,
      ex: endX,
      ey: endY,
      ez: endZ,
      hit,
      ttl: 0.45,
    };
    if (this.debugRays.length < ThreeRenderer.MAX_XRAY_RAYS) {
      this.debugRays.push(slot);
    } else {
      this.debugRays[this.debugRayWriteIdx] = slot;
      this.debugRayWriteIdx = (this.debugRayWriteIdx + 1) % ThreeRenderer.MAX_XRAY_RAYS;
    }
  }

  getRenderStats(): RenderStats {
    return {
      fps: this.currentFps,
      drawCalls: this.renderer?.info.render.calls ?? 0,
      triangles: this.renderer?.info.render.triangles ?? 0,
      geometries: this.renderer?.info.memory.geometries ?? 0,
    };
  }

  captureViewport(mimeType = 'image/jpeg', cameraPose?: CameraPose): string | null {
    if (!this.renderer) return null;
    const useOverridePose = Boolean(cameraPose && this.perspCamera);
    const prevPos = useOverridePose ? this.perspCamera.position.clone() : null;
    const prevUp = useOverridePose ? this.perspCamera.up.clone() : null;
    const prevQuat = useOverridePose ? this.perspCamera.quaternion.clone() : null;
    const prevFov = useOverridePose ? this.perspCamera.fov : 0;
    const prevFar = useOverridePose ? this.perspCamera.far : 0;
    const prevRenderPassCamera = useOverridePose && this.renderPass ? this.renderPass.camera : null;
    const prevSkyPos =
      useOverridePose && this.skyDomeAssets ? this.skyDomeAssets.mesh.position.clone() : null;
    const prevHighlightVisible =
      useOverridePose && this.voxelHighlightBox ? this.voxelHighlightBox.visible : false;
    const prevGizmoVisible =
      useOverridePose && this.transformHelper ? this.transformHelper.visible : false;

    try {
      let renderCam: THREE.Camera = this.activeCamera;
      if (useOverridePose && cameraPose) {
        this.perspCamera.up.set(cameraPose.upX ?? 0, cameraPose.upY ?? 1, cameraPose.upZ ?? 0);
        this.perspCamera.position.set(cameraPose.x, cameraPose.y, cameraPose.z);
        if (cameraPose.fov !== undefined && Number.isFinite(cameraPose.fov)) {
          this.perspCamera.fov = Math.max(10, Math.min(120, cameraPose.fov));
        }
        this.perspCamera.far = Math.max(this.perspCamera.far, 650);
        this.perspCamera.updateProjectionMatrix();
        this.perspCamera.lookAt(cameraPose.lookAtX, cameraPose.lookAtY, cameraPose.lookAtZ);
        this.perspCamera.updateMatrixWorld(true);
        renderCam = this.perspCamera;
        if (this.renderPass) {
          this.renderPass.camera = this.perspCamera;
        }
        if (this.skyDomeAssets) {
          this.skyDomeAssets.mesh.position.copy(this.perspCamera.position);
        }
        if (this.voxelHighlightBox) {
          this.voxelHighlightBox.visible = false;
        }
        if (this.transformHelper) {
          this.transformHelper.visible = false;
        }
      }

      this.renderer.info.reset();
      if (this.bloomEnabled && this.composer) {
        this.composer.render();
      } else {
        this.renderer.render(this.threeScene, renderCam);
      }
      const src = this.renderer.domElement;
      const maxWidth = 960;
      if (src.width > maxWidth && typeof document !== 'undefined') {
        const scale = maxWidth / src.width;
        const off = document.createElement('canvas');
        off.width = Math.round(src.width * scale);
        off.height = Math.round(src.height * scale);
        const ctx2d = off.getContext('2d');
        if (ctx2d) {
          ctx2d.drawImage(src, 0, 0, off.width, off.height);
          return off.toDataURL(mimeType, mimeType === 'image/jpeg' ? 0.82 : undefined);
        }
      }
      return src.toDataURL(mimeType, mimeType === 'image/jpeg' ? 0.82 : undefined);
    } catch {
      return null;
    } finally {
      if (useOverridePose && prevPos && prevUp && prevQuat) {
        this.perspCamera.position.copy(prevPos);
        this.perspCamera.up.copy(prevUp);
        this.perspCamera.quaternion.copy(prevQuat);
        this.perspCamera.fov = prevFov;
        this.perspCamera.far = prevFar;
        this.perspCamera.updateProjectionMatrix();
        this.perspCamera.updateMatrixWorld(true);
        if (this.renderPass && prevRenderPassCamera) {
          this.renderPass.camera = prevRenderPassCamera;
        }
        if (this.skyDomeAssets && prevSkyPos) {
          this.skyDomeAssets.mesh.position.copy(prevSkyPos);
        }
        if (this.voxelHighlightBox) {
          this.voxelHighlightBox.visible = prevHighlightVisible;
        }
        if (this.transformHelper) {
          this.transformHelper.visible = prevGizmoVisible;
        }
      }
    }
  }

  focusOnEntity(entityId: string): void {
    let targetPos: THREE.Vector3 | null = null;
    const size = new THREE.Vector3(2, 2, 2);

    const rec = this.entityMeshes.get(entityId);
    if (rec) {
      rec.object.updateWorldMatrix(true, true);
      const box = new THREE.Box3().setFromObject(rec.object);
      const center = box.getCenter(new THREE.Vector3());
      const bsize = box.getSize(new THREE.Vector3());
      if (
        box.isEmpty() ||
        !Number.isFinite(center.x + center.y + center.z) ||
        !Number.isFinite(bsize.x + bsize.y + bsize.z)
      ) {
        targetPos = rec.object.position.clone();
      } else {
        targetPos = center;
        size.copy(bsize);
      }
    } else {
      const b = this.instancedEntityBounds.get(entityId);
      if (b) {
        targetPos = new THREE.Vector3(b.x, b.y, b.z);
        size.set(b.sx, b.sy, b.sz);
      }
    }

    if (!targetPos) return;
    this.cameraTarget.copy(targetPos);
    this.prevCameraTarget.copy(targetPos);
    this.effectiveCameraTarget.copy(targetPos);

    if (this.orbitControls && this.perspCamera) {
      const res = computeFocusCameraPosition({
        target: targetPos,
        size,
        currentCamPos: this.perspCamera.position,
        fovDeg: this.perspCamera.fov,
      });
      this.orbitControls.target.copy(targetPos);
      this.perspCamera.position.set(res.x, res.y, res.z);
      const neededFar = Math.max(900, res.distance * 4);
      if (this.perspCamera.far < neededFar) {
        this.perspCamera.far = neededFar;
        this.perspCamera.updateProjectionMatrix();
      }
      this.orbitControls.update();
    }
    if (this.orthoCamera && this.cameraMode === '2d') {
      this.orthoCamera.position.set(targetPos.x, targetPos.y, 20);
      this.orthoCamera.lookAt(targetPos);
    }
  }

  setGizmoMode(mode: GizmoMode): void {
    this.gizmoMode = mode;
    this.transformControls?.setMode(mode);
  }

  getGizmoMode(): GizmoMode {
    return this.gizmoMode;
  }

  setSnap(translationSnap: number | null): void {
    this.translationSnap = translationSnap && translationSnap > 0 ? translationSnap : null;
    this.transformControls?.setTranslationSnap(this.translationSnap);
    this.transformControls?.setRotationSnap(this.translationSnap ? Math.PI / 12 : null);
  }

  getSnap(): number | null {
    return this.translationSnap;
  }

  attachGizmo(entityId: string | null): void {
    this.activeSplineRoadId = null;
    this.activeSplinePointIndex = null;
    this.attachedEntityId = entityId;
    if (!this.transformControls) return;

    if (!entityId) {
      this.transformControls.detach();
      return;
    }
    const rec = this.entityMeshes.get(entityId);
    if (rec) {
      this.transformControls.attach(rec.object);
    } else {
      this.transformControls.detach();
    }
  }

  setSelectedEntityId(entityId: string | null): void {
    this.selectedEntityId = entityId;
    this.selectedEntityIds.clear();
    if (entityId) {
      this.selectedEntityIds.add(entityId);
    }
    this.updateSelectionHelpers();
  }

  setSelectedEntityIds(entityIds: readonly string[]): void {
    this.selectedEntityIds = new Set(entityIds);
    this.selectedEntityId = entityIds[0] ?? null;
    this.updateSelectionHelpers();
  }

  private updateSelectionHelpers(): void {
    for (const box of this.selectionBoxes) {
      this.threeScene.remove(box);
      box.dispose();
    }
    this.selectionBoxes = [];

    for (const id of this.selectedEntityIds) {
      const rec = this.entityMeshes.get(id);
      if (!rec) continue;
      const color = id === this.selectedEntityId ? '#38bdf8' : '#a855f7';
      const box = new THREE.BoxHelper(rec.object, color);
      this.threeScene.add(box);
      this.selectionBoxes.push(box);
    }
  }

  private getSharedGeometry(
    type: Entity['renderable']['type'],
    width: number,
    height: number,
    depth: number,
    roundness?: number
  ): THREE.BufferGeometry {
    const kw = width.toFixed(3);
    const kh = height.toFixed(3);
    const kd = depth.toFixed(3);
    const rKey = roundness === undefined ? 'auto' : roundness.toFixed(3);
    const key = `${type}:${kw}:${kh}:${kd}:${rKey}`;

    const cached = this.geometryCache.get(key);
    if (cached) {
      return cached;
    }

    const geometry = createPrimitiveGeometry(type, width, height, depth, roundness);
    this.geometryCache.set(key, geometry);
    return geometry;
  }

  private computeEffectiveCameraTarget(interpolation?: RenderInterpolation): THREE.Vector3 {
    const prev = interpolation?.prevCameraTarget;
    if (prev) {
      const dx = this.cameraTarget.x - prev.x;
      const dy = this.cameraTarget.y - prev.y;
      const dz = this.cameraTarget.z - prev.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > 1e-8 && d2 < 64) {
        const a = interpolation.alpha;
        this.effectiveCameraTarget.set(
          prev.x + dx * a,
          prev.y + dy * a,
          prev.z + dz * a
        );
        return this.effectiveCameraTarget;
      }
    }
    return this.effectiveCameraTarget.copy(this.cameraTarget);
  }

  private syncShadowTracking(target: THREE.Vector3): void {
    if (this.dirLight) {
      const cam = this.dirLight.shadow.camera;
      const worldWidth = cam.right - cam.left;
      const texelSize = worldWidth / Math.max(1, this.dirLight.shadow.mapSize.width);
      const u = Math.floor(target.dot(LIGHT_RIGHT) / texelSize) * texelSize;
      const v = Math.floor(target.dot(LIGHT_UP) / texelSize) * texelSize;
      const w = target.dot(LIGHT_FORWARD);

      this.snappedShadowTarget
        .set(0, 0, 0)
        .addScaledVector(LIGHT_RIGHT, u)
        .addScaledVector(LIGHT_UP, v)
        .addScaledVector(LIGHT_FORWARD, w);

      this.dirLight.position.copy(this.snappedShadowTarget).add(LIGHT_OFFSET);
      this.dirLight.target.position.copy(this.snappedShadowTarget);
      this.dirLight.target.updateMatrixWorld();
    }
    if (this.rimLight) {
      const sunDir = getSkySunDirection(this.currentSkyPreset);
      this.rimLight.position.set(
        target.x - sunDir.x * 22,
        target.y + 12,
        target.z - sunDir.z * 22
      );
      this.rimLight.target.position.copy(target);
      this.rimLight.target.updateMatrixWorld();
    }
    if (this.shadowFloor) {
      this.shadowFloor.position.set(target.x, -4.01, target.z);
    }
    if (this.skyDomeAssets) {
      this.skyDomeAssets.mesh.position.copy(target);
    }
  }

  private syncCamera(scene: Scene, dt: number, interpolation?: RenderInterpolation): THREE.Vector3 {
    if (this.cameraPoseOverride) {
      const p = this.cameraPoseOverride;
      const prev = interpolation?.prevCameraPose;
      let px = p.x;
      let py = p.y;
      let pz = p.z;
      let lx = p.lookAtX;
      let ly = p.lookAtY;
      let lz = p.lookAtZ;
      let upX = p.upX ?? 0;
      let upY = p.upY ?? 1;
      let upZ = p.upZ ?? 0;
      let fov = p.fov;

      if (prev && interpolation) {
        const pdx = p.x - prev.x;
        const pdy = p.y - prev.y;
        const pdz = p.z - prev.z;
        const ldx = p.lookAtX - prev.lookAtX;
        const ldy = p.lookAtY - prev.lookAtY;
        const ldz = p.lookAtZ - prev.lookAtZ;
        if (pdx * pdx + pdy * pdy + pdz * pdz < 64 && ldx * ldx + ldy * ldy + ldz * ldz < 64) {
          const a = interpolation.alpha;
          px = prev.x + pdx * a;
          py = prev.y + pdy * a;
          pz = prev.z + pdz * a;
          lx = prev.lookAtX + ldx * a;
          ly = prev.lookAtY + ldy * a;
          lz = prev.lookAtZ + ldz * a;
          const prevUpX = prev.upX ?? 0;
          const prevUpY = prev.upY ?? 1;
          const prevUpZ = prev.upZ ?? 0;
          upX = prevUpX + (upX - prevUpX) * a;
          upY = prevUpY + (upY - prevUpY) * a;
          upZ = prevUpZ + (upZ - prevUpZ) * a;
          if (p.fov !== undefined && prev.fov !== undefined) {
            fov = prev.fov + (p.fov - prev.fov) * a;
          }
        }
      }

      this.transitionProgress = 1;
      if (this.orbitControls) {
        this.orbitControls.enabled = false;
      }
      if (this.voxelHighlightBox) {
        this.voxelHighlightBox.visible = false;
      }

      this.perspCamera.up.set(upX, upY, upZ);
      this.perspCamera.position.set(px, py, pz);
      if (fov !== undefined) {
        this.perspCamera.fov = fov;
        this.perspCamera.far = 650;
        this.perspCamera.updateProjectionMatrix();
      }
      this.perspCamera.lookAt(lx, ly, lz);

      if (this.activeCamera !== this.perspCamera) {
        this.activeCamera = this.perspCamera;
        if (this.renderPass) this.renderPass.camera = this.activeCamera;
        if (this.transformControls) this.transformControls.camera = this.activeCamera;
      }

      this.cameraTarget.set(lx, ly, lz);
      this.prevCameraTarget.copy(this.cameraTarget);
      this.syncShadowTracking(this.cameraTarget);
      return this.computeShakeOffset(dt);
    }

    // FPS 一人称プレイモード（Play中かつ cameraMode === 'fps'）
    if (this.cameraMode === 'fps' && this.fpsActive) {
      const target = this.computeEffectiveCameraTarget(interpolation);
      this.transitionProgress = 1;
      this.prevCameraTarget.copy(target);
      if (this.orbitControls) {
        this.orbitControls.enabled = false;
      }

      const aspect = this.width / Math.max(1, this.height);
      this.perspCamera.fov = Math.max(70, this.computeResponsiveFov(aspect));
      this.perspCamera.far = 220;
      this.perspCamera.updateProjectionMatrix();

      this.perspCamera.rotation.order = 'YXZ';
      this.perspCamera.position.copy(target);
      this.perspCamera.rotation.set(this.fpsPitch, this.fpsYaw, 0);

      if (!this.appliedPreferShoulder) {
        this.appliedPreferShoulder = true;
        this.shoulderView = scene.getVariable('prefer_shoulder_view') === true;
      }
      const busPhase = String(scene.getVariable('bus_phase') ?? '');
      const weaponSlot = Number(scene.getVariable('weapon_slot') ?? 0);
      const weaponTier = Number(scene.getVariable('weapon_tier') ?? 1);
      const buildModeRaw = String(scene.getVariable('build_mode') ?? 'combat');
      const isBuilding =
        buildModeRaw === 'wall' || buildModeRaw === 'floor' || buildModeRaw === 'ramp';
      const firedAt = Number(scene.getVariable('weapon_fired_at') ?? 0);
      if (firedAt > this.lastWeaponFireAt) {
        this.lastWeaponFireAt = firedAt;
        this.weaponRecoil = 1;
      } else {
        this.weaponRecoil = Math.max(0, this.weaponRecoil - dt * 9);
      }
      const isAirborneBus = busPhase === 'riding' || busPhase === 'gliding';

      if (this.shoulderView) {
        // 肩越し視点: 視線の後方・右上にカメラを引き、自キャラと装備を表示
        this.perspCamera.getWorldDirection(this.shoulderDir);
        this.shoulderRight.set(Math.cos(this.fpsYaw), 0, -Math.sin(this.fpsYaw));
        const backDist = isAirborneBus ? -4.8 : -3.35;
        const rightDist = isAirborneBus ? 0.5 : 0.82;
        const upOffset = isAirborneBus ? 0.95 : 0.34;
        this.perspCamera.position
          .addScaledVector(this.shoulderDir, backDist)
          .addScaledVector(this.shoulderRight, rightDist);
        this.perspCamera.position.y += upOffset;
        const rig = this.ensureShoulderHeroRig(this.playerCharacter);
        rig.root.visible = true;
        const heroHeight = 1.9;
        const footY = target.y - this.playerHeight * 0.85;
        rig.root.position.set(target.x, footY + heroHeight * 0.5, target.z);
        // CharacterRig の正面は +Z。カメラの fpsYaw = 0 は -Z を向くため +Math.PI で進行方向に揃える
        rig.root.rotation.y = this.fpsYaw + Math.PI;
        this.shoulderAnimTime += dt;
        const actionPose: CharacterActionPose =
          busPhase === 'gliding'
            ? { upperBody: 'glide' }
            : weaponSlot >= 1 && !isAirborneBus
              ? { upperBody: 'aim', aimPitch: this.fpsPitch, recoil: this.weaponRecoil }
              : { upperBody: 'none' };
        animateCharacterRig(
          rig,
          this.shoulderAnimTime,
          isAirborneBus ? 0 : this.playerHorizontalSpeed,
          isAirborneBus ? 0 : this.playerVy,
          busPhase === 'riding' ? true : this.playerGrounded,
          'auto',
          actionPose
        );
        if (weaponSlot >= 1 && !isAirborneBus && this.shoulderWeaponHolder) {
          const key = `${isBuilding ? 'build' : weaponSlot}:${weaponTier}`;
          if (!this.shoulderWeaponGroup || this.shoulderWeaponKey !== key) {
            this.disposeGroupMeshes(this.shoulderWeaponGroup);
            const weapon = this.buildFpsWeaponModel(weaponSlot, weaponTier, isBuilding);
            weapon.scale.setScalar(1.08);
            this.shoulderWeaponHolder.add(weapon);
            this.shoulderWeaponGroup = weapon;
            this.shoulderWeaponKey = key;
          }
          this.shoulderWeaponGroup.visible = true;
        } else if (this.shoulderWeaponGroup) {
          this.shoulderWeaponGroup.visible = false;
        }
        if (this.fpsWeaponGroup) this.fpsWeaponGroup.visible = false;
      } else {
        if (this.shoulderHeroRig) this.shoulderHeroRig.root.visible = false;
        if (weaponSlot >= 1 && !isAirborneBus) {
          const key = `${isBuilding ? 'build' : weaponSlot}:${weaponTier}`;
          if (!this.fpsWeaponGroup || this.fpsWeaponKey !== key) {
            this.disposeGroupMeshes(this.fpsWeaponGroup);
            this.fpsWeaponGroup = this.buildFpsWeaponModel(weaponSlot, weaponTier, isBuilding);
            this.fpsWeaponKey = key;
            this.threeScene.add(this.fpsWeaponGroup);
          }
          this.fpsWeaponGroup.visible = true;
          this.perspCamera.getWorldDirection(this.shoulderDir);
          this.shoulderRight.set(Math.cos(this.fpsYaw), 0, -Math.sin(this.fpsYaw));
          this.weaponUp.crossVectors(this.shoulderRight, this.shoulderDir).normalize();
          const walkBob =
            this.playerHorizontalSpeed > 0.3 ? Math.sin(this.waterTime * 11) * 0.015 : 0;
          this.weaponOffset
            .copy(this.perspCamera.position)
            .addScaledVector(this.shoulderDir, 0.62 - this.weaponRecoil * 0.11)
            .addScaledVector(this.shoulderRight, 0.32)
            .addScaledVector(this.weaponUp, -0.26 + walkBob + this.weaponRecoil * 0.03);
          this.fpsWeaponGroup.position.copy(this.weaponOffset);
          this.weaponRecoilEuler.set(this.weaponRecoil * 0.18, 0, 0);
          this.weaponRecoilQuat.setFromEuler(this.weaponRecoilEuler);
          this.fpsWeaponGroup.quaternion
            .copy(this.perspCamera.quaternion)
            .multiply(this.weaponRecoilQuat);
        } else if (this.fpsWeaponGroup) {
          this.fpsWeaponGroup.visible = false;
        }
      }

      if (busPhase === 'gliding') {
        if (!this.gliderMesh) {
          this.gliderMesh = this.buildGliderMesh();
          this.threeScene.add(this.gliderMesh);
        }
        this.gliderMesh.visible = true;
        const footY = target.y - this.playerHeight * 0.85;
        this.gliderMesh.position.set(
          target.x,
          this.shoulderView ? footY + 2.04 : target.y + 1.15,
          target.z
        );
        this.gliderMesh.rotation.set(0.06, this.fpsYaw, Math.sin(this.waterTime * 3) * 0.08);
      } else if (this.gliderMesh) {
        this.gliderMesh.visible = false;
      }

      if (this.activeCamera !== this.perspCamera) {
        this.activeCamera = this.perspCamera;
        if (this.renderPass) this.renderPass.camera = this.activeCamera;
        if (this.transformControls) this.transformControls.camera = this.activeCamera;
      }

      // 狙っているブロックの黒いワイヤーフレーム枠を更新（voxelBuilder のあるシーン限定）
      if (this.voxelHighlightBox) {
        if (scene.findByComponent('voxelBuilder').length > 0) {
          const hit = this.raycastCenterVoxel(6.5);
          if (hit) {
            this.voxelHighlightBox.visible = true;
            this.voxelHighlightBox.position.copy(hit.position);
            this.voxelHighlightBox.scale.copy(hit.scale);
          } else {
            this.voxelHighlightBox.visible = false;
          }
        } else {
          this.voxelHighlightBox.visible = false;
        }
      }

      this.syncShadowTracking(target);
      return this.computeShakeOffset(dt);
    }

    if (this.voxelHighlightBox) {
      this.voxelHighlightBox.visible = false;
    }
    if (this.shoulderHeroRig) this.shoulderHeroRig.root.visible = false;

    const targetProgress = this.cameraMode === '2d' ? 0 : 1;
    const wasTransitioning = Math.abs(this.transitionProgress - targetProgress) > 0.0001;

    if (wasTransitioning) {
      const step = dt / TRANSITION_DURATION;
      if (this.transitionProgress < targetProgress) {
        this.transitionProgress = Math.min(1, this.transitionProgress + step);
      } else {
        this.transitionProgress = Math.max(0, this.transitionProgress - step);
      }
    }

    // ターゲット移動差分を算出（3Dモード時のカメラ追従に使用）
    const target = this.computeEffectiveCameraTarget(interpolation);
    this.tempDelta.subVectors(target, this.prevCameraTarget);
    const targetMoved = this.tempDelta.lengthSq() > 1e-8;
    this.prevCameraTarget.copy(target);

    const t = this.transitionProgress;
    const eased = t * t * (3 - 2 * t);

    let nextActiveCamera: THREE.Camera;
    if (t <= 0) {
      // 完全 2D モード
      this.orthoCamera.position.set(target.x, target.y, 20);
      this.orthoCamera.lookAt(target);
      nextActiveCamera = this.orthoCamera;
      if (this.orbitControls) {
        this.orbitControls.enabled = false;
      }
    } else if (t < 1) {
      // 2D <-> 3D ドリーズーム遷移（画面比率に応じた FOV へ補間）
      const aspect = this.width / Math.max(1, this.height);
      const targetMaxFov = this.computeResponsiveFov(aspect);
      const { halfH } = this.computeOrthoHalfExtents(aspect);
      const fovDeg = MIN_FOV_DEG + (targetMaxFov - MIN_FOV_DEG) * eased;
      const fovRad = THREE.MathUtils.degToRad(fovDeg);
      const distance = halfH / Math.tan(fovRad / 2);

      this.perspCamera.fov = fovDeg;
      // 動的 far 拡張で背景消失を防止
      this.perspCamera.far = Math.max(500, distance + 250);
      this.perspCamera.updateProjectionMatrix();

      const yaw = eased * 0.42;
      const pitch = eased * 0.34;
      const offsetX = Math.sin(yaw) * Math.cos(pitch) * distance;
      const offsetY = Math.sin(pitch) * distance;
      const offsetZ = Math.cos(yaw) * Math.cos(pitch) * distance;

      this.perspCamera.position.set(
        target.x + offsetX,
        target.y + offsetY,
        target.z + offsetZ
      );
      this.perspCamera.lookAt(target);
      if (this.orbitControls) {
        this.orbitControls.target.copy(target);
        this.orbitControls.enabled = false;
      }
      nextActiveCamera = this.perspCamera;
    } else {
      // 完全 3D モード: OrbitControls の回転角・距離を保ったままターゲット移動量だけ追従
      nextActiveCamera = this.perspCamera;
      if (this.orbitControls) {
        if (targetMoved && !this.isDraggingGizmo) {
          this.orbitControls.target.add(this.tempDelta);
          this.perspCamera.position.add(this.tempDelta);
        }
        if (!this.isDraggingGizmo) {
          this.orbitControls.enabled = true;
        }
        this.orbitControls.update();
      }
    }

    if (this.activeCamera !== nextActiveCamera) {
      this.activeCamera = nextActiveCamera;
      if (this.renderPass) {
        this.renderPass.camera = this.activeCamera;
      }
      if (this.transformControls) {
        this.transformControls.camera = this.activeCamera;
      }
    }

    // シャドウ範囲をカメラターゲットへ追従させる
    this.syncShadowTracking(target);
    return this.computeShakeOffset(dt);
  }

  private computeShakeOffset(dt: number): THREE.Vector3 {
    // カメラシェイクオフセット計算（3Dモードでも orbitControls.update() 後に一時オフセットを適用）
    const shakeOffset = new THREE.Vector3();
    if (this.shakeTimeLeft > 0) {
      this.shakeTimeLeft = Math.max(0, this.shakeTimeLeft - dt);
      const decay = this.shakeDuration > 0 ? this.shakeTimeLeft / this.shakeDuration : 0;
      const mag = this.shakeIntensity * decay;
      shakeOffset.set(
        (Math.random() - 0.5) * 2 * mag,
        (Math.random() - 0.5) * 2 * mag,
        this.cameraMode !== '2d' ? (Math.random() - 0.5) * mag : 0
      );
      if (this.shakeTimeLeft === 0) {
        this.shakeIntensity = 0;
      }
    }

    return shakeOffset;
  }

  private applyTextureToRecord(
    rec: EntityMeshRecord,
    baseTexture: THREE.Texture,
    pixelated: boolean,
    spriteSheet?: SpriteSheetConfig
  ): void {
    if (!(rec.object instanceof THREE.Mesh)) return;
    if (!(rec.object.material instanceof THREE.MeshStandardMaterial)) return;

    if (rec.characterRig) {
      disposeCharacterRig(rec.characterRig);
      rec.characterRig = undefined;
    }

    if (rec.splineRoadRig) {
      disposeSplineRoadRig(rec.splineRoadRig);
      rec.splineRoadRig = undefined;
    }

    if (rec.waterRig) {
      disposeWaterRig(rec.waterRig);
      rec.waterRig = undefined;
    }

    if (rec.clonedTexture) {
      rec.clonedTexture.dispose();
      rec.clonedTexture = undefined;
    }

    // スプライトシート時はエンティティごとに独立した UV offset/repeat を持つクローンを使う
    const tex = spriteSheet ? baseTexture.clone() : baseTexture;
    tex.colorSpace = THREE.SRGBColorSpace;
    if (pixelated) {
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
    }
    tex.needsUpdate = true;

    if (spriteSheet) {
      rec.clonedTexture = tex;
      this.applySpriteUV(tex, spriteSheet, spriteSheet.frame);
      rec.lastSpriteFrame = spriteSheet.frame;
    }

    rec.object.material.map = tex;
    rec.object.material.needsUpdate = true;
  }

  private applySpriteUV(
    texture: THREE.Texture,
    config: SpriteSheetConfig,
    frameIndex: number
  ): void {
    const cols = Math.max(1, Math.floor(config.cols));
    const rows = Math.max(1, Math.floor(config.rows));
    const totalFrames = cols * rows;
    const clamped =
      config.loop === false
        ? Math.min(Math.max(0, frameIndex), totalFrames - 1)
        : ((frameIndex % totalFrames) + totalFrames) % totalFrames;

    const col = clamped % cols;
    const row = Math.floor(clamped / cols);
    texture.repeat.set(1 / cols, 1 / rows);
    texture.offset.set(col / cols, 1 - (row + 1) / rows);
  }

  private loadTextureAsync(url: string): void {
    if (this.loadingTextures.has(url) || this.textureCache.has(url)) {
      return;
    }
    this.loadingTextures.add(url);

    this.textureLoader.load(
      url,
      (texture) => {
        this.loadingTextures.delete(url);
        texture.colorSpace = THREE.SRGBColorSpace;
        this.textureCache.set(url, texture);

        for (const rec of this.entityMeshes.values()) {
          if (rec.textureUrl === url) {
            this.applyTextureToRecord(rec, texture, Boolean(rec.pixelated));
          }
        }
      },
      undefined,
      () => {
        this.loadingTextures.delete(url);
      }
    );
  }

  private updateSkyDome(preset: SkyPreset): void {
    if (preset === this.lastSkyPreset && this.realisticEnvironment === this.lastSkyRealistic) {
      return;
    }
    this.lastSkyPreset = preset;
    this.lastSkyRealistic = this.realisticEnvironment;

    if (this.skyDomeAssets) {
      this.threeScene.remove(this.skyDomeAssets.mesh);
      disposeSkyDomeAssets(this.skyDomeAssets);
      this.skyDomeAssets = null;
    }

    const assets = createSkyDome(preset, this.realisticEnvironment);
    if (!assets) return;
    this.skyDomeAssets = assets;
    this.skyDomeAssets.mesh.position.copy(this.activeCamera ? this.activeCamera.position : this.cameraTarget);
    this.threeScene.add(this.skyDomeAssets.mesh);
  }

  private updateEnvironmentIBL(preset: SkyPreset, backgroundColor: string): void {
    if (!this.realisticEnvironment || !this.renderer) {
      if (this.threeScene.environment) {
        this.threeScene.environment = null;
      }
      if (this.envMapTarget) {
        this.envMapTarget.dispose();
        this.envMapTarget = null;
      }
      this.lastIblKey = '';
      return;
    }

    const iblKey = `${preset}|${backgroundColor}`;
    if (iblKey === this.lastIblKey) return;
    this.lastIblKey = iblKey;

    if (this.envMapTarget) {
      this.envMapTarget.dispose();
      this.envMapTarget = null;
    }

    const target = createSkyEnvironmentMap(this.renderer, preset, backgroundColor);
    if (target) {
      this.envMapTarget = target;
      this.threeScene.environment = target.texture;
      this.threeScene.environmentIntensity = preset === 'night' ? 0.5 : 0.86;
    } else {
      this.threeScene.environment = null;
    }
  }

  private syncEnvironment(scene: Scene): void {
    const env = scene.getEnvironment();
    const skyPreset: SkyPreset = env.skyPreset ?? 'none';
    this.currentSkyPreset = skyPreset;
    this.currentBgColor = env.backgroundColor;
    this.currentFogEnabled = env.fogEnabled;
    this.currentFogColor = env.fogColor;
    this.currentFogNear = env.fogNear;
    this.currentFogFar = env.fogFar;
    const key = `${env.backgroundColor}|${skyPreset}|${this.realisticEnvironment}|${env.fogEnabled}|${env.fogColor}|${env.fogNear}|${env.fogFar}|${env.ambientIntensity}`;
    if (key === this.lastEnvKey) return;
    this.lastEnvKey = key;

    this.threeScene.background = new THREE.Color(env.backgroundColor);
    this.updateSkyDome(skyPreset);
    this.updateEnvironmentIBL(skyPreset, env.backgroundColor);
    if (env.fogEnabled) {
      this.threeScene.fog = new THREE.Fog(env.fogColor, env.fogNear, env.fogFar);
    } else {
      this.threeScene.fog = null;
    }
    const fillCfg = getSkyStylizedFillConfig(skyPreset);
    if (this.ambientLight) {
      this.ambientLight.color.set(fillCfg.ambientColor);
      this.ambientLight.intensity = env.ambientIntensity;
    }
    if (this.hemiLight) {
      this.hemiLight.color.set(fillCfg.hemiSky);
      this.hemiLight.groundColor.set(fillCfg.hemiGround);
      this.hemiLight.intensity = fillCfg.hemiIntensity;
    }
    if (this.dirLight) {
      const cfg = getSkyDirectionalLightConfig(skyPreset);
      this.dirLight.color.set(cfg.color);
      this.dirLight.intensity = cfg.intensity;
    }
    if (this.rimLight) {
      const sunDir = getSkySunDirection(skyPreset);
      this.rimLight.color.set(fillCfg.rimColor);
      this.rimLight.intensity = fillCfg.rimIntensity;
      this.rimLight.position.set(
        this.cameraTarget.x - sunDir.x * 22,
        this.cameraTarget.y + 12,
        this.cameraTarget.z - sunDir.z * 22
      );
      this.rimLight.target.position.copy(this.cameraTarget);
      this.rimLight.target.updateMatrixWorld();
    }
  }

  private canBatchVoxel(entity: Entity): boolean {
    if (!this.voxelPack) return false;
    if (!entity.isStatic || entity.renderable.type !== 'box3d' || !entity.renderable.blockPreset) {
      return false;
    }
    if (entity.renderable.visible === false) return false;
    // 選択中またはギズモ装着中のブロックは個別メッシュに昇格してギズモ編集可能にする
    if (this.selectedEntityIds.has(entity.id) || this.attachedEntityId === entity.id) {
      return false;
    }
    const t = entity.transform;
    if (Math.abs(t.rotationX) > 1e-4 || Math.abs(t.rotationY) > 1e-4 || Math.abs(t.rotationZ) > 1e-4) {
      return false;
    }
    return true;
  }

  private getStaticBatchBucketForRenderer(entity: Entity): StaticBatchBucketSpec | null {
    if (this.selectedEntityIds.has(entity.id) || this.attachedEntityId === entity.id) {
      return null;
    }
    if (
      (this.realisticWater && isWaterEntity(entity)) ||
      (this.realisticEnvironment && detectSurfaceKind(entity) !== null)
    ) {
      return null;
    }
    return getStaticBatchBucket(entity);
  }

  private syncStaticPrimitiveBatches(
    grouped: Map<string, { spec: StaticBatchBucketSpec; list: Entity[] }>
  ): void {
    for (const [key, batch] of this.staticBatches.entries()) {
      if (!grouped.has(key)) {
        batch.mesh.count = 0;
        batch.entityIds = [];
        batch.sig = undefined;
      }
    }

    for (const [key, { spec, list }] of grouped.entries()) {
      let batch = this.staticBatches.get(key);
      const needed = list.length;
      if (!batch || batch.capacity < needed) {
        if (batch) {
          this.threeScene.remove(batch.mesh);
          batch.material.dispose();
        }
        const capacity = Math.max(32, Math.ceil(needed * 1.5));
        const geo = this.getSharedGeometry(spec.type, 1, 1, 1, 0);
        const mat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          metalness: spec.metalness,
          roughness: spec.roughness,
        });
        const instMesh = new THREE.InstancedMesh(geo, mat, capacity);
        instMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        instMesh.castShadow = spec.castShadow;
        instMesh.receiveShadow = spec.receiveShadow;
        instMesh.frustumCulled = false;
        this.threeScene.add(instMesh);
        batch = { mesh: instMesh, material: mat, entityIds: [], capacity };
        this.staticBatches.set(key, batch);
      }

      let sig = needed;
      for (let i = 0; i < needed; i++) {
        const ent = list[i];
        const t = ent.transform;
        sig =
          (Math.imul(sig, 31) +
            ((t.x * 73856 +
              t.y * 19349 +
              t.z * 83492 +
              t.rotationX * 1543 +
              t.rotationY * 3191 +
              t.rotationZ * 6271 +
              t.width * t.scaleX * 1237 +
              t.height * t.scaleY * 4561 +
              t.depth * t.scaleZ * 7919) |
              0)) |
          0;
        const col = ent.renderable.color || '#ffffff';
        for (let c = 0; c < col.length; c++) {
          sig = (Math.imul(sig, 31) + col.charCodeAt(c)) | 0;
        }
        if (batch.entityIds[i] !== ent.id) sig = (sig ^ (i + 1)) | 0;
      }
      const sameIds =
        batch.entityIds.length === needed &&
        list.every((e, i) => batch!.entityIds[i] === e.id);
      if (sameIds && batch.sig === sig && batch.mesh.count === needed) {
        for (let i = 0; i < needed; i++) {
          const ent = list[i];
          const t = ent.transform;
          this.instancedEntityBounds.set(ent.id, {
            x: t.x,
            y: t.y,
            z: t.z,
            sx: t.width * t.scaleX,
            sy: t.height * t.scaleY,
            sz: t.depth * t.scaleZ,
          });
        }
        continue;
      }

      batch.sig = sig;
      batch.mesh.count = needed;
      batch.entityIds = new Array<string>(needed);
      for (let i = 0; i < needed; i++) {
        const ent = list[i];
        const t = ent.transform;
        const sx = t.width * t.scaleX;
        const sy = t.height * t.scaleY;
        const sz = t.depth * t.scaleZ;
        this.tempPos.set(t.x, t.y, t.z);
        this.batchEuler.set(t.rotationX, t.rotationY, t.rotationZ);
        this.batchQuat.setFromEuler(this.batchEuler);
        this.tempScale.set(sx, sy, sz);
        this.tempMatrix.compose(this.tempPos, this.batchQuat, this.tempScale);
        batch.mesh.setMatrixAt(i, this.tempMatrix);
        this.batchColor.set(ent.renderable.color || '#ffffff');
        batch.mesh.setColorAt(i, this.batchColor);
        batch.entityIds[i] = ent.id;
        this.instancedEntityBounds.set(ent.id, { x: t.x, y: t.y, z: t.z, sx, sy, sz });
      }
      batch.mesh.instanceMatrix.needsUpdate = true;
      if (batch.mesh.instanceColor) {
        batch.mesh.instanceColor.needsUpdate = true;
      }
      batch.mesh.computeBoundingSphere();
    }
  }

  private syncVoxelBatches(batchedByPreset: Map<VoxelBlockPreset, Entity[]>): void {
    if (!this.voxelPack) return;

    for (const [preset, batch] of this.voxelBatches.entries()) {
      if (!batchedByPreset.has(preset)) {
        batch.mesh.count = 0;
        batch.entityIds = [];
      }
    }

    const unitBoxGeo = this.getSharedGeometry('box3d', 1, 1, 1, 0);

    for (const [preset, list] of batchedByPreset.entries()) {
      let batch = this.voxelBatches.get(preset);
      const needed = list.length;

      if (!batch || batch.capacity < needed) {
        if (batch) {
          this.threeScene.remove(batch.mesh);
        }
        const capacity = Math.max(64, Math.ceil(needed * 1.5));
        const mat = this.voxelPack.materials[preset];
        const instMesh = new THREE.InstancedMesh(unitBoxGeo, mat, capacity);
        instMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        instMesh.castShadow = true;
        instMesh.receiveShadow = true;
        instMesh.frustumCulled = false;
        this.threeScene.add(instMesh);
        batch = { mesh: instMesh, entityIds: [], capacity };
        this.voxelBatches.set(preset, batch);
      }

      // 内容ハッシュが同一なら行列再計算とGPUアップロードを省略（毎フレーム数千個の再構築を回避）
      let sig = needed;
      for (let i = 0; i < needed; i++) {
        const t = list[i].transform;
        sig = (Math.imul(sig, 31) + ((t.x * 73856 + t.y * 19349 + t.z * 83492 +
          t.width * t.scaleX * 1237 + t.height * t.scaleY * 4561 + t.depth * t.scaleZ * 7919) | 0)) | 0;
        if (batch.entityIds[i] !== list[i].id) sig = (sig ^ (i + 1)) | 0;
      }
      const sameIds = batch.entityIds.length === needed &&
        list.every((e, i) => batch!.entityIds[i] === e.id);
      if (sameIds && batch.sig === sig && batch.mesh.count === needed) {
        for (let i = 0; i < needed; i++) {
          const ent = list[i];
          const t = ent.transform;
          this.instancedEntityBounds.set(ent.id, {
            x: t.x, y: t.y, z: t.z,
            sx: t.width * t.scaleX, sy: t.height * t.scaleY, sz: t.depth * t.scaleZ,
          });
        }
        continue;
      }
      batch.sig = sig;
      batch.mesh.count = needed;
      batch.entityIds = new Array<string>(needed);

      for (let i = 0; i < needed; i++) {
        const ent = list[i];
        const t = ent.transform;
        const sx = t.width * t.scaleX;
        const sy = t.height * t.scaleY;
        const sz = t.depth * t.scaleZ;

        this.tempPos.set(t.x, t.y, t.z);
        this.tempScale.set(sx, sy, sz);
        this.tempMatrix.compose(this.tempPos, this.tempQuat, this.tempScale);
        batch.mesh.setMatrixAt(i, this.tempMatrix);
        batch.entityIds[i] = ent.id;
        this.instancedEntityBounds.set(ent.id, { x: t.x, y: t.y, z: t.z, sx, sy, sz });
      }

      batch.mesh.instanceMatrix.needsUpdate = true;
      batch.mesh.computeBoundingSphere();
    }
  }

  private syncColliderDebug(scene: Scene): void {
    if (!this.debugCollidersVisible) return;

    const seenIds = new Set<string>();

    for (const entity of scene.getAll()) {
      if (entity.renderable.type === 'pointLight' || entity.renderable.type === 'empty') continue;
      seenIds.add(entity.id);

      const t = entity.transform;
      const sx = Math.max(0.05, t.width * Math.abs(t.scaleX));
      const sy = Math.max(0.05, t.height * Math.abs(t.scaleY));
      const sz = Math.max(0.05, t.depth * Math.abs(t.scaleZ));
      const shape = entity.colliderShape;
      const isTrigger = entity.isTrigger;

      let rec = this.colliderDebugMap.get(entity.id);
      if (!rec || rec.shape !== shape || rec.isTrigger !== isTrigger) {
        if (rec) {
          this.colliderDebugGroup.remove(rec.obj);
        }
        let obj: THREE.Object3D;
        if (shape === 'sphere') {
          obj = new THREE.Mesh(
            this.debugSphereGeo,
            isTrigger ? this.debugSphereTriggerMat : this.debugSphereSolidMat
          );
        } else if (shape === 'capsule') {
          obj = new THREE.Mesh(
            this.debugCapsuleGeo,
            isTrigger ? this.debugSphereTriggerMat : this.debugSphereSolidMat
          );
        } else {
          obj = new THREE.LineSegments(
            this.debugBoxEdgesGeo,
            isTrigger ? this.debugTriggerMat : this.debugSolidMat
          );
        }
        this.colliderDebugGroup.add(obj);
        rec = { shape, isTrigger, obj };
        this.colliderDebugMap.set(entity.id, rec);
      }

      if (shape === 'sphere') {
        const d = Math.max(sx, sy, sz);
        rec.obj.position.set(t.x, t.y, t.z);
        rec.obj.scale.set(d, d, d);
      } else if (shape === 'capsule') {
        const r = Math.max(0.05, Math.max(sx, sz) * 0.5);
        rec.obj.position.set(t.x, t.y, t.z);
        rec.obj.scale.set(r * 2, sy * 0.5, r * 2);
      } else {
        rec.obj.position.set(t.x, t.y, t.z);
        rec.obj.rotation.set(t.rotationX, t.rotationY, t.rotationZ);
        rec.obj.scale.set(sx, sy, sz);
      }
    }

    for (const [id, rec] of this.colliderDebugMap.entries()) {
      if (!seenIds.has(id)) {
        this.colliderDebugGroup.remove(rec.obj);
        this.colliderDebugMap.delete(id);
      }
    }
  }

  private syncWorldHpBars(scene: Scene): void {
    const seenIds = new Set<string>();
    const camQuat = this.activeCamera.quaternion;

    for (const entity of scene.findByComponent('health')) {
      if (
        entity.renderable.type === 'pointLight' ||
        entity.renderable.type === 'empty' ||
        entity.renderable.visible === false
      ) {
        continue;
      }
      const health = getComponent<HealthBehavior>(entity, 'health');
      if (!health || !health.showWorldHpBar || health.maxHp <= 0) continue;

      seenIds.add(entity.id);
      let rig = this.worldHpBarMap.get(entity.id);
      if (!rig) {
        const group = new THREE.Group();
        const hpBg = new THREE.Mesh(this.hpBarPlaneGeo, this.hpBarBgMat);
        const hpMat = new THREE.MeshBasicMaterial({ color: '#10b981' });
        const hpFill = new THREE.Mesh(this.hpBarPlaneGeo, hpMat);
        const shieldBg = new THREE.Mesh(this.hpBarPlaneGeo, this.hpBarBgMat);
        const shieldFill = new THREE.Mesh(this.hpBarPlaneGeo, this.hpBarShieldMat);
        hpFill.position.z = 0.005;
        shieldFill.position.z = 0.005;
        group.add(hpBg, hpFill, shieldBg, shieldFill);
        this.worldHpBarGroup.add(group);
        rig = { group, hpBg, hpFill, hpMat, shieldBg, shieldFill };
        this.worldHpBarMap.set(entity.id, rig);
      }

      const t = entity.transform;
      const sx = Math.max(0.2, t.width * Math.abs(t.scaleX));
      const sy = Math.max(0.2, t.height * Math.abs(t.scaleY));
      const sz = Math.max(0.2, t.depth * Math.abs(t.scaleZ));
      const barW = Math.max(1.1, Math.min(2.8, Math.max(sx, sz) * 0.95));
      const barH = 0.16;

      rig.group.position.set(t.x, t.y + sy * 0.5 + 0.55, t.z);
      rig.group.quaternion.copy(camQuat);

      const hpRatio = Math.max(0, Math.min(1, health.hp / health.maxHp));
      rig.hpBg.scale.set(barW + 0.08, barH + 0.06, 1);
      rig.hpFill.visible = hpRatio > 0;
      if (hpRatio > 0) {
        rig.hpFill.scale.set(barW * hpRatio, barH, 1);
        rig.hpFill.position.x = -barW * (1 - hpRatio) * 0.5;
        rig.hpMat.color.set(
          hpRatio > 0.5 ? '#10b981' : hpRatio > 0.25 ? '#f59e0b' : '#ef4444'
        );
      }

      const maxShield = health.maxShield ?? 0;
      const curShield = Math.max(0, health.shield ?? 0);
      const hasShieldBar = maxShield > 0 && curShield > 0;
      rig.shieldBg.visible = hasShieldBar;
      rig.shieldFill.visible = hasShieldBar;
      if (hasShieldBar) {
        const shieldRatio = Math.max(0, Math.min(1, curShield / maxShield));
        const shieldH = 0.11;
        const shieldY = barH + 0.06;
        rig.shieldBg.position.y = shieldY;
        rig.shieldBg.scale.set(barW + 0.08, shieldH + 0.04, 1);
        rig.shieldFill.position.y = shieldY;
        rig.shieldFill.position.x = -barW * (1 - shieldRatio) * 0.5;
        rig.shieldFill.scale.set(barW * shieldRatio, shieldH, 1);
      }
    }

    for (const [id, rig] of this.worldHpBarMap.entries()) {
      if (!seenIds.has(id)) {
        this.worldHpBarGroup.remove(rig.group);
        rig.hpMat.dispose();
        this.worldHpBarMap.delete(id);
      }
    }
  }

  private syncBuildPreview(scene: Scene): void {
    const builders = scene.findByComponent('buildGrid');
    let activeBuilder: Entity | null = null;
    let activeCfg: BuildGridBehavior | null = null;

    for (const b of builders) {
      const cfg = getComponent<BuildGridBehavior>(b, 'buildGrid');
      if (cfg && cfg.enabled && cfg.active !== false && cfg.previewPlacement) {
        activeBuilder = b;
        activeCfg = cfg;
        break;
      }
    }

    if (!activeBuilder || !activeCfg || !activeCfg.previewPlacement) {
      this.buildGhostGroup.visible = false;
      this.buildGridHelper.visible = false;
      return;
    }

    const p = activeCfg.previewPlacement;
    this.buildGhostGroup.visible = true;
    this.buildGhostGroup.position.set(p.x, p.y, p.z);
    this.buildGhostGroup.rotation.set(p.rotationX, p.rotationY, p.rotationZ, 'XYZ');
    this.buildGhostGroup.scale.set(p.width, p.height, p.depth);

    if (activeCfg.previewValid) {
      this.buildGhostFillMat.color.set('#38bdf8');
      this.buildGhostFillMat.opacity = 0.36;
      this.buildGhostWireMat.color.set('#7dd3fc');
    } else if (activeCfg.previewReason === 'insufficient_material') {
      const pulse = 0.28 + 0.3 * (0.5 + 0.5 * Math.sin(this.waterTime * 14));
      this.buildGhostFillMat.color.set('#ef4444');
      this.buildGhostFillMat.opacity = pulse;
      this.buildGhostWireMat.color.set('#fca5a5');
    } else {
      this.buildGhostFillMat.color.set('#ef4444');
      this.buildGhostFillMat.opacity = 0.44;
      this.buildGhostWireMat.color.set('#f87171');
    }

    if (activeCfg.showGridOverlay) {
      const cell = Math.max(1, activeCfg.cellSize || 4);
      const scale = cell / this.buildGridHelperCellSize;
      this.buildGridHelper.visible = true;
      this.buildGridHelper.scale.set(scale, 1, scale);
      const snapX = Math.round(activeBuilder.transform.x / cell) * cell;
      const snapZ = Math.round(activeBuilder.transform.z / cell) * cell;
      this.buildGridHelper.position.set(snapX, p.gy + 0.04, snapZ);
    } else {
      this.buildGridHelper.visible = false;
    }
  }

  private syncSafeZoneVisual(scene: Scene, dt: number): void {
    const zones = scene.findByComponent('safeZone');
    let activeZone: SafeZoneBehavior | null = null;
    for (const z of zones) {
      const cfg = getComponent<SafeZoneBehavior>(z, 'safeZone');
      if (cfg) {
        activeZone = cfg;
        break;
      }
    }

    if (!activeZone) {
      this.safeZoneMesh.visible = false;
      this.safeZoneRingMesh.visible = false;
      return;
    }

    const radius = Math.max(0.5, activeZone.currentRadius ?? activeZone.startRadius ?? 80);
    const stormColor = activeZone.visualColor || '#9333ea';
    this.safeZoneMesh.visible = true;
    this.safeZoneMesh.position.set(activeZone.centerX, 30, activeZone.centerZ);
    this.safeZoneMesh.scale.set(radius, 64, radius);
    this.safeZoneMat.color.set(stormColor);
    if (this.safeZoneTex) {
      this.safeZoneTex.offset.x = (this.safeZoneTex.offset.x + dt * 0.25) % 1;
      this.safeZoneTex.offset.y = (this.safeZoneTex.offset.y + dt * 0.08) % 1;
    }

    this.safeZoneRingMesh.visible = true;
    this.safeZoneRingMesh.position.set(activeZone.centerX, 0.18, activeZone.centerZ);
    this.safeZoneRingMesh.scale.set(radius, radius, 1);
    this.safeZoneRingMat.color.set(stormColor);
  }

  private getOrCreateBotBubbleMaterial(state: BotAIState): THREE.SpriteMaterial {
    const cached = this.botBubbleMaterials.get(state);
    if (cached) return cached;

    let mat: THREE.SpriteMaterial;
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 64;
      const c = canvas.getContext('2d');
      if (c) {
        const bg =
          state === 'DEFEND'
            ? 'rgba(180, 83, 9, 0.92)'
            : state === 'ROTATE'
              ? 'rgba(14, 116, 144, 0.92)'
              : state === 'COMBAT'
                ? 'rgba(185, 28, 28, 0.92)'
                : 'rgba(30, 41, 59, 0.9)';
        const label =
          state === 'DEFEND'
            ? '🛡 DEFEND'
            : state === 'ROTATE'
              ? '🌀 ROTATE'
              : state === 'COMBAT'
                ? '⚔ COMBAT'
                : '🚶 ROAM';
        c.fillStyle = bg;
        c.fillRect(6, 6, 244, 52);
        c.strokeStyle = '#f8fafc';
        c.lineWidth = 3;
        c.strokeRect(6, 6, 244, 52);
        c.fillStyle = '#f8fafc';
        c.font = 'bold 28px system-ui, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(label, 128, 33);
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.needsUpdate = true;
      mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    } else {
      mat = new THREE.SpriteMaterial({ color: '#f8fafc', transparent: true });
    }
    this.botBubbleMaterials.set(state, mat);
    return mat;
  }

  private syncBotThoughtBubbles(scene: Scene, dt: number): void {
    this.botBubbleAccum += dt;
    const refreshState = this.botBubbleAccum >= 0.1;
    if (refreshState) {
      this.botBubbleAccum = 0;
    }

    const seenIds = new Set<string>();
    for (const bot of scene.findByComponent('botAI')) {
      if (bot.renderable.visible === false) continue;
      const cfg = getComponent<BotAIBehavior>(bot, 'botAI');
      if (!cfg || !cfg.showThoughtBubble) continue;

      const state: BotAIState = cfg.state ?? 'ROAM';
      seenIds.add(bot.id);
      let rec = this.botBubbleMap.get(bot.id);
      if (!rec) {
        const mat = this.getOrCreateBotBubbleMaterial(state);
        const sprite = new THREE.Sprite(mat);
        sprite.scale.set(2.2, 0.55, 1);
        this.botBubbleGroup.add(sprite);
        rec = { sprite, state };
        this.botBubbleMap.set(bot.id, rec);
      } else if (refreshState && rec.state !== state) {
        rec.state = state;
        rec.sprite.material = this.getOrCreateBotBubbleMaterial(state);
      }

      const sy = Math.max(0.4, bot.transform.height * Math.abs(bot.transform.scaleY));
      rec.sprite.position.set(bot.transform.x, bot.transform.y + sy * 0.5 + 1.25, bot.transform.z);
    }

    if (refreshState) {
      for (const [id, rec] of this.botBubbleMap.entries()) {
        if (!seenIds.has(id)) {
          this.botBubbleGroup.remove(rec.sprite);
          this.botBubbleMap.delete(id);
        }
      }
    }
  }

  private syncXRayOverlay(scene: Scene, dt: number): void {
    if (!this.xrayEnabled) return;

    // 1. Velocity (cyan) & Gravity (orange) vectors on dynamic entities
    let vVerts = 0;
    const maxV = ThreeRenderer.MAX_XRAY_VECTOR_VERTS;
    const vPos = this.xrayVectorPositions;
    const vCol = this.xrayVectorColors;

    const pushLine = (
      ax: number, ay: number, az: number,
      bx: number, by: number, bz: number,
      r: number, g: number, b: number
    ): void => {
      if (vVerts + 2 > maxV) return;
      const i = vVerts * 3;
      vPos[i] = ax;
      vPos[i + 1] = ay;
      vPos[i + 2] = az;
      vPos[i + 3] = bx;
      vPos[i + 4] = by;
      vPos[i + 5] = bz;
      vCol[i] = r;
      vCol[i + 1] = g;
      vCol[i + 2] = b;
      vCol[i + 3] = r;
      vCol[i + 4] = g;
      vCol[i + 5] = b;
      vVerts += 2;
    };

    for (const ent of scene.getAll()) {
      if (ent.isStatic) continue;
      const t = ent.transform;
      const speedSq = ent.vx * ent.vx + ent.vy * ent.vy + ent.vz * ent.vz;
      if (speedSq > 0.01) {
        const scale = 0.25;
        pushLine(
          t.x, t.y, t.z,
          t.x + ent.vx * scale, t.y + ent.vy * scale, t.z + ent.vz * scale,
          0.13, 0.83, 0.93
        );
      }
      if ((ent.gravityScale ?? 1) !== 0) {
        const gLen = Math.min(2.6, Math.max(0.4, Math.abs(ent.gravityScale ?? 1) * 1.1));
        const gDir = (ent.gravityScale ?? 1) >= 0 ? -1 : 1;
        pushLine(t.x, t.y, t.z, t.x, t.y + gDir * gLen, t.z, 0.98, 0.45, 0.09);
      }
    }

    (this.xrayVectorGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.xrayVectorGeo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    this.xrayVectorGeo.setDrawRange(0, vVerts);

    // 2. Raycast ring buffer (green = hit, red = miss) + hit dots
    let rVerts = 0;
    let hVerts = 0;
    const rPos = this.xrayRayPositions;
    const rCol = this.xrayRayColors;
    const hPos = this.xrayHitPositions;

    for (let i = 0; i < this.debugRays.length; i++) {
      const ray = this.debugRays[i];
      if (ray.ttl <= 0) continue;
      ray.ttl = Math.max(0, ray.ttl - dt);

      const ri = rVerts * 3;
      rPos[ri] = ray.ox;
      rPos[ri + 1] = ray.oy;
      rPos[ri + 2] = ray.oz;
      rPos[ri + 3] = ray.ex;
      rPos[ri + 4] = ray.ey;
      rPos[ri + 5] = ray.ez;

      const rr = ray.hit ? 0.29 : 0.97;
      const rg = ray.hit ? 0.87 : 0.44;
      const rb = ray.hit ? 0.5 : 0.44;
      rCol[ri] = rr;
      rCol[ri + 1] = rg;
      rCol[ri + 2] = rb;
      rCol[ri + 3] = rr;
      rCol[ri + 4] = rg;
      rCol[ri + 5] = rb;
      rVerts += 2;

      if (ray.hit) {
        const hi = hVerts * 3;
        hPos[hi] = ray.ex;
        hPos[hi + 1] = ray.ey;
        hPos[hi + 2] = ray.ez;
        hVerts++;
      }
    }

    (this.xrayRayGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.xrayRayGeo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    this.xrayRayGeo.setDrawRange(0, rVerts);
    (this.xrayHitGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    this.xrayHitGeo.setDrawRange(0, hVerts);

    // 3. SpatialHashGrid 4m cell overlay snapped around cameraTarget
    const gx = Math.round(this.cameraTarget.x / 4) * 4;
    const gz = Math.round(this.cameraTarget.z / 4) * 4;
    this.xrayGridHelper.position.set(gx, 0.06, gz);
  }

  private refreshSplineHandleMaterials(): void {
    for (let i = 0; i < this.splineHandleMeshes.length; i++) {
      const m = this.splineHandleMeshes[i];
      if (i === this.activeSplinePointIndex) {
        m.material = this.splineHandleActiveMat;
        m.scale.setScalar(1.25);
      } else if (m.userData?.antiGravity) {
        m.material = this.splineHandleAntiGravMat;
        m.scale.setScalar(1.0);
      } else {
        m.material = this.splineHandleNormalMat;
        m.scale.setScalar(1.0);
      }
    }
  }

  private syncSplineHandles(scene: Scene): void {
    const selected = this.selectedEntityId ? scene.get(this.selectedEntityId) : undefined;
    const roadCfg =
      selected && selected.renderable.type === 'splineRoad3d' && !this.fpsActive
        ? selected.renderable.splineRoad
        : undefined;

    if (!selected || !roadCfg || roadCfg.controlPoints.length === 0) {
      if (this.activeSplineRoadId !== null) {
        this.activeSplineRoadId = null;
        this.activeSplinePointIndex = null;
        this.transformControls?.detach();
      }
      this.splineHandleGroup.visible = false;
      return;
    }

    this.splineHandleGroup.visible = true;
    const pts = roadCfg.controlPoints;

    while (this.splineHandleMeshes.length > pts.length) {
      const removed = this.splineHandleMeshes.pop()!;
      this.splineHandleGroup.remove(removed);
    }
    while (this.splineHandleMeshes.length < pts.length) {
      const idx = this.splineHandleMeshes.length;
      const mesh = new THREE.Mesh(this.splineHandleGeo, this.splineHandleNormalMat);
      mesh.userData.splinePointIndex = idx;
      mesh.userData.usesSharedGeometry = true;
      mesh.userData.usesSharedMaterial = true;
      this.splineHandleGroup.add(mesh);
      this.splineHandleMeshes.push(mesh);
    }

    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      const mesh = this.splineHandleMeshes[i];
      mesh.userData.splineRoadId = selected.id;
      mesh.userData.splinePointIndex = i;
      mesh.userData.antiGravity = Boolean(pt.meta?.antiGravity);
      if (!(this.isDraggingGizmo && this.activeSplineRoadId === selected.id && this.activeSplinePointIndex === i)) {
        mesh.position.set(pt.x, pt.y + 0.9, pt.z);
      }
    }

    this.refreshSplineHandleMaterials();
  }

  private syncEntities(scene: Scene, dt: number, interpolation?: RenderInterpolation): void {
    const entities = scene.getAll();
    const activeIndividualIds = new Set<string>();
    const batchedByPreset = new Map<VoxelBlockPreset, Entity[]>();
    const staticBatched = new Map<string, { spec: StaticBatchBucketSpec; list: Entity[] }>();

    this.waterTime += dt;
    this.hasPlayerInScene = false;
    this.playerHorizontalSpeed = 0;
    this.playerVy = 0;
    this.playerGrounded = true;
    this.playerHeight = 1.8;
    this.playerCharacter = undefined;
    for (let i = 0; i < entities.length; i++) {
      const candidate = entities[i];
      if (candidate.tag === 'player' || Boolean(candidate.components.playerControl)) {
        const prev = interpolation?.prevPoses.get(candidate.id);
        let px = candidate.transform.x;
        let py = candidate.transform.y;
        let pz = candidate.transform.z;
        if (interpolation && prev) {
          const dx = px - prev.x;
          const dy = py - prev.y;
          const dz = pz - prev.z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > 1e-8 && d2 < 64) {
            px = prev.x + dx * interpolation.alpha;
            py = prev.y + dy * interpolation.alpha;
            pz = prev.z + dz * interpolation.alpha;
          }
        }
        this.playerWorldPos.set(px, py, pz);
        this.playerHorizontalSpeed = Math.hypot(candidate.vx, candidate.vz);
        this.playerVy = candidate.vy;
        this.playerGrounded = Boolean(candidate.grounded);
        this.playerHeight = Math.max(0.8, candidate.transform.height || 1.8);
        this.playerCharacter = candidate.renderable.character;
        this.hasPlayerInScene = true;
        break;
      }
    }

    const sunCfg = getSkyDirectionalLightConfig(this.currentSkyPreset);
    this.waterEnvState.skyPreset = this.currentSkyPreset;
    this.waterEnvState.backgroundColor = this.currentBgColor;
    this.waterEnvState.fogEnabled = this.currentFogEnabled;
    this.waterEnvState.fogColor = this.currentFogColor;
    this.waterEnvState.fogNear = this.currentFogNear;
    this.waterEnvState.fogFar = this.currentFogFar;
    this.waterEnvState.sunDir.copy(getSkySunDirection(this.currentSkyPreset));
    this.waterEnvState.sunColor = sunCfg.color;
    this.waterEnvState.sunIntensity = sunCfg.intensity;
    this.waterEnvState.playerPos.copy(this.playerWorldPos);
    this.waterEnvState.playerSpeed = this.playerHorizontalSpeed;
    this.waterEnvState.hasPlayer = this.hasPlayerInScene;

    for (const entity of entities) {
      if (this.canBatchVoxel(entity)) {
        const preset = entity.renderable.blockPreset!;
        let bucket = batchedByPreset.get(preset);
        if (!bucket) {
          bucket = [];
          batchedByPreset.set(preset, bucket);
        }
        bucket.push(entity);
        continue;
      }
      const staticSpec = this.getStaticBatchBucketForRenderer(entity);
      if (staticSpec) {
        let bucket = staticBatched.get(staticSpec.key);
        if (!bucket) {
          bucket = { spec: staticSpec, list: [] };
          staticBatched.set(staticSpec.key, bucket);
        }
        bucket.list.push(entity);
        continue;
      }

      activeIndividualIds.add(entity.id);
      let rec = this.entityMeshes.get(entity.id);

      const nextCharSig =
        entity.renderable.type === 'character3d'
          ? getCharacterSignature(entity.renderable.character)
          : undefined;
      const nextRoadSig =
        entity.renderable.type === 'splineRoad3d'
          ? getSplineRoadSignature(entity.renderable.splineRoad)
          : undefined;
      const wantRealisticWater = this.realisticWater && isWaterEntity(entity);
      const wantSurfaceKind =
        this.realisticEnvironment && !wantRealisticWater && !entity.renderable.blockPreset
          ? detectSurfaceKind(entity)
          : null;

      const needsRebuild =
        !rec ||
        rec.renderType !== entity.renderable.type ||
        rec.modelUrl !== entity.renderable.modelUrl ||
        rec.blockPreset !== entity.renderable.blockPreset ||
        rec.roundness !== entity.renderable.roundness ||
        rec.characterSignature !== nextCharSig ||
        rec.splineRoadSignature !== nextRoadSig ||
        Boolean(rec.isWaterMesh) !== wantRealisticWater ||
        (entity.renderable.type !== 'model3d' &&
          entity.renderable.type !== 'splineRoad3d' &&
          entity.renderable.type !== 'character3d' &&
          entity.renderable.type !== 'pointLight' &&
          entity.renderable.type !== 'empty' &&
          (rec.surfaceKind ?? null) !== wantSurfaceKind) ||
        (entity.renderable.type !== 'model3d' &&
          entity.renderable.type !== 'splineRoad3d' &&
          (Math.abs(rec.width - entity.transform.width) > 0.001 ||
            Math.abs(rec.height - entity.transform.height) > 0.001 ||
            Math.abs(rec.depth - entity.transform.depth) > 0.001));

      if (needsRebuild) {
        if (rec) {
          this.removeEntityMesh(entity.id);
        }
        rec = this.createEntityMesh(entity);
        this.entityMeshes.set(entity.id, rec);
        this.threeScene.add(rec.object);

        if (this.attachedEntityId === entity.id) {
          this.transformControls?.attach(rec.object);
        }
        if (this.selectedEntityIds.has(entity.id)) {
          this.updateSelectionHelpers();
        }
      }

      if (rec) {
        const obj = rec.object;
        // ギズモドラッグ中の対象は Three -> Entity の逆流同期中なので上書きしない
        if (!(this.isDraggingGizmo && this.attachedEntityId === entity.id)) {
          const prev = interpolation?.prevPoses.get(entity.id);
          if (interpolation && prev) {
            const dx = entity.transform.x - prev.x;
            const dy = entity.transform.y - prev.y;
            const dz = entity.transform.z - prev.z;
            const d2 = dx * dx + dy * dy + dz * dz;
            if (d2 > 1e-8 && d2 < 64) {
              const a = interpolation.alpha;
              obj.position.set(prev.x + dx * a, prev.y + dy * a, prev.z + dz * a);
              obj.rotation.set(
                lerpAngle(prev.rx, entity.transform.rotationX, a),
                lerpAngle(prev.ry, entity.transform.rotationY, a),
                lerpAngle(prev.rz, entity.transform.rotationZ, a)
              );
            } else {
              obj.position.set(entity.transform.x, entity.transform.y, entity.transform.z);
              obj.rotation.set(
                entity.transform.rotationX,
                entity.transform.rotationY,
                entity.transform.rotationZ
              );
            }
          } else {
            obj.position.set(entity.transform.x, entity.transform.y, entity.transform.z);
            obj.rotation.set(
              entity.transform.rotationX,
              entity.transform.rotationY,
              entity.transform.rotationZ
            );
          }
          obj.scale.set(
            entity.transform.scaleX,
            entity.transform.scaleY,
            entity.transform.scaleZ
          );
        }

        obj.visible = entity.renderable.visible ?? true;

        // リアル水面シェーダー uniform 更新
        if (rec.waterRig) {
          updateWaterUniforms(
            rec.waterRig,
            this.waterTime,
            this.waterEnvState,
            entity.renderable.color,
            entity.renderable.opacity ?? 0.82
          );
        }

        // character3d プロシージャルアニメ更新
        if (entity.renderable.type === 'character3d' && rec.characterRig) {
          rec.characterAnimTime = (rec.characterAnimTime ?? 0) + dt;
          animateCharacterRig(
            rec.characterRig,
            rec.characterAnimTime,
            Math.hypot(entity.vx, entity.vz),
            entity.vy,
            Boolean(entity.grounded)
          );
        }

        // empty グループノードは選択中のみ軸マーカーを表示
        if (entity.renderable.type === 'empty' && obj instanceof THREE.Group) {
          const isSelected = this.selectedEntityIds.has(entity.id);
          for (const child of obj.children) {
            if (child.userData?.isEmptyHelper) {
              child.visible = isSelected;
            }
          }
        }

        // PointLight エンティティの動的更新
        if (entity.renderable.type === 'pointLight' && obj instanceof THREE.Group) {
          for (const child of obj.children) {
            if (child instanceof THREE.PointLight) {
              child.color.set(entity.renderable.color);
              child.intensity = entity.renderable.lightIntensity ?? 14;
              child.distance = entity.renderable.lightDistance ?? 18;
            } else if (
              child instanceof THREE.Mesh &&
              child.material instanceof THREE.MeshStandardMaterial
            ) {
              child.material.color.set(entity.renderable.color);
              child.material.emissive.set(entity.renderable.color);
            }
          }
        }

        // 材質・テクスチャ・スプライトシート差分更新（blockPreset 以外のプリミティブ）
        if (
          !rec.blockPreset &&
          obj instanceof THREE.Mesh &&
          obj.material instanceof THREE.MeshStandardMaterial
        ) {
          if (rec.lastColor !== entity.renderable.color) {
            obj.material.color.set(entity.renderable.color);
            rec.lastColor = entity.renderable.color;
          }
          const nextEmissive = entity.renderable.emissive ?? '';
          const nextEmissiveInt = entity.renderable.emissiveIntensity ?? 0;
          if (rec.lastEmissive !== nextEmissive && entity.renderable.emissive) {
            obj.material.emissive.set(entity.renderable.emissive);
            rec.lastEmissive = nextEmissive;
          }
          if (rec.lastEmissiveIntensity !== nextEmissiveInt && entity.renderable.emissive) {
            obj.material.emissiveIntensity = nextEmissiveInt;
            rec.lastEmissiveIntensity = nextEmissiveInt;
          }
          const nextRough = entity.renderable.roughness ?? 0.45;
          if (rec.lastRoughness !== nextRough) {
            obj.material.roughness = nextRough;
            rec.lastRoughness = nextRough;
          }
          const nextMetal = entity.renderable.metalness ?? 0.15;
          if (rec.lastMetalness !== nextMetal) {
            obj.material.metalness = nextMetal;
            rec.lastMetalness = nextMetal;
          }
          const opacity = entity.renderable.opacity ?? 1;
          const transparent = opacity < 1 || Boolean(entity.renderable.textureUrl);
          if (rec.lastOpacity !== opacity) {
            obj.material.opacity = opacity;
            rec.lastOpacity = opacity;
          }
          if (rec.lastTransparent !== transparent) {
            obj.material.transparent = transparent;
            rec.lastTransparent = transparent;
          }

          const nextTexUrl = entity.renderable.textureUrl;
          const nextPixelated = Boolean(entity.renderable.pixelated);
          if (nextTexUrl !== rec.textureUrl || nextPixelated !== Boolean(rec.pixelated)) {
            rec.textureUrl = nextTexUrl;
            rec.pixelated = nextPixelated;
            if (!nextTexUrl) {
              if (rec.characterRig) {
      disposeCharacterRig(rec.characterRig);
      rec.characterRig = undefined;
    }

    if (rec.splineRoadRig) {
      disposeSplineRoadRig(rec.splineRoadRig);
      rec.splineRoadRig = undefined;
    }

    if (rec.waterRig) {
      disposeWaterRig(rec.waterRig);
      rec.waterRig = undefined;
    }

    if (rec.clonedTexture) {
                rec.clonedTexture.dispose();
                rec.clonedTexture = undefined;
              }
              obj.material.map = null;
              obj.material.needsUpdate = true;
            } else {
              const cachedTex = this.textureCache.get(nextTexUrl);
              if (cachedTex) {
                this.applyTextureToRecord(
                  rec,
                  cachedTex,
                  nextPixelated,
                  entity.renderable.spriteSheet
                );
              } else {
                this.loadTextureAsync(nextTexUrl);
              }
            }
          }

          // スプライトシート UV アニメーション進行
          const sheet = entity.renderable.spriteSheet;
          if (sheet && nextTexUrl) {
            if (!rec.clonedTexture) {
              const cachedTex = this.textureCache.get(nextTexUrl);
              if (cachedTex) {
                this.applyTextureToRecord(rec, cachedTex, nextPixelated, sheet);
              }
            }
            if (rec.characterRig) {
      disposeCharacterRig(rec.characterRig);
      rec.characterRig = undefined;
    }

    if (rec.splineRoadRig) {
      disposeSplineRoadRig(rec.splineRoadRig);
      rec.splineRoadRig = undefined;
    }

    if (rec.waterRig) {
      disposeWaterRig(rec.waterRig);
      rec.waterRig = undefined;
    }

    if (rec.clonedTexture) {
              if (sheet.playing) {
                const fps = Math.max(0.1, sheet.fps ?? 8);
                rec.spriteTime += dt;
                const frameOffset = Math.floor(rec.spriteTime * fps);
                const targetFrame = sheet.frame + frameOffset;
                if (targetFrame !== rec.lastSpriteFrame) {
                  this.applySpriteUV(rec.clonedTexture, sheet, targetFrame);
                  rec.lastSpriteFrame = targetFrame;
                }
              } else if (sheet.frame !== rec.lastSpriteFrame) {
                rec.spriteTime = 0;
                this.applySpriteUV(rec.clonedTexture, sheet, sheet.frame);
                rec.lastSpriteFrame = sheet.frame;
              }
            }
          }
        }

        // glTF AnimationMixer 更新
        if (rec.mixer) {
          this.syncModelAnimationClip(rec, entity);
          rec.mixer.update(dt * (entity.renderable.animationSpeed ?? 1));
        }
      }
    }

    for (const id of Array.from(this.entityMeshes.keys())) {
      if (!activeIndividualIds.has(id)) {
        this.removeEntityMesh(id);
      }
    }

    this.instancedEntityBounds.clear();
    this.syncVoxelBatches(batchedByPreset);
    this.syncStaticPrimitiveBatches(staticBatched);
    this.syncColliderDebug(scene);
    this.syncSplineHandles(scene);

    if (this.selectionBoxes.length > 0) {
      for (const box of this.selectionBoxes) {
        box.update();
      }
    }
  }

  private syncModelAnimationClip(rec: EntityMeshRecord, entity: Entity): void {
    if (!rec.mixer || !rec.modelUrl) return;
    const cached = this.modelCache.get(rec.modelUrl);
    if (!cached || cached.animations.length === 0) return;

    const requested = entity.renderable.animationClip;
    if (!requested) {
      if (rec.activeAction) {
        rec.activeAction.stop();
        rec.activeAction = undefined;
        rec.activeClipName = undefined;
      }
      return;
    }

    if (rec.activeClipName === requested) return;

    const clip =
      cached.animations.find((c) => c.name === requested) ?? cached.animations[0];
    if (!clip) return;

    rec.activeAction?.fadeOut(0.15);
    const nextAction = rec.mixer.clipAction(clip);
    nextAction.reset().fadeIn(0.15).play();
    rec.activeAction = nextAction;
    rec.activeClipName = requested;
  }

  private createEntityMesh(entity: Entity): EntityMeshRecord {
    const { width, height, depth } = entity.transform;
    const {
      type,
      color,
      emissive,
      emissiveIntensity,
      opacity,
      modelUrl,
      textureUrl,
      pixelated,
      spriteSheet,
    } = entity.renderable;
    const castShadow = entity.renderable.castShadow ?? true;
    const receiveShadow = entity.renderable.receiveShadow ?? true;

    if (type === 'empty') {
      const group = new THREE.Group();
      group.userData.entityId = entity.id;
      const axes = new THREE.AxesHelper(0.9);
      axes.userData.isEmptyHelper = true;
      axes.userData.entityId = entity.id;
      axes.visible = this.selectedEntityIds.has(entity.id);
      group.add(axes);
      return {
        object: group,
        renderType: type,
        width,
        height,
        depth,
        spriteTime: 0,
        lastSpriteFrame: -1,
      };
    }

    if (type === 'pointLight') {
      const group = new THREE.Group();
      group.userData.entityId = entity.id;

      const light = new THREE.PointLight(
        color,
        entity.renderable.lightIntensity ?? 14,
        entity.renderable.lightDistance ?? 18,
        1.5
      );
      group.add(light);

      const bulbGeo = this.getSharedGeometry('sphere3d', 0.45, 0.45, 0.45);
      const bulbMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 2.2,
      });
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.userData.entityId = entity.id;
      bulb.userData.usesSharedGeometry = true;
      group.add(bulb);

      return {
        object: group,
        renderType: type,
        width,
        height,
        depth,
        spriteTime: 0,
        lastSpriteFrame: -1,
      };
    }

    if (type === 'character3d') {
      const rig = buildCharacterRig(entity.renderable.character, height, {
        entityId: entity.id,
        castShadow,
        receiveShadow,
      });
      return {
        object: rig.root,
        renderType: type,
        characterSignature: getCharacterSignature(entity.renderable.character),
        characterRig: rig,
        characterAnimTime: 0,
        width,
        height,
        depth,
        spriteTime: 0,
        lastSpriteFrame: -1,
      };
    }

    if (this.realisticWater && isWaterEntity(entity)) {
      const waterRig = buildRealisticWaterRig(entity);
      return {
        object: waterRig.mesh,
        renderType: type,
        width,
        height,
        depth,
        spriteTime: 0,
        lastSpriteFrame: -1,
        waterRig,
        isWaterMesh: true,
      };
    }

    if (type === 'splineRoad3d' && entity.renderable.splineRoad) {
      const roadRig = buildSplineRoadMesh(entity.renderable.splineRoad, {
        entityId: entity.id,
        receiveShadow,
      });
      return {
        object: roadRig.group,
        renderType: type,
        splineRoadSignature: getSplineRoadSignature(entity.renderable.splineRoad),
        splineRoadRig: roadRig,
        width,
        height,
        depth,
        spriteTime: 0,
        lastSpriteFrame: -1,
      };
    }

    if (type === 'model3d' && modelUrl) {
      const container = new THREE.Group();
      container.userData.entityId = entity.id;

      const rec: EntityMeshRecord = {
        object: container,
        renderType: type,
        modelUrl,
        width,
        height,
        depth,
        spriteTime: 0,
        lastSpriteFrame: -1,
      };

      const cached = this.modelCache.get(modelUrl);
      if (cached) {
        this.attachClonedModel(rec, cached, entity, castShadow, receiveShadow);
      } else {
        const placeholderGeo = this.getSharedGeometry('box3d', width, height, depth, 0);
        const placeholderMat = new THREE.MeshStandardMaterial({
          color,
          wireframe: true,
        });
        const placeholder = new THREE.Mesh(placeholderGeo, placeholderMat);
        placeholder.userData.entityId = entity.id;
        placeholder.userData.isPlaceholder = true;
        placeholder.userData.usesSharedGeometry = true;
        container.add(placeholder);
        this.loadModelAsync(modelUrl, entity, castShadow, receiveShadow);
      }

      return rec;
    }

    const blockPreset = entity.renderable.blockPreset;
    const useVoxelPreset = Boolean(blockPreset && this.voxelPack && type === 'box3d');
    const surfaceKind =
      !useVoxelPreset && this.realisticEnvironment && this.surfacePack
        ? detectSurfaceKind(entity)
        : null;
    const surfacePair =
      surfaceKind && this.surfacePack
        ? (() => {
            const rep = computeTileRepeat(surfaceKind, width, depth);
            return this.surfacePack.getPair(surfaceKind, rep.rx, rep.ry);
          })()
        : null;
    const geometry = this.getSharedGeometry(
      type,
      width,
      height,
      depth,
      useVoxelPreset ? 0 : entity.renderable.roundness
    );
    const material: THREE.Material | THREE.Material[] = useVoxelPreset
      ? this.voxelPack!.materials[blockPreset!]
      : new THREE.MeshStandardMaterial({
          color,
          emissive: emissive ?? '#000000',
          emissiveIntensity: emissiveIntensity ?? 0,
          roughness: Math.min(
            1,
            (entity.renderable.roughness ?? 0.45) + (surfacePair?.roughnessBoost ?? 0)
          ),
          metalness: entity.renderable.metalness ?? 0.15,
          transparent: (opacity ?? 1) < 1 || Boolean(textureUrl),
          opacity: opacity ?? 1,
          side: type === 'plane2d' ? THREE.DoubleSide : THREE.FrontSide,
          ...(surfacePair
            ? {
                map: surfacePair.map,
                bumpMap: surfacePair.bumpMap,
                bumpScale: surfacePair.bumpScale,
              }
            : {}),
        });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = type !== 'plane2d' && castShadow;
    mesh.receiveShadow = receiveShadow;
    mesh.userData.entityId = entity.id;
    mesh.userData.usesSharedGeometry = true;
    mesh.userData.usesSharedMaterial = useVoxelPreset;

    const rec: EntityMeshRecord = {
      object: mesh,
      renderType: type,
      textureUrl,
      blockPreset: useVoxelPreset ? blockPreset : undefined,
      roundness: entity.renderable.roundness,
      pixelated,
      surfaceKind,
      width,
      height,
      depth,
      spriteTime: 0,
      lastSpriteFrame: -1,
    };

    if (textureUrl) {
      const cachedTex = this.textureCache.get(textureUrl);
      if (cachedTex) {
        this.applyTextureToRecord(rec, cachedTex, Boolean(pixelated), spriteSheet);
      } else {
        this.loadTextureAsync(textureUrl);
      }
    }

    return rec;
  }

  private attachClonedModel(
    rec: EntityMeshRecord,
    cached: CachedModel,
    entity: Entity,
    castShadow: boolean,
    receiveShadow: boolean
  ): void {
    const cloned = cached.scene.clone(true);
    cloned.userData.entityId = entity.id;
    cloned.userData.isClonedModel = true;
    cloned.traverse((child) => {
      child.userData.entityId = entity.id;
      child.userData.isClonedModel = true;
      if (child instanceof THREE.Mesh) {
        child.castShadow = castShadow;
        child.receiveShadow = receiveShadow;
      }
    });
    rec.object.add(cloned);

    if (cached.animations.length > 0) {
      rec.mixer = new THREE.AnimationMixer(cloned);
      this.syncModelAnimationClip(rec, entity);
    }
  }

  private loadModelAsync(
    url: string,
    entity: Entity,
    castShadow: boolean,
    receiveShadow: boolean
  ): void {
    if (this.loadingModels.has(url)) {
      return;
    }
    this.loadingModels.add(url);

    this.gltfLoader.load(
      url,
      (gltf) => {
        this.loadingModels.delete(url);
        const cached: CachedModel = {
          scene: gltf.scene,
          animations: gltf.animations ?? [],
        };
        this.modelCache.set(url, cached);

        for (const [id, rec] of this.entityMeshes.entries()) {
          if (
            rec.renderType === 'model3d' &&
            rec.modelUrl === url &&
            rec.object instanceof THREE.Group
          ) {
            for (const child of [...rec.object.children]) {
              if (child.userData.isPlaceholder) {
                this.disposeObject(child);
                rec.object.remove(child);
              }
            }
            this.attachClonedModel(rec, cached, { ...entity, id }, castShadow, receiveShadow);
          }
        }
        if (this.selectedEntityIds.has(entity.id)) {
          this.updateSelectionHelpers();
        }
      },
      undefined,
      () => {
        this.loadingModels.delete(url);
      }
    );
  }

  private removeEntityMesh(entityId: string): void {
    const rec = this.entityMeshes.get(entityId);
    if (!rec) return;

    if (this.attachedEntityId === entityId && this.activeSplinePointIndex === null) {
      this.transformControls?.detach();
      this.attachedEntityId = null;
    }

    if (rec.mixer) {
      rec.mixer.stopAllAction();
      rec.mixer.uncacheRoot(rec.object);
      rec.mixer = undefined;
    }

    if (rec.characterRig) {
      disposeCharacterRig(rec.characterRig);
      rec.characterRig = undefined;
    }

    if (rec.splineRoadRig) {
      disposeSplineRoadRig(rec.splineRoadRig);
      rec.splineRoadRig = undefined;
    }

    if (rec.waterRig) {
      disposeWaterRig(rec.waterRig);
      rec.waterRig = undefined;
    }

    if (rec.clonedTexture) {
      rec.clonedTexture.dispose();
      rec.clonedTexture = undefined;
    }

    this.threeScene.remove(rec.object);
    this.disposeObject(rec.object);
    this.entityMeshes.delete(entityId);
  }

  /**
   * 共有キャッシュ（modelCache の clone(true) や geometryCache）の原本リソースを
   * 誤って破棄しないように保護する。
   */
  private disposeObject(object: THREE.Object3D, forceDisposeShared = false): void {
    object.traverse((child) => {
      if (!forceDisposeShared && child.userData?.isClonedModel) {
        return;
      }
      if (child instanceof THREE.Mesh) {
        if (forceDisposeShared || !child.userData?.usesSharedGeometry) {
          child.geometry?.dispose();
        }
        if (forceDisposeShared || !child.userData?.usesSharedMaterial) {
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => m.dispose());
          } else {
            child.material?.dispose();
          }
        }
      }
    });
  }

  private syncParticles(particles: readonly Particle[]): void {
    if (!this.particleMesh) return;

    const count = Math.min(particles.length, MAX_PARTICLES);
    this.particleMesh.count = count;

    for (let i = 0; i < count; i++) {
      const p = particles[i];
      this.tempPos.set(p.x, p.y, p.z);
      this.tempScale.set(p.size, p.size, p.size);
      this.tempMatrix.compose(this.tempPos, this.tempQuat, this.tempScale);
      this.particleMesh.setMatrixAt(i, this.tempMatrix);
      this.tempColor.set(p.color);
      this.particleMesh.setColorAt(i, this.tempColor);
    }

    if (count > 0) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  render(
    scene: Scene,
    particles: readonly Particle[],
    dt: number,
    interpolation?: RenderInterpolation
  ): void {
    if (!this.renderer) return;

    this.fpsAccum += dt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.4) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    this.syncEnvironment(scene);
    this.syncEntities(scene, dt, interpolation);
    this.syncParticles(particles);

    const shakeOffset = this.syncCamera(scene, dt, interpolation);
    this.syncWorldHpBars(scene);
    this.syncBuildPreview(scene);
    this.syncSafeZoneVisual(scene, dt);
    this.syncBotThoughtBubbles(scene, dt);
    this.syncXRayOverlay(scene, dt);
    if (this.skyDomeAssets) {
      this.skyDomeAssets.mesh.position.copy(this.activeCamera.position);
      updateSkyDomeUniforms(this.skyDomeAssets, this.waterTime, this.skyShaderLab);
    }
    const hasShake = shakeOffset.lengthSq() > 0;

    if (hasShake) {
      this.activeCamera.position.add(shakeOffset);
    }

    this.renderer.info.reset();
    if (this.bloomEnabled && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.threeScene, this.activeCamera);
    }

    // 一時的なシェイクオフセットを戻して OrbitControls 等のカメラ座標ドリフトを防ぐ
    if (hasShake) {
      this.activeCamera.position.sub(shakeOffset);
    }
  }

  dispose(): void {
    if (this.renderer) {
      this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
      this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove);
      this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
      this.renderer.domElement.removeEventListener('pointercancel', this.handlePointerCancel);
      this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenu);
    }
    window.removeEventListener('mousemove', this.handleFpsMouseMove);
    window.removeEventListener('keydown', this.handleShoulderKey);
    this.disposeShoulderHero();
    this.hemiLight = null;
    this.rimLight = null;
    this.disposeGroupMeshes(this.fpsWeaponGroup);
    this.fpsWeaponGroup = null;
    this.disposeGroupMeshes(this.gliderMesh);
    this.gliderMesh = null;
    for (const batch of this.staticBatches.values()) {
      this.threeScene.remove(batch.mesh);
      batch.material.dispose();
    }
    this.staticBatches.clear();

    if (this.voxelHighlightBox) {
      this.threeScene.remove(this.voxelHighlightBox);
      this.voxelHighlightBox.geometry.dispose();
      if (Array.isArray(this.voxelHighlightBox.material)) {
        this.voxelHighlightBox.material.forEach((m) => m.dispose());
      } else {
        this.voxelHighlightBox.material.dispose();
      }
      this.voxelHighlightBox = null;
    }

    this.voxelPack?.dispose();
    this.voxelPack = null;

    this.surfacePack?.dispose();
    this.surfacePack = null;

    this.threeScene.environment = null;
    if (this.envMapTarget) {
      this.envMapTarget.dispose();
      this.envMapTarget = null;
    }

    if (this.skyDomeAssets) {
      this.threeScene.remove(this.skyDomeAssets.mesh);
      disposeSkyDomeAssets(this.skyDomeAssets);
      this.skyDomeAssets = null;
    }

    this.transformControls?.detach();
    if (this.transformHelper) {
      this.threeScene.remove(this.transformHelper);
      this.transformHelper = null;
    }
    this.transformControls?.dispose();
    this.transformControls = null;

    this.orbitControls?.dispose();
    this.orbitControls = null;

    for (const box of this.selectionBoxes) {
      this.threeScene.remove(box);
      box.dispose();
    }
    this.selectionBoxes = [];

    for (const batch of this.voxelBatches.values()) {
      this.threeScene.remove(batch.mesh);
    }
    this.voxelBatches.clear();
    this.instancedEntityBounds.clear();

    this.threeScene.remove(this.colliderDebugGroup);
    for (const rec of this.colliderDebugMap.values()) {
      this.colliderDebugGroup.remove(rec.obj);
    }
    this.colliderDebugMap.clear();
    this.threeScene.remove(this.worldHpBarGroup);
    for (const rig of this.worldHpBarMap.values()) {
      this.worldHpBarGroup.remove(rig.group);
      rig.hpMat.dispose();
    }
    this.worldHpBarMap.clear();
    this.hpBarPlaneGeo.dispose();
    this.hpBarBgMat.dispose();
    this.hpBarShieldMat.dispose();
    this.threeScene.remove(this.buildGhostGroup);
    this.buildGhostBoxGeo.dispose();
    this.buildGhostEdgesGeo.dispose();
    this.buildGhostFillMat.dispose();
    this.buildGhostWireMat.dispose();
    this.threeScene.remove(this.buildGridHelper);
    this.buildGridHelper.geometry.dispose();
    if (Array.isArray(this.buildGridHelper.material)) {
      this.buildGridHelper.material.forEach((m) => m.dispose());
    } else {
      this.buildGridHelper.material.dispose();
    }
    this.threeScene.remove(this.safeZoneMesh);
    this.safeZoneGeo.dispose();
    this.safeZoneMat.dispose();
    if (this.safeZoneTex) {
      this.safeZoneTex.dispose();
      this.safeZoneTex = null;
    }
    this.threeScene.remove(this.safeZoneRingMesh);
    this.safeZoneRingGeo.dispose();
    this.safeZoneRingMat.dispose();
    this.threeScene.remove(this.botBubbleGroup);
    this.botBubbleMap.clear();
    for (const mat of this.botBubbleMaterials.values()) {
      mat.map?.dispose();
      mat.dispose();
    }
    this.botBubbleMaterials.clear();
    this.threeScene.remove(this.xrayGroup);
    this.xrayVectorGeo.dispose();
    this.xrayVectorMat.dispose();
    this.xrayRayGeo.dispose();
    this.xrayRayMat.dispose();
    this.xrayHitGeo.dispose();
    this.xrayHitMat.dispose();
    this.xrayGridHelper.geometry.dispose();
    if (Array.isArray(this.xrayGridHelper.material)) {
      this.xrayGridHelper.material.forEach((m) => m.dispose());
    } else {
      this.xrayGridHelper.material.dispose();
    }
    this.threeScene.remove(this.splineHandleGroup);
    this.splineHandleMeshes = [];
    this.splineHandleGeo.dispose();
    this.splineHandleNormalMat.dispose();
    this.splineHandleAntiGravMat.dispose();
    this.splineHandleActiveMat.dispose();
    this.debugBoxEdgesGeo.dispose();
    this.debugSphereGeo.dispose();
    this.debugCapsuleGeo.dispose();
    this.debugSolidMat.dispose();
    this.debugTriggerMat.dispose();
    this.debugSphereSolidMat.dispose();
    this.debugSphereTriggerMat.dispose();

    for (const id of Array.from(this.entityMeshes.keys())) {
      this.removeEntityMesh(id);
    }

    // レンダラー完全破棄時のみキャッシュ原本リソースを解放
    for (const cached of this.modelCache.values()) {
      this.disposeObject(cached.scene, true);
    }
    this.modelCache.clear();

    for (const texture of this.textureCache.values()) {
      texture.dispose();
    }
    this.textureCache.clear();

    for (const geometry of this.geometryCache.values()) {
      geometry.dispose();
    }
    this.geometryCache.clear();

    if (this.shadowFloor) {
      this.shadowFloor.geometry.dispose();
      if (Array.isArray(this.shadowFloor.material)) {
        this.shadowFloor.material.forEach((m) => m.dispose());
      } else {
        this.shadowFloor.material.dispose();
      }
      this.threeScene.remove(this.shadowFloor);
      this.shadowFloor = null;
    }

    if (this.particleMesh) {
      this.threeScene.remove(this.particleMesh);
      this.particleMesh.geometry.dispose();
      if (Array.isArray(this.particleMesh.material)) {
        this.particleMesh.material.forEach((m) => m.dispose());
      } else {
        this.particleMesh.material.dispose();
      }
      this.particleMesh = null;
    }

    this.composer?.dispose();
    this.composer = null;

    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
      this.renderer = null;
    }
  }
}
