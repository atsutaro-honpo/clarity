import { describe, expect, it } from 'vitest';
import {
  createEntity,
  getComponent,
  hasComponent,
  removeComponent,
  setComponent,
} from '../core/Entity';
import { Scene } from '../core/Scene';

describe('Scene & Entity serialization', () => {
  it('prevents duplicate IDs when adding entities with an existing ID', () => {
    const scene = new Scene();
    const first = scene.add(createEntity({ id: 'fixed-id', name: 'First' }));
    const second = scene.add(createEntity({ id: 'fixed-id', name: 'Second' }));

    expect(first.id).toBe('fixed-id');
    expect(second.id).not.toBe('fixed-id');
    expect(scene.getAll()).toHaveLength(2);
  });

  it('serializes and restores version 2 JSON including physics, colliderShape, and typed components', () => {
    const scene = new Scene();
    const enemy = createEntity({
      name: 'Slime',
      tag: 'enemy',
      transform: { x: 3, y: -1, z: 0, width: 1, height: 1, depth: 1 },
      renderable: { type: 'sphere3d', color: '#f43f5e' },
      vx: -2.5,
      vy: 1.2,
      gravityScale: 1,
      isStatic: false,
      isTrigger: false,
    });
    setComponent(enemy, 'patrol', { minX: 1, maxX: 5, dir: -1 });
    scene.add(enemy);

    const json = scene.toJSON();
    expect(json.version).toBe(2);
    expect(json.entities[0].vx).toBe(-2.5);
    expect(json.entities[0].colliderShape).toBe('sphere');

    const restored = new Scene();
    restored.fromJSON(JSON.stringify(json));

    const found = restored.findOneByTag('enemy');
    expect(found).toBeDefined();
    expect(found!.vx).toBe(-2.5);
    expect(found!.vy).toBe(1.2);
    expect(found!.gravityScale).toBe(1);
    expect(found!.colliderShape).toBe('sphere');
    expect(hasComponent(found!, 'patrol')).toBe(true);
    expect(getComponent<{ minX: number; maxX: number }>(found!, 'patrol')).toEqual({
      minX: 1,
      maxX: 5,
      dir: -1,
    });

    expect(removeComponent(found!, 'patrol')).toBe(true);
    expect(hasComponent(found!, 'patrol')).toBe(false);
  });

  it('restores legacy version 1 JSON with default physics fallbacks', () => {
    const legacyJson = {
      version: 1,
      entities: [
        {
          id: 'legacy-1',
          name: 'OldBox',
          tag: 'block',
          x: 4,
          y: 2,
          width: 2,
          height: 1,
          color: '#ff0000',
        },
      ],
    };

    const scene = new Scene();
    scene.fromJSON(legacyJson);

    const ent = scene.get('legacy-1');
    expect(ent).toBeDefined();
    expect(ent!.transform.x).toBe(4);
    expect(ent!.transform.y).toBe(2);
    expect(ent!.transform.width).toBe(2);
    expect(ent!.renderable.color).toBe('#ff0000');
    expect(ent!.vx).toBe(0);
    expect(ent!.vy).toBe(0);
    expect(ent!.gravityScale).toBe(0);
    expect(ent!.isStatic).toBe(false);
    expect(ent!.isTrigger).toBe(false);
  });

  it('supports parent-child hierarchy with cycle detection and delta propagation', () => {
    const scene = new Scene();
    const platform = scene.add(createEntity({ name: 'Platform', transform: { x: 0, y: 0, z: 0 } }));
    const coin = scene.add(createEntity({ name: 'Coin', transform: { x: 0, y: 1, z: 0 } }));

    expect(scene.setParent(coin.id, platform.id)).toBe(true);
    // 循環参照は拒否される
    expect(scene.setParent(platform.id, coin.id)).toBe(false);

    scene.propagateParentDelta(platform.id, 3, -1, 2);
    expect(coin.transform.x).toBe(3);
    expect(coin.transform.y).toBe(0);
    expect(coin.transform.z).toBe(2);
  });

  it('persists environment, UI widgets, and prefabs in SceneJSON v2', () => {
    const scene = new Scene();
    scene.setEnvironment({ backgroundColor: '#050816', fogEnabled: true, fogNear: 10, fogFar: 40 });
    const box = scene.add(createEntity({ name: 'Crate', tag: 'crate' }));
    scene.savePrefab('CratePrefab', box);
    scene.addUIWidget({
      id: 'btn-1',
      type: 'button',
      label: 'Spawn',
      x: 10,
      y: 80,
      color: '#0284c7',
      textColor: '#ffffff',
      action: { type: 'spawnPrefab', prefabName: 'CratePrefab' },
    });

    const exported = JSON.stringify(scene.toJSON());
    const restored = new Scene();
    restored.fromJSON(exported);

    expect(restored.getEnvironment().fogEnabled).toBe(true);
    expect(restored.getEnvironment().backgroundColor).toBe('#050816');
    expect(restored.getUIWidgets()).toHaveLength(1);
    expect(restored.getPrefabs()).toHaveLength(1);

    const spawned = restored.instantiatePrefab('CratePrefab', { x: 5, y: 2, z: 0 });
    expect(spawned).not.toBeNull();
    expect(spawned!.transform.x).toBe(5);
    expect(spawned!.id).not.toBe(box.id);
  });
});
