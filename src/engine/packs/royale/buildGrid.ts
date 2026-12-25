import type { CollisionEvent } from '../../physics/Collision';
import type { Vec3 } from '../../physics/Raycast';
import {
  createEntity,
  type Entity,
  type EntityComponentData,
  getComponent,
  setComponent,
} from '../../core/Entity';
import type { GameContext } from '../../core/GameContext';
import { basisToEulerXYZ } from '../../core/Path';
import type { HealthBehavior } from '../../core/behaviors/health';
import type { BehaviorPlugin, BehaviorStepSharedState } from '../../core/behaviors/types';

export type BuildPieceMode = 'wall' | 'floor' | 'ramp';
export type BuildMaterialTag = 'wood' | 'stone' | 'metal';
export type BuildPreviewReason =
  | 'ok'
  | 'occupied'
  | 'insufficient_material'
  | 'out_of_range'
  | 'inactive';

export interface BuildMaterialSpec {
  color: string;
  emissive: string;
  maxHp: number;
  damageParticle: string;
  label: string;
}

export const BUILD_MATERIAL_SPECS: Readonly<Record<BuildMaterialTag, BuildMaterialSpec>> = {
  wood: {
    color: '#a16207',
    emissive: '#78350f',
    maxHp: 150,
    damageParticle: '#d97706',
    label: 'Wood (木)',
  },
  stone: {
    color: '#64748b',
    emissive: '#334155',
    maxHp: 300,
    damageParticle: '#94a3b8',
    label: 'Stone (石)',
  },
  metal: {
    color: '#475569',
    emissive: '#1e293b',
    maxHp: 500,
    damageParticle: '#38bdf8',
    label: 'Metal (鉄)',
  },
};

export interface BuildSnapPlacement {
  gx: number;
  gy: number;
  gz: number;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  rotationX: number;
  rotationY: number;
  rotationZ: number;
  yawStep: number;
  mode: BuildPieceMode;
  slotKey: string;
}

export interface BuildGridBehavior extends EntityComponentData {
  enabled: boolean;
  active?: boolean;
  cellSize: number;
  wallHeight: number;
  maxDistance: number;
  mode: BuildPieceMode;
  materialTag: BuildMaterialTag;
  costVariable?: string;
  costAmount: number;
  buildKey: string;
  rotateKey: string;
  toggleKey?: string;
  showGridOverlay: boolean;
  rotateSteps?: number;
  previewValid?: boolean;
  previewReason?: BuildPreviewReason;
  previewKey?: string;
  previewPlacement?: BuildSnapPlacement;
}

export type BuildGridConfig = BuildGridBehavior;

export interface BuildPieceMeta extends EntityComponentData {
  slotKey: string;
  mode: BuildPieceMode;
  materialTag: BuildMaterialTag;
  gx: number;
  gy: number;
  gz: number;
}

const WALL_THICKNESS = 0.35;
const SLAB_THICKNESS = 0.3;

/**
 * ワールド座標とカメラ yaw から 4m×3m グリッドスナップ配置・回転を算出する。
 * ramp は Three.js Euler('XYZ') に厳密一致するよう basisToEulerXYZ で姿勢を計算する。
 */
export function computeBuildSnap(
  hit: Vec3,
  cameraYaw: number,
  config: Pick<BuildGridBehavior, 'cellSize' | 'wallHeight' | 'mode' | 'rotateSteps'>
): BuildSnapPlacement {
  const cellSize = Math.max(1, config.cellSize || 4);
  const wallHeight = Math.max(1, config.wallHeight || 3);
  const mode = config.mode;
  const extraSteps = config.rotateSteps ?? 0;

  const gx = Math.round(hit.x / cellSize) * cellSize;
  const gz = Math.round(hit.z / cellSize) * cellSize;
  const gy = Math.floor((hit.y + 0.05) / wallHeight) * wallHeight;

  const baseStep = Math.round(cameraYaw / (Math.PI * 0.5));
  const yawStep = (((baseStep + extraSteps) % 4) + 4) % 4;
  const rotationY = yawStep * (Math.PI * 0.5);

  if (mode === 'floor') {
    const x = gx;
    const y = gy + SLAB_THICKNESS * 0.5;
    const z = gz;
    return {
      gx,
      gy,
      gz,
      x,
      y,
      z,
      width: cellSize,
      height: SLAB_THICKNESS,
      depth: cellSize,
      rotationX: 0,
      rotationY: 0,
      rotationZ: 0,
      yawStep,
      mode,
      slotKey: `floor:${gx}:${gy}:${gz}`,
    };
  }

  if (mode === 'ramp') {
    const slopeLen = Math.hypot(cellSize, wallHeight);
    const pitch = Math.atan2(wallHeight, cellSize);
    const sinY = Math.sin(rotationY);
    const cosY = Math.cos(rotationY);
    const sinP = Math.sin(pitch);
    const cosP = Math.cos(pitch);

    // 水平前向き vector = (-sinY, 0, -cosY), 水平右向き = (cosY, 0, -sinY)
    const fFlatX = -sinY;
    const fFlatZ = -cosY;
    const fx = fFlatX * cosP;
    const fy = sinP;
    const fz = fFlatZ * cosP;
    const ux = -fFlatX * sinP;
    const uy = cosP;
    const uz = -fFlatZ * sinP;
    const rx = cosY;
    const ry = 0;
    const rz = -sinY;
    const euler = basisToEulerXYZ(rx, ry, rz, ux, uy, uz, fx, fy, fz);

    return {
      gx,
      gy,
      gz,
      x: gx,
      y: gy + wallHeight * 0.5,
      z: gz,
      width: cellSize,
      height: SLAB_THICKNESS,
      depth: slopeLen,
      rotationX: euler.rotationX,
      rotationY: euler.rotationY,
      rotationZ: euler.rotationZ,
      yawStep,
      mode,
      slotKey: `ramp:${gx}:${gy}:${gz}`,
    };
  }

  // wall: カメラ向き側のセル端に配置（向かい合わせの二重配置を slotKey 正規化で防止）
  const offsetX = -Math.sin(rotationY) * (cellSize * 0.5);
  const offsetZ = -Math.cos(rotationY) * (cellSize * 0.5);
  const x = gx + offsetX;
  const y = gy + wallHeight * 0.5;
  const z = gz + offsetZ;
  const slotKey = `wall:${Math.round(x * 10)}:${Math.round(y * 10)}:${Math.round(z * 10)}:${yawStep % 2}`;

  return {
    gx,
    gy,
    gz,
    x,
    y,
    z,
    width: cellSize,
    height: wallHeight,
    depth: WALL_THICKNESS,
    rotationX: 0,
    rotationY,
    rotationZ: 0,
    yawStep,
    mode,
    slotKey,
  };
}

