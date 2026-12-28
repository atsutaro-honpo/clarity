import * as THREE from 'three';
import type { SkyPreset } from '../core/Scene';

export type SkyDebugLayer = 0 | 1 | 2 | 3 | 4;

export interface SkyShaderLabParams {
  debugLayer: SkyDebugLayer;
  cloudScale: number;
  sunGlowScale: number;
}

export const SKY_DEBUG_LAYERS: ReadonlyArray<{ value: SkyDebugLayer; label: string }> = [
  { value: 0, label: '完成 (Final)' },
  { value: 1, label: '① 大気グラデーション' },
  { value: 2, label: '② 太陽・散乱グロー' },
  { value: 3, label: '③ 夜空の星 (Procedural)' },
  { value: 4, label: '④ 流れる雲 (FBM)' },
];

export interface SkyShaderSnippetLine {
  code: string;
  highlight: boolean;
  noteJa?: string;
}

/**
 * SkyDome の現在の表示レイヤー＆スライダー値を実コード風 GLSL として返し、
 * 変更中の数値行をハイライトする（教育用「ブラックボックスゼロ」連動表示）。
 */
export function getSkyShaderSnippetLines(params: SkyShaderLabParams): SkyShaderSnippetLine[] {
  const layer = params.debugLayer;
  const cloud = params.cloudScale.toFixed(1);
  const glow = params.sunGlowScale.toFixed(1);
  return [
    {
      code: `uniform float uDebugLayer = ${layer}.0;`,
      highlight: layer !== 0,
      noteJa: layer === 0 ? '完成合成' : `レイヤー ${layer} 単体表示中`,
    },
    {
      code: `uniform float uCloudScale = ${cloud};`,
      highlight: Math.abs(params.cloudScale - 1.0) > 0.01 || layer === 4,
      noteJa: 'FBM 雲のカバー量倍率',
    },
    {
      code: `uniform float uSunGlowScale = ${glow};`,
      highlight: Math.abs(params.sunGlowScale - 1.0) > 0.01 || layer === 2,
      noteJa: '太陽ハロー（散乱光）の強さ',
    },
    {
      code: 'skyCol = mix(uHorizonColor, uZenithColor, smoothstep(0.28, 0.92, h));',
      highlight: layer === 1,
      noteJa: '① 地平線→天頂のグラデーション',
    },
    {
      code: 'float halo = pow(max(dot(dir, sunDir), 0.0), 5.0) * uSunGlow * uSunGlowScale;',
      highlight: layer === 2,
      noteJa: '② 太陽の角度に近いほど光が広がる',
    },
    {
      code: 'float star = smoothstep(0.22, 0.03, length(gv)) * twinkle;',
      highlight: layer === 3,
      noteJa: '③ 乱数セルごとに星を配置し瞬かせる',
    },
    {
      code: 'float n = fbmClouds(cloudUv); // 4 オクターブのノイズ',
      highlight: layer === 4 || layer === 0,
      noteJa: '④ 異なる大きさの波を重ねて雲を生成',
    },
  ];
}

export interface SkyDomeAssets {
  mesh: THREE.Mesh;
  texture?: THREE.CanvasTexture;
  shaderMaterial?: THREE.ShaderMaterial;
  realistic: boolean;
}

interface SkyPalette {
  zenith: string;
  mid: string;
  horizon: string;
  ground: string;
  cloudLight: string;
  cloudShadow: string;
  sunColor: string;
  sunGlow: number;
  sunSize: number;
  cloudCover: number;
  starStrength: number;
}

