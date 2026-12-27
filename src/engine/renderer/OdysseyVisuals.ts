import * as THREE from 'three';
import type { Entity } from '../core/Entity';
import type { VisualPresetRig } from './KartVisuals';

function createBaseRig(entity: Entity): VisualPresetRig {
  return {
    preset: entity.renderable.visualPreset!,
    group: new THREE.Group(),
    textures: [],
    animPhase:
      ((entity.transform.x * 0.37 + entity.transform.z * 0.59) % (Math.PI * 2) + Math.PI * 2) %
      (Math.PI * 2),
    lastX: entity.transform.x,
    lastZ: entity.transform.z,
    lastYaw: entity.transform.rotationY,
  };
}

function createQuestionBlockTexture(mainHex: string, accentHex: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Warm golden bevel gradient
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#fde047');
  grad.addColorStop(0.5, mainHex);
  grad.addColorStop(1, '#d97706');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Outer bevel frame
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 242, 242);

  ctx.strokeStyle = '#fef9c3';
  ctx.lineWidth = 5;
  ctx.strokeRect(16, 16, 224, 224);

  // Four corner rivets
  const rivets = [
    [32, 32],
    [224, 32],
    [32, 224],
    [224, 224],
  ];
  for (const [rx, ry] of rivets) {
    ctx.fillStyle = '#78350f';
    ctx.beginPath();
    ctx.arc(rx, ry, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(rx - 2, ry - 2, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bold classic "?" emblem with crisp drop shadow
  ctx.font = '900 162px "Arial Black", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#78350f';
  ctx.fillText('?', 135, 144);
  ctx.fillStyle = accentHex;
  ctx.fillText('?', 127, 136);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 1. odyssey_airship — オデッセイ号風・赤いシルクハット型飛行船
 */
export function buildOdysseyAirshipRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const g = rig.group;
  const w = Math.max(4.5, entity.transform.width || 7.2);
  const h = Math.max(3.5, entity.transform.height || 5.4);
  const d = Math.max(4.5, entity.transform.depth || 7.2);
  const s = Math.min(w / 7.2, h / 5.4, d / 7.2);

  const redMat = new THREE.MeshPhysicalMaterial({
    color: entity.renderable.color || '#dc2626',
    roughness: 0.28,
    metalness: 0.12,
    clearcoat: 0.8,
    clearcoatRoughness: 0.16,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.38,
    metalness: 0.08,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: entity.renderable.visualAccent || '#facc15',
    roughness: 0.22,
    metalness: 0.85,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: '#92400e',
    roughness: 0.78,
    metalness: 0.05,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#38bdf8',
    emissive: '#0284c7',
    emissiveIntensity: 0.45,
    roughness: 0.1,
    metalness: 0.1,
    clearcoat: 1.0,
  });
  const globeMat = new THREE.MeshPhysicalMaterial({
    color: '#fef08a',
    emissive: '#f59e0b',
    emissiveIntensity: 1.0,
    roughness: 0.12,
    metalness: 0.2,
    clearcoat: 1.0,
  });

  const root = new THREE.Group();
  root.position.y = -h * 0.5;
  root.scale.setScalar(s);

  // Lower hull / wooden keel
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 1.9, 0.9, 24), woodMat);
  hull.position.y = 0.65;
  root.add(hull);

  // Iconic wide top-hat brim deck
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(3.45, 3.6, 0.42, 28), redMat);
  brim.position.y = 1.25;
  root.add(brim);

  const brimTrim = new THREE.Mesh(new THREE.TorusGeometry(3.52, 0.1, 10, 32), goldMat);
  brimTrim.rotation.x = Math.PI / 2;
  brimTrim.position.y = 1.3;
  root.add(brimTrim);

  // Top-hat cabin crown (slightly tapered outward toward top like a top hat)
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 1.95, 2.75, 24), redMat);
  crown.position.y = 2.82;
  root.add(crown);

  // White silk ribbon band around hat base
  const band = new THREE.Mesh(new THREE.CylinderGeometry(2.08, 2.02, 0.55, 24), whiteMat);
  band.position.y = 1.82;
  root.add(band);

  // Top brass cap crown trim
  const topRim = new THREE.Mesh(new THREE.TorusGeometry(2.34, 0.11, 10, 28), goldMat);
  topRim.rotation.x = Math.PI / 2;
  topRim.position.y = 4.18;
  root.add(topRim);

  // Brass cabin door & portholes
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.35, 0.25), woodMat);
  door.position.set(0, 2.25, 2.02);
  root.add(door);

  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.5, 0.16), goldMat);
  doorFrame.position.set(0, 2.25, 1.96);
  root.add(doorFrame);

  for (const angle of [-0.95, 0.95, Math.PI - 0.7, Math.PI + 0.7]) {
    const portRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.06, 8, 16), goldMat);
    portRing.position.set(Math.sin(angle) * 2.18, 3.05, Math.cos(angle) * 2.18);
    portRing.rotation.y = angle;
    root.add(portRing);

    const portGlass = new THREE.Mesh(new THREE.CircleGeometry(0.28, 14), glassMat);
    portGlass.position.set(Math.sin(angle) * 2.2, 3.05, Math.cos(angle) * 2.2);
    portGlass.rotation.y = angle;
    root.add(portGlass);
  }

  // Power Moon Fuel Globe perched at the stern deck (iconic glowing Odyssey globe!)
  const globeBase = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.65, 0.45, 16), goldMat);
  globeBase.position.set(0, 4.42, 0);
  root.add(globeBase);

  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.68, 20, 16), globeMat);
  globe.position.set(0, 5.15, 0);
  root.add(globe);

  // Spinning golden sail ring / propeller halo around the globe
  const spinner = new THREE.Group();
  spinner.position.set(0, 5.15, 0);
  const sailRing = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.06, 8, 24), goldMat);
  sailRing.rotation.x = Math.PI * 0.35;
  spinner.add(sailRing);

  const mastFlag = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.75, 4), whiteMat);
  mastFlag.position.set(0.98, 0, 0);
  mastFlag.rotation.z = -Math.PI * 0.5;
  spinner.add(mastFlag);
  root.add(spinner);

  // Twin side thrusters
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.44, 1.45, 14), goldMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(side * 2.55, 1.35, -1.65);
    root.add(pod);
  }

  // Boarding gangplank at front
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.14, 1.8), woodMat);
  ramp.position.set(0, 0.68, 3.6);
  ramp.rotation.x = 0.28;
  root.add(ramp);

  g.add(root);
  rig.swayGroup = root;
  rig.spinGroup = spinner;
  return rig;
}

