'use client';

import { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { MASCOT_RIGS, Mascot, type MascotId } from '@dugongin/mascot';
import { useLearning } from '@/components/providers/LearningProvider';
import { Confetti } from '@/components/victory/Confetti';
import { useVictory } from '@/hooks/useVictory';
import { nextMascotLine, type MascotLineTrigger } from '@/lib/mascot-lines';
import { stopSpeech } from '@/lib/speech';

/** The companion dances to its song. Its line stands in the bubble; nothing talks over the music. */
export function VictoryStage({ character, moment, size = 262, sizeLg = 290 }: { character: MascotId; moment: MascotLineTrigger; size?: number; sizeLg?: number }) {
  const { course } = useLearning();
  const { run, phase, paused, beatAt } = useVictory();
  const reduced = useReducedMotion();
  // One line per visit; a replay repeats it.
  const [line] = useState(() => nextMascotLine(character, moment, course.id).text);
  useEffect(() => stopSpeech(), []);

  const state = reduced ? 'victory-dance' : paused || phase === 'done' ? 'idle' : phase === 'outro' ? 'victory-sway' : 'victory-dance';
  return (
    <div data-testid="victory-stage" data-phase={phase} className="relative flex flex-col items-center">
      <p data-testid="victory-bubble" className="victory-bubble relative z-10 w-fit max-w-[280px] rounded-2xl border-2 border-[var(--bubble-border)] bg-[var(--surface-elevated)] px-4 py-2.5 text-center text-[17px] leading-snug font-bold text-balance">
        <span className="sr-only">{MASCOT_RIGS[character].displayName}: </span>
        {line}
      </p>
      <div className="victory-figure relative -mb-1">
        {run > 0 ? <Confetti run={run} character={character} /> : null}
        <span aria-hidden="true" className="sparkle top-[16%] left-[4%]" />
        <span aria-hidden="true" className="sparkle top-[30%] right-[3%] [animation-delay:700ms]" />
        <span aria-hidden="true" className="sparkle bottom-[26%] left-[10%] [animation-delay:1300ms]" />
        <Mascot character={character} state={state} size={size} sizeLg={sizeLg} quirks={false} beatAt={beatAt} />
      </div>
    </div>
  );
}
