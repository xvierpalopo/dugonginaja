import type { CommitmentDays } from './commitment';
import { createStore } from './store';

/** The streak sheet: closed, or open with this many days chosen. */
export const streakSheet = createStore<{ days: CommitmentDays; next?: boolean } | null>(null);
export const openStreakSheet = (days: CommitmentDays = 7, next = false): void => streakSheet.set({ days, next });
