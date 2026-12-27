import {
  cloneEntity,
  createEntity,
  generateEntityId,
  type Entity,
} from './Entity';
import type { Scene } from './Scene';
import { sampleSceneTerrainHeight } from './Terrain';

export type AlignAxis = 'x' | 'y' | 'z';
export type AlignMode = 'min' | 'center' | 'max';

export interface BulkEntityEditPatch {
  deltaX?: number;
  deltaY?: number;
  deltaZ?: number;
  tag?: string;
  color?: string;
  visible?: boolean;
  isStatic?: boolean;
  isTrigger?: boolean;
}

/**
 * 選択集合の中から「親も選択集合に含まれない」トップレベル ID のみを抽出する。
 */
export function getTopLevelSelectedIds(
  scene: Scene,
  ids: readonly string[]
): string[] {
  const validSet = new Set(ids.filter((id) => scene.has(id)));
  const topLevel: string[] = [];
  for (const id of validSet) {
    const ent = scene.get(id);
    if (!ent) continue;
    let ancestorId = ent.parentId;
    let ancestorSelected = false;
    while (ancestorId) {
      if (validSet.has(ancestorId)) {
        ancestorSelected = true;
        break;
      }
      ancestorId = scene.get(ancestorId)?.parentId ?? null;
    }
    if (!ancestorSelected) {
      topLevel.push(id);
    }
  }
  return topLevel;
}

/**
 * 選択中の Entity 群を複製して Scene に追加する（選択内の親子リンクも維持）。
 */
export function duplicateEntitiesInScene(
  scene: Scene,
  ids: readonly string[],
  offset: { x?: number; y?: number; z?: number } = { x: 1, y: 0, z: 0 }
): Entity[] {
  const validIds = Array.from(new Set(ids)).filter((id) => scene.has(id));
  if (validIds.length === 0) return [];

  const dx = offset.x ?? 1;
  const dy = offset.y ?? 0;
  const dz = offset.z ?? 0;
  const idMap = new Map<string, string>();
  const originals: Entity[] = [];

  for (const id of validIds) {
    const original = scene.get(id);
    if (!original) continue;
    originals.push(original);
    idMap.set(id, generateEntityId());
  }

  const created: Entity[] = [];
  for (const original of originals) {
    const copy = cloneEntity(original);
    copy.id = idMap.get(original.id)!;
    copy.name = `${original.name} (Copy)`;
    if (original.parentId && idMap.has(original.parentId)) {
      copy.parentId = idMap.get(original.parentId)!;
    }
    copy.transform.x += dx;
    copy.transform.y += dy;
    copy.transform.z += dz;
    copy.physicsDirty = true;
    created.push(scene.add(copy));
  }
  return created;
}

/**
 * 選択中の Entity 群（およびその子孫）をディープクローンしてクリップボード用に保持する。
 */
export function cloneEntitiesForClipboard(
  scene: Scene,
  ids: readonly string[]
): Entity[] {
  const topLevel = getTopLevelSelectedIds(scene, ids);
  if (topLevel.length === 0) return [];

  const collected = new Map<string, Entity>();
  for (const id of topLevel) {
    const root = scene.get(id);
    if (!root) continue;
    collected.set(root.id, cloneEntity(root));
    for (const desc of scene.getDescendants(id)) {
      if (!collected.has(desc.id)) {
        collected.set(desc.id, cloneEntity(desc));
      }
    }
  }
  return Array.from(collected.values());
}

/**
 * クリップボード上の Entity 群を新しい ID で Scene に貼り付ける（レベル跨ぎでも親子構造を復元）。
 */
