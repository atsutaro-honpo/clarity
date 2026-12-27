import * as THREE from 'three';
import {
  animateCharacterRig,
  buildCharacterRig,
  disposeCharacterRig,
  getCharacterSignature,
  type CharacterActionPose,
  type CharacterAppearance,
  type CharacterRig,
} from '../core/CharacterModel';
import type { Scene } from '../core/Scene';
import { clampCameraAboveTerrain, sampleSceneTerrainHeight } from '../core/Terrain';
import { buildFpsWeaponModel, buildGliderMesh } from './FpsEquipmentModels';

const DEFAULT_SHOULDER_HERO_APPEARANCE: CharacterAppearance = {
  presetId: 'br_hero',
  proportions: 'heroic',
  skinColor: '#f5c7a3',
  shirtColor: '#2563eb',
  pantsColor: '#1e293b',
  shoeColor: '#f8fafc',
  accentColor: '#38bdf8',
  hairColor: '#f59e0b',
  eyeColor: '#0f172a',
  faceStyle: 'determined',
  hatStyle: 'back_cap',
  accessory: 'backpack',
  headScale: 1.0,
  bodyWidth: 1.0,
  limbLength: 1.0,
};

export interface FpsWeaponRigUpdateParams {
  camera: THREE.PerspectiveCamera;
  scene: Scene;
  target: THREE.Vector3;
  fpsYaw: number;
  fpsPitch: number;
  shoulderView: boolean;
  dt: number;
  waterTime: number;
  playerCharacter?: CharacterAppearance;
  playerHeight: number;
  playerHorizontalSpeed: number;
  playerVy: number;
  playerGrounded: boolean;
}

export class FpsWeaponRigView {
  private shoulderHeroRig: CharacterRig | null = null;
  private shoulderHeroSig = '';
  private shoulderAnimTime = 0;
  private shoulderWeaponHolder: THREE.Group | null = null;
  private shoulderWeaponGroup: THREE.Group | null = null;
  private shoulderWeaponKey = '';
  private fpsWeaponGroup: THREE.Group | null = null;
  private fpsWeaponKey = '';
  private lastWeaponFireAt = 0;
  private weaponRecoil = 0;
  private gliderMesh: THREE.Group | null = null;
  private readonly shoulderDir = new THREE.Vector3();
  private readonly shoulderRight = new THREE.Vector3();
  private readonly weaponUp = new THREE.Vector3();
  private readonly weaponOffset = new THREE.Vector3();
  private readonly weaponRecoilEuler = new THREE.Euler();
  private readonly weaponRecoilQuat = new THREE.Quaternion();

  constructor(private readonly threeScene: THREE.Scene) {}

  resetOnPlayStart(): void {
    this.lastWeaponFireAt = 0;
    this.weaponRecoil = 0;
    this.shoulderAnimTime = 0;
    this.hideAll();
  }

  setShoulderHeroVisible(visible: boolean): void {
    if (this.shoulderHeroRig) {
      this.shoulderHeroRig.root.visible = visible;
    }
  }

  hideAll(): void {
    if (this.shoulderHeroRig) this.shoulderHeroRig.root.visible = false;
    if (this.fpsWeaponGroup) this.fpsWeaponGroup.visible = false;
    if (this.shoulderWeaponGroup) this.shoulderWeaponGroup.visible = false;
    if (this.gliderMesh) this.gliderMesh.visible = false;
  }

  invalidateCharacterRig(): void {
    this.disposeShoulderHero();
  }

