import * as THREE from 'three';
import type { Entity } from '../core/Entity';
import type { VisualPresetRig } from './KartVisuals';

const _clockTextures = new Map<string, THREE.CanvasTexture>();

function getClockFaceTexture(accentHex: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cached = _clockTextures.get(accentHex);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Warm cream luminous dial
  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 120);
  grad.addColorStop(0, '#fffbeb');
  grad.addColorStop(0.82, '#fef3c7');
  grad.addColorStop(1, '#d97706');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(128, 128, 120, 0, Math.PI * 2);
  ctx.fill();

  // Outer brass bezel ring
  ctx.strokeStyle = accentHex || '#92400e';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.stroke();

  // 12 hour tick marks
  ctx.strokeStyle = '#1e293b';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const major = i % 3 === 0;
    const r0 = major ? 76 : 86;
    const r1 = 102;
    ctx.lineWidth = major ? 7 : 3.5;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0);
    ctx.lineTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1);
    ctx.stroke();
  }

  // Hour & minute hands (10:10 iconic pose)
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(86, 98);
  ctx.stroke();

  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(182, 86);
  ctx.stroke();

  ctx.fillStyle = '#b45309';
  ctx.beginPath();
  ctx.arc(128, 128, 10, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  _clockTextures.set(accentHex, tex);
  return tex;
}

function createBaseRig(entity: Entity): VisualPresetRig {
  return {
    preset: entity.renderable.visualPreset!,
    group: new THREE.Group(),
    textures: [],
    animPhase: ((entity.transform.x * 0.37 + entity.transform.z * 0.53) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2),
    lastX: entity.transform.x,
    lastZ: entity.transform.z,
    lastYaw: entity.transform.rotationY,
  };
}

/**
 * 1. battle_bus — 空飛ぶバトルバス（気球キャノピー・バーナー炎・装甲バス車体・ヘッドライト＆推進ブースター）
 */
