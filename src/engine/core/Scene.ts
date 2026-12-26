import type { BgmPreset, SfxSlot } from '../audio/SoundManager';
import {
  type ColliderShape,
  type Entity,
  type EntityComponentMap,
  type Transform,
  type Renderable,
  createEntity,
  cloneEntity,
  generateEntityId,
} from './Entity';
import { type UIWidget, createUIWidget } from './UIWidget';

export type SkyPreset = 'none' | 'morning' | 'day' | 'sunset' | 'night';

export interface WorldEnvironment {
  backgroundColor: string;
  skyPreset?: SkyPreset;
  bgmPreset?: BgmPreset;
  customBgmUrl?: string;
  customBgmName?: string;
  customSfxUrls?: Partial<Record<SfxSlot, string>>;
  fogEnabled: boolean;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  ambientIntensity: number;
}

export const DEFAULT_ENVIRONMENT: WorldEnvironment = {
  backgroundColor: '#101624',
  skyPreset: 'none',
  bgmPreset: 'none',
  fogEnabled: false,
  fogColor: '#101624',
  fogNear: 18,
  fogFar: 65,
  ambientIntensity: 0.7,
};

export type VariableValue = number | boolean | string;

export interface PrefabDefinition {
  name: string;
  entity: SerializedEntityV2;
}

export interface SerializedEntityV2 {
  id: string;
  name: string;
  tag: string;
  parentId?: string | null;
  transform: Transform;
  renderable: Renderable;
  vx: number;
  vy: number;
  vz: number;
  gravityScale: number;
  isStatic: boolean;
  isTrigger: boolean;
  colliderShape?: ColliderShape;
  friction?: number;
  restitution?: number;
  lockRotations?: boolean;
  components?: EntityComponentMap;
  meta?: Record<string, unknown>;
}

export interface SceneJSON {
  version: 2;
  entities: SerializedEntityV2[];
  environment?: WorldEnvironment;
  uiWidgets?: UIWidget[];
  prefabs?: PrefabDefinition[];
  variables?: Record<string, VariableValue>;
}

interface LegacyEntityV1 {
  id?: string;
  name?: string;
  tag?: string;
  parentId?: string | null;
  x?: number;
  y?: number;
  z?: number;
  width?: number;
  height?: number;
  depth?: number;
  color?: string;
  transform?: Partial<Transform>;
  renderable?: Partial<Renderable>;
  vx?: number;
  vy?: number;
  vz?: number;
  gravityScale?: number;
  isStatic?: boolean;
  isTrigger?: boolean;
  colliderShape?: ColliderShape;
  friction?: number;
  restitution?: number;
  lockRotations?: boolean;
  components?: EntityComponentMap;
  meta?: Record<string, unknown>;
}

interface LegacySceneJSON {
  version?: number;
  entities?: LegacyEntityV1[];
  environment?: Partial<WorldEnvironment>;
  uiWidgets?: UIWidget[];
  prefabs?: PrefabDefinition[];
  variables?: Record<string, VariableValue>;
}

export function serializeEntity(entity: Entity): SerializedEntityV2 {
  return {
    id: entity.id,
    name: entity.name,
    tag: entity.tag,
    ...(entity.parentId ? { parentId: entity.parentId } : {}),
    transform: { ...entity.transform },
    renderable: {
      ...entity.renderable,
      ...(entity.renderable.spriteSheet
        ? { spriteSheet: { ...entity.renderable.spriteSheet } }
        : {}),
      ...(entity.renderable.character
        ? { character: { ...entity.renderable.character } }
        : {}),
      ...(entity.renderable.splineRoad
        ? { splineRoad: structuredClone(entity.renderable.splineRoad) }
        : {}),
      ...(entity.renderable.terrain
        ? { terrain: { ...entity.renderable.terrain } }
        : {}),
    },
    vx: entity.vx,
    vy: entity.vy,
    vz: entity.vz,
    gravityScale: entity.gravityScale,
    isStatic: entity.isStatic,
    isTrigger: entity.isTrigger,
    colliderShape: entity.colliderShape,
    ...(entity.friction !== undefined ? { friction: entity.friction } : {}),
    ...(entity.restitution !== undefined ? { restitution: entity.restitution } : {}),
    ...(entity.lockRotations !== undefined ? { lockRotations: entity.lockRotations } : {}),
    ...(Object.keys(entity.components).length > 0
      ? { components: structuredClone(entity.components) }
      : {}),
    ...(entity.meta ? { meta: structuredClone(entity.meta) } : {}),
  };
}

