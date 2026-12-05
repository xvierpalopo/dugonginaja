'use client';

import { memo, useEffect, useRef, useState } from 'react';

export interface InteractiveParticleFieldProps {
  className?: string;
  paused?: boolean;
  /**
   * Default true. false fades the canvas out (opacity-0), then marks it `invisible` and pauses the
   * rAF loop. The component stays mounted and the WebGL context is kept alive; going back to true
   * resumes the loop with a reset delta time (lastNow = 0), so the simulation never jumps.
   */
  visible?: boolean;
  theme?: 'light' | 'dark';
}

type ActiveRenderer = 'webgl2' | 'webgl1' | 'canvas2d';

interface AntigravityConfig {
  theme: 'light' | 'dark';
  density: number;
  reducedMotionMaxDensity: number;
  poissonDomainSize: number;
  poissonMinDistRange: [number, number];
  poissonMaxDistRange: [number, number];
  poissonTries: number;
  simTextureSize: number;

  ringBaseRadius: number;
  ringBreathAmp1: number;
  ringBreathFreq1: number;
  ringBreathAmp2: number;
  ringBreathFreq2: number;
  ringWidth: number;
  ringWidth2: number;
  ringDisplacement: number;
  cursorWorldToLocal: number;
  wanderXFreq: number;
  wanderXOffset: number;
  wanderYFreq: number;
  wanderYOffset: number;
  wanderIdleAmpX: number;
  wanderIdleAmpY: number;
  wanderHoverAmp: number;
  noiseMidFreq: number;
  noiseMidSpeed: number;
  noiseMidAmp: number;
  noiseCloseFreq: number;
  noiseCloseSpeed: number;
  noiseCloseAmp: number;
  waveFreq: number;
  waveSpeedX: number;
  waveSpeedY: number;
  waveAmp: number;

  posDecay: number;
  posBlend: number;
  scaleEase: number;
  velDecay: number;
  velGain: number;
  ringFollowHover: number;
  ringFollowIdle: number;

  clickShockwaveEnabled: boolean;
  clickShockwaveStrength: number;
  clickShockwaveSpeed: number;
  clickShockwaveWidth: number;

  color1: string;
  color2: string;
  color3: string;
  colorMidStop: number;
  colorProgressMax: number;
  alpha: number;
  dashHalfLength: number;
  dashHalfThickness: number;
  dashCornerRadius: number;
  particlesScale: number;
  pointSizeMultiplier: number;
  referenceWidth: number;
  maxDpr: number;
  cameraFovDeg: number;
  cameraZ: number;
  meshScale: number;
  maxDeltaTime: number;
  timeScale: number;
}

const MOBILE_PARTICLE_COUNT = 40;

const BASE_CONFIG: Omit<
  AntigravityConfig,
  'theme' | 'density' | 'particlesScale' | 'ringWidth' | 'ringWidth2' | 'ringDisplacement' | 'color1' | 'color2' | 'color3'
> = {
  reducedMotionMaxDensity: 110,
  poissonDomainSize: 500,
  poissonMinDistRange: [10, 2],
  poissonMaxDistRange: [11, 3],
  poissonTries: 20,
  simTextureSize: 256,

  ringBaseRadius: 0.175,
  ringBreathAmp1: 0.03,
  ringBreathFreq1: 1.0,
  ringBreathAmp2: 0.02,
  ringBreathFreq2: 3.0,
  cursorWorldToLocal: 0.175,
  wanderXFreq: 0.66,
  wanderXOffset: 94.234,
  wanderYFreq: 0.75,
  wanderYOffset: 21.028,
  wanderIdleAmpX: 0.2,
  wanderIdleAmpY: 0.1,
  wanderHoverAmp: 0.1,

  noiseMidFreq: 4.0,
  noiseMidSpeed: 0.35,
  noiseMidAmp: 0.03,
  noiseCloseFreq: 20.0,
  noiseCloseSpeed: 0.5,
  noiseCloseAmp: 0.005,
  waveFreq: 20.0,
  waveSpeedX: 4.0,
  waveSpeedY: 3.0,
  waveAmp: 0.02,

  posDecay: 0.8,
  posBlend: 0.25,
  scaleEase: 0.2,
  velDecay: 0.5,
  velGain: 0.25,
  ringFollowHover: 0.02,
  ringFollowIdle: 0.01,

  clickShockwaveEnabled: true,
  clickShockwaveStrength: 0.45,
  clickShockwaveSpeed: 0.85,
  clickShockwaveWidth: 0.09,

  colorMidStop: 0.8,
  colorProgressMax: 0.75,
  alpha: 1.0,
  dashHalfLength: 0.5,
  dashHalfThickness: 0.2,
  dashCornerRadius: 0.25,
  pointSizeMultiplier: 7.0,
  referenceWidth: 2000,
  maxDpr: 2,
  cameraFovDeg: 40,
  cameraZ: 3.1,
  meshScale: 5.0,
  maxDeltaTime: 0.033,
  timeScale: 1.0,
};

function buildThemeConfig(theme: 'light' | 'dark'): AntigravityConfig {
  if (theme === 'dark') {
    return {
      ...BASE_CONFIG,
      theme: 'dark',
      density: 220,
      particlesScale: 0.65,
      ringWidth: 0.15,
      ringWidth2: 0.05,
      ringDisplacement: 0.23,
      color1: '#7189FF',
      color2: '#38BDF8',
      color3: '#FBBF24',
    };
  }
  return {
    ...BASE_CONFIG,
    theme: 'light',
    density: 230,
    particlesScale: 0.59,
    ringWidth: 0.006,
    ringWidth2: 0.107,
    ringDisplacement: 0.62,
    color1: '#2C64ED',
    color2: '#F84242',
    color3: '#FFCF03',
  };
}

function mapRange(
  value: number,
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number
): number {
  return ((value - inMin) * (outMax - outMin)) / (inMax - inMin) + outMin;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const denom = edge1 - edge0;
  if (denom === 0) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / denom, 0, 1);
  return t * t * (3 - 2 * t);
}

function srgbChannelToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearChannelToSrgb(c: number): number {
  const clamped = clamp(c, 0, 1);
  return clamped <= 0.0031308
    ? clamped * 12.92
    : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
}

function hexToLinearRgb(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  const full =
    clean.length === 3
      ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
      : clean.padEnd(6, '0').slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return [0.17, 0.39, 0.93];
  return [
    srgbChannelToLinear(((num >> 16) & 255) / 255),
    srgbChannelToLinear(((num >> 8) & 255) / 255),
    srgbChannelToLinear((num & 255) / 255),
  ];
}

/** 1D Hermite value noise driving autonomous idle and hover halo drift. */
class Simple1DNoise {
  private readonly maxVertices = 256;
  private readonly mask = 255;
  private readonly table: Float32Array;

  constructor() {
    this.table = new Float32Array(this.maxVertices);
    for (let i = 0; i < this.maxVertices; i++) {
      this.table[i] = Math.random();
    }
  }

  getVal(x: number): number {
    const xi = Math.floor(x);
    const t = x - xi;
    const smooth = t * t * (3 - 2 * t);
    const a = ((xi % this.mask) + this.mask) % this.mask;
    const b = (a + 1) % this.mask;
    return this.table[a] * (1 - smooth) + this.table[b] * smooth;
  }
}

