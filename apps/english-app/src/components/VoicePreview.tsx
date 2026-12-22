'use client';

import { useState } from 'react';
import { MASCOT_RIGS, type MascotId } from '@dugongin/mascot';
import { SpeakerIcon } from '@/components/icons';
import { useLearning } from '@/components/providers/LearningProvider';
import { phraseLangFor, speechLocaleFor } from '@/data/courses/registry';
import { getLessons, soundOf } from '@/data/curriculum';
import { useVoiceMissing } from '@/hooks/useVoice';
import { MASCOT_INTRO } from '@/lib/mascot-lines';
import { speakText } from '@/lib/speech';
import { intlLocale, t, tr } from '@/lib/i18n';

/** Lets the learner hear a character: in the language of the app, or in the course language when that voice is missing. */
export function VoicePreview({ character, className = '' }: { character: MascotId; className?: string }) {
  const { course, accent } = useLearning();
  const [playing, setPlaying] = useState(false);
  const courseLocale = speechLocaleFor(phraseLangFor(course.id, accent));
  const noOwn = useVoiceMissing(intlLocale());
  const noCourse = useVoiceMissing(courseLocale);
  if (noOwn && noCourse) return null;

  const play = () => {
    const quiet = () => setPlaying(false);
    const text = noOwn ? getLessons(course.id)[0].phrases[0].text : tr(MASCOT_INTRO[character]);
    const calls = { onStart: () => setPlaying(true), onEnd: quiet, onError: quiet };
    if (!speakText(character, text, noOwn ? courseLocale : intlLocale(), 1, calls, noOwn ? soundOf(course.id, text) : undefined)) quiet();
  };

  return (
    <button
      type="button"
      onClick={play}
      data-playing={playing ? '' : undefined}
      data-testid="voice-preview"
      aria-label={t('mascot.voice', { name: MASCOT_RIGS[character].displayName })}
      className={`speak-btn tactile-secondary inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl px-4 text-[14px] font-bold ${className}`}
    >
      <SpeakerIcon className="h-5 w-5" />
      {t('practice.hear')}
    </button>
  );
}