export function buildBattleBusRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const g = rig.group;
  const w = Math.max(4.5, entity.transform.width || 7.2);
  const h = Math.max(2.0, entity.transform.height || 2.6);
  const d = Math.max(2.2, entity.transform.depth || 2.8);

  const busColor = entity.renderable.color || '#1d4ed8';
  const accentColor = entity.renderable.visualAccent || '#facc15';

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: busColor,
    roughness: 0.32,
    metalness: 0.25,
    clearcoat: 0.65,
    clearcoatRoughness: 0.2,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.35,
    metalness: 0.2,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.28,
    metalness: 0.85,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.5,
    metalness: 0.65,
  });
  const windowMat = new THREE.MeshPhysicalMaterial({
    color: '#7dd3fc',
    roughness: 0.1,
    metalness: 0.15,
    clearcoat: 0.9,
    emissive: '#0284c7',
    emissiveIntensity: 0.35,
  });
  const lampMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
  const tailMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });

  // Main bus hull
  const hull = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.78, d), bodyMat);
  hull.position.y = h * 0.04;
  g.add(hull);

  // Tapered upper roof cap
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, h * 0.2, d * 0.88), bodyMat);
  roof.position.y = h * 0.5;
  g.add(roof);

  // Yellow racing stripe along both sides
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, h * 0.14, d + 0.05), stripeMat);
  stripe.position.y = -h * 0.04;
  g.add(stripe);

  // Side windows strip
  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.74, h * 0.3, d + 0.06), windowMat);
  sideWin.position.set(-w * 0.03, h * 0.2, 0);
  g.add(sideWin);

  // Front windshield (+X is flight direction in Battle Royale)
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.16, h * 0.36, d * 0.82), windowMat);
  windshield.position.set(w * 0.5 + 0.02, h * 0.18, 0);
  g.add(windshield);

  // Front grille & bumper
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.32, h * 0.22, d * 1.04), metalMat);
  bumper.position.set(w * 0.52, -h * 0.24, 0);
  g.add(bumper);

  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.14, 12), lampMat);
    hl.rotation.z = Math.PI / 2;
    hl.position.set(w * 0.53, -h * 0.06, side * d * 0.34);
    g.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.28), tailMat);
    tl.position.set(-w * 0.52, -h * 0.06, side * d * 0.34);
    g.add(tl);
  }

  // 4 underside wheels
  const wheelGeo = new THREE.CylinderGeometry(h * 0.26, h * 0.26, 0.34, 14);
  wheelGeo.rotateX(Math.PI / 2);
  for (const wx of [-w * 0.32, w * 0.3]) {
    for (const wz of [-d * 0.46, d * 0.46]) {
      const wheel = new THREE.Mesh(wheelGeo, darkMetalMat);
      wheel.position.set(wx, -h * 0.4, wz);
      g.add(wheel);
    }
  }

  // Rear twin booster flame cones (animated)
  const flames: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.45, 10), darkMetalMat);
    nozzle.rotation.z = Math.PI / 2;
    nozzle.position.set(-w * 0.55, -h * 0.16, side * d * 0.24);
    g.add(nozzle);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.26, 1.35, 10),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.9 })
    );
    flame.rotation.z = Math.PI / 2;
    flame.position.set(-w * 0.55 - 0.85, -h * 0.16, side * d * 0.24);
    g.add(flame);
    flames.push(flame);
  }
  rig.exhaustFlames = flames;

  // Overhead hot-air balloon assembly (sways gently)
  const balloonGroup = new THREE.Group();
  balloonGroup.position.set(0, h * 0.55, 0);

  // 4 rigging struts from bus roof to balloon basket ring
  const strutGeo = new THREE.CylinderGeometry(0.06, 0.06, 3.2, 6);
  for (const sx of [-1.4, 1.4]) {
    for (const sz of [-0.95, 0.95]) {
      const strut = new THREE.Mesh(strutGeo, metalMat);
      strut.position.set(sx * 0.72, 1.5, sz * 0.72);
      strut.rotation.z = sx > 0 ? -0.18 : 0.18;
      strut.rotation.x = sz > 0 ? 0.14 : -0.14;
      balloonGroup.add(strut);
    }
  }

  // Glowing burner flame
  const burner = new THREE.Mesh(
    new THREE.ConeGeometry(0.42, 0.95, 10),
    new THREE.MeshBasicMaterial({ color: '#fb923c' })
  );
  burner.position.set(0, 2.35, 0);
  balloonGroup.add(burner);

  // Striped hot-air balloon envelope
  const balloonMat = new THREE.MeshPhysicalMaterial({
    color: '#2563eb',
    roughness: 0.42,
    metalness: 0.08,
    clearcoat: 0.3,
  });
  const balloon = new THREE.Mesh(new THREE.SphereGeometry(2.65, 18, 14), balloonMat);
  balloon.scale.set(1.06, 1.18, 1.0);
  balloon.position.set(0, 5.15, 0);
  balloonGroup.add(balloon);

  // Equatorial gold belt around balloon
  const belt = new THREE.Mesh(new THREE.TorusGeometry(2.74, 0.16, 10, 24), stripeMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.set(0, 5.15, 0);
  balloonGroup.add(belt);

  // Top crown cap
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.95, 0.42, 12), stripeMat);
  crown.position.set(0, 8.2, 0);
  balloonGroup.add(crown);

  g.add(balloonGroup);
  rig.swayGroup = balloonGroup;
  return rig;
}

/**
 * 2. loot_llama — 鮮やかな紫・ピンク・シアンのピニャータ風ルートラマ
 */