export class Scene {
  private readonly entities = new Map<string, Entity>();
  private environment: WorldEnvironment = { ...DEFAULT_ENVIRONMENT };
  private readonly uiWidgets = new Map<string, UIWidget>();
  private readonly prefabs = new Map<string, PrefabDefinition>();
  private readonly variables = new Map<string, VariableValue>();

  add(entity: Entity): Entity {
    let target = entity;
    if (!target.id || this.entities.has(target.id)) {
      target = { ...target, id: generateEntityId() };
    }
    this.entities.set(target.id, target);
    return target;
  }

  remove(id: string): boolean {
    const removed = this.entities.delete(id);
    if (removed) {
      // 子要素の親参照を解除（孤児防止）
      for (const ent of this.entities.values()) {
        if (ent.parentId === id) {
          ent.parentId = null;
        }
      }
    }
    return removed;
  }

  get(id: string): Entity | undefined {
    return this.entities.get(id);
  }

  has(id: string): boolean {
    return this.entities.has(id);
  }

  getAll(): Entity[] {
    return Array.from(this.entities.values());
  }

  findByTag(tag: string): Entity[] {
    const result: Entity[] = [];
    for (const entity of this.entities.values()) {
      if (entity.tag === tag) {
        result.push(entity);
      }
    }
    return result;
  }

  findOneByTag(tag: string): Entity | undefined {
    for (const entity of this.entities.values()) {
      if (entity.tag === tag) {
        return entity;
      }
    }
    return undefined;
  }

  findByComponent(componentKey: string): Entity[] {
    const result: Entity[] = [];
    for (const entity of this.entities.values()) {
      if (Object.prototype.hasOwnProperty.call(entity.components, componentKey)) {
        result.push(entity);
      }
    }
    return result;
  }

  // --- 親子階層（Parent / Child）---

  getChildren(parentId: string): Entity[] {
    const children: Entity[] = [];
    for (const entity of this.entities.values()) {
      if (entity.parentId === parentId) {
        children.push(entity);
      }
    }
    return children;
  }

