/**
 * Jacket arms (v1.7). One sleeve per arm, bent like a hose around the elbow, instead of two stiff
 * capsules whose ends stuck out of the joint. Angles here count outwards from the body on both sides.
 */
import type { Point } from './types';

/** Degrees a joint can reach, with a soft stop. Elbows fold in front of the body further than away from it. */
export const ARM_LIMITS = {
  shoulder: [-24, 156],
  elbow: [-158, 96],
  wrist: [-38, 38],
} as const satisfies Record<string, readonly [number, number]>;
const KNEE = 8;

/** Unchanged inside the range, then eases towards the limit and never passes it, overshoot included. */
export function limitJoint(v: number, [lo, hi]: readonly [number, number]): number {
  if (v > hi - KNEE) return hi - KNEE * Math.exp((hi - KNEE - v) / KNEE);
  if (v < lo + KNEE) return lo + KNEE * Math.exp((v - lo - KNEE) / KNEE);
  return v;
}

const fade = (from: number, to: number, v: number) => {
  const x = Math.min(1, Math.max(0, (Math.abs(v) - from) / (to - from)));
  return 1 - x * x * (3 - 2 * x);
};
/** 1 for an arm that just hangs, 0 once it is raised or folded. */
export const hanging = (shoulder: number, elbow: number) => fade(20, 60, shoulder) * fade(14, 50, elbow);
/** Share of the elbow bend the upper arm moves out, so a relaxed arm keeps its distance from the jacket. */
export const RELAX_OUT = 0.55;

/** Measured from the artwork: cap radii at shoulder, elbow and cuff, and the middle of the cuff. */
export interface ArmShape {
  readonly radii: readonly [number, number, number];
  readonly cuff: Point;
}

interface Ring {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Circles along the middle of the sleeve, shoulder to cuff. The elbow is a curve, not a corner. */
export function sleeveRings(s: Point, e: Point, c: Point, [r0, r1, r2]: ArmShape['radii']): Ring[] {
  const upper = Math.hypot(e[0] - s[0], e[1] - s[1]);
  const fore = Math.hypot(c[0] - e[0], c[1] - e[1]);
  // A wide curve for an open arm; a folded one keeps its elbow where the joint is.
  const cos = ((e[0] - s[0]) * (c[0] - e[0]) + (e[1] - s[1]) * (c[1] - e[1])) / (upper * fore || 1);
  const open = 0.3 + 0.7 * fade(45, 130, (Math.acos(Math.min(1, Math.max(-1, cos))) * 180) / Math.PI);
  const a = 0.58 * upper * open;
  const b = 0.36 * fore * open;
  const A: Point = [mix(e[0], s[0], a / upper), mix(e[1], s[1], a / upper)];
  const B: Point = [mix(e[0], c[0], b / fore), mix(e[1], c[1], b / fore)];
  const rA = mix(r1, r0, a / upper);
  const rB = mix(r1, r2, b / fore);
  const rings: Ring[] = [{ x: s[0], y: s[1], r: r0 }];
  for (let i = 0; i <= 5; i += 1) {
    const t = i / 5;
    const u = 1 - t;
    rings.push({
      x: u * u * A[0] + 2 * u * t * e[0] + t * t * B[0],
      y: u * u * A[1] + 2 * u * t * e[1] + t * t * B[1],
      r: mix(rA, rB, t),
    });
  }
  rings.push({ x: c[0], y: c[1], r: r2 });
  return rings;
}

const n = (v: number) => Math.round(v * 10) / 10;
const CORNER = 2.6;

/** Every piece runs the same way round, so overlaps never cancel out into holes. */
export function sleevePath(rings: readonly Ring[]): string {
  let d = '';
  for (let i = 0; i < rings.length - 1; i += 1) {
    const p = rings[i];
    const q = rings[i + 1];
    const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const ux = (q.x - p.x) / len;
    const uy = (q.y - p.y) / len;
    const at = (o: Ring, side: number, along = 0) => `${n(o.x - uy * side + ux * along)} ${n(o.y + ux * side + uy * along)}`;
    d += `M${at(p, p.r)}`;
    d +=
      i < rings.length - 2
        ? `L${at(q, q.r)}A${n(q.r)} ${n(q.r)} 0 0 0 ${at(q, -q.r)}`
        : `L${at(q, q.r, -CORNER)}Q${at(q, q.r)} ${at(q, q.r - CORNER)}L${at(q, CORNER - q.r)}Q${at(q, -q.r)} ${at(q, -q.r, -CORNER)}`;
    d += `L${at(p, -p.r)}A${n(p.r)} ${n(p.r)} 0 0 0 ${at(p, p.r)}Z`;
  }
  return d;
}
