import type { CommitmentDays } from './commitment';
import { createStore } from './store';

export type StreakView =
  | { view: 'streak' }
  /** `next`: a promise was just kept. `bet`: start with XP at stake, when there is enough of it. */
  | { view: 'promise'; days: CommitmentDays; next: boolean; bet: boolean };

/** Which of the two streak screens is open. */
export const streakScreen = createStore<StreakView | null>(null);
export const openStreak = (): void => streakScreen.set({ view: 'streak' });
export const openPromise = ({ days = 7, next = false, bet = false }: { days?: CommitmentDays; next?: boolean; bet?: boolean } = {}): void =>
  streakScreen.set({ view: 'promise', days, next, bet });
export const closeStreakScreen = (): void => streakScreen.set(null);