/**
 * 2. power_moon — パワームーン（立体的な黄金の三日月＋オーラ星）
 */
export function buildPowerMoonRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const g = rig.group;
  const h = Math.max(0.9, entity.transform.height || 1.5);
  const scale = h / 1.5;

  const moonCol = entity.renderable.color || '#facc15';
  const accentCol = entity.renderable.visualAccent || '#fef08a';

  // Extruded 3D crescent shape
  const shape = new THREE.Shape();
  shape.absarc(0, 0, 0.58, -Math.PI * 0.52, Math.PI * 0.52, false);
  shape.absarc(0.24, 0, 0.44, Math.PI * 0.44, -Math.PI * 0.44, true);

  const moonGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.06,
    bevelSegments: 4,
    curveSegments: 24,
  });
  moonGeo.center();

  const moonMat = new THREE.MeshPhysicalMaterial({
    color: moonCol,
    emissive: moonCol,
    emissiveIntensity: 0.65,
    roughness: 0.16,
    metalness: 0.82,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const sparkleMat = new THREE.MeshStandardMaterial({
    color: accentCol,
    emissive: accentCol,
    emissiveIntensity: 1.25,
    roughness: 0.15,
    metalness: 0.2,
  });

  const holder = new THREE.Group();
  holder.scale.setScalar(scale);

  const moonMesh = new THREE.Mesh(moonGeo, moonMat);
  moonMesh.rotation.z = 0.18;
  holder.add(moonMesh);

  // Subtle translucent halo ring behind moon
  const haloMat = new THREE.MeshBasicMaterial({
    color: accentCol,
    transparent: true,
    opacity: 0.32,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.74, 24), haloMat);
  holder.add(halo);

  // Orbiting star sparkles
  const orbits = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), sparkleMat);
    star.position.set(Math.cos(a) * 0.76, Math.sin(a) * 0.45, Math.sin(a) * 0.42);
    orbits.add(star);
  }
  holder.add(orbits);

  g.add(holder);
  rig.swayGroup = holder;
  rig.spinGroup = orbits;
  return rig;
}