export function buildLootLlamaRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const g = rig.group;
  const h = Math.max(1.2, entity.transform.height || 1.9);
  const s = h / 1.9;

  const purpleMat = new THREE.MeshStandardMaterial({
    color: entity.renderable.color || '#a855f7',
    roughness: 0.55,
    metalness: 0.08,
    emissive: '#7e22ce',
    emissiveIntensity: 0.25,
  });
  const pinkMat = new THREE.MeshStandardMaterial({
    color: entity.renderable.visualAccent || '#ec4899',
    roughness: 0.5,
    metalness: 0.1,
  });
  const cyanMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    roughness: 0.42,
    metalness: 0.12,
    emissive: '#0284c7',
    emissiveIntensity: 0.35,
  });
  const saddleMat = new THREE.MeshStandardMaterial({
    color: '#78350f',
    roughness: 0.72,
    metalness: 0.15,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    roughness: 0.25,
    metalness: 0.85,
  });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });

  const bodyRoot = new THREE.Group();
  bodyRoot.position.y = -h * 0.5;
  bodyRoot.scale.setScalar(s);

  // 4 striped legs
  for (const lx of [-0.24, 0.24]) {
    for (const lz of [-0.36, 0.36]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.68, 0.18), cyanMat);
      leg.position.set(lx, 0.34, lz);
      bodyRoot.add(leg);
      const hoof = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.2), saddleMat);
      hoof.position.set(lx, 0.06, lz);
      bodyRoot.add(hoof);
    }
  }

  // Barrel torso with multi-colored fringe layers
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.66, 1.18), purpleMat);
  torso.position.set(0, 0.95, 0);
  bodyRoot.add(torso);

  const fringeMid = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.22, 1.22), pinkMat);
  fringeMid.position.set(0, 0.78, 0);
  bodyRoot.add(fringeMid);

  // Saddle & golden side loot pouches
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.18, 0.56), saddleMat);
  saddle.position.set(0, 1.28, 0.04);
  bodyRoot.add(saddle);
  for (const side of [-1, 1]) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.38, 0.44), saddleMat);
    pouch.position.set(side * 0.44, 1.0, 0.04);
    bodyRoot.add(pouch);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.16), goldMat);
    buckle.position.set(side * 0.53, 1.06, 0.04);
    bodyRoot.add(buckle);
  }

  // Tall neck & head facing -Z
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.62, 0.36), purpleMat);
  neck.position.set(0, 1.48, -0.44);
  bodyRoot.add(neck);

  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.42), cyanMat);
  collar.position.set(0, 1.3, -0.44);
  bodyRoot.add(collar);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.54), pinkMat);
  head.position.set(0, 1.82, -0.56);
  bodyRoot.add(head);

  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.26), whiteMat);
  snout.position.set(0, 1.74, -0.9);
  bodyRoot.add(snout);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 0.14), purpleMat);
    ear.position.set(side * 0.15, 2.14, -0.48);
    ear.rotation.z = -side * 0.14;
    bodyRoot.add(ear);

    const eyeBg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.12), whiteMat);
    eyeBg.position.set(side * 0.21, 1.86, -0.68);
    bodyRoot.add(eyeBg);
    const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.07), eyeMat);
    pupil.position.set(side * 0.22, 1.86, -0.7);
    bodyRoot.add(pupil);
  }

  // Fluffy tail
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.28), cyanMat);
  tail.position.set(0, 1.12, 0.66);
  tail.rotation.x = 0.4;
  bodyRoot.add(tail);

  g.add(bodyRoot);
  rig.swayGroup = bodyRoot;
  return rig;
}

/**
 * 3. treasure_chest — 黄金の輝きが漏れる豪華な木製＆真鍮の宝箱
 */