/** Bridson 2D Poisson Disk Sampling returning flat normalized [-1, 1] anchor pairs. */
function generatePoissonAnchors(
  domainSize: number,
  minDistance: number,
  maxDistance: number,
  tries: number,
  maxCount: number
): Float32Array {
  const safeMin = Math.max(1.5, minDistance);
  const safeMax = Math.max(safeMin + 0.5, maxDistance);
  const cellSize = safeMin / Math.SQRT2;
  const gridCols = Math.ceil(domainSize / cellSize);
  const gridRows = Math.ceil(domainSize / cellSize);
  const grid = new Int32Array(gridCols * gridRows).fill(-1);

  const xs: number[] = [];
  const ys: number[] = [];
  const active: number[] = [];

  const insertPoint = (px: number, py: number) => {
    const idx = xs.length;
    xs.push(px);
    ys.push(py);
    active.push(idx);
    const gx = Math.floor(px / cellSize);
    const gy = Math.floor(py / cellSize);
    grid[gy * gridCols + gx] = idx;
  };

  const isValid = (px: number, py: number): boolean => {
    if (px < 0 || py < 0 || px >= domainSize || py >= domainSize) return false;
    const gx = Math.floor(px / cellSize);
    const gy = Math.floor(py / cellSize);
    const x0 = Math.max(0, gx - 2);
    const x1 = Math.min(gridCols - 1, gx + 2);
    const y0 = Math.max(0, gy - 2);
    const y1 = Math.min(gridRows - 1, gy + 2);
    const minDistSq = safeMin * safeMin;

    for (let y = y0; y <= y1; y++) {
      const rowOffset = y * gridCols;
      for (let x = x0; x <= x1; x++) {
        const neighborIdx = grid[rowOffset + x];
        if (neighborIdx !== -1) {
          const dx = px - xs[neighborIdx];
          const dy = py - ys[neighborIdx];
          if (dx * dx + dy * dy < minDistSq) return false;
        }
      }
    }
    return true;
  };

  insertPoint(Math.random() * domainSize, Math.random() * domainSize);

  while (active.length > 0 && xs.length < maxCount) {
    const pick = Math.floor(Math.random() * active.length);
    const baseIdx = active[pick];
    const bx = xs[baseIdx];
    const by = ys[baseIdx];
    let placed = false;

    for (let k = 0; k < tries; k++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = safeMin + Math.random() * (safeMax - safeMin);
      const nx = bx + Math.cos(angle) * radius;
      const ny = by + Math.sin(angle) * radius;
      if (isValid(nx, ny)) {
        insertPoint(nx, ny);
        placed = true;
        if (xs.length >= maxCount) break;
      }
    }

    if (!placed) {
      active[pick] = active[active.length - 1];
      active.pop();
    }
  }

  const half = domainSize * 0.5;
  const invHalf = 1 / half;
  const out = new Float32Array(xs.length * 2);
  for (let i = 0; i < xs.length; i++) {
    out[i * 2] = (xs[i] - half) * invHalf;
    out[i * 2 + 1] = (ys[i] - half) * invHalf;
  }

  // Shuffle anchors spatially so prefix slicing evenly halves density across the full viewport
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    if (i !== j) {
      const tx = out[i * 2];
      const ty = out[i * 2 + 1];
      out[i * 2] = out[j * 2];
      out[i * 2 + 1] = out[j * 2 + 1];
      out[j * 2] = tx;
      out[j * 2 + 1] = ty;
    }
  }
  return out;
}

function mod289(x: number): number {
  return x - Math.floor(x * (1 / 289)) * 289;
}

function permuteScalar(x: number): number {
  return mod289((x * 34 + 1) * x);
}

function taylorInvSqrtScalar(r: number): number {
  return 1.79284291400159 - 0.85373472095314 * r;
}

/** Pure JS 3D Simplex Noise matching the GLSL shader for Canvas 2D fallback parity. */
function snoise3D(vx: number, vy: number, vz: number): number {
  const C1 = 1 / 6;
  const C2 = 1 / 3;

  const s = (vx + vy + vz) * C2;
  const ix = Math.floor(vx + s);
  const iy = Math.floor(vy + s);
  const iz = Math.floor(vz + s);

  const t = (ix + iy + iz) * C1;
  const x0 = vx - ix + t;
  const y0 = vy - iy + t;
  const z0 = vz - iz + t;

  const gx = y0 <= x0 ? 1 : 0;
  const gy = z0 <= y0 ? 1 : 0;
  const gz = x0 <= z0 ? 1 : 0;
  const lx = 1 - gx;
  const ly = 1 - gy;
  const lz = 1 - gz;

  const i1x = Math.min(gx, lz);
  const i1y = Math.min(gy, lx);
  const i1z = Math.min(gz, ly);

  const i2x = Math.max(gx, lz);
  const i2y = Math.max(gy, lx);
  const i2z = Math.max(gz, ly);

  const x1 = x0 - i1x + C1;
  const y1 = y0 - i1y + C1;
  const z1 = z0 - i1z + C1;

  const x2 = x0 - i2x + 2 * C1;
  const y2 = y0 - i2y + 2 * C1;
  const z2 = z0 - i2z + 2 * C1;

  const x3 = x0 - 1 + 3 * C1;
  const y3 = y0 - 1 + 3 * C1;
  const z3 = z0 - 1 + 3 * C1;

  const mix = mod289(ix);
  const miy = mod289(iy);
  const miz = mod289(iz);

  const p0i = permuteScalar(permuteScalar(permuteScalar(miz) + miy) + mix);
  const p1i = permuteScalar(
    permuteScalar(permuteScalar(miz + i1z) + miy + i1y) + mix + i1x
  );
  const p2i = permuteScalar(
    permuteScalar(permuteScalar(miz + i2z) + miy + i2y) + mix + i2x
  );
  const p3i = permuteScalar(
    permuteScalar(permuteScalar(miz + 1) + miy + 1) + mix + 1
  );

  const nsx = 2 / 7;
  const nsy = -13 / 14;
  const nsz = 1 / 7;

  const grad = (p: number, dx: number, dy: number, dz: number): number => {
    const j = p - 49 * Math.floor(p * nsz * nsz);
    const gx_ = Math.floor(j * nsz);
    const gy_ = Math.floor(j - 7 * gx_);
    const rx = gx_ * nsx + nsy;
    const ry = gy_ * nsx + nsy;
    const h = 1 - Math.abs(rx) - Math.abs(ry);
    const s0 = Math.floor(rx) * 2 + 1;
    const s1 = Math.floor(ry) * 2 + 1;
    const sh = h < 0 ? -1 : 0;
    const px = rx + s0 * sh;
    const py = ry + s1 * sh;
    const pz = h;
    const norm = taylorInvSqrtScalar(px * px + py * py + pz * pz);
    return (px * dx + py * dy + pz * dz) * norm;
  };

  let m0 = 0.6 - (x0 * x0 + y0 * y0 + z0 * z0);
  let m1 = 0.6 - (x1 * x1 + y1 * y1 + z1 * z1);
  let m2 = 0.6 - (x2 * x2 + y2 * y2 + z2 * z2);
  let m3 = 0.6 - (x3 * x3 + y3 * y3 + z3 * z3);

  let sum = 0;
  if (m0 > 0) {
    m0 *= m0;
    sum += m0 * m0 * grad(p0i, x0, y0, z0);
  }
  if (m1 > 0) {
    m1 *= m1;
    sum += m1 * m1 * grad(p1i, x1, y1, z1);
  }
  if (m2 > 0) {
    m2 *= m2;
    sum += m2 * m2 * grad(p2i, x2, y2, z2);
  }
  if (m3 > 0) {
    m3 *= m3;
    sum += m3 * m3 * grad(p3i, x3, y3, z3);
  }

  return 42 * sum;
}

const GLSL_SIMPLEX_3D = `
vec3 permute(vec3 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
vec4 permute(vec4 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);

  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);

  vec3 x1 = x0 - i1 + 1.0 * C.xxx;
  vec3 x2 = x0 - i2 + 2.0 * C.xxx;
  vec3 x3 = x0 - 1.0 + 3.0 * C.xxx;

  i = mod(i, 289.0);
  vec4 p = permute(permute(permute(
             i.z + vec4(0.0, i1.z, i2.z, 1.0))
           + i.y + vec4(0.0, i1.y, i2.y, 1.0))
           + i.x + vec4(0.0, i1.x, i2.x, 1.0));

  float n_ = 1.0 / 7.0;
  vec3 ns = n_ * D.wyz - D.xzx;

  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);

  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);

  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);

  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));

  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);

  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;

  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
`;

const SIM_VERTEX_SHADER = `
precision highp float;
attribute vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

function createSimFragmentShader(texSize: number): string {
  return `
precision highp float;

uniform sampler2D uPosition;
uniform sampler2D uPosRefs;
uniform vec2 uRingPos;
uniform float uTime;
uniform float uRingRadius;
uniform float uRingWidth;
uniform float uRingWidth2;
uniform float uRingDisplacement;

uniform float uPosDecay;
uniform float uPosBlend;
uniform float uScaleEase;
uniform float uVelDecay;
uniform float uVelGain;

uniform float uNoiseMidFreq;
uniform float uNoiseMidSpeed;
uniform float uNoiseMidAmp;
uniform float uNoiseCloseFreq;
uniform float uNoiseCloseSpeed;
uniform float uNoiseCloseAmp;
uniform float uWaveFreq;
uniform float uWaveSpeedX;
uniform float uWaveSpeedY;
uniform float uWaveAmp;

uniform vec2 uShockPos;
uniform float uShockRadius;
uniform float uShockWidth;
uniform float uShockStrength;

${GLSL_SIMPLEX_3D}

