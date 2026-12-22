import { useCallback } from 'react';
import { useLearning } from '@/components/providers/LearningProvider';
import { celebrate } from '@/lib/celebration';
import { nextDays, prizeText } from '@/lib/commitment';
import { openStreakSheet } from '@/lib/streak-sheet';

/** Pays out a kept promise with the trophy and the dance, then offers the next length. Call it from a tap. */
export function usePromiseClaim(): (then: () => void) => boolean {
  const { mascotId, progress, claimPromise } = useLearning();
  const { current } = progress.commitment;
  return useCallback(
    (then) => {
      if (current?.status !== 'won') return false;
      const { days, mode } = current;
      claimPromise();
      celebrate(
        mascotId,
        {
          art: 'piala',
          title: `${days} hari, tuntas!`,
          note: prizeText(mode, days),
          onDone: () => {
            then();
            openStreakSheet(nextDays(days), true);
          },
        },
        'league'
      );
      return true;
    },
    [current, mascotId, claimPromise]
  );
}