const SKY_PALETTES: Record<Exclude<SkyPreset, 'none'>, SkyPalette> = {
  morning: {
    zenith: '#2563eb',
    mid: '#7dd3fc',
    horizon: '#fed7aa',
    ground: '#fef3c7',
    cloudLight: '#fff7ed',
    cloudShadow: '#cbd5e1',
    sunColor: '#fef08a',
    sunGlow: 0.95,
    sunSize: 0.9978,
    cloudCover: 0.42,
    starStrength: 0.0,
  },
  day: {
    zenith: '#1d4ed8',
    mid: '#38bdf8',
    horizon: '#e0f2fe',
    ground: '#86efac',
    cloudLight: '#ffffff',
    cloudShadow: '#94a3b8',
    sunColor: '#fffbeb',
    sunGlow: 0.82,
    sunSize: 0.9982,
    cloudCover: 0.46,
    starStrength: 0.0,
  },
  sunset: {
    zenith: '#1e1b4b',
    mid: '#7e22ce',
    horizon: '#fb923c',
    ground: '#c26d3a',
    cloudLight: '#fdba74',
    cloudShadow: '#4c1d95',
    sunColor: '#fde047',
    sunGlow: 1.25,
    sunSize: 0.9972,
    cloudCover: 0.5,
    starStrength: 0.12,
  },
  night: {
    zenith: '#020617',
    mid: '#0f172a',
    horizon: '#1e293b',
    ground: '#020617',
    cloudLight: '#475569',
    cloudShadow: '#0f172a',
    sunColor: '#dbeafe',
    sunGlow: 0.48,
    sunSize: 0.9985,
    cloudCover: 0.28,
    starStrength: 1.0,
  },
};

export interface StylizedFillLightConfig {
  ambientColor: string;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  rimColor: string;
  rimIntensity: number;
}

export function getSkyDirectionalLightConfig(preset: SkyPreset): {
  color: string;
  intensity: number;
} {
  if (preset === 'morning') {
    return { color: '#fde68a', intensity: 1.24 };
  }
  if (preset === 'sunset') {
    return { color: '#fb923c', intensity: 1.2 };
  }
  if (preset === 'night') {
    return { color: '#93c5fd', intensity: 0.62 };
  }
  return { color: '#fff6d6', intensity: 1.46 };
}

export function getSkyStylizedFillConfig(preset: SkyPreset): StylizedFillLightConfig {
  if (preset === 'morning') {
    return {
      ambientColor: '#fef3c7',
      hemiSky: '#e0f2fe',
      hemiGround: '#fde68a',
      hemiIntensity: 0.4,
      rimColor: '#fef08a',
      rimIntensity: 0.38,
    };
  }
  if (preset === 'sunset') {
    return {
      ambientColor: '#fed7aa',
      hemiSky: '#f5d0fe',
      hemiGround: '#fb923c',
      hemiIntensity: 0.36,
      rimColor: '#f472b6',
      rimIntensity: 0.44,
    };
  }
  if (preset === 'night') {
    return {
      ambientColor: '#93c5fd',
      hemiSky: '#38bdf8',
      hemiGround: '#1e1b4b',
      hemiIntensity: 0.34,
      rimColor: '#60a5fa',
      rimIntensity: 0.38,
    };
  }
  if (preset === 'none') {
    return {
      ambientColor: '#dbeafe',
      hemiSky: '#dbeafe',
      hemiGround: '#64748b',
      hemiIntensity: 0.38,
      rimColor: '#7dd3fc',
      rimIntensity: 0.34,
    };
  }
  // 'day' — balanced sky-cyan top fill + meadow bounce + crisp rim light without washing out shadows
  return {
    ambientColor: '#e0f2fe',
    hemiSky: '#bae6fd',
    hemiGround: '#86efac',
    hemiIntensity: 0.42,
    rimColor: '#7dd3fc',
    rimIntensity: 0.36,
  };
}

export function getSkySunDirection(preset: SkyPreset): THREE.Vector3 {
  if (preset === 'morning') {
    return new THREE.Vector3(0.68, 0.24, 0.69).normalize();
  }
  if (preset === 'sunset') {
    return new THREE.Vector3(-0.72, 0.16, -0.67).normalize();
  }
  if (preset === 'night') {
    return new THREE.Vector3(-0.45, 0.58, -0.68).normalize();
  }
  return new THREE.Vector3(12, 22, 14).normalize();
}

