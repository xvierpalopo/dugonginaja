/** 2D affine matrices, easing, track sampling, springs and PRNG for the rig engine. */
import type { EaseId, Track } from './types';

/** SVG matrix(a b c d e f): x' = a·x + c·y + e, y' = b·x + d·y + f. */
export type Mat = [number, number, number, number, number, number];

export const identity = (): Mat => [1, 0, 0, 1, 0, 0];

/** m · n (n is applied first). */
export function mul(m: Mat, n: Mat): Mat {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

export function chain(...ms: Mat[]): Mat {
  let out = ms[0] ?? identity();
  for (let i = 1; i < ms.length; i += 1) out = mul(out, ms[i]);
  return out;
}

export const translate = (x: number, y: number): Mat => [1, 0, 0, 1, x, y];

export function invert(m: Mat): Mat {
  const det = m[0] * m[3] - m[1] * m[2];
  if (Math.abs(det) < 1e-12) return identity();
  const a = m[3] / det;
  const b = -m[1] / det;
  const c = -m[2] / det;
  const d = m[0] / det;
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
}

/** Rotation by `deg` (clockwise on screen) about (px, py): T(p)·R·T(-p). */
export function rotateAt(deg: number, px: number, py: number): Mat {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [c, s, -s, c, px - c * px + s * py, py - s * px - c * py];
}

export function scaleAt(sx: number, sy: number, px: number, py: number): Mat {
  return [sx, 0, 0, sy, px - sx * px, py - sy * py];
}

export function apply(m: Mat, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

const q4 = (v: number) => {
  const r = Math.round(v * 1e4) / 1e4;
  return r === 0 ? 0 : r;
};
const q3 = (v: number) => {
  const r = Math.round(v * 1e3) / 1e3;
  return r === 0 ? 0 : r;
};

/** Attribute string, rounded so unchanged poses produce identical strings (skip the write). */
export function matStr(m: Mat): string {
  return `matrix(${q4(m[0])} ${q4(m[1])} ${q4(m[2])} ${q4(m[3])} ${q3(m[4])} ${q3(m[5])})`;
}

/** CSS-style cubic-bezier easing x → y on [0, 1]. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sx = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sy = (t: number) => ((ay * t + by) * t + cy) * t;
  const dx = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i += 1) {
      const err = sx(t) - x;
      if (Math.abs(err) < 1e-6) return sy(t);
      const d = dx(t);
      if (Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    let lo = 0;
    let hi = 1;
    t = x;
    for (let i = 0; i < 30; i += 1) {
      const v = sx(t);
      if (Math.abs(v - x) < 1e-6) break;
      if (v < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return sy(t);
  };
}

/** E1–E7 (spec §6.1); index 0 is unused (hold). */
export const EASES: readonly ((x: number) => number)[] = [
  () => 0,
  cubicBezier(0.42, 0, 0.58, 1),
  cubicBezier(0.16, 1, 0.3, 1),
  cubicBezier(0.33, 0, 0.67, 0.33),
  cubicBezier(0.33, 0.67, 0.67, 1),
  cubicBezier(0.2, 0, 0, 1),
  cubicBezier(0.34, 1.56, 0.64, 1),
  cubicBezier(0.3, 0, 0.2, 1),
];

export const ease = (id: EaseId, x: number): number => (id === 0 ? 0 : EASES[id](x));

/** Value of a keyed track at `t` ms (clamped to its first/last key). */
export function sampleTrack(track: Track, t: number): number {
  const n = track.length;
  if (n === 0) return 0;
  if (t <= track[0][0]) return track[0][1];
  for (let i = 0; i < n - 1; i += 1) {
    const [t0, v0, e = 0] = track[i];
    const [t1, v1] = track[i + 1];
    if (t < t1) {
      if (e === 0 || t1 <= t0) return v0;
      return v0 + (v1 - v0) * EASES[e]((t - t0) / (t1 - t0));
    }
  }
  return track[n - 1][1];
}

export interface SpringState {
  x: number;
  v: number;
}

/**
 * Critically damped decay of an offset towards 0, exact for any dt (seconds), from
 * theorangeduck.com/page/spring-roll-call. Used for inertialization and target following.
 */
export function decayCritical(s: SpringState, halflife: number, dt: number): void {
  const y = (2 * Math.LN2) / Math.max(halflife, 1e-5);
  const j1 = s.v + s.x * y;
  const e = Math.exp(-y * dt);
  s.x = e * (s.x + j1 * dt);
  s.v = e * (s.v - j1 * y * dt);
}

/** Move `s` towards `goal` with the critical spring (goal treated as constant over dt). */
export function followCritical(s: SpringState, goal: number, halflife: number, dt: number): void {
  s.x -= goal;
  decayCritical(s, halflife, dt);
  s.x += goal;
}

/** Under-damped spring towards `goal` (0 < zeta < 1), exact closed form for constant goal over dt. */
export function followSpring(s: SpringState, goal: number, freqHz: number, zeta: number, dt: number): void {
  const w0 = 2 * Math.PI * freqHz;
  const yd = zeta * w0;
  const wd = w0 * Math.sqrt(Math.max(1 - zeta * zeta, 1e-6));
  const a = s.x - goal;
  const b = (s.v + yd * a) / wd;
  const e = Math.exp(-yd * dt);
  const c = Math.cos(wd * dt);
  const sn = Math.sin(wd * dt);
  s.x = goal + e * (a * c + b * sn);
  s.v = e * ((-yd * a + wd * b) * c + (-yd * b - wd * a) * sn);
}

/** mulberry32: small, fast, deterministic per seed. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Smooth saturation to ±limit (tanh), so followers ease into their limit instead of kinking. */
export const softClamp = (v: number, limit: number) => limit * Math.tanh(v / limit);
