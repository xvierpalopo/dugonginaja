'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { MASCOT_IDS, type MascotExpression, type MascotId } from '@dugongin/mascot';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { CheckIcon, ChestIcon, GuideIcon, LockIcon, PlayIcon } from '@/components/icons';
import { CompanionMascot } from '@/components/CompanionMascot';
import { hideMascotBubble } from '@/components/MascotSpeechBubble';
import { UnitGuide } from '@/components/UnitGuide';
import { useLearning } from '@/components/providers/LearningProvider';
import { COURSES } from '@/data/courses/registry';
import { getLessons, getUnits } from '@/data/curriculum';
import type { MascotLine } from '@/lib/mascot-lines';
import { POPOVER_ENTER, POPOVER_EXIT } from '@/lib/motion';
import { soundEngine } from '@/lib/sound-engine';
import { UNIT_CHEST_GEMS, UNIT_CHEST_XP, lessonXp } from '@/lib/progress';
import type { CourseId, CurriculumUnit, LessonItem } from '@/lib/types';

type NodeStatus = 'done' | 'active' | 'locked';

const UNIT_STYLES = [1, 2, 3].map((n) => ({
  bg: `var(--unit-${n}-bg)`,
  lip: `var(--unit-${n}-lip)`,
}));
const unitStyleOf = (index: number) => UNIT_STYLES[index % UNIT_STYLES.length];

/** Page greeting, by how far the learner is. */
const GREETINGS: Record<MascotId, Record<'start' | 'progress' | 'done', MascotLine>> = {
  nath: {
    start: { text: 'Mulai dari sini, yuk. Yang pendek dulu.' },
    progress: { text: 'Kamu sudah sampai sini! Lanjut?' },
    done: { text: 'Semua selesai! Ulang yang paling kamu suka.' },
  },
  jejes: {
    start: { text: 'Tekan Mulai. Sisanya gampang.' },
    progress: { text: 'Sudah jalan. Jangan berhenti di sini.' },
    done: { text: 'Semua beres. Ulang yang skornya rendah.' },
  },
  vanvan: {
    start: { text: 'Mulai dari sapaan. Minimal bisa bilang halo.' },
    progress: { text: 'Pelan-pelan aja. Aku juga ngos-ngosan.' },
    done: { text: 'Lho, habis? Ulang satu, temani aku.' },
  },
  zazam: {
    start: { text: 'Satu kalimat dulu. Dengarkan baik-baik.' },
    progress: { text: 'Kamu sudah sejauh ini. Kita sambung, ya.' },
    done: { text: 'Selesai. Coba lagi tanpa melihat teksnya.' },
  },
  dugong: {
    start: { text: 'Selamat datang! Bagian ini masih dangkal, kok.' },
    progress: { text: 'Kamu berenang jauh juga! Terus, yuk.' },
    done: { text: 'Sampai laut lepas! Tos sirip.' },
  },
};

const CHEST_HAPPY_MS = 3200;

/** How far each node sits from the middle, in px. Every second unit swings to the other side. */
const SWING = [0, -45, -70, -45, 0, 45, 70, 45] as const;
const nodeOffset = (unitIndex: number, index: number): number =>
  SWING[index % SWING.length] * (unitIndex % 2 === 0 ? 1 : -1);

/** The learner's own companion stands in the first unit; the others take turns after it. */
function mascotFor(unitIndex: number, companion: MascotId, courseId: CourseId): MascotId {
  if (unitIndex === 0) return companion;
  const others = MASCOT_IDS.filter((id) => id !== companion);
  const start = COURSES.findIndex(({ id }) => id === courseId);
  return others[(start + unitIndex - 1) % others.length];
}