const SKY_VERTEX_SHADER = /* glsl */ `
varying vec3 vDir;

void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uZenithColor;
uniform vec3 uMidColor;
uniform vec3 uHorizonColor;
uniform vec3 uGroundColor;
uniform vec3 uCloudLightColor;
uniform vec3 uCloudShadowColor;
uniform vec3 uSunColor;
uniform float uSunGlow;
uniform float uSunSize;
uniform float uCloudCover;
uniform float uStarStrength;
uniform float uDebugLayer;
uniform float uCloudScale;
uniform float uSunGlowScale;

varying vec3 vDir;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbmClouds(vec2 p) {
  float value = 0.0;
  float amp = 0.52;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    value += amp * valueNoise(p);
    p = rot * p * 2.06 + vec2(13.7, 7.3);
    amp *= 0.5;
  }
  return value;
}

void main() {
  vec3 dir = normalize(vDir);
  vec3 sunDir = normalize(uSunDir);
  float h = dir.y;
  float effGlow = uSunGlow * uSunGlowScale;
  float effCloudCover = clamp(uCloudCover * uCloudScale, 0.0, 0.92);

  // 1. 大気グラデーション
  vec3 gradCol;
  if (h >= 0.0) {
    float t1 = smoothstep(0.0, 0.34, h);
    float t2 = smoothstep(0.28, 0.92, h);
    gradCol = mix(uHorizonColor, uMidColor, t1);
    gradCol = mix(gradCol, uZenithColor, t2);
  } else {
    float tg = smoothstep(0.0, -0.68, h);
    gradCol = mix(uHorizonColor, uGroundColor, tg);
  }

  // 2. 太陽 / 月ディスク & 大気散乱グロー
  float sunDot = max(dot(dir, sunDir), 0.0);
  float haloWide = pow(sunDot, 5.0) * 0.28 * effGlow;
  float haloTight = pow(sunDot, 42.0) * 0.55 * effGlow;
  float sunDisc = smoothstep(uSunSize - 0.0008, uSunSize + 0.0006, sunDot);
  vec3 sunGlowCol = uSunColor * (haloWide + haloTight) * smoothstep(-0.15, 0.08, h);
  float sunDiscMask = sunDisc * smoothstep(-0.08, 0.02, h);

  // 3. 夜空のプロシージャル星 & 微かな瞬き（レイヤー3時は昼でも強制プレビュー）
  vec3 starCol = vec3(0.0);
  float previewStars = (uDebugLayer > 2.5 && uDebugLayer < 3.5) ? 1.0 : uStarStrength;
  if (previewStars > 0.01 && h > 0.02) {
    vec2 starUv = (dir.xz / (h + 0.35)) * 120.0;
    vec2 cell = floor(starUv);
    vec2 gv = fract(starUv) - 0.5;
    float rnd = hash21(cell);
    if (rnd > 0.986) {
      float d = length(gv);
      float twinkle = 0.72 + 0.28 * sin(uTime * 2.6 + rnd * 130.0);
      float star = smoothstep(0.22, 0.03, d) * twinkle * previewStars;
      star *= smoothstep(0.02, 0.25, h);
      starCol = mix(vec3(0.85, 0.92, 1.0), vec3(1.0, 0.95, 0.85), fract(rnd * 17.0)) * star * 1.15;
    }
  }

  // 4. 上空を流れる FBM 雲レイヤー（太陽側の縁を明るく照らす）
  vec3 cloudCol = vec3(0.0);
  float finalCloud = 0.0;
  if (h > 0.01 && effCloudCover > 0.01) {
    vec2 cloudUv = (dir.xz / (h + 0.20)) * 1.18 + vec2(uTime * 0.028, uTime * 0.014);
    float n = fbmClouds(cloudUv);
    float threshold = 1.0 - effCloudCover - 0.08;
    float density = smoothstep(threshold, threshold + 0.32, n);

    vec2 sunStep = sunDir.xz * 0.14;
    float nLit = fbmClouds(cloudUv + sunStep);
    float litFactor = clamp(0.45 + (n - nLit) * 2.4 + pow(sunDot, 3.0) * 0.45, 0.0, 1.0);
    cloudCol = mix(uCloudShadowColor, uCloudLightColor, litFactor);
    cloudCol += uSunColor * pow(sunDot, 8.0) * 0.25 * effGlow;

    float horizonFade = smoothstep(0.01, 0.20, h);
    finalCloud = density * horizonFade * 0.88;
  }

  // Shader Layer Lab デバッグ切替
  vec3 skyCol;
  if (uDebugLayer > 0.5 && uDebugLayer < 1.5) {
    skyCol = gradCol;
  } else if (uDebugLayer > 1.5 && uDebugLayer < 2.5) {
    skyCol = mix(sunGlowCol, uSunColor * 1.45, sunDiscMask);
  } else if (uDebugLayer > 2.5 && uDebugLayer < 3.5) {
    skyCol = vec3(0.01, 0.02, 0.05) + starCol;
  } else if (uDebugLayer > 3.5 && uDebugLayer < 4.5) {
    skyCol = mix(vec3(0.04, 0.06, 0.12), cloudCol, finalCloud);
  } else {
    skyCol = gradCol + sunGlowCol;
    skyCol = mix(skyCol, uSunColor * 1.45, sunDiscMask);
    skyCol += starCol;
    skyCol = mix(skyCol, cloudCol, finalCloud);
  }

  gl_FragColor = vec4(skyCol, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const IBL_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uZenithColor;
uniform vec3 uMidColor;
uniform vec3 uHorizonColor;
uniform vec3 uGroundColor;
uniform vec3 uSunColor;
uniform float uSunGlow;

varying vec3 vDir;

void main() {
  vec3 dir = normalize(vDir);
  vec3 sunDir = normalize(uSunDir);
  float h = dir.y;
  vec3 col;
  if (h >= 0.0) {
    col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.36, h));
    col = mix(col, uZenithColor, smoothstep(0.3, 0.9, h));
  } else {
    // Ground bounce fill kept natural so undersides aren't over-brightened
    col = mix(uHorizonColor * 0.68, uGroundColor * 0.85, smoothstep(0.0, -0.45, h));
  }
  // Subtle opposite-hemisphere fill + horizon band
  float horizonBand = exp(-abs(h) * 6.5);
  col += uHorizonColor * horizonBand * 0.08;
  float antiSun = max(dot(dir, normalize(vec3(-sunDir.x, 0.35, -sunDir.z))), 0.0);
  col += uMidColor * pow(antiSun, 3.0) * 0.1;

  // Controlled HDR sun specular reflection so metals & water glint without bleaching matte terrain
  float sunDot = max(dot(dir, sunDir), 0.0);
  col += uSunColor * (pow(sunDot, 12.0) * 0.5 + pow(sunDot, 48.0) * 1.15 + pow(sunDot, 160.0) * 2.0) * uSunGlow;
  gl_FragColor = vec4(col, 1.0);
}
`;

