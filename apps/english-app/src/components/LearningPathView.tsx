'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  MASCOT_IDS,
  MASCOT_RIGS,
  Mascot,
  type MascotExpression,
  type MascotId,
} from '@dugongin/mascot';
import {
  ArrowRight,
  Award,
  Check,
  Clock,
  Lock,
  Play,
} from 'lucide-react';
import { useLearning } from '@/components/providers/LearningProvider';
import { ALL_LESSONS, CURRICULUM_UNITS } from '@/data/curriculum';
import { EASE_OUT, LIST_STAGGER_SEC, SPRING_CRITICALLY_DAMPED } from '@/lib/motion';

const fmtNum = new Intl.NumberFormat('id-ID');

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

const MASCOT_BUBBLES: Record<
  MascotId,
  { start: string; progress: string; done: string }
> = {
  vanvan: {
    start: 'Halo, aku Vanvan. Yuk mulai dari sapaan harian dulu.',
    progress: 'Ritmemu makin enak. Coba lanjut satu sesi lagi?',
    done: 'Semua unit beres! Boleh ulangi frasa favoritmu.',
  },
  grivin: {
    start: 'Aku Grivin. Putar tempo 0,75× biar tiap bunyi jelas.',
    progress: 'Telingamu makin peka. Lanjut pelajaran berikutnya ya.',
    done: 'Tuntas semua! Coba bandingkan lagi aksen US dan UK.',
  },
  jejes: {
    start: 'Aku Jejes. Cukup beberapa frasa baru tiap hari.',
    progress: 'Kosakatamu terus nambah. Pelan tapi nempel.',
    done: 'Semua selesai! Simpan frasa yang sering kamu pakai.',
  },
  zazam: {
    start: 'Aku Zazam. Siap susun kalimat Inggris pertamamu?',
    progress: 'Mantap, tinggal beberapa langkah lagi di jalur ini.',
    done: 'Keren, seluruh jalur A1–A2 sudah kamu bereskan.',
  },
};

// Track x-coordinates (in % of the fixed-width winding node lane).
const NODE_X_PCT = [50, 31, 69] as const;

function getNodeXPct(index: number): number {
  return NODE_X_PCT[index % NODE_X_PCT.length];
}

function getBubbleText(
  mascotId: MascotId,
  completedCount: number,
  totalLessons: number
): string {
  const lines = MASCOT_BUBBLES[mascotId];
  if (completedCount === 0) return lines.start;
  if (completedCount >= totalLessons) return lines.done;
  return lines.progress;
}

