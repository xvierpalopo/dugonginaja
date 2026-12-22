import type { MascotId } from '../types';
import { MOTION_PROFILES } from './engine/profiles';
import type { CharacterRig } from './engine/types';

/**
 * Body joints in SVG user units (viewBox 0 0 512 512), measured from layer bounding boxes of
 * `apps/english-app/public/mascot/svg/*.svg` (MOTION_SPEC_V1_2 §2.4; checked by test/pivots.test.ts):
 * - head: Neck top + 10 (skull base, hidden under Face_Base)
 * - torso: Torso bottom edge (breathing grows upward)
 * - shoulder*: centre of the Upper_Arm rounded top cap; elbow*: centre of the Forearm top cap
 * - wrist*: Hand_Mitten inner edge ∓ 1, top + 6 (hidden under the forearm cuff)
 * - hip*: Leg_Pant top centre, top + 5 (under the Pelvis); upper = (256, hip y)
 * - heel*: Shoe inner edge ∓ 5, y 478 (toe taps and pointed toes pivot here)
 * Face pivots (eyes, brows, mouth, blush) are measured at runtime by normalizeRigSvg (`data-box`).
 */
export const RIG_PROFILES: Record<MascotId, CharacterRig> = {
  nath: {
    motion: MOTION_PROFILES.nath,
    footPlantY: 460,
    parallax: { p: 3.2, qUp: 2.4, qDown: 2 },
    joints: {
      ground: [256, 480], upper: [256, 300], head: [256, 178], torso: [256, 336],
      shoulderL: [206.5, 213], shoulderR: [305.5, 213], elbowL: [199, 250], elbowR: [313, 250],
      wristL: [190, 314.3], wristR: [322, 314.3], hipL: [237, 300], hipR: [275, 300],
      heelL: [246, 478], heelR: [266, 478],
    },
  },
  jejes: {
    motion: MOTION_PROFILES.jejes,
    footPlantY: 460,
    parallax: { p: 2.6, qUp: 2.4, qDown: 2 },
    joints: {
      ground: [256, 480], upper: [256, 304.5], head: [256, 180], torso: [256, 337],
      shoulderL: [208, 215], shoulderR: [304, 215], elbowL: [200, 252], elbowR: [312, 252],
      wristL: [191.7, 314.9], wristR: [320.3, 314.9], hipL: [238, 304.5], hipR: [274, 304.5],
      heelL: [247, 478], heelR: [265, 478],
    },
  },
  vanvan: {
    motion: MOTION_PROFILES.vanvan,
    footPlantY: 460,
    parallax: { p: 3.6, qUp: 2.4, qDown: 2 },
    joints: {
      ground: [256, 480], upper: [256, 302.1], head: [256, 176], torso: [256, 337],
      shoulderL: [202, 209], shoulderR: [310, 209], elbowL: [193.5, 247], elbowR: [318.5, 247],
      wristL: [183.1, 312.1], wristR: [328.9, 312.1], hipL: [226.6, 302.1], hipR: [285.4, 302.1],
      heelL: [233, 478], heelR: [279, 478],
    },
  },
  zazam: {
    motion: MOTION_PROFILES.zazam,
    footPlantY: 460,
    parallax: { p: 3.6, qUp: 2.4, qDown: 2 },
    joints: {
      ground: [256, 480], upper: [256, 299.5], head: [256, 172], torso: [256, 331],
      shoulderL: [202, 204], shoulderR: [310, 204], elbowL: [194, 242], elbowR: [318, 242],
      wristL: [184.1, 307], wristR: [327.9, 307], hipL: [234, 299.5], hipR: [278, 299.5],
      heelL: [247, 478], heelR: [265, 478],
    },
  },
  // Floats instead of standing: no legs, no foot plant (MOTION_SPEC_V1_3 §6).
  dugong: {
    kind: 'aquatic',
    motion: MOTION_PROFILES.dugong,
    parallax: { p: 4, qUp: 3, qDown: 2.4 },
    joints: {
      ground: [251, 484], upper: [246, 250], torso: [232, 360], head: [262, 206],
      shoulderL: [178, 226], shoulderR: [355, 238], tail: [200, 340],
    },
    alias: {
      Body: 'Body_Group',
      Sclera_L: 'Eye_L_Sclera', Sclera_R: 'Eye_R_Sclera',
      Pupil_L: 'Eye_L_Pupil', Pupil_R: 'Eye_R_Pupil',
      Pupil_L_Look: 'Eye_L_Pupil', Pupil_R_Look: 'Eye_R_Pupil',
      Eyebrow_L: 'Brow_L', Eyebrow_R: 'Brow_R',
      Blush_L: 'Cheek_L', Blush_R: 'Cheek_R',
      Mouth: 'Mouth_Neutral',
      Mouth_Happy_Open: 'Mouth_Happy',
      Mouth_Focus_Press: 'Mouth_Thinking',
    },
  },
};