/**
 * 3. cappy_hat — キャッピー風・投げられる赤い冒険キャップ（目＆光沢リング付き）
 */
export function buildCappyHatRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const g = rig.group;
  const w = Math.max(0.6, entity.transform.width || 1.15);
  const s = w / 1.15;

  const redMat = new THREE.MeshPhysicalMaterial({
    color: entity.renderable.color || '#ef4444',
    emissive: '#991b1b',
    emissiveIntensity: 0.22,
    roughness: 0.26,
    metalness: 0.08,
    clearcoat: 0.75,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.3,
    metalness: 0.04,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: '#0284c7',
    emissive: '#38bdf8',
    emissiveIntensity: 0.35,
    roughness: 0.2,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.3,
  });
  const auraMat = new THREE.MeshBasicMaterial({
    color: entity.renderable.visualAccent || '#fef08a',
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const spinRoot = new THREE.Group();
  spinRoot.scale.setScalar(s);

  // Cap dome
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    redMat
  );
  dome.position.y = -0.04;
  spinRoot.add(dome);

  // Cap crown band
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.14, 20), redMat);
  band.position.y = -0.06;
  spinRoot.add(band);

  // Rounded front visor/brim
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.08, 18), redMat);
  brim.scale.set(1.05, 1, 1.18);
  brim.position.set(0, -0.1, 0.24);
  brim.rotation.x = 0.08;
  spinRoot.add(brim);

  // White front emblem
  const badge = new THREE.Mesh(new THREE.CircleGeometry(0.15, 16), whiteMat);
  badge.position.set(0, 0.14, 0.44);
  spinRoot.add(badge);

  // Iconic expressive Cappy eyes on the front!
  for (const sx of [-0.15, 0.15]) {
    const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), whiteMat);
    eyeWhite.scale.set(0.85, 1.2, 0.45);
    eyeWhite.position.set(sx, 0.06, 0.43);
    spinRoot.add(eyeWhite);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), pupilMat);
    iris.scale.set(0.85, 1.15, 0.5);
    iris.position.set(sx, 0.05, 0.465);
    spinRoot.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), darkMat);
    pupil.position.set(sx, 0.05, 0.485);
    spinRoot.add(pupil);
  }

  // Spinning golden wind ring around flying hat
  const windRing = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.68, 24), auraMat);
  windRing.rotation.x = -Math.PI / 2;
  windRing.position.y = -0.06;
  spinRoot.add(windRing);

  g.add(spinRoot);
  rig.spinGroup = spinRoot;
  return rig;
}

/**
 * 4. warp_pipe — クラシックな立体ワープ土管（光沢リム＆深い内部穴）
 */