function resolveBuildTarget(builder: Entity, config: BuildGridBehavior, ctx: GameContext): Vec3 {
  const maxDist = Math.max(2, config.maxDistance || 14);
  const aim = ctx.getCameraAimRay?.();
  if (aim) {
    const hit = ctx.raycast?.(aim.origin, aim.direction, {
      maxDistance: maxDist,
      excludeIds: [builder.id],
      excludeTriggers: true,
    });
    if (hit) {
      return hit.point;
    }
    const fallDist = Math.min(maxDist * 0.65, Math.max(config.cellSize * 1.5, 6));
    return {
      x: aim.origin.x + aim.direction.x * fallDist,
      y: Math.max(0, aim.origin.y + aim.direction.y * fallDist),
      z: aim.origin.z + aim.direction.z * fallDist,
    };
  }

  const yaw = ctx.getCameraYaw();
  const forwardDist = Math.min(maxDist, Math.max(config.cellSize * 1.5, 6));
  return {
    x: builder.transform.x - Math.sin(yaw) * forwardDist,
    y: Math.max(0, builder.transform.y - builder.transform.height * 0.5),
    z: builder.transform.z - Math.cos(yaw) * forwardDist,
  };
}

function hasOccupiedSlot(ctx: GameContext, slotKey: string): boolean {
  for (const ent of ctx.scene.findByComponent('buildPiece')) {
    const meta = getComponent<BuildPieceMeta>(ent, 'buildPiece');
    if (meta && meta.slotKey === slotKey) {
      return true;
    }
  }
  return false;
}

export function spawnBuildPiece(
  placement: BuildSnapPlacement,
  materialTag: BuildMaterialTag,
  ctx: GameContext
): Entity {
  const spec = BUILD_MATERIAL_SPECS[materialTag] ?? BUILD_MATERIAL_SPECS.wood;
  const modeLabel =
    placement.mode === 'wall' ? 'Wall' : placement.mode === 'floor' ? 'Floor' : 'Ramp';

  const health: HealthBehavior = {
    maxHp: spec.maxHp,
    hp: spec.maxHp,
    maxShield: 0,
    shield: 0,
    team: 'neutral',
    invincibleTime: 0,
    destroyOnZero: true,
    damageParticle: spec.damageParticle,
    showWorldHpBar: true,
  };

  const pieceMeta: BuildPieceMeta = {
    slotKey: placement.slotKey,
    mode: placement.mode,
    materialTag,
    gx: placement.gx,
    gy: placement.gy,
    gz: placement.gz,
  };

  const piece = createEntity({
    name: `Build${modeLabel}_${materialTag}`,
    tag: 'build_piece',
    transform: {
      x: placement.x,
      y: placement.y,
      z: placement.z,
      width: placement.width,
      height: placement.height,
      depth: placement.depth,
      rotationX: placement.rotationX,
      rotationY: placement.rotationY,
      rotationZ: placement.rotationZ,
    },
    renderable: {
      type: 'box3d',
      color: spec.color,
      emissive: spec.emissive,
      emissiveIntensity: 0.08,
      roughness: materialTag === 'metal' ? 0.35 : 0.78,
      metalness: materialTag === 'metal' ? 0.7 : 0.05,
    },
    isStatic: true,
    colliderShape: 'box',
    components: {
      health,
      buildPiece: pieceMeta,
    },
  });

  ctx.scene.add(piece);
  ctx.particles.emit({
    x: placement.x,
    y: placement.y,
    z: placement.z,
    color: spec.damageParticle,
    count: 10,
    spreadZ: 2.5,
  });
  ctx.sound.playTone(260, 420, 0.08, 'triangle', 0.14);
  return piece;
}

