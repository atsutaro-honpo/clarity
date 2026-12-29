import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import type { SkyPreset } from '../core/Scene';

export interface CinematicPostState {
  cameraNear: number;
  cameraFar: number;
  isPerspective: boolean;
  sunScreenX: number;
  sunScreenY: number;
  sunVisibility: number;
  skyPreset: SkyPreset;
  resolutionX: number;
  resolutionY: number;
}

const CINEMATIC_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const CINEMATIC_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform float uHasDepth;
uniform vec2 uResolution;
uniform float uCameraNear;
uniform float uCameraFar;
uniform float uIsPerspective;
uniform float uAoStrength;
uniform float uAoRadius;
uniform vec2 uSunScreenPos;
uniform float uSunVisibility;
uniform vec3 uSunShaftColor;
uniform vec3 uHazeColor;
uniform float uHazeStrength;
uniform vec3 uShadowTint;
uniform vec3 uHighlightTint;
uniform float uSharpen;
uniform float uContrast;
uniform float uVibrance;
uniform float uVignette;

varying vec2 vUv;

float linearizeDepth(float rawDepth) {
  if (uIsPerspective < 0.5) {
    return mix(uCameraNear, uCameraFar, rawDepth);
  }
  float z = rawDepth * 2.0 - 1.0;
  return (2.0 * uCameraNear * uCameraFar) /
    max(0.0001, (uCameraFar + uCameraNear - z * (uCameraFar - uCameraNear)));
}

// 8-tap Golden-Angle Spiral Screen-Space Ambient Occlusion (interleaved noise preserves smoothness)
float computeSSAO(vec2 uv, float centerRawDepth, float centerLinZ) {
  if (uHasDepth < 0.5 || uAoStrength <= 0.001 || centerRawDepth >= 0.9996) {
    return 1.0;
  }
  // Fade AO smoothly at far distances to keep distant horizons clean
  float distFade = 1.0 - smoothstep(42.0, 140.0, centerLinZ);
  if (distFade <= 0.001) {
    return 1.0;
  }

  vec2 texel = 1.0 / max(uResolution, vec2(1.0));
  float screenRadius = clamp((uAoRadius * 9.0) / max(centerLinZ, 1.8), 2.5, 24.0);
  float bias = max(0.025, centerLinZ * 0.0085);
  float rangeWorld = max(0.65, uAoRadius * 1.45);

  // Interleaved gradient noise per pixel to eliminate banding
  float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float baseAngle = noise * 6.2831853;

  float occlusion = 0.0;
  const int SAMPLES = 8;
  const float GOLDEN_ANGLE = 2.39996323;

  for (int i = 0; i < SAMPLES; i++) {
    float fi = (float(i) + 0.5) / float(SAMPLES);
    float r = sqrt(fi) * screenRadius;
    float a = baseAngle + float(i) * GOLDEN_ANGLE;
    vec2 offset = vec2(cos(a), sin(a)) * r * texel;
    vec2 sampleUv = clamp(uv + offset, vec2(0.002), vec2(0.998));

    float sampleRaw = texture2D(tDepth, sampleUv).r;
    if (sampleRaw >= 0.9996) continue;

    float sampleLinZ = linearizeDepth(sampleRaw);
    float delta = centerLinZ - sampleLinZ;

    // Range-checked occlusion avoids dark halos around foreground silhouettes
    float rangeCheck = smoothstep(0.0, 1.0, rangeWorld / max(abs(delta), 0.001));
    float hit = step(bias, delta) * (1.0 - smoothstep(rangeWorld * 0.85, rangeWorld * 2.2, delta));
    occlusion += hit * rangeCheck;
  }

  occlusion /= float(SAMPLES);
  return 1.0 - clamp(occlusion * uAoStrength * distFade, 0.0, 0.62);
}

