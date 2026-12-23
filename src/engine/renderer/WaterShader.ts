import * as THREE from 'three';
import type { Entity } from '../core/Entity';
import type { SkyPreset } from '../core/Scene';

export type WaterDebugLayer = 0 | 1 | 2 | 3 | 4;

export interface ShaderSnippetLine {
  code: string;
  highlight: boolean;
  noteJa?: string;
}

export interface WaterShaderLabParams {
  debugLayer: WaterDebugLayer;
  waveScale: number;
  fresnelScale: number;
}

/**
 * WaterShader の現在の表示レイヤー＆スライダー値を実コード風 GLSL として返し、
 * 変更中の数値行をハイライトする（教育用「ブラックボックスゼロ」連動表示）。
 */
export function getWaterShaderSnippetLines(params: WaterShaderLabParams): ShaderSnippetLine[] {
  const layer = params.debugLayer;
  const wave = params.waveScale.toFixed(1);
  const fresnel = params.fresnelScale.toFixed(1);
  return [
    {
      code: `uniform float uDebugLayer = ${layer}.0;`,
      highlight: layer !== 0,
      noteJa: layer === 0 ? '完成合成' : `レイヤー ${layer} 単体表示中`,
    },
    {
      code: `uniform float uWaveScale = ${wave};`,
      highlight: Math.abs(params.waveScale - 1.0) > 0.01 || layer === 3,
      noteJa: 'さざ波 / 大波の振幅',
    },
    {
      code: `uniform float uFresnelScale = ${fresnel};`,
      highlight: Math.abs(params.fresnelScale - 1.0) > 0.01 || layer === 4,
      noteJa: '斜めから見た鏡っぽさ',
    },
    {
      code: 'vec3 N = normalize(vBaseNormal + waveGrad * uWaveScale);',
      highlight: layer === 3,
      noteJa: '③ 波の傾きで法線をゆがめる',
    },
    {
      code: 'float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.0) * uFresnelScale;',
      highlight: layer === 4,
      noteJa: '④ 視線が浅いほど空を強く映す',
    },
    {
      code: 'float diff = max(dot(N, normalize(uSunDir)), 0.0);',
      highlight: layer === 2,
      noteJa: '② 太陽方向との内積で光と影を計算',
    },
    {
      code: 'vec3 col = mix(uDeepColor, uSkyHorizon, fresnel) + uSunColor * diff;',
      highlight: layer === 0 || layer === 1,
      noteJa: layer === 1 ? '① まずは形とベース色だけ' : '完成カラー合成',
    },
  ];
}

export const WATER_DEBUG_LAYERS: ReadonlyArray<{ value: WaterDebugLayer; label: string }> = [
  { value: 0, label: '完成 (Final)' },
  { value: 1, label: '① 形だけ' },
  { value: 2, label: '② 光と影' },
  { value: 3, label: '③ 波模様 (法線)' },
  { value: 4, label: '④ 空の映り込み' },
];

export interface WaterEnvironmentState {
  skyPreset: SkyPreset;
  backgroundColor: string;
  fogEnabled: boolean;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  sunDir: THREE.Vector3;
  sunColor: string;
  sunIntensity: number;
  playerPos: THREE.Vector3;
  playerSpeed: number;
  hasPlayer: boolean;
  shaderLab?: WaterShaderLabParams;
}

export interface WaterRig {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  isWaterfall: boolean;
}

const _tmpColor = new THREE.Color();
const _shallowColor = new THREE.Color();
const _deepColor = new THREE.Color();
const _hsl = { h: 0, s: 0, l: 0 };

