import * as THREE from 'three';
import type { Entity } from '../core/Entity';
import {
  buildVoxelChunkMeshData,
  createVoxelChunkThreeGroup,
} from '../packs/voxel/VoxelChunkMesher';
import { getOrCreateVoxelChunkWorld } from '../packs/voxel/VoxelWorldRegistry';
import type { VoxelMaterialPack } from './VoxelTextures';

interface RenderedChunkEntry {
  cx: number;
  cz: number;
  centerX: number;
  centerZ: number;
  radius: number;
  group: THREE.Group;
}

interface RenderedVoxelWorldEntry {
  entityId: string;
  root: THREE.Group;
  chunks: Map<string, RenderedChunkEntry>;
}

function disposeGroupMeshes(group: THREE.Group): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry) {
      obj.geometry.dispose();
    }
  });
}

/**
 * renderable.type === 'voxelWorld' の Entity をチャンク単位の THREE.Group として描画し、
 * dirty チャンクだけの局所再構築とカメラ距離カリングを行う専用レンダラー。
 */
export class VoxelWorldRenderer {
  private readonly worlds = new Map<string, RenderedVoxelWorldEntry>();
  private readonly meshToEntityId = new WeakMap<THREE.Object3D, string>();

  sync(
    threeScene: THREE.Scene,
    voxelWorldEntities: readonly Entity[],
    materialPack: VoxelMaterialPack
  ): void {
    const activeIds = new Set<string>();
    for (const ent of voxelWorldEntities) {
      activeIds.add(ent.id);
    }

    // 削除された voxelWorld を解放
    for (const [id, entry] of Array.from(this.worlds.entries())) {
      if (!activeIds.has(id)) {
        for (const ch of entry.chunks.values()) {
          disposeGroupMeshes(ch.group);
        }
        threeScene.remove(entry.root);
        this.worlds.delete(id);
      }
    }

    for (const ent of voxelWorldEntities) {
      const world = getOrCreateVoxelChunkWorld(ent);
      if (!world) continue;

      let entry = this.worlds.get(ent.id);
      if (!entry) {
        const root = new THREE.Group();
        root.name = `voxel_world_${ent.id}`;
        threeScene.add(root);
        entry = { entityId: ent.id, root, chunks: new Map() };
        this.worlds.set(ent.id, entry);
      }
      entry.root.visible = ent.renderable.visible !== false;

      // dirty チャンクだけを局所再構築
      const dirtyChunks = world.getDirtyChunks();
      for (const ch of dirtyChunks) {
        const key = `${ch.cx},${ch.cz}`;
        const prev = entry.chunks.get(key);
        if (prev) {
          entry.root.remove(prev.group);
          disposeGroupMeshes(prev.group);
          entry.chunks.delete(key);
        }

        const meshData = buildVoxelChunkMeshData(world, ch.cx, ch.cz);
        world.clearDirty(ch.cx, ch.cz);
        if (meshData.totalFaces <= 0) continue;

        const group = createVoxelChunkThreeGroup(meshData, materialPack);
        group.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.userData.entityId = ent.id;
            child.userData.isVoxelWorldChunk = true;
            this.meshToEntityId.set(child, ent.id);
          }
        });
        entry.root.add(group);

        const size = world.chunkSize;
        entry.chunks.set(key, {
          cx: ch.cx,
          cz: ch.cz,
          centerX: (ch.cx + 0.5) * size,
          centerZ: (ch.cz + 0.5) * size,
          radius: size * 0.9,
          group,
        });
      }
    }
  }

  updateCulling(
    cameraPos: { x: number; y: number; z: number },
    maxDrawDistance?: number
  ): void {
    const useDist =
      maxDrawDistance !== undefined && Number.isFinite(maxDrawDistance) && maxDrawDistance > 0;
    for (const entry of this.worlds.values()) {
      for (const ch of entry.chunks.values()) {
        if (!useDist) {
          ch.group.visible = true;
          continue;
        }
        const dx = ch.centerX - cameraPos.x;
        const dz = ch.centerZ - cameraPos.z;
        const limit = (maxDrawDistance as number) + ch.radius;
        ch.group.visible = dx * dx + dz * dz <= limit * limit;
      }
    }
  }

  appendRaycastTargets(targets: THREE.Object3D[]): void {
    for (const entry of this.worlds.values()) {
      if (!entry.root.visible) continue;
      for (const ch of entry.chunks.values()) {
        if (ch.group.visible) {
          targets.push(ch.group);
        }
      }
    }
  }

  resolveEntityId(obj: THREE.Object3D): string | undefined {
    return this.meshToEntityId.get(obj);
  }

  dispose(threeScene: THREE.Scene): void {
    for (const entry of this.worlds.values()) {
      for (const ch of entry.chunks.values()) {
        disposeGroupMeshes(ch.group);
      }
      threeScene.remove(entry.root);
    }
    this.worlds.clear();
  }
}