export function buildWarpPipeRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const g = rig.group;
  const w = Math.max(1.0, entity.transform.width || 2.1);
  const h = Math.max(1.0, entity.transform.height || 2.4);
  const radius = w * 0.44;
  const lipRadius = w * 0.5;
  const lipH = Math.min(0.62, h * 0.3);
  const bodyH = Math.max(0.25, h - lipH);

  const pipeMat = new THREE.MeshPhysicalMaterial({
    color: entity.renderable.color || '#16a34a',
    roughness: 0.24,
    metalness: 0.15,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  });
  const rimHighlightMat = new THREE.MeshStandardMaterial({
    color: entity.renderable.visualAccent || '#4ade80',
    roughness: 0.28,
    metalness: 0.2,
  });
  const holeMat = new THREE.MeshBasicMaterial({ color: '#030712' });

  const root = new THREE.Group();
  root.position.y = -h * 0.5;

  // Main shaft
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, bodyH, 24), pipeMat);
  shaft.position.y = bodyH * 0.5;
  root.add(shaft);

  // Flared top collar
  const lip = new THREE.Mesh(new THREE.CylinderGeometry(lipRadius, lipRadius, lipH, 24), pipeMat);
  lip.position.y = bodyH + lipH * 0.5;
  root.add(lip);

  // Top bevel ring
  const topRing = new THREE.Mesh(
    new THREE.TorusGeometry(lipRadius * 0.88, lipRadius * 0.12, 10, 24),
    rimHighlightMat
  );
  topRing.rotation.x = Math.PI / 2;
  topRing.position.y = h - 0.05;
  root.add(topRing);

  // Dark inner opening
  const hole = new THREE.Mesh(new THREE.CircleGeometry(lipRadius * 0.76, 20), holeMat);
  hole.rotation.x = -Math.PI / 2;
  hole.position.y = h + 0.01;
  root.add(hole);

  g.add(root);
  return rig;
}

/**
 * 5. question_block — 叩ける黄金のハテナブロック（？）
 */
export function buildQuestionBlockRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const g = rig.group;
  const w = Math.max(0.5, entity.transform.width || 1.35);
  const h = Math.max(0.5, entity.transform.height || 1.35);
  const d = Math.max(0.5, entity.transform.depth || 1.35);

  const mainCol = entity.renderable.color || '#f59e0b';
  const accentCol = entity.renderable.visualAccent || '#ffffff';
  const qTex = createQuestionBlockTexture(mainCol, accentCol);
  if (qTex) rig.textures.push(qTex);

  const sideMat = new THREE.MeshStandardMaterial({
    color: qTex ? '#ffffff' : mainCol,
    ...(qTex ? { map: qTex } : {}),
    emissive: mainCol,
    emissiveIntensity: 0.16,
    roughness: 0.34,
    metalness: 0.25,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: mainCol,
    roughness: 0.38,
    metalness: 0.3,
  });

  const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [
    sideMat,
    sideMat,
    capMat,
    capMat,
    sideMat,
    sideMat,
  ]);
  g.add(block);
  return rig;
}

/**
 * 6. bouncy_frog — キャプチャー用ハイジャンプガエル（帽子で乗り移れる目印リング付き）
 */
export function buildBouncyFrogRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const g = rig.group;
  const h = Math.max(0.8, entity.transform.height || 1.25);
  const s = h / 1.25;

  const skinMat = new THREE.MeshStandardMaterial({
    color: entity.renderable.color || '#22c55e',
    roughness: 0.42,
    metalness: 0.06,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: '#dcfce7',
    roughness: 0.65,
  });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({
    color: '#fef9c3',
    roughness: 0.25,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.15,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: entity.renderable.visualAccent || '#facc15',
    emissive: '#eab308',
    emissiveIntensity: 0.55,
    roughness: 0.25,
    metalness: 0.75,
  });

  const root = new THREE.Group();
  root.position.y = -h * 0.5;
  root.scale.setScalar(s);

  // Plump rounded frog torso
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.56, 18, 14), skinMat);
  body.scale.set(1.12, 0.85, 1.18);
  body.position.set(0, 0.52, 0);
  root.add(body);

  // Pale cream belly
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 12), bellyMat);
  belly.scale.set(1.0, 0.68, 0.92);
  belly.position.set(0, 0.42, 0.22);
  root.add(belly);

  // Bulging cute frog eyes on top
  for (const sx of [-0.26, 0.26]) {
    const eyeSocket = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), skinMat);
    eyeSocket.position.set(sx, 0.96, 0.24);
    root.add(eyeSocket);

    const eyeBall = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), eyeWhiteMat);
    eyeBall.position.set(sx, 0.98, 0.36);
    root.add(eyeBall);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), pupilMat);
    pupil.position.set(sx, 0.99, 0.46);
    root.add(pupil);
  }

  // Folded muscular hind legs + front webbed feet
  for (const sx of [-0.52, 0.52]) {
    const thigh = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), skinMat);
    thigh.scale.set(0.85, 1.0, 1.35);
    thigh.position.set(sx, 0.3, -0.15);
    root.add(thigh);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.42), skinMat);
    foot.position.set(sx * 1.05, 0.08, 0.05);
    root.add(foot);
  }

  // Golden halo crown ring above head showing it's Cappy-captureable
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 8, 20), ringMat);
  halo.rotation.x = Math.PI / 2;
  halo.position.set(0, 1.24, 0.05);
  root.add(halo);

  g.add(root);
  rig.swayGroup = root;
  rig.spinGroup = halo;
  return rig;
}