const WATER_VERTEX_SHADER = /* glsl */ `
uniform float uTime;
uniform float uIsWaterfall;
uniform float uWaveAmp;
uniform vec2 uFlowDir;

varying vec3 vWorldPos;
varying vec3 vLocalPos;
varying vec3 vBaseNormal;
varying float vWaveElevation;

void main() {
  vec3 pos = position;
  vBaseNormal = normalize(normalMatrix * normal);
  vLocalPos = pos;

  float elev = 0.0;
  vec4 wpPreview = modelMatrix * vec4(pos, 1.0);

  if (uIsWaterfall > 0.5) {
    float ripple = sin(wpPreview.x * 1.4 + uTime * 2.4) * 0.06
                 + sin(wpPreview.y * 0.85 + uTime * 6.5) * 0.05;
    if (abs(normal.z) > 0.5) {
      pos.z += ripple * sign(normal.z);
    }
    elev = ripple;
  } else if (normal.y > 0.5) {
    vec2 p = wpPreview.xz;
    vec2 f = uFlowDir;
    float w1 = sin(dot(p, vec2(0.42, 0.27)) - uTime * (1.35 + length(f) * 0.5));
    float w2 = sin(dot(p, vec2(-0.31, 0.53)) - uTime * 1.65);
    float w3 = sin(dot(p, vec2(0.76, -0.44)) + uTime * 1.95);
    elev = (w1 * 0.50 + w2 * 0.32 + w3 * 0.18) * uWaveAmp;
    pos.y += elev;
  }

  vWaveElevation = elev;
  vec4 worldPos = modelMatrix * vec4(pos, 1.0);
  vWorldPos = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const WATER_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform float uIsWaterfall;
uniform float uBaseOpacity;
uniform float uIsRound;
uniform float uDebugLayer;
uniform float uWaveScale;
uniform float uFresnelScale;
uniform vec2 uFlowDir;
uniform vec3 uHalfExtents;

uniform vec3 uShallowColor;
uniform vec3 uDeepColor;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunIntensity;

uniform float uFogEnabled;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;

uniform vec3 uPlayerPos;
uniform float uPlayerSpeed;
uniform float uHasPlayer;

varying vec3 vWorldPos;
varying vec3 vLocalPos;
varying vec3 vBaseNormal;
varying float vWaveElevation;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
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

vec2 waveGrad(vec2 p, float t, vec2 flow, float fade) {
  vec2 d = vec2(0.0);
  vec2 pf = p - flow * t;

  vec2 k1 = vec2(0.45, 0.28);
  d += k1 * cos(dot(pf, k1) - t * 1.1) * 0.095;

  vec2 k2 = vec2(-0.34, 0.56);
  d += k2 * cos(dot(pf, k2) - t * 1.45) * 0.085;

  vec2 k3 = vec2(0.88, -0.52);
  d += k3 * cos(dot(pf, k3) + t * 1.85) * 0.065;

  vec2 k4 = vec2(-0.96, -0.74);
  d += k4 * cos(dot(p - flow * t * 0.8, k4) - t * 2.25) * 0.048 * fade;

  vec2 k5 = vec2(1.85, 1.25);
  d += k5 * cos(dot(p - flow * t * 1.15, k5) - t * 2.75) * 0.032 * fade;

  vec2 k6 = vec2(-2.15, 1.72);
  d += k6 * cos(dot(p - flow * t * 0.65, k6) + t * 3.10) * 0.024 * fade;

  return d;
}

float causticsPattern(vec2 p, float t) {
  float n1 = valueNoise(p * 0.65 + vec2(t * 0.28, -t * 0.19));
  float n2 = valueNoise(p * 0.92 + vec2(-t * 0.22, t * 0.31));
  float c = 1.0 - abs(n1 - n2);
  return pow(clamp(c, 0.0, 1.0), 4.0);
}

void main() {
  vec3 toCam = cameraPosition - vWorldPos;
  float viewDist = length(toCam);
  vec3 V = toCam / max(viewDist, 0.0001);

  vec3 finalColor;
  float finalAlpha;

  if (uIsWaterfall > 0.5) {
    float streamCoord = vWorldPos.x * 1.75;
    float scrollY = vWorldPos.y + uTime * 9.5;
    float s1 = valueNoise(vec2(streamCoord, scrollY * 0.28));
    float s2 = valueNoise(vec2(streamCoord * 2.35 + 4.1, scrollY * 0.48));
    float streaks = smoothstep(0.28, 0.86, s1 * 0.6 + s2 * 0.4);

    float halfH = max(uHalfExtents.y, 0.001);
    float normY = (vLocalPos.y + halfH) / (2.0 * halfH);
    float topFoam = smoothstep(0.84, 1.0, normY);
    float bottomFoam = smoothstep(0.22, 0.0, normY);
    float edgeFoam = max(topFoam, bottomFoam);

    vec3 baseWater = mix(uDeepColor, uShallowColor, 0.55 + streaks * 0.35);
    vec3 foamColor = mix(vec3(0.92, 0.98, 1.0), uSunColor, 0.12);
    finalColor = mix(baseWater, foamColor, clamp(streaks * 0.58 + edgeFoam * 0.85, 0.0, 1.0));
    finalColor += uSunColor * 0.08 * uSunIntensity;
    finalAlpha = clamp(uBaseOpacity + streaks * 0.14 + edgeFoam * 0.18, 0.35, 0.96);
  } else {
    float distFade = 1.0 / (1.0 + viewDist * 0.014);
    vec2 g = waveGrad(vWorldPos.xz, uTime, uFlowDir, distFade) * uWaveScale;

    float rippleFoam = 0.0;
    if (uHasPlayer > 0.5 && abs(uPlayerPos.y - vWorldPos.y) < 2.4) {
      vec2 rel = vWorldPos.xz - uPlayerPos.xz;
      float r = length(rel);
      if (r < 6.5) {
        float speedBoost = clamp(0.45 + uPlayerSpeed * 0.18, 0.45, 1.75);
        float env = exp(-r * 0.65) * smoothstep(6.5, 0.6, r);
        float phase = r * 6.5 - uTime * 5.2;
        float deriv = cos(phase) * 6.5 * env;
        vec2 dir = rel / max(r, 0.001);
        g += dir * deriv * 0.065 * speedBoost;

        float ring = smoothstep(0.45, 0.95, sin(phase)) * exp(-r * 1.15);
        float innerRing = smoothstep(1.35, 0.18, r);
        rippleFoam = clamp((ring * 0.65 + innerRing * 0.55) * speedBoost * 0.6, 0.0, 0.85);
      }
    }

    vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
    float NdotV = max(dot(N, V), 0.0);
    float fresnel = clamp((0.06 + 0.94 * pow(1.0 - NdotV, 4.0)) * uFresnelScale, 0.0, 1.0);

    vec3 L = normalize(uSunDir);
    vec3 R = reflect(-V, N);
    float skyGrad = clamp(R.y * 1.15 + 0.12, 0.0, 1.0);
    vec3 skyReflect = mix(uSkyHorizon, uSkyZenith, pow(skyGrad, 0.72));

    // 水中コースティクス & サブサーフェス散乱
    float caustics = causticsPattern(vWorldPos.xz - uFlowDir * uTime * 0.65, uTime);
    float crest = clamp(vWaveElevation * 5.5 + length(g) * 0.85, 0.0, 1.0);
    vec3 waterBody = mix(uDeepColor, uShallowColor, clamp(0.28 + crest * 0.42 + (1.0 - fresnel) * 0.25, 0.0, 1.0));
    waterBody += uShallowColor * caustics * (1.0 - fresnel) * 0.26 * distFade;

    float sss = pow(clamp(dot(V, -L + N * 0.5), 0.0, 1.0), 3.0) * crest;
    waterBody += vec3(0.08, 0.42, 0.46) * sss * uSunIntensity * 0.5;

    // 太陽・月のスペキュラ（鋭い輝き + 柔らかな光沢）
    vec3 H = normalize(L + V);
    float specSharp = pow(max(dot(N, H), 0.0), 220.0);
    float specBroad = pow(max(dot(N, H), 0.0), 22.0);
    vec3 sunSpec = uSunColor * (specSharp * 2.4 + specBroad * 0.28) * uSunIntensity;

    // 岸辺・外縁フォーム（有限の湖・池・川）
    float edgeDist;
    if (uIsRound > 0.5) {
      vec2 ell = vLocalPos.xz / max(uHalfExtents.xz, vec2(0.001));
      edgeDist = (1.0 - length(ell)) * min(uHalfExtents.x, uHalfExtents.z);
    } else {
      vec2 dEdge = uHalfExtents.xz - abs(vLocalPos.xz);
      edgeDist = min(dEdge.x, dEdge.y);
    }
    float shoreNoise = valueNoise(vWorldPos.xz * 0.85 + vec2(uTime * 0.18, -uTime * 0.14));
    float shoreFoam = (1.0 - smoothstep(0.0, 1.25 + shoreNoise * 0.9, edgeDist))
                    * smoothstep(0.25, 0.82, sin(edgeDist * 4.2 - uTime * 2.2) * 0.5 + 0.5 + (1.0 - smoothstep(0.0, 0.45, edgeDist)));
    float crestFoam = smoothstep(0.72, 1.05, crest + (valueNoise(vWorldPos.xz * 1.4 - uFlowDir * uTime) - 0.5) * 0.35) * 0.45;
    float totalFoam = clamp(max(shoreFoam * 0.62, max(crestFoam, rippleFoam)), 0.0, 0.88);

    vec3 foamColor = mix(vec3(0.90, 0.97, 1.0), uSkyHorizon, 0.22);
    vec3 baseLit = mix(waterBody, skyReflect, clamp(fresnel * 0.88, 0.0, 0.92));
    finalColor = mix(baseLit, foamColor, totalFoam) + sunSpec * (1.0 - totalFoam * 0.45);

    // 側面（厚み部分）はやや落ち着いた深い色にして板の切れ目を馴染ませる
    float topMask = smoothstep(0.4, 0.75, abs(vBaseNormal.y));
    float sideFade = mix(0.85, 1.0, topMask);
    finalColor *= sideFade;

    float dynAlpha = mix(uBaseOpacity * 0.58, 0.95, clamp(fresnel * 1.05, 0.0, 1.0));
    finalAlpha = clamp(dynAlpha + totalFoam * 0.28, 0.28, 0.96);

    // 教育用シェーダー・レイヤー分解ビュー (1..4)
    if (uDebugLayer > 0.5 && uDebugLayer < 1.5) {
      finalColor = uShallowColor * 0.9;
      finalAlpha = 0.95;
    } else if (uDebugLayer >= 1.5 && uDebugLayer < 2.5) {
      float ndl = max(dot(N, L), 0.0);
      finalColor = uShallowColor * (0.25 + ndl * 0.75) + sunSpec * 0.6;
      finalAlpha = 0.96;
    } else if (uDebugLayer >= 2.5 && uDebugLayer < 3.5) {
      finalColor = N * 0.5 + 0.5;
      finalAlpha = 0.98;
    } else if (uDebugLayer >= 3.5) {
      finalColor = skyReflect * fresnel;
      finalAlpha = 0.96;
    }
  }

  if (uFogEnabled > 0.5) {
    float fogFactor = smoothstep(uFogNear, max(uFogNear + 0.001, uFogFar), viewDist);
    finalColor = mix(finalColor, uFogColor, clamp(fogFactor, 0.0, 1.0));
  }

  gl_FragColor = vec4(finalColor, finalAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function clampInt(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function isWaterEntity(entity: Entity): boolean {
  if (entity.tag.trim().toLowerCase() !== 'water') return false;
  const r = entity.renderable;
  if (r.type !== 'box3d' && r.type !== 'cylinder3d' && r.type !== 'sphere3d') {
    return false;
  }
  if (r.blockPreset || r.textureUrl) return false;
  return true;
}

export function getWaterSkyColors(
  skyPreset: SkyPreset,
  fallbackBg: string
): { skyZenith: string; skyHorizon: string; sunColor: string } {
  if (skyPreset === 'morning') {
    return { skyZenith: '#38bdf8', skyHorizon: '#fde68a', sunColor: '#fde68a' };
  }
  if (skyPreset === 'day') {
    return { skyZenith: '#1d4ed8', skyHorizon: '#dbeafe', sunColor: '#ffffff' };
  }
  if (skyPreset === 'sunset') {
    return { skyZenith: '#3b0764', skyHorizon: '#fb923c', sunColor: '#fdba74' };
  }
  if (skyPreset === 'night') {
    return { skyZenith: '#020617', skyHorizon: '#1e293b', sunColor: '#93c5fd' };
  }
  return { skyZenith: fallbackBg, skyHorizon: '#60a5fa', sunColor: '#ffffff' };
}

function deriveWaterColors(baseColor: string): { shallow: THREE.Color; deep: THREE.Color } {
  _tmpColor.set(baseColor);
  _tmpColor.getHSL(_hsl);
  _shallowColor.setHSL(
    _hsl.h,
    Math.min(1, _hsl.s * 0.92 + 0.05),
    Math.min(0.76, _hsl.l + 0.14)
  );
  _deepColor.setHSL(
    (_hsl.h + 0.02) % 1,
    Math.min(1, _hsl.s * 1.05),
    Math.max(0.11, _hsl.l * 0.42)
  );
  return { shallow: _shallowColor, deep: _deepColor };
}

export function buildRealisticWaterRig(entity: Entity): WaterRig {
  const { width, height, depth } = entity.transform;
  const safeW = Math.max(0.1, width);
  const safeH = Math.max(0.05, height);
  const safeD = Math.max(0.1, depth);

  const isWaterfall = safeH > safeD * 2.5 && safeH >= 2.5;
  const isRound = entity.renderable.type === 'cylinder3d' || entity.renderable.type === 'sphere3d';

  const flowDir = new THREE.Vector2(0.35, 0.22);
  if (!isWaterfall) {
    if (safeD > safeW * 2.2) {
      flowDir.set(0, 1.35);
    } else if (safeW > safeD * 2.2) {
      flowDir.set(1.35, 0);
    }
  }

  let geometry: THREE.BufferGeometry;
  if (entity.renderable.type === 'cylinder3d') {
    geometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 48, 1);
    geometry.scale(safeW, safeH, safeD);
  } else if (entity.renderable.type === 'sphere3d') {
    geometry = new THREE.SphereGeometry(0.5, 32, 24);
    geometry.scale(safeW, safeH, safeD);
  } else {
    const segX = clampInt(safeW / 2.4, 12, 80);
    const segZ = clampInt(safeD / 2.4, 12, 80);
    const segY = isWaterfall ? clampInt(safeH / 1.5, 8, 24) : 1;
    geometry = new THREE.BoxGeometry(safeW, safeH, safeD, segX, segY, segZ);
  }

  const { shallow, deep } = deriveWaterColors(entity.renderable.color || '#0ea5e9');
  const material = new THREE.ShaderMaterial({
    vertexShader: WATER_VERTEX_SHADER,
    fragmentShader: WATER_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uIsWaterfall: { value: isWaterfall ? 1.0 : 0.0 },
      uWaveAmp: { value: Math.min(safeH * 0.28, 0.14) },
      uWaveScale: { value: 1.0 },
      uFresnelScale: { value: 1.0 },
      uDebugLayer: { value: 0.0 },
      uFlowDir: { value: flowDir },
      uIsRound: { value: isRound ? 1.0 : 0.0 },
      uHalfExtents: { value: new THREE.Vector3(safeW * 0.5, safeH * 0.5, safeD * 0.5) },
      uBaseOpacity: { value: entity.renderable.opacity ?? 0.82 },
      uShallowColor: { value: shallow.clone() },
      uDeepColor: { value: deep.clone() },
      uSkyZenith: { value: new THREE.Color('#1d4ed8') },
      uSkyHorizon: { value: new THREE.Color('#dbeafe') },
      uSunDir: { value: new THREE.Vector3(12, 22, 14).normalize() },
      uSunColor: { value: new THREE.Color('#ffffff') },
      uSunIntensity: { value: 1.6 },
      uFogEnabled: { value: 0.0 },
      uFogColor: { value: new THREE.Color('#101624') },
      uFogNear: { value: 18 },
      uFogFar: { value: 65 },
      uPlayerPos: { value: new THREE.Vector3() },
      uPlayerSpeed: { value: 0 },
      uHasPlayer: { value: 0.0 },
    },
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData.entityId = entity.id;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 2;

  return { mesh, material, isWaterfall };
}

export function updateWaterUniforms(
  rig: WaterRig,
  time: number,
  env: WaterEnvironmentState,
  baseColor: string,
  opacity: number
): void {
  const u = rig.material.uniforms;
  u.uTime.value = time;
  u.uBaseOpacity.value = opacity;
  const lab = env.shaderLab;
  u.uDebugLayer.value = lab?.debugLayer ?? 0;
  u.uWaveScale.value = lab?.waveScale ?? 1.0;
  u.uFresnelScale.value = lab?.fresnelScale ?? 1.0;
  u.uWaveAmp.value = Math.min(0.28, 0.14 * (lab?.waveScale ?? 1.0));

  const { shallow, deep } = deriveWaterColors(baseColor || '#0ea5e9');
  (u.uShallowColor.value as THREE.Color).copy(shallow);
  (u.uDeepColor.value as THREE.Color).copy(deep);

  const sky = getWaterSkyColors(env.skyPreset, env.backgroundColor);
  (u.uSkyZenith.value as THREE.Color).set(sky.skyZenith);
  (u.uSkyHorizon.value as THREE.Color).set(sky.skyHorizon);
  (u.uSunColor.value as THREE.Color).set(env.sunColor || sky.sunColor);
  (u.uSunDir.value as THREE.Vector3).copy(env.sunDir);
  u.uSunIntensity.value = env.sunIntensity;

  u.uFogEnabled.value = env.fogEnabled ? 1.0 : 0.0;
  (u.uFogColor.value as THREE.Color).set(env.fogColor);
  u.uFogNear.value = env.fogNear;
  u.uFogFar.value = env.fogFar;

  (u.uPlayerPos.value as THREE.Vector3).copy(env.playerPos);
  u.uPlayerSpeed.value = env.playerSpeed;
  u.uHasPlayer.value = env.hasPlayer ? 1.0 : 0.0;
}

export function disposeWaterRig(rig: WaterRig): void {
  rig.mesh.geometry.dispose();
  rig.material.dispose();
}
