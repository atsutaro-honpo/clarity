import * as THREE from 'three';
import { applyCelShadingToObject3D } from '../core/AnimeCharacterBuilder';
import type { Entity, VisualPresetId } from '../core/Entity';

export interface VisualPresetRig {
  preset: VisualPresetId;
  group: THREE.Group;
  textures: THREE.Texture[];
  /** racing_kart 専用アニメハンドル */
  wheels?: THREE.Object3D[];
  frontWheelPivots?: THREE.Object3D[];
  driverHead?: THREE.Object3D;
  driverTorso?: THREE.Object3D;
  exhaustFlames?: THREE.Mesh[];
  kartPaintMats?: THREE.MeshPhysicalMaterial[];
  /** rainbow_itembox 専用 */
  outerCrystal?: THREE.Mesh;
  innerCrystal?: THREE.Mesh;
  questionMark?: THREE.Object3D;
  /** boost_chevron 用スクロールテクスチャ */
  scrollTexture?: THREE.Texture;
  /** palm_tree / sailboat / spectator / shell / coin 用アニメハンドル */
  swayGroup?: THREE.Object3D;
  waveLeftArm?: THREE.Object3D;
  waveRightArm?: THREE.Object3D;
  spinGroup?: THREE.Object3D;
  animPhase: number;
  lastX: number;
  lastZ: number;
  lastYaw: number;
}

const _tmpColor = new THREE.Color();
const _sharedTextures = new Map<string, THREE.CanvasTexture>();

function getOrCreateCachedTexture(
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  opts: { repeatX?: number; repeatY?: number; wrap?: THREE.Wrapping } = {}
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cached = _sharedTextures.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const wrap = opts.wrap ?? THREE.RepeatWrapping;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  if (opts.repeatX !== undefined || opts.repeatY !== undefined) {
    tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  }
  tex.needsUpdate = true;
  _sharedTextures.set(key, tex);
  return tex;
}

function getCheckerTexture(cols = 16, rows = 4): THREE.CanvasTexture | null {
  return getOrCreateCachedTexture(
    `checker_${cols}_${rows}`,
    512,
    128,
    (ctx, w, h) => {
      const cw = w / cols;
      const ch = h / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#0f172a';
          ctx.fillRect(c * cw, r * ch, cw + 0.5, ch + 0.5);
        }
      }
      // Subtle woven fabric horizontal shading
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, 'rgba(255,255,255,0.18)');
      grad.addColorStop(0.5, 'rgba(0,0,0,0.0)');
      grad.addColorStop(1, 'rgba(15,23,42,0.22)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    },
    { wrap: THREE.ClampToEdgeWrapping }
  );
}

function getRainbowCrystalTexture(): THREE.CanvasTexture | null {
  return getOrCreateCachedTexture(
    'rainbow_crystal',
    256,
    256,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0.0, '#ff6ad5');
      grad.addColorStop(0.22, '#60efff');
      grad.addColorStop(0.45, '#ffe57f');
      grad.addColorStop(0.68, '#b388ff');
      grad.addColorStop(0.86, '#5cf2c7');
      grad.addColorStop(1.0, '#ff7eb6');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Faceted crystalline specular triangles
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 8; i++) {
        const y = (i / 8) * h;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, h - y);
        ctx.stroke();
      }
      const rad = ctx.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, w * 0.55);
      rad.addColorStop(0, 'rgba(255,255,255,0.65)');
      rad.addColorStop(1, 'rgba(255,255,255,0.0)');
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, w, h);
    },
    { wrap: THREE.RepeatWrapping }
  );
}

function getQuestionMarkTexture(): THREE.CanvasTexture | null {
  return getOrCreateCachedTexture(
    'item_question_mark',
    256,
    256,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 184px "Arial Black", system-ui, sans-serif';
      ctx.lineWidth = 18;
      ctx.strokeStyle = 'rgba(30, 27, 75, 0.72)';
      ctx.strokeText('?', w * 0.5, h * 0.54);
      const grad = ctx.createLinearGradient(0, 32, 0, h - 32);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.55, '#fef08a');
      grad.addColorStop(1, '#38bdf8');
      ctx.fillStyle = grad;
      ctx.fillText('?', w * 0.5, h * 0.54);
    },
    { wrap: THREE.ClampToEdgeWrapping }
  );
}

function createBoostChevronTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 512);

  // Side neon guide rails
  ctx.fillStyle = '#f97316';
  ctx.fillRect(0, 0, 18, 512);
  ctx.fillRect(238, 0, 18, 512);

  // 4 bright rainbow/amber speed chevrons pointing toward -Z (top of UV)
  const colors = ['#facc15', '#fb923c', '#38bdf8', '#f43f5e'];
  for (let i = 0; i < 4; i++) {
    const yBase = i * 128 + 20;
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.moveTo(128, yBase);
    ctx.lineTo(222, yBase + 66);
    ctx.lineTo(222, yBase + 104);
    ctx.lineTo(128, yBase + 40);
    ctx.lineTo(34, yBase + 104);
    ctx.lineTo(34, yBase + 66);
    ctx.closePath();
    ctx.fill();

    // Inner bright highlight
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.moveTo(128, yBase + 8);
    ctx.lineTo(206, yBase + 62);
    ctx.lineTo(206, yBase + 76);
    ctx.lineTo(128, yBase + 22);
    ctx.lineTo(50, yBase + 76);
    ctx.lineTo(50, yBase + 62);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function getKartStripeTexture(bodyColor: string): THREE.CanvasTexture | null {
  return getOrCreateCachedTexture(
    `kart_stripe_${bodyColor}`,
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = bodyColor;
      ctx.fillRect(0, 0, w, h);
      // Center twin racing stripes
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(w * 0.41, 0, w * 0.06, h);
      ctx.fillRect(w * 0.53, 0, w * 0.06, h);
      // Subtle carbon/shadow edge trim
      ctx.fillStyle = 'rgba(15,23,42,0.22)';
      ctx.fillRect(0, 0, w * 0.06, h);
      ctx.fillRect(w * 0.94, 0, w * 0.06, h);
    },
    { wrap: THREE.ClampToEdgeWrapping }
  );
}

function getTerracottaRoofTexture(roofColor: string): THREE.CanvasTexture | null {
  return getOrCreateCachedTexture(
    `roof_tile_${roofColor}`,
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = roofColor;
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 24) {
        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        ctx.fillRect(0, y, w, 4);
        ctx.fillStyle = 'rgba(255,255,255,0.1)';
        ctx.fillRect(0, y + 4, w, 4);
      }
      for (let x = 0; x < w; x += 28) {
        ctx.fillStyle = 'rgba(0,0,0,0.1)';
        ctx.fillRect(x, 0, 3, h);
      }
    },
    { repeatX: 2, repeatY: 2 }
  );
}

function getShellScuteTexture(shellColor: string): THREE.CanvasTexture | null {
  return getOrCreateCachedTexture(
    `shell_${shellColor}`,
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = shellColor;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 6;
      const r = 34;
      for (let row = 0; row < 6; row++) {
        for (let col = 0; col < 6; col++) {
          const cx = col * r * 1.65 + (row % 2 ? r * 0.82 : 0);
          const cy = row * r * 1.45;
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
            const px = cx + Math.cos(a) * r * 0.86;
            const py = cy + Math.sin(a) * r * 0.86;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
        }
      }
    },
    { wrap: THREE.RepeatWrapping }
  );
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

