'use client';

import { courseName } from '@/data/courses/registry';
import { useEffect, useState, type FormEvent } from 'react';
import { MASCOT_RIGS } from '@dugongin/mascot';
import Link from 'next/link';
import { Pencil } from 'lucide-react';
import { CompanionMascot } from '@/components/CompanionMascot';
import { CourseFlag } from '@/components/CourseFlag';
import { MascotPickerModal } from '@/components/MascotPickerModal';
import {
  BoltIcon,
  BookIcon,
  CheckIcon,
  CheerIcon,
  FlameIcon,
  FreezeIcon,
  ReviewIcon,
  SavedIcon,
  SettingsIcon,
} from '@/components/icons';
import { useLearning } from '@/components/providers/LearningProvider';
import { countDone, countLessons } from '@/data/curriculum';
import { CHEER_BADGE_ID, shownName } from '@/lib/progress';
import { formatNumber, t, tr } from '@/lib/i18n';

const AVATAR_HAPPY_SETTLE_MS = 3200;

export function ProfileView() {
  const { course, accent, mascotId, setMascotId, progress, updateProfileName } = useLearning();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState(shownName(progress.profileName));
  const [savedToast, setSavedToast] = useState(false);
  const [avatarState, setAvatarState] = useState<'happy' | 'idle'>('happy');

  useEffect(() => {
    setNameDraft(shownName(progress.profileName));
  }, [progress.profileName]);

  // Greet with ~2 happy jump cycles, then relax to idle unless reduced motion is active.
  useEffect(() => {
    setAvatarState('happy');
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) return;
    let timer: number | undefined = window.setTimeout(() => {
      timer = undefined;
      setAvatarState('idle');
    }, AVATAR_HAPPY_SETTLE_MS);
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches && timer !== undefined) {
        window.clearTimeout(timer);
        timer = undefined;
      }
    };
    mq.addEventListener('change', onChange);
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      mq.removeEventListener('change', onChange);
    };
  }, [mascotId]);

  const handleSaveName = (e: FormEvent) => {
    e.preventDefault();
    updateProfileName(nameDraft);
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1800);
  };

  const mascotRig = MASCOT_RIGS[mascotId];
  const { medals, loyal } = progress.commitment;
  const hasCheerBadge = progress.unlockedPackIds.includes(CHEER_BADGE_ID);

  return (
    <div data-course-content className="flex w-full flex-col gap-6 pb-6">
      <h1 className="sr-only">{t('nav.profile')}</h1>

      {/* Profile avatar banner */}
      <section className="editor-card overflow-hidden rounded-3xl">
        <div
          className="relative flex h-44 items-end justify-center sm:h-48"
          style={{ backgroundColor: 'var(--panel-bg)' }}
        >
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            aria-label={t('profile.changeMascot')}
            data-bubble-avoid="8"
            className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-white/25 bg-white/15 text-white hover:bg-white/25 absolute top-4 right-4"
          >
            <Pencil className="h-4.5 w-4.5" aria-hidden="true" />
          </button>

          <CompanionMascot character={mascotId} size={168}
            sizeLg={184} state={avatarState} greetKey="profile" />
        </div>

        <div className="flex flex-col gap-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div data-bubble-avoid="8" className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[22px] font-bold text-[var(--ink)]">{shownName(progress.profileName)}</p>
                {hasCheerBadge ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[var(--xp-border)] bg-[var(--xp-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--xp)]">
                    <CheerIcon className="h-4 w-4" />
                    {t('profile.cheer')}
                  </span>
                ) : null}
                {[...(loyal ? [t('promise.loyal')] : []), ...medals.map((days) => t('common.days', { n: days }))].map((label) => (
                  <span key={label} data-testid="medal" className="inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--streak)] tabular-nums">
                    <FlameIcon className="h-4 w-4" />
                    {label}
                  </span>
                ))}
              </div>
              <p className="text-[13px] text-[var(--ink-muted)]">
                {t('profile.with', { name: mascotRig.displayName, role: tr(mascotRig.role) })}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="tactile-secondary min-h-11 rounded-2xl px-4 text-[13px] font-bold"
            >
              {t('settings.changeBuddy')}
            </button>
          </div>

          <form onSubmit={handleSaveName} className="flex flex-col gap-2 border-t border-[var(--border)] pt-4 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1 space-y-1">
              <label
                htmlFor="profile-alias-input"
                className="text-[12px] font-bold text-[var(--ink-muted)]"
              >
                {t('profile.name')}
              </label>
              <input
                id="profile-alias-input"
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                maxLength={32}
                placeholder={t('profile.defaultName')}
                className="min-h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-4 text-[15px] text-[var(--ink)]"
              />
            </div>
            <button
              type="submit"
              className="tactile-primary inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-2xl px-5 text-[13px] font-bold"
            >
              {savedToast ? (
                <>
                  <CheckIcon className="h-4 w-4" />
                  {t('common.saved')}
                </>
              ) : (
                t('profile.saveName')
              )}
            </button>
          </form>
        </div>
      </section>

      {/* Statistics 2x2 grid */}
      <section className="space-y-3" aria-labelledby="profile-stats-heading">
        <h2 id="profile-stats-heading" className="text-[20px] font-bold text-[var(--ink)]">
          {t('profile.stats')}
        </h2>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="editor-card flex items-center gap-3.5 rounded-2xl p-4">
            <FlameIcon className="h-11 w-11" />
            <div>
              <p className="text-[20px] font-bold text-[var(--ink)] tabular-nums">
                {formatNumber(progress.streakDays)}
              </p>
              <p className="text-[12px] font-medium text-[var(--ink-muted)]">{t('nav.streak')}</p>
            </div>
          </div>

          <div className="editor-card flex items-center gap-3.5 rounded-2xl p-4">
            <BoltIcon className="h-11 w-11" />
            <div>
              <p className="text-[20px] font-bold text-[var(--ink)] tabular-nums">
                {formatNumber(progress.xp)}
              </p>
              <p className="text-[12px] font-medium text-[var(--ink-muted)]">{t('profile.xpHere')}</p>
            </div>
          </div>

          <div className="editor-card flex items-center gap-3.5 rounded-2xl p-4">
            <BookIcon className="h-11 w-11" />
            <div>
              <p className="text-[20px] font-bold text-[var(--ink)] tabular-nums">
                {countDone(course.id, progress.completedLessonIds)} / {countLessons(course.id)}
              </p>
              <p className="text-[12px] font-medium text-[var(--ink-muted)]">{t('profile.lessonsDone')}</p>
            </div>
          </div>

          <div className="editor-card flex items-center gap-3.5 rounded-2xl p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center">
              <CourseFlag courseId={course.id} accent={accent} className="h-7 w-10.5" />
            </span>
            <div>
              <p className="text-[20px] font-bold text-[var(--ink)]">
                {courseName(course.id)}
              </p>
              <p className="text-[12px] font-medium text-[var(--ink-muted)]">{t('profile.learning')}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Local items & collection snapshot */}
      <section className="editor-card grid grid-cols-3 divide-x divide-[var(--border)] rounded-2xl py-4 text-center">
        <div className="px-2">
          <p className="inline-flex items-center gap-1 text-[18px] font-bold text-[var(--ink)] tabular-nums">
            <SavedIcon className="h-5 w-5" />
            {progress.savedPhrases.length}
          </p>
          <p className="text-[11px] font-medium text-[var(--ink-muted)]">{t('common.saved')}</p>
        </div>
        <div className="px-2">
          <p className="inline-flex items-center gap-1 text-[18px] font-bold text-[var(--ink)] tabular-nums">
            <ReviewIcon className="h-5 w-5" />
            {progress.mistakes.length}
          </p>
          <p className="text-[11px] font-medium text-[var(--ink-muted)]">{t('practice.reviewTitle')}</p>
        </div>
        <div className="px-2">
          <p className="inline-flex items-center gap-1 text-[18px] font-bold text-[var(--ink)] tabular-nums">
            <FreezeIcon className="h-5 w-5" />
            {progress.streakFreezes}
          </p>
          <p className="text-[11px] font-medium text-[var(--ink-muted)]">{t('freeze.name')}</p>
        </div>
      </section>

      <Link
        href="/settings"
        className="tactile-secondary flex min-h-14 items-center gap-3 rounded-2xl px-5 text-[15px] font-bold"
      >
        <SettingsIcon className="h-8 w-8" />
        {t('nav.settings')}
      </Link>

      <MascotPickerModal
        open={pickerOpen}
        value={mascotId}
        onSelect={setMascotId}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}