export function buildTreasureChestRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const g = rig.group;
  const w = Math.max(0.8, entity.transform.width || 1.4);
  const h = Math.max(0.6, entity.transform.height || 1.0);
  const d = Math.max(0.6, entity.transform.depth || 1.0);

  const woodMat = new THREE.MeshStandardMaterial({
    color: '#7c2d12',
    roughness: 0.72,
    metalness: 0.08,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: entity.renderable.color || '#f59e0b',
    roughness: 0.24,
    metalness: 0.85,
    emissive: '#b45309',
    emissiveIntensity: 0.3,
  });
  const glowMat = new THREE.MeshBasicMaterial({
    color: entity.renderable.visualAccent || '#fef08a',
  });

  // Lower wooden box
  const base = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.58, d), woodMat);
  base.position.y = -h * 0.21;
  g.add(base);

  // Curved barrel lid
  const lid = new THREE.Mesh(
    new THREE.CylinderGeometry(d * 0.5, d * 0.5, w, 12, 1, false, 0, Math.PI),
    woodMat
  );
  lid.rotation.z = Math.PI / 2;
  lid.rotation.y = Math.PI / 2;
  lid.position.y = h * 0.1;
  g.add(lid);

  // Golden glowing treasure seam
  const seam = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, h * 0.09, d * 0.96), glowMat);
  seam.position.y = h * 0.09;
  g.add(seam);

  // Forged gold vertical straps
  for (const sx of [-w * 0.36, w * 0.36]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.1, h * 0.64, d + 0.05), goldMat);
    strap.position.set(sx, -h * 0.2, 0);
    g.add(strap);

    const lidStrap = new THREE.Mesh(
      new THREE.CylinderGeometry(d * 0.52, d * 0.52, w * 0.1, 12, 1, false, 0, Math.PI),
      goldMat
    );
    lidStrap.rotation.z = Math.PI / 2;
    lidStrap.rotation.y = Math.PI / 2;
    lidStrap.position.set(sx, h * 0.1, 0);
    g.add(lidStrap);
  }

  // Front ornate lock clasp (on both +Z and -Z so it reads from any angle)
  for (const sz of [-1, 1]) {
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(w * 0.18, h * 0.24, 0.09), goldMat);
    clasp.position.set(0, h * 0.04, sz * (d * 0.5 + 0.03));
    g.add(clasp);
  }

  return rig;
}

/**
 * 4. supply_drop — パラシュート付き青色補給物資クレート＆ビーコン
 */
export function buildSupplyDropRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const g = rig.group;
  const w = Math.max(1.2, entity.transform.width || 1.8);
  const h = Math.max(1.2, entity.transform.height || 1.8);
  const d = Math.max(1.2, entity.transform.depth || 1.8);

  const crateMat = new THREE.MeshPhysicalMaterial({
    color: entity.renderable.color || '#0284c7',
    roughness: 0.38,
    metalness: 0.35,
    clearcoat: 0.35,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.5,
    metalness: 0.7,
  });
  const chuteMat = new THREE.MeshStandardMaterial({
    color: entity.renderable.visualAccent || '#facc15',
    roughness: 0.65,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const beaconMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });

  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), crateMat);
  g.add(box);

  // Reinforced edge ribs
  for (const sy of [-h * 0.44, h * 0.44]) {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.14, d + 0.08), trimMat);
    rim.position.y = sy;
    g.add(rim);
  }

  // Pulsing beacon orb on top
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), beaconMat);
  beacon.position.y = h * 0.58;
  g.add(beacon);

  // Overhead parachute canopy + rigging ropes
  const chuteGroup = new THREE.Group();
  chuteGroup.position.y = h * 0.5;
  const ropeGeo = new THREE.CylinderGeometry(0.03, 0.03, 2.2, 5);
  for (const rx of [-w * 0.4, w * 0.4]) {
    for (const rz of [-d * 0.4, d * 0.4]) {
      const rope = new THREE.Mesh(ropeGeo, trimMat);
      rope.position.set(rx * 1.15, 1.05, rz * 1.15);
      rope.rotation.z = rx > 0 ? -0.24 : 0.24;
      rope.rotation.x = rz > 0 ? 0.24 : -0.24;
      chuteGroup.add(rope);
    }
  }
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(w * 1.05, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
    chuteMat
  );
  canopy.position.y = 1.85;
  chuteGroup.add(canopy);

  g.add(chuteGroup);
  rig.swayGroup = chuteGroup;
  return rig;
}

/**
 * 5. slurp_barrel — 発光するシアンのスラープジュースが詰まった金属バンド樽
 */