/**
 * 1) レーシングカート＋ヘルメットドライバー（14+パーツ複合モデル、-Z が進行方向）
 */
function buildRacingKartRig(
  entity: Entity,
  castShadow: boolean,
  receiveShadow: boolean
): VisualPresetRig {
  const group = new THREE.Group();
  const bodyColor = entity.renderable.color || '#ef4444';
  const accentColor = entity.renderable.emissive && entity.renderable.emissive !== '#000000'
    ? entity.renderable.emissive
    : '#991b1b';
  const helmetColor = entity.renderable.visualAccent || '#ffffff';

  const stripeTex = getKartStripeTexture(bodyColor);
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: stripeTex ? '#ffffff' : bodyColor,
    ...(stripeTex ? { map: stripeTex } : {}),
    roughness: 0.16,
    metalness: 0.25,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
    emissive: accentColor,
    emissiveIntensity: 0.12,
  });
  const solidPaintMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    roughness: 0.18,
    metalness: 0.25,
    clearcoat: 1.0,
    clearcoatRoughness: 0.12,
    emissive: accentColor,
    emissiveIntensity: 0.1,
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.65,
    metalness: 0.45,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.18,
    metalness: 0.9,
  });
  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    roughness: 0.35,
    metalness: 0.8,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#18181b',
    roughness: 0.9,
    metalness: 0.05,
  });
  const trimWhiteMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.35,
    metalness: 0.1,
  });

  // Floor pan / steel chassis (sits slightly above axle height; wheels touch y = -0.54)
  const floorPan = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.14, 2.05), chassisMat);
  floorPan.position.set(0, -0.26, 0.04);
  group.add(floorPan);

  // Tapered front nose fairing (-Z)
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.34, 1.05), paintMat);
  nose.position.set(0, -0.05, -0.64);
  nose.rotation.x = 0.18;
  group.add(nose);

  // Front nose tip cowl
  const noseTip = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 0.78, 12), solidPaintMat);
  noseTip.rotation.z = Math.PI / 2;
  noseTip.position.set(0, -0.17, -1.12);
  group.add(noseTip);

  // Front racing bumper + chrome brackets
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.16, 0.24), solidPaintMat);
  frontBumper.position.set(0, -0.22, -1.24);
  group.add(frontBumper);
  const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.06, 0.26), trimWhiteMat);
  frontTrim.position.set(0, -0.15, -1.24);
  group.add(frontTrim);

  // Left & Right sculpted side pods with dark air vents
  for (const side of [-1, 1] as const) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 1.18), solidPaintMat);
    pod.position.set(side * 0.68, -0.1, 0.08);
    group.add(pod);

    const podStripe = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.07, 1.06), trimWhiteMat);
    podStripe.position.set(side * 0.69, -0.04, 0.08);
    group.add(podStripe);

    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.14), chassisMat);
    intake.position.set(side * 0.68, -0.1, -0.52);
    group.add(intake);
  }

  // Rear engine deck + detailed exposed V-engine block + cooling fins (+Z)
  const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.32, 0.7), solidPaintMat);
  rearDeck.position.set(0, -0.06, 0.78);
  group.add(rearDeck);

  const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.52), gunmetalMat);
  engineBlock.position.set(0, 0.18, 0.86);
  group.add(engineBlock);

  for (let i = 0; i < 3; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.045, 0.46), chromeMat);
    fin.position.set(0, 0.1 + i * 0.11, 0.86);
    group.add(fin);
  }

  // Rear wing / spoiler
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.08, 0.28), solidPaintMat);
  spoiler.position.set(0, 0.48, 1.04);
  spoiler.rotation.x = 0.2;
  group.add(spoiler);
  for (const side of [-0.46, 0.46]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.18), chassisMat);
    strut.position.set(side, 0.28, 1.02);
    group.add(strut);
  }

  // Twin angled chrome exhaust pipes + glowing boost flame cones (+Z)
  const exhaustFlames: THREE.Mesh[] = [];
  const flameGeo = new THREE.ConeGeometry(0.13, 0.62, 10);
  flameGeo.rotateX(Math.PI / 2); // Point backward along +Z
  for (const side of [-1, 1] as const) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.56, 12), chromeMat);
    pipe.rotation.x = Math.PI / 2 - 0.32;
    pipe.rotation.z = side * -0.14;
    pipe.position.set(side * 0.27, 0.26, 1.15);
    group.add(pipe);

    const pipeHole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.05, 10),
      chassisMat
    );
    pipeHole.rotation.copy(pipe.rotation);
    pipeHole.position.set(side * 0.3, 0.34, 1.4);
    group.add(pipeHole);

    const flameMat = new THREE.MeshBasicMaterial({
      color: '#fb923c',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(side * 0.31, 0.36, 1.62);
    flame.visible = false;
    group.add(flame);
    exhaustFlames.push(flame);
  }

  // Bucket seat + Steering column & wheel
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.14), chassisMat);
  seatBack.position.set(0, 0.18, 0.42);
  seatBack.rotation.x = -0.22;
  group.add(seatBack);

  const steerCol = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.52, 8), gunmetalMat);
  steerCol.rotation.x = -0.78;
  steerCol.position.set(0, 0.16, -0.36);
  group.add(steerCol);

  const steerWheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.036, 8, 16), chassisMat);
  steerWheel.position.set(0, 0.34, -0.2);
  steerWheel.rotation.x = 0.65;
  group.add(steerWheel);

  // 4 chunky racing wheels (front wheels inside steering pivots, rear wheels wider)
  const wheels: THREE.Object3D[] = [];
  const frontWheelPivots: THREE.Object3D[] = [];

  const makeWheel = (radius: number, width: number): THREE.Group => {
    const wGroup = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 16), tireMat);
    tire.rotation.z = Math.PI / 2;
    wGroup.add(tire);

    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.02, 12),
      chromeMat
    );
    rim.rotation.z = Math.PI / 2;
    wGroup.add(rim);

    const spokeA = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, radius * 0.96, 0.06), gunmetalMat);
    const spokeB = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.06, radius * 0.96), gunmetalMat);
    wGroup.add(spokeA, spokeB);
    return wGroup;
  };

  // Front wheels (radius 0.30, touches y = -0.54 -> center y = -0.24)
  for (const side of [-1, 1] as const) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.84, -0.24, -0.76);
    const wheel = makeWheel(0.3, 0.3);
    pivot.add(wheel);
    group.add(pivot);
    frontWheelPivots.push(pivot);
    wheels.push(wheel);
  }
  // Rear wheels (chunkier: radius 0.36, width 0.40, touches y = -0.54 -> center y = -0.18)
  for (const side of [-1, 1] as const) {
    const wheel = makeWheel(0.36, 0.4);
    wheel.position.set(side * 0.9, -0.18, 0.76);
    group.add(wheel);
    wheels.push(wheel);
  }

  // Seated Stylized Racing Driver (jumpsuit, arms on wheel, glossy helmet + visor!)
  const driverTorso = new THREE.Group();
  driverTorso.position.set(0, 0.06, 0.14);
  group.add(driverTorso);

  const suitMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: 0.52,
    metalness: 0.08,
  });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.28, 6, 12), suitMat);
  torso.position.set(0, 0.22, 0.02);
  torso.rotation.x = 0.16;
  driverTorso.add(torso);

  const chestStripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.38, 0.42), trimWhiteMat);
  chestStripe.position.set(0, 0.22, 0.02);
  chestStripe.rotation.x = 0.16;
  driverTorso.add(chestStripe);

  // Arms reaching forward to grip steering wheel
  const gloveMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 });
  for (const side of [-1, 1] as const) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.32, 4, 8), suitMat);
    arm.position.set(side * 0.26, 0.28, -0.14);
    arm.rotation.x = Math.PI / 2 - 0.18;
    arm.rotation.z = side * 0.24;
    driverTorso.add(arm);

    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), gloveMat);
    glove.position.set(side * 0.17, 0.28, -0.32);
    driverTorso.add(glove);
  }

  // Stylized Racing Helmet with white racing stripe & tinted visor
  const driverHead = new THREE.Group();
  driverHead.position.set(0, 0.64, 0.0);
  driverTorso.add(driverHead);

  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: helmetColor,
    roughness: 0.14,
    metalness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const helmetShell = new THREE.Mesh(new THREE.SphereGeometry(0.35, 18, 16), helmetMat);
  helmetShell.scale.set(1.0, 0.96, 1.08);
  driverHead.add(helmetShell);

  // Racing stripe over top of helmet
  const helmetStripe = new THREE.Mesh(
    new THREE.TorusGeometry(0.34, 0.055, 8, 20, Math.PI * 1.15),
    bodyColor.toLowerCase() === helmetColor.toLowerCase() ? trimWhiteMat : solidPaintMat
  );
  helmetStripe.rotation.y = Math.PI / 2;
  helmetStripe.rotation.z = -0.1;
  driverHead.add(helmetStripe);

  // Glossy dark reflective helmet visor (facing forward -Z!)
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: '#0f172a',
    roughness: 0.06,
    metalness: 0.85,
    clearcoat: 1.0,
    emissive: '#0ea5e9',
    emissiveIntensity: 0.22,
  });
  const visor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.355, 0.34, 0.18, 16, 1, true, Math.PI * 0.64, Math.PI * 0.72),
    visorMat
  );
  visor.position.set(0, -0.02, -0.03);
  visor.name = 'driver_visor';
  driverHead.add(visor);

  applyCelShadingToObject3D(driverTorso, {
    outlineThickness: 0.008,
    disposeOldMaterials: true,
    entityId: entity.id,
  });

  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = castShadow;
      child.receiveShadow = receiveShadow;
      child.userData.entityId = entity.id;
    }
  });
  group.userData.entityId = entity.id;

  return {
    preset: 'racing_kart',
    group,
    textures: [],
    wheels,
    frontWheelPivots,
    driverHead,
    driverTorso,
    exhaustFlames,
    kartPaintMats: [paintMat, solidPaintMat],
    animPhase: hashSeed(entity.name) * Math.PI * 2,
    lastX: entity.transform.x,
    lastZ: entity.transform.z,
    lastYaw: entity.transform.rotationY,
  };
}