/** What a node is about, in the colour of its unit. It hangs under the node and scrolls with the path. */
function NodePopover({
  lesson,
  status,
  bestScore,
  offset,
  unitIndex,
  onClose,
}: {
  lesson: LessonItem;
  status: NodeStatus;
  bestScore?: number;
  offset: number;
  unitIndex: number;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    ref.current?.scrollIntoView({ block: 'nearest', behavior: smooth ? 'smooth' : 'auto' });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!(e.target instanceof Element)) return;
      if (!ref.current?.contains(e.target) && !e.target.closest('[data-lesson-node-btn]')) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [onClose]);

  const locked = status === 'locked';
  const { bg } = unitStyleOf(unitIndex);
  return (
    <motion.div
      ref={ref}
      role="dialog"
      aria-label={lesson.title}
      data-testid="node-popover"
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1, transition: POPOVER_ENTER }}
      exit={{ opacity: 0, scale: 0.95, transition: POPOVER_EXIT }}
      className={`pointer-events-auto absolute top-[calc(100%+12px)] left-1/2 z-20 -ml-[148px] w-[296px] scroll-mt-36 scroll-mb-28 rounded-[15px] p-4 lg:scroll-mb-8 ${
        locked ? 'border-2 border-[var(--line)] bg-[var(--surface-elevated)] text-[var(--ink)]' : 'text-white'
      }`}
      style={{ backgroundColor: locked ? undefined : bg, transformOrigin: `${148 + offset}px 0` }}
    >
      <span
        aria-hidden="true"
        className={`absolute -top-[8px] h-4 w-4 -translate-x-1/2 rotate-45 rounded-tl-[3px] ${
          locked ? 'border-t-2 border-l-2 border-[var(--line)] bg-[var(--surface-elevated)]' : ''
        }`}
        style={{ left: 148 + offset, backgroundColor: locked ? undefined : bg }}
      />
      <h3 className="text-[19px] leading-snug font-bold">{lesson.title}</h3>
      <p className={`mt-1 text-[15px] leading-snug ${locked ? 'text-[var(--ink-muted)]' : 'text-white/90'}`}>
        {bestScore !== undefined ? `Skor terbaikmu ${bestScore}%.` : lesson.summary}
      </p>
      <Link
        href={`/learn/${lesson.id}`}
        className={`mt-4 flex h-12.5 items-center justify-center rounded-2xl text-[15px] font-bold tracking-[0.05em] uppercase ${
          locked ? 'tactile-secondary' : 'tactile-white'
        }`}
      >
        {locked ? 'Lompat ke sini' : `${status === 'done' ? 'Ulangi' : 'Mulai'} +${lessonXp(lesson.xpReward, status === 'done')} XP`}
      </Link>
    </motion.div>
  );
}

function StartBubble({ children }: { children: string }) {
  return (
    <span aria-hidden="true" className="start-bob pointer-events-none absolute bottom-[calc(100%+4px)] z-10">
      <span className="relative block rounded-[10px] border-2 border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-[17px] leading-6 font-bold tracking-[0.03em] whitespace-nowrap text-[var(--accent)] uppercase">
        {children}
        <span className="absolute -bottom-[8px] left-1/2 h-3.5 w-3.5 -translate-x-1/2 rotate-45 rounded-br-[3px] border-r-2 border-b-2 border-[var(--line)] bg-[var(--bg)]" />
      </span>
    </span>
  );
}

