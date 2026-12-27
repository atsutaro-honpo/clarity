import * as THREE from 'three';
import type { Entity } from '../core/Entity';
import type { VisualPresetRig } from './KartVisuals';

function createBaseRig(entity: Entity): VisualPresetRig {
  return {
    preset: entity.renderable.visualPreset!,
    group: new THREE.Group(),
    textures: [],
    animPhase:
      ((entity.transform.x * 0.43 + entity.transform.z * 0.61) % (Math.PI * 2) + Math.PI * 2) %
      (Math.PI * 2),
    lastX: entity.transform.x,
    lastZ: entity.transform.z,
    lastYaw: entity.transform.rotationY,
  };
}

function createTempleStainedGlassTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = 128;
  const cy = 128;
  const bg = ctx.createRadialGradient(cx, cy, 12, cx, cy, 124);
  bg.addColorStop(0, '#fef08a');
  bg.addColorStop(0.45, '#38bdf8');
  bg.addColorStop(0.8, '#1d4ed8');
  bg.addColorStop(1, '#1e1b4b');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(cx, cy, 124, 0, Math.PI * 2);
  ctx.fill();

  // Radial gothic tracery petals
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 4;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * 120, cy + Math.sin(a) * 120);
    ctx.stroke();
  }

  // Concentric rings
  for (const r of [48, 86, 118]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Sacred golden triple-triangle emblem at center
  const drawTri = (tx: number, ty: number, size: number) => {
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#fef9c3';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(tx, ty - size);
    ctx.lineTo(tx - size * 0.9, ty + size * 0.65);
    ctx.lineTo(tx + size * 0.9, ty + size * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };
  drawTri(cx, cy - 22, 22);
  drawTri(cx - 21, cy + 16, 22);
  drawTri(cx + 21, cy + 16, 22);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 1. マスターソード＆時の台座 (master_sword_pedestal)
 * Stepped octagonal stone altar with golden crest inlay + gleaming Master Sword embedded vertically.
 */
export function buildMasterSwordPedestalRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const w = Math.max(1.2, entity.transform.width || 2.4);
  const h = Math.max(1.4, entity.transform.height || 2.6);
  const d = Math.max(1.2, entity.transform.depth || 2.4);
  const root = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.76,
    metalness: 0.08,
  });
  const darkStoneMat = new THREE.MeshStandardMaterial({
    color: '#64748b',
    roughness: 0.84,
    metalness: 0.1,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    emissive: '#ca8a04',
    emissiveIntensity: 0.35,
    metalness: 0.82,
    roughness: 0.22,
  });
  const hiltBlueMat = new THREE.MeshStandardMaterial({
    color: '#1d4ed8',
    emissive: '#1e40af',
    emissiveIntensity: 0.25,
    metalness: 0.65,
    roughness: 0.25,
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: '#f1f5f9',
    emissive: '#38bdf8',
    emissiveIntensity: 0.55,
    metalness: 0.92,
    roughness: 0.14,
  });
  const auraMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    emissive: '#38bdf8',
    emissiveIntensity: 1.15,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });

  // 3 stepped octagonal stone tiers
  const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.24, 0.26, 8), darkStoneMat);
  tier1.position.y = 0.13;
  const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.96, 0.28, 8), stoneMat);
  tier2.position.y = 0.4;
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.46, 0.72), stoneMat);
  plinth.position.y = 0.76;
  const slotCap = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 0.42), darkStoneMat);
  slotCap.position.y = 1.01;
  root.add(tier1, tier2, plinth, slotCap);

  // Golden triple-triangle relief on front of plinth
  for (const [tx, ty] of [
    [0, 0.84],
    [-0.12, 0.68],
    [0.12, 0.68],
  ] as const) {
    const tri = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.14, 3), goldMat);
    tri.scale.set(1, 1, 0.35);
    tri.position.set(tx, ty, 0.38);
    root.add(tri);
  }

  // Embedded Master Sword rising cleanly out of pedestal slot
  const swordGroup = new THREE.Group();
  swordGroup.position.y = 1.0;

  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.96, 0.04), bladeMat);
  blade.position.y = 0.46;
  const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.84, 0.052), hiltBlueMat);
  fuller.position.y = 0.48;
  // Winged blue crossguard
  const guardCenter = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.12), hiltBlueMat);
  guardCenter.position.y = 0.96;
  for (const side of [-1, 1] as const) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.08), hiltBlueMat);
    wing.position.set(side * 0.28, 1.02, 0);
    wing.rotation.z = side * 0.42;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 4), hiltBlueMat);
    tip.position.set(side * 0.44, 1.12, 0);
    tip.rotation.z = side * -0.55;
    swordGroup.add(wing, tip);
  }
  const guardGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), goldMat);
  guardGem.scale.set(0.9, 1.25, 0.6);
  guardGem.position.set(0, 0.96, 0.05);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.38, 12), hiltBlueMat);
  grip.position.y = 1.22;
  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), goldMat);
  pommel.position.y = 1.44;

  swordGroup.add(blade, fuller, guardCenter, guardGem, grip, pommel);
  root.add(swordGroup);

  // Sacred rising beam aura & orbiting light motes (animated in swayGroup/spinGroup)
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.82, 2.35, 16, 1, true), auraMat);
  beam.position.y = 1.3;
  root.add(beam);

  const motesGroup = new THREE.Group();
  motesGroup.position.y = 1.2;
  const moteMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#fde047',
    emissiveIntensity: 1.5,
  });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const mote = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), moteMat);
    mote.position.set(Math.cos(a) * 0.62, ((i % 3) - 1) * 0.38, Math.sin(a) * 0.62);
    motesGroup.add(mote);
  }
  root.add(motesGroup);
  rig.spinGroup = motesGroup;
  rig.swayGroup = swordGroup;

  root.scale.set(w / 2.4, h / 2.55, d / 2.4);
  root.position.y = -h * 0.5;
  rig.group.add(root);
  return rig;
}

/**
 * 2. 時の神殿 (temple_of_time)
 * Grand white-marble cathedral facade with vaulted portal, columns, gable roof & rose stained glass.
 */
