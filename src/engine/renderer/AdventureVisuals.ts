import * as THREE from 'three';
import type { Entity } from '../core/Entity';
import type { VisualPresetRig } from './KartVisuals';

function createBaseRig(entity: Entity): VisualPresetRig {
  return {
    preset: entity.renderable.visualPreset!,
    group: new THREE.Group(),
    textures: [],
    animPhase:
      ((entity.transform.x * 0.41 + entity.transform.z * 0.67) % (Math.PI * 2) + Math.PI * 2) %
      (Math.PI * 2),
    lastX: entity.transform.x,
    lastZ: entity.transform.z,
    lastYaw: entity.transform.rotationY,
  };
}

/**
 * 1. stylized_pine — 4段の豊かな針葉樹（節目ある樹皮＋風揺れ＋自然な色階調）
 */
export function buildStylizedPineRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const g = rig.group;
  const h = Math.max(3.0, entity.transform.height || 6.5);
  const w = Math.max(1.8, entity.transform.width || 3.4);

  const baseColor = new THREE.Color(entity.renderable.color || '#15803d');
  const barkMat = new THREE.MeshStandardMaterial({
    color: entity.renderable.visualAccent || '#6b3e1e',
    roughness: 0.92,
    metalness: 0.02,
  });

  // Bottom-anchored root inside entity bounding height
  const root = new THREE.Group();
  root.position.y = -h * 0.5;

  // Tapered flared trunk
  const trunkH = h * 0.42;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(w * 0.075, w * 0.14, trunkH, 8),
    barkMat
  );
  trunk.position.y = trunkH * 0.5;
  root.add(trunk);

  // Swaying multi-tier faceted foliage crown
  const crown = new THREE.Group();
  crown.position.y = trunkH * 0.72;

  const tiers = [
    { y: 0.0, r: w * 0.52, th: h * 0.3, shade: -0.06 },
    { y: h * 0.18, r: w * 0.42, th: h * 0.27, shade: 0.0 },
    { y: h * 0.34, r: w * 0.31, th: h * 0.24, shade: 0.05 },
    { y: h * 0.49, r: w * 0.2, th: h * 0.22, shade: 0.1 },
  ];

  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i];
    const tierCol = baseColor.clone().offsetHSL(0, 0.02 * i, t.shade);
    const tierMat = new THREE.MeshStandardMaterial({
      color: tierCol,
      roughness: 0.82,
      metalness: 0.02,
      flatShading: true,
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.th, 7), tierMat);
    cone.position.y = t.y + t.th * 0.5;
    cone.rotation.y = i * 0.45;
    crown.add(cone);
  }

  root.add(crown);
  g.add(root);
  rig.swayGroup = crown;
  return rig;
}

/**
 * 2. crystal_cluster — 洞窟や要塞を照らす多面体クリスタル群（石台座＋発光結晶6本）
 */
export function buildCrystalClusterRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const g = rig.group;
  const w = Math.max(0.8, entity.transform.width || 1.8);
  const h = Math.max(0.8, entity.transform.height || 2.2);

  const mainCol = entity.renderable.color || '#a855f7';
  const accentCol = entity.renderable.visualAccent || '#38bdf8';

  const rockMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughness: 0.92,
    metalness: 0.08,
    flatShading: true,
  });
  const crystalMatA = new THREE.MeshPhysicalMaterial({
    color: mainCol,
    emissive: mainCol,
    emissiveIntensity: 0.85,
    roughness: 0.14,
    metalness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    iridescence: 0.7,
    flatShading: true,
  });
  const crystalMatB = new THREE.MeshPhysicalMaterial({
    color: accentCol,
    emissive: accentCol,
    emissiveIntensity: 0.9,
    roughness: 0.14,
    metalness: 0.15,
    clearcoat: 1.0,
    iridescence: 0.8,
    flatShading: true,
  });

  const root = new THREE.Group();
  root.position.y = -h * 0.5;

  // Rocky outcrop base
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(w * 0.44, 0), rockMat);
  rock.scale.set(1.15, 0.46, 1.05);
  rock.position.y = h * 0.1;
  root.add(rock);

  // 6 angled hexagonal crystal spires
  const spires: Array<[number, number, number, number, number, number, boolean]> = [
    [0, 0, w * 0.18, h * 0.92, 0.06, -0.05, true],
    [w * 0.24, w * 0.1, w * 0.14, h * 0.68, 0.24, -0.32, false],
    [-w * 0.22, w * 0.16, w * 0.13, h * 0.62, 0.34, 0.28, true],
    [w * 0.12, -w * 0.24, w * 0.12, h * 0.58, -0.36, -0.2, false],
    [-w * 0.2, -w * 0.18, w * 0.11, h * 0.52, -0.28, 0.35, true],
    [0.02, w * 0.26, w * 0.1, h * 0.44, 0.45, 0.05, false],
  ];

  for (const [sx, sz, rad, sh, rx, rz, useA] of spires) {
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(rad * 0.28, rad, sh, 6),
      useA ? crystalMatA : crystalMatB
    );
    shaft.position.set(sx, sh * 0.48 + h * 0.08, sz);
    shaft.rotation.set(rx, sx * 3.1, rz);
    root.add(shaft);
  }

  g.add(root);
  return rig;
}

