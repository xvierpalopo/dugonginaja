'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { pauseAfter } from '@/lib/lyrics/word-timing';
import { POPOVER_ENTER, POPOVER_EXIT } from '@/lib/motion';
import { useKaraokePlayer, useKaraokeTime } from '../providers/KaraokePlayerProvider';

/** An intro shorter than this starts without a countdown. */
const LONG_INTRO_SEC = 6;

/** "Mulai dalam 12 detik", in the strip above the lyrics. Renders on every clock tick, hence its own component. */
export function InterludeCountdown() {
  const { displayLines, trackMeta, offsetSec, tempoScale, activeLineIdx } = useKaraokePlayer();
  const clock = useKaraokeTime() * tempoScale + offsetSec;

  const next = displayLines[activeLineIdx + 1];
  const intro = next && next.timeSec > LONG_INTRO_SEC ? { fromSec: 0, toSec: next.timeSec } : null;
  const pause = !next ? null : activeLineIdx >= 0 ? pauseAfter(displayLines[activeLineIdx], next.timeSec) : intro;
  const remaining = pause ? pause.toSec - clock : 0;
  const shown = trackMeta.isSynced && pause !== null && remaining > 0.2 && clock >= pause.fromSec;
  const filled = pause ? Math.min(3, Math.floor(Math.max(0, 1 - remaining / (pause.toSec - pause.fromSec)) * 3) + 1) : 0;

  return (
    <AnimatePresence>
      {shown ? (
        <motion.div
          key="interlude-countdown"
          data-testid="interlude-countdown"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: POPOVER_ENTER }}
          exit={{ opacity: 0, transition: POPOVER_EXIT }}
          className="inline-flex items-center gap-2.5 text-[var(--accent)] select-none"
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
