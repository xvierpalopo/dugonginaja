'use client';

import { announceNavigation } from '@/hooks/usePendingPath';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { CourseFlag } from '@/components/CourseFlag';
import { SpeakerIcon } from '@/components/icons';
import { useLearning } from '@/components/providers/LearningProvider';
import { courseName, coursesFor, getCourse, openCourse, phraseLangFor, speechLocaleFor } from '@/data/courses/registry';
import { getLessons, phraseForAccent, soundOf } from '@/data/curriculum';
import { useVoiceMissing } from '@/hooks/useVoice';
import { VIEW_ENTER, VIEW_EXIT } from '@/lib/motion';
import { speakText } from '@/lib/speech';
import type { CourseId } from '@/lib/types';
import { t, uiLocale } from '@/lib/i18n';

/** Pick a flag, hear the first sentence of that course, start learning it. */
export function LandingLanguages() {
  const { accent, setCourseId } = useLearning();
  const router = useRouter();
  const [shown, setShown] = useState<CourseId>(() => openCourse('ko', uiLocale()));
  const course = getCourse(shown);
  const phrase = getLessons(shown)[0].phrases[0];
  const locale = speechLocaleFor(phraseLangFor(shown, accent));
  const voiceMissing = useVoiceMissing(locale);

  return (
    <section
      aria-labelledby="landing-languages-heading"
      className="border-t border-[var(--border)] bg-[var(--surface-subtle)]"
    >
      <div className="mx-auto grid w-full max-w-[1060px] grid-cols-1 items-center gap-8 px-4 py-14 sm:px-6 lg:grid-cols-2 lg:gap-14 lg:px-8 lg:py-20">
        <div className="space-y-6">
          <div className="space-y-2.5">
            <h2 id="landing-languages-heading" className="text-[26px] leading-tight font-bold sm:text-[32px]">
              {t('landing.flagsTitle')}
            </h2>
            <p className="text-[15px] leading-relaxed text-[var(--ink-muted)]">
              {t('landing.flagsText')}
            </p>
          </div>
          <div
            role="radiogroup"
            aria-label={t('landing.flagsAria')}
            className="grid grid-cols-4 gap-2.5 sm:grid-cols-8 lg:grid-cols-4"
          >
            {coursesFor(uiLocale()).map((item) => (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={item.id === shown}
                data-state={item.id === shown ? 'selected' : 'default'}
                onClick={() => setShown(item.id)}
                className="tactile-option flex min-h-18 min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl px-1 py-2 text-[12px] font-bold"
              >
                <CourseFlag courseId={item.id} accent={accent} className="h-6 w-9" />
                <span className="max-w-full truncate">{courseName(item.id)}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="editor-card flex min-h-[322px] flex-col justify-between gap-6 rounded-3xl p-6 sm:p-8">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={shown}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0, transition: VIEW_ENTER }}
              exit={{ opacity: 0, y: -6, transition: VIEW_EXIT }}
              className="space-y-4"
            >
              <p
                lang={course.id}
                dir={course.dir}
                className="text-[28px] leading-[1.25] font-bold text-balance sm:text-[34px]"
              >
                {phrase.text}
              </p>
              <div className="rounded-2xl border-2 border-[var(--accent-border)] bg-[var(--accent-tint)] px-4 py-3">
                <p className="text-[12px] font-bold text-[var(--accent)]">{t('common.reading')}</p>
                <p className="mt-0.5 text-[20px] leading-snug font-bold">{phraseForAccent(phrase, accent).reading}</p>
              </div>
              <p className="text-[15px] text-[var(--ink-muted)]">{phrase.meaning}</p>
            </motion.div>
          </AnimatePresence>

          <div className="space-y-2.5">
            <div className="flex gap-2.5">
              <button
                type="button"
                disabled={voiceMissing}
                onClick={() => speakText('dugong', phrase.text, locale, 1, undefined, soundOf(shown, phrase.text))}
                className="tactile-secondary inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-4 text-[14px] font-bold disabled:opacity-50"
              >
                <SpeakerIcon className="h-5 w-5" />
                {t('common.listen')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCourseId(shown);
                  announceNavigation('/learn');
                  router.push('/learn');
                }}
                className="tactile-primary min-h-12 flex-1 rounded-2xl px-4 text-[14px] font-bold"
              >
                {t('landing.learn', { language: courseName(course.id) })}
              </button>
            </div>
            {voiceMissing ? (
              <p className="text-[12px] text-[var(--ink-muted)]">{t('landing.voiceMissing')}</p>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