export function LearningPathView() {
  const { mascotId, setMascotId, progress } = useLearning();
  const [mascotState, setMascotState] = useState<MascotExpression>('happy');
  const moodTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (moodTimerRef.current !== null) window.clearTimeout(moodTimerRef.current);
    };
  }, []);

  const triggerMood = (next: MascotExpression, durationMs = 1100) => {
    if (moodTimerRef.current !== null) window.clearTimeout(moodTimerRef.current);
    setMascotState(next);
    moodTimerRef.current = window.setTimeout(() => {
      setMascotState('idle');
    }, durationMs);
  };

  const handleSelectMascot = (id: MascotId) => {
    setMascotId(id);
    triggerMood('happy', 1000);
  };

  const completedSet = new Set(progress.completedLessonIds);
  const completedCount = completedSet.size;
  const totalLessons = ALL_LESSONS.length;
  const overallRatio = totalLessons > 0 ? completedCount / totalLessons : 0;

  const nextLesson =
    ALL_LESSONS.find((lesson) => !completedSet.has(lesson.id)) ?? ALL_LESSONS[0];
  const allCompleted = completedCount >= totalLessons && totalLessons > 0;
  const activeMascot = MASCOT_RIGS[mascotId];
  const bubbleText = getBubbleText(mascotId, completedCount, totalLessons);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_292px] lg:gap-8 xl:grid-cols-[minmax(0,1fr)_316px]">
      {/* Center learning path workspace */}
      <div className="flex min-w-0 flex-col gap-6">
        {/* Compact workspace bar (no marketing hero) */}
        <header className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-2.5">
              <h1 className="text-[24px] leading-tight font-bold text-[var(--ink)] sm:text-[28px]">
                Jalur belajar
              </h1>
              <span className="rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[12px] font-semibold text-[var(--ink-muted)]">
                A1–A2
              </span>
            </div>
            <span className="text-[13px] font-semibold text-[var(--accent)] tabular-nums">
              {completedCount} dari {totalLessons} selesai
            </span>
          </div>

          <div
            className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-high)]"
            role="progressbar"
            aria-label="Progres total jalur belajar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(overallRatio * 100)}
          >
            <div
              className="h-full w-full origin-left rounded-full bg-[var(--accent)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              style={{ transform: `scaleX(${overallRatio <= 0 ? 0 : Math.max(0.03, overallRatio)})` }}
            />
          </div>
        </header>

        {/* Compact mobile/tablet mascot card (< lg) */}
        <section
          aria-label="Pendamping belajar"
          className="ocean-glass flex flex-col gap-3 rounded-3xl p-4 lg:hidden"
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => triggerMood('encourage', 900)}
              aria-label={`Sapa ${activeMascot.displayName}`}
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]"
            >
              <Mascot character={mascotId} state={mascotState} size={52} />
            </button>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] font-bold text-[var(--ink)]">
                  {activeMascot.displayName}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--xp-border)] bg-[var(--xp-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--xp)] tabular-nums sm:hidden">
                  <Award className="h-3 w-3" aria-hidden="true" />
                  {fmtNum.format(progress.xp)} XP
                </span>
              </div>
              <p className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-[13px] leading-snug text-[var(--ink)]">
                {bubbleText}
              </p>
            </div>
          </div>

          <div
            className="grid grid-cols-4 gap-1.5"
            role="radiogroup"
            aria-label="Pilih maskot pendamping"
          >
            {MASCOT_IDS.map((id) => {
              const rig = MASCOT_RIGS[id];
              const selected = mascotId === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => handleSelectMascot(id)}
                  className={`relative flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1.5 text-[11px] font-semibold ${
                    selected
                      ? 'border-[var(--accent-border)] text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--surface-low)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {selected ? (
                    <motion.span
                      layoutId="mobile-mascot-pill"
                      transition={SPRING_CRITICALLY_DAMPED}
                      className="absolute inset-0 rounded-xl bg-[var(--accent-tint)]"
                    />
                  ) : null}
                  <span className="relative z-10 flex flex-col items-center gap-0.5">
                    <Mascot
                      character={id}
                      state={selected ? 'happy' : 'idle'}
                      size={28}
                    />
                    <span className="truncate">{rig.displayName}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Units and tactile winding lesson nodes */}
        <div className="flex flex-col gap-10">
          {CURRICULUM_UNITS.map((unit, unitIdx) => {
            const unitDone = unit.lessons.filter((l) => completedSet.has(l.id)).length;
            const unitRatio =
              unit.lessons.length > 0 ? unitDone / unit.lessons.length : 0;
            const style = UNIT_STYLES[unitIdx % UNIT_STYLES.length];

            return (
              <motion.section
                key={unit.id}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.12 }}
                transition={{ duration: 0.28, ease: EASE_OUT }}
                aria-labelledby={`unit-title-${unit.id}`}
                className="flex flex-col gap-5"
              >
                {/* Characteristic unit header banner */}
                <div
                  className="relative overflow-hidden rounded-3xl px-5 py-5 sm:px-6 sm:py-5"
                  style={{
                    backgroundColor: style.bg,
                    color: style.ink,
                    boxShadow: `0 5px 0 ${style.lip}`,
                  }}
                >
                  {/* Subtle ocean wave contour watermark */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 360 120"
                    className="pointer-events-none absolute -right-4 -bottom-2 h-28 w-56 opacity-15"
                    fill="none"
                  >
                    <path
                      d="M0 78 C50 48, 100 108, 160 72 C220 36, 280 96, 360 54"
                      stroke="currentColor"
                      strokeWidth="14"
                      strokeLinecap="round"
                    />
                    <path
                      d="M24 106 C80 78, 130 120, 192 92 C254 64, 302 108, 360 82"
                      stroke="currentColor"
                      strokeWidth="10"
                      strokeLinecap="round"
                    />
                  </svg>

                  <div className="relative z-10 flex flex-col gap-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-bold"
                        style={{ backgroundColor: style.chip }}
                      >
                        Unit {unit.order} · {unit.level}
                      </span>
                      <span
                        className="rounded-full px-2.5 py-1 text-[12px] font-bold tabular-nums"
                        style={{ backgroundColor: style.chip }}
                      >
                        {unitDone}/{unit.lessons.length}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h2
                        id={`unit-title-${unit.id}`}
                        className="text-[20px] leading-snug font-bold sm:text-[22px]"
                      >
                        {unit.title}
                      </h2>
                      <p
                        className="max-w-[52ch] text-[13px] leading-relaxed sm:text-[14px]"
                        style={{ color: style.sub }}
                      >
                        {unit.description}
                      </p>
                    </div>

                    <div
                      className="mt-1 h-2 w-full max-w-xs overflow-hidden rounded-full"
                      style={{ backgroundColor: style.chip }}
                    >
                      <div
                        className="h-full w-full origin-left rounded-full bg-white transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                        style={{ transform: `scaleX(${unitRatio <= 0 ? 0 : Math.max(0.04, unitRatio)})` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Winding node path */}
                <ol className="flex flex-col">
                  {unit.lessons.map((lesson, idx) => {
                    const done = completedSet.has(lesson.id);
                    const isActive = !allCompleted && lesson.id === nextLesson.id && !done;
                    const status: NodeStatus = done
                      ? 'done'
                      : isActive
                        ? 'active'
                        : 'locked';
                    const bestScore = progress.lessonScores[lesson.id];
                    const xPct = getNodeXPct(idx);
                    const hasNext = idx < unit.lessons.length - 1;
                    const nextXPct = hasNext ? getNodeXPct(idx + 1) : xPct;
                    const connectorDone = done;

                    const nodeButtonClass =
                      status === 'done'
                        ? 'tactile-node tactile-node-done'
                        : status === 'active'
                          ? 'tactile-node tactile-node-active'
                          : 'tactile-node tactile-node-locked';

                    const nodeLabel =
                      status === 'done'
                        ? `${lesson.title}, selesai${bestScore !== undefined ? `, skor ${bestScore} persen` : ''}. Ketuk untuk mengulang.`
                        : status === 'active'
                          ? `${lesson.title}, aktif sekarang, ${lesson.estimatedMinutes} menit, tambah ${lesson.xpReward} XP.`
                          : `${lesson.title}, terkunci. Ketuk bila ingin lompat lebih dulu.`;

                    return (
                      <motion.li
                        key={lesson.id}
                        initial={{ opacity: 0, y: 10 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, amount: 0.25 }}
                        transition={{
                          duration: 0.24,
                          delay: idx * LIST_STAGGER_SEC,
                          ease: EASE_OUT,
                        }}
                        className="flex flex-col"
                      >
                        <div className="grid grid-cols-[118px_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[148px_minmax(0,1fr)] sm:gap-5">
                          {/* Winding circular tactile node lane */}
                          <div className="relative flex h-[92px] w-full items-center justify-center sm:h-[100px]">
                            <div
                              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
                              style={{ left: `${xPct}%` }}
                            >
                              {status === 'active' ? (
                                <>
                                  <span
                                    aria-hidden="true"
                                    className="active-node-halo pointer-events-none absolute -inset-1.5 rounded-full border-2 border-[var(--accent)]"
                                  />
                                  <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 rounded-full border border-[var(--accent-border)] bg-[var(--surface-elevated)] px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap text-[var(--accent)] shadow-sm"
                                  >
                                    {completedCount > 0 ? 'Lanjut' : 'Mulai'}
                                  </span>
                                </>
                              ) : null}

                              <Link
                                href={`/learn/${lesson.id}`}
                                aria-label={nodeLabel}
                                className={`relative z-10 flex h-14 w-14 items-center justify-center rounded-full sm:h-[68px] sm:w-[68px] ${nodeButtonClass}`}
                              >
                                {status === 'done' ? (
                                  <Check className="h-6 w-6 sm:h-7 sm:w-7" strokeWidth={3} aria-hidden="true" />
                                ) : status === 'active' ? (
                                  <Play className="ml-0.5 h-6 w-6 fill-current sm:h-7 sm:w-7" aria-hidden="true" />
                                ) : (
                                  <Lock className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
                                )}
                              </Link>
                            </div>
                          </div>

                          {/* Tactile lesson info card */}
                          <Link
                            href={`/learn/${lesson.id}`}
                            className={`group flex min-w-0 flex-col gap-2 rounded-2xl border p-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-4 ${
                              status === 'active'
                                ? 'editor-card border-[var(--accent-border)] shadow-[0_4px_0_var(--accent-border)] active:translate-y-[2px] active:shadow-[0_2px_0_var(--accent-border)]'
                                : status === 'done'
                                  ? 'border-[var(--success-border)] bg-[var(--surface-elevated)] shadow-[0_3px_0_var(--success-soft)] hover:border-[var(--success)] active:translate-y-[2px]'
                                  : 'border-[var(--border)] bg-[var(--surface-subtle)]/80 hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)] active:translate-y-[1px]'
                            } transition-[transform,border-color,background-color,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]`}
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3
                                  className={`text-[15px] leading-snug font-bold ${
                                    status === 'locked'
                                      ? 'text-[var(--ink-muted)] group-hover:text-[var(--ink)]'
                                      : 'text-[var(--ink)]'
                                  }`}
                                >
                                  {lesson.title}
                                </h3>
                                {status === 'done' ? (
                                  <span className="rounded-full bg-[var(--success-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--success)] tabular-nums">
                                    Selesai{bestScore !== undefined ? ` · ${bestScore}%` : ''}
                                  </span>
                                ) : status === 'locked' ? (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-muted)]">
                                    Terkunci
                                  </span>
                                ) : null}
                              </div>

                              <p className="max-w-[44ch] text-[13px] leading-snug text-[var(--ink-muted)]">
                                {lesson.summary}
                              </p>

                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[12px] font-medium text-[var(--ink-muted)] tabular-nums">
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                                  {lesson.estimatedMinutes}&nbsp;mnt
                                </span>
                                <span className="inline-flex items-center gap-1 font-semibold text-[var(--xp)]">
                                  <Award className="h-3.5 w-3.5" aria-hidden="true" />
                                  +{lesson.xpReward}&nbsp;XP
                                </span>
                                <span>{lesson.phrases.length}&nbsp;frasa</span>
                              </div>
                            </div>

                            <span
                              className={`inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-bold ${
                                status === 'active'
                                  ? 'tactile-primary'
                                  : status === 'done'
                                    ? 'border border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)]'
                                    : 'border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink-muted)] group-hover:border-[var(--accent-border)] group-hover:text-[var(--accent)]'
                              }`}
                            >
                              {status === 'done'
                                ? 'Ulangi'
                                : status === 'active'
                                  ? completedCount > 0
                                    ? 'Lanjut'
                                    : 'Mulai'
                                  : 'Lompat'}
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                          </Link>
                        </div>

                        {/* Exact curved SVG path segment connecting node centers */}
                        {hasNext ? (
                          <div
                            aria-hidden="true"
                            className="grid grid-cols-[118px_minmax(0,1fr)] gap-3 sm:grid-cols-[148px_minmax(0,1fr)] sm:gap-5"
                          >
                            <svg
                              viewBox="0 0 100 32"
                              preserveAspectRatio="none"
                              className="h-7 w-full overflow-visible"
                            >
                              <path
                                d={`M ${xPct} -8 C ${xPct} 14, ${nextXPct} 18, ${nextXPct} 40`}
                                fill="none"
                                stroke={connectorDone ? 'var(--success)' : 'var(--border-strong)'}
                                strokeWidth={connectorDone ? 4 : 3}
                                strokeLinecap="round"
                                strokeDasharray={connectorDone ? undefined : '5 6'}
                                vectorEffect="non-scaling-stroke"
                              />
                            </svg>
                            <div />
                          </div>
                        ) : null}
                      </motion.li>
                    );
                  })}
                </ol>
              </motion.section>
            );
          })}
        </div>
      </div>

      {/* Desktop sticky companion rail */}
      <aside
        aria-label="Panel pendamping belajar"
        className="hidden lg:sticky lg:top-8 lg:flex lg:flex-col lg:gap-4 lg:self-start"
      >
        <div className="ocean-glass flex flex-col gap-4 rounded-3xl p-5">
          <div className="flex flex-col items-center gap-3 text-center">
            <button
              type="button"
              onClick={() => triggerMood('encourage', 950)}
              aria-label={`Sapa ${activeMascot.displayName}`}
              className="flex h-28 w-28 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--accent-border)]"
            >
              <Mascot character={mascotId} state={mascotState} size={96} />
            </button>

            {/* Speech bubble with subtle upward pointer */}
            <div className="relative w-full rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-3 text-left">
              <span
                aria-hidden="true"
                className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-t border-l border-[var(--border)] bg-[var(--surface-subtle)]"
              />
              <p className="text-[12px] font-bold text-[var(--accent)]">
                {activeMascot.displayName} · {activeMascot.role}
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-[var(--ink)]">
                {bubbleText}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-[12px] font-semibold text-[var(--ink-muted)]">
              Ganti teman belajar
            </p>
            <div
              className="grid grid-cols-4 gap-1.5"
              role="radiogroup"
              aria-label="Pilih maskot pendamping"
            >
              {MASCOT_IDS.map((id) => {
                const rig = MASCOT_RIGS[id];
                const selected = mascotId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => handleSelectMascot(id)}
                    className={`relative flex min-h-[70px] flex-col items-center justify-center gap-1 rounded-2xl border px-1 py-2 text-[11px] font-semibold ${
                      selected
                        ? 'border-[var(--accent-border)] text-[var(--accent)]'
                        : 'border-[var(--border)] bg-[var(--surface-low)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {selected ? (
                      <motion.span
                        layoutId="desktop-mascot-pill"
                        transition={SPRING_CRITICALLY_DAMPED}
                        className="absolute inset-0 rounded-2xl bg-[var(--accent-tint)]"
                      />
                    ) : null}
                    <span className="relative z-10 flex flex-col items-center gap-1">
                      <Mascot
                        character={id}
                        state={selected ? 'happy' : 'idle'}
                        size={34}
                      />
                      <span className="truncate">{rig.displayName}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Next lesson quick card */}
        <div className="editor-card flex flex-col gap-3.5 rounded-3xl p-5">
          <div className="space-y-1">
            <p className="text-[12px] font-semibold text-[var(--accent)]">
              {allCompleted ? 'Semua unit selesai' : 'Langkah berikutnya'}
            </p>
            <h2 className="text-[16px] leading-snug font-bold text-[var(--ink)]">
              {nextLesson.title}
            </h2>
            <p className="text-[12px] font-medium text-[var(--ink-muted)] tabular-nums">
              {nextLesson.estimatedMinutes}&nbsp;mnt · +{nextLesson.xpReward}&nbsp;XP
            </p>
          </div>

          <Link
            href={`/learn/${nextLesson.id}`}
            className="tactile-primary inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full px-4 text-[13px] font-bold"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            {allCompleted
              ? 'Ulangi sesi'
              : completedCount > 0
                ? 'Lanjut sesi'
                : 'Mulai sesi'}
          </Link>

          <Link
            href="/practice"
            className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full text-[13px] font-semibold text-[var(--ink-muted)] hover:text-[var(--accent)]"
          >
            Latihan kalimat bebas
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </aside>
    </div>
  );
}
