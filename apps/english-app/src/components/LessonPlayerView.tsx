'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { MASCOT_RIGS, Mascot, useFocusGaze, type MascotExpression } from '@dugongin/mascot';
import { ArrowLeft, ArrowRight, RotateCcw, X } from 'lucide-react';
import { CompanionMascot } from '@/components/CompanionMascot';
import {
  BoltIcon,
  CheckIcon,
  CrossIcon,
  FlameIcon,
  GemIcon,
  HeartIcon,
  MicIcon,
  SpeakerIcon,
  StopIcon,
  TargetIcon,
  TurtleIcon,
} from '@/components/icons';
import { useLearning } from '@/components/providers/LearningProvider';
import { TileText } from '@/components/TileText';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { getCourse, phraseLangFor, speechLocaleFor } from '@/data/courses/registry';
import { phraseForAccent } from '@/data/curriculum';
import { useVoiceMissing } from '@/hooks/useVoice';
import {
  EASE_IN,
  EASE_OUT,
  POPOVER_ENTER,
  POPOVER_EXIT,
  SPRING_CRITICALLY_DAMPED,
  SUCCESS_PULSE_ANIMATE,
  VIEW_ENTER,
  VIEW_EXIT,
} from '@/lib/motion';
import {
  computeWordMatchScore,
  getSpeechRecognitionCtor,
  speakText,
  stopSpeech,
  type SpeechSpeed,
} from '@/lib/speech';
import { playEffect } from '@/lib/sfx';
import type { CurriculumUnit, LessonItem } from '@/lib/types';

type LessonPhase = 'cards' | 'meaning' | 'order' | 'done';

interface LessonPlayerViewProps {
  unit: CurriculumUnit;
  lesson: LessonItem;
  nextLesson: LessonItem | null;
}

const PHASE_LABELS: Record<Exclude<LessonPhase, 'done'>, string> = {
  cards: 'Pelajari',
  meaning: 'Pilihan arti',
  order: 'Susun kata',
};

const CORRECT_PRAISE = ['Pas banget!', 'Mantap!', 'Benar!', 'Keren!'] as const;
const DONE_HAPPY_SETTLE_MS = 3200;
const DONE_STREAK_MS = 3400;

function deterministicShuffle(tokens: string[], seed: string): string[] {
  const arr = [...tokens];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  for (let i = arr.length - 1; i > 0; i--) {
    hash = (hash * 1664525 + 1013904223) >>> 0;
    const j = hash % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  if (arr.join(' ') === tokens.slice(0, arr.length).join(' ') && arr.length > 1) {
    const first = arr.shift()!;
    arr.push(first);
  }
  return arr;
}

const MASCOT_TIPS: Record<MascotExpression, string> = {
  idle: 'Dengar versi pelan dulu, lalu ikuti bunyinya.',
  speaking: 'Simak tekanan kata dan bunyi akhirnya.',
  listening: 'Ucapkan dengan santai dan jelas.',
  happy: 'Pas banget! Bacaan dan jawabanmu tepat.',
  encourage: 'Bagus, lanjut satu langkah lagi.',
  retry: 'Belum pas. Coba cek petunjuknya sebentar.',
  thinking: 'Tebak dulu artinya, baru pilih.',
  oops: 'Eh, kepeleset. Coba lagi, ya.',
  streak: 'Mantap, rajinmu berlanjut!',
};

function ExitConfirmModal({
  open,
  onCancel,
}: {
  open: boolean;
  onCancel: () => void;
}) {
  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="exit-confirm-dialog"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-lesson-title"
          data-testid="exit-confirm-modal"
        >
          <button
            type="button"
            aria-label="Batal keluar dan lanjut belajar"
            onClick={onCancel}
            className="absolute inset-0 bg-black/55 backdrop-blur-xs"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0, transition: POPOVER_ENTER }}
            exit={{ opacity: 0, scale: 0.96, y: 6, transition: POPOVER_EXIT }}
            className="editor-card relative z-10 flex w-full max-w-sm flex-col gap-4 rounded-3xl p-6 text-center"
          >
            <div className="space-y-1.5">
              <h2 id="exit-lesson-title" className="text-[20px] font-bold text-[var(--ink)]">
                Yakin mau keluar?
              </h2>
              <p className="text-[14px] leading-relaxed text-[var(--ink-muted)]">
                Pelajaran ini belum tersimpan.
              </p>
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={onCancel}
                className="tactile-primary min-h-12 w-full rounded-2xl text-[14px] font-bold tracking-[0.03em] uppercase"
              >
                Lanjut belajar
              </button>
              <Link
                href="/learn"
                className="tactile-danger inline-flex min-h-12 w-full items-center justify-center rounded-2xl text-[14px] font-bold tracking-[0.03em] uppercase"
              >
                Keluar sesi
              </Link>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