  getDescendants(parentId: string): Entity[] {
    const result: Entity[] = [];
    const queue = this.getChildren(parentId);
    const visited = new Set<string>([parentId]);

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current.id)) continue;
      visited.add(current.id);
      result.push(current);
      queue.push(...this.getChildren(current.id));
    }

    return result;
  }

  /**
   * 親子関係を設定する（循環参照は自動で拒否）。
   */
  setParent(childId: string, parentId: string | null): boolean {
    const child = this.entities.get(childId);
    if (!child) return false;
    if (!parentId) {
      child.parentId = null;
      return true;
    }
    if (childId === parentId || !this.entities.has(parentId)) {
      return false;
    }
    // 循環参照チェック
    const descendants = this.getDescendants(childId);
    if (descendants.some((d) => d.id === parentId)) {
      return false;
    }
    child.parentId = parentId;
    return true;
  }

  /**
   * 親の移動差分をすべての子孫 Entity へ伝播する。
   */
  propagateParentDelta(parentId: string, dx: number, dy: number, dz: number): void {
    if (dx === 0 && dy === 0 && dz === 0) return;
    const descendants = this.getDescendants(parentId);
    for (const child of descendants) {
      child.transform.x += dx;
      child.transform.y += dy;
      child.transform.z += dz;
      child.physicsDirty = true;
    }
  }

  /**
   * 親の移動・回転・スケール差分をすべての子孫 Entity へ伝播する。
   * 回転・スケール変化がない場合は平行移動の高速パスを使う。
   */
  propagateParentTransformDelta(
    parentId: string,
    prev: Pick<
      Transform,
      'x' | 'y' | 'z' | 'rotationX' | 'rotationY' | 'rotationZ' | 'scaleX' | 'scaleY' | 'scaleZ'
    >,
    next: Pick<
      Transform,
      'x' | 'y' | 'z' | 'rotationX' | 'rotationY' | 'rotationZ' | 'scaleX' | 'scaleY' | 'scaleZ'
    >
  ): void {
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const dz = next.z - prev.z;
    const drx = next.rotationX - prev.rotationX;
    const dry = next.rotationY - prev.rotationY;
    const drz = next.rotationZ - prev.rotationZ;
    const hasRot =
      Math.abs(drx) > 1e-6 || Math.abs(dry) > 1e-6 || Math.abs(drz) > 1e-6;
    const hasScale =
      Math.abs(next.scaleX - prev.scaleX) > 1e-6 ||
      Math.abs(next.scaleY - prev.scaleY) > 1e-6 ||
      Math.abs(next.scaleZ - prev.scaleZ) > 1e-6;

    if (!hasRot && !hasScale) {
      this.propagateParentDelta(parentId, dx, dy, dz);
      return;
    }

    const descendants = this.getDescendants(parentId);
    if (descendants.length === 0) return;

    const sxRatio = Math.abs(prev.scaleX) > 1e-6 ? next.scaleX / prev.scaleX : 1;
    const syRatio = Math.abs(prev.scaleY) > 1e-6 ? next.scaleY / prev.scaleY : 1;
    const szRatio = Math.abs(prev.scaleZ) > 1e-6 ? next.scaleZ / prev.scaleZ : 1;

    // R_delta = R_next * R_prev^T (Euler XYZ = Rx * Ry * Rz)
    const buildRot = (rx: number, ry: number, rz: number): number[] => {
      const cx = Math.cos(rx);
      const sx = Math.sin(rx);
      const cy = Math.cos(ry);
      const sy = Math.sin(ry);
      const cz = Math.cos(rz);
      const sz = Math.sin(rz);
      return [
        cy * cz, -cy * sz, sy,
        cx * sz + cz * sx * sy, cx * cz - sx * sy * sz, -cy * sx,
        sx * sz - cx * cz * sy, cz * sx + cx * sy * sz, cx * cy,
      ];
    };

    const rp = buildRot(prev.rotationX, prev.rotationY, prev.rotationZ);
    const rn = buildRot(next.rotationX, next.rotationY, next.rotationZ);
    // R_d = rn * transpose(rp)
    const rd = [
      rn[0] * rp[0] + rn[1] * rp[1] + rn[2] * rp[2],
      rn[0] * rp[3] + rn[1] * rp[4] + rn[2] * rp[5],
      rn[0] * rp[6] + rn[1] * rp[7] + rn[2] * rp[8],
      rn[3] * rp[0] + rn[4] * rp[1] + rn[5] * rp[2],
      rn[3] * rp[3] + rn[4] * rp[4] + rn[5] * rp[5],
      rn[3] * rp[6] + rn[4] * rp[7] + rn[5] * rp[8],
      rn[6] * rp[0] + rn[7] * rp[1] + rn[8] * rp[2],
      rn[6] * rp[3] + rn[7] * rp[4] + rn[8] * rp[5],
      rn[6] * rp[6] + rn[7] * rp[7] + rn[8] * rp[8],
    ];

    const mulMat3 = (a: number[], b: number[]): number[] => [
      a[0] * b[0] + a[1] * b[3] + a[2] * b[6],
      a[0] * b[1] + a[1] * b[4] + a[2] * b[7],
      a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
      a[3] * b[0] + a[4] * b[3] + a[5] * b[6],
      a[3] * b[1] + a[4] * b[4] + a[5] * b[7],
      a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
      a[6] * b[0] + a[7] * b[3] + a[8] * b[6],
      a[6] * b[1] + a[7] * b[4] + a[8] * b[7],
      a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
    ];

    // 3x3 回転行列 -> Three.js Euler('XYZ') 変換
    const mat3ToEulerXYZ = (m: number[]): { rx: number; ry: number; rz: number } => {
      const m13 = Math.max(-1, Math.min(1, m[2]));
      const ry = Math.asin(m13);
      if (Math.abs(m13) < 0.9999999) {
        return {
          rx: Math.atan2(-m[5], m[8]),
          ry,
          rz: Math.atan2(-m[1], m[0]),
        };
      }
      return {
        rx: Math.atan2(m[7], m[4]),
        ry,
        rz: 0,
      };
    };

    for (const child of descendants) {
      const ct = child.transform;
      const lx = (ct.x - prev.x) * sxRatio;
      const ly = (ct.y - prev.y) * syRatio;
      const lz = (ct.z - prev.z) * szRatio;

      if (hasRot) {
        ct.x = next.x + rd[0] * lx + rd[1] * ly + rd[2] * lz;
        ct.y = next.y + rd[3] * lx + rd[4] * ly + rd[5] * lz;
        ct.z = next.z + rd[6] * lx + rd[7] * ly + rd[8] * lz;
        const rc = buildRot(ct.rotationX, ct.rotationY, ct.rotationZ);
        const rcNext = mulMat3(rd, rc);
        const euler = mat3ToEulerXYZ(rcNext);
        ct.rotationX = euler.rx;
        ct.rotationY = euler.ry;
        ct.rotationZ = euler.rz;
      } else {
        ct.x = next.x + lx;
        ct.y = next.y + ly;
        ct.z = next.z + lz;
      }

      if (hasScale) {
        ct.scaleX *= sxRatio;
        ct.scaleY *= syRatio;
        ct.scaleZ *= szRatio;
      }
      child.physicsDirty = true;
    }
  }

  // --- 環境設定（Environment）---

  getEnvironment(): WorldEnvironment {
    return { ...this.environment };
  }

  setEnvironment(partial: Partial<WorldEnvironment>): void {
    this.environment = { ...this.environment, ...partial };
  }

  // --- ゲーム内 UI ウィジェット ---

  getUIWidgets(): UIWidget[] {
    return Array.from(this.uiWidgets.values()).map((w) => structuredClone(w));
  }

  getUIWidget(id: string): UIWidget | undefined {
    return this.uiWidgets.get(id);
  }

  addUIWidget(widget: UIWidget): UIWidget {
    const target = this.uiWidgets.has(widget.id)
      ? { ...widget, id: generateEntityId('ui') }
      : widget;
    this.uiWidgets.set(target.id, structuredClone(target));
    return target;
  }

  updateUIWidget(id: string, patch: Partial<UIWidget>): UIWidget | null {
    const existing = this.uiWidgets.get(id);
    if (!existing) return null;
    const updated: UIWidget = {
      ...existing,
      ...patch,
      action:
        patch.action !== undefined
          ? { ...(existing.action ?? { type: 'triggerTarget' }), ...patch.action }
          : existing.action,
    };
    this.uiWidgets.set(id, updated);
    return updated;
  }

  removeUIWidget(id: string): boolean {
    return this.uiWidgets.delete(id);
  }

  // --- Prefab 管理 ---

  getPrefabs(): PrefabDefinition[] {
    return Array.from(this.prefabs.values()).map((p) => structuredClone(p));
  }

  getPrefab(name: string): PrefabDefinition | undefined {
    const p = this.prefabs.get(name);
    return p ? structuredClone(p) : undefined;
  }

  savePrefab(name: string, entity: Entity): PrefabDefinition {
    const trimmed = name.trim() || entity.name;
    const def: PrefabDefinition = {
      name: trimmed,
      entity: serializeEntity(entity),
    };
    this.prefabs.set(trimmed, structuredClone(def));
    return def;
  }

  removePrefab(name: string): boolean {
    return this.prefabs.delete(name);
  }

  instantiatePrefab(name: string, position?: { x: number; y: number; z?: number }): Entity | null {
    const prefab = this.prefabs.get(name);
    if (!prefab) return null;
    const raw = structuredClone(prefab.entity);
    const entity = createEntity({
      name: raw.name,
      tag: raw.tag,
      transform: {
        ...raw.transform,
        ...(position
          ? { x: position.x, y: position.y, z: position.z ?? raw.transform.z }
          : {}),
      },
      renderable: raw.renderable,
      vx: raw.vx,
      vy: raw.vy,
      vz: raw.vz,
      gravityScale: raw.gravityScale,
      isStatic: raw.isStatic,
      isTrigger: raw.isTrigger,
      colliderShape: raw.colliderShape,
      friction: raw.friction,
      restitution: raw.restitution,
      lockRotations: raw.lockRotations,
      components: raw.components,
      meta: raw.meta,
    });
    return this.add(entity);
  }

  // --- ゲーム変数（Mini-Blueprint / UI バインド用）---

  getVariables(): Record<string, VariableValue> {
    const out: Record<string, VariableValue> = {};
    for (const [k, v] of this.variables.entries()) {
      out[k] = v;
    }
    return out;
  }

  getVariable(name: string): VariableValue | undefined {
    return this.variables.get(name);
  }

  setVariable(name: string, value: VariableValue): void {
    const trimmed = name.trim();
    if (!trimmed) return;
    this.variables.set(trimmed, value);
  }

  deleteVariable(name: string): boolean {
    return this.variables.delete(name);
  }

  clear(): void {
    this.entities.clear();
  }

  clearAll(): void {
    this.entities.clear();
    this.uiWidgets.clear();
    this.variables.clear();
    this.environment = { ...DEFAULT_ENVIRONMENT };
  }

  toJSON(): SceneJSON {
    const entities: SerializedEntityV2[] = this.getAll().map(serializeEntity);
    const uiWidgets = this.getUIWidgets();
    const prefabs = this.getPrefabs();
    const variables = this.getVariables();

    return {
      version: 2,
      entities,
      environment: this.getEnvironment(),
      ...(uiWidgets.length > 0 ? { uiWidgets } : {}),
      ...(prefabs.length > 0 ? { prefabs } : {}),
      ...(Object.keys(variables).length > 0 ? { variables } : {}),
    };
  }

  /**
   * version: 2 および旧 version: 1 JSON からの復元に対応。
   */
  fromJSON(input: SceneJSON | LegacySceneJSON | string): void {
    const parsed: LegacySceneJSON =
      typeof input === 'string' ? (JSON.parse(input) as LegacySceneJSON) : input;

    if (!parsed || !Array.isArray(parsed.entities)) {
      throw new Error('Invalid SceneJSON: "entities" array is required.');
    }

    this.entities.clear();
    this.uiWidgets.clear();
    this.variables.clear();
    this.environment = parsed.environment
      ? { ...DEFAULT_ENVIRONMENT, ...parsed.environment }
      : { ...DEFAULT_ENVIRONMENT };

    if (parsed.variables && typeof parsed.variables === 'object') {
      for (const [k, v] of Object.entries(parsed.variables)) {
        if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') {
          this.variables.set(k, v);
        }
      }
    }

    if (Array.isArray(parsed.uiWidgets)) {
      for (const w of parsed.uiWidgets) {
        this.addUIWidget(createUIWidget(w));
      }
    }

    if (Array.isArray(parsed.prefabs)) {
      this.prefabs.clear();
      for (const p of parsed.prefabs) {
        if (p?.name && p.entity) {
          this.prefabs.set(p.name, structuredClone(p));
        }
      }
    }

    const version = parsed.version ?? 1;

    for (const raw of parsed.entities) {
      const id = raw.id && !this.entities.has(raw.id) ? raw.id : generateEntityId();

      if (version >= 2) {
        const entity = createEntity({
          id,
          name: raw.name ?? id,
          tag: raw.tag ?? 'default',
          parentId: raw.parentId ?? null,
          transform: raw.transform,
          renderable: raw.renderable,
          vx: raw.vx ?? 0,
          vy: raw.vy ?? 0,
          vz: raw.vz ?? 0,
          gravityScale: raw.gravityScale ?? 0,
          isStatic: raw.isStatic ?? false,
          isTrigger: raw.isTrigger ?? false,
          colliderShape: raw.colliderShape,
          friction: raw.friction,
          restitution: raw.restitution,
          lockRotations: raw.lockRotations,
          components: raw.components,
          meta: raw.meta,
        });
        this.entities.set(entity.id, entity);
      } else {
        // version: 1 フォールバック互換
        const entity = createEntity({
          id,
          name: raw.name ?? id,
          tag: raw.tag ?? 'default',
          transform: {
            x: raw.transform?.x ?? raw.x ?? 0,
            y: raw.transform?.y ?? raw.y ?? 0,
            z: raw.transform?.z ?? raw.z ?? 0,
            width: raw.transform?.width ?? raw.width ?? 1,
            height: raw.transform?.height ?? raw.height ?? 1,
            depth: raw.transform?.depth ?? raw.depth ?? 1,
            ...raw.transform,
          },
          renderable: {
            color: raw.renderable?.color ?? raw.color ?? '#4fc3f7',
            ...raw.renderable,
          },
          vx: raw.vx ?? 0,
          vy: raw.vy ?? 0,
          vz: raw.vz ?? 0,
          gravityScale: raw.gravityScale ?? 0,
          isStatic: raw.isStatic ?? false,
          isTrigger: raw.isTrigger ?? false,
          colliderShape: raw.colliderShape,
          friction: raw.friction,
          restitution: raw.restitution,
          lockRotations: raw.lockRotations,
          components: raw.components,
          meta: raw.meta,
        });
        this.entities.set(entity.id, entity);
      }
    }
  }

  cloneSnapshots(): Entity[] {
    return this.getAll().map(cloneEntity);
  }
}
