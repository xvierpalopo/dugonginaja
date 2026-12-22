/**
 * Aquatic body (MOTION_SPEC_V1_3 §6): a buoyant dugong with a forked fluke, two flippers and a big
 * snout. The driver owns state blending, look and the face; this module only places body layers.
 */
import { chain, clamp, rotateAt, scaleAt, translate, type Mat } from './math';
import type { Channel, CharacterRig } from './types';

export interface AquaticFrame {
  c: (ch: Channel) => number;
  write: (name: string, m: Mat) => void;
  rig: CharacterRig;
  /** Tail angle after its spring (deg). */
  tail: number;
  /** Head turn in units (0 at LOD S). */
  sx: number;
  sy: number;
  head: Mat;
  upper: Mat;
}

const LID_LOW_TRAVEL = 9;

export function writeAquaticBody({ c, write, rig, tail, sx, sy, head, upper }: AquaticFrame): void {
  const J = rig.joints;
  const torso = J.torso ?? [232, 360];
  const body = chain(upper, scaleAt(1, c('torso.sy'), torso[0], torso[1]));
  write('Torso_Base', body);
  write('Belly', body);
  if (J.tail) {
    // A swinging fluke also turns away from the viewer: narrow it a little at the extremes.
    const turn = 1 - 0.05 * clamp(Math.abs(tail) / 20, 0, 1);
    write('Tail_Fluke', chain(upper, rotateAt(tail, J.tail[0], J.tail[1]), scaleAt(turn, 1, J.tail[0], J.tail[1])));
  }
  for (const side of ['L', 'R'] as const) {
    const p = J[`shoulder${side}`];
    if (!p) continue;
    const rot = c(`arm${side}.rot`);
    // Folding inwards, the flipper also slides over the belly so both tips can meet below the mouth.
    const fold = clamp(((side === 'L' ? -rot : rot) - 30) / 55, 0, 1);
    const reach = translate((side === 'L' ? 30 : -36) * fold, (side === 'L' ? 10 : 30) * fold);
    write(`Flipper_${side}`, chain(upper, reach, rotateAt(rot, p[0], p[1])));
  }
  write('Head_Snout', head);
  // The snout sticks out of the face: it travels further than the eyes when the head turns.
  write('Snout', translate(sx * 1.7 + c('snout.tx'), sy * 1.6 + c('snout.ty')));
  write('Nostrils', translate(sx * 0.4 + c('snout.tx') * 0.35, sy * 0.4 + Math.min(0, c('snout.ty')) * 0.5));
  write('Head_Highlight', translate(sx * -0.35, sy * -0.3));
  const low = translate(0, -LID_LOW_TRAVEL * clamp(c('lidLow'), 0, 1));
  write('Lid_L_Low', low);
  write('Lid_R_Low', low);
}
