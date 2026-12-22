'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { AnimatePresence } from 'framer-motion';
import { useLearning } from '@/components/providers/LearningProvider';
import { PromiseScreen } from '@/components/streak/PromiseScreen';
import { StreakStatus } from '@/components/streak/StreakStatus';
import { usePromiseClaim } from '@/hooks/usePromiseClaim';
import { closeStreakScreen, openPromise, openStreak, streakScreen } from '@/lib/streak-screen';

/** The streak and the promise, each on a whole screen. Mounted once; anything may open them. */
export function StreakScreens() {
  const open = useSyncExternalStore(streakScreen.subscribe, streakScreen.get, () => null);
  const { hydrated, progress } = useLearning();
  const claim = usePromiseClaim();
  const pathname = usePathname();
  const broken = hydrated && progress.commitment.current?.status === 'broken';
  // A broken promise is worth a kind word, once, when the learner is back on the path.
  useEffect(() => {
    if (broken && pathname === '/learn') openPromise();
  }, [broken, pathname]);

  return (
    <AnimatePresence>
      {open?.view === 'streak' ? (
        <StreakStatus
          key="streak"
          onClose={closeStreakScreen}
          onChoose={() => openPromise()}
          onClaim={() => {
            closeStreakScreen();
            claim(() => {});
          }}
        />
      ) : open ? (
        <PromiseScreen key="promise" first={open.days} next={open.next} bet={open.bet} onClose={closeStreakScreen} onStarted={openStreak} />
      ) : null}
    </AnimatePresence>
  );
}