export function LessonPlayerView({ unit, lesson, nextLesson }: LessonPlayerViewProps) {
  const {
    hydrated,
    accent,
    sound,
    setCourseId,
    mascotId,
    progress,
    completeLesson,
    recordMistake,
    loseHeart,
  } = useLearning();
  const course = getCourse(lesson.courseId);
  const locale = speechLocaleFor(phraseLangFor(course.id, accent));
  const voiceMissing = useVoiceMissing(locale);
  const mascotRig = MASCOT_RIGS[mascotId];
  const systemReduced = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const prefersReduced = mounted && Boolean(systemReduced);

  const [phase, setPhase] = useState<LessonPhase>('cards');
  const [exitOpen, setExitOpen] = useState(false);
  const [cardIndex, setCardIndex] = useState(0);
  const coachRef = useRef<HTMLDivElement>(null);
  const gaze = useFocusGaze(coachRef);
  const [mascotState, setMascotState] = useState<MascotExpression>('idle');
  const [doneMascotState, setDoneMascotState] = useState<'happy' | 'streak' | 'idle'>('happy');
  const [activeSpeed, setActiveSpeed] = useState<SpeechSpeed | null>(null);
  const [sttSupported, setSttSupported] = useState(false);

  // Shadowing state
  const [isRecording, setIsRecording] = useState(false);
  const [shadowTranscript, setShadowTranscript] = useState('');
  const [shadowResult, setShadowResult] = useState<{
    percent: number;
    missedWords: string[];
  } | null>(null);
  const recognitionRef = useRef<{ stop: () => void; abort: () => void } | null>(null);

  // Meaning quiz state
  const [meaningIndex, setMeaningIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [meaningChecked, setMeaningChecked] = useState(false);
  const [meaningCorrectCount, setMeaningCorrectCount] = useState(0);

  // Order quiz state
  const [orderIndex, setOrderIndex] = useState(0);
  const [pickedIndices, setPickedIndices] = useState<number[]>([]);
  const [orderChecked, setOrderChecked] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [orderCorrectCount, setOrderCorrectCount] = useState(0);
  const [sessionMistakeCount, setSessionMistakeCount] = useState(0);
  const orderRecordedWrongRef = useRef<Set<string>>(new Set());

  const completedRef = useRef(false);
  const moodTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setMounted(true);
    setSttSupported(Boolean(getSpeechRecognitionCtor()));
    return () => {
      stopSpeech();
      recognitionRef.current?.abort();
      if (moodTimerRef.current !== null) window.clearTimeout(moodTimerRef.current);
    };
  }, []);

  // A lesson opened by link belongs to its own language, whatever was active before.
  useEffect(() => {
    if (hydrated && progress.courseId !== lesson.courseId) setCourseId(lesson.courseId);
  }, [hydrated, progress.courseId, lesson.courseId, setCourseId]);

  const currentPhrase = lesson.phrases[cardIndex] ?? lesson.phrases[0];
  const { reading, tip } = phraseForAccent(currentPhrase, accent);
  useEffect(() => {
    setShadowTranscript('');
    setShadowResult(null);
    setIsRecording(false);
    recognitionRef.current?.abort();
    stopSpeech();
    setActiveSpeed(null);
  }, [cardIndex, accent, phase]);

  const currentMeaning = lesson.meaningQuiz[meaningIndex] ?? lesson.meaningQuiz[0];
  const currentOrder = lesson.orderQuiz[orderIndex] ?? lesson.orderQuiz[0];

  const orderPool = useMemo(() => {
    const combined = [
      ...currentOrder.correctTokens,
      ...(currentOrder.distractorTokens ?? []),
    ];
    return deterministicShuffle(combined, `${lesson.id}-${currentOrder.id}`);
  }, [currentOrder, lesson.id]);

  const totalSteps =
    lesson.phrases.length + lesson.meaningQuiz.length + lesson.orderQuiz.length;
  const completedSteps = useMemo(() => {
    if (phase === 'done') return totalSteps;
    if (phase === 'cards') return cardIndex;
    if (phase === 'meaning') {
      return lesson.phrases.length + meaningIndex + (meaningChecked ? 1 : 0);
    }
    return (
      lesson.phrases.length +
      lesson.meaningQuiz.length +
      orderIndex +
      (orderChecked === 'correct' ? 1 : 0)
    );
  }, [
    phase,
    totalSteps,
    cardIndex,
    lesson.phrases.length,
    lesson.meaningQuiz.length,
    meaningIndex,
    meaningChecked,
    orderIndex,
    orderChecked,
  ]);
  const progressRatio = totalSteps > 0 ? Math.min(1, completedSteps / totalSteps) : 0;

  const finalScorePercent = useMemo(() => {
    const quizTotal = lesson.meaningQuiz.length + lesson.orderQuiz.length;
    if (quizTotal === 0) return 100;
    return Math.round(((meaningCorrectCount + orderCorrectCount) / quizTotal) * 100);
  }, [
    lesson.meaningQuiz.length,
    lesson.orderQuiz.length,
    meaningCorrectCount,
    orderCorrectCount,
  ]);

  useEffect(() => {
    if (phase !== 'done' || completedRef.current || progress.courseId !== lesson.courseId) return;
    completedRef.current = true;
    if (sound) playEffect('finish');
    setMascotState('happy');
    setDoneMascotState('happy');
    completeLesson(lesson.id, lesson.xpReward, finalScorePercent);
  }, [phase, completeLesson, progress.courseId, lesson.courseId, lesson.id, lesson.xpReward, finalScorePercent, sound]);

  // Settle celebration mascot calmly after ~2 happy jump cycles unless reduced motion is active.
  useEffect(() => {
    if (phase !== 'done' || !mounted || prefersReduced) return;
    // Jump for the lesson, then a fist pump for the streak, then rest.
    const pump = window.setTimeout(() => setDoneMascotState('streak'), DONE_HAPPY_SETTLE_MS);
    const rest = window.setTimeout(() => setDoneMascotState('idle'), DONE_HAPPY_SETTLE_MS + DONE_STREAK_MS);
    return () => {
      window.clearTimeout(pump);
      window.clearTimeout(rest);
    };
  }, [phase, mounted, prefersReduced]);

  const setTransientMood = useCallback(
    (next: MascotExpression, durationMs = 2200) => {
      if (moodTimerRef.current !== null) window.clearTimeout(moodTimerRef.current);
      setMascotState(next);
      if (next === 'happy' && !prefersReduced) {
        moodTimerRef.current = window.setTimeout(() => {
          setMascotState('idle');
          moodTimerRef.current = null;
        }, durationMs);
      }
    },
    [prefersReduced]
  );

  const handlePlaySpeech = useCallback(
    (text: string, rate: SpeechSpeed) => {
      setActiveSpeed(rate);
      setTransientMood('speaking');
      const started = speakText(text, locale, rate, {
        onStart: () => {
          setActiveSpeed(rate);
          setTransientMood('speaking');
        },
        onEnd: () => {
          setActiveSpeed(null);
          setTransientMood('encourage');
        },
        onError: () => {
          setActiveSpeed(null);
          setTransientMood('idle');
        },
      });
      if (!started) {
        setActiveSpeed(null);
        setTransientMood('idle');
      }
    },
    [locale, setTransientMood]
  );

  const handleToggleShadowing = useCallback(() => {
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    stopSpeech();
    setShadowTranscript('');
    setShadowResult(null);

    const rec = new Ctor();
    rec.lang = locale;
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onresult = (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript ?? '';
      setShadowTranscript(spoken);
      const score = computeWordMatchScore(currentPhrase.text, spoken);
      setShadowResult({ percent: score.percent, missedWords: score.missedWords });
      setTransientMood(
        score.percent >= 75 ? 'happy' : score.percent >= 45 ? 'encourage' : 'retry',
        2600
      );
    };
    rec.onerror = () => {
      setIsRecording(false);
      setTransientMood('retry');
    };
    rec.onend = () => {
      setIsRecording(false);
    };

    recognitionRef.current = rec;
    setIsRecording(true);
    setTransientMood('listening');
    try {
      rec.start();
    } catch {
      setIsRecording(false);
      setTransientMood('idle');
    }
  }, [isRecording, locale, currentPhrase.text, setTransientMood]);

  const handleAdvanceCard = useCallback(() => {
    if (cardIndex + 1 < lesson.phrases.length) {
      setCardIndex((i) => i + 1);
      setTransientMood('encourage');
    } else if (lesson.meaningQuiz.length > 0) {
      setPhase('meaning');
      setTransientMood('idle');
    } else if (lesson.orderQuiz.length > 0) {
      setPhase('order');
      setTransientMood('encourage');
    } else {
      setPhase('done');
    }
  }, [cardIndex, lesson.phrases.length, lesson.meaningQuiz.length, lesson.orderQuiz.length, setTransientMood]);

  const handleCheckMeaning = useCallback(() => {
    if (meaningChecked || selectedOption === null) return;
    const isCorrect = selectedOption === currentMeaning.correctIndex;
    setMeaningChecked(true);
    if (sound) playEffect(isCorrect ? 'correct' : 'wrong');
    if (isCorrect) {
      setMeaningCorrectCount((c) => c + 1);
      setTransientMood('happy', 2600);
    } else {
      setSessionMistakeCount((c) => c + 1);
      recordMistake({
        kind: 'meaning',
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        prompt: currentMeaning.prompt,
        expectedAnswer: currentMeaning.options[currentMeaning.correctIndex],
        options: currentMeaning.options,
        correctIndex: currentMeaning.correctIndex,
        explanation: currentMeaning.explanation,
      });
      loseHeart();
      setTransientMood('retry');
    }
  }, [meaningChecked, selectedOption, currentMeaning, lesson.id, lesson.title, recordMistake, loseHeart, setTransientMood, sound]);

  const handleNextMeaning = useCallback(() => {
    if (!meaningChecked) return;
    if (meaningIndex + 1 < lesson.meaningQuiz.length) {
      setMeaningIndex((i) => i + 1);
      setSelectedOption(null);
      setMeaningChecked(false);
      setTransientMood('idle');
    } else if (lesson.orderQuiz.length > 0) {
      setPhase('order');
      setTransientMood('encourage');
    } else {
      setPhase('done');
    }
  }, [meaningChecked, meaningIndex, lesson.meaningQuiz.length, lesson.orderQuiz.length, setTransientMood]);

  const handleCheckOrder = useCallback(() => {
    if (orderChecked !== 'idle' || pickedIndices.length === 0) return;
    const built = pickedIndices.map((idx) => orderPool[idx]).join(' ').toLowerCase();
    const isCorrect = built === currentOrder.correctTokens.join(' ').toLowerCase();
    if (sound) playEffect(isCorrect ? 'correct' : 'wrong');
    if (isCorrect) {
      setOrderChecked('correct');
      setOrderCorrectCount((c) => c + 1);
      setTransientMood('happy', 2600);
    } else {
      setOrderChecked('wrong');
      if (!orderRecordedWrongRef.current.has(currentOrder.id)) {
        orderRecordedWrongRef.current.add(currentOrder.id);
        setSessionMistakeCount((c) => c + 1);
        recordMistake({
          kind: 'order',
          lessonId: lesson.id,
          lessonTitle: lesson.title,
          prompt: currentOrder.prompt,
          expectedAnswer: currentOrder.correctTokens.join(' '),
          options: orderPool,
          explanation: currentOrder.hint,
        });
        loseHeart();
      }
      setTransientMood('retry');
    }
  }, [orderChecked, pickedIndices, orderPool, currentOrder, lesson.id, lesson.title, recordMistake, loseHeart, setTransientMood, sound]);

  const handleNextOrder = useCallback(() => {
    if (orderIndex + 1 < lesson.orderQuiz.length) {
      setOrderIndex((i) => i + 1);
      setPickedIndices([]);
      setOrderChecked('idle');
      setTransientMood('idle');
    } else {
      setPhase('done');
    }
  }, [orderIndex, lesson.orderQuiz.length, setTransientMood]);

  const handleRetryOrder = useCallback(() => {
    setOrderChecked('idle');
    setTransientMood('idle');
  }, [setTransientMood]);

  const handleRestartLesson = () => {
    completedRef.current = false;
    setPhase('cards');
    setExitOpen(false);
    setCardIndex(0);
    setMeaningIndex(0);
    setSelectedOption(null);
    setMeaningChecked(false);
    setMeaningCorrectCount(0);
    setOrderIndex(0);
    setPickedIndices([]);
    setOrderChecked('idle');
    setOrderCorrectCount(0);
    setSessionMistakeCount(0);
    orderRecordedWrongRef.current.clear();
    setMascotState('idle');
    setDoneMascotState('happy');
  };

  // Full desktop keyboard shortcuts: 1-4 options, Enter check/continue, Backspace undo tile, Esc exit dialog.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.repeat) return;

      if (e.key === 'Escape') {
        if (exitOpen) {
          e.preventDefault();
          setExitOpen(false);
        } else if (phase !== 'done') {
          e.preventDefault();
          setExitOpen(true);
        }
        return;
      }

      if (exitOpen || phase === 'done') return;

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const inTextField =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        Boolean(target?.isContentEditable);
      if (inTextField) return;

      if (phase === 'meaning' && !meaningChecked && /^[1-4]$/.test(e.key)) {
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < currentMeaning.options.length) {
          e.preventDefault();
          setSelectedOption(idx);
        }
        return;
      }

      if (e.key === 'Backspace' && phase === 'order' && orderChecked !== 'correct') {
        if (pickedIndices.length > 0) {
          e.preventDefault();
          setOrderChecked('idle');
          setPickedIndices((prev) => prev.slice(0, -1));
        }
        return;
      }

      if (e.key === 'Enter') {
        // Avoid double-submitting if a button or link has native focus.
        if (tag === 'BUTTON' || tag === 'A') return;
        if (phase === 'cards') {
          e.preventDefault();
          handleAdvanceCard();
        } else if (phase === 'meaning') {
          if (!meaningChecked && selectedOption !== null) {
            e.preventDefault();
            handleCheckMeaning();
          } else if (meaningChecked) {
            e.preventDefault();
            handleNextMeaning();
          }
        } else if (phase === 'order') {
          if (orderChecked === 'idle' && pickedIndices.length > 0) {
            e.preventDefault();
            handleCheckOrder();
          } else if (orderChecked === 'correct') {
            e.preventDefault();
            handleNextOrder();
          } else if (orderChecked === 'wrong') {
            e.preventDefault();
            handleRetryOrder();
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    exitOpen,
    phase,
    meaningChecked,
    currentMeaning.options.length,
    selectedOption,
    orderChecked,
    pickedIndices.length,
    handleAdvanceCard,
    handleCheckMeaning,
    handleNextMeaning,
    handleCheckOrder,
    handleNextOrder,
    handleRetryOrder,
  ]);

  const availablePhases: Exclude<LessonPhase, 'done'>[] = ['cards', 'meaning', 'order'];
  const meaningIsCorrect = meaningChecked && selectedOption === currentMeaning.correctIndex;
  const praiseLabel = CORRECT_PRAISE[(meaningIndex + orderIndex) % CORRECT_PRAISE.length];

  const bannerMode: 'idle' | 'correct' | 'wrong' =
    phase === 'meaning'
      ? meaningChecked
        ? meaningIsCorrect
          ? 'correct'
          : 'wrong'
        : 'idle'
      : phase === 'order'
        ? orderChecked
        : 'idle';
  // The mascot stays quiet until the answer is checked.
  const quizOpen = phase !== 'cards' && bannerMode === 'idle';

  return (
    <div className="flex flex-1 flex-col">
      {/* Focused session top bar with glossy GPU scaleX progress bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/94 pt-[env(safe-area-inset-top,0px)] backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-[1000px] items-center gap-2.5 px-3 sm:gap-4 sm:px-6">
          {phase === 'done' ? (
            <Link
              href="/learn"
              aria-label="Kembali ke jalur belajar"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setExitOpen(true)}
              aria-label="Keluar dari pelajaran"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          )}

          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <ProgressBar
              value={progressRatio * 100}
              max={100}
              label="Progres pelajaran"
              heightClass="h-3.5"
              fillClass={bannerMode === 'correct' ? 'bg-[var(--success)]' : 'bg-[var(--accent)]'}
              minVisibleRatio={0.03}
            />
            <span className="hidden shrink-0 text-[12px] font-bold text-[var(--ink-muted)] tabular-nums sm:inline">
              {Math.round(progressRatio * 100)}%
            </span>
          </div>

          <span
            title="Sisa nyawa belajar"
            className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border border-[var(--heart-border)] bg-[var(--heart-soft)] px-2.5 text-[12px] font-bold text-[var(--heart)] tabular-nums"
          >
            <HeartIcon className="h-4.5 w-4.5" />
            {progress.hearts}
          </span>

        </div>
      </header>

      {/* Main focused session workspace */}
      <div
        className={`mx-auto flex w-full max-w-[960px] flex-1 flex-col gap-5 px-4 pt-5 sm:px-6 sm:pt-7 ${
          phase === 'done' ? 'pb-12' : 'pb-44 sm:pb-36'
        }`}
      >
        {/* Session title & phase switcher; the celebration needs that room for the mascot's bubble */}
        <div
          className={
            phase === 'done' ? 'sr-only' : 'flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between'
          }
        >
          <div className="space-y-0.5">
            <p className="text-[12px] font-bold text-[var(--accent)]">
              Unit {unit.order} · {course.name}
            </p>
            <h1 className="text-[22px] leading-tight font-bold text-[var(--ink)] sm:text-[26px]">
              {lesson.title}
            </h1>
          </div>

          {phase !== 'done' ? (
            <div
              className="inline-flex w-full rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] p-1 sm:w-fit"
              role="tablist"
              aria-label="Tahap pelajaran"
            >
              {availablePhases.map((p) => {
                const active = phase === p;
                return (
                  <button
                    key={p}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setPhase(p);
                      setTransientMood('idle');
                    }}
                    className={`ocean-pill-btn relative min-h-11 flex-1 px-3.5 text-[13px] font-semibold whitespace-nowrap sm:flex-initial ${
                      active
                        ? 'text-[var(--ink)]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {active ? (
                      <motion.span
                        layoutId="lesson-phase-tab"
                        transition={SPRING_CRITICALLY_DAMPED}
                        className="absolute inset-0 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] shadow-xs"
                      />
                    ) : null}
                    <span className="relative z-10">{PHASE_LABELS[p]}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        {/* Done celebration screen */}
        {phase === 'done' ? (
          <AnimatePresence mode="wait" initial={false}>
            <motion.section
              key="lesson-done"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: 0.28, ease: EASE_OUT } }}
              exit={{ opacity: 0, transition: { duration: 0.16, ease: EASE_IN } }}
              className="editor-card mx-auto flex w-full max-w-xl flex-col items-center gap-6 rounded-3xl p-7 text-center sm:p-10"
            >
              <CompanionMascot character={mascotId} size={168} sizeLg={184} state={doneMascotState} milestone />

              <div className="space-y-2">
                <h2 className="text-[28px] font-bold text-[var(--ink)] sm:text-[32px]">
                  Pelajaran selesai!
                </h2>
                <p className="mx-auto max-w-[38ch] text-[14px] leading-relaxed text-[var(--ink-muted)]">
                  {mascotRig.displayName} ikut senang. Progresmu sudah tersimpan.
                </p>
              </div>

              {/* 3 Celebration summary cards */}
              <div className="grid w-full grid-cols-3 gap-2.5 sm:gap-3">
                <div className="overflow-hidden rounded-2xl border-2 border-[var(--xp-border)] bg-[var(--xp-soft)]">
                  <p className="bg-[var(--xp)] px-2 py-1 text-[10px] font-bold tracking-[0.06em] text-white uppercase dark:text-[#090A0F]">
                    Total XP
                  </p>
                  <p className="inline-flex items-center gap-1 py-3 text-[18px] font-bold text-[var(--xp)] tabular-nums sm:text-[20px]">
                    <BoltIcon className="h-5 w-5" />
                    +{lesson.xpReward}
                  </p>
                </div>

                <div className="overflow-hidden rounded-2xl border-2 border-[var(--success-border)] bg-[var(--success-soft)]">
                  <p className="bg-[var(--success)] px-2 py-1 text-[10px] font-bold tracking-[0.06em] text-[var(--success-ink)] uppercase">
                    Akurasi
                  </p>
                  <p className="inline-flex items-center gap-1 py-3 text-[18px] font-bold text-[var(--success)] tabular-nums sm:text-[20px]">
                    <TargetIcon className="h-5 w-5" />
                    {finalScorePercent}%
                  </p>
                </div>

                <div className="overflow-hidden rounded-2xl border-2 border-[var(--streak-border)] bg-[var(--streak-soft)]">
                  <p className="bg-[var(--streak)] px-2 py-1 text-[10px] font-bold tracking-[0.06em] text-white uppercase dark:text-[#090A0F]">
                    Streak
                  </p>
                  <p className="inline-flex items-center gap-1 py-3 text-[18px] font-bold text-[var(--streak)] tabular-nums sm:text-[20px]">
                    <FlameIcon className="h-5 w-5" />
                    {progress.streakDays}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--gem-border)] bg-[var(--gem-soft)] px-3.5 py-1 text-[12px] font-bold text-[var(--gem)] tabular-nums">
                  <GemIcon className="h-4.5 w-4.5" />
                  +20&nbsp;Permata
                </span>
                {sessionMistakeCount > 0 ? (
                  <span className="rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-1 text-[12px] font-semibold text-[var(--ink-muted)]">
                    {sessionMistakeCount} soal perlu diulang
                  </span>
                ) : null}
              </div>

              <div className="flex w-full flex-col gap-2.5 pt-1 sm:flex-row sm:justify-center">
                {nextLesson ? (
                  <Link
                    href={`/learn/${nextLesson.id}`}
                    className="tactile-primary inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-6 text-[14px] font-bold tracking-[0.02em] uppercase"
                  >
                    Pelajaran berikutnya
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                ) : (
                  <Link
                    href="/practice"
                    className="tactile-primary inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-6 text-[14px] font-bold tracking-[0.02em] uppercase"
                  >
                    Latihan kalimat
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                )}

                <button
                  type="button"
                  onClick={handleRestartLesson}
                  className="tactile-secondary inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-6 text-[14px] font-bold tracking-[0.02em] uppercase"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Ulangi
                </button>
              </div>

              <Link
                href="/learn"
                className="inline-flex min-h-11 items-center justify-center px-3 text-[13px] font-semibold text-[var(--ink-muted)] hover:text-[var(--accent)]"
              >
                Kembali ke jalur belajar
              </Link>
            </motion.section>
          </AnimatePresence>
        ) : (
          /* Active session: big star card + reacting mascot beside (desktop) or above (mobile) */
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_228px] lg:items-start lg:gap-6">
            {/* Mascot coach strip (above on mobile, sticky right on desktop) */}
            <aside
              aria-live="polite"
              aria-label="Reaksi pendamping belajar"
              className={`ocean-glass order-first items-center gap-3 rounded-2xl px-3.5 py-2 lg:sticky lg:flex lg:top-24 lg:order-last lg:flex-col lg:rounded-3xl lg:p-5 lg:text-center ${
                phase === 'cards' ? 'flex' : 'hidden'
              }`}
            >
              <div ref={coachRef} className="shrink-0">
                <Mascot
                  character={mascotId}
                  state={mascotState}
                  size={96}
                  sizeLg={160}
                  quirks={false}
                  lookX={gaze?.lookX}
                  lookY={gaze?.lookY}
                />
              </div>

              <div
                className={`relative min-w-0 flex-1 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-left lg:w-full lg:px-4 lg:py-3 ${
                  quizOpen ? 'invisible' : ''
                }`}
              >
                <span
                  aria-hidden="true"
                  className="hidden lg:absolute lg:-top-1.5 lg:left-1/2 lg:block lg:h-3 lg:w-3 lg:-translate-x-1/2 lg:rotate-45 lg:border-t lg:border-l lg:border-[var(--border)] lg:bg-[var(--surface-subtle)]"
                />
                <p className="text-[12px] font-bold text-[var(--accent)]">
                  {mascotRig.displayName}
                </p>
                <p className="mt-0.5 text-[13px] leading-snug text-balance text-[var(--ink)]">
                  {MASCOT_TIPS[mascotState]}
                </p>
              </div>
            </aside>

            {/* Primary learning & quiz stage */}
            <div className="min-w-0">
              <AnimatePresence mode="wait" initial={false}>
                {phase === 'cards' ? (
                  <motion.section
                    key={`card-${currentPhrase.id}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0, transition: VIEW_ENTER }}
                    exit={{ opacity: 0, y: -6, transition: VIEW_EXIT }}
                    className="editor-card flex flex-col gap-5 rounded-3xl p-5 sm:p-8"
                  >
                    <span className="w-fit rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1 text-[12px] font-semibold text-[var(--ink-muted)] tabular-nums">
                      Kalimat {cardIndex + 1} dari {lesson.phrases.length}
                    </span>

                    <div className="space-y-4">
                      <h2
                        lang={course.id}
                        dir={course.dir}
                        className="text-[28px] leading-[1.24] font-bold tracking-tight text-[var(--ink)] sm:text-[36px]"
                      >
                        {currentPhrase.text}
                      </h2>

                      <div className="rounded-2xl border-2 border-[var(--accent-border)] bg-[var(--accent-tint)] px-5 py-4 sm:px-6 sm:py-5">
                        <p className="text-[12px] font-bold text-[var(--accent)]">
                          {course.readingLabel}
                        </p>
                        <p className="mt-1.5 min-h-8 text-[22px] leading-snug font-bold tracking-tight text-[var(--ink)] sm:text-[27px]">
                          {reading}
                        </p>
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-[16px] font-semibold text-[var(--ink)] sm:text-[17px]">
                          {currentPhrase.meaning}
                        </p>
                        {currentPhrase.exampleReply ? (
                          <p className="text-[13px] text-[var(--ink-muted)]">
                            Balasannya:{' '}
                            <span
                              lang={course.id} className="font-semibold text-[var(--ink)]">
                              “{currentPhrase.exampleReply}”
                            </span>
                          </p>
                        ) : null}
                      </div>
                    </div>

                    {/* Tactile audio & shadowing controls */}
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        disabled={voiceMissing}
                        onClick={() => handlePlaySpeech(currentPhrase.text, 1.0)}
                        className={`inline-flex min-h-12 items-center gap-2 rounded-2xl px-5 text-[14px] font-bold disabled:opacity-50 ${
                          activeSpeed === 1.0 ? 'tactile-primary' : 'tactile-secondary'
                        }`}
                      >
                        <SpeakerIcon className="h-5 w-5" />
                        Dengar suara
                      </button>

                      <button
                        type="button"
                        disabled={voiceMissing}
                        onClick={() => handlePlaySpeech(currentPhrase.text, 0.75)}
                        className={`inline-flex min-h-12 items-center gap-2 rounded-2xl px-5 text-[14px] font-bold disabled:opacity-50 ${
                          activeSpeed === 0.75 ? 'tactile-primary' : 'tactile-secondary'
                        }`}
                      >
                        <TurtleIcon className="h-5 w-5" />
                        Pelan
                      </button>

                      {sttSupported ? (
                        <button
                          type="button"
                          onClick={handleToggleShadowing}
                          className={`inline-flex min-h-12 items-center gap-2 rounded-2xl px-5 text-[14px] font-bold ${
                            isRecording
                              ? 'tactile-danger'
                              : 'tactile-secondary border-[var(--accent-border)] text-[var(--accent)]'
                          }`}
                        >
                          {isRecording ? (
                            <StopIcon className="h-5 w-5" />
                          ) : (
                            <MicIcon className="h-5 w-5" />
                          )}
                          {isRecording ? 'Selesai' : 'Cek ucapanmu'}
                        </button>
                      ) : null}
                    </div>

                    {voiceMissing ? (
                      <p role="status" data-testid="voice-missing" className="text-[13px] text-[var(--ink-muted)]">
                        Suara {course.name} belum ada di perangkat ini. Ikuti ejaannya dulu, ya.
                      </p>
                    ) : null}

                    {shadowResult ? (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.2, ease: EASE_OUT }}
                        className={`rounded-2xl border px-4 py-3 text-[13px] ${
                          shadowResult.percent >= 75
                            ? 'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--ink)]'
                            : 'border-[var(--xp-border)] bg-[var(--xp-soft)] text-[var(--ink)]'
                        }`}
                      >
                        <p className="font-bold tabular-nums">
                          Cocok {shadowResult.percent}%
                        </p>
                        {shadowTranscript ? (
                          <p className="mt-1 text-[var(--ink-muted)]">
                            Terdengar: “{shadowTranscript}”
                          </p>
                        ) : null}
                        {shadowResult.missedWords.length > 0 ? (
                          <p className="mt-1 text-[var(--ink-muted)]">
                            Coba perjelas: {shadowResult.missedWords.join(', ')}.
                          </p>
                        ) : null}
                      </motion.div>
                    ) : null}

                    {tip ? (
                      <p className="rounded-2xl bg-[var(--surface-subtle)] px-4 py-3 text-[14px] leading-snug text-[var(--ink)]">
                        {tip}
                      </p>
                    ) : null}
                  </motion.section>
                ) : phase === 'meaning' ? (
                  <motion.section
                    key={`meaning-${currentMeaning.id}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0, transition: VIEW_ENTER }}
                    exit={{ opacity: 0, y: -6, transition: VIEW_EXIT }}
                    className="editor-card flex flex-col gap-5 rounded-3xl p-5 sm:p-8"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1 text-[12px] font-semibold text-[var(--ink-muted)] tabular-nums">
                        Soal arti {meaningIndex + 1} dari {lesson.meaningQuiz.length}
                      </span>
                      <span className="hidden text-[11px] font-semibold text-[var(--ink-muted)] sm:inline">
                        Tombol 1–{currentMeaning.options.length} · Enter
                      </span>
                    </div>

                    {/* On phones the companion stands beside the question; from 1024 px it has its own column. */}
                    <div className="flex items-start justify-between gap-1">
                    <div className="min-w-0 flex-1 space-y-3">
                      <p className="text-[13px] font-medium text-[var(--ink-muted)]">
                        {course.meaningPrompt}
                      </p>
                      <div className="flex flex-wrap items-center gap-3">
                        <h2
                          lang={course.id}
                          dir={course.dir}
                          className="text-[24px] leading-snug font-bold text-[var(--ink)] sm:text-[28px]"
                        >
                          {currentMeaning.prompt}
                        </h2>
                        <button
                          type="button"
                          disabled={voiceMissing}
                          onClick={() => handlePlaySpeech(currentMeaning.prompt, 0.75)}
                          aria-label="Dengarkan kalimat soal"
                          className="tactile-secondary inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl disabled:opacity-40"
                        >
                          <SpeakerIcon className="h-5 w-5" />
                        </button>
                      </div>
                    </div>
                      <Mascot
                        character={mascotId}
                        state={mascotState}
                        size={104}
                        quirks={false}
                        lookX={30}
                        lookY={70}
                        className="-mt-9 -mr-5 lg:hidden"
                      />
                    </div>

                    <div className="flex flex-col gap-3">
                      {currentMeaning.options.map((opt, idx) => {
                        const picked = selectedOption === idx;
                        const isRight = idx === currentMeaning.correctIndex;
                        const optionState = meaningChecked
                          ? isRight
                            ? 'correct'
                            : picked
                              ? 'wrong'
                              : 'default'
                          : picked
                            ? 'selected'
                            : 'default';

                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={meaningChecked}
                            data-state={optionState}
                            data-quiz-option={idx + 1}
                            onClick={() => setSelectedOption(idx)}
                            className="tactile-option flex min-h-14 items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left text-[15px] font-semibold"
                          >
                            <span className="flex min-w-0 items-center gap-3">
                              <span
                                aria-hidden="true"
                                className={`hidden h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-[12px] font-bold sm:inline-flex ${
                                  optionState === 'selected'
                                    ? 'border-[var(--accent)] text-[var(--accent)]'
                                    : optionState === 'correct'
                                      ? 'border-[var(--success)] text-[var(--success)]'
                                      : optionState === 'wrong'
                                        ? 'border-[var(--danger)] text-[var(--danger)]'
                                        : 'border-[var(--border-strong)] text-[var(--ink-muted)]'
                                }`}
                              >
                                {idx + 1}
                              </span>
                              <span className="min-w-0">{opt}</span>
                            </span>
                            {meaningChecked && isRight ? (
                              <CheckIcon className="h-5 w-5 shrink-0 text-[var(--success)]" />
                            ) : meaningChecked && picked && !isRight ? (
                              <CrossIcon className="h-5 w-5 shrink-0 text-[var(--danger)]" />
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </motion.section>
                ) : (
                  <motion.section
                    key={`order-${currentOrder.id}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0, transition: VIEW_ENTER }}
                    exit={{ opacity: 0, y: -6, transition: VIEW_EXIT }}
                    className="editor-card flex flex-col gap-5 rounded-3xl p-5 sm:p-8"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1 text-[12px] font-semibold text-[var(--ink-muted)] tabular-nums">
                        Susun kalimat {orderIndex + 1} dari {lesson.orderQuiz.length}
                      </span>
                      <span className="hidden text-[11px] font-semibold text-[var(--ink-muted)] sm:inline">
                        Backspace hapus kata · Enter
                      </span>
                    </div>

                    <div className="flex items-start justify-between gap-1">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="text-[13px] font-medium text-[var(--ink-muted)]">
                        {course.orderPrompt}
                      </p>
                      <h2 className="text-[24px] leading-snug font-bold text-[var(--ink)] sm:text-[26px]">
                        “{currentOrder.prompt}”
                      </h2>
                      <p className="text-[13px] text-[var(--ink-muted)]">{currentOrder.hint}</p>
                    </div>
                      <Mascot
                        character={mascotId}
                        state={mascotState}
                        size={104}
                        quirks={false}
                        lookX={30}
                        lookY={70}
                        className="-mt-9 -mr-5 lg:hidden"
                      />
                    </div>

                    {/* Selected answer drop area */}
                    <div
                      lang={course.id}
                      dir={course.dir}
                      className={`flex min-h-24 flex-wrap items-center gap-2.5 rounded-2xl border-2 border-dashed p-3.5 transition-colors duration-200 ${
                        orderChecked === 'correct'
                          ? 'border-[var(--success)] bg-[var(--success-soft)]'
                          : orderChecked === 'wrong'
                            ? 'border-[var(--danger)] bg-[var(--danger-soft)]'
                            : 'border-[var(--border-strong)] bg-[var(--surface-subtle)]'
                      }`}
                      aria-label="Susunan kata saat ini"
                    >
                      {pickedIndices.length === 0 ? (
                        <span lang="id" dir="ltr" className="text-[13px] text-[var(--ink-muted)]">
                          Ketuk kata di bawah.
                        </span>
                      ) : (
                        <AnimatePresence initial={false}>
                          {pickedIndices.map((poolIdx, pos) => (
                            <motion.div
                              key={`${poolIdx}-${pos}`}
                              initial={{ opacity: 0, scale: 0.9, y: 6 }}
                              animate={{ opacity: 1, scale: 1, y: 0 }}
                              exit={{ opacity: 0, scale: 0.9 }}
                              transition={{ duration: 0.14, ease: EASE_OUT }}
                            >
                              <button
                                type="button"
                                disabled={orderChecked === 'correct'}
                                onClick={() => {
                                  setOrderChecked('idle');
                                  setPickedIndices((prev) => prev.filter((_, i) => i !== pos));
                                }}
                                className="tactile-tile min-h-11 rounded-xl px-4 py-1 text-[15px] font-bold"
                              >
                                <TileText token={orderPool[poolIdx]} reading={currentOrder.tokenReadings?.[orderPool[poolIdx]]} />
                              </button>
                            </motion.div>
                          ))}
                        </AnimatePresence>
                      )}
                    </div>

                    {/* Token bank with zero-shift recessed slots */}
                    <div lang={course.id} dir={course.dir} className="flex flex-wrap gap-2.5" aria-label="Pilihan kata">
                      {orderPool.map((tok, idx) => {
                        const used = pickedIndices.includes(idx);
                        return (
                          <button
                            key={`${tok}-${idx}`}
                            type="button"
                            disabled={used || orderChecked === 'correct'}
                            aria-hidden={used ? true : undefined}
                            tabIndex={used ? -1 : undefined}
                            onClick={() => {
                              setOrderChecked('idle');
                              setPickedIndices((prev) => [...prev, idx]);
                            }}
                            className={`min-h-11 rounded-xl px-4 py-1 text-[15px] font-bold ${
                              used ? 'tactile-tile-slot' : 'tactile-tile'
                            }`}
                          >
                            <TileText token={tok} reading={currentOrder.tokenReadings?.[tok]} />
                          </button>
                        );
                      })}
                    </div>
                  </motion.section>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}
      </div>

      {/* Fixed Duolingo-style bottom action / feedback banner (only during active lesson) */}
      {phase !== 'done' ? (
        <div
          data-testid="lesson-bottom-bar"
          data-banner-mode={bannerMode}
          aria-live="polite"
          className={`fixed inset-x-0 bottom-0 z-30 border-t-2 pb-[env(safe-area-inset-bottom,0px)] transition-[background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            bannerMode === 'correct'
              ? 'border-[var(--success-border)] bg-[var(--success-banner)]'
              : bannerMode === 'wrong'
                ? 'border-[var(--danger-border)] bg-[var(--danger-banner)]'
                : 'border-[var(--border)] bg-[var(--bg)]/96 backdrop-blur-xl'
          }`}
        >
          <div className="mx-auto flex w-full max-w-[960px] flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6 sm:py-4">
            {/* Left zone: feedback message or secondary utility action */}
            <div className="min-w-0 flex-1">
              {phase === 'cards' ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={cardIndex === 0}
                    onClick={() => setCardIndex((i) => Math.max(0, i - 1))}
                    className="tactile-secondary inline-flex min-h-12 items-center gap-1.5 rounded-2xl px-4 text-[13px] font-bold"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Sebelumnya
                  </button>
                </div>
              ) : bannerMode === 'correct' ? (
                <motion.div
                  key={`bar-correct-${phase}-${meaningIndex}-${orderIndex}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0, transition: { duration: 0.18, ease: EASE_OUT } }}
                  className="flex items-start gap-3"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--success)] text-[var(--success-ink)]">
                    <CheckIcon className="h-6 w-6" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[17px] font-bold text-[var(--success)]">
                      {praiseLabel}
                    </p>
                    <p className="text-[13px] leading-snug text-[var(--ink)]">
                      {phase === 'meaning'
                        ? currentMeaning.explanation
                        : `Kalimat: “${currentOrder.correctTokens.join(course.tokenJoiner)}”`}
                    </p>
                  </div>
                </motion.div>
              ) : bannerMode === 'wrong' ? (
                <motion.div
                  key={`bar-wrong-${phase}-${meaningIndex}-${orderIndex}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0, transition: { duration: 0.18, ease: EASE_OUT } }}
                  className="flex items-start gap-3"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--danger)] text-[var(--danger-ink)]">
                    <CrossIcon className="h-6 w-6" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[17px] font-bold text-[var(--danger)]">
                      Kurang tepat
                    </p>
                    <p className="text-[13px] leading-snug text-[var(--ink)]">
                      {phase === 'meaning' ? (
                        <>
                          Jawaban benar:{' '}
                          <span className="font-bold">
                            {currentMeaning.options[currentMeaning.correctIndex]}
                          </span>
                          {/[.?!]$/.test(currentMeaning.options[currentMeaning.correctIndex]) ? ' ' : '. '}
                          {currentMeaning.explanation}
                        </>
                      ) : (
                        <>Urutannya belum pas. Petunjuk: {currentOrder.hint}</>
                      )}
                    </p>
                  </div>
                </motion.div>
              ) : phase === 'order' ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={pickedIndices.length === 0}
                    onClick={() => {
                      setPickedIndices([]);
                      setOrderChecked('idle');
                    }}
                    className="tactile-secondary inline-flex min-h-12 items-center gap-1.5 rounded-2xl px-4 text-[13px] font-bold"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    Ulang susunan
                  </button>
                </div>
              ) : (
                <p className="hidden text-[13px] font-medium text-[var(--ink-muted)] sm:block">
                  Pilih satu, lalu periksa.
                </p>
              )}
            </div>

            {/* Right zone: primary 3D CTA button */}
            <div className="flex shrink-0 items-center gap-2 sm:justify-end">
              {phase === 'cards' ? (
                <button
                  type="button"
                  onClick={handleAdvanceCard}
                  className="tactile-primary inline-flex min-h-12 w-full items-center justify-center gap-1.5 rounded-2xl px-7 text-[14px] font-bold tracking-[0.03em] uppercase sm:w-auto"
                >
                  {cardIndex + 1 < lesson.phrases.length
                    ? 'Kalimat berikutnya'
                    : lesson.meaningQuiz.length > 0
                      ? 'Mulai kuis arti'
                      : 'Susun kata'}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : phase === 'meaning' ? (
                meaningChecked ? (
                  <motion.button
                    key="meaning-continue"
                    type="button"
                    animate={meaningIsCorrect ? SUCCESS_PULSE_ANIMATE : undefined}
                    onClick={handleNextMeaning}
                    className={`inline-flex min-h-12 w-full items-center justify-center gap-1.5 rounded-2xl px-7 text-[14px] font-bold tracking-[0.03em] uppercase sm:w-auto ${
                      meaningIsCorrect ? 'tactile-success' : 'tactile-danger'
                    }`}
                  >
                    Lanjutkan
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </motion.button>
                ) : (
                  <button
                    type="button"
                    disabled={selectedOption === null}
                    onClick={handleCheckMeaning}
                    className="tactile-primary min-h-12 w-full rounded-2xl px-8 text-[14px] font-bold tracking-[0.03em] uppercase sm:w-auto"
                  >
                    Periksa
                  </button>
                )
              ) : orderChecked === 'correct' ? (
                <motion.button
                  key="order-continue"
                  type="button"
                  animate={SUCCESS_PULSE_ANIMATE}
                  onClick={handleNextOrder}
                  className="tactile-success inline-flex min-h-12 w-full items-center justify-center gap-1.5 rounded-2xl px-7 text-[14px] font-bold tracking-[0.03em] uppercase sm:w-auto"
                >
                  Lanjutkan
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </motion.button>
              ) : orderChecked === 'wrong' ? (
                <>
                  <button
                    type="button"
                    onClick={handleNextOrder}
                    className="tactile-secondary min-h-12 rounded-2xl px-4 text-[13px] font-bold"
                  >
                    Lewati
                  </button>
                  <button
                    type="button"
                    onClick={handleRetryOrder}
                    className="tactile-danger min-h-12 flex-1 rounded-2xl px-7 text-[14px] font-bold tracking-[0.03em] uppercase sm:flex-initial"
                  >
                    Coba lagi
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={pickedIndices.length === 0}
                  onClick={handleCheckOrder}
                  className="tactile-primary min-h-12 w-full rounded-2xl px-8 text-[14px] font-bold tracking-[0.03em] uppercase sm:w-auto"
                >
                  Periksa
                </button>
              )}
            </div>
          </div>
        </div>
      ) : null}

      <ExitConfirmModal open={exitOpen} onCancel={() => setExitOpen(false)} />
    </div>
  );
}
