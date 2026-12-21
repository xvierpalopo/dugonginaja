'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { MASCOT_RIGS, Mascot } from '@dugongin/mascot';
import {
  Award,
  BookCheck,
  Check,
  Flame,
  Pencil,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AccentFlag } from '@/components/AccentToggle';
import { MascotPickerModal } from '@/components/MascotPickerModal';
import { useLearning } from '@/components/providers/LearningProvider';
import { ALL_LESSONS } from '@/data/curriculum';
import { CHEER_BADGE_ID } from '@/lib/progress';

const fmtNum = new Intl.NumberFormat('id-ID');
const AVATAR_HAPPY_SETTLE_MS = 3200;

export function ProfileView() {
  const { accent, mascotId, setMascotId, progress, updateProfileName } = useLearning();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState(progress.profileName);
  const [savedToast, setSavedToast] = useState(false);
  const [avatarState, setAvatarState] = useState<'happy' | 'idle'>('happy');

  useEffect(() => {
    setNameDraft(progress.profileName);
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
  const hasCheerBadge = progress.unlockedPackIds.includes(CHEER_BADGE_ID);

  return (
    <div className="flex w-full flex-col gap-6 pb-6">
      <h1 className="sr-only">Profil pembelajar lokal</h1>

      {/* Profile avatar banner */}
      <section className="editor-card overflow-hidden rounded-3xl">
        <div
          className="relative flex h-44 items-end justify-center p-4 sm:h-48"
          style={{ background: 'var(--hero-gradient)' }}
        >
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            aria-label="Ganti maskot pendamping"
            className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-white/25 bg-white/15 text-white hover:bg-white/25 absolute top-4 right-4"
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            data-mascot-slot={mascotId}
            onClick={() => setPickerOpen(true)}
            aria-label={`Maskot saat ini ${mascotRig.displayName}. Ketuk untuk ganti.`}
            className="flex h-32 w-32 items-center justify-center rounded-full border-4 border-[var(--surface-elevated)] bg-[var(--surface-subtle)] shadow-lg"
          >
            <Mascot character={mascotId} state={avatarState} size={108} />
          </button>
        </div>

        <div className="flex flex-col gap-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[22px] font-bold text-[var(--ink)]">{progress.profileName}</p>
                {hasCheerBadge ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[var(--xp-border)] bg-[var(--xp-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--xp)]">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    Semangat
                  </span>
                ) : null}
              </div>
              <p className="text-[13px] text-[var(--ink-muted)]">
                Pendamping aktif: {mascotRig.displayName} · {mascotRig.role}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="tactile-secondary min-h-11 rounded-2xl px-4 text-[13px] font-bold"
            >
              Ganti maskot
            </button>
          </div>

          <form onSubmit={handleSaveName} className="flex flex-col gap-2 border-t border-[var(--border)] pt-4 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1 space-y-1">
              <label
                htmlFor="profile-alias-input"
                className="text-[12px] font-bold text-[var(--ink-muted)]"
              >
                Nama atau alias lokal
              </label>
              <input
                id="profile-alias-input"
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                maxLength={32}
                placeholder="Pembelajar"
                className="min-h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-4 text-[15px] text-[var(--ink)]"
              />
            </div>
            <button
              type="submit"
              className="tactile-primary inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-2xl px-5 text-[13px] font-bold"
            >
              {savedToast ? (
                <>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  Tersimpan
                </>
              ) : (
                'Simpan nama'
              )}
            </button>
          </form>
        </div>
      </section>

      {/* Statistics 2x2 grid */}
      <section className="space-y-3" aria-labelledby="profile-stats-heading">
        <h2 id="profile-stats-heading" className="text-[20px] font-bold text-[var(--ink)]">
          Statistik
        </h2>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="editor-card flex items-center gap-3.5 rounded-2xl p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--streak-border)] bg-[var(--streak-soft)] text-[var(--streak)]">
              <Flame className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[20px] font-bold text-[var(--ink)] tabular-nums">
                {fmtNum.format(progress.streakDays)}
              </p>
              <p className="text-[12px] font-medium text-[var(--ink-muted)]">Streak harian</p>
            </div>
          </div>

          <div className="editor-card flex items-center gap-3.5 rounded-2xl p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--xp-border)] bg-[var(--xp-soft)] text-[var(--xp)]">
              <Award className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[20px] font-bold text-[var(--ink)] tabular-nums">
                {fmtNum.format(progress.xp)}
              </p>
              <p className="text-[12px] font-medium text-[var(--ink-muted)]">Total XP</p>
            </div>
          </div>

          <div className="editor-card flex items-center gap-3.5 rounded-2xl p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)]">
              <BookCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[20px] font-bold text-[var(--ink)] tabular-nums">
                {progress.completedLessonIds.length} / {ALL_LESSONS.length}
              </p>
              <p className="text-[12px] font-medium text-[var(--ink-muted)]">Pelajaran selesai</p>
            </div>
          </div>

          <div className="editor-card flex items-center gap-3.5 rounded-2xl p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]">
              <AccentFlag accent={accent} className="h-4.5 w-6.5" />
            </span>
            <div>
              <p className="text-[20px] font-bold text-[var(--ink)]">
                {accent === 'en-gb' ? 'British (UK)' : 'Amerika (US)'}
              </p>
              <p className="text-[12px] font-medium text-[var(--ink-muted)]">Aksen favorit</p>
            </div>
          </div>
        </div>
      </section>

      {/* Local items & collection snapshot */}
      <section className="editor-card grid grid-cols-3 divide-x divide-[var(--border)] rounded-2xl py-4 text-center">
        <div className="px-2">
          <p className="text-[18px] font-bold text-[var(--ink)] tabular-nums">
            {progress.savedPhrases.length}
          </p>
          <p className="text-[11px] font-medium text-[var(--ink-muted)]">Frasa disimpan</p>
        </div>
        <div className="px-2">
          <p className="text-[18px] font-bold text-[var(--ink)] tabular-nums">
            {progress.mistakes.length}
          </p>
          <p className="text-[11px] font-medium text-[var(--ink-muted)]">Perlu diulang</p>
        </div>
        <div className="px-2">
          <p className="inline-flex items-center gap-1 text-[18px] font-bold text-[var(--ink)] tabular-nums">
            <ShieldCheck className="h-4 w-4 text-[var(--gem)]" aria-hidden="true" />
            {progress.streakFreezes}
          </p>
          <p className="text-[11px] font-medium text-[var(--ink-muted)]">Streak Freeze</p>
        </div>
      </section>

      <MascotPickerModal
        open={pickerOpen}
        value={mascotId}
        onSelect={setMascotId}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}
