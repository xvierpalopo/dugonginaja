'use client';

import { useEffect, useRef, useState } from 'react';
import { Mascot } from '@dugongin/mascot';
import { ArrowLeft } from 'lucide-react';
import { CourseOptions } from '@/components/LanguageSwitcher';
import { UiLocaleOptions } from '@/components/UiLocaleSwitcher';
import { useLearning } from '@/components/providers/LearningProvider';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { courseName, openCourse } from '@/data/courses/registry';
import { isUiLocale, setUiLocale as showIn, t, uiLocale, type UiLocale } from '@/lib/i18n';
import { createStore } from '@/lib/store';
import type { CourseId } from '@/lib/types';

/** The page is built again when the language changes, so the step has to live outside of it. */
const stepStore = createStore<1 | 2 | null>(null);

/** First visit: the language somebody speaks, then the one to learn. */
export function Onboarding() {
  const { course, mascotId, finishOnboarding } = useLearning();
  const [step, setStep] = useState<1 | 2>(stepStore.get() ?? 1);
  const [wanted, setWanted] = useState<CourseId>(() => openCourse(course.id, uiLocale()));
  const heading = useRef<HTMLHeadingElement>(null);

  const go = (next: 1 | 2) => {
    stepStore.set(next);
    setStep(next);
  };
  // A first guess from the browser. Only once: after that the choice belongs to the visitor.
  useEffect(() => {
    if (stepStore.get() !== null) return;
    stepStore.set(1);
    const guess = navigator.languages.map((tag) => tag.toLowerCase().replace(/^in\b/, 'id').split('-')[0]).find(isUiLocale);
    if (guess) void showIn(guess);
  }, []);
  useEffect(() => {
    if (step === 2) heading.current?.focus();
  }, [step]);

  const pickLocale = (locale: UiLocale) => void showIn(locale);

  return (
    <div data-testid="onboarding" data-step={step} className="flex h-dvh flex-col bg-[var(--bg)] text-[var(--ink)]">
      <header className="shrink-0 pt-[env(safe-area-inset-top,0px)]">
        <div className="mx-auto flex h-16 w-full max-w-[632px] items-center gap-3 px-4">
          <button
            type="button"
            onClick={() => go(1)}
            aria-label={t('common.back')}
            className={`-ml-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink)] ${step === 1 ? 'invisible' : ''}`}
          >
            <ArrowLeft className="h-6 w-6" aria-hidden="true" />
          </button>
          <ProgressBar
            value={step * 50}
            label={t('onboarding.step', { step })}
            heightClass="h-4"
            trackClass="bg-[var(--line)]"
            fillClass="bg-[var(--success)]"
          />
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto w-full max-w-[632px] px-4 pt-2 pb-8">
          <div className="flex items-center gap-3 sm:gap-5">
            <Mascot character={mascotId} state="happy" size={112} sizeLg={136} quirks={false} />
            <div className="min-w-0">
              <h1 ref={heading} tabIndex={-1} className="text-[24px] leading-tight font-bold outline-none sm:text-[30px]">
                {t(step === 1 ? 'onboarding.uiTitle' : 'onboarding.courseTitle')}
              </h1>
              <p className="mt-1.5 text-[15px] leading-snug text-[var(--ink-muted)]">{t(step === 1 ? 'onboarding.uiNote' : 'onboarding.courseNote')}</p>
            </div>
          </div>
          <div className="mt-6 flex flex-col gap-5">
            {step === 1 ? <UiLocaleOptions value={uiLocale()} onPick={pickLocale} /> : <CourseOptions value={wanted} onPick={setWanted} />}
          </div>
        </div>
      </main>

      <footer className="shrink-0 border-t-2 border-[var(--line)] pb-[env(safe-area-inset-bottom,0px)]">
        <div className="mx-auto w-full max-w-[632px] px-4 py-4">
          <button
            type="button"
            data-testid="onboarding-next"
            onClick={() => (step === 1 ? go(2) : finishOnboarding(wanted))}
            className="tactile-primary min-h-13 w-full rounded-2xl px-5 py-2 text-[16px] font-bold tracking-[0.03em]"
          >
            {step === 1 ? t('common.next') : t('onboarding.start', { language: courseName(wanted) })}
          </button>
        </div>
      </footer>
    </div>
  );
}