export function buildTempleOfTimeRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const w = Math.max(6, entity.transform.width || 14);
  const h = Math.max(6, entity.transform.height || 13);
  const d = Math.max(4, entity.transform.depth || 12);
  const root = new THREE.Group();

  const marbleMat = new THREE.MeshStandardMaterial({
    color: entity.renderable.color || '#f1f5f9',
    roughness: 0.62,
    metalness: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.72,
    metalness: 0.12,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: '#1e3a8a',
    roughness: 0.55,
    metalness: 0.22,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    emissive: '#b45309',
    emissiveIntensity: 0.3,
    metalness: 0.8,
    roughness: 0.25,
  });

  // Grand stone steps & base plinth
  const base = new THREE.Mesh(new THREE.BoxGeometry(14.4, 0.9, 12.6), trimMat);
  base.position.y = 0.45;
  const frontSteps = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.45, 2.2), trimMat);
  frontSteps.position.set(0, 0.22, 6.8);
  root.add(base, frontSteps);

  // Left & Right cathedral wing walls (leaving a walkable grand sanctuary hall in center!)
  for (const side of [-1, 1] as const) {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(2.8, 8.2, 11.4), marbleMat);
    sideWall.position.set(side * 5.2, 5.0, 0);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(2.6, 11.0, 2.6), marbleMat);
    tower.position.set(side * 5.5, 6.4, 4.8);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(1.9, 3.2, 4), roofMat);
    spire.rotation.y = Math.PI * 0.25;
    spire.position.set(side * 5.5, 13.4, 4.8);
    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), goldMat);
    finial.position.set(side * 5.5, 15.1, 4.8);
    root.add(sideWall, tower, spire, finial);

    // Fluted classical columns framing the grand portal
    for (const cz of [5.4, 2.2, -1.2]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 7.6, 12), marbleMat);
      col.position.set(side * 3.4, 4.7, cz);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.36, 1.05), trimMat);
      cap.position.set(side * 3.4, 8.5, cz);
      root.add(col, cap);
    }
  }

  // Rear sanctuary apse wall
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(12.2, 8.6, 1.2), marbleMat);
  backWall.position.set(0, 5.2, -5.4);
  // Upper nave entablature & gabled roof
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(11.6, 1.6, 11.6), marbleMat);
  lintel.position.set(0, 9.6, 0);
  const gable = new THREE.Mesh(new THREE.ConeGeometry(7.2, 3.6, 4), roofMat);
  gable.rotation.y = Math.PI * 0.25;
  gable.scale.set(1.15, 1, 1.15);
  gable.position.set(0, 12.1, -0.2);
  root.add(backWall, lintel, gable);

  // Iconic stained-glass Rose Window above the portal (procedural SRGB CanvasTexture!)
  const roseTex = createTempleStainedGlassTexture();
  if (roseTex) rig.textures.push(roseTex);
  const roseMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    ...(roseTex ? { map: roseTex, emissiveMap: roseTex } : {}),
    emissive: '#bae6fd',
    emissiveIntensity: 0.72,
    roughness: 0.18,
    metalness: 0.1,
  });
  const roseFrame = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.22, 12, 28), goldMat);
  roseFrame.position.set(0, 9.8, 5.88);
  const roseDisk = new THREE.Mesh(new THREE.CircleGeometry(1.68, 28), roseMat);
  roseDisk.position.set(0, 9.8, 5.9);
  root.add(roseFrame, roseDisk);

  // Golden crest over the entrance arch
  const archGold = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.18, 10, 24, Math.PI), goldMat);
  archGold.position.set(0, 5.8, 5.86);
  root.add(archGold);

  root.scale.set(w / 14.4, h / 14.8, d / 12.6);
  root.position.y = -h * 0.5;
  rig.group.add(root);
  return rig;
}

/**
 * 3. 王家の宝箱 (ocarina_chest)
 * Ornate walnut & gilded treasure chest with arched lid, lock clasp & golden inner glow.
 */
export function buildOcarinaChestRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const w = Math.max(0.7, entity.transform.width || 1.6);
  const h = Math.max(0.6, entity.transform.height || 1.2);
  const d = Math.max(0.6, entity.transform.depth || 1.1);
  const root = new THREE.Group();

  const woodMat = new THREE.MeshStandardMaterial({
    color: entity.renderable.color || '#7c2d12',
    roughness: 0.74,
    metalness: 0.08,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    emissive: '#b45309',
    emissiveIntensity: 0.35,
    metalness: 0.85,
    roughness: 0.22,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#fde047',
    emissiveIntensity: 1.4,
    transparent: true,
    opacity: 0.85,
  });

  // Lower box
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.68, 1.0), woodMat);
  body.position.y = 0.36;
  // Curved arched lid
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.5, 16, 1, false, 0, Math.PI), woodMat);
  lid.rotation.z = Math.PI * 0.5;
  lid.position.y = 0.7;
  // Golden metal bands & edge trim
  for (const bx of [-0.64, 0, 0.64]) {
    const bandBody = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.72, 1.06), goldMat);
    bandBody.position.set(bx, 0.36, 0);
    const bandLid = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.045, 8, 18, Math.PI), goldMat);
    bandLid.rotation.y = Math.PI * 0.5;
    bandLid.position.set(bx, 0.7, 0);
    root.add(bandBody, bandLid);
  }
  const seam = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 1.06), goldMat);
  seam.position.y = 0.68;
  // Front ornate lock clasp + glowing keyhole jewel
  const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 0.08), goldMat);
  clasp.position.set(0, 0.62, 0.54);
  const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), glowMat);
  jewel.position.set(0, 0.62, 0.6);

  root.add(body, lid, seam, clasp, jewel);
  root.scale.set(w / 1.56, h / 1.22, d / 1.1);
  root.position.y = -h * 0.5;
  rig.group.add(root);
  return rig;
}

/**
 * 4. 導きの妖精 (navi_fairy)
 * Radiant azure fairy orb with translucent aura & 4 animated gossamer wings.
 */
export function buildNaviFairyRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const s = Math.max(0.3, entity.transform.width || 0.6);
  const root = new THREE.Group();

  const coreColor = entity.renderable.color || '#e0f2fe';
  const glowColor = entity.renderable.emissive || '#38bdf8';

  const coreMat = new THREE.MeshStandardMaterial({
    color: coreColor,
    emissive: glowColor,
    emissiveIntensity: 1.8,
    roughness: 0.15,
  });
  const auraMat = new THREE.MeshStandardMaterial({
    color: glowColor,
    emissive: glowColor,
    emissiveIntensity: 1.1,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: '#f0f9ff',
    emissive: '#bae6fd',
    emissiveIntensity: 0.75,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const core = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), coreMat);
  const aura = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), auraMat);
  root.add(core, aura);

  const wingsGroup = new THREE.Group();
  for (const side of [-1, 1] as const) {
    const upperWing = new THREE.Mesh(new THREE.CircleGeometry(0.28, 12), wingMat);
    upperWing.scale.set(1.55, 0.55, 1);
    upperWing.position.set(side * 0.42, 0.14, -0.04);
    upperWing.rotation.z = side * 0.32;
    const lowerWing = new THREE.Mesh(new THREE.CircleGeometry(0.2, 12), wingMat);
    lowerWing.scale.set(1.35, 0.48, 1);
    lowerWing.position.set(side * 0.32, -0.1, -0.04);
    lowerWing.rotation.z = side * -0.28;
    wingsGroup.add(upperWing, lowerWing);
  }
  root.add(wingsGroup);
  rig.swayGroup = wingsGroup;
  rig.spinGroup = root;

  root.scale.setScalar(s / 0.8);
  rig.group.add(root);
  return rig;
}

/**
 * 5. ルピー結晶 (hyrule_rupee)
 * Faceted hexagonal crystal gem (green / blue / red / gold via entity.renderable.color).
 */
export function buildHyruleRupeeRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const s = Math.max(0.4, entity.transform.height || 0.9);
  const spin = new THREE.Group();

  const color = entity.renderable.color || '#22c55e';
  const gemMat = new THREE.MeshPhysicalMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.42,
    roughness: 0.12,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  // Faceted elongated hexagonal rupee body + pointed top & bottom crowns
  const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.52, 6), gemMat);
  const top = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.28, 6), gemMat);
  top.position.y = 0.4;
  const bottom = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.28, 6), gemMat);
  bottom.rotation.x = Math.PI;
  bottom.position.y = -0.4;
  spin.add(mid, top, bottom);
  spin.scale.set(1.0, 1.0, 0.58);

  const scale = s / 1.08;
  spin.scale.multiplyScalar(scale);
  rig.spinGroup = spin;
  rig.group.add(spin);
  return rig;
}