void main() {
  vec4 baseSample = texture2D(tDiffuse, vUv);
  vec3 col = baseSample.rgb;
  vec2 texel = 1.0 / max(uResolution, vec2(1.0));

  // 1. Subtle micro-sharpening (makes PBR normal maps & stone/foliage detail crisp)
  if (uSharpen > 0.001) {
    vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb;
    vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb;
    vec3 e = texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb;
    vec3 w = texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb;
    vec3 blur = (n + s + e + w) * 0.25;
    vec3 detail = clamp(col - blur, vec3(-0.18), vec3(0.18));
    col = max(vec3(0.0), col + detail * uSharpen);
  }

  // 2. Depth-aware Screen-Space Ambient Occlusion & Atmospheric Aerial Perspective
  float rawDepth = uHasDepth > 0.5 ? texture2D(tDepth, vUv).r : 1.0;
  float linZ = uHasDepth > 0.5 ? linearizeDepth(rawDepth) : uCameraFar;

  float ao = computeSSAO(vUv, rawDepth, linZ);
  // Tinted AO (slightly cool shadows rather than muddy gray)
  vec3 aoTint = mix(uShadowTint * 0.55 + vec3(0.45), vec3(1.0), ao);
  col *= aoTint;

  // 3. Atmospheric Aerial Haze & Volumetric Sun-Shaft Glow (Screen-Space Mie Scattering)
  if (uHasDepth > 0.5 && rawDepth < 0.9996 && uHazeStrength > 0.001) {
    float hazeFactor = smoothstep(32.0, 210.0, linZ) * uHazeStrength;
    // Slightly warmer haze toward the sun direction
    vec2 aspectVec = vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
    float sunDist = length((vUv - uSunScreenPos) * aspectVec);
    float mieScatter = exp(-sunDist * 2.6) * uSunVisibility;
    vec3 aerialColor = mix(uHazeColor, uSunShaftColor, clamp(mieScatter * 0.65, 0.0, 0.72));
    col = mix(col, aerialColor, clamp(hazeFactor, 0.0, 0.42));
  }

  if (uSunVisibility > 0.01) {
    vec2 aspectVec = vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
    float sunDist = length((vUv - uSunScreenPos) * aspectVec);
    // Volumetric sun shafts peek around sky & far silhouettes
    float skyOrFarMask = uHasDepth > 0.5
      ? mix(smoothstep(24.0, 110.0, linZ), 1.0, step(0.9994, rawDepth))
      : 0.35;
    float shaft = exp(-sunDist * 3.8) * 0.075 * uSunVisibility * skyOrFarMask;
    col += uSunShaftColor * shaft;
  }

  // 4. Filmic Console Color Grading (Split-Toning, Vibrance, Micro-Contrast)
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float shadowWeight = 1.0 - smoothstep(0.05, 0.45, luma);
  float highlightWeight = smoothstep(0.55, 1.25, luma);
  col = mix(col, col * uShadowTint, shadowWeight * 0.16);
  col = mix(col, col * uHighlightTint, highlightWeight * 0.06);

  // Vibrance (lifts subtle natural tones without blowing out already-vivid hues)
  float maxC = max(col.r, max(col.g, col.b));
  float minC = min(col.r, min(col.g, col.b));
  float sat = maxC - minC;
  float vibranceBoost = (uVibrance - 1.0) * (1.0 - clamp(sat, 0.0, 1.0));
  col = mix(vec3(luma), col, 1.0 + vibranceBoost);

  // Gentle filmic S-curve contrast around mid-gray (keeps overall brightness neutral)
  col = max(vec3(0.0), (col - 0.18) * uContrast + 0.18);

  // 5. Subtle Cinematic Lens Vignette
  vec2 centered = vUv * 2.0 - 1.0;
  float vig = 1.0 - dot(centered, centered) * uVignette;
  col *= clamp(vig, 0.74, 1.0);

  gl_FragColor = vec4(max(col, vec3(0.0)), baseSample.a);
}
`;

interface SkyGradePalette {
  sunShaftColor: string;
  hazeColor: string;
  hazeStrength: number;
  shadowTint: string;
  highlightTint: string;
}

const SKY_GRADE_PALETTES: Record<SkyPreset, SkyGradePalette> = {
  day: {
    sunShaftColor: '#fde68a',
    hazeColor: '#7dd3fc',
    hazeStrength: 0.14,
    shadowTint: '#8eb4d9',
    highlightTint: '#fff5e0',
  },
  morning: {
    sunShaftColor: '#fcd34d',
    hazeColor: '#fdba74',
    hazeStrength: 0.18,
    shadowTint: '#9fb8d8',
    highlightTint: '#ffedd5',
  },
  sunset: {
    sunShaftColor: '#fb923c',
    hazeColor: '#ea8c55',
    hazeStrength: 0.22,
    shadowTint: '#8b7cb8',
    highlightTint: '#fed7aa',
  },
  night: {
    sunShaftColor: '#93c5fd',
    hazeColor: '#1e293b',
    hazeStrength: 0.18,
    shadowTint: '#7a95c7',
    highlightTint: '#dbeafe',
  },
  none: {
    sunShaftColor: '#fde68a',
    hazeColor: '#64748b',
    hazeStrength: 0.08,
    shadowTint: '#94a8c4',
    highlightTint: '#f8fafc',
  },
};

export function createCinematicPostPass(width: number, height: number): ShaderPass {
  const pass = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      tDepth: { value: null },
      uHasDepth: { value: 0.0 },
      uResolution: { value: new THREE.Vector2(Math.max(1, width), Math.max(1, height)) },
      uCameraNear: { value: 0.1 },
      uCameraFar: { value: 900.0 },
      uIsPerspective: { value: 1.0 },
      uAoStrength: { value: 0.6 },
      uAoRadius: { value: 1.15 },
      uSunScreenPos: { value: new THREE.Vector2(0.75, 0.8) },
      uSunVisibility: { value: 0.0 },
      uSunShaftColor: { value: new THREE.Color('#fde68a') },
      uHazeColor: { value: new THREE.Color('#7dd3fc') },
      uHazeStrength: { value: 0.14 },
      uShadowTint: { value: new THREE.Color('#8eb4d9') },
      uHighlightTint: { value: new THREE.Color('#fff5e0') },
      uSharpen: { value: 0.14 },
      uContrast: { value: 1.02 },
      uVibrance: { value: 1.08 },
      uVignette: { value: 0.12 },
    },
    vertexShader: CINEMATIC_VERTEX_SHADER,
    fragmentShader: CINEMATIC_FRAGMENT_SHADER,
  });
  return pass;
}

export function updateCinematicPostPass(
  pass: ShaderPass | null,
  depthTexture: THREE.DepthTexture | null,
  state: CinematicPostState
): void {
  if (!pass) return;
  const u = pass.uniforms;
  u.tDepth.value = depthTexture;
  u.uHasDepth.value = depthTexture ? 1.0 : 0.0;
  (u.uResolution.value as THREE.Vector2).set(
    Math.max(1, state.resolutionX),
    Math.max(1, state.resolutionY)
  );
  u.uCameraNear.value = state.cameraNear;
  u.uCameraFar.value = state.cameraFar;
  u.uIsPerspective.value = state.isPerspective ? 1.0 : 0.0;
  (u.uSunScreenPos.value as THREE.Vector2).set(state.sunScreenX, state.sunScreenY);
  u.uSunVisibility.value = state.sunVisibility;

  const pal = SKY_GRADE_PALETTES[state.skyPreset] ?? SKY_GRADE_PALETTES.none;
  (u.uSunShaftColor.value as THREE.Color).set(pal.sunShaftColor);
  (u.uHazeColor.value as THREE.Color).set(pal.hazeColor);
  u.uHazeStrength.value = pal.hazeStrength;
  (u.uShadowTint.value as THREE.Color).set(pal.shadowTint);
  (u.uHighlightTint.value as THREE.Color).set(pal.highlightTint);
}