/**
 * 2) 虹色に輝くクリスタルアイテムボックス（イラスト通りの多面体＋内部 `?` マーク）
 */
function buildRainbowItemBoxRig(entity: Entity): VisualPresetRig {
  const group = new THREE.Group();
  const rainbowTex = getRainbowCrystalTexture();
  const qTex = getQuestionMarkTexture();

  const outerMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    ...(rainbowTex ? { map: rainbowTex } : {}),
    roughness: 0.08,
    metalness: 0.15,
    clearcoat: 1.0,
    iridescence: 1.0,
    iridescenceIOR: 1.4,
    emissive: '#a855f7',
    emissiveIntensity: 0.65,
    transparent: true,
    opacity: 0.78,
    flatShading: true,
    depthWrite: false,
  });
  const outerCrystal = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 0), outerMat);
  outerCrystal.renderOrder = 2;
  group.add(outerCrystal);

  // Crisp glowing wireframe edges on the crystal facets
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.97, 0)),
    new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 })
  );
  outerCrystal.add(edges);

  const innerMat = new THREE.MeshStandardMaterial({
    color: '#f0abfc',
    emissive: '#38bdf8',
    emissiveIntensity: 1.4,
    roughness: 0.15,
    metalness: 0.5,
    flatShading: true,
    transparent: true,
    opacity: 0.65,
  });
  const innerCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.54, 0), innerMat);
  group.add(innerCrystal);

  const qGroup = new THREE.Group();
  if (qTex) {
    const qMat = new THREE.MeshBasicMaterial({
      map: qTex,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const qPlane1 = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.92), qMat);
    const qPlane2 = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.92), qMat);
    qPlane2.rotation.y = Math.PI / 2;
    qGroup.add(qPlane1, qPlane2);
  }
  group.add(qGroup);

  group.traverse((child) => {
    child.userData.entityId = entity.id;
  });
  group.userData.entityId = entity.id;

  return {
    preset: 'rainbow_itembox',
    group,
    textures: [],
    outerCrystal,
    innerCrystal,
    questionMark: qGroup,
    animPhase: hashSeed(entity.name) * Math.PI * 2,
    lastX: entity.transform.x,
    lastZ: entity.transform.z,
    lastYaw: entity.transform.rotationY,
  };
}

/**
 * 3) 湾曲チェッカーフラッグのスタート／ゴールアーチ（イラストそのままのアーチ形状）
 */