export function pasteEntitiesIntoScene(
  scene: Scene,
  clipboard: readonly Entity[],
  offset: { x?: number; y?: number; z?: number } = { x: 1, y: 0, z: 1 }
): Entity[] {
  if (clipboard.length === 0) return [];

  const dx = offset.x ?? 1;
  const dy = offset.y ?? 0;
  const dz = offset.z ?? 1;
  const idMap = new Map<string, string>();
  for (const item of clipboard) {
    idMap.set(item.id, generateEntityId());
  }

  const created: Entity[] = [];
  for (const item of clipboard) {
    const copy = cloneEntity(item);
    copy.id = idMap.get(item.id)!;
    copy.name = item.name.endsWith(' (Copy)') ? item.name : `${item.name} (Copy)`;
    if (item.parentId && idMap.has(item.parentId)) {
      copy.parentId = idMap.get(item.parentId)!;
    } else if (item.parentId && !scene.has(item.parentId)) {
      copy.parentId = null;
    }
    copy.transform.x = Math.round((copy.transform.x + dx) * 1000) / 1000;
    copy.transform.y = Math.round((copy.transform.y + dy) * 1000) / 1000;
    copy.transform.z = Math.round((copy.transform.z + dz) * 1000) / 1000;
    copy.physicsDirty = true;
    created.push(scene.add(copy));
  }
  return created;
}

/**
 * 選択中の複数 Entity の重心に空グループ（empty）ノードを生成し、
 * トップレベル選択要素をまとめて子要素にする。
 */
export function groupEntitiesInScene(
  scene: Scene,
  ids: readonly string[],
  groupName?: string
): Entity | null {
  const selectedSet = new Set(ids.filter((id) => scene.has(id)));
  if (selectedSet.size === 0) return null;

  const topLevelIds: string[] = [];
  let sumX = 0;
  let sumY = 0;
  let sumZ = 0;
  for (const id of selectedSet) {
    const ent = scene.get(id);
    if (!ent) continue;
    sumX += ent.transform.x;
    sumY += ent.transform.y;
    sumZ += ent.transform.z;
    if (!ent.parentId || !selectedSet.has(ent.parentId)) {
      topLevelIds.push(id);
    }
  }

  const n = selectedSet.size;
  const count = scene.getAll().filter((e) => e.renderable.type === 'empty').length + 1;
  const groupEntity = scene.add(
    createEntity({
      name: groupName?.trim() || `Group ${count}`,
      tag: 'group',
      transform: {
        x: Number((sumX / n).toFixed(2)),
        y: Number((sumY / n).toFixed(2)),
        z: Number((sumZ / n).toFixed(2)),
        width: 1,
        height: 1,
        depth: 1,
      },
      renderable: { type: 'empty', color: '#94a3b8' },
      isStatic: true,
      isTrigger: true,
    })
  );

  for (const id of topLevelIds) {
    scene.setParent(id, groupEntity.id);
  }
  return groupEntity;
}

/**
 * 複数 Entity に位置オフセットや共通プロパティを一括適用する。
 */
export function bulkUpdateEntitiesInScene(
  scene: Scene,
  ids: readonly string[],
  patch: BulkEntityEditPatch
): number {
  const validIds = Array.from(new Set(ids)).filter((id) => scene.has(id));
  if (validIds.length === 0) return 0;

  const validSet = new Set(validIds);
  const dx = patch.deltaX ?? 0;
  const dy = patch.deltaY ?? 0;
  const dz = patch.deltaZ ?? 0;
  const hasDelta = dx !== 0 || dy !== 0 || dz !== 0;
  const moved = new Set<string>();

  for (const id of validIds) {
    const ent = scene.get(id);
    if (!ent) continue;

    if (hasDelta && (!ent.parentId || !validSet.has(ent.parentId))) {
      const moveTargets = [ent, ...scene.getDescendants(id)];
      for (const t of moveTargets) {
        if (moved.has(t.id)) continue;
        t.transform.x += dx;
        t.transform.y += dy;
        t.transform.z += dz;
        t.physicsDirty = true;
        moved.add(t.id);
      }
    }
    if (patch.tag !== undefined) ent.tag = patch.tag;
    if (patch.color !== undefined) ent.renderable.color = patch.color;
    if (patch.visible !== undefined) ent.renderable.visible = patch.visible;
    if (patch.isStatic !== undefined) ent.isStatic = patch.isStatic;
    if (patch.isTrigger !== undefined) ent.isTrigger = patch.isTrigger;
    ent.physicsDirty = true;
  }

  return validIds.length;
}

/**
 * 1 つ以上の Entity（子階層含む）の底面を `terrain3d` 地表の高さへ合わせるための移動計画を計算する。
 */