export function LearningPathView() {
  const { course, accent, mascotId, progress, claimChest } = useLearning();
  const units = getUnits(course.id);
  const lessons = getLessons(course.id);

  const [visibleUnit, setVisibleUnit] = useState(0);
  const [guideUnit, setGuideUnit] = useState<CurriculumUnit | null>(null);
  const [openLesson, setOpenLesson] = useState<string | null>(null);
  const [cheering, setCheering] = useState<string | null>(null);
  const [jump, setJump] = useState<'up' | 'down' | null>(null);
  const sections = useRef<Array<HTMLElement | null>>([]);
  const currentNode = useRef<HTMLLIElement | null>(null);

  const done = new Set(progress.completedLessonIds);
  const current = lessons.find((lesson) => !done.has(lesson.id));
  const currentUnit = current ? units.findIndex((unit) => unit.id === current.unitId) : units.length - 1;
  const stage = done.size === 0 ? 'start' : current ? 'progress' : 'done';

  useEffect(() => setOpenLesson(null), [course.id]);
  const closePopover = useCallback(() => setOpenLesson(null), []);

  // The banner names the unit under it; the arrow button appears once the current node is out of view.
  useEffect(() => {
    const update = () => {
      const { innerHeight, innerWidth, scrollY } = window;
      const atEnd = scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
      const els = sections.current.filter((el): el is HTMLElement => el?.isConnected ?? false);
      const passed = els.filter((el) => el.getBoundingClientRect().top <= 180).length - 1;
      setVisibleUnit(atEnd ? els.length - 1 : Math.max(0, passed));
      const node = currentNode.current?.getBoundingClientRect();
      const bottom = innerHeight - (innerWidth < 1024 ? 82 : 0);
      setJump(!node ? null : node.bottom < 150 ? 'up' : node.top > bottom ? 'down' : null);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [course.id, progress.completedLessonIds.length]);

  useEffect(() => {
    if (!cheering) return;
    const timer = window.setTimeout(() => setCheering(null), CHEST_HAPPY_MS);
    return () => window.clearTimeout(timer);
  }, [cheering]);

  const jumpToCurrent = () => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    currentNode.current?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
  };

  const banner = units[visibleUnit] ?? units[0];
  const bannerStyle = unitStyleOf(visibleUnit);

  return (
    <div data-course-content className="flex w-full flex-col">
      <h1 className="sr-only">Jalur belajar bahasa {course.name}</h1>

      <div
        data-bubble-avoid="3"
        className="sticky top-[calc(env(safe-area-inset-top,0px)+58px)] z-30 bg-[var(--bg)] pt-2 lg:top-0 lg:pt-6"
      >
        <div
          className="flex min-h-[78px] items-stretch rounded-[13px] text-white transition-colors duration-300 ease-out motion-reduce:transition-none lg:min-h-[90px]"
          style={{ backgroundColor: bannerStyle.bg, boxShadow: `0 4px 0 ${bannerStyle.lip}` }}
        >
          <div className="flex min-w-0 flex-1 flex-col justify-center px-4 py-3">
            <p className="text-[14px] leading-6 font-bold text-white/85 uppercase lg:text-[15px]">
              Unit {banner.order}, {banner.level}
            </p>
            <p data-testid="unit-title" className="truncate text-[19px] leading-7 font-bold lg:text-[22px]">
              {banner.title}
            </p>
          </div>
          <button
            type="button"
            data-testid="open-guide"
            onClick={() => {
              hideMascotBubble();
              setGuideUnit(banner);
            }}
            aria-haspopup="dialog"
            aria-label={`Panduan unit ${banner.order}`}
            className="guide-btn m-3 inline-flex shrink-0 items-center justify-center gap-2.5 self-center rounded-2xl px-3.5 text-[15px] font-bold tracking-[0.05em] uppercase"
            style={{ ['--guide-lip' as string]: bannerStyle.lip }}
          >
            <GuideIcon className="h-6 w-6" />
            <span className="hidden sm:inline">Panduan</span>
          </button>
        </div>
      </div>

      <div className="flex flex-col">
        {units.map((unit, unitIdx) => {
          const claimed = progress.claimedChestUnitIds.includes(unit.id);
          const ready = !claimed && unit.lessons.every((lesson) => done.has(lesson.id));
          const { bg, lip } = unitStyleOf(unitIdx);
          const speaker = mascotFor(unitIdx, mascotId, course.id);
          const mood: MascotExpression = cheering === unit.id ? 'happy' : 'idle';

          return (
            <section
              key={unit.id}
              aria-label={`Unit ${unit.order}: ${unit.title}`}
              ref={(el) => {
                sections.current[unitIdx] = el;
              }}
            >
              {unitIdx > 0 ? (
                <div className="flex items-center gap-4 pt-4 pb-3">
                  <span className="h-0.5 flex-1 bg-[var(--line)]" aria-hidden="true" />
                  <h2 className="max-w-[70%] text-center text-[17px] leading-snug font-bold text-[var(--faint)] lg:text-[19px]">
                    {unit.title}
                  </h2>
                  <span className="h-0.5 flex-1 bg-[var(--line)]" aria-hidden="true" />
                </div>
              ) : null}

              <div className="relative">
                {/* Stands on the empty side of the curve, on the page itself. */}
                <div
                  className="fade-in absolute top-[172px] z-0 -translate-x-1/2 -translate-y-1/2 lg:top-[188px]"
                  style={{ left: unitIdx % 2 === 0 ? 'calc(75% - 17.5px)' : 'calc(25% + 17.5px)' }}
                >
                  <CompanionMascot
                    character={speaker}
                    size={136}
                    sizeLg={188}
                    state={mood}
                    activity
                    quirks={false}
                    greetKey={unitIdx === currentUnit ? 'learn' : undefined}
                    greeting={GREETINGS[speaker][stage]}
                  />
                </div>

                <ol className={`relative flex flex-col items-center gap-[26px] pb-7 ${unitIdx === 0 ? 'pt-[74px]' : 'pt-[58px]'} pointer-events-none`}>
                  {unit.lessons.map((lesson, idx) => {
                    const isCurrent = lesson.id === current?.id;
                    const status: NodeStatus = done.has(lesson.id) ? 'done' : isCurrent ? 'active' : 'locked';
                    const bestScore = progress.lessonScores[lesson.id];
                    const offset = nodeOffset(unitIdx, idx);
                    const open = openLesson === lesson.id;
                    const Icon = status === 'done' ? CheckIcon : status === 'active' ? PlayIcon : LockIcon;
                    return (
                      <li
                        key={lesson.id}
                        ref={isCurrent ? currentNode : undefined}
                        className={`relative w-[296px] max-w-full ${open ? 'z-20' : ''} ${isCurrent && idx > 0 ? 'mt-9' : ''}`}
                      >
                        <div
                          className="pointer-events-auto relative mx-auto flex w-[70px] flex-col items-center"
                          style={{ transform: `translateX(${offset}px)` }}
                        >
                          {isCurrent && !open ? <StartBubble>Mulai</StartBubble> : null}
                          {isCurrent ? (
                            <span
                              aria-hidden="true"
                              className="fade-in absolute -inset-x-[14px] -top-[13px] -bottom-[15px] rounded-[50%] border-[7px] border-[var(--line)]"
                            />
                          ) : null}
                          <button
                            type="button"
                            data-lesson-node-btn
                            data-status={status}
                            data-bubble-avoid={isCurrent ? 6 : undefined}
                            aria-expanded={open}
                            aria-label={
                              status === 'done'
                                ? `${lesson.title}, selesai`
                                : status === 'active'
                                  ? `${lesson.title}, mulai di sini`
                                  : `${lesson.title}, belum dibuka`
                            }
                            onClick={() => setOpenLesson(open ? null : lesson.id)}
                            className="path-node"
                            style={
                              {
                                '--node-face': status === 'locked' ? 'var(--node-locked-bg)' : bg,
                                '--node-lip': status === 'locked' ? 'var(--node-locked-lip)' : lip,
                                '--node-ink': status === 'locked' ? 'var(--node-locked-ink)' : '#FFFFFF',
                                '--node-shine': status === 'locked' ? 0 : undefined,
                              } as React.CSSProperties
                            }
                          >
                            <span className="lip" />
                            <span className="face">
                              <Icon className="h-8 w-8" />
                            </span>
                          </button>
                        </div>
                        <AnimatePresence>
                          {open ? (
                            <NodePopover
                              lesson={lesson}
                              status={status}
                              bestScore={bestScore}
                              offset={offset}
                              unitIndex={unitIdx}
                              onClose={closePopover}
                            />
                          ) : null}
                        </AnimatePresence>
                      </li>
                    );
                  })}

                  <li
                    className="pointer-events-auto relative flex w-20 flex-col items-center"
                    style={{ transform: `translateX(${nodeOffset(unitIdx, unit.lessons.length)}px)` }}
                  >
                    {ready ? <StartBubble>Buka</StartBubble> : null}
                    <button
                      type="button"
                      data-testid="unit-chest"
                      disabled={!ready}
                      onClick={() => {
                        claimChest(unit.id);
                        soundEngine.play('chest');
                        setCheering(unit.id);
                      }}
                      aria-label={
                        claimed
                          ? `Peti unit ${unit.order}, sudah dibuka`
                          : ready
                            ? `Buka peti unit ${unit.order}`
                            : `Peti unit ${unit.order}, selesaikan semua pelajarannya dulu`
                      }
                      className="relative flex h-[78px] w-20 items-center justify-center"
                    >
                      <ChestIcon className={`h-[76px] w-[76px] ${ready ? '' : claimed ? 'opacity-55' : 'opacity-45 grayscale'}`} />
                      {claimed ? (
                        <span className="absolute right-0 bottom-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-[var(--bg)] bg-[var(--success)] text-[var(--success-ink)]">
                          <CheckIcon className="h-4 w-4" />
                        </span>
                      ) : null}
                    </button>
                    <span role="status" className="pointer-events-none absolute top-full text-[15px] font-bold whitespace-nowrap text-[var(--xp)]">
                      {cheering === unit.id ? `+${UNIT_CHEST_XP} XP, +${UNIT_CHEST_GEMS} Permata` : ''}
                    </span>
                  </li>
                </ol>
              </div>
            </section>
          );
        })}
      </div>

      {/* Zero-height row at the end of the column, so the button lines up with it on every width. */}
      <div className="pointer-events-none sticky bottom-[calc(env(safe-area-inset-bottom,0px)+98px)] z-20 flex h-0 items-end justify-end lg:bottom-6">
        <AnimatePresence>
          {jump ? (
            <motion.button
              type="button"
              data-testid="jump-to-current"
              aria-label="Kembali ke posisi sekarang"
              onClick={jumpToCurrent}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0, transition: POPOVER_ENTER }}
              exit={{ opacity: 0, y: 10, transition: POPOVER_EXIT }}
              className="tactile-secondary pointer-events-auto flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl text-[var(--accent)]!"
            >
              {jump === 'up' ? <ArrowUp className="h-6 w-6" aria-hidden="true" /> : <ArrowDown className="h-6 w-6" aria-hidden="true" />}
            </motion.button>
          ) : null}
        </AnimatePresence>
      </div>

      <UnitGuide
        unit={guideUnit}
        course={course}
        accent={accent}
        mascot={guideUnit ? mascotFor(units.indexOf(guideUnit), mascotId, course.id) : mascotId}
        onClose={() => setGuideUnit(null)}
      />
    </div>
  );
}
