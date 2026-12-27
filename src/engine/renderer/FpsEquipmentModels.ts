import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function getWeaponTierColor(tier: number): string {
  if (tier >= 3) return '#facc15';
  if (tier === 2) return '#a855f7';
  return '#22c55e';
}

export function mergeStaticGroupByMaterial(group: THREE.Group): THREE.Group {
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

export function buildFpsWeaponModel(slot: number, tier: number, isBuilding: boolean): THREE.Group {
  const g = new THREE.Group();
  const accent = getWeaponTierColor(tier);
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
    return mergeStaticGroupByMaterial(g);
  }

  if (slot === 10) {
    // Voxel Diamond Pickaxe（木製ハンドル＋カーブしたダイヤのツルハシ刃）
    const handle = mkBox(0.052, 0.56, 0.052, '#8b5a2b', 0, -0.06, -0.08, undefined, 0, 0.05, 0.82);
    handle.rotation.x = -0.35;
    // ヘッド中央
    mkBox(0.075, 0.09, 0.075, '#0891b2', 0, 0.2, -0.17, '#06b6d4', 0.28, 0.35, 0.25);
    // 左・右に伸びるダイヤ刃
    const headL = mkBox(0.22, 0.07, 0.065, '#22d3ee', -0.13, 0.19, -0.17, '#22d3ee', 0.45, 0.4, 0.2);
    headL.rotation.z = 0.26;
    const tipL = mkBox(0.11, 0.052, 0.055, '#67e8f9', -0.25, 0.13, -0.17, '#67e8f9', 0.65, 0.45, 0.18);
    tipL.rotation.z = 0.62;
    const headR = mkBox(0.22, 0.07, 0.065, '#22d3ee', 0.13, 0.19, -0.17, '#22d3ee', 0.45, 0.4, 0.2);
    headR.rotation.z = -0.26;
    const tipR = mkBox(0.11, 0.052, 0.055, '#67e8f9', 0.25, 0.13, -0.17, '#67e8f9', 0.65, 0.45, 0.18);
    tipR.rotation.z = -0.62;
    return mergeStaticGroupByMaterial(g);
  }

  if (slot === 11) {
    // Voxel Diamond Sword（グリップ・ガード・シアン発光ブレード）
    const grip = mkBox(0.05, 0.18, 0.05, '#78350f', 0, -0.16, -0.02, undefined, 0, 0.08, 0.8);
    grip.rotation.x = -0.28;
    // ポメル＆クロスガード
    const pommel = mkBox(0.076, 0.06, 0.076, '#facc15', 0, -0.25, 0.01, '#f59e0b', 0.3, 0.6, 0.28);
    pommel.rotation.x = -0.28;
    const guard = mkBox(0.26, 0.055, 0.075, '#1e293b', 0, -0.05, -0.06, '#0ea5e9', 0.22, 0.55, 0.3);
    guard.rotation.x = -0.28;
    // ブレード（芯＋シアン外刃＋切っ先）
    const core = mkBox(0.082, 0.52, 0.032, '#0284c7', 0, 0.22, -0.14, '#38bdf8', 0.45, 0.5, 0.18);
    core.rotation.x = -0.28;
    const edge = mkBox(0.11, 0.46, 0.018, '#67e8f9', 0, 0.2, -0.135, '#67e8f9', 0.68, 0.45, 0.16);
    edge.rotation.x = -0.28;
    const tip = mkBox(0.066, 0.11, 0.022, '#e0f2fe', 0, 0.49, -0.215, '#7dd3fc', 0.9, 0.5, 0.15);
    tip.rotation.x = -0.28;
    return mergeStaticGroupByMaterial(g);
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
    return mergeStaticGroupByMaterial(g);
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
    return mergeStaticGroupByMaterial(g);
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
  return mergeStaticGroupByMaterial(g);
}

export function buildGliderMesh(): THREE.Group {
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
  return mergeStaticGroupByMaterial(g);
}
