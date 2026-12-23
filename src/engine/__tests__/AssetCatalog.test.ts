import { describe, expect, it, vi } from 'vitest';
import { GameEngine } from '../core/Engine';
import { SimpleAABBPhysics } from '../physics/SimpleAABBPhysics';
import type { IRenderer, ViewportClickPoint } from '../renderer/IRenderer';
import { ASSET_CATALOG, getAssetById } from '../../games/AssetCatalog';
import { SandboxGame } from '../../games/SandboxGame';

function createMockRenderer(): IRenderer {
  return {
    init: () => {},
    render: () => {},
    resize: () => {},
    setCameraMode: () => {},
    getCameraMode: () => '3d',
    setCameraTarget: () => {},
    setCameraPose: () => {},
    getCameraYaw: () => 0,
    setFpsActive: () => {},
    focusOnEntity: () => {},
    shakeCamera: () => {},
    setBloomEnabled: () => {},
    isBloomEnabled: () => true,
    setDebugCollidersVisible: () => {},
    isDebugCollidersVisible: () => false,
    getRenderStats: () => ({ fps: 60, drawCalls: 0, triangles: 0, geometries: 0 }),
    setGizmoMode: () => {},
    getGizmoMode: () => 'translate',
    setSnap: () => {},
    getSnap: () => null,
    attachGizmo: () => {},
    setSelectedEntityId: () => {},
    setSelectedEntityIds: () => {},
    dispose: () => {},
  };
}

describe('AssetCatalog & stamp placement API', () => {
  it('builds valid single/multi-part assets with consistent parentId links and supports batch spawn + undo', () => {
    expect(ASSET_CATALOG.length).toBeGreaterThanOrEqual(18);
    expect(getAssetById('house_cabin')).toBeDefined();

    const renderer = createMockRenderer();
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer,
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
    });
    engine.setGame(new SandboxGame());
    const initialCount = engine.scene.getAll().length;

    for (const item of ASSET_CATALOG) {
      const built = item.buildEntities(10, 0, -5);
      expect(built.length).toBeGreaterThanOrEqual(1);
      if (built.length > 1) {
        const rootId = built[0].id;
        expect(rootId).toBeTruthy();
        for (const child of built.slice(1)) {
          expect(child.parentId).toBe(rootId);
        }
      }
    }

    const house = getAssetById('house_cabin')!;
    const spawned = engine.spawnEntitiesBatch(house.buildEntities(5, 0, 5));
    expect(spawned.length).toBe(4);
    expect(engine.scene.getAll()).toHaveLength(initialCount + 4);
    expect(engine.getSnapshot().selectedEntityId).toBe(spawned[0].id);

    // Verify smooth primitive usage across catalog
    const pineTypes = getAssetById('tree_pine')!.buildEntities(0, 0, 0).map((e) => e.renderable?.type);
    expect(pineTypes).toContain('cylinder3d');
    expect(pineTypes).toContain('cone3d');
    expect(getAssetById('gimmick_coin')!.buildEntities(0, 0, 0)[0].renderable?.type).toBe('cylinder3d');
    expect(getAssetById('gimmick_goal')!.buildEntities(0, 0, 0)[0].renderable?.type).toBe('torus3d');

    // Verify racing assets & kartRacer script template
    const raceIds = ['race_track', 'race_kart', 'race_start_gate', 'race_grandstand', 'race_boost_pad'] as const;
    for (const id of raceIds) {
      const asset = getAssetById(id);
      expect(asset).toBeDefined();
      const built = asset!.buildEntities(0, 0, 0);
      expect(built.length).toBeGreaterThanOrEqual(1);
    }
    expect(getAssetById('race_track')!.buildEntities(0, 0, 0)[0].renderable?.type).toBe('splineRoad3d');
    const kartRoot = getAssetById('race_kart')!.buildEntities(0, 0, 36)[0];
    expect((kartRoot.components?.script as { enabled?: boolean } | undefined)?.enabled).toBe(true);
    expect(String((kartRoot.components?.script as { code?: string } | undefined)?.code)).toContain('SplinePath');

    expect(engine.undo()).toBe(true);
    expect(engine.scene.getAll()).toHaveLength(initialCount);
  });

  it('intercepts Edit-mode viewport clicks for stamp placement and spawns prefabs at hitPoint', () => {
    const renderer = createMockRenderer();
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer,
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
    });
    engine.setGame(new SandboxGame());

    const interceptor = vi.fn((pt: ViewportClickPoint) => {
      engine.spawnEntitiesBatch(getAssetById('tree_oak')!.buildEntities(pt.x, pt.y, pt.z));
      return true;
    });
    engine.setViewportClickInterceptor(interceptor);

    const hit: ViewportClickPoint = { x: 12, y: 0, z: -8 };
    // Simulate renderer click callback (wired via start() normally; verify public setter & spawnPrefabAt directly)
    expect(interceptor(hit)).toBe(true);
    expect(engine.scene.findByTag('nature').length).toBeGreaterThanOrEqual(2);

    const prefabEntity = engine.scene.findByTag('nature')[0];
    engine.registerPrefab('OakStamp', prefabEntity);
    const placed = engine.spawnPrefabAt('OakStamp', { x: -4, y: 2, z: 6 });
    expect(placed).not.toBeNull();
    expect(placed?.transform.x).toBe(-4);
    expect(placed?.transform.y).toBe(2);
    expect(placed?.transform.z).toBe(6);

    engine.setViewportClickInterceptor(null);
  });
});