void main() {
  vec2 simTexCoords = gl_FragCoord.xy / vec2(${texSize.toFixed(1)}, ${texSize.toFixed(1)});
  vec4 pFrame = texture2D(uPosition, simTexCoords);

  float scale = pFrame.z;
  float velocity = pFrame.w;
  vec2 refPos = texture2D(uPosRefs, simTexCoords).xy;

  float time = uTime * 0.5;
  vec2 curentPos = refPos;

  vec2 pos = pFrame.xy;
  pos *= uPosDecay;

  float dist = distance(curentPos.xy, uRingPos);
  float noise0 = snoise(vec3(curentPos.xy * 0.2 + vec2(18.4924, 72.9744), time * 0.5));
  float dist1 = distance(curentPos.xy + (noise0 * 0.005), uRingPos);

  float t = smoothstep(uRingRadius - (uRingWidth * 2.0), uRingRadius, dist)
          - smoothstep(uRingRadius, uRingRadius + uRingWidth, dist1);
  float t2 = smoothstep(uRingRadius - (uRingWidth2 * 2.0), uRingRadius, dist)
           - smoothstep(uRingRadius, uRingRadius + uRingWidth2, dist1);
  float t3 = smoothstep(uRingRadius + uRingWidth2, uRingRadius, dist);

  t = pow(max(t, 0.0), 2.0);
  t2 = pow(max(t2, 0.0), 3.0);

  t += t2 * 3.0;
  t += t3 * 0.4;
  t += snoise(vec3(curentPos.xy * 30.0 + vec2(11.4924, 12.9744), time * 0.5)) * t3 * 0.5;

  float nS = snoise(vec3(curentPos.xy * 2.0 + vec2(18.4924, 72.9744), time * 0.5));
  t += pow(max((nS + 1.5) * 0.5, 0.0), 2.0) * 0.6;

  float noise1 = snoise(vec3(curentPos.xy * uNoiseMidFreq + vec2(88.494, 32.4397), time * uNoiseMidSpeed));
  float noise2 = snoise(vec3(curentPos.xy * uNoiseMidFreq + vec2(50.904, 120.947), time * uNoiseMidSpeed));

  float noise3 = snoise(vec3(curentPos.xy * uNoiseCloseFreq + vec2(18.4924, 72.9744), time * uNoiseCloseSpeed));
  float noise4 = snoise(vec3(curentPos.xy * uNoiseCloseFreq + vec2(50.904, 120.947), time * uNoiseCloseSpeed));

  vec2 disp = vec2(noise1, noise2) * uNoiseMidAmp;
  disp += vec2(noise3, noise4) * uNoiseCloseAmp;

  float clampedDist = clamp(dist, 0.0, 1.0);
  disp.x += sin((refPos.x * uWaveFreq) + (time * uWaveSpeedX)) * uWaveAmp * clampedDist;
  disp.y += cos((refPos.y * uWaveFreq) + (time * uWaveSpeedY)) * uWaveAmp * clampedDist;

  pos -= (uRingPos - (curentPos + disp)) * pow(max(t2, 0.0), 0.75) * uRingDisplacement;

  if (uShockStrength > 0.0001) {
    float sDist = distance(curentPos, uShockPos);
    float band = smoothstep(uShockRadius - uShockWidth, uShockRadius, sDist)
               - smoothstep(uShockRadius, uShockRadius + uShockWidth, sDist);
    vec2 dir = normalize(curentPos - uShockPos + vec2(0.0001, 0.0001));
    pos += dir * band * uShockStrength;
    t += band * uShockStrength * 2.2;
  }

  float scaleDiff = t - scale;
  scaleDiff *= uScaleEase;
  scale += scaleDiff;

  vec2 finalPos = curentPos + disp + (pos * uPosBlend);

  velocity *= uVelDecay;
  velocity += scale * uVelGain;

  gl_FragColor = vec4(finalPos, scale, velocity);
}
`;
}

const RENDER_VERTEX_SHADER = `
precision highp float;

attribute vec2 aTexUv;

uniform sampler2D uPosition;
uniform float uParticleScale;
uniform float uPixelRatio;
uniform float uPointSizeMultiplier;
uniform float uProjScaleX;
uniform float uProjScaleY;
uniform float uMaxPointSize;

varying float vVelocity;
varying vec2 vLocalPos;
varying float vScale;

void main() {
  vec4 pos = texture2D(uPosition, aTexUv);
  vVelocity = pos.w;
  vScale = pos.z;
  vLocalPos = pos.xy;

  gl_Position = vec4(pos.x * uProjScaleX, pos.y * uProjScaleY, 0.0, 1.0);

  float pointSize = (vScale * uPointSizeMultiplier) * (uPixelRatio * 0.5) * uParticleScale;
  gl_PointSize = clamp(pointSize, 0.0, uMaxPointSize);
}
`;

const RENDER_FRAGMENT_SHADER = `
precision highp float;

varying vec2 vLocalPos;
varying float vScale;
varying float vVelocity;

uniform vec3 uColor1;
uniform vec3 uColor2;
uniform vec3 uColor3;
uniform float uColorMidStop;
uniform float uColorProgressMax;
uniform vec2 uRingPos;
uniform float uAlpha;
uniform float uTime;
uniform float uColorScheme;
uniform vec2 uDashHalfSize;
uniform float uDashRadius;

${GLSL_SIMPLEX_3D}

float sdRoundBox(in vec2 p, in vec2 b, in vec4 r) {
  r.xy = (p.x > 0.0) ? r.xy : r.zw;
  r.x  = (p.y > 0.0) ? r.x  : r.y;
  vec2 q = abs(p) - b + r.x;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r.x;
}

vec2 rotate2d(vec2 v, float a) {
  float s = sin(a);
  float c = cos(a);
  return mat2(c, s, -s, c) * v;
}

vec3 linearToSrgb(vec3 c) {
  vec3 lo = c * 12.92;
  vec3 hi = pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) * 1.055 - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}