/**
 * 3. relic_pedestal — 古代遺跡の石台座＋浮遊回転する黄金ダイヤ秘宝＋光輪
 */
export function buildRelicPedestalRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const g = rig.group;
  const w = Math.max(0.8, entity.transform.width || 1.4);
  const h = Math.max(1.0, entity.transform.height || 1.8);

  const relicCol = entity.renderable.color || '#facc15';
  const auraCol = entity.renderable.visualAccent || '#38bdf8';

  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#64748b',
    roughness: 0.85,
    metalness: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: '#d97706',
    roughness: 0.32,
    metalness: 0.8,
  });
  const gemMat = new THREE.MeshPhysicalMaterial({
    color: relicCol,
    emissive: relicCol,
    emissiveIntensity: 0.95,
    roughness: 0.12,
    metalness: 0.35,
    clearcoat: 1.0,
    iridescence: 0.75,
    flatShading: true,
  });
  const haloMat = new THREE.MeshBasicMaterial({
    color: auraCol,
    transparent: true,
    opacity: 0.85,
  });

  const root = new THREE.Group();
  root.position.y = -h * 0.5;

  // Stepped stone pedestal
  const baseStep = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, h * 0.16, w * 0.92), stoneMat);
  baseStep.position.y = h * 0.08;
  root.add(baseStep);

  const pillar = new THREE.Mesh(
    new THREE.CylinderGeometry(w * 0.28, w * 0.36, h * 0.34, 8),
    stoneMat
  );
  pillar.position.y = h * 0.32;
  root.add(pillar);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.68, h * 0.09, w * 0.68), trimMat);
  cap.position.y = h * 0.52;
  root.add(cap);

  // Floating spinning diamond relic + halo ring
  const spinGroup = new THREE.Group();
  spinGroup.position.y = h * 0.82;

  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(w * 0.28, 0), gemMat);
  gem.scale.set(0.88, 1.35, 0.88);
  spinGroup.add(gem);

  const halo = new THREE.Mesh(new THREE.TorusGeometry(w * 0.38, 0.04, 8, 24), haloMat);
  halo.rotation.x = Math.PI / 2.6;
  spinGroup.add(halo);

  root.add(spinGroup);
  g.add(root);
  rig.spinGroup = spinGroup;
  return rig;
}

export function animateAdventureVisualRig(
  rig: VisualPresetRig,
  entity: Entity,
  elapsedTime: number,
  dt: number
): boolean {
  const safeDt = Math.min(Math.max(dt, 0.001), 0.1);
  if (rig.preset === 'stylized_pine' && rig.swayGroup) {
    const t = elapsedTime * 1.15 + rig.animPhase;
    rig.swayGroup.rotation.z = Math.sin(t) * 0.032;
    rig.swayGroup.rotation.x = Math.cos(t * 0.8) * 0.022;
    return true;
  }
  if (rig.preset === 'relic_pedestal' && rig.spinGroup) {
    const h = Math.max(1.0, entity.transform.height || 1.8);
    rig.spinGroup.rotation.y += safeDt * 2.2;
    rig.spinGroup.position.y = h * 0.82 + Math.sin(elapsedTime * 3.0 + rig.animPhase) * 0.12;
    return true;
  }
  return false;
}