/**
 * 7. purple_coin — オデッセイ風・紫のローカルコイン（六角形＋星エンブレム）
 */
export function buildPurpleCoinRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const g = rig.group;
  const s = Math.max(0.6, entity.transform.height || 0.9) / 0.9;

  const purpleMat = new THREE.MeshPhysicalMaterial({
    color: entity.renderable.color || '#a855f7',
    emissive: '#7e22ce',
    emissiveIntensity: 0.45,
    roughness: 0.18,
    metalness: 0.78,
    clearcoat: 1.0,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: entity.renderable.visualAccent || '#e9d5ff',
    emissive: '#c084fc',
    emissiveIntensity: 0.35,
    roughness: 0.2,
    metalness: 0.85,
  });

  const holder = new THREE.Group();
  holder.scale.setScalar(s);

  // Hexagonal regional coin disc
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 6), purpleMat);
  disc.rotation.x = Math.PI / 2;
  holder.add(disc);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.045, 8, 6), rimMat);
  holder.add(rim);

  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), rimMat);
  star.scale.set(1, 1, 0.5);
  holder.add(star);

  g.add(holder);
  rig.swayGroup = holder;
  return rig;
}

export function animateOdysseyVisualRig(
  rig: VisualPresetRig,
  entity: Entity,
  elapsedTime: number,
  dt: number
): boolean {
  const phase = rig.animPhase;
  switch (rig.preset) {
    case 'odyssey_airship':
      if (rig.swayGroup) {
        const h = Math.max(3.5, entity.transform.height || 5.4);
        rig.swayGroup.position.y = -h * 0.5 + Math.sin(elapsedTime * 1.4 + phase) * 0.16;
      }
      if (rig.spinGroup) {
        rig.spinGroup.rotation.y += dt * 1.8;
      }
      return true;
    case 'power_moon':
      if (rig.swayGroup) {
        rig.swayGroup.position.y = Math.sin(elapsedTime * 2.8 + phase) * 0.16;
        rig.swayGroup.rotation.y += dt * 1.9;
      }
      if (rig.spinGroup) {
        rig.spinGroup.rotation.y -= dt * 3.2;
        rig.spinGroup.rotation.z = Math.sin(elapsedTime * 2.1 + phase) * 0.35;
      }
      return true;
    case 'cappy_hat':
      if (rig.spinGroup) {
        rig.spinGroup.rotation.y += dt * 18.0;
      }
      return true;
    case 'bouncy_frog':
      if (rig.swayGroup) {
        const h = Math.max(0.8, entity.transform.height || 1.25);
        const hop = Math.max(0, Math.sin(elapsedTime * 3.2 + phase));
        rig.swayGroup.position.y = -h * 0.5 + hop * hop * 0.14;
      }
      if (rig.spinGroup) {
        rig.spinGroup.rotation.z += dt * 2.5;
      }
      return true;
    case 'purple_coin':
      if (rig.swayGroup) {
        rig.swayGroup.rotation.y += dt * 2.6;
        rig.swayGroup.position.y = Math.sin(elapsedTime * 3.2 + phase) * 0.1;
      }
      return true;
    case 'warp_pipe':
    case 'question_block':
      return true;
    default:
      return false;
  }
}
