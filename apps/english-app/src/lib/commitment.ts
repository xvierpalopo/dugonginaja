/** A promise to study a number of days in a row. Nothing here leaves the device. */
export type CommitmentDays = 7 | 14 | 30 | 50;
export type CommitmentMode = 'apresiasi' | 'taruhan';

export interface CommitmentPrize {
  xp: number;
  freezes: number;
  /** XP put aside at the start; `xp` includes it on the way back. */
  stake: number;
}
export interface Commitment {
  days: CommitmentDays;
  mode: CommitmentMode;
  /** Days with a finished lesson so far. */
  kept: number;
  /** The last day that counts as looked after. */
  anchor: string;
  /** Beku Streak used on the way. */
  saved: number;
  status: 'active' | 'won' | 'broken';
}
export interface CommitmentState {
  current: Commitment | null;
  /** The sheet offers itself once. */
  offered: boolean;
  /** Badges from Apresiasi: 7, 14 and 30 days. */
  medals: CommitmentDays[];
  /** Fifty days: the title “Dugong Setia”. */
  loyal: boolean;
}

export const COMMITMENT_DAYS: readonly CommitmentDays[] = [7, 14, 30, 50];
export const LOYAL_TITLE = 'Dugong Setia';
const PRIZES: Readonly<Record<CommitmentMode, Readonly<Record<CommitmentDays, CommitmentPrize>>>> = {
  apresiasi: {
    7: { xp: 100, freezes: 1, stake: 0 },
    14: { xp: 250, freezes: 1, stake: 0 },
    30: { xp: 600, freezes: 2, stake: 0 },
    50: { xp: 1000, freezes: 3, stake: 0 },
  },
  taruhan: {
    7: { xp: 100, freezes: 1, stake: 50 },
    14: { xp: 250, freezes: 2, stake: 100 },
    30: { xp: 600, freezes: 2, stake: 200 },
    50: { xp: 1000, freezes: 3, stake: 300 },
  },
};
export const prizeOf = (mode: CommitmentMode, days: CommitmentDays): CommitmentPrize => PRIZES[mode][days];
/** 7 → 14 → 30 → 50, and 50 again after that. */
export const nextDays = (days: CommitmentDays): CommitmentDays => COMMITMENT_DAYS[Math.min(COMMITMENT_DAYS.indexOf(days) + 1, COMMITMENT_DAYS.length - 1)];

export const emptyCommitment = (): CommitmentState => ({ current: null, offered: false, medals: [], loyal: false });

export function dayDifference(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 999;
  return Math.round((b - a) / 86_400_000);
}
const dayBefore = (iso: string) => new Date(Date.parse(`${iso}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

export interface StreakState {
  streakDays: number;
  streakFreezes: number;
  lastStudyDate: string | null;
  commitment: CommitmentState;
}

/**
 * Looks after the days that were missed. One Beku Streak covers one day, for the streak and the
 * promise together; without enough of them both stop.
 */
export function settleStreak<T extends StreakState>(state: T, today: string): T {
  const { commitment, lastStudyDate } = state;
  const active = commitment.current?.status === 'active' ? commitment.current : null;
  const missedStreak = lastStudyDate && state.streakDays > 0 ? Math.max(0, dayDifference(lastStudyDate, today) - 1) : 0;
  const missedPromise = active ? Math.max(0, dayDifference(active.anchor, today) - 1) : 0;
  if (missedStreak === 0 && missedPromise === 0) return state;

  const next: T = { ...state };
  let covered = 0;
  if (missedStreak > 0) {
    if (next.streakFreezes >= missedStreak) {
      next.streakFreezes -= missedStreak;
      next.lastStudyDate = dayBefore(today);
      covered = missedStreak;
    } else next.streakDays = 0;
  }
  if (active && missedPromise > 0) {
    if (covered < missedPromise && next.streakFreezes >= missedPromise) {
      next.streakFreezes -= missedPromise;
      covered = missedPromise;
    }
    const current: Commitment =
      covered >= missedPromise
        ? { ...active, anchor: dayBefore(today), saved: active.saved + missedPromise }
        : { ...active, status: 'broken' };
    next.commitment = { ...commitment, current };
  }
  return next;
}

/** A finished lesson: the first one of a day counts. */
export function keepPromise(state: CommitmentState, today: string): CommitmentState {
  const { current } = state;
  if (current?.status !== 'active' || (current.kept > 0 && dayDifference(current.anchor, today) <= 0)) return state;
  const kept = current.kept + 1;
  return { ...state, current: { ...current, kept, anchor: today, status: kept >= current.days ? 'won' : 'active' } };
}

export function promise(state: CommitmentState, days: CommitmentDays, mode: CommitmentMode, today: string, studiedToday: boolean): CommitmentState {
  return { ...state, offered: true, current: { days, mode, kept: studiedToday ? 1 : 0, anchor: today, saved: 0, status: 'active' } };
}

/** Puts a finished or broken promise away. What was earned stays. */
export function closePromise(state: CommitmentState): CommitmentState {
  const { current } = state;
  if (!current || current.status === 'active') return state;
  const won = current.status === 'won';
  const medal = won && current.mode === 'apresiasi' && current.days !== 50 && !state.medals.includes(current.days);
  return {
    ...state,
    current: null,
    medals: medal ? [...state.medals, current.days].sort((a, b) => a - b) : state.medals,
    loyal: state.loyal || (won && current.days === 50),
  };
}

export function sanitizeCommitment(raw: unknown, today: string): CommitmentState {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<CommitmentState>;
  const c = s.current;
  const isDays = (v: unknown): v is CommitmentDays => (COMMITMENT_DAYS as readonly unknown[]).includes(v);
  const whole = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0);
  const valid =
    c && isDays(c.days) && (c.mode === 'apresiasi' || c.mode === 'taruhan') && typeof c.anchor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.anchor) && Number.isFinite(Date.parse(c.anchor));
  const kept = valid ? whole(c.kept, c.days) : 0;
  return {
    current: valid
      ? {
          days: c.days,
          mode: c.mode,
          kept,
          // A clock that ran ahead must not freeze the promise in the future.
          anchor: c.anchor > today ? today : c.anchor,
          saved: whole(c.saved, 1000),
          status: kept >= c.days ? 'won' : c.status === 'broken' ? 'broken' : 'active',
        }
      : null,
    offered: s.offered === true,
    medals: Array.isArray(s.medals) ? COMMITMENT_DAYS.filter((d) => d !== 50 && s.medals!.includes(d)) : [],
    loyal: s.loyal === true,
  };
}

const fmt = new Intl.NumberFormat('id-ID');
/** “+100 XP, 1 Beku Streak, dan lencana”. */
export function prizeText(mode: CommitmentMode, days: CommitmentDays): string {
  const { xp, freezes } = prizeOf(mode, days);
  const extra = days === 50 ? `gelar ${LOYAL_TITLE}` : mode === 'apresiasi' ? 'lencana' : null;
  return extra ? `+${fmt.format(xp)} XP, ${freezes} Beku Streak, dan ${extra}` : `+${fmt.format(xp)} XP dan ${freezes} Beku Streak`;
}
