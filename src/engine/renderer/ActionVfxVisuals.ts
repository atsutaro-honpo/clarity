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

/**
 * 1. slash_arc — 剣閃アーク（内側の白熱コア＋外側のオーラ軌跡で斬撃感を演出）
 */
export function buildSlashArcRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const g = rig.group;
  const radius = Math.max(0.6, Math.max(entity.transform.width || 2.6, entity.transform.depth || 2.6) * 0.5);
  const outerCol = new THREE.Color(entity.renderable.color || '#38bdf8');
  const accentCol = new THREE.Color(entity.renderable.visualAccent || '#ffffff');
  const emissiveIntensity = entity.renderable.emissiveIntensity ?? 1.8;

  const spinGroup = new THREE.Group();
  const arcAngle = Math.PI * 1.2;

  const outerGeo = new THREE.RingGeometry(radius * 0.58, radius, 28, 1, -arcAngle * 0.5, arcAngle);
  const outerMat = new THREE.MeshBasicMaterial({
    color: outerCol,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const outerArc = new THREE.Mesh(outerGeo, outerMat);
  outerArc.rotation.x = -Math.PI * 0.5;

  const innerGeo = new THREE.RingGeometry(radius * 0.78, radius * 0.94, 24, 1, -arcAngle * 0.42, arcAngle * 0.84);
  const innerMat = new THREE.MeshBasicMaterial({
    color: accentCol,
    transparent: true,
    opacity: Math.min(1, 0.75 + emissiveIntensity * 0.1),
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const innerArc = new THREE.Mesh(innerGeo, innerMat);
  innerArc.rotation.x = -Math.PI * 0.5;
  innerArc.position.y = 0.02;

  const tipGeo = new THREE.TorusGeometry(radius * 0.86, Math.max(0.035, radius * 0.045), 6, 20, arcAngle * 0.9);
  const tipMat = new THREE.MeshStandardMaterial({
    color: accentCol,
    emissive: outerCol,
    emissiveIntensity: Math.max(1.2, emissiveIntensity),
    roughness: 0.2,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const tipMesh = new THREE.Mesh(tipGeo, tipMat);
  tipMesh.rotation.x = Math.PI * 0.5;
  tipMesh.rotation.z = -arcAngle * 0.45;

  spinGroup.add(outerArc, innerArc, tipMesh);
  g.add(spinGroup);
  rig.spinGroup = spinGroup;
  rig.outerCrystal = outerArc;
  rig.innerCrystal = innerArc;
  return rig;
}

/**
 * 2. shockwave_ring — 地面を広がる衝撃波リング（無双乱舞・ドッスン落下・ヒップドロップ用）
 */
export function buildShockwaveRingRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const g = rig.group;
  const radius = Math.max(0.6, Math.max(entity.transform.width || 3.6, entity.transform.depth || 3.6) * 0.5);
  const mainCol = new THREE.Color(entity.renderable.color || '#facc15');
  const accentCol = new THREE.Color(entity.renderable.visualAccent || '#f97316');

  const spinGroup = new THREE.Group();
  const mainTorus = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.82, Math.max(0.06, radius * 0.075), 10, 32),
    new THREE.MeshBasicMaterial({
      color: mainCol,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  mainTorus.rotation.x = Math.PI * 0.5;

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.48, radius, 32),
    new THREE.MeshBasicMaterial({
      color: accentCol,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  halo.rotation.x = -Math.PI * 0.5;
  halo.position.y = 0.02;

  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.25, radius * 0.36, 28),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  innerRing.rotation.x = -Math.PI * 0.5;
  innerRing.position.y = 0.04;

  spinGroup.add(mainTorus, halo, innerRing);
  g.add(spinGroup);
  rig.spinGroup = spinGroup;
  rig.outerCrystal = mainTorus;
  rig.innerCrystal = halo;
  return rig;
}

/**
 * 3. story_beacon — 物語の光柱（クエスト目的地・神殿・NPC誘導用の透過ビーム＆魔法陣）
 */
export function buildStoryBeaconRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const g = rig.group;
  const w = Math.max(0.9, entity.transform.width || 2.2);
  const h = Math.max(3.0, entity.transform.height || 14.0);
  const mainCol = new THREE.Color(entity.renderable.color || '#38bdf8');
  const accentCol = new THREE.Color(entity.renderable.visualAccent || '#facc15');

  const root = new THREE.Group();
  root.position.y = -h * 0.5;

  const outerBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(w * 0.16, w * 0.38, h, 20, 1, true),
    new THREE.MeshBasicMaterial({
      color: mainCol,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  outerBeam.position.y = h * 0.5;

  const coreBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(w * 0.05, w * 0.14, h * 0.96, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  coreBeam.position.y = h * 0.48;

  const spinGroup = new THREE.Group();
  spinGroup.position.y = 0.08;
  const glyphRing = new THREE.Mesh(
    new THREE.RingGeometry(w * 0.4, w * 0.56, 24),
    new THREE.MeshBasicMaterial({
      color: accentCol,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  glyphRing.rotation.x = -Math.PI * 0.5;
  const floatingDiamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(w * 0.24, 0),
    new THREE.MeshStandardMaterial({
      color: accentCol,
      emissive: accentCol,
      emissiveIntensity: 1.6,
      roughness: 0.15,
      metalness: 0.5,
    })
  );
  floatingDiamond.position.y = Math.min(2.4, h * 0.24);
  spinGroup.add(glyphRing, floatingDiamond);

  root.add(outerBeam, coreBeam, spinGroup);
  g.add(root);
  rig.spinGroup = spinGroup;
  rig.outerCrystal = outerBeam;
  rig.innerCrystal = floatingDiamond;
  return rig;
}

/**
 * 4. aura_pillar — オーラ・パワー柱（ボス覚醒・無双乱舞・表彰台演出用の渦巻オーラ）
 */
export function buildAuraPillarRig(entity: Entity): VisualPresetRig {
  const rig = createBaseRig(entity);
  const g = rig.group;
  const w = Math.max(1.0, entity.transform.width || 2.8);
  const h = Math.max(2.0, entity.transform.height || 5.2);
  const mainCol = new THREE.Color(entity.renderable.color || '#facc15');
  const accentCol = new THREE.Color(entity.renderable.visualAccent || '#fb7185');

  const root = new THREE.Group();
  root.position.y = -h * 0.5;

  const spinGroup = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const r = w * (0.48 - i * 0.08);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(r, Math.max(0.05, w * 0.025), 8, 28),
      new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? mainCol : accentCol,
        transparent: true,
        opacity: 0.72 - i * 0.12,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    ring.rotation.x = Math.PI * 0.5 + (i - 1) * 0.18;
    ring.position.y = h * (0.2 + i * 0.28);
    spinGroup.add(ring);
  }

  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(w * 0.55, h * 0.9, 14, 1, true),
    new THREE.MeshBasicMaterial({
      color: mainCol,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  cone.position.y = h * 0.45;

  root.add(cone, spinGroup);
  g.add(root);
  rig.spinGroup = spinGroup;
  rig.outerCrystal = cone;
  return rig;
}

export function animateActionVfxRig(
  rig: VisualPresetRig,
  _entity: Entity,
  elapsedTime: number
): boolean {
  const t = elapsedTime + rig.animPhase;
  switch (rig.preset) {
    case 'slash_arc': {
      if (rig.spinGroup) {
        rig.spinGroup.rotation.y = Math.sin(t * 7.5) * 0.35;
      }
      const pulse = 0.88 + 0.16 * Math.sin(t * 14.0);
      rig.group.scale.set(pulse, 1, pulse);
      return true;
    }
    case 'shockwave_ring': {
      const cycle = (t * 1.45) % 1.0;
      const sc = 0.55 + cycle * 0.85;
      rig.group.scale.set(sc, 1, sc);
      if (rig.outerCrystal?.material instanceof THREE.MeshBasicMaterial) {
        rig.outerCrystal.material.opacity = (1.0 - cycle) * 0.9;
      }
      if (rig.innerCrystal?.material instanceof THREE.MeshBasicMaterial) {
        rig.innerCrystal.material.opacity = (1.0 - cycle) * 0.45;
      }
      return true;
    }
    case 'story_beacon': {
      if (rig.spinGroup) {
        rig.spinGroup.rotation.y = t * 1.4;
      }
      if (rig.innerCrystal) {
        rig.innerCrystal.rotation.y = t * 2.8;
        rig.innerCrystal.position.y = 1.6 + Math.sin(t * 2.6) * 0.35;
      }
      if (rig.outerCrystal?.material instanceof THREE.MeshBasicMaterial) {
        rig.outerCrystal.material.opacity = 0.22 + 0.08 * Math.sin(t * 3.0);
      }
      return true;
    }
    case 'aura_pillar': {
      if (rig.spinGroup) {
        rig.spinGroup.rotation.y = t * 3.2;
        rig.spinGroup.position.y = Math.sin(t * 4.5) * 0.2;
      }
      const s = 0.92 + 0.12 * Math.sin(t * 6.0);
      rig.group.scale.set(s, 1.0 + 0.06 * Math.cos(t * 5.0), s);
      return true;
    }
    default:
      return false;
  }
}