/**
 * 6. ツボ (ceramic_pot)
 * Classic dungeon terracotta jar with flared rim, banded shoulder & twin curved handles.
 */
export function buildCeramicPotRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const w = Math.max(0.4, entity.transform.width || 0.9);
  const h = Math.max(0.5, entity.transform.height || 1.0);
  const root = new THREE.Group();

  const clayMat = new THREE.MeshStandardMaterial({
    color: entity.renderable.color || '#b45309',
    roughness: 0.72,
    metalness: 0.06,
  });
  const glazeMat = new THREE.MeshStandardMaterial({
    color: '#78350f',
    roughness: 0.42,
    metalness: 0.12,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1c1917', roughness: 0.9 });

  const pts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.26, 0.02),
    new THREE.Vector2(0.42, 0.32),
    new THREE.Vector2(0.4, 0.62),
    new THREE.Vector2(0.24, 0.8),
    new THREE.Vector2(0.32, 0.96),
    new THREE.Vector2(0.28, 1.0),
  ];
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 18), clayMat);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.028, 8, 20), glazeMat);
  band.rotation.x = Math.PI * 0.5;
  band.position.y = 0.52;
  const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.24, 16), darkMat);
  mouth.rotation.x = -Math.PI * 0.5;
  mouth.position.y = 0.96;
  root.add(body, band, mouth);

  for (const side of [-1, 1] as const) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 8, 14, Math.PI), glazeMat);
    handle.position.set(side * 0.33, 0.68, 0);
    handle.rotation.z = side * -Math.PI * 0.5;
    root.add(handle);
  }

  root.scale.set(w / 0.86, h / 1.0, w / 0.86);
  root.position.y = -h * 0.5;
  rig.group.add(root);
  return rig;
}

/**
 * 7. ハートの器 (heart_container)
 * Sculpted ruby 3D heart framed in gleaming golden filigree.
 */
export function buildHeartContainerRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const s = Math.max(0.6, entity.transform.height || 1.2);
  const spin = new THREE.Group();

  const heartShape = new THREE.Shape();
  heartShape.moveTo(0, -0.45);
  heartShape.bezierCurveTo(0.48, -0.1, 0.56, 0.36, 0.25, 0.45);
  heartShape.bezierCurveTo(0.08, 0.5, 0, 0.34, 0, 0.24);
  heartShape.bezierCurveTo(0, 0.34, -0.08, 0.5, -0.25, 0.45);
  heartShape.bezierCurveTo(-0.56, 0.36, -0.48, -0.1, 0, -0.45);

  const rubyGeo = new THREE.ExtrudeGeometry(heartShape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 3,
  });
  rubyGeo.center();

  const rubyMat = new THREE.MeshPhysicalMaterial({
    color: '#ef4444',
    emissive: '#dc2626',
    emissiveIntensity: 0.68,
    roughness: 0.12,
    metalness: 0.15,
    clearcoat: 1.0,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    emissive: '#ca8a04',
    emissiveIntensity: 0.38,
    metalness: 0.88,
    roughness: 0.2,
  });

  const rubyHeart = new THREE.Mesh(rubyGeo, rubyMat);
  const goldHalo = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.055, 10, 28), goldMat);
  const topCrown = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), goldMat);
  topCrown.position.y = 0.64;

  spin.add(rubyHeart, goldHalo, topCrown);
  spin.scale.setScalar(s / 1.3);
  rig.spinGroup = spin;
  rig.group.add(spin);
  return rig;
}

/**
 * 8. 神殿の燭台 (sacred_torch)
 * Stone & bronze dungeon brazier with animated flickering golden/blue fire plume.
 */
export function buildSacredTorchRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const w = Math.max(0.5, entity.transform.width || 1.0);
  const h = Math.max(1.0, entity.transform.height || 2.1);
  const root = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#64748b',
    roughness: 0.82,
    metalness: 0.1,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: '#92400e',
    roughness: 0.42,
    metalness: 0.68,
  });
  const flameColor = entity.renderable.emissive || '#f97316';
  const outerFlameMat = new THREE.MeshStandardMaterial({
    color: flameColor,
    emissive: flameColor,
    emissiveIntensity: 1.65,
    transparent: true,
    opacity: 0.88,
  });
  const innerFlameMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#fef08a',
    emissiveIntensity: 2.0,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.46, 0.26, 8), stoneMat);
  base.position.y = 0.13;
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.15, 8), stoneMat);
  pillar.position.y = 0.82;
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.22, 0.28, 12), bronzeMat);
  bowl.position.y = 1.48;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 8, 16), bronzeMat);
  rim.rotation.x = Math.PI * 0.5;
  rim.position.y = 1.62;
  root.add(base, pillar, bowl, rim);

  const flameGroup = new THREE.Group();
  flameGroup.position.y = 1.62;
  const outer = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.56, 10), outerFlameMat);
  outer.position.y = 0.28;
  const inner = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.36, 8), innerFlameMat);
  inner.position.y = 0.2;
  flameGroup.add(outer, inner);
  root.add(flameGroup);
  rig.swayGroup = flameGroup;

  root.scale.set(w / 0.92, h / 2.15, w / 0.92);
  root.position.y = -h * 0.5;
  rig.group.add(root);
  return rig;
}

/**
 * 9. 甲殻魔獣ゴーマ風ボス (gohma_boss)
 * Armored arachnid dungeon boss with obsidian carapace, 6 articulated legs, mandibles & glowing giant eye.
 */
