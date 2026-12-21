'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { MASCOT_RIGS, Mascot, type MascotExpression, type MascotId } from '@dugongin/mascot';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  Clock,
  Gift,
  Lock,
  Play,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { useLearning } from '@/components/providers/LearningProvider';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { ALL_LESSONS, CURRICULUM_UNITS } from '@/data/curriculum';
import { EASE_OUT, LIST_STAGGER_SEC, POPOVER_ENTER, POPOVER_EXIT } from '@/lib/motion';
import { UNIT_CHEST_GEMS, UNIT_CHEST_XP } from '@/lib/progress';
import type { CurriculumUnit, LessonItem } from '@/lib/types';

type NodeStatus = 'done' | 'active' | 'locked';

interface OpenPopoverState {
  lesson: LessonItem;
  unitOrder: number;
  unitIdx: number;
  status: NodeStatus;
  bestScore?: number;
  anchorRect: {
    left: number;
    right: number;
    top: number;
    bottom: number;
    width: number;
    height: number;
  };
}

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
    start: 'Putar tempo 0,75× biar bunyi lebih jelas.',
    progress: 'Telingamu makin peka. Lanjut!',
    done: 'Tuntas. Coba ulang dengan aksen lain.',
  },
  jejes: {
    start: 'Cukup beberapa frasa baru tiap hari.',
    progress: 'Kosakatamu terus nambah.',
    done: 'Simpan frasa pilihanmu di Latihan.',
  },
  vanvan: {
    start: 'Mulai dari sapaan harian dulu, yuk.',
    progress: 'Ritmemu enak. Tambah satu sesi?',
    done: 'Semua unit beres. Mantap!',
  },
  zazam: {
    start: 'Siap susun kalimat pertamamu?',
    progress: 'Tinggal beberapa node lagi!',
    done: 'Semua pelajaran A1–A2 selesai.',
  },
};

const MASCOT_HAPPY_SETTLE_MS = 3200;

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
                Ringkasan frasa penting dan beda bunyi Amerika (US) dengan British (UK) di unit
                ini.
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
                className="tactile-primary min-h-12 w-full rounded-2xl text-[13px] font-bold tracking-wide uppercase"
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

