import type { CSSProperties } from 'react';
import type { MascotId } from '../types';

/**
 * Joint pivots in SVG user units (viewBox 0 0 512 512), derived from per-layer bounding boxes of
 * `apps/english-app/public/mascot/svg/*.svg` (not guessed):
 * - head: Neck top + 10 (skull base, hidden under Face_Base)
 * - torso: Torso bottom edge (breathing grows upward)
 * - shoulder*: centre of the Upper_Arm rounded top cap (outer edge ∓16, top +15)
 * - elbow*: centre of the Forearm rounded top cap (outer edge ∓13, top +13)
 * - eye*: Sclera bbox centre (blink collapses here)
 * - brow*: Eyebrow bbox centre
 * - mouth: Mouth top-centre (smile corners stay put, the curve opens downward)
 * Re-derive if the SVG artwork moves.
 */
type Point = readonly [number, number];

interface RigPivots {
  ground: Point;
  head: Point;
  torso: Point;
  shoulderL: Point;
  shoulderR: Point;
  elbowL: Point;
  elbowR: Point;
  eyeL: Point;
  eyeR: Point;
  browL: Point;
  browR: Point;
  mouth: Point;
}

export const RIG_PIVOTS: Record<MascotId, RigPivots> = {
  nath: {
    ground: [256, 480], head: [256, 178], torso: [256, 336],
    shoulderL: [206.5, 213], shoulderR: [305.5, 213], elbowL: [199, 250], elbowR: [313, 250],
    eyeL: [231, 130], eyeR: [281, 130], browL: [231.5, 107.5], browR: [280.5, 107.5],
    mouth: [256, 159],
  },
  jejes: {
    ground: [256, 480], head: [256, 180], torso: [256, 337],
    shoulderL: [208, 215], shoulderR: [304, 215], elbowL: [200, 252], elbowR: [312, 252],
    eyeL: [231, 131.5], eyeR: [281, 131.5], browL: [231.5, 109], browR: [280.5, 109],
    mouth: [257.5, 158],
  },
  vanvan: {
    ground: [256, 480], head: [256, 176], torso: [256, 337],
    shoulderL: [202, 209], shoulderR: [310, 209], elbowL: [193.5, 247], elbowR: [318.5, 247],
    eyeL: [231, 127.5], eyeR: [281.5, 127.5], browL: [231, 102.5], browR: [281.5, 102.5],
    mouth: [256, 156],
  },
  zazam: {
    ground: [256, 480], head: [256, 172], torso: [256, 331],
    shoulderL: [202, 204], shoulderR: [310, 204], elbowL: [194, 242], elbowR: [318, 242],
    eyeL: [230, 123.5], eyeR: [282, 123.5], browL: [231, 100.5], browR: [281.5, 100.5],
    mouth: [256, 151.5],
  },
};

const VAR_NAMES: Record<keyof RigPivots, string> = {
  ground: '--o-ground',
  head: '--o-head',
  torso: '--o-torso',
  shoulderL: '--o-sh-l',
  shoulderR: '--o-sh-r',
  elbowL: '--o-el-l',
  elbowR: '--o-el-r',
  eyeL: '--o-eye-l',
  eyeR: '--o-eye-r',
  browL: '--o-br-l',
  browR: '--o-br-r',
  mouth: '--o-mouth',
};

const cache = new Map<MascotId, CSSProperties>();

/** CSS custom properties (`transform-origin` values in user units) for one character. */
export function pivotVars(character: MascotId): CSSProperties {
  let vars = cache.get(character);
  if (!vars) {
    const pivots = RIG_PIVOTS[character];
    const entries = (Object.keys(VAR_NAMES) as (keyof RigPivots)[]).map((key) => [
      VAR_NAMES[key],
      `${pivots[key][0]}px ${pivots[key][1]}px`,
    ]);
    vars = Object.fromEntries(entries) as CSSProperties;
    cache.set(character, vars);
  }
  return vars;
}