export function buildGohmaBossRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const w = Math.max(2.0, entity.transform.width || 4.2);
  const h = Math.max(1.6, entity.transform.height || 3.2);
  const d = Math.max(2.0, entity.transform.depth || 4.2);
  const root = new THREE.Group();

  const shellMat = new THREE.MeshStandardMaterial({
    color: '#312e81',
    roughness: 0.32,
    metalness: 0.45,
  });
  const armorPlateMat = new THREE.MeshStandardMaterial({
    color: '#1e1b4b',
    roughness: 0.46,
    metalness: 0.52,
  });
  const clawMat = new THREE.MeshStandardMaterial({
    color: '#f59e0b',
    roughness: 0.38,
    metalness: 0.45,
  });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#facc15',
    emissiveIntensity: 0.95,
    roughness: 0.14,
  });
  const eyeIrisMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#dc2626',
    emissiveIntensity: 1.7,
    roughness: 0.1,
  });
  const pupilMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.1 });

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 1.45;

  // Armored domed carapace + thorny dorsal spikes + rear abdomen
  const torso = new THREE.Mesh(new THREE.SphereGeometry(1.15, 20, 14), shellMat);
  torso.scale.set(1.18, 0.78, 1.05);
  const crestPlate = new THREE.Mesh(new THREE.SphereGeometry(1.02, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), armorPlateMat);
  crestPlate.scale.set(1.22, 0.72, 1.08);
  crestPlate.position.y = 0.22;
  const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 12), armorPlateMat);
  abdomen.scale.set(1.0, 0.8, 1.35);
  abdomen.position.set(0, 0.18, -1.32);
  bodyGroup.add(torso, crestPlate, abdomen);

  // Dorsal horns
  for (const [hx, hy, hz, rx] of [
    [-0.55, 0.86, 0.15, 0.2],
    [0.55, 0.86, 0.15, 0.2],
    [0, 0.95, -0.35, -0.25],
    [0, 0.75, -1.25, -0.45],
  ] as const) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.56, 8), clawMat);
    horn.position.set(hx, hy, hz);
    horn.rotation.x = rx;
    bodyGroup.add(horn);
  }

  // Signature Giant Glowing Weak-Point Eye in front!
  const eyeSocket = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.11, 10, 22), armorPlateMat);
  eyeSocket.position.set(0, 0.08, 1.08);
  const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 14), eyeWhiteMat);
  eyeball.scale.set(1.0, 0.88, 0.65);
  eyeball.position.set(0, 0.08, 1.04);
  const iris = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), eyeIrisMat);
  iris.scale.set(1.0, 0.92, 0.52);
  iris.position.set(0, 0.08, 1.28);
  const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.08), pupilMat);
  pupil.position.set(0, 0.08, 1.44);
  bodyGroup.add(eyeSocket, eyeball, iris, pupil);

  // Twin serrated pincer mandibles
  for (const side of [-1, 1] as const) {
    const pincer = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.78, 6), clawMat);
    pincer.position.set(side * 0.76, -0.25, 1.25);
    pincer.rotation.x = Math.PI * 0.42;
    pincer.rotation.z = side * 0.35;
    bodyGroup.add(pincer);
  }

  root.add(bodyGroup);
  rig.swayGroup = bodyGroup;

  // 6 armored spider legs planted solidly on the arena floor
  const legAngles = [-0.55, 0.0, 0.58];
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < legAngles.length; i++) {
      const az = legAngles[i];
      const legGroup = new THREE.Group();
      legGroup.position.set(side * 1.05, 1.32, az * 1.15);
      legGroup.rotation.y = side * -az * 0.55;

      const femur = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 1.25, 8), shellMat);
      femur.position.set(side * 0.52, 0.22, 0);
      femur.rotation.z = side * -1.15;
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), clawMat);
      knee.position.set(side * 1.02, 0.42, 0);
      const tibia = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.13, 1.85, 8), armorPlateMat);
      tibia.position.set(side * 1.38, -0.45, 0);
      tibia.rotation.z = side * 0.32;
      legGroup.add(femur, knee, tibia);
      root.add(legGroup);
    }
  }

  root.scale.set(w / 4.8, h / 2.8, d / 4.2);
  root.position.y = -h * 0.5;
  rig.group.add(root);
  return rig;
}

function createSheikahEyeTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, 256, 256);
  const cx = 128;
  const cy = 122;

  // Glowing cyan Sheikah Eye emblem
  ctx.strokeStyle = '#38bdf8';
  ctx.fillStyle = '#38bdf8';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';

  // Almond eye outline
  ctx.beginPath();
  ctx.moveTo(46, cy);
  ctx.quadraticCurveTo(cx, cy - 64, 210, cy);
  ctx.quadraticCurveTo(cx, cy + 64, 46, cy);
  ctx.closePath();
  ctx.stroke();

  // Inner pupil ring
  ctx.beginPath();
  ctx.arc(cx, cy, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(cx, cy, 11, 0, Math.PI * 2);
  ctx.fill();

  // 3 iconic upward eyelashes
  ctx.strokeStyle = '#7dd3fc';
  ctx.lineWidth = 9;
  for (const [x1, y1, x2, y2] of [
    [cx, cy - 42, cx, cy - 82],
    [cx - 38, cy - 32, cx - 58, cy - 68],
    [cx + 38, cy - 32, cx + 58, cy - 68],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // Signature teardrop below the eye
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.moveTo(cx, cy + 44);
  ctx.quadraticCurveTo(cx + 16, cy + 78, cx, cy + 92);
  ctx.quadraticCurveTo(cx - 16, cy + 78, cx, cy + 44);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 10. デクの樹サマ (great_deku_tree)
 * Colossal ancient Kokiri Forest guardian tree with gnarled buttress roots,
 * wise bark face (glowing amber eyes, heavy brows, mustache, arched mouth), and lush canopy.
 */
export function buildGreatDekuTreeRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const w = Math.max(8, entity.transform.width || 16);
  const h = Math.max(8, entity.transform.height || 18);
  const d = Math.max(8, entity.transform.depth || 16);
  const root = new THREE.Group();

  const barkMat = new THREE.MeshStandardMaterial({
    color: '#6b4226',
    roughness: 0.92,
    metalness: 0.04,
  });
  const darkBarkMat = new THREE.MeshStandardMaterial({
    color: '#452814',
    roughness: 0.94,
    metalness: 0.04,
  });
  const mustacheMat = new THREE.MeshStandardMaterial({
    color: '#b48a5a',
    roughness: 0.85,
  });
  const foliageDeepMat = new THREE.MeshStandardMaterial({
    color: '#15803d',
    roughness: 0.78,
  });
  const foliageBrightMat = new THREE.MeshStandardMaterial({
    color: '#22c55e',
    roughness: 0.74,
  });
  const eyeGlowMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#f59e0b',
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const caveMat = new THREE.MeshStandardMaterial({
    color: '#140c08',
    roughness: 0.95,
  });

  // Massive tapered guardian trunk
  const trunkLower = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.9, 5.2, 14), barkMat);
  trunkLower.position.y = 2.6;
  const trunkUpper = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 3.6, 5.4, 14), barkMat);
  trunkUpper.position.y = 7.4;
  root.add(trunkLower, trunkUpper);

  // 7 gnarled sprawling buttress roots anchoring into Kokiri glade
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.45;
    if (Math.abs(Math.sin(a)) < 0.35 && Math.cos(a) > 0.6) continue; // Keep front mouth entrance clear!
    const rootMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.15, 4.8, 8), darkBarkMat);
    rootMesh.position.set(Math.sin(a) * 4.4, 1.1, Math.cos(a) * 4.4);
    rootMesh.rotation.z = -Math.sin(a) * 0.72;
    rootMesh.rotation.x = Math.cos(a) * 0.72;
    root.add(rootMesh);
  }

  // Iconic open mouth cave arch on front (+Z)
  const mouthDark = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.75, 1.2, 12, 1, false, 0, Math.PI), caveMat);
  mouthDark.rotation.y = -Math.PI * 0.5;
  mouthDark.rotation.x = Math.PI * 0.5;
  mouthDark.position.set(0, 1.35, 3.85);
  const mouthArch = new THREE.Mesh(new THREE.TorusGeometry(1.72, 0.42, 8, 18, Math.PI), darkBarkMat);
  mouthArch.position.set(0, 1.35, 4.15);
  root.add(mouthDark, mouthArch);

  // Wise Deku Tree Face: Curved Mustache, Bark Nose, Heavy Brows & Glowing Amber Eyes!
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.65, 8), barkMat);
  nose.rotation.x = Math.PI * 0.38;
  nose.position.set(0, 4.35, 4.25);
  root.add(nose);

  for (const side of [-1, 1] as const) {
    // Sweeping guardian mustache
    const stache = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 1.85, 6, 10), mustacheMat);
    stache.position.set(side * 1.42, 3.25, 4.28);
    stache.rotation.z = side * 1.18;
    stache.rotation.y = side * 0.22;
    // Wise glowing eye + recessed socket + heavy bark brow
    const eyeSocket = new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 10), darkBarkMat);
    eyeSocket.scale.set(1.25, 0.72, 0.5);
    eyeSocket.position.set(side * 1.55, 5.45, 3.62);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.44, 12, 10), eyeGlowMat);
    eye.scale.set(1.2, 0.65, 0.45);
    eye.position.set(side * 1.55, 5.45, 3.88);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.48, 0.72), darkBarkMat);
    brow.position.set(side * 1.58, 6.18, 3.92);
    brow.rotation.z = side * -0.18;
    root.add(stache, eyeSocket, eye, brow);
  }

  // Towering Layered Emerald Canopy Crown (organic cluster of giant foliage spheres)
  const canopyGroup = new THREE.Group();
  canopyGroup.position.y = 10.6;
  const puffs: ReadonlyArray<readonly [number, number, number, number, boolean]> = [
    [0, 2.4, 0, 5.2, true],
    [-4.2, 0.8, 1.6, 4.0, false],
    [4.2, 0.8, 1.6, 4.0, false],
    [-3.6, 1.0, -2.8, 3.9, true],
    [3.6, 1.0, -2.8, 3.9, true],
    [0, 0.9, 3.8, 3.8, true],
    [0, 1.2, -4.0, 4.1, false],
    [0, 4.4, 0, 3.6, true],
  ];
  for (const [px, py, pz, r, bright] of puffs) {
    const puff = new THREE.Mesh(
      new THREE.DodecahedronGeometry(r, 1),
      bright ? foliageBrightMat : foliageDeepMat
    );
    puff.scale.set(1.12, 0.78, 1.12);
    puff.position.set(px, py, pz);
    canopyGroup.add(puff);
  }
  root.add(canopyGroup);
  rig.swayGroup = canopyGroup;

  // Floating Kokiri Forest golden fairy motes orbiting the Great Deku Tree
  const motesGroup = new THREE.Group();
  motesGroup.position.y = 6.5;
  const moteMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#fde047',
    emissiveIntensity: 1.8,
  });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const mote = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), moteMat);
    mote.position.set(Math.cos(a) * 5.8, Math.sin(i * 1.7) * 2.4, Math.sin(a) * 5.8);
    motesGroup.add(mote);
  }
  root.add(motesGroup);
  rig.spinGroup = motesGroup;

  root.scale.set(w / 16.0, h / 17.6, d / 16.0);
  root.position.y = -h * 0.5;
  rig.group.add(root);
  return rig;
}

