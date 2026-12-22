/**
 * Trouser legs with a knee (v1.8). The artwork has one straight piece per leg; bending bows it outwards
 * at the knee, by as much as the hip came closer to the foot, so the leg keeps its length.
 */
import type { Point } from './types';

/** The outline of one trouser leg: `M C L C L C L Z`, thirteen points in figure units. */
export type PantShape = readonly Point[];
export const PANT_POINTS = 13;
/** Units a knee can travel. Further out the trousers would look like hoops. */
export const KNEE_MAX = 34;

/** How far the knee sits off the line from hip to foot: the height of a triangle with two equal shins. */
export function kneeBow(length: number, distance: number): number {
  const bow = Math.sqrt(Math.max(0, length * length - distance * distance)) / 2;
  // Soft limit, so a deep squat never folds the leg over.
  return bow <= KNEE_MAX * 0.7 ? bow : KNEE_MAX - KNEE_MAX * 0.3 * Math.exp((KNEE_MAX * 0.7 - bow) / (KNEE_MAX * 0.3));
}

const n = (v: number) => Math.round(v * 10) / 10;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Share of the leg above and below the knee that is part of the curve. */
const SOFT = 0.15;

/** `bow` in units: positive to the right, negative to the left, 0 = the original outline. */
export function pantPath(p: PantShape, bow: number): string {
  const at = ([x, y]: Point) => `${n(x)} ${n(y)}`;
  const slope = Math.abs(bow) / (Math.abs(p[4][1] - p[3][1]) / 2 || 1);
  // Pushed sideways a leg gets thinner than it is; this gives the cloth back.
  const cloth = Math.sqrt(1 + slope * slope) - 1;
  /** A point of one edge, `t` from hip (0) to hem (1). */
  const edge = (from: Point, to: Point, t: number, out: 1 | -1): Point => {
    const near = 1 - Math.abs(t - 0.5) * 2;
    const half = mix(p[3][0] - p[0][0], p[4][0] - p[11][0], t) / 2;
    return [mix(from[0], to[0], t) + bow * near + out * half * cloth * near, mix(from[1], to[1], t)];
  };
  const side = (from: Point, to: Point, out: 1 | -1) => {
    if (bow === 0) return `L${at(to)}`;
    return `L${at(edge(from, to, 0.5 - SOFT, out))}Q${at(edge(from, to, 0.5, out))} ${at(edge(from, to, 0.5 + SOFT, out))}L${at(to)}`;
  };
  return (
    `M${at(p[0])}C${at(p[1])} ${at(p[2])} ${at(p[3])}${side(p[3], p[4], 1)}` +
    `C${at(p[5])} ${at(p[6])} ${at(p[7])}L${at(p[8])}C${at(p[9])} ${at(p[10])} ${at(p[11])}${side(p[11], p[12], -1)}Z`
  );
}

/** The fold in the cloth on the inside of a bent knee. */
export function creasePath(p: PantShape, bow: number): string {
  const y = mix(p[3][1], p[4][1], 0.5);
  const [left, right] = [mix(p[0][0], p[11][0], 0.5) + bow, mix(p[3][0], p[4][0], 0.5) + bow];
  const inner = bow < 0 ? right : left;
  const into = bow < 0 ? -1 : 1;
  return `M${n(inner)} ${n(y - 1)}Q${n(inner + into * 8)} ${n(y - 3)} ${n(inner + into * 16)} ${n(y + 4)}`;
}