function buildCheckeredArchRig(
  entity: Entity,
  castShadow: boolean,
  receiveShadow: boolean
): VisualPresetRig {
  const group = new THREE.Group();
  const spanW = Math.max(12, entity.transform.width || 22);
  const halfSpan = spanW * 0.5;
  const pillarH = Math.max(6, entity.transform.height || 8.4);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.85,
    metalness: 0.12,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#64748b',
    roughness: 0.42,
    metalness: 0.72,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    roughness: 0.4,
    metalness: 0.2,
  });

  // Left & Right stone plinths + steel truss towers
  for (const side of [-1, 1] as const) {
    const xPos = side * halfSpan;
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.2, 2.0), stoneMat);
    base.position.set(xPos, 1.1, 0);
    group.add(base);

    const band = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.42, 2.12), accentMat);
    band.position.set(xPos, 2.05, 0);
    group.add(band);

    const tower = new THREE.Mesh(new THREE.BoxGeometry(1.15, pillarH - 1.5, 1.15), steelMat);
    tower.position.set(xPos, 2.2 + (pillarH - 1.5) * 0.5, 0);
    group.add(tower);

    // Finial top cap
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.75, 0.9, 8), stoneMat);
    cap.position.set(xPos, pillarH + 0.95, 0);
    group.add(cap);
  }

  // Gracefully arched checkered race banner spanning across the track!
  const checkerTex = getCheckerTexture(18, 4);
  const bannerMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    ...(checkerTex ? { map: checkerTex } : {}),
    roughness: 0.55,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const segs = 24;
  const bannerH = 2.35;
  const archRise = 2.35;
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = -halfSpan + t * spanW;
    const yArch = pillarH - 0.8 + Math.sin(t * Math.PI) * archRise;
    pos.push(x, yArch - bannerH * 0.5, 0, x, yArch + bannerH * 0.5, 0);
    norm.push(0, 0, 1, 0, 0, 1);
    uv.push(t, 0, t, 1);
    if (i < segs) {
      const a = i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const archGeo = new THREE.BufferGeometry();
  archGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  archGeo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  archGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  archGeo.setIndex(idx);
  archGeo.computeVertexNormals();
  const bannerMesh = new THREE.Mesh(archGeo, bannerMat);
  group.add(bannerMesh);

  // Upper & lower curved steel arch tubes framing the banner
  const topCurvePts: THREE.Vector3[] = [];
  const botCurvePts: THREE.Vector3[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const x = -halfSpan + t * spanW;
    const yArch = pillarH - 0.8 + Math.sin(t * Math.PI) * archRise;
    topCurvePts.push(new THREE.Vector3(x, yArch + bannerH * 0.5 + 0.08, 0));
    botCurvePts.push(new THREE.Vector3(x, yArch - bannerH * 0.5 - 0.08, 0));
  }
  const topTube = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(topCurvePts), 24, 0.16, 8, false),
    steelMat
  );
  const botTube = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(botCurvePts), 24, 0.14, 8, false),
    steelMat
  );
  group.add(topTube, botTube);

  // Center start signal light pod hanging cleanly beneath arch
  const lightBox = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.72, 0.55), steelMat);
  lightBox.position.set(0, pillarH + archRise - 2.35, 0);
  group.add(lightBox);
  for (let i = -2; i <= 2; i++) {
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 10),
      new THREE.MeshStandardMaterial({
        color: i === 2 ? '#22c55e' : '#ef4444',
        emissive: i === 2 ? '#22c55e' : '#ef4444',
        emissiveIntensity: 1.8,
      })
    );
    bulb.position.set(i * 0.7, pillarH + archRise - 2.35, 0.28);
    group.add(bulb);
  }

  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = castShadow;
      child.receiveShadow = receiveShadow;
      child.userData.entityId = entity.id;
    }
  });
  group.userData.entityId = entity.id;

  return {
    preset: 'checkered_arch',
    group,
    textures: [],
    animPhase: 0,
    lastX: entity.transform.x,
    lastZ: entity.transform.z,
    lastYaw: entity.transform.rotationY,
  };
}

/**
 * 4) チェッカー柄スタートライン
 */
function buildCheckeredLineRig(entity: Entity, receiveShadow: boolean): VisualPresetRig {
  const group = new THREE.Group();
  const w = entity.transform.width || 19;
  const d = entity.transform.depth || 2.4;
  const tex = getCheckerTexture(16, 2);
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    ...(tex ? { map: tex } : {}),
    roughness: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), mat);
  mesh.receiveShadow = receiveShadow;
  mesh.userData.entityId = entity.id;
  group.add(mesh);
  group.userData.entityId = entity.id;
  return {
    preset: 'checkered_line',
    group,
    textures: [],
    animPhase: 0,
    lastX: entity.transform.x,
    lastZ: entity.transform.z,
    lastYaw: entity.transform.rotationY,
  };
}

/**
 * 5) アニメーション付きダッシュボード（>>> シェブロン）
 */
function buildBoostChevronRig(entity: Entity): VisualPresetRig {
  const group = new THREE.Group();
  const w = entity.transform.width || 4.4;
  const d = entity.transform.depth || 6.5;
  const tex = createBoostChevronTexture();

  const padMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    ...(tex ? { map: tex, emissiveMap: tex } : {}),
    emissive: '#ffffff',
    emissiveIntensity: 1.35,
    roughness: 0.25,
    metalness: 0.2,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const pad = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), padMat);
  group.add(pad);

  const railMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    metalness: 0.8,
    roughness: 0.22,
  });
  for (const side of [-1, 1] as const) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, d + 0.12), railMat);
    rail.position.set(side * (w * 0.5 + 0.08), 0.04, 0);
    group.add(rail);
  }

  group.traverse((child) => {
    child.userData.entityId = entity.id;
  });
  group.userData.entityId = entity.id;

  return {
    preset: 'boost_chevron',
    group,
    textures: tex ? [tex] : [],
    scrollTexture: tex ?? undefined,
    animPhase: 0,
    lastX: entity.transform.x,
    lastZ: entity.transform.z,
    lastYaw: entity.transform.rotationY,
  };
}

/**
 * 6) 傾斜付きターボジャンプ台（-Z 方向に向かって上昇）
 */
function buildJumpRampRig(entity: Entity, castShadow: boolean, receiveShadow: boolean): VisualPresetRig {
  const group = new THREE.Group();
  const w = entity.transform.width || 11;
  const h = entity.transform.height || 1.25;
  const d = entity.transform.depth || 6;

  // Wedge profile extruded along X so the slope rises smoothly toward -Z
  const shape = new THREE.Shape();
  shape.moveTo(-d * 0.5, 0); // +Z (entry, flush with road)
  shape.lineTo(d * 0.5, 0); // -Z (front base)
  shape.lineTo(d * 0.5, h); // -Z (launch lip)
  shape.closePath();

  const extrudeGeo = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
  // Rotate so X in shape becomes -Z, and extrusion Z becomes X centered at 0
  extrudeGeo.rotateY(Math.PI / 2);
  extrudeGeo.translate(-w * 0.5, -0.25, 0);

  const tex = createBoostChevronTexture();
  const rampMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    emissive: '#f59e0b',
    emissiveIntensity: 0.7,
    roughness: 0.35,
    metalness: 0.2,
  });
  const wedge = new THREE.Mesh(extrudeGeo, rampMat);
  wedge.castShadow = castShadow;
  wedge.receiveShadow = receiveShadow;
  group.add(wedge);

  // Glowing top launch stripe
  const lip = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.2, 0.16, 0.45),
    new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#38bdf8',
      emissiveIntensity: 1.6,
      roughness: 0.2,
    })
  );
  lip.position.set(0, h - 0.25, -d * 0.5);
  group.add(lip);

  group.traverse((child) => {
    child.userData.entityId = entity.id;
  });
  group.userData.entityId = entity.id;

  return {
    preset: 'jump_ramp',
    group,
    textures: tex ? [tex] : [],
    animPhase: 0,
    lastX: entity.transform.x,
    lastZ: entity.transform.z,
    lastYaw: entity.transform.rotationY,
  };
}

/**
 * 7) 南国のヤシの木（湾曲した幹＋ヤシの実＋しなやかに垂れる8枚のヤシの葉）
 */
