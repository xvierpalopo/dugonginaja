'use client';

import { SpeakerIcon, TurtleIcon } from '@/components/icons';
import type { SongWord } from '@/data/song-lessons';
import { t } from '@/lib/i18n';
import { SLOW, type SpeechSpeed } from '@/lib/speech';
import type { CourseMeta } from '@/lib/types';

/** A word on its own: said, spelled out and explained. Stands in the bubble of the mascot. */
export function SongWordBubble({ word, reading, course, speed, pace, canSpeak, onSpeak }: { word: SongWord; reading: string; course: CourseMeta; speed: SpeechSpeed | null; pace: SpeechSpeed; canSpeak: boolean; onSpeak: (rate: SpeechSpeed) => void }) {
  return (
    <>
      <div className="flex items-center gap-2">
        <button type="button" disabled={!canSpeak} onClick={() => onSpeak(pace)} aria-label={t('common.listenAria')} data-playing={speed === pace ? '' : undefined} className="speak-btn hit-44 -ml-1">
          <SpeakerIcon className="h-8 w-8" />
        </button>
        <p data-testid="song-word" lang={course.id} dir={course.dir} className="text-[30px] leading-tight font-bold text-[var(--ink)] sm:text-[34px]">
          {word.word.text}
        </p>
        {pace === SLOW ? null : (
          <button type="button" disabled={!canSpeak} onClick={() => onSpeak(SLOW)} aria-label={t('common.listenSlowly')} data-sound="slow" data-playing={speed === SLOW ? '' : undefined} className="speak-btn hit-44">
            <TurtleIcon className="h-6 w-6" />
          </button>
        )}
      </div>
      {reading ? <p data-testid="reading" className="mt-1 pl-10 text-[17px] leading-snug font-medium text-[var(--reading)]">{reading}</p> : null}
      <p className="mt-0.5 pl-10 text-[16px] leading-snug text-[var(--ink-muted)]">{word.word.meaning}</p>
    </>
  );
}

/** The same word at work, in a sentence of our own. */
export function SongWordExample({ word, reading, course, canSpeak, onSpeak }: { word: SongWord; reading: string; course: CourseMeta; canSpeak: boolean; onSpeak: () => void }) {
  return (
    <section aria-label={t('songs.example')} className="mt-7 border-t-2 border-[var(--line)] pt-5">
      <h2 className="text-[14px] font-bold text-[var(--ink-muted)]">{t('songs.example')}</h2>
      <div className="mt-2 flex items-start gap-2">
        <button type="button" disabled={!canSpeak} onClick={onSpeak} aria-label={t('common.listenAria')} className="speak-btn hit-44 -ml-1">
          <SpeakerIcon className="h-7 w-7" />
        </button>
        <div className="min-w-0">
          <p lang={course.id} dir={course.dir} className="text-[20px] leading-8 font-bold text-[var(--ink)] sm:text-[22px]">
            {word.before}
            <span className="text-[var(--accent)]">{word.word.text}</span>
            {word.after}
          </p>
          {reading ? <p className="mt-0.5 text-[15px] leading-snug font-medium text-[var(--reading)]">{reading}</p> : null}
          <p className="mt-0.5 text-[15px] leading-snug text-[var(--ink-muted)]">{word.sentence.meaning}</p>
        </div>
      </div>
    </section>
  );
}
