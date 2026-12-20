'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { MASCOT_RIGS, Mascot, type MascotExpression, type MascotId } from '@dugongin/mascot';
import {
  BookOpen,
  Check,
  Gift,
  Lock,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import { useLearning } from '@/components/providers/LearningProvider';
import { ALL_LESSONS, CURRICULUM_UNITS } from '@/data/curriculum';
import { EASE_OUT, LIST_STAGGER_SEC, POPOVER_ENTER, POPOVER_EXIT } from '@/lib/motion';
import { UNIT_CHEST_GEMS, UNIT_CHEST_XP } from '@/lib/progress';
import type { CurriculumUnit } from '@/lib/types';

type NodeStatus = 'done' | 'active' | 'locked';

const UNIT_STYLES = [
  {
    bg: 'var(--unit-1-bg)',
    lip: 'var(--unit-1-lip)',
    ink: 'var(--unit-1-ink)',
    sub: 'var(--unit-1-sub)',
    chip: 'var(--unit-1-chip)',
  },
  {
    bg: 'var(--unit-2-bg)',
    lip: 'var(--unit-2-lip)',
    ink: 'var(--unit-2-ink)',
    sub: 'var(--unit-2-sub)',
    chip: 'var(--unit-2-chip)',
  },
  {
    bg: 'var(--unit-3-bg)',
    lip: 'var(--unit-3-lip)',
    ink: 'var(--unit-3-ink)',
    sub: 'var(--unit-3-sub)',
    chip: 'var(--unit-3-chip)',
  },
] as const;

const MASCOT_TIPS: Record<MascotId, { start: string; progress: string; done: string }> = {
  nath: {
    start: 'Putar tempo 0,75× biar bunyi jelas.',
    progress: 'Telingamu makin peka. Lanjut!',
    done: 'Tuntas. Coba ulang beda aksen.',
  },
  jejes: {
    start: 'Cukup beberapa frasa baru tiap hari.',
    progress: 'Kosakatamu terus nambah.',
    done: 'Simpan frasa favoritmu di Latihan.',
  },
  vanvan: {
    start: 'Yuk mulai dari sapaan harian dulu.',
    progress: 'Ritmemu makin enak. Gas satu lagi?',
    done: 'Semua unit beres. Mantap!',
  },
  zazam: {
    start: 'Siap susun kalimat pertamamu?',
    progress: 'Tinggal beberapa node lagi!',
    done: 'Seluruh jalur A1–A2 selesai.',
  },
};

// S-curve center X positions (%) inside the centered path lane.
const NODE_X_PCT = [50, 34, 28, 42, 64, 70, 56] as const;

function getNodeXPct(globalIndex: number): number {
  return NODE_X_PCT[globalIndex % NODE_X_PCT.length];
}

function UnitGuideModal({
  unit,
  onClose,
}: {
  unit: CurriculumUnit | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!unit) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [unit, onClose]);

  const phrases = unit ? unit.lessons.flatMap((lesson) => lesson.phrases) : [];

  return (
    <AnimatePresence>
      {unit ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="unit-guide-title"
        >
          <motion.button
            type="button"
            aria-label="Tutup panduan unit"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="absolute inset-0 bg-black/55 backdrop-blur-xs"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0, transition: POPOVER_ENTER }}
            exit={{ opacity: 0, scale: 0.96, y: 8, transition: POPOVER_EXIT }}
            className="editor-card relative z-10 flex max-h-[84dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface-subtle)] px-5 py-4 sm:px-6">
              <div className="min-w-0 space-y-0.5">
                <p className="text-[12px] font-bold tracking-wide text-[var(--accent)] uppercase">
                  Panduan Unit {unit.order} · {unit.level}
                </p>
                <h2 id="unit-guide-title" className="text-[19px] font-bold text-[var(--ink)]">
                  {unit.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup panduan"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4 sm:px-6">
              <p className="text-[13px] leading-relaxed text-[var(--ink-muted)]">
                Ringkasan frasa penting dan beda pelafalan Amerika (US) dengan British (UK) pada
                unit ini.
              </p>

              <ul className="space-y-3">
                {phrases.map((phrase) => (
                  <li
                    key={phrase.id}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4"
                  >
                    <p className="text-[16px] font-bold text-[var(--ink)]">{phrase.english}</p>
                    <p className="mt-0.5 text-[13px] font-medium text-[var(--accent)]">
                      {phrase.indonesian}
                    </p>
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-2.5 text-[12px]">
                        <p className="font-bold text-[var(--ink)]">US</p>
                        <p className="mt-0.5 leading-snug text-[var(--ink-muted)]">
                          {phrase.usNote}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-2.5 text-[12px]">
                        <p className="font-bold text-[var(--ink)]">UK</p>
                        <p className="mt-0.5 leading-snug text-[var(--ink-muted)]">
                          {phrase.ukNote}
                        </p>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="border-t border-[var(--border)] bg-[var(--surface-subtle)] px-5 py-3.5 sm:px-6">
              <button
                type="button"
                onClick={onClose}
                className="tactile-primary min-h-11 w-full rounded-2xl text-[13px] font-bold tracking-wide uppercase"
              >
                Mengerti
              </button>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

export function LearningPathView() {
  const { mascotId, progress, claimChest } = useLearning();
  const [activeUnitIdx, setActiveUnitIdx] = useState(0);
  const [guideUnit, setGuideUnit] = useState<CurriculumUnit | null>(null);
  const [mascotState, setMascotState] = useState<MascotExpression>('happy');
  const [chestToast, setChestToast] = useState<string | null>(null);
  const moodTimerRef = useRef<number | null>(null);
  const sectionRefs = useRef<Array<HTMLElement | null>>([]);

  useEffect(() => {
    return () => {
      if (moodTimerRef.current !== null) window.clearTimeout(moodTimerRef.current);
    };
  }, []);

  // Track which unit section is in view to update the single sticky unit banner.
  useEffect(() => {
    const els = sectionRefs.current.filter((el): el is HTMLElement => el !== null);
    if (els.length === 0 || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          const idx = Number(visible[0].target.getAttribute('data-unit-index'));
          if (Number.isFinite(idx)) setActiveUnitIdx(idx);
        }
      },
      { rootMargin: '-96px 0px -55% 0px', threshold: 0 }
    );

    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const triggerMood = (next: MascotExpression, durationMs = 1100) => {
    if (moodTimerRef.current !== null) window.clearTimeout(moodTimerRef.current);
    setMascotState(next);
    moodTimerRef.current = window.setTimeout(() => setMascotState('idle'), durationMs);
  };

  const completedSet = new Set(progress.completedLessonIds);
  const completedCount = completedSet.size;
  const totalLessons = ALL_LESSONS.length;
  const allCompleted = completedCount >= totalLessons && totalLessons > 0;
  const nextLesson =
    ALL_LESSONS.find((lesson) => !completedSet.has(lesson.id)) ?? ALL_LESSONS[0];

  const activeUnit = CURRICULUM_UNITS[activeUnitIdx] ?? CURRICULUM_UNITS[0];
  const activeUnitStyle = UNIT_STYLES[activeUnitIdx % UNIT_STYLES.length];
  const activeUnitDone = activeUnit.lessons.filter((l) => completedSet.has(l.id)).length;
  const activeUnitRatio =
    activeUnit.lessons.length > 0 ? activeUnitDone / activeUnit.lessons.length : 0;

  const mascotRig = MASCOT_RIGS[mascotId];
  const tipGroup = MASCOT_TIPS[mascotId];
  const mascotTip =
    completedCount === 0
      ? tipGroup.start
      : allCompleted
        ? tipGroup.done
        : tipGroup.progress;

  const handleClaimChest = (unitId: string, unitOrder: number) => {
    claimChest(unitId);
    triggerMood('happy', 1500);
    setChestToast(`Peti Unit ${unitOrder} terbuka: +${UNIT_CHEST_XP} XP & +${UNIT_CHEST_GEMS} Permata.`);
    window.setTimeout(() => setChestToast(null), 3200);
  };

  return (
    <div className="flex w-full flex-col gap-6 pb-8">
      <h1 className="sr-only">Jalur belajar bahasa Inggris A1 sampai A2</h1>

      {/* Sticky single active unit banner with Panduan button */}
      <div className="sticky top-[calc(env(safe-area-inset-top,0px)+3.75rem)] z-20 lg:top-4">
        <div
          className="relative overflow-hidden rounded-3xl px-4 py-4 sm:px-6 sm:py-4.5"
          style={{
            backgroundColor: activeUnitStyle.bg,
            color: activeUnitStyle.ink,
            boxShadow: `0 5px 0 ${activeUnitStyle.lip}`,
          }}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 360 100"
            className="pointer-events-none absolute -right-4 -bottom-2 h-24 w-48 opacity-14"
            fill="none"
          >
            <path
              d="M0 64 C60 36, 120 92, 190 58 C250 28, 300 84, 360 44"
              stroke="currentColor"
              strokeWidth="12"
              strokeLinecap="round"
            />
          </svg>

          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <p className="text-[11px] font-bold tracking-[0.06em] uppercase" style={{ color: activeUnitStyle.sub }}>
                Unit {activeUnit.order} · {activeUnit.level} · {activeUnitDone}/{activeUnit.lessons.length} selesai
              </p>
              <p className="text-[17px] leading-snug font-bold sm:text-[21px]">
                {activeUnit.title}
              </p>
              <div
                className="h-1.5 w-36 overflow-hidden rounded-full sm:w-48"
                style={{ backgroundColor: activeUnitStyle.chip }}
                role="progressbar"
                aria-label={`Progres Unit ${activeUnit.order}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(activeUnitRatio * 100)}
              >
                <div
                  className="h-full w-full origin-left rounded-full bg-white transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                  style={{ transform: `scaleX(${activeUnitRatio <= 0 ? 0 : Math.max(0.05, activeUnitRatio)})` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setGuideUnit(activeUnit)}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-2xl border-2 border-white/30 bg-white/16 px-3.5 text-[12px] font-bold tracking-[0.03em] text-white uppercase shadow-[0_3px_0_rgba(0,0,0,0.22)] hover:bg-white/24 active:translate-y-[2px]"
            >
              <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Panduan</span>
            </button>
          </div>
        </div>
      </div>

      {/* Chest claim confirmation toast */}
      <AnimatePresence>
        {chestToast ? (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className="flex items-center gap-2 rounded-2xl border border-[var(--xp-border)] bg-[var(--xp-soft)] px-4 py-3 text-[13px] font-bold text-[var(--xp)]"
          >
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{chestToast}</span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Winding S-curve path across all units */}
      <div className="flex flex-col gap-10 pt-2">
        {CURRICULUM_UNITS.map((unit, unitIdx) => {
          const unitDone = unit.lessons.filter((l) => completedSet.has(l.id)).length;
          const unitComplete = unitDone >= unit.lessons.length;
          const chestClaimed = progress.claimedChestUnitIds.includes(unit.id);
          const pathItemsCount = unit.lessons.length + 1; // lessons + end chest

          return (
            <section
              key={unit.id}
              data-unit-index={unitIdx}
              ref={(el) => {
                sectionRefs.current[unitIdx] = el;
              }}
              aria-labelledby={`unit-divider-${unit.id}`}
              className="flex flex-col items-center gap-4"
            >
              {/* Subtle unit divider heading */}
              <div className="flex w-full items-center gap-3">
                <span className="h-px flex-1 bg-[var(--border)]" aria-hidden="true" />
                <button
                  type="button"
                  id={`unit-divider-${unit.id}`}
                  onClick={() => setGuideUnit(unit)}
                  className="inline-flex min-h-9 items-center gap-2 rounded-full px-3 text-[13px] font-bold text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                >
                  <span>
                    Unit {unit.order}: {unit.title}
                  </span>
                </button>
                <span className="h-px flex-1 bg-[var(--border)]" aria-hidden="true" />
              </div>

              {/* Relative lane hosting winding circular nodes + 1 free-standing mascot beside curve */}
              <div className="relative w-full max-w-[460px] px-2 pt-4 pb-2">
                {/* Free-standing companion mascot slot beside curve (not inside a heavy box) */}
                {unitIdx === 0 ? (
                  <div className="pointer-events-auto absolute top-[128px] right-2 z-10 hidden flex-col items-center sm:flex">
                    <div className="mb-1.5 max-w-[138px] rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-center text-[11px] leading-snug font-semibold text-[var(--ink)] shadow-xs">
                      {mascotTip}
                    </div>
                    <button
                      type="button"
                      data-mascot-slot={mascotId}
                      onClick={() => triggerMood('encourage', 1000)}
                      aria-label={`Sapa ${mascotRig.displayName}`}
                      className="flex h-24 w-24 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                    >
                      <Mascot character={mascotId} state={mascotState} size={92} />
                    </button>
                    <span
                      aria-hidden="true"
                      className="h-2 w-16 rounded-full bg-[var(--border-strong)]"
                    />
                  </div>
                ) : null}

                <ol className="flex flex-col">
                  {unit.lessons.map((lesson, idx) => {
                    const globalIdx = unitIdx * 3 + idx;
                    const done = completedSet.has(lesson.id);
                    const isActive = !allCompleted && lesson.id === nextLesson.id && !done;
                    const status: NodeStatus = done ? 'done' : isActive ? 'active' : 'locked';
                    const xPct = getNodeXPct(globalIdx);
                    const nextXPct = getNodeXPct(globalIdx + 1);
                    const bestScore = progress.lessonScores[lesson.id];

                    const nodeClass =
                      status === 'done'
                        ? 'tactile-node tactile-node-done'
                        : status === 'active'
                          ? 'tactile-node tactile-node-active'
                          : 'tactile-node tactile-node-locked';

                    const nodeAria =
                      status === 'done'
                        ? `${lesson.title}, selesai${bestScore !== undefined ? `, skor ${bestScore} persen` : ''}.`
                        : status === 'active'
                          ? `${lesson.title}, mulai sekarang.`
                          : `${lesson.title}, belum dibuka. Ketuk untuk lompat.`;

                    return (
                      <motion.li
                        key={lesson.id}
                        initial={{ opacity: 0, y: 10 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, amount: 0.2 }}
                        transition={{
                          duration: 0.22,
                          delay: idx * LIST_STAGGER_SEC,
                          ease: EASE_OUT,
                        }}
                        className="flex flex-col items-center"
                      >
                        <div className="relative h-[88px] w-full">
                          <div
                            className="absolute top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
                            style={{ left: `${xPct}%` }}
                          >
                            {status === 'active' ? (
                              <>
                                <span
                                  aria-hidden="true"
                                  className="active-node-halo pointer-events-none absolute top-0 left-1/2 h-[72px] w-[72px] -translate-x-1/2 rounded-full border-2 border-[var(--accent)]"
                                />
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 rounded-xl border border-[var(--accent-border)] bg-[var(--surface-elevated)] px-3 py-1 text-[11px] font-bold tracking-[0.05em] whitespace-nowrap text-[var(--accent)] uppercase shadow-[0_3px_0_var(--border)]"
                                >
                                  {completedCount > 0 ? 'Lanjut' : 'Mulai'}
                                </span>
                              </>
                            ) : null}

                            <Link
                              href={`/learn/${lesson.id}`}
                              aria-label={nodeAria}
                              className={`relative z-10 flex h-[70px] w-[70px] items-center justify-center rounded-full ${nodeClass}`}
                            >
                              {status === 'done' ? (
                                <Check className="h-7 w-7" strokeWidth={3} aria-hidden="true" />
                              ) : status === 'active' ? (
                                <Play className="ml-0.5 h-7 w-7 fill-current" aria-hidden="true" />
                              ) : (
                                <Lock className="h-6 w-6" aria-hidden="true" />
                              )}
                            </Link>

                            <span className="mt-2 max-w-[170px] rounded-full bg-[var(--bg)]/85 px-2 py-0.5 text-center text-[11px] leading-tight font-semibold text-[var(--ink-muted)]">
                              {lesson.title}
                            </span>
                          </div>
                        </div>

                        {/* Smooth SVG connector to next node or unit chest */}
                        {idx < pathItemsCount - 1 ? (
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 100 32"
                            preserveAspectRatio="none"
                            className="h-8 w-full overflow-visible"
                          >
                            <path
                              d={`M ${xPct} -2 C ${xPct} 16, ${nextXPct} 16, ${nextXPct} 34`}
                              fill="none"
                              stroke={done ? 'var(--success)' : 'var(--border-strong)'}
                              strokeWidth={done ? 4 : 3}
                              strokeLinecap="round"
                              strokeDasharray={done ? undefined : '5 6'}
                              vectorEffect="non-scaling-stroke"
                            />
                          </svg>
                        ) : null}
                      </motion.li>
                    );
                  })}

                  {/* End-of-unit Reward Chest Node */}
                  {(() => {
                    const chestX = getNodeXPct(unitIdx * 3 + unit.lessons.length);
                    const chestReady = unitComplete && !chestClaimed;
                    return (
                      <li className="flex flex-col items-center">
                        <div className="relative h-[92px] w-full">
                          <div
                            className="absolute top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
                            style={{ left: `${chestX}%` }}
                          >
                            {chestReady ? (
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 rounded-xl border border-[var(--xp-border)] bg-[var(--xp-soft)] px-3 py-1 text-[11px] font-bold tracking-[0.05em] whitespace-nowrap text-[var(--xp)] uppercase shadow-xs"
                              >
                                Klaim
                              </span>
                            ) : null}

                            <button
                              type="button"
                              disabled={!chestReady}
                              onClick={() => handleClaimChest(unit.id, unit.order)}
                              aria-label={
                                chestClaimed
                                  ? `Peti hadiah Unit ${unit.order} sudah diklaim`
                                  : chestReady
                                    ? `Klaim peti hadiah Unit ${unit.order}`
                                    : `Peti hadiah Unit ${unit.order}, selesaikan semua pelajaran unit untuk membuka`
                              }
                              className={`tactile-node relative z-10 flex h-[68px] w-[68px] items-center justify-center rounded-2xl ${
                                chestClaimed
                                  ? 'border border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)]'
                                  : chestReady
                                    ? 'tactile-chest-ready'
                                    : 'tactile-node-locked'
                              }`}
                            >
                              {chestClaimed ? (
                                <Check className="h-7 w-7" strokeWidth={3} aria-hidden="true" />
                              ) : (
                                <Gift className="h-7 w-7" aria-hidden="true" />
                              )}
                            </button>

                            <span className="mt-2 text-center text-[11px] font-bold text-[var(--ink-muted)] tabular-nums">
                              {chestClaimed
                                ? 'Sudah diklaim'
                                : `Peti Unit ${unit.order} · +${UNIT_CHEST_XP} XP`}
                            </span>
                          </div>
                        </div>
                      </li>
                    );
                  })()}
                </ol>
              </div>
            </section>
          );
        })}
      </div>

      {/* Compact mobile mascot note (< sm) */}
      <div className="flex items-center justify-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-3 sm:hidden">
        <Mascot character={mascotId} state={mascotState} size={46} className="shrink-0" />
        <div className="min-w-0">
          <p className="text-[12px] font-bold text-[var(--accent)]">{mascotRig.displayName}</p>
          <p className="text-[13px] leading-snug text-[var(--ink)]">{mascotTip}</p>
        </div>
      </div>

      <UnitGuideModal unit={guideUnit} onClose={() => setGuideUnit(null)} />
    </div>
  );
}
