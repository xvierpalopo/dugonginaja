'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { FlowImage } from '@/components/FlowImage';
import { useLearning } from '@/components/providers/LearningProvider';
import { SongCard } from '@/components/victory/SongCard';
import { VictoryStage } from '@/components/victory/VictoryStage';
import { useOverlay } from '@/hooks/useOverlay';
import { celebrationStore, endCelebration, type Celebration } from '@/lib/celebration';
import { POPOVER_EXIT, VIEW_ENTER } from '@/lib/motion';
import { t } from '@/lib/i18n';

function Moment({ what }: { what: Celebration }) {
  const { mascotId } = useLearning();
  const ref = useRef<HTMLDivElement>(null);
  useOverlay(true, () => endCelebration(), ref);
  return (
    <motion.div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-labelledby="celebration-title"
      tabIndex={-1}
      data-testid="celebration"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: VIEW_ENTER }}
      exit={{ opacity: 0, transition: POPOVER_EXIT }}
      className="fixed inset-0 z-50 flex flex-col bg-[var(--bg)] text-[var(--ink)] outline-none"
    >
      <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-[460px] flex-col items-center justify-center gap-4 px-4 py-5 text-center">
          <VictoryStage character={mascotId} moment="triumph" size={300} sizeLg={330} />
          <div className="flex items-center gap-4 text-left">
            <FlowImage name={what.art} height={72} className="stat-pop" />
            <div>
              <h2 id="celebration-title" className="text-[24px] leading-tight font-bold">{what.title}</h2>
              <p className="mt-1 text-[16px] leading-snug text-[var(--ink-muted)] tabular-nums">{what.note}</p>
            </div>
          </div>
          <SongCard character={mascotId} />
        </div>
      </div>
      <div className="shrink-0 border-t-2 border-[var(--line)] pb-[env(safe-area-inset-bottom,0px)]">
        <div className="mx-auto w-full max-w-[480px] px-4 py-4">
          <button type="button" onClick={() => endCelebration()} className="tactile-primary h-12.5 w-full rounded-2xl text-[16px] font-bold tracking-[0.05em] uppercase">
            {t('common.next')}
          </button>
        </div>
      </div>
    </motion.div>
  );
}

/** A gold chest, a higher league, a kept promise: the companion takes the whole screen. Mounted once. */
export function CelebrationLayer() {
  const what = useSyncExternalStore(celebrationStore.subscribe, celebrationStore.get, () => null);
  const pathname = usePathname();
  useEffect(
    () => () => {
      if (celebrationStore.get()) endCelebration({ left: true });
    },
    [pathname]
  );
  return <AnimatePresence>{what ? <Moment key={what.title} what={what} /> : null}</AnimatePresence>;
}
