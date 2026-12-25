'use client';

import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, X } from 'lucide-react';
import { CourseFlag } from '@/components/CourseFlag';
import { useLearning } from '@/components/providers/LearningProvider';
import { COURSES, courseName, coursesFor } from '@/data/courses/registry';
import { countDone, countLessons } from '@/data/curriculum';
import { useOverlay } from '@/hooks/useOverlay';
import { POPOVER_ENTER, POPOVER_EXIT } from '@/lib/motion';
import { loadCourseProgress } from '@/lib/progress';
import type { CourseId } from '@/lib/types';
import { t, uiLocale } from '@/lib/i18n';

const GROUPS = [
  { tier: 'main', title: 'switcher.main' },
  { tier: 'more', title: 'switcher.more' },
] as const;

/** Every language that can be learned from the language of the app. */
export function CourseOptions({ value, onPick }: { value: CourseId; onPick: (id: CourseId) => void }) {
  const { accent, progress } = useLearning();
  const doneByCourse = useMemo(
    () =>
      Object.fromEntries(
        COURSES.map(({ id }) => [
          id,
          countDone(id, (id === progress.courseId ? progress : loadCourseProgress(id)).completedLessonIds),
        ])
      ) as Record<CourseId, number>,
    [progress]
  );

  return (
    <>
      {GROUPS.map(({ tier, title }) => (
        <section key={tier} aria-label={t(title)} className="space-y-2.5">
          <h3 className="px-1 text-[13px] font-bold text-[var(--ink-muted)]">{t(title)}</h3>
          <div role="radiogroup" aria-label={t(title)} className={`grid grid-cols-2 gap-2.5 ${tier === 'more' ? 'sm:grid-cols-3' : ''}`}>
            {coursesFor(uiLocale()).filter((item) => item.tier === tier).map((item) => {
              const selected = item.id === value;
              const total = countLessons(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  data-course={item.id}
                  data-state={selected ? 'selected' : 'default'}
                  onClick={() => onPick(item.id)}
                  className="tactile-option flex min-h-18 min-w-0 items-center gap-3 rounded-2xl px-3 py-2.5 text-left"
                >
                  <CourseFlag courseId={item.id} accent={accent} className="h-7 w-10.5" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] leading-tight font-bold">{courseName(item.id)}</span>
                    <span className="block truncate text-[12px] font-medium text-[var(--ink-muted)]" lang={item.id}>
                      {item.nativeName}
                    </span>
                    <span className="block text-[11px] font-semibold whitespace-nowrap text-[var(--ink-muted)] tabular-nums">
                      {t('switcher.lessons', { done: doneByCourse[item.id], total })}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}

function LanguageDialog({ onClose }: { onClose: () => void }) {
  const { course, setCourseId } = useLearning();
  const panelRef = useRef<HTMLDivElement>(null);
  useOverlay(true, onClose, panelRef);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <motion.div
        aria-hidden="true"
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
        className="absolute inset-0 bg-black/55"
      />
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="language-dialog-title"
        tabIndex={-1}
        data-testid="language-dialog"
        initial={{ opacity: 0, y: 36 }}
        animate={{ opacity: 1, y: 0, transition: POPOVER_ENTER }}
        exit={{ opacity: 0, y: 28, transition: POPOVER_EXIT }}
        className="relative flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border-2 border-[var(--line)] bg-[var(--bg)] outline-none sm:rounded-3xl"
      >
        <div className="flex items-center justify-between gap-3 border-b-2 border-[var(--line)] px-5 py-3.5">
          <h2 id="language-dialog-title" className="text-[20px] font-bold">
            {t('switcher.title')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('switcher.close')}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink)]"
          >
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col gap-5 overflow-y-auto overscroll-contain px-4 pt-4 pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] sm:px-5">
          <CourseOptions
            value={course.id}
            onPick={(id) => {
              setCourseId(id);
              onClose();
            }}
          />
        </div>
      </motion.div>
    </div>
  );
}

/** Flag that opens the language list. `wide` is a full select field with the language name. */
export function LanguageSwitcher({ wide = false, className = '' }: { wide?: boolean; className?: string }) {
  const { course, accent } = useLearning();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={t('switcher.aria', { language: courseName(course.id) })}
        data-testid="language-switcher"
        className={`inline-flex min-h-11 items-center gap-2 text-[15px] font-bold ${
          wide ? 'tactile-secondary rounded-xl px-3.5' : 'rounded-xl px-2 hover:bg-[var(--surface-subtle)]'
        } ${className}`}
      >
        <CourseFlag courseId={course.id} accent={accent} className={wide ? 'h-5.5 w-8' : 'h-6.5 w-9'} />
        {wide ? <span className="flex-1 truncate text-left">{courseName(course.id)}</span> : null}
        <ChevronDown className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
      </button>
      {typeof document === 'undefined'
        ? null
        : createPortal(
            <AnimatePresence>{open ? <LanguageDialog onClose={() => setOpen(false)} /> : null}</AnimatePresence>,
            document.body
          )}
    </>
  );
}