function buildPalmTreeRig(entity: Entity, castShadow: boolean, receiveShadow: boolean): VisualPresetRig {
  const group = new THREE.Group();
  const scale = Math.max(0.6, (entity.transform.height || 8.5) / 8.5);
  const seed = hashSeed(entity.name);
  const leanAngle = 0.14 + seed * 0.16;

  const trunkMat = new THREE.MeshStandardMaterial({
    color: '#9a6b3e',
    roughness: 0.92,
    metalness: 0.02,
  });
  const darkBarkMat = new THREE.MeshStandardMaterial({
    color: '#784c27',
    roughness: 0.95,
  });

  // Curved segmented trunk (7 tapering rings)
  const segCount = 7;
  const segH = 1.05 * scale;
  let curX = 0;
  let curY = 0;
  let curRotZ: number;
  for (let i = 0; i < segCount; i++) {
    const t = i / (segCount - 1);
    const rBot = (0.46 - t * 0.18) * scale;
    const rTop = (0.42 - t * 0.18) * scale;
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop, rBot, segH * 1.08, 9),
      i % 2 === 0 ? trunkMat : darkBarkMat
    );
    curRotZ = -leanAngle * (0.4 + t * 1.15);
    seg.position.set(curX - Math.sin(curRotZ) * segH * 0.5, curY + Math.cos(curRotZ) * segH * 0.5, 0);
    seg.rotation.z = curRotZ;
    group.add(seg);
    curX -= Math.sin(curRotZ) * segH;
    curY += Math.cos(curRotZ) * segH;
  }

  // Crown group (gently sways in sea breeze!)
  const swayGroup = new THREE.Group();
  swayGroup.position.set(curX, curY, 0);
  group.add(swayGroup);

  // Cluster of 3 coconuts
  const nutMat = new THREE.MeshStandardMaterial({ color: '#5c3419', roughness: 0.85 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.24 * scale, 8, 8), nutMat);
    nut.position.set(Math.cos(a) * 0.28 * scale, -0.18 * scale, Math.sin(a) * 0.28 * scale);
    swayGroup.add(nut);
  }

  // 8 gracefully arching tropical palm fronds (2 tiers)
  const frondMatA = new THREE.MeshStandardMaterial({
    color: '#22c55e',
    roughness: 0.68,
    side: THREE.DoubleSide,
  });
  const frondMatB = new THREE.MeshStandardMaterial({
    color: '#4ade80',
    roughness: 0.62,
    side: THREE.DoubleSide,
  });

  const makeFrond = (len: number, width: number, mat: THREE.Material): THREE.Group => {
    const f = new THREE.Group();
    const s1 = new THREE.Mesh(new THREE.BoxGeometry(width, 0.08 * scale, len * 0.45), mat);
    s1.position.set(0, 0.14 * scale, len * 0.22);
    s1.rotation.x = -0.18;
    const s2 = new THREE.Mesh(new THREE.BoxGeometry(width * 0.82, 0.07 * scale, len * 0.42), mat);
    s2.position.set(0, 0.02 * scale, len * 0.62);
    s2.rotation.x = 0.28;
    const s3 = new THREE.Mesh(new THREE.ConeGeometry(width * 0.42, len * 0.36, 4), mat);
    s3.rotation.x = Math.PI / 2 + 0.56;
    s3.position.set(0, -0.32 * scale, len * 0.94);
    f.add(s1, s2, s3);
    return f;
  };

  for (let i = 0; i < 6; i++) {
    const frond = makeFrond(3.4 * scale, 0.78 * scale, i % 2 === 0 ? frondMatA : frondMatB);
    frond.rotation.y = (i / 6) * Math.PI * 2 + seed * 1.5;
    frond.rotation.x = 0.12;
    swayGroup.add(frond);
  }
  for (let i = 0; i < 4; i++) {
    const frond = makeFrond(2.5 * scale, 0.62 * scale, frondMatB);
    frond.rotation.y = (i / 4) * Math.PI * 2 + 0.45 + seed * 1.5;
    frond.rotation.x = -0.38;
    frond.position.y = 0.15 * scale;
    swayGroup.add(frond);
  }

  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = castShadow;
      child.receiveShadow = receiveShadow;
      child.userData.entityId = entity.id;
    }
  });
  group.userData.entityId = entity.id;

  return {
    preset: 'palm_tree',
    group,
    textures: [],
    swayGroup,
    animPhase: seed * Math.PI * 2,
    lastX: entity.transform.x,
    lastZ: entity.transform.z,
    lastYaw: entity.transform.rotationY,
  };
}

/**
 * 8) 地中海の白いヨット（海上で揺れる帆船）
 */
function buildSailboatRig(entity: Entity, castShadow: boolean, receiveShadow: boolean): VisualPresetRig {
  const group = new THREE.Group();
  const swayGroup = new THREE.Group();
  group.add(swayGroup);

  const scale = Math.max(0.7, (entity.transform.depth || 6.5) / 6.5);
  const stripeCol = entity.renderable.visualAccent || '#0284c7';

  const hullMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.28, metalness: 0.1 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: stripeCol, roughness: 0.35 });
  const deckMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.78 });
  const mastMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.3, metalness: 0.75 });
  const sailMat = new THREE.MeshStandardMaterial({
    color: '#fffbeb',
    roughness: 0.6,
    side: THREE.DoubleSide,
  });

  // Tapered boat hull
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.1 * scale, 0.9 * scale, 5.4 * scale), hullMat);
  hull.position.set(0, 0.25 * scale, 0);
  swayGroup.add(hull);

  const bow = new THREE.Mesh(new THREE.ConeGeometry(1.12 * scale, 2.2 * scale, 4), hullMat);
  bow.rotation.x = -Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.position.set(0, 0.35 * scale, -3.4 * scale);
  swayGroup.add(bow);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.18 * scale, 0.24 * scale, 5.45 * scale), stripeMat);
  stripe.position.set(0, 0.42 * scale, 0);
  swayGroup.add(stripe);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.8 * scale, 0.18 * scale, 4.6 * scale), deckMat);
  deck.position.set(0, 0.72 * scale, 0.1 * scale);
  swayGroup.add(deck);

  // Mast + boom
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * scale, 0.12 * scale, 6.8 * scale, 8), mastMat);
  mast.position.set(0, 4.0 * scale, -0.3 * scale);
  swayGroup.add(mast);

  // Triangular Mainsail + Foresail (custom Shape)
  const mainShape = new THREE.Shape();
  mainShape.moveTo(0, 0);
  mainShape.lineTo(2.7 * scale, 0.25 * scale);
  mainShape.lineTo(0, 5.5 * scale);
  mainShape.closePath();
  const mainSail = new THREE.Mesh(new THREE.ShapeGeometry(mainShape), sailMat);
  mainSail.rotation.y = Math.PI / 2 - 0.14;
  mainSail.position.set(0, 1.45 * scale, -0.22 * scale);
  swayGroup.add(mainSail);

  const jibShape = new THREE.Shape();
  jibShape.moveTo(0, 0);
  jibShape.lineTo(-2.1 * scale, 0.1 * scale);
  jibShape.lineTo(0, 4.4 * scale);
  jibShape.closePath();
  const jibSail = new THREE.Mesh(new THREE.ShapeGeometry(jibShape), sailMat);
  jibSail.rotation.y = Math.PI / 2 + 0.12;
  jibSail.position.set(0, 1.45 * scale, -0.42 * scale);
  swayGroup.add(jibSail);

  // Colored masthead pennant
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.06 * scale, 0.35 * scale, 0.9 * scale), stripeMat);
  flag.position.set(0, 7.2 * scale, 0.15 * scale);
  swayGroup.add(flag);

  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = castShadow;
      child.receiveShadow = receiveShadow;
      child.userData.entityId = entity.id;
    }
  });
  group.userData.entityId = entity.id;

  return {
    preset: 'sailboat',
    group,
    textures: [],
    swayGroup,
    animPhase: hashSeed(entity.name) * Math.PI * 2,
    lastX: entity.transform.x,
    lastZ: entity.transform.z,
    lastYaw: entity.transform.rotationY,
  };
}

