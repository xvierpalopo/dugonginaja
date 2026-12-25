'use client';

import { SpeakerIcon, TurtleIcon } from '@/components/icons';
import { t } from '@/lib/i18n';
import { SLOW, type SpeechSpeed } from '@/lib/speech';

/** Two big buttons instead of a sentence: this question is for the ear alone. */
export function EarPrompt({ speed, pace, onSpeak }: { speed: SpeechSpeed | null; pace: SpeechSpeed; onSpeak: (speed: SpeechSpeed) => void }) {
  return (
    <div data-testid="ear-prompt" className="flex items-end gap-3 py-1.5">
      <button
        type="button"
        data-sound="none"
        data-playing={speed === pace ? '' : undefined}
        onClick={() => onSpeak(pace)}
        aria-label={t('common.listenAria')}
        className="ear-btn tactile-primary inline-flex h-20 w-20 items-center justify-center rounded-3xl sm:h-24 sm:w-24"
      >
        <SpeakerIcon className="h-11 w-11" />
      </button>
      {pace === SLOW ? null : (
        <button
          type="button"
          data-sound="slow"
          data-playing={speed === SLOW ? '' : undefined}
          onClick={() => onSpeak(SLOW)}
          aria-label={t('common.listenSlowly')}
          className="ear-btn tactile-secondary inline-flex h-14 w-14 items-center justify-center rounded-2xl"
        >
          <TurtleIcon className="h-8 w-8" />
        </button>
      )}
    </div>
  );
}
