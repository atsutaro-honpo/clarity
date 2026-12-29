import * as THREE from 'three';
import type { VoxelBlockPreset, VoxelMaterialPack } from '../../renderer/VoxelTextures';
import {
  isVoxelBlockTransparent,
  voxelIdToPreset,
  type VoxelChunkWorld,
} from './VoxelChunkWorld';

export interface VoxelSubMeshData {
  preset: VoxelBlockPreset;
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
  faceCount: number;
}

export interface VoxelChunkMeshData {
  cx: number;
  cz: number;
  totalFaces: number;
  subMeshes: VoxelSubMeshData[];
}

interface FaceDef {
  dir: [number, number, number];
  corners: [
    [number, number, number],
    [number, number, number],
    [number, number, number],
    [number, number, number],
  ];
}

// 右手系 CCW の 6 面定義
const VOXEL_FACES: readonly FaceDef[] = [
  {
    // +X
    dir: [1, 0, 0],
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
  },
  {
    // -X
    dir: [-1, 0, 0],
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
  },
  {
    // +Y
    dir: [0, 1, 0],
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
  },
  {
    // -Y
    dir: [0, -1, 0],
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
  },
  {
    // +Z
    dir: [0, 0, 1],
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
  },
  {
    // -Z
    dir: [0, 0, -1],
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
  },
];

/**
 * 指定チャンク (cx, cz) の露出面カリング済みメッシュデータを純粋関数で構築する。
 * 隣接ブロックが不透明な面は一切頂点を生成しないため、地下に埋まったブロックは 0 面になる。
 */
export function buildVoxelChunkMeshData(
  world: VoxelChunkWorld,
  cx: number,
  cz: number
): VoxelChunkMeshData {
  const chunk = world.getChunk(cx, cz);
  if (!chunk) {
    return { cx, cz, totalFaces: 0, subMeshes: [] };
  }

  const size = world.chunkSize;
  const baseX = cx * size;
  const baseZ = cz * size;
  const byPreset = new Map<VoxelBlockPreset, VoxelSubMeshData>();
  let totalFaces = 0;

  const getBucket = (preset: VoxelBlockPreset): VoxelSubMeshData => {
    let b = byPreset.get(preset);
    if (!b) {
      b = { preset, positions: [], normals: [], uvs: [], indices: [], faceCount: 0 };
      byPreset.set(preset, b);
    }
    return b;
  };

  for (let ly = 0; ly < world.height; ly++) {
    const wy = world.minY + ly;
    for (let lz = 0; lz < size; lz++) {
      const wz = baseZ + lz;
      for (let lx = 0; lx < size; lx++) {
        const id = chunk.blocks[(ly * size + lz) * size + lx];
        if (id === 0) continue;
        const preset = voxelIdToPreset(id);
        if (!preset) continue;
        const wx = baseX + lx;
        const selfTransparent = isVoxelBlockTransparent(preset);

        for (let f = 0; f < VOXEL_FACES.length; f++) {
          const face = VOXEL_FACES[f];
          const nx = wx + face.dir[0];
          const ny = wy + face.dir[1];
          const nz = wz + face.dir[2];
          const neighborPreset = world.getBlock(nx, ny, nz);

          // 隣が不透明ブロックなら面をカリング（透過同士かつ同一プリセットも内部面をカリング）
          if (neighborPreset) {
            const nbTransparent = isVoxelBlockTransparent(neighborPreset);
            if (!nbTransparent || (selfTransparent && neighborPreset === preset)) {
              continue;
            }
          }

          const bucket = getBucket(preset);
          const vBase = bucket.positions.length / 3;
          for (let c = 0; c < 4; c++) {
            const corner = face.corners[c];
            bucket.positions.push(wx + corner[0], wy + corner[1], wz + corner[2]);
            bucket.normals.push(face.dir[0], face.dir[1], face.dir[2]);
          }
          bucket.uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
          bucket.indices.push(vBase, vBase + 1, vBase + 2, vBase, vBase + 2, vBase + 3);
          bucket.faceCount++;
          totalFaces++;
        }
      }
    }
  }

  return {
    cx,
    cz,
    totalFaces,
    subMeshes: Array.from(byPreset.values()),
  };
}

/**
 * buildVoxelChunkMeshData の結果を Three.js の THREE.Group へ変換する。
 */
export function createVoxelChunkThreeGroup(
  meshData: VoxelChunkMeshData,
  materialPack: VoxelMaterialPack
): THREE.Group {
  const group = new THREE.Group();
  group.name = `voxel_chunk_${meshData.cx}_${meshData.cz}`;

  for (const sub of meshData.subMeshes) {
    if (sub.faceCount <= 0) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(sub.positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(sub.normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(sub.uvs, 2));
    geo.setIndex(sub.indices);
    geo.computeBoundingSphere();

    const mat = materialPack.materials[sub.preset];
    const chosenMat = Array.isArray(mat) ? mat[2] ?? mat[0] : mat;
    const mesh = new THREE.Mesh(geo, chosenMat);
    mesh.frustumCulled = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  return group;
}