void main() {
  float noiseAngle = snoise(vec3(vLocalPos * 10.0 + vec2(18.4924, 72.9744), uTime * 0.85));
  float noiseColor = snoise(vec3(vLocalPos * 2.0 + vec2(74.664, 91.556), uTime * 0.5));
  noiseColor = (noiseColor + 1.0) * 0.5;

  float angle = atan(vLocalPos.y - uRingPos.y, vLocalPos.x - uRingPos.x);

  vec2 uv = gl_PointCoord.xy - vec2(0.5);
  uv.y *= -1.0;
  uv = rotate2d(uv, -angle + (noiseAngle * 0.5));

  float h = clamp(uColorMidStop, 0.05, 0.95);
  float progress = smoothstep(0.0, max(uColorProgressMax, 0.01), pow(clamp(noiseColor, 0.0, 1.0), 2.0));
  vec3 col = mix(
    mix(uColor1, uColor2, clamp(progress / h, 0.0, 1.0)),
    mix(uColor2, uColor3, clamp((progress - h) / (1.0 - h), 0.0, 1.0)),
    step(h, progress)
  );

  float rounded = sdRoundBox(uv, uDashHalfSize, vec4(uDashRadius));
  rounded = smoothstep(0.1, 0.0, rounded);

  float a = uAlpha * rounded * smoothstep(0.1, 0.2, vScale);
  if (a < 0.01) {
    discard;
  }

  vec3 color = clamp(col, 0.0, 1.0);
  color = mix(color, color * clamp(vVelocity, 0.0, 1.0), uColorScheme);
  color = linearToSrgb(color);

  gl_FragColor = vec4(color, clamp(a, 0.0, 1.0));
}
`;

interface SimulationEngine {
  readonly kind: ActiveRenderer;
  readonly canvas: HTMLCanvasElement;
  resize: (cssWidth: number, cssHeight: number, dpr: number) => void;
  stepAndRender: (
    cfg: AntigravityConfig,
    time: number,
    ringX: number,
    ringY: number,
    shockX: number,
    shockY: number,
    shockRadius: number,
    shockStrength: number,
    cssWidth: number,
    cssHeight: number,
    dpr: number,
    advanceSim?: boolean,
    densityRatio?: number
  ) => void;
  dispose: () => void;
}

function compileShader(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function linkProgram(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
  vertSrc: string,
  fragSrc: string
): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function createStyledCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.className = 'block h-full w-full';
  canvas.style.touchAction = 'pan-y';
  return canvas;
}

function createWebGLEngine(
  anchors: Float32Array,
  texSize: number
): SimulationEngine | null {
  const canvas = createStyledCanvas();
  const contextAttrs: WebGLContextAttributes = {
    alpha: true,
    premultipliedAlpha: false,
    antialias: true,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  };

  let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  let kind: ActiveRenderer = 'webgl2';
  let internalFormat = 0;
  let texType = 0;

  try {
    const gl2 = canvas.getContext('webgl2', contextAttrs) as WebGL2RenderingContext | null;
    if (gl2) {
      const extFloat = gl2.getExtension('EXT_color_buffer_float');
      if (extFloat) {
        gl = gl2;
        kind = 'webgl2';
        internalFormat = gl2.RGBA32F;
        texType = gl2.FLOAT;
      } else {
        const extHalf = gl2.getExtension('EXT_color_buffer_half_float');
        if (extHalf) {
          gl = gl2;
          kind = 'webgl2';
          internalFormat = gl2.RGBA16F;
          texType = gl2.FLOAT;
        }
      }
    }

    if (!gl) {
      // Probe WebGL1 on a fresh canvas if WebGL2 already locked the previous canvas context
      const gl1Canvas = gl2 ? createStyledCanvas() : canvas;
      const gl1 = gl1Canvas.getContext('webgl', contextAttrs) as WebGLRenderingContext | null;
      if (gl1) {
        const extTexFloat = gl1.getExtension('OES_texture_float');
        const extColorFloat = gl1.getExtension('WEBGL_color_buffer_float');
        if (extTexFloat && extColorFloat) {
          gl = gl1;
          kind = 'webgl1';
          internalFormat = gl1.RGBA;
          texType = gl1.FLOAT;
        }
      }
    }
  } catch {
    return null;
  }

  if (!gl) return null;
  const activeCanvas = gl.canvas as HTMLCanvasElement;
  const ctxGl = gl;

  const simProg = linkProgram(ctxGl, SIM_VERTEX_SHADER, createSimFragmentShader(texSize));
  const renderProg = linkProgram(ctxGl, RENDER_VERTEX_SHADER, RENDER_FRAGMENT_SHADER);
  if (!simProg || !renderProg) {
    if (simProg) ctxGl.deleteProgram(simProg);
    if (renderProg) ctxGl.deleteProgram(renderProg);
    return null;
  }

  const particleCount = Math.min(anchors.length / 2, texSize * texSize);
  const posData = new Float32Array(texSize * texSize * 4);
  for (let i = 0; i < particleCount; i++) {
    posData[i * 4] = anchors[i * 2];
    posData[i * 4 + 1] = anchors[i * 2 + 1];
  }

  const createStateTexture = (initialData: Float32Array | null) => {
    const tex = ctxGl.createTexture();
    if (!tex) return null;
    ctxGl.bindTexture(ctxGl.TEXTURE_2D, tex);
    ctxGl.texParameteri(ctxGl.TEXTURE_2D, ctxGl.TEXTURE_WRAP_S, ctxGl.CLAMP_TO_EDGE);
    ctxGl.texParameteri(ctxGl.TEXTURE_2D, ctxGl.TEXTURE_WRAP_T, ctxGl.CLAMP_TO_EDGE);
    ctxGl.texParameteri(ctxGl.TEXTURE_2D, ctxGl.TEXTURE_MIN_FILTER, ctxGl.NEAREST);
    ctxGl.texParameteri(ctxGl.TEXTURE_2D, ctxGl.TEXTURE_MAG_FILTER, ctxGl.NEAREST);
    ctxGl.texImage2D(
      ctxGl.TEXTURE_2D,
      0,
      internalFormat,
      texSize,
      texSize,
      0,
      ctxGl.RGBA,
      texType,
      initialData
    );
    return tex;
  };

  const refTex = createStateTexture(posData);
  let rtTexA = createStateTexture(posData);
  let rtTexB = createStateTexture(null);

  const createFbo = (tex: WebGLTexture | null) => {
    if (!tex) return null;
    const fbo = ctxGl.createFramebuffer();
    if (!fbo) return null;
    ctxGl.bindFramebuffer(ctxGl.FRAMEBUFFER, fbo);
    ctxGl.framebufferTexture2D(
      ctxGl.FRAMEBUFFER,
      ctxGl.COLOR_ATTACHMENT0,
      ctxGl.TEXTURE_2D,
      tex,
      0
    );
    const status = ctxGl.checkFramebufferStatus(ctxGl.FRAMEBUFFER);
    ctxGl.bindFramebuffer(ctxGl.FRAMEBUFFER, null);
    if (status !== ctxGl.FRAMEBUFFER_COMPLETE) {
      ctxGl.deleteFramebuffer(fbo);
      return null;
    }
    return fbo;
  };

  let fboA = createFbo(rtTexA);
  let fboB = createFbo(rtTexB);

  if (!refTex || !rtTexA || !rtTexB || !fboA || !fboB) {
    if (refTex) ctxGl.deleteTexture(refTex);
    if (rtTexA) ctxGl.deleteTexture(rtTexA);
    if (rtTexB) ctxGl.deleteTexture(rtTexB);
    if (fboA) ctxGl.deleteFramebuffer(fboA);
    if (fboB) ctxGl.deleteFramebuffer(fboB);
    ctxGl.deleteProgram(simProg);
    ctxGl.deleteProgram(renderProg);
    return null;
  }

  const quadBuf = ctxGl.createBuffer();
  ctxGl.bindBuffer(ctxGl.ARRAY_BUFFER, quadBuf);
  ctxGl.bufferData(
    ctxGl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    ctxGl.STATIC_DRAW
  );

  const uvData = new Float32Array(particleCount * 2);
  for (let i = 0; i < particleCount; i++) {
    const col = i % texSize;
    const row = Math.floor(i / texSize);
    uvData[i * 2] = (col + 0.5) / texSize;
    uvData[i * 2 + 1] = (row + 0.5) / texSize;
  }
  const uvBuf = ctxGl.createBuffer();
  ctxGl.bindBuffer(ctxGl.ARRAY_BUFFER, uvBuf);
  ctxGl.bufferData(ctxGl.ARRAY_BUFFER, uvData, ctxGl.STATIC_DRAW);

  const aPosLoc = ctxGl.getAttribLocation(simProg, 'aPos');
  const aTexUvLoc = ctxGl.getAttribLocation(renderProg, 'aTexUv');

  const simLoc = {
    uPosition: ctxGl.getUniformLocation(simProg, 'uPosition'),
    uPosRefs: ctxGl.getUniformLocation(simProg, 'uPosRefs'),
    uRingPos: ctxGl.getUniformLocation(simProg, 'uRingPos'),
    uTime: ctxGl.getUniformLocation(simProg, 'uTime'),
    uRingRadius: ctxGl.getUniformLocation(simProg, 'uRingRadius'),
    uRingWidth: ctxGl.getUniformLocation(simProg, 'uRingWidth'),
    uRingWidth2: ctxGl.getUniformLocation(simProg, 'uRingWidth2'),
    uRingDisplacement: ctxGl.getUniformLocation(simProg, 'uRingDisplacement'),
    uPosDecay: ctxGl.getUniformLocation(simProg, 'uPosDecay'),
    uPosBlend: ctxGl.getUniformLocation(simProg, 'uPosBlend'),
    uScaleEase: ctxGl.getUniformLocation(simProg, 'uScaleEase'),
    uVelDecay: ctxGl.getUniformLocation(simProg, 'uVelDecay'),
    uVelGain: ctxGl.getUniformLocation(simProg, 'uVelGain'),
    uNoiseMidFreq: ctxGl.getUniformLocation(simProg, 'uNoiseMidFreq'),
    uNoiseMidSpeed: ctxGl.getUniformLocation(simProg, 'uNoiseMidSpeed'),
    uNoiseMidAmp: ctxGl.getUniformLocation(simProg, 'uNoiseMidAmp'),
    uNoiseCloseFreq: ctxGl.getUniformLocation(simProg, 'uNoiseCloseFreq'),
    uNoiseCloseSpeed: ctxGl.getUniformLocation(simProg, 'uNoiseCloseSpeed'),
    uNoiseCloseAmp: ctxGl.getUniformLocation(simProg, 'uNoiseCloseAmp'),
    uWaveFreq: ctxGl.getUniformLocation(simProg, 'uWaveFreq'),
    uWaveSpeedX: ctxGl.getUniformLocation(simProg, 'uWaveSpeedX'),
    uWaveSpeedY: ctxGl.getUniformLocation(simProg, 'uWaveSpeedY'),
    uWaveAmp: ctxGl.getUniformLocation(simProg, 'uWaveAmp'),
    uShockPos: ctxGl.getUniformLocation(simProg, 'uShockPos'),
    uShockRadius: ctxGl.getUniformLocation(simProg, 'uShockRadius'),
    uShockWidth: ctxGl.getUniformLocation(simProg, 'uShockWidth'),
    uShockStrength: ctxGl.getUniformLocation(simProg, 'uShockStrength'),
  };

  const renderLoc = {
    uPosition: ctxGl.getUniformLocation(renderProg, 'uPosition'),
    uParticleScale: ctxGl.getUniformLocation(renderProg, 'uParticleScale'),
    uPixelRatio: ctxGl.getUniformLocation(renderProg, 'uPixelRatio'),
    uPointSizeMultiplier: ctxGl.getUniformLocation(renderProg, 'uPointSizeMultiplier'),
    uProjScaleX: ctxGl.getUniformLocation(renderProg, 'uProjScaleX'),
    uProjScaleY: ctxGl.getUniformLocation(renderProg, 'uProjScaleY'),
    uMaxPointSize: ctxGl.getUniformLocation(renderProg, 'uMaxPointSize'),
    uColor1: ctxGl.getUniformLocation(renderProg, 'uColor1'),
    uColor2: ctxGl.getUniformLocation(renderProg, 'uColor2'),
    uColor3: ctxGl.getUniformLocation(renderProg, 'uColor3'),
    uColorMidStop: ctxGl.getUniformLocation(renderProg, 'uColorMidStop'),
    uColorProgressMax: ctxGl.getUniformLocation(renderProg, 'uColorProgressMax'),
    uRingPos: ctxGl.getUniformLocation(renderProg, 'uRingPos'),
    uAlpha: ctxGl.getUniformLocation(renderProg, 'uAlpha'),
    uTime: ctxGl.getUniformLocation(renderProg, 'uTime'),
    uColorScheme: ctxGl.getUniformLocation(renderProg, 'uColorScheme'),
    uDashHalfSize: ctxGl.getUniformLocation(renderProg, 'uDashHalfSize'),
    uDashRadius: ctxGl.getUniformLocation(renderProg, 'uDashRadius'),
  };

  const pointSizeRange = ctxGl.getParameter(ctxGl.ALIASED_POINT_SIZE_RANGE) as Float32Array | null;
  const maxPointSize = pointSizeRange ? pointSizeRange[1] : 64;
  let everRendered = false;

  return {
    kind,
    canvas: activeCanvas,
    resize(cssWidth: number, cssHeight: number, dpr: number) {
      const w = Math.max(1, Math.round(cssWidth * dpr));
      const h = Math.max(1, Math.round(cssHeight * dpr));
      if (activeCanvas.width !== w || activeCanvas.height !== h) {
        activeCanvas.width = w;
        activeCanvas.height = h;
      }
    },
    stepAndRender(
      cfg,
      time,
      ringX,
      ringY,
      shockX,
      shockY,
      shockRadius,
      shockStrength,
      cssWidth,
      cssHeight,
      dpr,
      advanceSim = true,
      densityRatio = 1
    ) {
      if (advanceSim || !everRendered) {
        const ringRadius =
          cfg.ringBaseRadius +
          Math.sin(time * cfg.ringBreathFreq1) * cfg.ringBreathAmp1 +
          Math.cos(time * cfg.ringBreathFreq2) * cfg.ringBreathAmp2;

        ctxGl.bindFramebuffer(ctxGl.FRAMEBUFFER, fboB);
        ctxGl.viewport(0, 0, texSize, texSize);
        ctxGl.disable(ctxGl.BLEND);
        ctxGl.useProgram(simProg);

        ctxGl.activeTexture(ctxGl.TEXTURE0);
        ctxGl.bindTexture(ctxGl.TEXTURE_2D, everRendered ? rtTexA : refTex);
        ctxGl.uniform1i(simLoc.uPosition, 0);

        ctxGl.activeTexture(ctxGl.TEXTURE1);
        ctxGl.bindTexture(ctxGl.TEXTURE_2D, refTex);
        ctxGl.uniform1i(simLoc.uPosRefs, 1);

        ctxGl.uniform2f(simLoc.uRingPos, ringX, ringY);
        ctxGl.uniform1f(simLoc.uTime, time);
        ctxGl.uniform1f(simLoc.uRingRadius, ringRadius);
        ctxGl.uniform1f(simLoc.uRingWidth, cfg.ringWidth);
        ctxGl.uniform1f(simLoc.uRingWidth2, cfg.ringWidth2);
        ctxGl.uniform1f(simLoc.uRingDisplacement, cfg.ringDisplacement);

        ctxGl.uniform1f(simLoc.uPosDecay, cfg.posDecay);
        ctxGl.uniform1f(simLoc.uPosBlend, cfg.posBlend);
        ctxGl.uniform1f(simLoc.uScaleEase, cfg.scaleEase);
        ctxGl.uniform1f(simLoc.uVelDecay, cfg.velDecay);
        ctxGl.uniform1f(simLoc.uVelGain, cfg.velGain);

        ctxGl.uniform1f(simLoc.uNoiseMidFreq, cfg.noiseMidFreq);
        ctxGl.uniform1f(simLoc.uNoiseMidSpeed, cfg.noiseMidSpeed);
        ctxGl.uniform1f(simLoc.uNoiseMidAmp, cfg.noiseMidAmp);
        ctxGl.uniform1f(simLoc.uNoiseCloseFreq, cfg.noiseCloseFreq);
        ctxGl.uniform1f(simLoc.uNoiseCloseSpeed, cfg.noiseCloseSpeed);
        ctxGl.uniform1f(simLoc.uNoiseCloseAmp, cfg.noiseCloseAmp);
        ctxGl.uniform1f(simLoc.uWaveFreq, cfg.waveFreq);
        ctxGl.uniform1f(simLoc.uWaveSpeedX, cfg.waveSpeedX);
        ctxGl.uniform1f(simLoc.uWaveSpeedY, cfg.waveSpeedY);
        ctxGl.uniform1f(simLoc.uWaveAmp, cfg.waveAmp);

        ctxGl.uniform2f(simLoc.uShockPos, shockX, shockY);
        ctxGl.uniform1f(simLoc.uShockRadius, shockRadius);
        ctxGl.uniform1f(simLoc.uShockWidth, cfg.clickShockwaveWidth);
        ctxGl.uniform1f(simLoc.uShockStrength, shockStrength);

        if (aPosLoc >= 0) {
          ctxGl.bindBuffer(ctxGl.ARRAY_BUFFER, quadBuf);
          ctxGl.enableVertexAttribArray(aPosLoc);
          ctxGl.vertexAttribPointer(aPosLoc, 2, ctxGl.FLOAT, false, 0, 0);
          ctxGl.drawArrays(ctxGl.TRIANGLES, 0, 6);
        }

        const tmpTex = rtTexA;
        rtTexA = rtTexB;
        rtTexB = tmpTex;
        const tmpFbo = fboA;
        fboA = fboB;
        fboB = tmpFbo;
        everRendered = true;
      }

      // Pass 2: transparent WebGL alpha clearing over Stage 3 cover art & theme surface
      ctxGl.bindFramebuffer(ctxGl.FRAMEBUFFER, null);
      ctxGl.viewport(0, 0, activeCanvas.width, activeCanvas.height);

      ctxGl.clearColor(0, 0, 0, 0);
      ctxGl.clear(ctxGl.COLOR_BUFFER_BIT);

      ctxGl.enable(ctxGl.BLEND);
      ctxGl.blendFuncSeparate(
        ctxGl.SRC_ALPHA,
        ctxGl.ONE_MINUS_SRC_ALPHA,
        ctxGl.ONE,
        ctxGl.ONE_MINUS_SRC_ALPHA
      );
      ctxGl.useProgram(renderProg);

      ctxGl.activeTexture(ctxGl.TEXTURE0);
      ctxGl.bindTexture(ctxGl.TEXTURE_2D, rtTexA);
      ctxGl.uniform1i(renderLoc.uPosition, 0);

      const aspect = Math.max(cssWidth, 1) / Math.max(cssHeight, 1);
      const f = 1 / Math.tan(((cfg.cameraFovDeg * Math.PI) / 180) * 0.5);
      const projScaleY = (f * cfg.meshScale) / cfg.cameraZ;
      const projScaleX = projScaleY / aspect;
      const particleScale = (cssWidth / cfg.referenceWidth) * cfg.particlesScale;

      const c1 = hexToLinearRgb(cfg.color1);
      const c2 = hexToLinearRgb(cfg.color2);
      const c3 = hexToLinearRgb(cfg.color3);

      ctxGl.uniform1f(renderLoc.uParticleScale, particleScale);
      ctxGl.uniform1f(renderLoc.uPixelRatio, dpr);
      ctxGl.uniform1f(renderLoc.uPointSizeMultiplier, cfg.pointSizeMultiplier);
      ctxGl.uniform1f(renderLoc.uProjScaleX, projScaleX);
      ctxGl.uniform1f(renderLoc.uProjScaleY, projScaleY);
      ctxGl.uniform1f(renderLoc.uMaxPointSize, maxPointSize);

      ctxGl.uniform3f(renderLoc.uColor1, c1[0], c1[1], c1[2]);
      ctxGl.uniform3f(renderLoc.uColor2, c2[0], c2[1], c2[2]);
      ctxGl.uniform3f(renderLoc.uColor3, c3[0], c3[1], c3[2]);
      ctxGl.uniform1f(renderLoc.uColorMidStop, cfg.colorMidStop);
      ctxGl.uniform1f(renderLoc.uColorProgressMax, cfg.colorProgressMax);
      ctxGl.uniform2f(renderLoc.uRingPos, ringX, ringY);
      ctxGl.uniform1f(renderLoc.uAlpha, cfg.alpha);
      ctxGl.uniform1f(renderLoc.uTime, time);
      ctxGl.uniform1f(renderLoc.uColorScheme, cfg.theme === 'dark' ? 0 : 1);
      ctxGl.uniform2f(renderLoc.uDashHalfSize, cfg.dashHalfLength, cfg.dashHalfThickness);
      ctxGl.uniform1f(renderLoc.uDashRadius, cfg.dashCornerRadius);

      if (aTexUvLoc >= 0) {
        const drawCount = Math.max(1, Math.round(particleCount * clamp(densityRatio, 0.25, 1)));
        ctxGl.bindBuffer(ctxGl.ARRAY_BUFFER, uvBuf);
        ctxGl.enableVertexAttribArray(aTexUvLoc);
        ctxGl.vertexAttribPointer(aTexUvLoc, 2, ctxGl.FLOAT, false, 0, 0);
        ctxGl.drawArrays(ctxGl.POINTS, 0, drawCount);
      }
    },
    dispose() {
      ctxGl.deleteBuffer(quadBuf);
      ctxGl.deleteBuffer(uvBuf);
      ctxGl.deleteTexture(refTex);
      ctxGl.deleteTexture(rtTexA);
      ctxGl.deleteTexture(rtTexB);
      ctxGl.deleteFramebuffer(fboA);
      ctxGl.deleteFramebuffer(fboB);
      ctxGl.deleteProgram(simProg);
      ctxGl.deleteProgram(renderProg);
    },
  };
}

function createCanvas2DEngine(anchors: Float32Array): SimulationEngine | null {
  const canvas = createStyledCanvas();
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return null;

  const totalCount = anchors.length / 2;
  const stateX = new Float32Array(totalCount);
  const stateY = new Float32Array(totalCount);
  const stateScale = new Float32Array(totalCount);
  const stateVel = new Float32Array(totalCount);

  for (let i = 0; i < totalCount; i++) {
    stateX[i] = anchors[i * 2];
    stateY[i] = anchors[i * 2 + 1];
  }

  let hasSimulated = false;

  return {
    kind: 'canvas2d',
    canvas,
    resize(cssWidth: number, cssHeight: number, dpr: number) {
      const w = Math.max(1, Math.round(cssWidth * dpr));
      const h = Math.max(1, Math.round(cssHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    },
    stepAndRender(
      cfg,
      time,
      ringX,
      ringY,
      shockX,
      shockY,
      shockRadius,
      shockStrength,
      cssWidth,
      cssHeight,
      dpr,
      advanceSim = true,
      densityRatio = 1
    ) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const aspect = Math.max(cssWidth, 1) / Math.max(cssHeight, 1);
      const f = 1 / Math.tan(((cfg.cameraFovDeg * Math.PI) / 180) * 0.5);
      const projScaleY = (f * cfg.meshScale) / cfg.cameraZ;
      const projScaleX = projScaleY / aspect;

      const boundX = 1.15 / projScaleX;
      const boundY = 1.15 / projScaleY;

      const halfTime = time * 0.5;
      const ringRadius =
        cfg.ringBaseRadius +
        Math.sin(time * cfg.ringBreathFreq1) * cfg.ringBreathAmp1 +
        Math.cos(time * cfg.ringBreathFreq2) * cfg.ringBreathAmp2;

      const c1 = hexToLinearRgb(cfg.color1);
      const c2 = hexToLinearRgb(cfg.color2);
      const c3 = hexToLinearRgb(cfg.color3);
      const colorScheme = cfg.theme === 'dark' ? 0 : 1;
      const hStop = clamp(cfg.colorMidStop, 0.05, 0.95);
      const progMax = Math.max(cfg.colorProgressMax, 0.01);
      const particleScale = (cssWidth / cfg.referenceWidth) * cfg.particlesScale;
      const halfW = cssWidth * 0.5;
      const halfH = cssHeight * 0.5;
      const hasShock = shockStrength > 0.0001;
      const shouldStep = advanceSim || !hasSimulated;
      const drawCount = Math.max(1, Math.round(totalCount * clamp(densityRatio, 0.25, 1)));

      for (let i = 0; i < drawCount; i++) {
        const refX = anchors[i * 2];
        const refY = anchors[i * 2 + 1];

        if (Math.abs(refX) > boundX || Math.abs(refY) > boundY) {
          continue;
        }

        let finalX = stateX[i];
        let finalY = stateY[i];
        let scale = stateScale[i];
        let vel = stateVel[i];

        if (shouldStep) {
          let px = stateX[i] * cfg.posDecay;
          let py = stateY[i] * cfg.posDecay;

          const ddx = refX - ringX;
          const ddy = refY - ringY;
          const dist = Math.hypot(ddx, ddy);

          const noise0 = snoise3D(refX * 0.2 + 18.4924, refY * 0.2 + 72.9744, halfTime * 0.5);
          const dist1 = Math.hypot(
            refX + noise0 * 0.005 - ringX,
            refY + noise0 * 0.005 - ringY
          );

          let t =
            smoothstep(ringRadius - cfg.ringWidth * 2, ringRadius, dist) -
            smoothstep(ringRadius, ringRadius + cfg.ringWidth, dist1);
          let t2 =
            smoothstep(ringRadius - cfg.ringWidth2 * 2, ringRadius, dist) -
            smoothstep(ringRadius, ringRadius + cfg.ringWidth2, dist1);
          const t3 = smoothstep(ringRadius + cfg.ringWidth2, ringRadius, dist);

          t = Math.max(t, 0);
          t2 = Math.max(t2, 0);
          t = t * t;
          t2 = t2 * t2 * t2;

          t += t2 * 3.0;
          t += t3 * 0.4;
          if (t3 > 0.001) {
            t += snoise3D(refX * 30 + 11.4924, refY * 30 + 12.9744, halfTime * 0.5) * t3 * 0.5;
          }

          const nS = snoise3D(refX * 2 + 18.4924, refY * 2 + 72.9744, halfTime * 0.5);
          const nSMapped = Math.max((nS + 1.5) * 0.5, 0);
          t += nSMapped * nSMapped * 0.6;

          const n1 = snoise3D(
            refX * cfg.noiseMidFreq + 88.494,
            refY * cfg.noiseMidFreq + 32.4397,
            halfTime * cfg.noiseMidSpeed
          );
          const n2 = snoise3D(
            refX * cfg.noiseMidFreq + 50.904,
            refY * cfg.noiseMidFreq + 120.947,
            halfTime * cfg.noiseMidSpeed
          );
          const n3 = snoise3D(
            refX * cfg.noiseCloseFreq + 18.4924,
            refY * cfg.noiseCloseFreq + 72.9744,
            halfTime * cfg.noiseCloseSpeed
          );
          const n4 = snoise3D(
            refX * cfg.noiseCloseFreq + 50.904,
            refY * cfg.noiseCloseFreq + 120.947,
            halfTime * cfg.noiseCloseSpeed
          );

          const clampedDist = clamp(dist, 0, 1);
          const dispX =
            n1 * cfg.noiseMidAmp +
            n3 * cfg.noiseCloseAmp +
            Math.sin(refX * cfg.waveFreq + halfTime * cfg.waveSpeedX) * cfg.waveAmp * clampedDist;
          const dispY =
            n2 * cfg.noiseMidAmp +
            n4 * cfg.noiseCloseAmp +
            Math.cos(refY * cfg.waveFreq + halfTime * cfg.waveSpeedY) * cfg.waveAmp * clampedDist;

          const repulse = Math.pow(t2, 0.75) * cfg.ringDisplacement;
          px -= (ringX - (refX + dispX)) * repulse;
          py -= (ringY - (refY + dispY)) * repulse;

          if (hasShock) {
            const sdx = refX - shockX;
            const sdy = refY - shockY;
            const sDist = Math.hypot(sdx, sdy) + 0.0001;
            const band =
              smoothstep(shockRadius - cfg.clickShockwaveWidth, shockRadius, sDist) -
              smoothstep(shockRadius, shockRadius + cfg.clickShockwaveWidth, sDist);
            if (band > 0.001) {
              px += (sdx / sDist) * band * shockStrength;
              py += (sdy / sDist) * band * shockStrength;
              t += band * shockStrength * 2.2;
            }
          }

          scale += (t - scale) * cfg.scaleEase;
          finalX = refX + dispX + px * cfg.posBlend;
          finalY = refY + dispY + py * cfg.posBlend;
          vel = vel * cfg.velDecay + scale * cfg.velGain;

          stateX[i] = finalX;
          stateY[i] = finalY;
          stateScale[i] = scale;
          stateVel[i] = vel;
        }

        const alphaFactor = cfg.alpha * smoothstep(0.1, 0.2, scale);
        if (alphaFactor < 0.01) continue;

        const cssSize = scale * (cfg.pointSizeMultiplier * 0.5) * particleScale;
        if (cssSize < 0.45) continue;

        const screenX = (finalX * projScaleX + 1) * halfW;
        const screenY = (1 - finalY * projScaleY) * halfH;

        const noiseAngle = snoise3D(finalX * 10 + 18.4924, finalY * 10 + 72.9744, time * 0.85);
        const noiseColorRaw = snoise3D(finalX * 2 + 74.664, finalY * 2 + 91.556, time * 0.5);
        const noiseColor = clamp((noiseColorRaw + 1) * 0.5, 0, 1);
        const progress = smoothstep(0, progMax, noiseColor * noiseColor);

        let r: number;
        let g: number;
        let b: number;
        if (progress < hStop) {
          const k = clamp(progress / hStop, 0, 1);
          r = c1[0] + (c2[0] - c1[0]) * k;
          g = c1[1] + (c2[1] - c1[1]) * k;
          b = c1[2] + (c2[2] - c1[2]) * k;
        } else {
          const k = clamp((progress - hStop) / (1 - hStop), 0, 1);
          r = c2[0] + (c3[0] - c2[0]) * k;
          g = c2[1] + (c3[1] - c2[1]) * k;
          b = c2[2] + (c3[2] - c2[2]) * k;
        }

        if (colorScheme === 1) {
          const vMod = clamp(vel, 0, 1);
          r *= vMod;
          g *= vMod;
          b *= vMod;
        }

        const sr = Math.round(linearChannelToSrgb(r) * 255);
        const sg = Math.round(linearChannelToSrgb(g) * 255);
        const sb = Math.round(linearChannelToSrgb(b) * 255);

        const mathAngle = Math.atan2(finalY - ringY, finalX - ringX) - noiseAngle * 0.5;
        const dashW = cssSize * (cfg.dashHalfLength * 2);
        const dashH = Math.max(0.8, cssSize * (cfg.dashHalfThickness * 2));
        const radius = Math.min(dashH * 0.5, cssSize * cfg.dashCornerRadius);

        ctx.save();
        ctx.translate(screenX, screenY);
        ctx.rotate(-mathAngle);
        ctx.fillStyle = `rgba(${sr},${sg},${sb},${clamp(alphaFactor, 0, 1).toFixed(3)})`;
        ctx.beginPath();
        ctx.roundRect(-dashW * 0.5, -dashH * 0.5, dashW, dashH, radius);
        ctx.fill();
        ctx.restore();
      }
      hasSimulated = true;
    },
    dispose() {
      // No GPU resources held in Canvas 2D mode
    },
  };
}

function InteractiveParticleFieldImpl({
  className = '',
  paused = false,
  visible = true,
  theme,
}: InteractiveParticleFieldProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef<{ x: number; y: number; moved: boolean }>({
    x: 0,
    y: 0,
    moved: false,
  });
  const [domTheme, setDomTheme] = useState<'light' | 'dark'>('dark');
  const [restoreTick, setRestoreTick] = useState(0);

  useEffect(() => {
    if (theme || typeof document === 'undefined') return;
    const readAttr = () =>
      document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    setDomTheme(readAttr());
    const observer = new MutationObserver(() => {
      setDomTheme(readAttr());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, [theme]);

  const resolvedTheme: 'light' | 'dark' = theme ?? domTheme;
  const activeConfig = buildThemeConfig(resolvedTheme);

  const configRef = useRef<AntigravityConfig>(activeConfig);
  configRef.current = activeConfig;

  // Keep animating through the 300ms fade-out, then stop the loop entirely
  const [fadedOut, setFadedOut] = useState(false);
  useEffect(() => {
    if (visible) {
      setFadedOut(false);
      return;
    }
    const t = setTimeout(() => setFadedOut(true), 300);
    return () => clearTimeout(t);
  }, [visible]);

  const effectivePaused = paused || fadedOut;
  const pausedRef = useRef<boolean>(effectivePaused);
  pausedRef.current = effectivePaused;

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof window === 'undefined') return;

    const motionQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let prefersReduced = Boolean(motionQuery?.matches);

    const cfgInit = configRef.current;
    const effectiveDensity = prefersReduced
      ? Math.min(cfgInit.density, cfgInit.reducedMotionMaxDensity)
      : cfgInit.density;
    const minDistance = mapRange(
      effectiveDensity,
      0,
      300,
      cfgInit.poissonMinDistRange[0],
      cfgInit.poissonMinDistRange[1]
    );
    const maxDistance = mapRange(
      effectiveDensity,
      0,
      300,
      cfgInit.poissonMaxDistRange[0],
      cfgInit.poissonMaxDistRange[1]
    );
    const tries = prefersReduced ? Math.min(cfgInit.poissonTries, 12) : cfgInit.poissonTries;

    const allAnchors = generatePoissonAnchors(
      cfgInit.poissonDomainSize,
      minDistance,
      maxDistance,
      tries,
      cfgInit.simTextureSize * cfgInit.simTextureSize
    );
    // Phones: anchors are pre-shuffled, so a prefix is an even thinning. Fewer dots = less battery/GPU heat.
    // shortcut: decided once at mount; rotating across 768px keeps the old count until the field remounts.
    const anchors =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(max-width: 767px)').matches
      ? allAnchors.slice(0, MOBILE_PARTICLE_COUNT * 2)
      : allAnchors;

    const engine =
      createWebGLEngine(anchors, cfgInit.simTextureSize) ?? createCanvas2DEngine(anchors);
    if (!engine) return;

    const canvas = engine.canvas;
    container.dataset.renderer = engine.kind;
    container.replaceChildren(canvas);

    const noise1D = new Simple1DNoise();
    let ringX = 0;
    let ringY = 0;
    let simTime = 0;
    let lastNow = 0;
    let rafId: number | null = null;
    let isOffscreen = false;
    let isDocHidden = document.hidden;
    let contextLost = false;

    let pointerOver = false;
    let intersectionX = 0;
    let intersectionY = 0;
    let rectDirty = true;
    let cachedRect: DOMRect | null = null;
    let cssWidth = Math.max(container.clientWidth, 1);
    let cssHeight = Math.max(container.clientHeight, 1);
    let dpr = Math.min(window.devicePixelRatio || 1, configRef.current.maxDpr);

    let shockX = 0;
    let shockY = 0;
    let shockRadius = 0;
    let shockStrength = 0;
    let shockActive = false;

    let densityRatio = 1;
    let isFpsThrottled = false;
    let fpsSampleStart = performance.now();
    let fpsFrames = 0;
    let lowFpsStreak = 0;

    const shouldRun = () =>
      !isDocHidden && !isOffscreen && !contextLost && !pausedRef.current && !prefersReduced;

    const resolveEffectiveDpr = () =>
      isFpsThrottled ? 1 : Math.min(window.devicePixelRatio || 1, configRef.current.maxDpr);

    const renderSingleFrame = (advanceSim: boolean) => {
      engine.stepAndRender(
        configRef.current,
        simTime,
        ringX,
        ringY,
        shockX,
        shockY,
        shockRadius,
        shockActive ? shockStrength : 0,
        cssWidth,
        cssHeight,
        dpr,
        advanceSim,
        densityRatio
      );
    };

    const updateSize = () => {
      rectDirty = true;
      cssWidth = Math.max(container.clientWidth, 1);
      cssHeight = Math.max(container.clientHeight, 1);
      dpr = resolveEffectiveDpr();
      engine.resize(cssWidth, cssHeight, dpr);
    };

    updateSize();

    const screenToLocalPoint = (
      clientX: number,
      clientY: number
    ): { x: number; y: number; inside: boolean } => {
      if (rectDirty || !cachedRect) {
        cachedRect = canvas.getBoundingClientRect();
        rectDirty = false;
      }
      const r = cachedRect;
      if (!r || r.width <= 0 || r.height <= 0) {
        return { x: 0, y: 0, inside: false };
      }
      const ndcX = ((clientX - r.left) / r.width) * 2 - 1;
      const ndcY = -((clientY - r.top) / r.height) * 2 + 1;
      const inside = ndcX >= -1 && ndcX <= 1 && ndcY >= -1 && ndcY <= 1;
      const cfg = configRef.current;
      const aspect = r.width / r.height;
      const halfH = cfg.cameraZ * Math.tan(((cfg.cameraFovDeg * Math.PI) / 180) * 0.5);
      const halfW = halfH * aspect;
      return { x: ndcX * halfW, y: ndcY * halfH, inside };
    };

    // Mouse / pen: hover wake + immediate click shockwave (desktop behaviour, unchanged).
    // Touch: a finger that starts scrolling the page must never wake or shock the particles,
    // so a tap only counts when it is short, nearly stationary and not on an interactive element.
    const TOUCH_SCROLL_THRESHOLD_PX = 10;
    const TOUCH_TAP_MAX_MS = 300;
    const INTERACTIVE_TARGET_SELECTOR =
      'button, a, input, textarea, select, label, summary, [role="button"], [role="link"]';

    let touchGesture: {
      pointerId: number;
      startX: number;
      startY: number;
      startTime: number;
      isScrolling: boolean;
    } | null = null;

    const resetTouchGesture = () => {
      touchGesture = null;
      pointerRef.current.moved = false;
    };

    const markTouchScrolling = (x: number, y: number) => {
      if (!touchGesture || touchGesture.isScrolling) return;
      if (
        Math.hypot(x - touchGesture.startX, y - touchGesture.startY) >
        TOUCH_SCROLL_THRESHOLD_PX
      ) {
        touchGesture.isScrolling = true;
        pointerRef.current.moved = false;
      }
    };

    const triggerShockwave = (clientX: number, clientY: number) => {
      if (!shouldRun()) return;
      const cfg = configRef.current;
      if (!cfg.clickShockwaveEnabled) return;
      const hit = screenToLocalPoint(clientX, clientY);
      if (hit.inside) {
        shockX = hit.x * cfg.cursorWorldToLocal;
        shockY = hit.y * cfg.cursorWorldToLocal;
        shockRadius = 0.01;
        shockStrength = cfg.clickShockwaveStrength;
        shockActive = true;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        if (touchGesture && touchGesture.pointerId === e.pointerId) {
          markTouchScrolling(e.clientX, e.clientY);
        }
        return;
      }
      pointerRef.current.x = e.clientX;
      pointerRef.current.y = e.clientY;
      pointerRef.current.moved = true;
    };

    // Fallback for engines that report touch movement only through Touch Events.
    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) markTouchScrolling(t.clientX, t.clientY);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        touchGesture = {
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          startTime: performance.now(),
          isScrolling: false,
        };
        pointerRef.current.moved = false;
        return;
      }
      triggerShockwave(e.clientX, e.clientY);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return;
      const gesture = touchGesture;
      if (!gesture || gesture.pointerId !== e.pointerId) return;
      markTouchScrolling(e.clientX, e.clientY);
      const isTap =
        !gesture.isScrolling && performance.now() - gesture.startTime < TOUCH_TAP_MAX_MS;
      const target = e.target instanceof Element ? e.target : null;
      const onInteractive = Boolean(target?.closest(INTERACTIVE_TARGET_SELECTOR));
      resetTouchGesture();
      if (isTap && !onInteractive) {
        triggerShockwave(e.clientX, e.clientY);
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      stopLoop();
    };
    // Rebuild the whole engine (effect re-run) once the GPU hands the context back
    const onContextRestored = () => setRestoreTick((n) => n + 1);
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    const onScroll = () => {
      rectDirty = true;
    };

    const onResize = () => {
      updateSize();
      if (!shouldRun()) {
        renderSingleFrame(false);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchcancel', resetTouchGesture, { passive: true });
    window.addEventListener('pointercancel', resetTouchGesture, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true, capture: true });
    window.addEventListener('pointerdown', onPointerDown, {
      passive: true,
      capture: true,
    });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        updateSize();
        if (!shouldRun()) {
          renderSingleFrame(false);
        }
      });
      resizeObserver.observe(container);
    }

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastNow = 0;
    };

    const tick = (now: number) => {
      if (!shouldRun()) {
        rafId = null;
        lastNow = 0;
        return;
      }

      rafId = requestAnimationFrame(tick);

      const cfg = configRef.current;
      const rawDt = lastNow === 0 ? 1 / 60 : (now - lastNow) * 0.001;
      lastNow = now;
      const dt = clamp(Number.isFinite(rawDt) ? rawDt : 0, 0, cfg.maxDeltaTime);
      simTime += dt * cfg.timeScale;

      if (rawDt > 0 && rawDt < 0.25) {
        fpsFrames += 1;
        const elapsedMs = now - fpsSampleStart;
        if (elapsedMs >= 1000 && fpsFrames >= 6) {
          const measuredFps = (fpsFrames * 1000) / elapsedMs;
          if (!isFpsThrottled && measuredFps < 40) {
            lowFpsStreak += 1;
            if (lowFpsStreak >= 2) {
              isFpsThrottled = true;
              densityRatio = 0.5;
              dpr = 1;
              engine.resize(cssWidth, cssHeight, 1);
              container.dataset.throttled = 'true';
            }
          } else {
            lowFpsStreak = 0;
          }
          fpsFrames = 0;
          fpsSampleStart = now;
        }
      }

      const targetDpr = resolveEffectiveDpr();
      if (targetDpr !== dpr) {
        dpr = targetDpr;
        engine.resize(cssWidth, cssHeight, dpr);
      }

      if (pointerRef.current.moved) {
        const hit = screenToLocalPoint(pointerRef.current.x, pointerRef.current.y);
        pointerOver = hit.inside;
        if (hit.inside && Number.isFinite(hit.x) && Number.isFinite(hit.y)) {
          intersectionX = hit.x;
          intersectionY = hit.y;
        }
      } else {
        pointerOver = false;
      }

      const nx = (noise1D.getVal(simTime * cfg.wanderXFreq + cfg.wanderXOffset) - 0.5) * 2;
      const ny = (noise1D.getVal(simTime * cfg.wanderYFreq + cfg.wanderYOffset) - 0.5) * 2;

      if (pointerOver) {
        const targetX = intersectionX * cfg.cursorWorldToLocal + nx * cfg.wanderHoverAmp;
        const targetY = intersectionY * cfg.cursorWorldToLocal + ny * cfg.wanderHoverAmp;
        ringX += (targetX - ringX) * cfg.ringFollowHover;
        ringY += (targetY - ringY) * cfg.ringFollowHover;
      } else {
        const targetX = nx * cfg.wanderIdleAmpX;
        const targetY = ny * cfg.wanderIdleAmpY;
        ringX += (targetX - ringX) * cfg.ringFollowIdle;
        ringY += (targetY - ringY) * cfg.ringFollowIdle;
      }

      if (shockActive) {
        shockRadius += dt * cfg.clickShockwaveSpeed;
        shockStrength *= Math.pow(0.18, dt);
        if (shockStrength < 0.003 || shockRadius > 1.5) {
          shockActive = false;
          shockStrength = 0;
        }
      }

      engine.stepAndRender(
        cfg,
        simTime,
        ringX,
        ringY,
        shockX,
        shockY,
        shockRadius,
        shockActive ? shockStrength : 0,
        cssWidth,
        cssHeight,
        dpr,
        true,
        densityRatio
      );
    };

    const startLoop = () => {
      if (rafId === null && shouldRun()) {
        lastNow = 0;
        rafId = requestAnimationFrame(tick);
      }
    };

    const syncLoopState = () => {
      if (shouldRun()) {
        startLoop();
      } else {
        stopLoop();
        renderSingleFrame(false);
      }
    };

    // Warm up 16 simulation steps so static/paused views paint a complete halo immediately
    for (let w = 0; w < 16; w++) {
      simTime += 1 / 60;
      renderSingleFrame(true);
    }

    let intersectionObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            isOffscreen = !entry.isIntersecting;
          }
          syncLoopState();
        },
        { rootMargin: '100px 0px', threshold: 0 }
      );
      intersectionObserver.observe(container);
    }

    const onVisibilityChange = () => {
      isDocHidden = document.hidden;
      syncLoopState();
    };

    const onMotionChange = (e: MediaQueryListEvent) => {
      prefersReduced = e.matches;
      syncLoopState();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    motionQuery?.addEventListener('change', onMotionChange);
    container.addEventListener('antigravity:sync', syncLoopState);

    if (shouldRun()) {
      startLoop();
    }

    return () => {
      stopLoop();
      container.removeEventListener('antigravity:sync', syncLoopState);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      motionQuery?.removeEventListener('change', onMotionChange);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchcancel', resetTouchGesture);
      window.removeEventListener('pointercancel', resetTouchGesture);
      window.removeEventListener('pointerup', onPointerUp, true);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      engine.dispose();
      canvas.remove();
    };
  }, [resolvedTheme, restoreTick]);

  useEffect(() => {
    containerRef.current?.dispatchEvent(new Event('antigravity:sync'));
  }, [effectivePaused, resolvedTheme]);

  const hasExplicitZ = /\bz-/.test(className);
  // Fully hidden only after the fade-out finished; flips back instantly when visible returns.
  const hiddenFully = !visible && fadedOut;

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      data-visible={visible ? 'true' : 'false'}
      className={`pointer-events-none fixed inset-0 overflow-hidden bg-transparent transition-opacity duration-300 ease-in-out ${
        visible ? 'opacity-100' : 'opacity-0'
      } ${hiddenFully ? 'invisible' : ''} ${hasExplicitZ ? '' : 'z-0 '}${className}`}
    />
  );
}

// Props are primitives only, so the default shallow compare means playback ticks in the parent never re-render the field.
export const InteractiveParticleField = memo(InteractiveParticleFieldImpl);

export default InteractiveParticleField;
