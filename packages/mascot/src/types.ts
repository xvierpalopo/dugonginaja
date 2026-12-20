export type MascotId = 'vanvan' | 'grivin' | 'jejes' | 'zazam';

export type MascotExpression =
  | 'idle'
  | 'listening'
  | 'speaking'
  | 'happy'
  | 'encourage'
  | 'retry';

export type MascotState = MascotExpression;

export interface MascotPalette {
  primary: string;
  secondary: string;
  accent: string;
  ink: string;
}

/**
 * Swap-in rig metadata so future FigCraft SVG layers or Rive `.riv` state machines
 * can replace the lightweight placeholder without changing caller code.
 */
export interface MascotRigConfig {
  id: MascotId;
  displayName: string;
  role: string;
  palette: MascotPalette;
  rivSrc?: string;
  svgSrc?: string;
  stateMachine?: string;
}

export interface MascotProps {
  character: MascotId;
  state?: MascotExpression;
  size?: number;
  className?: string;
  ariaLabel?: string;
  reducedMotion?: boolean;
  rigConfig?: Partial<MascotRigConfig>;
}

export const MASCOT_IDS: readonly MascotId[] = ['vanvan', 'grivin', 'jejes', 'zazam'];

export const MASCOT_EXPRESSIONS: readonly MascotExpression[] = [
  'idle',
  'listening',
  'speaking',
  'happy',
  'encourage',
  'retry',
];

export const MASCOT_RIGS: Record<MascotId, MascotRigConfig> = {
  vanvan: {
    id: 'vanvan',
    displayName: 'Vanvan',
    role: 'Coach pelafalan',
    palette: {
      primary: '#22C5B8',
      secondary: '#0E7490',
      accent: '#FDE68A',
      ink: '#0F172A',
    },
  },
  grivin: {
    id: 'grivin',
    displayName: 'Grivin',
    role: 'Teman latihan mendengar',
    palette: {
      primary: '#38BDF8',
      secondary: '#1D4ED8',
      accent: '#BAE6FD',
      ink: '#0F172A',
    },
  },
  jejes: {
    id: 'jejes',
    displayName: 'Jejes',
    role: 'Pemandu kosakata',
    palette: {
      primary: '#FB923C',
      secondary: '#C2410C',
      accent: '#FFEDD5',
      ink: '#1C1917',
    },
  },
  zazam: {
    id: 'zazam',
    displayName: 'Zazam',
    role: 'Penguji ritme kalimat',
    palette: {
      primary: '#A78BFA',
      secondary: '#6D28D9',
      accent: '#EDE9FE',
      ink: '#1E1B4B',
    },
  },
};
