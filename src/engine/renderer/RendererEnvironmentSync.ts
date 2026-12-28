import * as THREE from 'three';
import type { Scene, SkyPreset } from '../core/Scene';
import {
  type SkyDomeAssets,
  createSkyDome,
  createSkyEnvironmentMap,
  disposeSkyDomeAssets,
  getSkyDirectionalLightConfig,
  getSkyStylizedFillConfig,
  getSkySunDirection,
} from './SkyDome';

export interface RendererEnvironmentLights {
  ambientLight: THREE.AmbientLight | null;
  hemiLight: THREE.HemisphereLight | null;
  dirLight: THREE.DirectionalLight | null;
  rimLight: THREE.DirectionalLight | null;
}

export interface RendererEnvironmentSnapshot {
  skyPreset: SkyPreset;
  backgroundColor: string;
  fogEnabled: boolean;
  fogColor: string;
  fogNear: number;
  fogFar: number;
}

/**
 * SkyDome・環境 IBL マップ・フォグ・3点ライティング（太陽/半球/リム）の同期を一括管理するモジュール。
 * ThreeRenderer の責務を分離し、環境変更時の差分更新とリソース破棄を安全に保つ。
 */
export class RendererEnvironmentSync {
  public skyDomeAssets: SkyDomeAssets | null = null;
  public envMapTarget: THREE.WebGLRenderTarget | null = null;
  public currentSkyPreset: SkyPreset = 'none';
  public currentBgColor = '#101624';
  public currentFogEnabled = false;
  public currentFogColor = '#101624';
  public currentFogNear = 18;
  public currentFogFar = 65;

  private lastEnvKey = '';
  private lastIblKey = '';

  invalidate(): void {
    this.lastEnvKey = '';
    this.lastIblKey = '';
  }

  updateSkyDome(
    threeScene: THREE.Scene,
    preset: SkyPreset,
    realisticEnvironment: boolean,
    anchorPos: THREE.Vector3
  ): void {
    if (this.skyDomeAssets) {
      threeScene.remove(this.skyDomeAssets.mesh);
      disposeSkyDomeAssets(this.skyDomeAssets);
      this.skyDomeAssets = null;
    }
    const assets = createSkyDome(preset, realisticEnvironment);
    if (!assets) return;
    this.skyDomeAssets = assets;
    this.skyDomeAssets.mesh.position.copy(anchorPos);
    threeScene.add(this.skyDomeAssets.mesh);
  }

  updateEnvironmentIBL(
    renderer: THREE.WebGLRenderer | null,
    threeScene: THREE.Scene,
    preset: SkyPreset,
    backgroundColor: string,
    realisticEnvironment: boolean
  ): void {
    if (!realisticEnvironment || !renderer) {
      if (threeScene.environment) {
        threeScene.environment = null;
      }
      if (this.envMapTarget) {
        this.envMapTarget.dispose();
        this.envMapTarget = null;
      }
      this.lastIblKey = '';
      return;
    }

    const iblKey = `${preset}|${backgroundColor}`;
    if (iblKey === this.lastIblKey) return;
    this.lastIblKey = iblKey;

    if (this.envMapTarget) {
      this.envMapTarget.dispose();
      this.envMapTarget = null;
    }

    const target = createSkyEnvironmentMap(renderer, preset, backgroundColor);
    if (target) {
      this.envMapTarget = target;
      threeScene.environment = target.texture;
      threeScene.environmentIntensity = preset === 'night' ? 0.42 : 0.62;
    } else {
      threeScene.environment = null;
    }
  }

  sync(
    scene: Scene,
    threeScene: THREE.Scene,
    renderer: THREE.WebGLRenderer | null,
    lights: RendererEnvironmentLights,
    realisticEnvironment: boolean,
    cameraAnchor: THREE.Vector3,
    cameraTarget: THREE.Vector3
  ): void {
    const env = scene.getEnvironment();
    const skyPreset: SkyPreset = env.skyPreset ?? 'none';
    this.currentSkyPreset = skyPreset;
    this.currentBgColor = env.backgroundColor;
    this.currentFogEnabled = env.fogEnabled;
    this.currentFogColor = env.fogColor;
    this.currentFogNear = env.fogNear;
    this.currentFogFar = env.fogFar;

    const key = `${env.backgroundColor}|${skyPreset}|${realisticEnvironment}|${env.fogEnabled}|${env.fogColor}|${env.fogNear}|${env.fogFar}|${env.ambientIntensity}`;
    if (key === this.lastEnvKey) return;
    this.lastEnvKey = key;

    threeScene.background = new THREE.Color(env.backgroundColor);
    this.updateSkyDome(threeScene, skyPreset, realisticEnvironment, cameraAnchor);
    this.updateEnvironmentIBL(renderer, threeScene, skyPreset, env.backgroundColor, realisticEnvironment);

    if (env.fogEnabled) {
      threeScene.fog = new THREE.Fog(env.fogColor, env.fogNear, env.fogFar);
    } else {
      threeScene.fog = null;
    }

    const fillCfg = getSkyStylizedFillConfig(skyPreset);
    if (lights.ambientLight) {
      lights.ambientLight.color.set(fillCfg.ambientColor);
      // IBL + 半球ライトが既に環境光を担うため、フラットな AmbientLight を適切に抑えて白飛び・影の薄まりを防ぐ
      lights.ambientLight.intensity = env.ambientIntensity * (realisticEnvironment ? 0.32 : 0.62);
    }
    if (lights.hemiLight) {
      lights.hemiLight.color.set(fillCfg.hemiSky);
      lights.hemiLight.groundColor.set(fillCfg.hemiGround);
      lights.hemiLight.intensity = fillCfg.hemiIntensity;
    }
    if (lights.dirLight) {
      const cfg = getSkyDirectionalLightConfig(skyPreset);
      lights.dirLight.color.set(cfg.color);
      lights.dirLight.intensity = cfg.intensity;
    }
    if (lights.rimLight) {
      const sunDir = getSkySunDirection(skyPreset);
      lights.rimLight.color.set(fillCfg.rimColor);
      lights.rimLight.intensity = fillCfg.rimIntensity;
      lights.rimLight.position.set(
        cameraTarget.x - sunDir.x * 22,
        cameraTarget.y + 12,
        cameraTarget.z - sunDir.z * 22
      );
      lights.rimLight.target.position.copy(cameraTarget);
      lights.rimLight.target.updateMatrixWorld();
    }
  }

  dispose(threeScene: THREE.Scene): void {
    if (this.skyDomeAssets) {
      threeScene.remove(this.skyDomeAssets.mesh);
      disposeSkyDomeAssets(this.skyDomeAssets);
      this.skyDomeAssets = null;
    }
    if (this.envMapTarget) {
      this.envMapTarget.dispose();
      this.envMapTarget = null;
    }
    threeScene.environment = null;
    this.invalidate();
  }
}