function createLegacyCanvasSkyDome(preset: Exclude<SkyPreset, 'none'>): SkyDomeAssets | null {
  if (typeof document === 'undefined') {
    return null;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    if (preset === 'morning') {
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(0.45, '#bae6fd');
      grad.addColorStop(0.75, '#fde68a');
      grad.addColorStop(0.9, '#fdba74');
      grad.addColorStop(1, '#fef3c7');
    } else if (preset === 'day') {
      grad.addColorStop(0, '#1d4ed8');
      grad.addColorStop(0.5, '#60a5fa');
      grad.addColorStop(0.82, '#dbeafe');
      grad.addColorStop(1, '#93c5fd');
    } else if (preset === 'sunset') {
      grad.addColorStop(0, '#1e1b4b');
      grad.addColorStop(0.38, '#7e22ce');
      grad.addColorStop(0.66, '#ea580c');
      grad.addColorStop(0.84, '#fde047');
      grad.addColorStop(1, '#c26d3a');
    } else {
      grad.addColorStop(0, '#020617');
      grad.addColorStop(0.6, '#0f172a');
      grad.addColorStop(1, '#1e1b4b');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    if (preset === 'night') {
      ctx.fillStyle = '#f8fafc';
      for (let i = 0; i < 140; i++) {
        const sx = (i * 73) % 256;
        const sy = (i * 41) % 150;
        const sz = i % 5 === 0 ? 2 : 1;
        ctx.fillRect(sx, sy, sz, sz);
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  const geo = new THREE.SphereGeometry(360, 24, 16);
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  return { mesh, texture, realistic: false };
}

/**
 * 時間帯プリセットに応じた天球ドームを生成する。
 * realistic=true 時は太陽・月・流れる FBM 雲・星空を含む GLSL シェーダードームを返す（DOM 非依存）。
 */
export function createSkyDome(preset: SkyPreset, realistic = true): SkyDomeAssets | null {
  if (preset === 'none') {
    return null;
  }

  if (!realistic) {
    return createLegacyCanvasSkyDome(preset);
  }

  const pal = SKY_PALETTES[preset];
  const geo = new THREE.SphereGeometry(360, 32, 20);
  const shaderMaterial = new THREE.ShaderMaterial({
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: getSkySunDirection(preset) },
      uZenithColor: { value: new THREE.Color(pal.zenith) },
      uMidColor: { value: new THREE.Color(pal.mid) },
      uHorizonColor: { value: new THREE.Color(pal.horizon) },
      uGroundColor: { value: new THREE.Color(pal.ground) },
      uCloudLightColor: { value: new THREE.Color(pal.cloudLight) },
      uCloudShadowColor: { value: new THREE.Color(pal.cloudShadow) },
      uSunColor: { value: new THREE.Color(pal.sunColor) },
      uSunGlow: { value: pal.sunGlow },
      uSunSize: { value: pal.sunSize },
      uCloudCover: { value: pal.cloudCover },
      uStarStrength: { value: pal.starStrength },
      uDebugLayer: { value: 0 },
      uCloudScale: { value: 1.0 },
      uSunGlowScale: { value: 1.0 },
    },
  });
  const mesh = new THREE.Mesh(geo, shaderMaterial);
  return { mesh, shaderMaterial, realistic: true };
}

export function updateSkyDomeUniforms(
  assets: SkyDomeAssets | null,
  time: number,
  shaderLab?: Partial<SkyShaderLabParams>
): void {
  if (assets?.shaderMaterial) {
    const u = assets.shaderMaterial.uniforms;
    u.uTime.value = time;
    if (shaderLab) {
      if (shaderLab.debugLayer !== undefined && u.uDebugLayer) {
        u.uDebugLayer.value = shaderLab.debugLayer;
      }
      if (shaderLab.cloudScale !== undefined && u.uCloudScale) {
        u.uCloudScale.value = shaderLab.cloudScale;
      }
      if (shaderLab.sunGlowScale !== undefined && u.uSunGlowScale) {
        u.uSunGlowScale.value = shaderLab.sunGlowScale;
      }
    }
  }
}

export function disposeSkyDomeAssets(assets: SkyDomeAssets | null): void {
  if (!assets) return;
  assets.mesh.geometry.dispose();
  if (Array.isArray(assets.mesh.material)) {
    assets.mesh.material.forEach((m) => m.dispose());
  } else {
    assets.mesh.material.dispose();
  }
  assets.texture?.dispose();
}

/**
 * 現在の空プリセットから PMREM 環境マップ（IBL）を焼成する。
 * 金属・カート・岩・キャラ表面へ空と太陽の自然な映り込みを与える。
 */
export function createSkyEnvironmentMap(
  renderer: THREE.WebGLRenderer,
  preset: SkyPreset,
  fallbackBg: string
): THREE.WebGLRenderTarget | null {
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    const bgColor = new THREE.Color(fallbackBg || '#1e293b');
    const pal = preset !== 'none' ? SKY_PALETTES[preset] : null;
    const sunDir = getSkySunDirection(preset);

    const sphereGeo = new THREE.SphereGeometry(40, 24, 16);
    const sphereMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: IBL_FRAGMENT_SHADER,
      side: THREE.BackSide,
      uniforms: {
        uSunDir: { value: sunDir },
        uZenithColor: { value: new THREE.Color(pal ? pal.zenith : bgColor.getStyle()) },
        uMidColor: {
          value: new THREE.Color(pal ? pal.mid : bgColor.clone().offsetHSL(0, 0, 0.1).getStyle()),
        },
        uHorizonColor: {
          value: new THREE.Color(
            pal ? pal.horizon : bgColor.clone().offsetHSL(0, 0, 0.22).getStyle()
          ),
        },
        uGroundColor: {
          value: new THREE.Color(pal ? pal.ground : '#1e293b'),
        },
        uSunColor: { value: new THREE.Color(pal ? pal.sunColor : '#ffffff') },
        uSunGlow: { value: pal ? pal.sunGlow : 0.45 },
      },
    });
    const sphere = new THREE.Mesh(sphereGeo, sphereMat);
    envScene.add(sphere);

    const rt = pmrem.fromScene(envScene, 0.04);
    sphereGeo.dispose();
    sphereMat.dispose();
    pmrem.dispose();
    return rt;
  } catch {
    return null;
  }
}