/**
 * 9) 地中海パステルカラーの海辺のヴィラ（テラコッタ瓦屋根＋鎧戸窓＋バルコニー）
 */
function buildCoastalVillaRig(
  entity: Entity,
  castShadow: boolean,
  receiveShadow: boolean
): VisualPresetRig {
  const group = new THREE.Group();
  const w = entity.transform.width || 9;
  const h = entity.transform.height || 8;
  const d = entity.transform.depth || 8;
  const wallColor = entity.renderable.color || '#fef3c7';
  const roofColor = entity.renderable.visualAccent || '#c2410c';

  const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.82 });
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#d6d3d1', roughness: 0.9 });
  const roofTex = getTerracottaRoofTexture(roofColor);
  const roofMat = new THREE.MeshStandardMaterial({
    color: roofTex ? '#ffffff' : roofColor,
    ...(roofTex ? { map: roofTex } : {}),
    roughness: 0.72,
  });
  const shutterMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.55 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#1e3a5f',
    roughness: 0.18,
    metalness: 0.45,
  });
  const doorMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.75 });

  // Stone base plinth (centered vertically at y = 0 for Entity transform compatibility)
  const bottomY = -h * 0.5;
  const bodyH = h * 0.74;
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, h * 0.14, d + 0.35), plinthMat);
  plinth.position.set(0, bottomY + h * 0.07, 0);
  group.add(plinth);

  // Stucco main house body
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, bodyH, d), wallMat);
  body.position.set(0, bottomY + h * 0.14 + bodyH * 0.5, 0);
  group.add(body);

  // Sloped Mediterranean hip/pyramid terracotta roof
  const roofH = h * 0.32;
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(Math.hypot(w, d) * 0.56, roofH, 4),
    roofMat
  );
  roof.rotation.y = Math.PI / 4;
  roof.position.set(0, bottomY + h * 0.14 + bodyH + roofH * 0.45, 0);
  group.add(roof);

  // Front & side shuttered windows (2 floors)
  const floors = h >= 9 ? 2 : 1;
  for (let f = 0; f < floors; f++) {
    const wy = bottomY + h * 0.34 + f * (bodyH * 0.42);
    for (const sx of [-w * 0.26, w * 0.26]) {
      for (const zSide of [-1, 1] as const) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.45, 0.14), glassMat);
        win.position.set(sx, wy, zSide * (d * 0.5 + 0.04));
        group.add(win);
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.58, 1.56, 0.08), shutterMat);
        frame.position.set(sx, wy, zSide * (d * 0.5 + 0.01));
        group.add(frame);
      }
    }
  }

  // Front doorway
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.3, 0.18), doorMat);
  door.position.set(0, bottomY + h * 0.14 + 1.15, d * 0.5 + 0.04);
  group.add(door);

  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = castShadow;
      child.receiveShadow = receiveShadow;
      child.userData.entityId = entity.id;
    }
  });
  group.userData.entityId = entity.id;

  return {
    preset: 'coastal_villa',
    group,
    textures: [],
    animPhase: 0,
    lastX: entity.transform.x,
    lastZ: entity.transform.z,
    lastYaw: entity.transform.rotationY,
  };
}

/**
 * 10) 海岸の砂岩クリフ＆緑の岬ロック（イラストの左右の岩崖）
 */
function buildCoastalCliffRig(
  entity: Entity,
  castShadow: boolean,
  receiveShadow: boolean
): VisualPresetRig {
  const group = new THREE.Group();
  const w = entity.transform.width || 16;
  const h = entity.transform.height || 10;
  const d = entity.transform.depth || 14;

  const rockMat = new THREE.MeshStandardMaterial({
    color: entity.renderable.color || '#d6b38c',
    roughness: 0.92,
    flatShading: true,
  });
  const rockDarkMat = new THREE.MeshStandardMaterial({
    color: '#b58d63',
    roughness: 0.95,
    flatShading: true,
  });
  const grassCapMat = new THREE.MeshStandardMaterial({
    color: entity.renderable.visualAccent || '#65a30d',
    roughness: 0.88,
    flatShading: true,
  });

  const mainRock = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), rockMat);
  mainRock.scale.set(w * 0.5, h * 0.55, d * 0.5);
  mainRock.position.set(0, 0, 0);
  group.add(mainRock);

  const subRock = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), rockDarkMat);
  subRock.scale.set(w * 0.34, h * 0.4, d * 0.36);
  subRock.position.set(w * 0.28, -h * 0.14, d * 0.18);
  subRock.rotation.y = 0.9;
  group.add(subRock);

  const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), grassCapMat);
  cap.scale.set(w * 0.42, h * 0.18, d * 0.42);
  cap.position.set(0, h * 0.38, 0);
  group.add(cap);

  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = castShadow;
      child.receiveShadow = receiveShadow;
      child.userData.entityId = entity.id;
    }
  });
  group.userData.entityId = entity.id;

  return {
    preset: 'coastal_cliff',
    group,
    textures: [],
    animPhase: 0,
    lastX: entity.transform.x,
    lastZ: entity.transform.z,
    lastYaw: entity.transform.rotationY,
  };
}

/**
 * 11) コース沿いで手を振って応援する観客キャラクター
 */
function buildSpectatorRig(entity: Entity, castShadow: boolean, receiveShadow: boolean): VisualPresetRig {
  const group = new THREE.Group();
  const shirtCol = entity.renderable.color || '#38bdf8';
  const hatCol = entity.renderable.visualAccent || '#f59e0b';

  const skinMat = new THREE.MeshStandardMaterial({ color: '#fed7aa', roughness: 0.72 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtCol, roughness: 0.65 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 });
  const hatMat = new THREE.MeshStandardMaterial({ color: hatCol, roughness: 0.6 });

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.75, 0.28), pantsMat);
  legs.position.set(0, 0.38, 0);
  group.add(legs);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.62, 0.32), shirtMat);
  torso.position.set(0, 1.05, 0);
  group.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), skinMat);
  head.position.set(0, 1.58, 0);
  group.add(head);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.14, 10), hatMat);
  cap.position.set(0, 1.74, 0);
  group.add(cap);

  const waveLeftArm = new THREE.Group();
  waveLeftArm.position.set(-0.34, 1.3, 0);
  const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.44, 4, 6), shirtMat);
  armL.position.set(0, 0.24, 0);
  waveLeftArm.add(armL);
  group.add(waveLeftArm);

  const waveRightArm = new THREE.Group();
  waveRightArm.position.set(0.34, 1.3, 0);
  const armR = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.44, 4, 6), shirtMat);
  armR.position.set(0, 0.24, 0);
  waveRightArm.add(armR);
  group.add(waveRightArm);

  applyCelShadingToObject3D(group, {
    outlineThickness: 0.01,
    disposeOldMaterials: true,
    entityId: entity.id,
  });

  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = castShadow;
      child.receiveShadow = receiveShadow;
      child.userData.entityId = entity.id;
    }
  });
  group.userData.entityId = entity.id;

  return {
    preset: 'spectator',
    group,
    textures: [],
    waveLeftArm,
    waveRightArm,
    animPhase: hashSeed(entity.name) * Math.PI * 2,
    lastX: entity.transform.x,
    lastZ: entity.transform.z,
    lastYaw: entity.transform.rotationY,
  };
}