export function computeTerrainSnapMoves(
  scene: Scene,
  ids: readonly string[],
  terrainEntityId?: string
): Array<{ targets: Entity[]; deltaY: number }> {
  const validIds = Array.from(new Set(ids)).filter((id) => {
    const ent = scene.get(id);
    return Boolean(ent && ent.renderable.type !== 'terrain3d');
  });
  if (validIds.length === 0) return [];

  const allEntities = scene.getAll();
  const hasTerrain = allEntities.some(
    (e) =>
      e.renderable.type === 'terrain3d' &&
      (!terrainEntityId || e.id === terrainEntityId)
  );
  if (!hasTerrain) return [];

  const topLevel = getTopLevelSelectedIds(scene, validIds);
  const moves: Array<{ targets: Entity[]; deltaY: number }> = [];

  for (const id of topLevel) {
    const ent = scene.get(id);
    if (!ent) continue;

    const sample = sampleSceneTerrainHeight(
      allEntities,
      ent.transform.x,
      ent.transform.z,
      terrainEntityId
    );
    if (!sample) continue;

    const targets = [ent, ...scene.getDescendants(id)];
    let lowestBottomY = Infinity;
    for (const t of targets) {
      const bottomY = t.transform.y - Math.max(0, t.transform.height) * 0.5;
      if (bottomY < lowestBottomY) lowestBottomY = bottomY;
    }
    if (!Number.isFinite(lowestBottomY)) continue;

    moves.push({ targets, deltaY: sample.y - lowestBottomY });
  }
  return moves;
}

/**
 * 選択中の 2 個以上のトップレベル Entity を指定軸（X/Y/Z）の最小・中央・最大へ整列する。
 */
export function computeAlignMoves(
  scene: Scene,
  ids: readonly string[],
  axis: AlignAxis,
  mode: AlignMode
): Array<{ targets: Entity[]; delta: number }> {
  const topLevel = getTopLevelSelectedIds(scene, ids);
  if (topLevel.length < 2) return [];

  const items = topLevel
    .map((id) => scene.get(id))
    .filter((e): e is Entity => Boolean(e));
  if (items.length < 2) return [];

  const values = items.map((e) => e.transform[axis]);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const targetCoord =
    mode === 'min' ? minVal : mode === 'max' ? maxVal : (minVal + maxVal) * 0.5;

  const moves: Array<{ targets: Entity[]; delta: number }> = [];
  for (const ent of items) {
    const delta = targetCoord - ent.transform[axis];
    if (Math.abs(delta) < 1e-6) continue;
    moves.push({
      targets: [ent, ...scene.getDescendants(ent.id)],
      delta,
    });
  }
  return moves;
}

/**
 * 選択中の 3 個以上のトップレベル Entity を指定軸（X/Y/Z）に沿って等間隔配置する。
 */
export function computeDistributeMoves(
  scene: Scene,
  ids: readonly string[],
  axis: AlignAxis
): Array<{ targets: Entity[]; delta: number }> {
  const topLevel = getTopLevelSelectedIds(scene, ids);
  if (topLevel.length < 3) return [];

  const items = topLevel
    .map((id) => scene.get(id))
    .filter((e): e is Entity => Boolean(e))
    .sort((a, b) => a.transform[axis] - b.transform[axis]);
  if (items.length < 3) return [];

  const first = items[0].transform[axis];
  const last = items[items.length - 1].transform[axis];
  const step = (last - first) / (items.length - 1);

  const moves: Array<{ targets: Entity[]; delta: number }> = [];
  for (let i = 1; i < items.length - 1; i++) {
    const ent = items[i];
    const desired = first + step * i;
    const delta = desired - ent.transform[axis];
    if (Math.abs(delta) < 1e-6) continue;
    moves.push({
      targets: [ent, ...scene.getDescendants(ent.id)],
      delta,
    });
  }
  return moves;
}

export function applyAxisMoves(
  moves: readonly { targets: Entity[]; delta: number }[],
  axis: AlignAxis
): number {
  const moved = new Set<string>();
  for (const { targets, delta } of moves) {
    for (const t of targets) {
      if (moved.has(t.id)) continue;
      t.transform[axis] = Math.round((t.transform[axis] + delta) * 1000) / 1000;
      t.physicsDirty = true;
      moved.add(t.id);
    }
  }
  return moves.length;
}
