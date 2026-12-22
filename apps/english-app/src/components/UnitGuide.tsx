'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import type { MascotId } from '@dugongin/mascot';
import { X } from 'lucide-react';
import { CompanionMascot } from '@/components/CompanionMascot';
import { SpeakerIcon } from '@/components/icons';
import { TappableSentence } from '@/components/lesson/PromptBubble';
import { phraseLangFor, speechLocaleFor } from '@/data/courses/registry';
import { phraseForAccent, soundOf, wordsOf } from '@/data/curriculum';
import { useOverlay } from '@/hooks/useOverlay';
import { useVoiceMissing } from '@/hooks/useVoice';
import { POPOVER_EXIT, VIEW_ENTER } from '@/lib/motion';
import { speakText, stopSpeech } from '@/lib/speech';
import type { CourseMeta, CurriculumUnit, LearningAccent } from '@/lib/types';
import { t } from '@/lib/i18n';

function GuidePage({
  unit,
  course,
  accent,
  mascot,
  onClose,
}: {
  unit: CurriculumUnit;
  course: CourseMeta;
  accent: LearningAccent;
  mascot: MascotId;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const locale = speechLocaleFor(phraseLangFor(course.id, accent));
  const voiceMissing = useVoiceMissing(locale);
  useOverlay(true, onClose, panelRef);
  useEffect(() => stopSpeech, []);

  const speak = (text: string) => {
    const quiet = () => setPlaying(null);
    if (speakText(mascot, text, locale, 1, { onStart: () => setPlaying(text), onEnd: quiet, onError: quiet }, soundOf(course.id, text))) return;
    quiet();
  };

  const listen = (text: string) => (
    <button
      type="button"
      disabled={voiceMissing}
      onClick={() => speak(text)}
      aria-label={t('common.listenAria')}
      data-playing={playing === text ? '' : undefined}
      className="speak-btn hit-44 -ml-1"
    >
      <SpeakerIcon className="h-6.5 w-6.5" />
    </button>
  );

  return (
    <motion.div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="unit-guide-title"
      tabIndex={-1}
      data-testid="unit-guide"
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0, transition: VIEW_ENTER }}
      exit={{ opacity: 0, y: 16, transition: POPOVER_EXIT }}
      className="fixed inset-0 z-[42] overflow-y-auto overscroll-contain bg-[var(--bg)] text-[var(--ink)] outline-none"
    >
      <div className="mx-auto w-full max-w-[632px] px-4 pb-[calc(env(safe-area-inset-bottom,0px)+48px)]">
        <div className="sticky top-0 z-10 flex h-[calc(env(safe-area-inset-top,0px)+68px)] items-center gap-2 border-b-2 border-[var(--line)] bg-[var(--bg)] pt-[env(safe-area-inset-top,0px)]">
          <button
            type="button"
            onClick={onClose}
            aria-label={t('path.closeGuide')}
            className="-ml-2.5 inline-flex h-11 w-11 items-center justify-center rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink)]"
          >
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
          <p className="text-[17px] font-bold text-[var(--ink-muted)]">{t('path.guideOf', { n: unit.order })}</p>
        </div>

        <div className="flex items-center gap-3 border-b-2 border-[var(--line)] py-5 sm:gap-6">
          <CompanionMascot character={mascot} size={112} sizeLg={168} activity quirks={false} voice />
          <div className="min-w-0">
            <h2 id="unit-guide-title" className="text-[22px] leading-tight font-bold sm:text-[25px]">
              {unit.title}
            </h2>
            <p className="mt-1.5 text-[16px] leading-snug text-[var(--ink-muted)] sm:text-[19px]">{unit.description}</p>
          </div>
        </div>

        {unit.lessons.map((lesson) => (
          <section key={lesson.id} aria-label={lesson.title} className="pt-7">
            <h3 className="text-[17px] font-bold text-[var(--accent)]">{lesson.title}</h3>
            <ul className="mt-4 flex flex-col gap-7">
              {lesson.phrases.map((phrase) => {
                const { reading, tip } = phraseForAccent(phrase, accent);
                return (
                  <li key={phrase.id} className="flex flex-col gap-2.5">
                    <div className="guide-bubble max-w-[92%] self-start rounded-[15px] border-2 border-[var(--line)] px-4 py-3">
                      <div className="flex items-start gap-1.5">
                        {listen(phrase.text)}
                        <p className="pt-0.5 text-[18px] leading-8 font-bold">
                          <TappableSentence words={wordsOf(phrase)} course={course} />
                        </p>
                      </div>
                      <p className="mt-1 text-[15px] leading-snug font-medium text-[var(--reading)]">{reading}</p>
                      <p className="mt-1 text-[15px] leading-snug text-[var(--ink-muted)]">{phrase.meaning}</p>
                    </div>
                    {phrase.exampleReply ? (
                      <div
                        data-side="right"
                        className="guide-bubble flex max-w-[84%] items-start gap-1.5 self-end rounded-[15px] border-2 border-[var(--line)] bg-[var(--surface-solid)] px-4 py-2.5"
                      >
                        <span className="sr-only">{t('path.reply')}</span>
                        {listen(phrase.exampleReply)}
                        <p lang={course.id} dir={course.dir} className="pt-1 text-[17px] leading-7">
                          {phrase.exampleReply}
                        </p>
                      </div>
                    ) : null}
                    {phrase.casual ? (
                      <p className="text-[15px] leading-snug font-medium">{t('path.casual', { text: phrase.casual })}</p>
                    ) : null}
                    {tip ? <p className="max-w-[56ch] text-[15px] leading-snug text-[var(--ink-muted)]">{tip}</p> : null}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </motion.div>
  );
}

/** Everything a unit teaches on one page: key phrases, how they sound, and what people answer. */
export function UnitGuide({ unit, ...rest }: { unit: CurriculumUnit | null; course: CourseMeta; accent: LearningAccent; mascot: MascotId; onClose: () => void }) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>{unit ? <GuidePage key={unit.id} unit={unit} {...rest} /> : null}</AnimatePresence>,
    document.body
  );
}