export function buildSlurpBarrelRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const g = rig.group;
  const r = Math.max(0.4, (entity.transform.width || 1.2) * 0.48);
  const h = Math.max(0.8, entity.transform.height || 1.5);

  const shellMat = new THREE.MeshStandardMaterial({
    color: '#1e3a5f',
    roughness: 0.45,
    metalness: 0.65,
  });
  const slurpMat = new THREE.MeshPhysicalMaterial({
    color: entity.renderable.color || '#06b6d4',
    emissive: entity.renderable.visualAccent || '#22d3ee',
    emissiveIntensity: 0.95,
    roughness: 0.14,
    metalness: 0.1,
    clearcoat: 0.9,
  });
  const bandMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    roughness: 0.32,
    metalness: 0.85,
  });

  // Glowing Slurp inner core cylinder
  const core = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r * 0.92, h * 0.94, 16), slurpMat);
  g.add(core);

  // Top & bottom metal caps
  for (const sy of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.02, r * 1.02, h * 0.16, 16), shellMat);
    cap.position.y = sy * h * 0.44;
    g.add(cap);
  }

  // Steel reinforcement hoops
  for (const hy of [-h * 0.24, h * 0.24]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(r * 0.98, 0.055, 8, 18), bandMat);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = hy;
    g.add(hoop);
  }

  // Top glowing Slurp cap plug
  const plug = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.45, r * 0.45, 0.12, 12), slurpMat);
  plug.position.y = h * 0.54;
  g.add(plug);

  return rig;
}

/**
 * 6. clock_tower — ティルテッド風の煉瓦＆石造クロックタワー（4面発光文字盤＋尖塔屋根）
 */
export function buildClockTowerRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const g = rig.group;
  const w = Math.max(3.5, entity.transform.width || 6.0);
  const h = Math.max(10.0, entity.transform.height || 18.0);
  const d = Math.max(3.5, entity.transform.depth || 6.0);

  const brickMat = new THREE.MeshStandardMaterial({
    color: entity.renderable.color || '#b45309',
    roughness: 0.84,
    metalness: 0.05,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.78,
    metalness: 0.08,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: entity.renderable.visualAccent || '#1e293b',
    roughness: 0.55,
    metalness: 0.28,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    roughness: 0.25,
    metalness: 0.85,
  });

  // Main tower shaft (bottom-anchored inside entity height)
  const shaftH = h * 0.78;
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, shaftH, d * 0.9), brickMat);
  shaft.position.y = -h * 0.5 + shaftH * 0.5;
  g.add(shaft);

  // Stone base plinth & horizontal cornices
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w * 1.04, h * 0.14, d * 1.04), stoneMat);
  plinth.position.y = -h * 0.5 + h * 0.07;
  g.add(plinth);

  for (const frac of [0.36, 0.58, 0.78]) {
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(w * 0.98, 0.42, d * 0.98), stoneMat);
    ledge.position.y = -h * 0.5 + h * frac;
    g.add(ledge);
  }

  // 4 luminous clock faces near the upper belfry
  const clockTex = getClockFaceTexture('#92400e');
  const dialMat = new THREE.MeshStandardMaterial({
    color: '#fffbeb',
    ...(clockTex ? { map: clockTex } : {}),
    emissive: '#fef3c7',
    emissiveIntensity: 0.42,
    roughness: 0.35,
  });
  const dialR = Math.min(w, d) * 0.3;
  const dialY = -h * 0.5 + h * 0.68;
  const faceGeo = new THREE.CylinderGeometry(dialR, dialR, 0.18, 20);
  const dirs: Array<[number, number, number, number]> = [
    [0, d * 0.46, Math.PI / 2, 0],
    [0, -d * 0.46, Math.PI / 2, Math.PI],
    [w * 0.46, 0, Math.PI / 2, Math.PI / 2],
    [-w * 0.46, 0, Math.PI / 2, -Math.PI / 2],
  ];
  for (const [fx, fz, rx, rz] of dirs) {
    const face = new THREE.Mesh(faceGeo, dialMat);
    face.position.set(fx, dialY, fz);
    face.rotation.x = rx;
    face.rotation.z = rz;
    g.add(face);
  }

  // Steep pyramid spire roof + golden finial
  const roofH = h * 0.28;
  const spire = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.72, roofH, 4), roofMat);
  spire.rotation.y = Math.PI / 4;
  spire.position.y = -h * 0.5 + shaftH + roofH * 0.5;
  g.add(spire);

  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.16, h * 0.12, 8), goldMat);
  finial.position.y = -h * 0.5 + shaftH + roofH + h * 0.04;
  g.add(finial);

  return rig;
}

