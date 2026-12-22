import { useCallback } from 'react';
import { useLearning } from '@/components/providers/LearningProvider';
import { celebrate } from '@/lib/celebration';
import { nextDays, prizeText } from '@/lib/commitment';
import { openPromise } from '@/lib/streak-screen';
import { t } from '@/lib/i18n';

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
          title: t('promise.kept', { n: days }),
          note: prizeText(mode, days),
          onDone: () => {
            then();
            openPromise({ days: nextDays(days), next: true });
          },
        },
        'league'
      );
      return true;
    },
    [current, mascotId, claimPromise]
  );
}
