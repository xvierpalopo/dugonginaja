'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { MASCOT_IDS, MASCOT_RIGS, Mascot } from '@dugongin/mascot';
import {
  ArrowRight,
  Award,
  Check,
  Clock,
  Flame,
  Play,
  Sparkles,
} from 'lucide-react';
import { AccentToggle } from '@/components/AccentToggle';
import { useLearning } from '@/components/providers/LearningProvider';
import { ALL_LESSONS, CURRICULUM_UNITS } from '@/data/curriculum';
import { EASE_OUT, LIST_STAGGER_SEC, SPRING_CRITICALLY_DAMPED } from '@/lib/motion';

const fmtNum = new Intl.NumberFormat('id-ID');

export function LearningPathView() {
  const { accent, setAccent, mascotId, setMascotId, progress } = useLearning();

  const completedSet = new Set(progress.completedLessonIds);
  const completedCount = completedSet.size;
  const totalLessons = ALL_LESSONS.length;
  const overallRatio = totalLessons > 0 ? completedCount / totalLessons : 0;

  const nextLesson =
    ALL_LESSONS.find((lesson) => !completedSet.has(lesson.id)) ?? ALL_LESSONS[0];
  const activeMascot = MASCOT_RIGS[mascotId];

  return (
    <div className="flex flex-col gap-12 sm:gap-16">
      {/* Hero section: balanced 2-column above-the-fold layout */}
      <section className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, ease: EASE_OUT }}
          className="flex flex-col items-start gap-5"
        >
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 text-[12px] font-semibold text-[var(--accent)]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            CEFR A1–A2 · Fokus Bicara
          </span>

          <h1 className="max-w-[18ch] text-3xl leading-[1.12] font-bold tracking-tight text-[var(--ink)] sm:text-[42px]">
            Belajar Inggris dengan cara baca santai Indonesia
          </h1>

          <p className="max-w-[48ch] text-[15px] leading-relaxed text-[var(--ink-muted)] sm:text-[16px]">
            Latih kalimat harian level pemula hingga menengah bawah, dengar tempo lambat, dan
            bandingkan bunyi Amerika serta British langsung di perangkatmu.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href={`/learn/${nextLesson.id}`}
              className="btn-primary inline-flex min-h-12 items-center gap-2 rounded-xl px-5 text-[14px] font-semibold"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              {completedCount > 0 && completedCount < totalLessons
                ? 'Lanjut Belajar'
                : completedCount === totalLessons
                  ? 'Ulangi Pelajaran'
                  : 'Mulai Pelajaran'}
            </Link>

            <Link
              href="/practice"
              className="btn-secondary inline-flex min-h-12 items-center gap-2 rounded-xl px-5 text-[14px] font-semibold"
            >
              Latihan Kalimat
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          {/* Compact real progress metrics */}
          <dl className="mt-2 grid w-full max-w-md grid-cols-3 gap-3 border-t border-[var(--border)] pt-5">
            <div className="flex flex-col gap-0.5">
              <dt className="text-[12px] text-[var(--ink-muted)]">Poin XP</dt>
              <dd className="flex items-center gap-1.5 text-[18px] font-bold text-[var(--ink)] tabular-nums">
                <Award className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                {fmtNum.format(progress.xp)}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[12px] text-[var(--ink-muted)]">Streak</dt>
              <dd className="flex items-center gap-1.5 text-[18px] font-bold text-[var(--ink)] tabular-nums">
                <Flame className="h-4 w-4 text-[var(--amber)]" aria-hidden="true" />
                {fmtNum.format(progress.streakDays)} hr
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[12px] text-[var(--ink-muted)]">Selesai</dt>
              <dd className="text-[18px] font-bold text-[var(--ink)] tabular-nums">
                {completedCount}/{totalLessons}
              </dd>
            </div>
          </dl>
        </motion.div>

        {/* Companion & accent selector card */}
        <motion.aside
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.06, ease: EASE_OUT }}
          className="surface-card flex flex-col gap-5 rounded-2xl p-5 sm:p-6"
          aria-label="Pengaturan pendamping dan aksen belajar"
        >
          <div className="flex items-center gap-4">
            <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
              <Mascot character={mascotId} state="happy" size={82} />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-[12px] font-semibold text-[var(--accent)]">
                Pendamping aktif
              </p>
              <h2 className="truncate text-[20px] font-bold text-[var(--ink)]">
                {activeMascot.displayName}
              </h2>
              <p className="text-[13px] text-[var(--ink-muted)]">
                {activeMascot.role}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-[12px] font-semibold text-[var(--ink-muted)]">
              Pilih teman belajar
            </p>
            <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Pilih maskot pendamping">
              {MASCOT_IDS.map((id) => {
                const rig = MASCOT_RIGS[id];
                const selected = mascotId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setMascotId(id)}
                    className={`relative flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 text-[12px] font-medium ${
                      selected
                        ? 'border-[var(--accent-border)] text-[var(--accent)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {selected ? (
                      <motion.span
                        layoutId="mascot-active-bg"
                        transition={SPRING_CRITICALLY_DAMPED}
                        className="absolute inset-0 rounded-xl bg-[var(--accent-soft)]"
                      />
                    ) : null}
                    <span className="relative z-10 flex flex-col items-center gap-1">
                      <Mascot character={id} state={selected ? 'happy' : 'idle'} size={40} />
                      <span>{rig.displayName}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
            <div className="space-y-0.5">
              <p className="text-[12px] font-semibold text-[var(--ink)]">Aksen utama</p>
              <p className="text-[12px] text-[var(--ink-muted)]">
                {accent === 'en-gb' ? 'British (RP)' : 'Amerika (General US)'}
              </p>
            </div>
            <AccentToggle value={accent} onChange={setAccent} layoutId="home-accent-pill" />
          </div>
        </motion.aside>
      </section>

      {/* Overall progress bar (GPU scaleX only) */}
      <section className="space-y-2.5" aria-label="Ringkasan progres jalur belajar">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[18px] font-bold text-[var(--ink)]">Peta Jalur A1–A2</h2>
          <span className="text-[13px] font-semibold text-[var(--accent)] tabular-nums">
            {Math.round(overallRatio * 100)}% selesai
          </span>
        </div>
        <div
          className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]"
          role="progressbar"
          aria-label="Progres total kurikulum"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(overallRatio * 100)}
        >
          <div
            className="h-full w-full origin-left rounded-full bg-[var(--accent)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            style={{ transform: `scaleX(${Math.max(0.02, overallRatio)})` }}
          />
        </div>
      </section>

      {/* Stepped vertical curriculum path (no repetitive 3-column card grid) */}
      <div className="flex flex-col gap-10">
        {CURRICULUM_UNITS.map((unit) => {
          const unitDone = unit.lessons.filter((l) => completedSet.has(l.id)).length;
          const unitRatio = unit.lessons.length > 0 ? unitDone / unit.lessons.length : 0;

          return (
            <motion.section
              key={unit.id}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.18 }}
              transition={{ duration: 0.34, ease: EASE_OUT }}
              className="grid grid-cols-1 gap-5 lg:grid-cols-[0.38fr_0.62fr] lg:gap-8"
              aria-labelledby={`unit-title-${unit.id}`}
            >
              {/* Unit header column */}
              <div className="flex flex-col gap-3">
                <div className="inline-flex w-fit items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[12px] font-semibold text-[var(--ink-muted)]">
                  <span>Unit {unit.order}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[var(--accent)]">{unit.level}</span>
                </div>

                <h3
                  id={`unit-title-${unit.id}`}
                  className="text-[22px] leading-snug font-bold text-[var(--ink)]"
                >
                  {unit.title}
                </h3>

                <p className="max-w-[38ch] text-[14px] leading-relaxed text-[var(--ink-muted)]">
                  {unit.description}
                </p>

                <div className="space-y-1.5 pt-1">
                  <div className="flex justify-between text-[12px] text-[var(--ink-muted)]">
                    <span>Progres unit</span>
                    <span className="tabular-nums font-semibold text-[var(--ink)]">
                      {unitDone}/{unit.lessons.length}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                    <div
                      className="h-full w-full origin-left rounded-full bg-[var(--accent)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                      style={{ transform: `scaleX(${unitRatio})` }}
                    />
                  </div>
                </div>
              </div>

              {/* Stepped lesson list */}
              <ol className="relative flex flex-col gap-3 border-l-2 border-[var(--border)] pl-5 sm:pl-6">
                {unit.lessons.map((lesson, idx) => {
                  const done = completedSet.has(lesson.id);
                  const bestScore = progress.lessonScores[lesson.id];
                  const isRecommended = lesson.id === nextLesson.id && !done;

                  return (
                    <motion.li
                      key={lesson.id}
                      initial={{ opacity: 0, x: -6 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true, amount: 0.2 }}
                      transition={{
                        duration: 0.24,
                        delay: idx * LIST_STAGGER_SEC,
                        ease: EASE_OUT,
                      }}
                      className="relative"
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute top-5 -left-[29px] flex h-4 w-4 items-center justify-center rounded-full border-2 sm:-left-[33px] ${
                          done
                            ? 'border-[var(--success)] bg-[var(--success)] text-white'
                            : isRecommended
                              ? 'border-[var(--accent)] bg-[var(--bg)]'
                              : 'border-[var(--border-strong)] bg-[var(--bg)]'
                        }`}
                      >
                        {done ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : null}
                      </span>

                      <Link
                        href={`/learn/${lesson.id}`}
                        className={`group flex flex-col gap-3 rounded-2xl border p-4 transition-[border-color,background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.99] sm:flex-row sm:items-center sm:justify-between sm:p-5 ${
                          isRecommended
                            ? 'border-[var(--accent-border)] bg-[var(--surface-elevated)] shadow-[var(--shadow-card)]'
                            : 'border-[var(--border)] bg-[var(--surface-elevated)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[15px] font-semibold text-[var(--ink)]">
                              {lesson.title}
                            </span>
                            {done ? (
                              <span className="rounded-md bg-[var(--success-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--success)]">
                                Selesai{bestScore !== undefined ? ` · ${bestScore}%` : ''}
                              </span>
                            ) : isRecommended ? (
                              <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                                Berikutnya
                              </span>
                            ) : null}
                          </div>
                          <p className="max-w-[52ch] text-[13px] leading-relaxed text-[var(--ink-muted)]">
                            {lesson.summary}
                          </p>
                          <div className="flex flex-wrap items-center gap-3 pt-1 text-[12px] text-[var(--ink-muted)] tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                              {lesson.estimatedMinutes} menit
                            </span>
                            <span className="inline-flex items-center gap-1 font-medium text-[var(--amber)]">
                              <Award className="h-3.5 w-3.5" aria-hidden="true" />
                              +{lesson.xpReward} XP
                            </span>
                            <span>{lesson.phrases.length} frasa</span>
                          </div>
                        </div>

                        <span className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--surface)] px-3.5 text-[13px] font-semibold text-[var(--ink)] group-hover:bg-[var(--accent-soft)] group-hover:text-[var(--accent)]">
                          {done ? 'Ulangi' : 'Buka'}
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      </Link>
                    </motion.li>
                  );
                })}
              </ol>
            </motion.section>
          );
        })}
      </div>
    </div>
  );
}
