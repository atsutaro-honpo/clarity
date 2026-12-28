import * as THREE from 'three';
import type { SkyPreset } from '../core/Scene';

const MOTE_COUNT = 220;
const VOLUME_SIZE = 44;
const VOLUME_HEIGHT = 18;

const MOTES_VERTEX_SHADER = /* glsl */ `
attribute vec3 aSeed;
uniform float uTime;
uniform vec3 uAnchor;
uniform float uPointScale;
varying float vAlpha;
varying float vWarmth;

void main() {
  // Wrap motes continuously in a local box centered on the camera/target anchor (zero CPU cost)
  vec3 halfBox = vec3(${(VOLUME_SIZE * 0.5).toFixed(1)}, ${(VOLUME_HEIGHT * 0.5).toFixed(1)}, ${(VOLUME_SIZE * 0.5).toFixed(1)});
  vec3 boxSize = halfBox * 2.0;

  vec3 drift = vec3(
    sin(uTime * (0.28 + aSeed.x * 0.35) + aSeed.y * 6.2831) * 1.4 + uTime * 0.32,
    cos(uTime * (0.22 + aSeed.y * 0.3) + aSeed.z * 6.2831) * 0.9 + uTime * (0.14 + aSeed.z * 0.12),
    cos(uTime * (0.25 + aSeed.z * 0.32) + aSeed.x * 6.2831) * 1.4
  );

  vec3 rel = mod(position + drift - uAnchor + halfBox, boxSize) - halfBox;
  vec3 worldPos = uAnchor + rel;

  // Fade gently near volume borders so motes never pop in/out
  vec3 edgeDist = 1.0 - abs(rel) / halfBox;
  float borderFade = smoothstep(0.0, 0.22, min(edgeDist.x, min(edgeDist.y, edgeDist.z)));
  float pulse = 0.55 + 0.45 * sin(uTime * (1.3 + aSeed.z * 2.1) + aSeed.x * 12.56);
  vAlpha = borderFade * pulse;
  vWarmth = aSeed.y;

  vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
  gl_Position = projectionMatrix * mvPos;
  float dist = max(1.5, -mvPos.z);
  gl_PointSize = clamp((16.0 + aSeed.x * 18.0) * uPointScale / dist, 1.5, 9.0);
}
`;

const MOTES_FRAGMENT_SHADER = /* glsl */ `
precision mediump float;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uOpacity;
varying float vAlpha;
varying float vWarmth;

void main() {
  vec2 c = gl_PointCoord - vec2(0.5);
  float r = length(c) * 2.0;
  if (r > 1.0) discard;

  // Soft glowing core + gentle halo
  float glow = pow(1.0 - r, 2.2);
  vec3 col = mix(uColorA, uColorB, vWarmth);
  gl_FragColor = vec4(col, glow * vAlpha * uOpacity);
}
`;

const MOTE_PALETTES: Record<SkyPreset, { a: string; b: string; opacity: number }> = {
  day: { a: '#fef9c3', b: '#bae6fd', opacity: 0.48 },
  morning: { a: '#fde68a', b: '#fed7aa', opacity: 0.56 },
  sunset: { a: '#fdba74', b: '#f97316', opacity: 0.62 },
  night: { a: '#93c5fd', b: '#a7f3d0', opacity: 0.72 },
  none: { a: '#e2e8f0', b: '#bae6fd', opacity: 0.34 },
};

/**
 * 1 ドローコール・GPU 頂点シェーダー完結の大気浮遊パーティクル（木漏れ日の光粒・夕陽の塵・夜の蛍）。
 * PS4 / Switch 2 リメイク風の「空気の層」を CPU 負荷ほぼゼロで追加する。
 */
export class AtmosphericMotes {
  readonly points: THREE.Points;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;

  constructor() {
    this.geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(MOTE_COUNT * 3);
    const seeds = new Float32Array(MOTE_COUNT * 3);

    let s = 424242;
    const rand = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };

    for (let i = 0; i < MOTE_COUNT; i++) {
      positions[i * 3] = (rand() - 0.5) * VOLUME_SIZE;
      positions[i * 3 + 1] = (rand() - 0.5) * VOLUME_HEIGHT;
      positions[i * 3 + 2] = (rand() - 0.5) * VOLUME_SIZE;

      seeds[i * 3] = rand();
      seeds[i * 3 + 1] = rand();
      seeds[i * 3 + 2] = rand();
    }

    this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

    this.material = new THREE.ShaderMaterial({
      vertexShader: MOTES_VERTEX_SHADER,
      fragmentShader: MOTES_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uAnchor: { value: new THREE.Vector3() },
        uPointScale: { value: 1.0 },
        uColorA: { value: new THREE.Color('#fef9c3') },
        uColorB: { value: new THREE.Color('#bae6fd') },
        uOpacity: { value: 0.48 },
      },
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
    this.points.name = '__atmospheric_motes__';
  }

  update(
    time: number,
    anchor: THREE.Vector3,
    skyPreset: SkyPreset,
    pixelRatio: number,
    visible: boolean
  ): void {
    this.points.visible = visible;
    if (!visible) return;

    const u = this.material.uniforms;
    u.uTime.value = time;
    (u.uAnchor.value as THREE.Vector3).set(anchor.x, Math.max(2, anchor.y + 3), anchor.z);
    u.uPointScale.value = Math.min(2, Math.max(1, pixelRatio));

    const pal = MOTE_PALETTES[skyPreset] ?? MOTE_PALETTES.none;
    (u.uColorA.value as THREE.Color).set(pal.a);
    (u.uColorB.value as THREE.Color).set(pal.b);
    u.uOpacity.value = pal.opacity;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
