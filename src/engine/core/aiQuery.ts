import { Scene } from './Scene';

export interface SpatialQueryFilter {
  near?: { x: number; y?: number; z: number; radius: number };
  tag?: string;
  nameContains?: string;
  component?: string;
  renderableType?: string;
  hasScript?: boolean;
  referencesVariable?: string;
  referencesEntityId?: string;
  includeScriptCode?: boolean;
  includeDependencies?: boolean;
  limit?: number;
}

export interface DependencyEdge {
  from: string;
  to: string;
  kind: 'parent' | 'script_entity_ref' | 'script_var_read' | 'script_var_write' | 'ui_var_bind';
}

export interface QueriedEntityEntry {
  id: string;
  name: string;
  tag: string;
  parentId?: string;
  renderableType: string;
  position: [number, number, number];
  size: [number, number, number];
  distance?: number;
  isStatic: boolean;
  isTrigger: boolean;
  components: string[];
  hasScript: boolean;
  scriptVarsRead?: string[];
  scriptVarsWrite?: string[];
  scriptEntityRefs?: string[];
  scriptCode?: string;
}

export interface SceneQueryResult {
  totalMatched: number;
  returnedCount: number;
  entities: QueriedEntityEntry[];
  dependencyGraph?: {
    edges: DependencyEdge[];
    uiBindings: Array<{ widgetId: string; type: string; bindVariable: string }>;
  };
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/**
 * Python コード文字列から Clarity API の参照（scene.get / get_variable / set_variable）を
 * 軽量正規表現で高速抽出する（Pyodide 未ロード時でも 0ms で動作）。
 */
function extractScriptRefs(code: string): {
  entityRefs: string[];
  varsRead: string[];
  varsWrite: string[];
} {
  const entityRefs = new Set<string>();
  const varsRead = new Set<string>();
  const varsWrite = new Set<string>();

  for (const m of code.matchAll(/\bctx\.scene\.get\(\s*['"]([^'"]+)['"]\s*\)/g)) {
    entityRefs.add(m[1]);
  }
  for (const m of code.matchAll(/\bctx\.get_variable\(\s*['"]([^'"]+)['"]/g)) {
    varsRead.add(m[1]);
  }
  for (const m of code.matchAll(/\bctx\.set_variable\(\s*['"]([^'"]+)['"]/g)) {
    varsWrite.add(m[1]);
  }

  return {
    entityRefs: Array.from(entityRefs),
    varsRead: Array.from(varsRead),
    varsWrite: Array.from(varsWrite),
  };
}

/**
 * 空間（座標・半径）・タグ・コンポーネント・スクリプト参照変数/ID で
 * シーン内エンティティをピンポイント検索し、影響関係グラフも返す。
 */
export function querySceneEntities(
  scene: Scene,
  filter: SpatialQueryFilter = {}
): SceneQueryResult {
  const limit = Math.max(1, Math.min(100, Math.floor(filter.limit ?? 30)));
  const includeScriptCode = Boolean(filter.includeScriptCode);
  const includeDependencies = filter.includeDependencies !== false;

  const tagLower = filter.tag?.trim().toLowerCase();
  const nameLower = filter.nameContains?.trim().toLowerCase();
  const compKey = filter.component?.trim();
  const renType = filter.renderableType?.trim();
  const refVar = filter.referencesVariable?.trim();
  const refEntId = filter.referencesEntityId?.trim();
  const near = filter.near;

  const all = scene.getAll();
  const candidates: QueriedEntityEntry[] = [];
  const edges: DependencyEdge[] = [];
  const uiBindings: Array<{ widgetId: string; type: string; bindVariable: string }> = [];

  for (const w of scene.getUIWidgets()) {
    if (w.bindVariable) {
      uiBindings.push({
        widgetId: w.id,
        type: w.type,
        bindVariable: w.bindVariable,
      });
    }
  }

  for (const ent of all) {
    const t = ent.transform;
    let dist: number | undefined;
    if (near) {
      const dx = t.x - near.x;
      const dy = near.y !== undefined ? t.y - near.y : 0;
      const dz = t.z - near.z;
      dist = Math.hypot(dx, dy, dz);
      if (dist > near.radius) continue;
    }

    if (tagLower && (ent.tag ?? '').toLowerCase() !== tagLower) continue;
    if (nameLower && !(ent.name ?? '').toLowerCase().includes(nameLower)) continue;
    if (renType && ent.renderable.type !== renType) continue;

    const compKeys = Object.keys(ent.components ?? {});
    if (compKey && !ent.components?.[compKey]) continue;

    const sc = ent.components?.script as { enabled?: unknown; code?: unknown } | undefined;
    const code = typeof sc?.code === 'string' ? sc.code : '';
    const hasScript = Boolean(sc && sc.enabled !== false && code.trim().length > 0);
    if (filter.hasScript !== undefined && hasScript !== filter.hasScript) continue;

    const refs = code ? extractScriptRefs(code) : { entityRefs: [], varsRead: [], varsWrite: [] };

    if (refVar && !refs.varsRead.includes(refVar) && !refs.varsWrite.includes(refVar)) {
      continue;
    }
    if (refEntId && ent.parentId !== refEntId && !refs.entityRefs.includes(refEntId)) {
      continue;
    }

    const entry: QueriedEntityEntry = {
      id: ent.id,
      name: ent.name,
      tag: ent.tag,
      ...(ent.parentId ? { parentId: ent.parentId } : {}),
      renderableType: ent.renderable.type,
      position: [round3(t.x), round3(t.y), round3(t.z)],
      size: [round3(t.width), round3(t.height), round3(t.depth)],
      ...(dist !== undefined ? { distance: round3(dist) } : {}),
      isStatic: Boolean(ent.isStatic),
      isTrigger: Boolean(ent.isTrigger),
      components: compKeys,
      hasScript,
      ...(refs.varsRead.length > 0 ? { scriptVarsRead: refs.varsRead } : {}),
      ...(refs.varsWrite.length > 0 ? { scriptVarsWrite: refs.varsWrite } : {}),
      ...(refs.entityRefs.length > 0 ? { scriptEntityRefs: refs.entityRefs } : {}),
      ...(includeScriptCode && code ? { scriptCode: code } : {}),
    };
    candidates.push(entry);
  }

  if (near) {
    candidates.sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0));
  }

  const sliced = candidates.slice(0, limit);

  if (includeDependencies) {
    const matchedIds = new Set(sliced.map((e) => e.id));
    for (const e of sliced) {
      if (e.parentId) {
        edges.push({ from: e.id, to: e.parentId, kind: 'parent' });
      }
      for (const ref of e.scriptEntityRefs ?? []) {
        edges.push({ from: e.id, to: ref, kind: 'script_entity_ref' });
      }
      for (const v of e.scriptVarsRead ?? []) {
        edges.push({ from: e.id, to: `var:${v}`, kind: 'script_var_read' });
      }
      for (const v of e.scriptVarsWrite ?? []) {
        edges.push({ from: e.id, to: `var:${v}`, kind: 'script_var_write' });
      }
    }
    const touchedVars = new Set<string>();
    if (refVar) touchedVars.add(refVar);
    for (const e of sliced) {
      for (const v of e.scriptVarsRead ?? []) touchedVars.add(v);
      for (const v of e.scriptVarsWrite ?? []) touchedVars.add(v);
    }
    for (const b of uiBindings) {
      if (touchedVars.size === 0 || touchedVars.has(b.bindVariable) || matchedIds.has(b.widgetId)) {
        edges.push({ from: `ui:${b.widgetId}`, to: `var:${b.bindVariable}`, kind: 'ui_var_bind' });
      }
    }
  }

  return {
    totalMatched: candidates.length,
    returnedCount: sliced.length,
    entities: sliced,
    ...(includeDependencies
      ? {
          dependencyGraph: {
            edges,
            uiBindings: refVar
              ? uiBindings.filter((b) => b.bindVariable === refVar)
              : uiBindings,
          },
        }
      : {}),
  };
}