/**
 * 7. wooden_crate — 筋交い＆鉄製コーナー金具付きの補給木箱
 */
export function buildWoodenCrateRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const g = rig.group;
  const w = Math.max(0.6, entity.transform.width || 1.6);
  const h = Math.max(0.6, entity.transform.height || 1.6);
  const d = Math.max(0.6, entity.transform.depth || 1.6);

  const plankMat = new THREE.MeshStandardMaterial({
    color: entity.renderable.color || '#b45309',
    roughness: 0.85,
    metalness: 0.05,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: entity.renderable.visualAccent || '#78350f',
    roughness: 0.78,
    metalness: 0.08,
  });
  const bracketMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughness: 0.42,
    metalness: 0.78,
  });

  // Recessed inner crate body
  const core = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, h * 0.9, d * 0.9), plankMat);
  g.add(core);

  // Outer frame beams (top/bottom + 4 corners)
  for (const sy of [-h * 0.44, h * 0.44]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.14, d), frameMat);
    rail.position.y = sy;
    g.add(rail);
  }
  const postGeo = new THREE.BoxGeometry(w * 0.14, h * 0.88, d * 0.14);
  for (const sx of [-w * 0.44, w * 0.44]) {
    for (const sz of [-d * 0.44, d * 0.44]) {
      const post = new THREE.Mesh(postGeo, frameMat);
      post.position.set(sx, 0, sz);
      g.add(post);
    }
  }

  // Diagonal cross braces on front/back
  const diagLen = Math.hypot(w * 0.78, h * 0.78);
  const diagGeo = new THREE.BoxGeometry(diagLen, Math.min(w, h) * 0.11, d + 0.02);
  const diag = new THREE.Mesh(diagGeo, frameMat);
  diag.rotation.z = Math.atan2(h, w);
  g.add(diag);

  // Metal corner brackets
  const cornerGeo = new THREE.BoxGeometry(w * 0.2, h * 0.2, d * 0.2);
  for (const sx of [-w * 0.44, w * 0.44]) {
    for (const sy of [-h * 0.44, h * 0.44]) {
      for (const sz of [-d * 0.44, d * 0.44]) {
        const b = new THREE.Mesh(cornerGeo, bracketMat);
        b.position.set(sx, sy, sz);
        g.add(b);
      }
    }
  }

  return rig;
}

export function animateRoyaleVisualRig(
  rig: VisualPresetRig,
  _entity: Entity,
  elapsedTime: number,
  _dt: number
): boolean {
  if (rig.preset === 'battle_bus') {
    if (rig.swayGroup) {
      rig.swayGroup.rotation.z = Math.sin(elapsedTime * 1.6 + rig.animPhase) * 0.04;
      rig.swayGroup.rotation.x = Math.cos(elapsedTime * 1.2 + rig.animPhase) * 0.03;
    }
    if (rig.exhaustFlames) {
      for (let i = 0; i < rig.exhaustFlames.length; i++) {
        const pulse = 0.8 + Math.sin(elapsedTime * 34 + i * 2.1) * 0.3;
        rig.exhaustFlames[i].scale.set(pulse, 0.8 + pulse * 0.5, pulse);
      }
    }
    return true;
  }

  if (rig.preset === 'loot_llama' && rig.swayGroup) {
    rig.swayGroup.rotation.y = Math.sin(elapsedTime * 1.5 + rig.animPhase) * 0.08;
    return true;
  }

  if (rig.preset === 'supply_drop' && rig.swayGroup) {
    rig.swayGroup.rotation.z = Math.sin(elapsedTime * 1.8 + rig.animPhase) * 0.08;
    return true;
  }

  return false;
}