  update(params: FpsWeaponRigUpdateParams): void {
    const {
      camera,
      scene,
      target,
      fpsYaw,
      fpsPitch,
      shoulderView,
      dt,
      waterTime,
      playerCharacter,
      playerHeight,
      playerHorizontalSpeed,
      playerVy,
      playerGrounded,
    } = params;

    const busPhase = String(scene.getVariable('bus_phase') ?? '');
    const weaponSlot = Number(scene.getVariable('weapon_slot') ?? 0);
    const weaponTier = Number(scene.getVariable('weapon_tier') ?? 1);
    const buildModeRaw = String(scene.getVariable('build_mode') ?? 'combat');
    const isBuilding =
      buildModeRaw === 'wall' || buildModeRaw === 'floor' || buildModeRaw === 'ramp';
    const firedAt = Number(scene.getVariable('weapon_fired_at') ?? 0);
    if (firedAt > this.lastWeaponFireAt) {
      this.lastWeaponFireAt = firedAt;
      this.weaponRecoil = 1;
    } else {
      const decayRate = weaponSlot >= 10 ? 5.2 : 9;
      this.weaponRecoil = Math.max(0, this.weaponRecoil - dt * decayRate);
    }
    const isAirborneBus = busPhase === 'riding' || busPhase === 'gliding';

    if (shoulderView) {
      // 肩越し視点: 視線の後方・右上にカメラを引き、自キャラと装備を表示
      camera.getWorldDirection(this.shoulderDir);
      this.shoulderRight.set(Math.cos(fpsYaw), 0, -Math.sin(fpsYaw));
      const backDist = isAirborneBus ? -4.8 : -3.35;
      const rightDist = isAirborneBus ? 0.5 : 0.82;
      const upOffset = isAirborneBus ? 0.95 : 0.34;
      camera.position
        .addScaledVector(this.shoulderDir, backDist)
        .addScaledVector(this.shoulderRight, rightDist);
      camera.position.y += upOffset;
      camera.position.y = clampCameraAboveTerrain(
        camera.position.x,
        camera.position.y,
        camera.position.z,
        (x, z) => sampleSceneTerrainHeight(scene.getAll(), x, z)?.y ?? null,
        {
          minClearance: 0.75,
          target: { x: target.x, y: target.y, z: target.z },
          crestClearance: 0.35,
          maxCrestLift: 5,
        }
      );
      const rig = this.ensureShoulderHeroRig(playerCharacter);
      rig.root.visible = true;
      const heroHeight = 1.9;
      const footY = target.y - playerHeight * 0.85;
      rig.root.position.set(target.x, footY + heroHeight * 0.5, target.z);
      // CharacterRig の正面は +Z。カメラの fpsYaw = 0 は -Z を向くため +Math.PI で進行方向に揃える
      rig.root.rotation.y = fpsYaw + Math.PI;
      this.shoulderAnimTime += dt;
      const actionPose: CharacterActionPose =
        busPhase === 'gliding'
          ? { upperBody: 'glide' }
          : weaponSlot >= 1 && !isAirborneBus
            ? { upperBody: 'aim', aimPitch: fpsPitch, recoil: this.weaponRecoil }
            : { upperBody: 'none' };
      animateCharacterRig(
        rig,
        this.shoulderAnimTime,
        isAirborneBus ? 0 : playerHorizontalSpeed,
        isAirborneBus ? 0 : playerVy,
        busPhase === 'riding' ? true : playerGrounded,
        'auto',
        actionPose
      );
      if (weaponSlot >= 1 && !isAirborneBus && this.shoulderWeaponHolder) {
        const key = `${isBuilding ? 'build' : weaponSlot}:${weaponTier}`;
        if (!this.shoulderWeaponGroup || this.shoulderWeaponKey !== key) {
          this.disposeGroupMeshes(this.shoulderWeaponGroup);
          const weapon = buildFpsWeaponModel(weaponSlot, weaponTier, isBuilding);
          weapon.scale.setScalar(1.08);
          this.shoulderWeaponHolder.add(weapon);
          this.shoulderWeaponGroup = weapon;
          this.shoulderWeaponKey = key;
        }
        this.shoulderWeaponGroup.visible = true;
      } else if (this.shoulderWeaponGroup) {
        this.shoulderWeaponGroup.visible = false;
      }
      if (this.fpsWeaponGroup) this.fpsWeaponGroup.visible = false;
    } else {
      if (this.shoulderHeroRig) this.shoulderHeroRig.root.visible = false;
      if (weaponSlot >= 1 && !isAirborneBus) {
        const key = `${isBuilding ? 'build' : weaponSlot}:${weaponTier}`;
        if (!this.fpsWeaponGroup || this.fpsWeaponKey !== key) {
          this.disposeGroupMeshes(this.fpsWeaponGroup);
          this.fpsWeaponGroup = buildFpsWeaponModel(weaponSlot, weaponTier, isBuilding);
          this.fpsWeaponKey = key;
          this.threeScene.add(this.fpsWeaponGroup);
        }
        this.fpsWeaponGroup.visible = true;
        camera.getWorldDirection(this.shoulderDir);
        this.shoulderRight.set(Math.cos(fpsYaw), 0, -Math.sin(fpsYaw));
        this.weaponUp.crossVectors(this.shoulderRight, this.shoulderDir).normalize();
        const walkBob =
          playerHorizontalSpeed > 0.3 ? Math.sin(waterTime * 11) * 0.015 : 0;
        if (weaponSlot >= 10) {
          const swing = Math.sin(this.weaponRecoil * Math.PI);
          this.weaponOffset
            .copy(camera.position)
            .addScaledVector(this.shoulderDir, 0.56 + swing * 0.16)
            .addScaledVector(this.shoulderRight, 0.34 - swing * 0.14)
            .addScaledVector(this.weaponUp, -0.24 + walkBob - swing * 0.16);
          this.fpsWeaponGroup.position.copy(this.weaponOffset);
          this.weaponRecoilEuler.set(-swing * 1.05, swing * 0.35, swing * 0.45);
          this.weaponRecoilQuat.setFromEuler(this.weaponRecoilEuler);
          this.fpsWeaponGroup.quaternion
            .copy(camera.quaternion)
            .multiply(this.weaponRecoilQuat);
        } else {
          this.weaponOffset
            .copy(camera.position)
            .addScaledVector(this.shoulderDir, 0.62 - this.weaponRecoil * 0.11)
            .addScaledVector(this.shoulderRight, 0.32)
            .addScaledVector(this.weaponUp, -0.26 + walkBob + this.weaponRecoil * 0.03);
          this.fpsWeaponGroup.position.copy(this.weaponOffset);
          this.weaponRecoilEuler.set(this.weaponRecoil * 0.18, 0, 0);
          this.weaponRecoilQuat.setFromEuler(this.weaponRecoilEuler);
          this.fpsWeaponGroup.quaternion
            .copy(camera.quaternion)
            .multiply(this.weaponRecoilQuat);
        }
      } else if (this.fpsWeaponGroup) {
        this.fpsWeaponGroup.visible = false;
      }
    }

    if (busPhase === 'gliding') {
      if (!this.gliderMesh) {
        this.gliderMesh = buildGliderMesh();
        this.threeScene.add(this.gliderMesh);
      }
      this.gliderMesh.visible = true;
      const footY = target.y - playerHeight * 0.85;
      this.gliderMesh.position.set(
        target.x,
        shoulderView ? footY + 2.04 : target.y + 1.15,
        target.z
      );
      this.gliderMesh.rotation.set(0.06, fpsYaw, Math.sin(waterTime * 3) * 0.08);
    } else if (this.gliderMesh) {
      this.gliderMesh.visible = false;
    }
  }