/**
 * 11. コキリの家 (kokiri_house)
 * Sun-dappled Kokiri Forest mossy tree-root cottage with protruding horn-like branch beams,
 * hanging warm-amber glowing acorn lanterns, upper round wood-lattice gable window & mossy dome roof.
 */
export function buildKokiriHouseRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const w = Math.max(3.5, entity.transform.width || 6.4);
  const h = Math.max(3.5, entity.transform.height || 6.6);
  const d = Math.max(3.5, entity.transform.depth || 6.4);
  const root = new THREE.Group();

  const barkMat = new THREE.MeshStandardMaterial({ color: '#6b3f1f', roughness: 0.9 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#452814', roughness: 0.92 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#3f7d20', roughness: 0.84 });
  const roofMossMat = new THREE.MeshStandardMaterial({ color: '#65a30d', roughness: 0.8 });
  const doorDarkMat = new THREE.MeshStandardMaterial({ color: '#27150a', roughness: 0.9 });
  const windowMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#f59e0b',
    emissiveIntensity: 1.35,
    roughness: 0.25,
  });
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: '#fde047',
    emissive: '#f97316',
    emissiveIntensity: 1.75,
    roughness: 0.2,
  });
  const lanternCapMat = new THREE.MeshStandardMaterial({ color: '#365314', roughness: 0.8 });

  // Flared gnarled tree-stump roots & warm rounded timber walls
  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 3.15, 1.15, 14), trimMat);
  base.position.y = 0.58;
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.42, 2.95, 14), barkMat);
  wall.position.y = 2.48;
  root.add(base, wall);

  // Buttress roots hugging the ground around the cottage
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.52;
    if (Math.cos(a) > 0.72) continue; // keep front doorway clear
    const rootButtress = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.56, 1.65, 7), trimMat);
    rootButtress.position.set(Math.sin(a) * 2.45, 0.7, Math.cos(a) * 2.45);
    rootButtress.rotation.z = -Math.sin(a) * 0.42;
    rootButtress.rotation.x = Math.cos(a) * 0.42;
    root.add(rootButtress);
  }

  // Iconic Kokiri arched wooden doorway with thick gnarled pillars & horn-like protruding branch beams
  for (const side of [-1, 1] as const) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 2.55, 8), trimMat);
    pillar.position.set(side * 1.18, 1.28, 2.32);
    pillar.rotation.z = side * 0.08;
    root.add(pillar);

    // Sweeping horn-like tree branch protruding out from the eaves
    const hornBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.34, 2.15, 8), barkMat);
    hornBeam.position.set(side * 1.85, 3.22, 2.55);
    hornBeam.rotation.z = -side * 1.05;
    hornBeam.rotation.x = 0.28;
    root.add(hornBeam);
  }

  const archLintel = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.28, 8, 14, Math.PI), trimMat);
  archLintel.position.set(0, 2.22, 2.34);
  const doorRecess = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.98, 0.5, 12), doorDarkMat);
  doorRecess.rotation.x = Math.PI * 0.5;
  doorRecess.position.set(0, 1.48, 2.02);
  const doorLower = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.5, 0.48), doorDarkMat);
  doorLower.position.set(0, 0.75, 2.02);
  const interiorWarmGlow = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), lanternGlowMat);
  interiorWarmGlow.position.set(0.35, 1.5, 1.72);
  root.add(archLintel, doorRecess, doorLower, interiorWarmGlow);

  // 4 dangling warm-amber glowing acorn lanterns under the mossy porch eaves
  const lanternsGroup = new THREE.Group();
  const lanternCoords: ReadonlyArray<readonly [number, number, number]> = [
    [-1.42, 2.42, 2.75],
    [-0.58, 2.72, 2.86],
    [0.52, 2.72, 2.86],
    [1.42, 2.42, 2.75],
  ];
  for (const [lx, ly, lz] of lanternCoords) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 5), trimMat);
    cord.position.set(lx, ly + 0.24, lz);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.14, 7), lanternCapMat);
    cap.position.set(lx, ly + 0.06, lz);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), lanternGlowMat);
    bulb.scale.set(0.95, 1.28, 0.95);
    bulb.position.set(lx, ly - 0.1, lz);
    lanternsGroup.add(cord, cap, bulb);
  }
  root.add(lanternsGroup);
  rig.swayGroup = lanternsGroup;

  // Cozy round glowing Kokiri windows on left & right walls
  for (const side of [-1, 1] as const) {
    const winRim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.09, 8, 16), trimMat);
    winRim.rotation.y = Math.PI * 0.5;
    winRim.position.set(side * 2.28, 2.4, 0.35);
    const winGlass = new THREE.Mesh(new THREE.CircleGeometry(0.42, 14), windowMat);
    winGlass.rotation.y = side * Math.PI * 0.5;
    winGlass.position.set(side * 2.31, 2.4, 0.35);
    root.add(winRim, winGlass);
  }

  // Lush mossy dome roof with overhanging tufts + upper round wood-lattice gable window
  const roofMain = new THREE.Mesh(
    new THREE.SphereGeometry(2.92, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    roofMat
  );
  roofMain.scale.set(1.08, 0.92, 1.1);
  roofMain.position.y = 3.72;
  const roofMossTop = new THREE.Mesh(new THREE.DodecahedronGeometry(1.7, 1), roofMossMat);
  roofMossTop.scale.set(1.32, 0.62, 1.32);
  roofMossTop.position.set(0, 5.75, 0.15);
  const porchMoss = new THREE.Mesh(new THREE.DodecahedronGeometry(1.25, 1), roofMossMat);
  porchMoss.scale.set(1.55, 0.58, 0.92);
  porchMoss.position.set(0, 3.68, 2.38);

  // Upper round attic window with crossed wood lattice (matching Kokiri cottage reference)
  const atticRim = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.11, 8, 14), barkMat);
  atticRim.position.set(0, 4.95, 2.12);
  atticRim.rotation.x = -0.32;
  const atticGlass = new THREE.Mesh(new THREE.CircleGeometry(0.48, 12), windowMat);
  atticGlass.position.set(0, 4.95, 2.1);
  atticGlass.rotation.x = -0.32;
  const latticeH = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.08), trimMat);
  latticeH.position.set(0, 4.95, 2.18);
  latticeH.rotation.x = -0.32;
  const latticeV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.92, 0.08), trimMat);
  latticeV.position.set(0, 4.95, 2.18);
  latticeV.rotation.x = -0.32;

  // Natural tree-branch trunk rising from back of mossy dome
  const crownTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.58, 2.15, 8), trimMat);
  crownTrunk.position.set(-0.95, 5.85, -0.75);
  crownTrunk.rotation.z = 0.22;
  root.add(roofMain, roofMossTop, porchMoss, atticRim, atticGlass, latticeH, latticeV, crownTrunk);

  root.scale.set(w / 6.2, h / 6.8, d / 6.2);
  root.position.y = -h * 0.5;
  rig.group.add(root);
  return rig;
}

function createKokiriSignTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Warm weathered cedar plank background
  const grad = ctx.createLinearGradient(0, 0, 0, 160);
  grad.addColorStop(0, '#c6935a');
  grad.addColorStop(0.5, '#b27d46');
  grad.addColorStop(1, '#986736');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 160);

  // Subtle horizontal wood grain lines
  ctx.strokeStyle = 'rgba(72, 40, 16, 0.35)';
  ctx.lineWidth = 2;
  for (let y = 16; y < 156; y += 18) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + 4, 170, y - 4, 256, y);
    ctx.stroke();
  }

  // Carved rustic border
  ctx.strokeStyle = '#5c3618';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 240, 144);

  // Stylized Kokiri / Hylian rune glyphs (two carved lines + directional arrow)
  ctx.strokeStyle = '#3b210d';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  const rows = [52, 92];
  for (const ry of rows) {
    for (let x = 28; x <= 212; x += 22) {
      ctx.beginPath();
      ctx.moveTo(x, ry - 9);
      ctx.lineTo(x + 6, ry + 8);
      ctx.lineTo(x + 12, ry - 6);
      ctx.stroke();
    }
  }
  // Small direction arrow along the bottom
  ctx.beginPath();
  ctx.moveTo(64, 126);
  ctx.lineTo(192, 126);
  ctx.lineTo(176, 114);
  ctx.moveTo(192, 126);
  ctx.lineTo(176, 138);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 12. ハイラル城＆城門 (hyrule_castle_gate)
 * Majestic white limestone fairytale castle with twin towers, royal blue spires & golden pennants.
 */
export function buildHyruleCastleGateRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const w = Math.max(10, entity.transform.width || 24);
  const h = Math.max(10, entity.transform.height || 26);
  const d = Math.max(6, entity.transform.depth || 14);
  const root = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.62, metalness: 0.08 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.72, metalness: 0.1 });
  const spireBlueMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.45, metalness: 0.28 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    emissive: '#b45309',
    emissiveIntensity: 0.35,
    metalness: 0.85,
    roughness: 0.2,
  });
  const bannerMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.55 });
  const gateDarkMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 });

  // Outer curtain walls + arched castle gatehouse
  const wallBase = new THREE.Mesh(new THREE.BoxGeometry(22.0, 7.5, 5.4), stoneMat);
  wallBase.position.set(0, 3.75, 0);
  const gateArch = new THREE.Mesh(new THREE.BoxGeometry(5.2, 4.6, 5.7), gateDarkMat);
  gateArch.position.set(0, 2.3, 0);
  const crestGold = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), goldMat);
  crestGold.scale.set(1.1, 1.1, 0.35);
  crestGold.position.set(0, 6.2, 2.85);
  root.add(wallBase, gateArch, crestGold);

  // Grand central royal keep rising high above the gatehouse
  const centralKeep = new THREE.Mesh(new THREE.BoxGeometry(9.2, 14.5, 8.2), stoneMat);
  centralKeep.position.set(0, 9.5, -2.6);
  const mainSpire = new THREE.Mesh(new THREE.ConeGeometry(4.4, 8.2, 8), spireBlueMat);
  mainSpire.position.set(0, 20.8, -2.6);
  const mainFinial = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), goldMat);
  mainFinial.position.set(0, 25.3, -2.6);
  root.add(centralKeep, mainSpire, mainFinial);

  // 4 soaring fairytale turrets with blue conical roofs & crimson flags
  const turrets: ReadonlyArray<readonly [number, number, number, number]> = [
    [-9.4, 11.2, 1.4, 2.1],
    [9.4, 11.2, 1.4, 2.1],
    [-5.6, 15.6, -2.4, 1.85],
    [5.6, 15.6, -2.4, 1.85],
  ];
  for (const [tx, th, tz, tr] of turrets) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(tr, tr * 1.12, th, 12), stoneMat);
    tower.position.set(tx, th * 0.5, tz);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(tr * 1.24, tr * 1.12, 0.8, 12), trimMat);
    collar.position.set(tx, th, tz);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(tr * 1.38, 4.6, 10), spireBlueMat);
    roof.position.set(tx, th + 2.6, tz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.8, 6), goldMat);
    pole.position.set(tx, th + 5.5, tz);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.65, 0.08), bannerMat);
    flag.position.set(tx + 0.72, th + 5.95, tz);
    root.add(tower, collar, roof, pole, flag);
  }

  root.scale.set(w / 24.0, h / 26.0, d / 14.0);
  root.position.y = -h * 0.5;
  rig.group.add(root);
  return rig;
}

/**
 * 13. シーカーストーン (gossip_stone)
 * Iconic teardrop stone monolith emblazoned with the glowing cyan Sheikah Eye emblem.
 */