export function createBuildGridPlugin(): BehaviorPlugin {
  let lastHudMode: string | null = null;

  return {
    key: 'buildGrid',
    phase: 'combat_build',
    reset(): void {
      lastHudMode = null;
    },
    update(
      ctx: GameContext,
      _dt: number,
      _collisions: CollisionEvent[],
      _shared: BehaviorStepSharedState
    ): void {
      for (const builder of ctx.scene.findByComponent('buildGrid')) {
        const cfg = getComponent<BuildGridBehavior>(builder, 'buildGrid');
        if (!cfg) continue;

        let active = cfg.active !== false;
        let mode: BuildPieceMode = cfg.mode;
        let rotateSteps = cfg.rotateSteps ?? 0;

        if (!cfg.enabled) {
          if (cfg.previewPlacement || cfg.previewValid) {
            setComponent<BuildGridBehavior>(builder, 'buildGrid', {
              ...cfg,
              previewValid: false,
              previewReason: 'inactive',
              previewPlacement: undefined,
            });
          }
          continue;
        }

        const toggleKey = cfg.toggleKey ?? 'KeyQ';
        if (toggleKey && ctx.input.wasPressed(toggleKey)) {
          active = !active;
        }

        if (active) {
          if (ctx.input.wasPressed('KeyZ')) mode = 'wall';
          if (ctx.input.wasPressed('KeyX')) mode = 'floor';
          if (ctx.input.wasPressed('KeyC')) mode = 'ramp';
          if (cfg.rotateKey && ctx.input.wasPressed(cfg.rotateKey)) {
            rotateSteps = (rotateSteps + 1) % 4;
          }
        }

        const hudModeLabel = active ? mode : 'combat';
        if (builder.tag === 'player' && lastHudMode !== hudModeLabel) {
          lastHudMode = hudModeLabel;
          ctx.setVariable('build_mode', hudModeLabel);
        }

        if (!active) {
          setComponent<BuildGridBehavior>(builder, 'buildGrid', {
            ...cfg,
            active,
            mode,
            rotateSteps,
            previewValid: false,
            previewReason: 'inactive',
            previewPlacement: undefined,
          });
          continue;
        }

        const hitPoint = resolveBuildTarget(builder, cfg, ctx);
        const dist = Math.hypot(
          hitPoint.x - builder.transform.x,
          hitPoint.y - builder.transform.y,
          hitPoint.z - builder.transform.z
        );
        const placement = computeBuildSnap(hitPoint, ctx.getCameraYaw(), {
          cellSize: cfg.cellSize,
          wallHeight: cfg.wallHeight,
          mode,
          rotateSteps,
        });

        const costVar = cfg.costVariable?.trim();
        const costAmt = Math.max(0, cfg.costAmount ?? 0);
        const currentMat = costVar ? Number(ctx.getVariable(costVar) ?? 0) : Infinity;
        const safeMat = Number.isFinite(currentMat) ? currentMat : 0;

        let previewReason: BuildPreviewReason = 'ok';
        if (dist > Math.max(2, cfg.maxDistance || 14) + cfg.cellSize * 0.5) {
          previewReason = 'out_of_range';
        } else if (hasOccupiedSlot(ctx, placement.slotKey)) {
          previewReason = 'occupied';
        } else if (costVar && costAmt > 0 && safeMat < costAmt) {
          previewReason = 'insufficient_material';
        }

        const previewValid = previewReason === 'ok';
        if (cfg.buildKey && ctx.input.wasPressed(cfg.buildKey)) {
          if (previewValid) {
            if (costVar && costAmt > 0) {
              ctx.setVariable(costVar, safeMat - costAmt);
            }
            spawnBuildPiece(placement, cfg.materialTag, ctx);
            previewReason = 'occupied';
          } else if (previewReason === 'insufficient_material') {
            ctx.sound.playTone(180, 110, 0.16, 'sawtooth', 0.15);
            if (builder.tag === 'player') {
              ctx.setVariable(
                'build_status',
                `資材不足 (${costVar}: ${safeMat}/${costAmt})`
              );
            }
          } else if (previewReason === 'occupied') {
            ctx.sound.playTone(220, 180, 0.08, 'triangle', 0.1);
          }
        }

        setComponent<BuildGridBehavior>(builder, 'buildGrid', {
          ...cfg,
          active,
          mode,
          rotateSteps,
          previewValid: previewReason === 'ok',
          previewReason,
          previewKey: placement.slotKey,
          previewPlacement: placement,
        });
      }
    },
  };
}