  dispose(): void {
    this.disposeShoulderHero();
    this.disposeGroupMeshes(this.fpsWeaponGroup);
    this.fpsWeaponGroup = null;
    this.fpsWeaponKey = '';
    this.disposeGroupMeshes(this.gliderMesh);
    this.gliderMesh = null;
  }

  private disposeGroupMeshes(group: THREE.Group | null): void {
    if (!group) return;
    group.parent?.remove(group);
    group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        if (Array.isArray(o.material)) {
          o.material.forEach((m) => m.dispose());
        } else {
          o.material.dispose();
        }
      }
    });
  }

  private disposeShoulderHero(): void {
    if (this.shoulderWeaponGroup) {
      this.disposeGroupMeshes(this.shoulderWeaponGroup);
      this.shoulderWeaponGroup = null;
      this.shoulderWeaponKey = '';
    }
    this.shoulderWeaponHolder = null;
    if (this.shoulderHeroRig) {
      disposeCharacterRig(this.shoulderHeroRig);
      this.disposeGroupMeshes(this.shoulderHeroRig.root);
      this.shoulderHeroRig = null;
      this.shoulderHeroSig = '';
    }
  }

  private ensureShoulderHeroRig(appearance?: CharacterAppearance): CharacterRig {
    const resolved = appearance ?? DEFAULT_SHOULDER_HERO_APPEARANCE;
    const sig = getCharacterSignature(resolved);
    if (this.shoulderHeroRig && this.shoulderHeroSig === sig) {
      return this.shoulderHeroRig;
    }
    this.disposeShoulderHero();
    const rig = buildCharacterRig(resolved, 1.9, { castShadow: true, receiveShadow: true });
    // 肩越しTPSで右肩側（+X world = hero local -X）の leftArmPivot に武器ホルダーを装着
    const holder = new THREE.Group();
    holder.position.set(0, -0.53, 0.06);
    holder.rotation.order = 'YXZ';
    // 腕ローカル -Y（前方）← 武器 -Z、腕ローカル +Z（上）← 武器 +Y、腕ローカル -X（右）← 武器 +X
    holder.rotation.set(-Math.PI / 2, Math.PI, 0);
    rig.leftArmPivot.add(holder);
    this.threeScene.add(rig.root);
    this.shoulderHeroRig = rig;
    this.shoulderHeroSig = sig;
    this.shoulderWeaponHolder = holder;
    return rig;
  }
}
