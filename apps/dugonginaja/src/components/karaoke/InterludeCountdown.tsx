'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { POPOVER_ENTER, POPOVER_EXIT } from '@/lib/motion';
import { useKaraokePlayer, useKaraokeTime } from '../providers/KaraokePlayerProvider';

/** Pauses longer than this get a countdown. */
const LONG_GAP_SEC = 6;
/** The line before the pause is still being sung for a moment. */
const LINE_TAIL_SEC = 1.2;

/** "Mulai dalam 12 detik", over the lyrics so it never pushes a line. Renders on every clock tick, hence its own component. */
export function InterludeCountdown({ belowNote }: { belowNote: boolean }) {
  const { displayLines, trackMeta, offsetSec, tempoScale, activeLineIdx } = useKaraokePlayer();
  const clock = useKaraokeTime() * tempoScale + offsetSec;

  const next = displayLines[activeLineIdx + 1];
  const from = activeLineIdx >= 0 ? displayLines[activeLineIdx].timeSec + LINE_TAIL_SEC : 0;
  const gap = next ? next.timeSec - from : 0;
  const remaining = next ? next.timeSec - clock : 0;
  const shown =
    trackMeta.isSynced && gap + (activeLineIdx >= 0 ? LINE_TAIL_SEC : 0) > LONG_GAP_SEC && remaining > 0.2 && clock >= from;
  const filled = Math.min(3, Math.floor(Math.max(0, 1 - remaining / Math.max(1, gap)) * 3) + 1);

  return (
    <AnimatePresence>
      {shown ? (
        <motion.div
          key="interlude-countdown"
          data-testid="interlude-countdown"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: POPOVER_ENTER }}
          exit={{ opacity: 0, transition: POPOVER_EXIT }}
          className={`pointer-events-none absolute ${belowNote ? 'top-12' : 'top-2'} left-1/2 z-20 inline-flex -translate-x-1/2 items-center gap-2.5 whitespace-nowrap rounded-full border border-[var(--border-strong)] bg-[var(--bg)] px-4 py-2 text-[13px] text-[var(--accent)] select-none`}
        >
          <span className="inline-flex items-center gap-1.5" aria-hidden="true">
            {[1, 2, 3].map((dot) => (
              <span
                key={dot}
                className={`h-2 w-2 rounded-full bg-current transition-opacity duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none ${
                  dot <= filled ? 'opacity-100' : 'opacity-25'
                }`}
              />
            ))}
          </span>
          <span className="font-semibold tabular-nums">
            {activeLineIdx < 0 ? 'Mulai' : 'Lanjut'} dalam {Math.ceil(remaining)} detik
          </span>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