/**
 * 12) エンボス加工ゴールドコイン
 */
function buildGoldCoinRig(entity: Entity): VisualPresetRig {
  const group = new THREE.Group();
  const spinGroup = new THREE.Group();
  group.add(spinGroup);

  const goldMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    emissive: '#f59e0b',
    emissiveIntensity: 0.55,
    metalness: 0.85,
    roughness: 0.18,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#eab308',
    emissiveIntensity: 0.4,
    metalness: 0.9,
    roughness: 0.14,
  });

  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.14, 20), goldMat);
  disc.rotation.x = Math.PI / 2;
  spinGroup.add(disc);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.08, 10, 22), rimMat);
  spinGroup.add(rim);

  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 0.2), rimMat);
  spinGroup.add(slot);

  group.traverse((child) => {
    child.userData.entityId = entity.id;
  });
  group.userData.entityId = entity.id;

  return {
    preset: 'gold_coin',
    group,
    textures: [],
    spinGroup,
    animPhase: hashSeed(entity.name) * Math.PI * 2,
    lastX: entity.transform.x,
    lastZ: entity.transform.z,
    lastYaw: entity.transform.rotationY,
  };
}

/**
 * 13) アイテム 3D モデル（バナナ・ミドリこうら・アカこうら・トゲゾーこうら・ジュゲム雲）
 */
function buildItemPropRig(
  preset: 'banana_peel' | 'green_shell' | 'red_shell' | 'blue_shell' | 'lakitu_cloud',
  entity: Entity,
  castShadow: boolean
): VisualPresetRig {
  const group = new THREE.Group();
  const spinGroup = new THREE.Group();
  group.add(spinGroup);

  if (preset === 'banana_peel') {
    const yellowMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#ca8a04',
      emissiveIntensity: 0.25,
      roughness: 0.35,
    });
    const tipMat = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.85 });

    const body = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.95, 10), yellowMat);
    body.position.set(0, 0.1, 0);
    spinGroup.add(body);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.22, 6), tipMat);
    stem.position.set(0, 0.62, 0);
    spinGroup.add(stem);

    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const peel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.62), yellowMat);
      peel.position.set(Math.cos(a) * 0.34, -0.32, Math.sin(a) * 0.34);
      peel.rotation.y = -a + Math.PI / 2;
      peel.rotation.x = 0.28;
      spinGroup.add(peel);
    }
  } else if (preset === 'lakitu_cloud') {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#e2e8f0',
      emissiveIntensity: 0.35,
      roughness: 0.85,
    });
    const puffs: ReadonlyArray<[number, number, number, number]> = [
      [0, 0, 0, 0.68],
      [-0.52, -0.05, 0.1, 0.48],
      [0.52, -0.05, -0.1, 0.48],
      [0.12, 0.12, 0.42, 0.45],
      [-0.14, 0.1, -0.42, 0.45],
    ];
    for (const [x, y, z, r] of puffs) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), cloudMat);
      puff.position.set(x, y, z);
      spinGroup.add(puff);
    }
  } else {
    const mainHex =
      preset === 'green_shell' ? '#16a34a' : preset === 'red_shell' ? '#dc2626' : '#0284c7';
    const glowHex =
      preset === 'green_shell' ? '#22c55e' : preset === 'red_shell' ? '#ef4444' : '#38bdf8';
    const tex = getShellScuteTexture(mainHex);
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: tex ? '#ffffff' : mainHex,
      ...(tex ? { map: tex } : {}),
      emissive: glowHex,
      emissiveIntensity: preset === 'blue_shell' ? 0.8 : 0.35,
      roughness: 0.22,
      clearcoat: 0.9,
    });
    const rimMat = new THREE.MeshStandardMaterial({ color: '#fef9c3', roughness: 0.4 });

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.56, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
      shellMat
    );
    dome.position.set(0, -0.12, 0);
    spinGroup.add(dome);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.12, 10, 20), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, -0.14, 0);
    spinGroup.add(rim);

    if (preset === 'blue_shell') {
      const spikeMat = new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        emissive: '#bae6fd',
        emissiveIntensity: 0.5,
        roughness: 0.25,
      });
      const spikeSpots: ReadonlyArray<[number, number, number, number, number]> = [
        [0, 0.56, 0, 0, 0],
        [0.36, 0.34, 0, 0, -0.7],
        [-0.36, 0.34, 0, 0, 0.7],
        [0, 0.34, 0.36, 0.7, 0],
        [0, 0.34, -0.36, -0.7, 0],
      ];
      for (const [x, y, z, rx, rz] of spikeSpots) {
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 8), spikeMat);
        sp.position.set(x, y, z);
        sp.rotation.set(rx, 0, rz);
        spinGroup.add(sp);
      }
      // Twin angel wings
      for (const side of [-1, 1] as const) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.1, 0.42), spikeMat);
        wing.position.set(side * 0.72, 0.24, 0.1);
        wing.rotation.z = side * 0.35;
        spinGroup.add(wing);
      }
    }
  }

  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = castShadow;
      child.userData.entityId = entity.id;
    }
  });
  group.userData.entityId = entity.id;

  return {
    preset,
    group,
    textures: [],
    spinGroup,
    animPhase: hashSeed(entity.name) * Math.PI * 2,
    lastX: entity.transform.x,
    lastZ: entity.transform.z,
    lastYaw: entity.transform.rotationY,
  };
}

export function getVisualPresetSignature(entity: Entity): string {
  const r = entity.renderable;
  if (!r.visualPreset) return '';
  return [
    r.visualPreset,
    r.color,
    r.visualAccent ?? '',
    entity.transform.width.toFixed(2),
    entity.transform.height.toFixed(2),
    entity.transform.depth.toFixed(2),
  ].join('|');
}