function NodePopover({
  popover,
  completedCount,
  onClose,
}: {
  popover: OpenPopoverState | null;
  completedCount: number;
  onClose: () => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{
    left: number;
    top: number;
    width: number;
    placement: 'below' | 'above';
    arrowX: number;
  } | null>(null);

  useLayoutEffect(() => {
    if (!popover) {
      setCoords(null);
      return;
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const width = Math.min(300, vw - margin * 2);
    const estHeight = cardRef.current?.offsetHeight || 206;
    const centerX = popover.anchorRect.left + popover.anchorRect.width / 2;
    const left = Math.max(margin, Math.min(vw - margin - width, centerX - width / 2));
    const arrowX = Math.max(22, Math.min(width - 22, centerX - left));

    const bottomSafe = vw < 1024 ? 88 : 24;
    const spaceBelow = vh - bottomSafe - popover.anchorRect.bottom;
    const placement: 'below' | 'above' = spaceBelow >= estHeight + 14 ? 'below' : 'above';
    const top =
      placement === 'below'
        ? Math.min(vh - bottomSafe - estHeight, popover.anchorRect.bottom + 12)
        : Math.max(margin + 64, popover.anchorRect.top - estHeight - 12);

    setCoords({ left, top, width, placement, arrowX });
  }, [popover]);

  useEffect(() => {
    if (!popover) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (cardRef.current?.contains(target)) return;
      if (target?.closest?.('[data-lesson-node-btn="true"]')) return;
      onClose();
    };
    const onScrollOrResize = () => onClose();

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [popover, onClose]);

  const unitStyle = popover ? UNIT_STYLES[popover.unitIdx % UNIT_STYLES.length] : UNIT_STYLES[0];
  const ctaLabel =
    popover?.status === 'done'
      ? 'Ulangi'
      : popover?.status === 'locked'
        ? 'Lompat ke sini'
        : completedCount > 0
          ? 'Lanjut'
          : 'Mulai';

  return (
    <AnimatePresence>
      {popover && coords ? (
        <motion.div
          ref={cardRef}
          role="dialog"
          aria-modal="false"
          aria-label={`Detail pelajaran ${popover.lesson.title}`}
          data-testid="node-popover"
          initial={{
            opacity: 0,
            scale: 0.95,
            y: coords.placement === 'below' ? -6 : 6,
          }}
          animate={{ opacity: 1, scale: 1, y: 0, transition: POPOVER_ENTER }}
          exit={{
            opacity: 0,
            scale: 0.95,
            y: coords.placement === 'below' ? -4 : 4,
            transition: POPOVER_EXIT,
          }}
          className="fixed z-40 rounded-3xl border-2 border-[var(--border-strong)] bg-[var(--surface-elevated)] p-4 text-[var(--ink)] shadow-[0_14px_34px_-12px_rgba(7,27,43,0.34)]"
          style={{
            left: coords.left,
            top: coords.top,
            width: coords.width,
            borderTopColor: unitStyle.bg,
            borderTopWidth: '4px',
            transformOrigin: `${coords.arrowX}px ${coords.placement === 'below' ? 'top' : 'bottom'}`,
          }}
        >
          {/* Caret arrow pointing at node */}
          <span
            aria-hidden="true"
            className={`absolute h-3 w-3 -translate-x-1/2 rotate-45 ${
              coords.placement === 'below'
                ? '-top-[8px] border-t-4 border-l-2 bg-[var(--surface-elevated)]'
                : '-bottom-[7px] border-r-2 border-b-2 border-[var(--border-strong)] bg-[var(--surface-elevated)]'
            }`}
            style={{
              left: coords.arrowX,
              ...(coords.placement === 'below'
                ? { borderTopColor: unitStyle.bg, borderLeftColor: 'var(--border-strong)' }
                : {}),
            }}
          />

          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 space-y-0.5">
                <p className="text-[11px] font-bold tracking-wide text-[var(--accent)] uppercase">
                  Unit {popover.unitOrder} · {popover.lesson.level}
                  {popover.status === 'done' ? ' · Selesai' : ''}
                </p>
                <h3 className="text-[16px] leading-snug font-bold text-[var(--ink)]">
                  {popover.lesson.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup pratinjau pelajaran"
                className="hit-44 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="text-[13px] leading-snug text-[var(--ink-muted)]">
              {popover.lesson.summary}
            </p>

            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[var(--ink-muted)] tabular-nums">
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-2.5 py-1">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {popover.lesson.estimatedMinutes}&nbsp;mnt
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--xp-soft)] px-2.5 py-1 text-[var(--xp)]">
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                +{popover.lesson.xpReward}&nbsp;XP
              </span>
              {popover.bestScore !== undefined ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--success-soft)] px-2.5 py-1 text-[var(--success)]">
                  Skor {popover.bestScore}%
                </span>
              ) : null}
            </div>

            <Link
              href={`/learn/${popover.lesson.id}`}
              onClick={onClose}
              className={`inline-flex min-h-12 w-full items-center justify-center gap-1.5 rounded-2xl px-4 text-[14px] font-bold tracking-[0.03em] uppercase ${
                popover.status === 'done'
                  ? 'tactile-success'
                  : 'tactile-primary'
              }`}
            >
              {popover.status === 'done' ? (
                <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              )}
              {ctaLabel}
            </Link>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

export function LearningPathView() {
  const { mascotId, progress, claimChest } = useLearning();
  const systemReduced = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const prefersReduced = mounted && Boolean(systemReduced);

  const [activeUnitIdx, setActiveUnitIdx] = useState(0);
  const [guideUnit, setGuideUnit] = useState<CurriculumUnit | null>(null);
  const [popover, setPopover] = useState<OpenPopoverState | null>(null);
  const [mascotState, setMascotState] = useState<MascotExpression>('happy');
  const [chestToast, setChestToast] = useState<string | null>(null);
  const [jumpDirection, setJumpDirection] = useState<'up' | 'down' | null>(null);

  const moodTimerRef = useRef<number | null>(null);
  const sectionRefs = useRef<Array<HTMLElement | null>>([]);
  const activeNodeRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Calm initial mascot wave after ~2 jump cycles (respecting reduced motion).
  useEffect(() => {
    if (!mounted || prefersReduced) return;
    moodTimerRef.current = window.setTimeout(() => {
      setMascotState('idle');
      moodTimerRef.current = null;
    }, MASCOT_HAPPY_SETTLE_MS);
    return () => {
      if (moodTimerRef.current !== null) window.clearTimeout(moodTimerRef.current);
    };
  }, [mounted, prefersReduced]);

  // Track which unit section is in view to update the single sticky unit banner.
  useEffect(() => {
    const els = sectionRefs.current.filter((el): el is HTMLElement => el !== null);
    if (els.length === 0) return;

    const updateActiveUnit = () => {
      const scrollBottom = window.scrollY + window.innerHeight;
      const docHeight = document.documentElement.scrollHeight;
      if (scrollBottom >= docHeight - 64) {
        setActiveUnitIdx(els.length - 1);
        return;
      }
      const probeY = 160;
      let chosen = 0;
      for (let i = 0; i < els.length; i++) {
        const rect = els[i].getBoundingClientRect();
        if (rect.top <= probeY) chosen = i;
      }
      setActiveUnitIdx(chosen);
    };

    updateActiveUnit();
    window.addEventListener('scroll', updateActiveUnit, { passive: true });
    window.addEventListener('resize', updateActiveUnit);
    return () => {
      window.removeEventListener('scroll', updateActiveUnit);
      window.removeEventListener('resize', updateActiveUnit);
    };
  }, []);

  // Track whether the current active node is out of viewport to toggle the jump-to-current button.
  useEffect(() => {
    const updateJump = () => {
      const el = activeNodeRef.current;
      if (!el) {
        setJumpDirection(null);
        return;
      }
      const rect = el.getBoundingClientRect();
      const topSafe = window.innerWidth < 1024 ? 128 : 112;
      const bottomSafe = window.innerWidth < 1024 ? 88 : 24;
      if (rect.bottom < topSafe) {
        setJumpDirection('up');
      } else if (rect.top > window.innerHeight - bottomSafe) {
        setJumpDirection('down');
      } else {
        setJumpDirection(null);
      }
    };

    updateJump();
    window.addEventListener('scroll', updateJump, { passive: true });
    window.addEventListener('resize', updateJump);
    return () => {
      window.removeEventListener('scroll', updateJump);
      window.removeEventListener('resize', updateJump);
    };
  }, [progress.completedLessonIds.length]);

  const triggerMood = useCallback(
    (next: MascotExpression, durationMs = 1500) => {
      if (moodTimerRef.current !== null) window.clearTimeout(moodTimerRef.current);
      setMascotState(next);
      if (prefersReduced) return;
      moodTimerRef.current = window.setTimeout(() => {
        setMascotState('idle');
        moodTimerRef.current = null;
      }, durationMs);
    },
    [prefersReduced]
  );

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
    triggerMood('happy', MASCOT_HAPPY_SETTLE_MS);
    setChestToast(`Peti Unit ${unitOrder} terbuka: +${UNIT_CHEST_XP} XP & +${UNIT_CHEST_GEMS} Permata.`);
    window.setTimeout(() => setChestToast(null), 3200);
  };

  const handleOpenNode = (
    event: React.MouseEvent<HTMLButtonElement>,
    payload: Omit<OpenPopoverState, 'anchorRect'>
  ) => {
    const group = event.currentTarget.closest('[data-node-group="true"]') as HTMLElement | null;
    const rect = (group ?? event.currentTarget).getBoundingClientRect();
    setPopover((curr) =>
      curr?.lesson.id === payload.lesson.id
        ? null
        : {
            ...payload,
            anchorRect: {
              left: rect.left,
              right: rect.right,
              top: rect.top,
              bottom: rect.bottom,
              width: rect.width,
              height: rect.height,
            },
          }
    );
  };

  const handleJumpToCurrent = () => {
    const el = activeNodeRef.current;
    if (!el) return;
    el.scrollIntoView({
      behavior: prefersReduced ? 'auto' : 'smooth',
      block: 'center',
    });
  };

  return (
    <div className="flex w-full flex-col gap-6 pb-10">
      <h1 className="sr-only">Jalur belajar bahasa Inggris A1 sampai A2</h1>

      {/* Sticky single active unit banner with smooth unit color transition & Panduan button */}
      <div className="sticky top-[calc(env(safe-area-inset-top,0px)+3.75rem)] z-20 lg:top-4">
        <div
          className="relative overflow-hidden rounded-3xl px-4 py-4 transition-[background-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none sm:px-6 sm:py-4.5"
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
            <div className="min-w-0 space-y-1.5">
              <p
                className="text-[11px] font-bold tracking-[0.06em] uppercase tabular-nums"
                style={{ color: activeUnitStyle.sub }}
              >
                Unit {activeUnit.order} · {activeUnit.level} · {activeUnitDone}/{activeUnit.lessons.length} selesai
              </p>
              <p className="text-[17px] leading-snug font-bold sm:text-[21px]">
                {activeUnit.title}
              </p>
              <div className="w-36 sm:w-48">
                <ProgressBar
                  value={activeUnitRatio * 100}
                  max={100}
                  label={`Progres Unit ${activeUnit.order}`}
                  heightClass="h-2"
                  fillClass="bg-white"
                  trackClass=""
                  trackStyle={{ backgroundColor: activeUnitStyle.chip }}
                  gloss={false}
                  minVisibleRatio={0.05}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setGuideUnit(activeUnit)}
              className="tactile-chip inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-2xl border-2 border-white/30 bg-white/16 px-3.5 text-[12px] font-bold tracking-[0.03em] text-white uppercase shadow-[0_3px_0_rgba(0,0,0,0.22)] hover:bg-white/24"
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
          const unitStyle = UNIT_STYLES[unitIdx % UNIT_STYLES.length];
          const unitDone = unit.lessons.filter((l) => completedSet.has(l.id)).length;
          const unitComplete = unitDone >= unit.lessons.length;
          const chestClaimed = progress.claimedChestUnitIds.includes(unit.id);
          const pathItemsCount = unit.lessons.length + 1;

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
              {/* Unit divider heading with subtle unit color accent */}
              <div className="flex w-full items-center gap-3">
                <span className="h-px flex-1 bg-[var(--border)]" aria-hidden="true" />
                <button
                  type="button"
                  id={`unit-divider-${unit.id}`}
                  onClick={() => setGuideUnit(unit)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-[13px] font-bold text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                >
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: unitStyle.bg }}
                  />
                  <span>
                    Unit {unit.order}: {unit.title}
                  </span>
                </button>
                <span className="h-px flex-1 bg-[var(--border)]" aria-hidden="true" />
              </div>

              {/* Relative lane hosting winding circular nodes + free-standing mascot beside curve */}
              <div className="relative w-full max-w-[460px] px-2 pt-4 pb-2">
                {unitIdx === 0 ? (
                  <div
                    className={`pointer-events-auto absolute top-[128px] right-0 z-10 hidden flex-col items-center transition-opacity duration-150 sm:flex lg:-right-2 ${
                      popover?.unitIdx === 0 ? 'pointer-events-none opacity-0' : 'opacity-100'
                    }`}
                  >
                    <div className="mb-1.5 max-w-[138px] rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-center text-[11px] leading-snug font-semibold text-[var(--ink)] shadow-xs">
                      {mascotTip}
                    </div>
                    <button
                      type="button"
                      data-mascot-slot={mascotId}
                      onClick={() => triggerMood('encourage', 1200)}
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
                    const isPopoverOpen = popover?.lesson.id === lesson.id;

                    const nodeClass =
                      status === 'done'
                        ? 'tactile-node tactile-node-done'
                        : status === 'active'
                          ? 'tactile-node tactile-node-active'
                          : 'tactile-node tactile-node-locked';

                    const nodeAria =
                      status === 'done'
                        ? `${lesson.title}, selesai${bestScore !== undefined ? `, skor ${bestScore} persen` : ''}. Ketuk untuk buka detail.`
                        : status === 'active'
                          ? `${lesson.title}, ${completedCount > 0 ? 'lanjut belajar' : 'mulai sekarang'}. Ketuk untuk buka detail.`
                          : `${lesson.title}, belum dibuka. Ketuk untuk lompat.`;

                    return (
                      <motion.li
                        key={lesson.id}
                        initial={unitIdx === 0 ? false : { opacity: 0.2, y: 10 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, amount: 'some' }}
                        transition={{
                          duration: 0.2,
                          delay: unitIdx === 0 ? 0 : idx * LIST_STAGGER_SEC,
                          ease: EASE_OUT,
                        }}
                        className="flex flex-col items-center"
                      >
                        <div className="relative h-[94px] w-full">
                          <div
                            data-node-group="true"
                            ref={isActive || (allCompleted && globalIdx === totalLessons - 1) ? activeNodeRef : undefined}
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
                                  className="floating-label-bob pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 rounded-xl border-2 border-[var(--accent-border)] bg-[var(--surface-elevated)] px-3 py-1 text-[11px] font-bold tracking-[0.06em] whitespace-nowrap text-[var(--accent)] uppercase shadow-[0_3px_0_var(--border)]"
                                >
                                  {completedCount > 0 ? 'Lanjut' : 'Mulai'}
                                </span>
                              </>
                            ) : null}

                            <button
                              type="button"
                              data-lesson-node-btn="true"
                              aria-expanded={isPopoverOpen}
                              aria-label={nodeAria}
                              onClick={(e) =>
                                handleOpenNode(e, {
                                  lesson,
                                  unitOrder: unit.order,
                                  unitIdx,
                                  status,
                                  bestScore,
                                })
                              }
                              className={`relative z-10 flex h-[70px] w-[70px] items-center justify-center rounded-full ${nodeClass} ${
                                isPopoverOpen ? 'ring-4 ring-[var(--accent-tint)]' : ''
                              }`}
                            >
                              {status === 'done' ? (
                                <Check className="h-7 w-7" strokeWidth={3} aria-hidden="true" />
                              ) : status === 'active' ? (
                                <Play className="ml-0.5 h-7 w-7 fill-current" aria-hidden="true" />
                              ) : (
                                <Lock className="h-6 w-6" aria-hidden="true" />
                              )}
                            </button>

                            <span className="mt-2 max-w-[172px] rounded-full bg-[var(--bg)]/88 px-2 py-0.5 text-center text-[11px] leading-tight font-semibold text-[var(--ink-muted)]">
                              {lesson.title}
                              {status === 'done' && bestScore !== undefined ? (
                                <span className="ml-1 font-bold text-[var(--success)] tabular-nums">
                                  · {bestScore}%
                                </span>
                              ) : null}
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
                                className="floating-label-bob pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 rounded-xl border border-[var(--xp-border)] bg-[var(--xp-soft)] px-3 py-1 text-[11px] font-bold tracking-[0.05em] whitespace-nowrap text-[var(--xp)] uppercase shadow-xs"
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

      {/* Floating "Lompat ke posisi sekarang" button when active node scrolls out of view */}
      <AnimatePresence>
        {jumpDirection ? (
          <motion.button
            type="button"
            data-testid="jump-to-current"
            onClick={handleJumpToCurrent}
            initial={{ opacity: 0, y: 12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: POPOVER_ENTER }}
            exit={{ opacity: 0, y: 10, scale: 0.95, transition: POPOVER_EXIT }}
            className="tactile-secondary fixed right-4 bottom-[calc(env(safe-area-inset-bottom,0px)+5.25rem)] z-30 inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[12px] font-bold text-[var(--accent)] lg:right-[316px] lg:bottom-6 xl:right-[348px]"
          >
            {jumpDirection === 'up' ? (
              <ArrowUp className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <ArrowDown className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>Ke posisi sekarang</span>
          </motion.button>
        ) : null}
      </AnimatePresence>

      <NodePopover
        popover={popover}
        completedCount={completedCount}
        onClose={() => setPopover(null)}
      />

      <UnitGuideModal unit={guideUnit} onClose={() => setGuideUnit(null)} />
    </div>
  );
}