export function buildGossipStoneRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const w = Math.max(0.7, entity.transform.width || 1.25);
  const h = Math.max(1.0, entity.transform.height || 1.85);
  const root = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    roughness: 0.76,
    metalness: 0.12,
  });
  const baseMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    roughness: 0.85,
  });

  // Ground stone plinth
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 0.22, 10), baseMat);
  plinth.position.y = 0.11;
  root.add(plinth);

  // Teardrop / egg-shaped monolith body
  const bodyGroup = new THREE.Group();
  const bodyLower = new THREE.Mesh(new THREE.SphereGeometry(0.58, 16, 12), stoneMat);
  bodyLower.scale.set(1.0, 1.38, 0.74);
  bodyLower.position.y = 0.88;
  const bodyTip = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.65, 14), stoneMat);
  bodyTip.scale.set(1.0, 1.0, 0.74);
  bodyTip.position.y = 1.62;
  bodyGroup.add(bodyLower, bodyTip);

  // Glowing Sheikah Eye plaque on front face
  const eyeTex = createSheikahEyeTexture();
  if (eyeTex) rig.textures.push(eyeTex);
  const eyeMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    ...(eyeTex ? { map: eyeTex, emissiveMap: eyeTex } : {}),
    emissive: '#38bdf8',
    emissiveIntensity: 1.35,
    transparent: true,
    roughness: 0.2,
  });
  const eyePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.74), eyeMat);
  eyePlane.position.set(0, 0.96, 0.44);
  bodyGroup.add(eyePlane);

  root.add(bodyGroup);
  rig.swayGroup = bodyGroup;

  root.scale.set(w / 1.4, h / 1.95, w / 1.4);
  root.position.y = -h * 0.5;
  rig.group.add(root);
  return rig;
}

/**
 * 14. 刈れる草むら (grass_tuft)
 * Vibrant Hyrule Field & Kokiri Forest emerald grass cluster that sways in the wind & slices for Rupees!
 */
export function buildGrassTuftRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const w = Math.max(0.5, entity.transform.width || 1.15);
  const h = Math.max(0.4, entity.transform.height || 0.85);
  const root = new THREE.Group();

  const bladeMatDark = new THREE.MeshStandardMaterial({
    color: entity.renderable.color || '#16a34a',
    roughness: 0.78,
  });
  const bladeMatBright = new THREE.MeshStandardMaterial({
    color: '#4ade80',
    roughness: 0.72,
  });

  const tuftGroup = new THREE.Group();
  const bladeCount = 7;
  for (let i = 0; i < bladeCount; i++) {
    const a = (i / bladeCount) * Math.PI * 2;
    const isOuter = i % 2 === 0;
    const bh = isOuter ? 0.78 : 0.64;
    const blade = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, bh, 4),
      isOuter ? bladeMatBright : bladeMatDark
    );
    blade.scale.set(1.15, 1.0, 0.32);
    const rad = isOuter ? 0.24 : 0.12;
    blade.position.set(Math.cos(a) * rad, bh * 0.46, Math.sin(a) * rad);
    blade.rotation.y = -a + Math.PI * 0.5;
    blade.rotation.z = isOuter ? -0.34 : -0.16;
    tuftGroup.add(blade);
  }
  const centerBlade = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.86, 4), bladeMatBright);
  centerBlade.scale.set(1.0, 1.0, 0.35);
  centerBlade.position.y = 0.43;
  tuftGroup.add(centerBlade);

  root.add(tuftGroup);
  rig.swayGroup = tuftGroup;

  root.scale.set(w / 1.1, h / 0.86, w / 1.1);
  root.position.y = -h * 0.5;
  rig.group.add(root);
  return rig;
}

/**
 * 15. コキリの道しるべ看板＆紫の花 (kokiri_signpost)
 * Wooden Kokiri Forest trail signpost carved with Hylian runes, mossy stones & blooming purple wildflowers.
 */
export function buildKokiriSignpostRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const w = Math.max(0.8, entity.transform.width || 1.5);
  const h = Math.max(1.0, entity.transform.height || 1.75);
  const root = new THREE.Group();

  const postMat = new THREE.MeshStandardMaterial({ color: '#6b4226', roughness: 0.9 });
  const signTex = createKokiriSignTexture();
  if (signTex) rig.textures.push(signTex);
  const boardMat = new THREE.MeshStandardMaterial({
    color: signTex ? '#ffffff' : '#b7824a',
    ...(signTex ? { map: signTex } : {}),
    roughness: 0.82,
  });
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#788277', roughness: 0.88 });
  const mossMat = new THREE.MeshStandardMaterial({ color: '#4d7c0f', roughness: 0.84 });
  const petalDarkMat = new THREE.MeshStandardMaterial({ color: '#9333ea', roughness: 0.55 });
  const petalLightMat = new THREE.MeshStandardMaterial({ color: '#c084fc', roughness: 0.5 });
  const pollenMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#f59e0b',
    emissiveIntensity: 0.45,
  });

  // Wooden post + slightly rustic tilted Hylian wooden board
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 1.25, 7), postMat);
  post.position.y = 0.62;
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.72, 0.1), boardMat);
  board.position.set(0, 1.32, 0.04);
  board.rotation.z = -0.04;
  root.add(post, board);

  // Mossy base stones & cluster of Kokiri purple forest wildflowers
  const rockA = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), stoneMat);
  rockA.scale.set(1.25, 0.65, 1.0);
  rockA.position.set(-0.34, 0.14, 0.14);
  const rockB = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), mossMat);
  rockB.scale.set(1.2, 0.55, 1.1);
  rockB.position.set(0.32, 0.12, 0.16);
  root.add(rockA, rockB);

  const flowerCoords: ReadonlyArray<readonly [number, number, number, boolean]> = [
    [-0.46, 0.24, 0.34, true],
    [-0.18, 0.2, 0.4, false],
    [0.24, 0.22, 0.38, true],
    [0.48, 0.26, 0.28, false],
    [0.04, 0.19, 0.46, true],
  ];
  for (const [fx, fy, fz, bright] of flowerCoords) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, fy, 5), mossMat);
    stem.position.set(fx, fy * 0.5, fz);
    const bloom = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.11, 0),
      bright ? petalLightMat : petalDarkMat
    );
    bloom.scale.set(1.2, 0.55, 1.2);
    bloom.position.set(fx, fy + 0.03, fz);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), pollenMat);
    core.position.set(fx, fy + 0.06, fz);
    root.add(stem, bloom, core);
  }

  root.scale.set(w / 1.45, h / 1.72, w / 1.45);
  root.position.y = -h * 0.5;
  rig.group.add(root);
  return rig;
}

/**
 * 16. 森のランタンアーチ (forest_lantern_arch)
 * Overhead gnarled mossy Kokiri Forest log bridge/arch with 3 warm swaying glowing acorn lanterns.
 */
