import type { LipSync } from './lipSync';
export type MascotId = 'nath' | 'jejes' | 'vanvan' | 'zazam' | 'dugong';

export type MascotExpression =
  | 'idle'
  | 'listening'
  | 'speaking'
  | 'happy'
  | 'encourage'
  | 'retry'
  | 'thinking'
  | 'oops'
  | 'streak'
  | 'victory-dance'
  | 'victory-sway';

export type MascotState = MascotExpression;

export interface MascotPalette {
  primary: string;
  secondary: string;
  accent: string;
  ink: string;
}

/**
 * Swap-in rig metadata for FigCraft SVG layers and Rive `.riv` state machines.
 * Set `rivAvailable: true` once the character's `.riv` asset is placed in `public/mascot/rive/`.
 */
export interface MascotRigConfig {
  id: MascotId;
  displayName: string;
  role: string;
  palette: MascotPalette;
  rivSrc?: string;
  svgSrc?: string;
  stateMachine?: string;
  rivAvailable?: boolean;
}

export interface MascotProps {
  character: MascotId;
  state?: MascotExpression;
  /** Box side in px. The figure fills about 90% of its height. */
  size?: number;
  /** Box side from 1024 px viewport width up; default `size`. */
  sizeLg?: number;
  className?: string;
  ariaLabel?: string;
  reducedMotion?: boolean;
  lookX?: number;
  lookY?: number;
  /** Spontaneous idle quirks (default true). Turn off where the mascot must not distract. */
  quirks?: boolean;
  /** While idle, show what this character likes to do: read, hum, swim, focus, chill. */
  activity?: boolean;
  /** Count of taps; every change plays the four-phase reaction. */
  poke?: number;
  /** When a beat of the song falls, on the clock of `performance.now()`; the victory dance lines up with it. */
  beatAt?: number | null;
  /** Moves the mouth along with a voice or a speech bubble. */
  lipSync?: LipSync;
  rigConfig?: Partial<MascotRigConfig>;
}

export const MASCOT_IDS: readonly MascotId[] = ['nath', 'jejes', 'vanvan', 'zazam', 'dugong'];

export const MASCOT_EXPRESSIONS: readonly MascotExpression[] = [
  'idle',
  'listening',
  'speaking',
  'happy',
  'encourage',
  'retry',
  'thinking',
  'oops',
  'streak',
  'victory-dance',
  'victory-sway',
];

export const MASCOT_EXPRESSION_INDEX: Record<MascotExpression, number> = {
  idle: 0,
  listening: 1,
  speaking: 2,
  happy: 3,
  encourage: 4,
  retry: 5,
  thinking: 6,
  oops: 7,
  streak: 8,
  'victory-dance': 9,
  'victory-sway': 10,
};

export const MASCOT_RIGS: Record<MascotId, MascotRigConfig> = {
  nath: {
    id: 'nath',
    displayName: 'Nath',
    role: 'Hangat dan suka nyanyi',
    palette: {
      primary: '#38BDF8',
      secondary: '#1D4ED8',
      accent: '#FDCB00',
      ink: '#071B2B',
    },
    svgSrc: '/mascot/svg/nath.svg',
    rivSrc: '/mascot/rive/nath.riv',
    stateMachine: 'MascotSM',
    rivAvailable: false,
  },
  jejes: {
    id: 'jejes',
    displayName: 'Jejes',
    role: 'Tegas, tapi peduli',
    palette: {
      primary: '#FB923C',
      secondary: '#C2410C',
      accent: '#FDCB00',
      ink: '#1C1917',
    },
    svgSrc: '/mascot/svg/jejes.svg',
    rivSrc: '/mascot/rive/jejes.riv',
    stateMachine: 'MascotSM',
    rivAvailable: false,
  },
  vanvan: {
    id: 'vanvan',
    displayName: 'Vanvan',
    role: 'Santai, suka bercanda',
    palette: {
      primary: '#22C5B8',
      secondary: '#0E7490',
      accent: '#FDCB00',
      ink: '#071B2B',
    },
    svgSrc: '/mascot/svg/vanvan.svg',
    rivSrc: '/mascot/rive/vanvan.riv',
    stateMachine: 'MascotSM',
    rivAvailable: false,
  },
  zazam: {
    id: 'zazam',
    displayName: 'Zazam',
    role: 'Tenang dan teliti',
    palette: {
      primary: '#A78BFA',
      secondary: '#6D28D9',
      accent: '#FDCB00',
      ink: '#1E1B4B',
    },
    svgSrc: '/mascot/svg/zazam.svg',
    rivSrc: '/mascot/rive/zazam.riv',
    stateMachine: 'MascotSM',
    rivAvailable: false,
  },
  dugong: {
    id: 'dugong',
    displayName: 'Dugong',
    role: 'Tuan rumah dari laut',
    palette: {
      primary: '#5B8FB9',
      secondary: '#3E6D96',
      accent: '#F4978E',
      ink: '#071B2B',
    },
    svgSrc: '/mascot/svg/dugong.svg',
    stateMachine: 'MascotSM',
    rivAvailable: false,
  },
};