export function buildVisualPresetRig(
  entity: Entity,
  options: { castShadow?: boolean; receiveShadow?: boolean } = {}
): VisualPresetRig | null {
  const preset = entity.renderable.visualPreset!;
  const castShadow = options.castShadow ?? true;
  const receiveShadow = options.receiveShadow ?? true;

  switch (preset) {
    case 'racing_kart':
      return buildRacingKartRig(entity, castShadow, receiveShadow);
    case 'rainbow_itembox':
      return buildRainbowItemBoxRig(entity);
    case 'checkered_arch':
      return buildCheckeredArchRig(entity, castShadow, receiveShadow);
    case 'checkered_line':
      return buildCheckeredLineRig(entity, receiveShadow);
    case 'boost_chevron':
      return buildBoostChevronRig(entity);
    case 'jump_ramp':
      return buildJumpRampRig(entity, castShadow, receiveShadow);
    case 'palm_tree':
      return buildPalmTreeRig(entity, castShadow, receiveShadow);
    case 'sailboat':
      return buildSailboatRig(entity, castShadow, receiveShadow);
    case 'coastal_villa':
      return buildCoastalVillaRig(entity, castShadow, receiveShadow);
    case 'coastal_cliff':
      return buildCoastalCliffRig(entity, castShadow, receiveShadow);
    case 'spectator':
      return buildSpectatorRig(entity, castShadow, receiveShadow);
    case 'gold_coin':
      return buildGoldCoinRig(entity);
    case 'banana_peel':
    case 'green_shell':
    case 'red_shell':
    case 'blue_shell':
    case 'lakitu_cloud':
      return buildItemPropRig(preset, entity, castShadow);
    default:
      return null;
  }
}

export function animateVisualPresetRig(
  rig: VisualPresetRig,
  entity: Entity,
  elapsedTime: number,
  dt: number
): void {
  const safeDt = Math.max(0.001, Math.min(0.1, dt));

  if (rig.preset === 'racing_kart') {
    const dx = entity.transform.x - rig.lastX;
    const dz = entity.transform.z - rig.lastZ;
    const speed = Math.hypot(dx, dz) / safeDt;
    let dYaw = entity.transform.rotationY - rig.lastYaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    const yawRate = Math.max(-3, Math.min(3, dYaw / safeDt));

    rig.lastX = entity.transform.x;
    rig.lastZ = entity.transform.z;
    rig.lastYaw = entity.transform.rotationY;

    // Spin wheels proportionally to forward distance
    if (rig.wheels) {
      const wheelSpin = -Math.min(speed, 65) * safeDt * 2.8;
      for (let i = 0; i < rig.wheels.length; i++) {
        rig.wheels[i].rotation.x += wheelSpin;
      }
    }

    // Turn front wheel pivots smoothly with steering rate
    const targetSteer = Math.max(-0.42, Math.min(0.42, yawRate * 0.22));
    if (rig.frontWheelPivots) {
      for (let i = 0; i < rig.frontWheelPivots.length; i++) {
        const cur = rig.frontWheelPivots[i].rotation.y;
        rig.frontWheelPivots[i].rotation.y = cur + (targetSteer - cur) * Math.min(1, safeDt * 12);
      }
    }

    // Driver head & torso lean into corners
    if (rig.driverTorso) {
      const targetLean = -targetSteer * 0.32;
      rig.driverTorso.rotation.z +=
        (targetLean - rig.driverTorso.rotation.z) * Math.min(1, safeDt * 10);
    }
    if (rig.driverHead) {
      const targetLook = targetSteer * 0.55;
      rig.driverHead.rotation.y +=
        (targetLook - rig.driverHead.rotation.y) * Math.min(1, safeDt * 10);
    }

    // Exhaust flames burst on boost or high speed, Star rainbow glow on high emissiveIntensity
    const emissiveInt = entity.renderable.emissiveIntensity ?? 0.25;
    const isBoost = emissiveInt > 0.7 || speed > 37;
    if (rig.exhaustFlames) {
      for (let i = 0; i < rig.exhaustFlames.length; i++) {
        const f = rig.exhaustFlames[i];
        f.visible = isBoost;
        if (isBoost) {
          const pulse = 0.75 + Math.sin(elapsedTime * 42 + i * 1.9 + rig.animPhase) * 0.35;
          f.scale.set(pulse, pulse, 0.8 + pulse * 0.75);
          const fMat = f.material as THREE.MeshBasicMaterial;
          if (emissiveInt > 1.5) {
            fMat.color.setHSL(((elapsedTime * 1.5 + i * 0.3) % 1), 0.95, 0.6);
          } else {
            fMat.color.set(speed > 42 ? '#38bdf8' : '#fb923c');
          }
        }
      }
    }
    if (rig.kartPaintMats) {
      if (emissiveInt >= 1.4 && entity.renderable.emissive) {
        _tmpColor.set(entity.renderable.emissive);
        for (let i = 0; i < rig.kartPaintMats.length; i++) {
          rig.kartPaintMats[i].emissive.copy(_tmpColor);
          rig.kartPaintMats[i].emissiveIntensity = 1.45;
        }
      } else {
        for (let i = 0; i < rig.kartPaintMats.length; i++) {
          rig.kartPaintMats[i].emissiveIntensity = 0.12;
        }
      }
    }
    return;
  }

  if (rig.preset === 'rainbow_itembox') {
    const t = elapsedTime + rig.animPhase;
    if (rig.outerCrystal) {
      rig.outerCrystal.position.y = Math.sin(t * 2.8) * 0.16;
      const mat = rig.outerCrystal.material as THREE.MeshPhysicalMaterial;
      mat.emissive.setHSL((t * 0.35) % 1, 0.88, 0.58);
    }
    if (rig.innerCrystal) {
      rig.innerCrystal.rotation.y = -t * 2.8;
      rig.innerCrystal.rotation.x = t * 1.9;
      rig.innerCrystal.position.y = Math.sin(t * 2.8) * 0.16;
    }
    if (rig.questionMark) {
      rig.questionMark.rotation.y = -t * 1.6;
      rig.questionMark.position.y = Math.sin(t * 2.8) * 0.16;
    }
    return;
  }

  if (rig.preset === 'boost_chevron' && rig.scrollTexture) {
    rig.scrollTexture.offset.y = (elapsedTime * 2.4) % 1;
    return;
  }

  if (rig.preset === 'palm_tree' && rig.swayGroup) {
    const t = elapsedTime * 1.4 + rig.animPhase;
    rig.swayGroup.rotation.z = Math.sin(t) * 0.055;
    rig.swayGroup.rotation.x = Math.cos(t * 0.75) * 0.035;
    return;
  }

  if (rig.preset === 'sailboat' && rig.swayGroup) {
    const t = elapsedTime * 1.2 + rig.animPhase;
    rig.swayGroup.position.y = Math.sin(t) * 0.18;
    rig.swayGroup.rotation.z = Math.sin(t * 0.85) * 0.065;
    rig.swayGroup.rotation.x = Math.cos(t * 0.65) * 0.03;
    return;
  }

  if (rig.preset === 'spectator') {
    const t = elapsedTime * 6.0 + rig.animPhase;
    if (rig.waveLeftArm) rig.waveLeftArm.rotation.z = 0.25 + Math.sin(t) * 0.32;
    if (rig.waveRightArm) rig.waveRightArm.rotation.z = -0.25 - Math.cos(t) * 0.32;
    return;
  }

  if (
    rig.spinGroup &&
    (rig.preset === 'green_shell' || rig.preset === 'red_shell' || rig.preset === 'blue_shell')
  ) {
    rig.spinGroup.rotation.y += safeDt * 12.0;
    return;
  }
}

export function disposeVisualPresetRig(rig: VisualPresetRig): void {
  for (const tex of rig.textures) {
    tex.dispose();
  }
  rig.textures.length = 0;
}