export function buildForestLanternArchRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const w = Math.max(4.0, entity.transform.width || 8.2);
  const h = Math.max(3.0, entity.transform.height || 5.2);
  const d = Math.max(1.2, entity.transform.depth || 2.2);
  const root = new THREE.Group();

  const barkMat = new THREE.MeshStandardMaterial({ color: '#5c3a1e', roughness: 0.9 });
  const mossMat = new THREE.MeshStandardMaterial({ color: '#4d7c0f', roughness: 0.82 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#3f7d20', roughness: 0.8 });
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: '#fde047',
    emissive: '#f97316',
    emissiveIntensity: 1.85,
    roughness: 0.18,
  });

  // Left & right gnarled tree-root support pillars
  for (const side of [-1, 1] as const) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.68, 4.3, 8), barkMat);
    trunk.position.set(side * 3.65, 2.15, 0);
    trunk.rotation.z = side * 0.1;
    const mossBase = new THREE.Mesh(new THREE.DodecahedronGeometry(0.72, 1), mossMat);
    mossBase.scale.set(1.2, 0.65, 1.1);
    mossBase.position.set(side * 3.85, 0.4, 0);
    root.add(trunk, mossBase);
  }

  // Spanning curved log-bridge arch across the Kokiri trail + mossy top ridge
  const archSpan = new THREE.Mesh(new THREE.TorusGeometry(3.75, 0.34, 8, 18, Math.PI), barkMat);
  archSpan.scale.set(1.0, 0.38, 1.0);
  archSpan.position.set(0, 3.65, 0);
  root.add(archSpan);

  // Small log-deck cross planks & lush moss tufts crowning the arch
  for (let i = -4; i <= 4; i++) {
    const t = i / 4;
    const x = t * 3.1;
    const y = 4.92 - t * t * 0.62;
    const plank = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.18, 6), barkMat);
    plank.rotation.x = Math.PI * 0.5;
    plank.position.set(x, y, 0);
    root.add(plank);
    if (Math.abs(i) % 2 === 0) {
      const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), leafMat);
      tuft.scale.set(1.3, 0.55, 1.1);
      tuft.position.set(x, y + 0.22, (i % 4 === 0 ? 0.28 : -0.28));
      root.add(tuft);
    }
  }

  // 3 hanging warm-amber acorn lanterns swaying beneath the mossy log arch
  const lanternGroup = new THREE.Group();
  for (const [lx, ly] of [
    [-2.05, 4.08],
    [0.0, 4.38],
    [2.05, 4.08],
  ] as const) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.58, 5), barkMat);
    cord.position.set(lx, ly + 0.28, 0);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.16, 7), mossMat);
    cap.position.set(lx, ly, 0);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), lanternGlowMat);
    bulb.scale.set(0.95, 1.32, 0.95);
    bulb.position.set(lx, ly - 0.18, 0);
    lanternGroup.add(cord, cap, bulb);
  }
  root.add(lanternGroup);
  rig.swayGroup = lanternGroup;

  root.scale.set(w / 8.2, h / 5.2, d / 2.2);
  root.position.y = -h * 0.5;
  rig.group.add(root);
  return rig;
}

/**
 * 17. Z注目ロックオンマーカー (z_target_reticle)
 * Iconic 3D crimson-gold orbiting Z-Target lock-on chevrons + overhead floating target pyramid!
 */
export function buildZTargetReticleRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const w = Math.max(1.2, entity.transform.width || 2.1);
  const h = Math.max(1.2, entity.transform.height || 2.4);
  const root = new THREE.Group();

  const crimsonMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#ff2a2a',
    emissiveIntensity: 2.1,
    roughness: 0.15,
    metalness: 0.2,
  });
  const whiteCoreMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#fef08a',
    emissiveIntensity: 2.2,
    roughness: 0.1,
  });

  // 4 orbiting triangular chevrons framing the locked target's torso
  const spinGroup = new THREE.Group();
  spinGroup.position.y = 0.0;
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2;
    const holder = new THREE.Group();
    holder.rotation.y = angle;

    const chevron = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.42, 3), crimsonMat);
    chevron.rotation.z = Math.PI * 0.5; // point inward toward target center
    chevron.position.set(0.98, 0, 0);
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 3), whiteCoreMat);
    core.rotation.z = Math.PI * 0.5;
    core.position.set(0.94, 0, 0);

    holder.add(chevron, core);
    spinGroup.add(holder);
  }
  root.add(spinGroup);
  rig.spinGroup = spinGroup;

  // Overhead downward-pointing crimson-gold lock-on arrow hovering above the target
  const arrowGroup = new THREE.Group();
  arrowGroup.position.y = 1.38;
  const arrowCone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.46, 4), crimsonMat);
  arrowCone.rotation.x = Math.PI; // point downward at enemy
  const arrowCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), whiteCoreMat);
  arrowCore.position.y = 0.12;
  arrowGroup.add(arrowCone, arrowCore);
  root.add(arrowGroup);
  rig.swayGroup = arrowGroup;

  root.scale.set(w / 2.1, h / 2.4, w / 2.1);
  rig.group.add(root);
  return rig;
}

export function animateOcarinaVisualRig(
  rig: VisualPresetRig,
  _entity: Entity,
  elapsedTime: number
): boolean {
  const phase = elapsedTime + rig.animPhase;
  switch (rig.preset) {
    case 'master_sword_pedestal':
      if (rig.spinGroup) {
        rig.spinGroup.rotation.y = phase * 1.15;
        rig.spinGroup.position.y = 1.2 + Math.sin(phase * 2.1) * 0.1;
      }
      return true;
    case 'navi_fairy':
      if (rig.swayGroup) {
        rig.swayGroup.rotation.z = Math.sin(phase * 18.0) * 0.22;
        rig.swayGroup.scale.x = 0.88 + Math.abs(Math.sin(phase * 18.0)) * 0.24;
      }
      if (rig.spinGroup) {
        rig.spinGroup.position.y = Math.sin(phase * 3.4) * 0.14;
      }
      return true;
    case 'hyrule_rupee':
    case 'heart_container':
      if (rig.spinGroup) {
        rig.spinGroup.rotation.y = phase * 2.1;
        rig.spinGroup.position.y = Math.sin(phase * 2.8) * 0.12;
      }
      return true;
    case 'sacred_torch':
      if (rig.swayGroup) {
        const flick = 0.9 + Math.sin(phase * 13.0) * 0.12 + Math.cos(phase * 21.0) * 0.06;
        rig.swayGroup.scale.set(0.95 + Math.sin(phase * 9.0) * 0.08, flick, 0.95 + Math.cos(phase * 11.0) * 0.08);
      }
      return true;
    case 'gohma_boss':
      if (rig.swayGroup) {
        rig.swayGroup.position.y = 1.45 + Math.sin(phase * 3.2) * 0.12;
        rig.swayGroup.rotation.z = Math.sin(phase * 2.1) * 0.05;
      }
      return true;
    case 'great_deku_tree':
      if (rig.swayGroup) {
        rig.swayGroup.rotation.z = Math.sin(phase * 0.65) * 0.018;
      }
      if (rig.spinGroup) {
        rig.spinGroup.rotation.y = phase * 0.35;
      }
      return true;
    case 'kokiri_house':
    case 'forest_lantern_arch':
      if (rig.swayGroup) {
        rig.swayGroup.rotation.z = Math.sin(phase * 1.8) * 0.032;
      }
      return true;
    case 'z_target_reticle':
      if (rig.spinGroup) {
        rig.spinGroup.rotation.y = phase * 3.8;
        const pulse = 0.94 + Math.sin(phase * 8.0) * 0.08;
        rig.spinGroup.scale.set(pulse, 1.0, pulse);
      }
      if (rig.swayGroup) {
        rig.swayGroup.position.y = 1.38 + Math.sin(phase * 6.5) * 0.14;
        rig.swayGroup.rotation.y = phase * 2.8;
      }
      return true;
    case 'gossip_stone':
      if (rig.swayGroup) {
        rig.swayGroup.scale.y = 1.0 + Math.sin(phase * 2.2) * 0.018;
      }
      return true;
    case 'grass_tuft':
      if (rig.swayGroup) {
        rig.swayGroup.rotation.z = Math.sin(phase * 2.4) * 0.09;
        rig.swayGroup.rotation.x = Math.cos(phase * 1.9) * 0.06;
      }
      return true;
    case 'temple_of_time':
    case 'ocarina_chest':
    case 'ceramic_pot':
    case 'hyrule_castle_gate':
    case 'kokiri_signpost':
      return true;
    default:
      return false;
  }
}
