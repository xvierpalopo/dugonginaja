'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { MASCOT_RIGS, Mascot, type MascotExpression } from '@dugongin/mascot';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Gem,
  Heart,
  HelpCircle,
  Loader2,
  Mic,
  MicOff,
  Moon,
  RotateCcw,
  Sun,
  Turtle,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import { AccentToggle } from '@/components/AccentToggle';
import { useLearning } from '@/components/providers/LearningProvider';
import { usePhoneticPreview } from '@/hooks/usePhoneticPreview';
import {
  EASE_IN,
  EASE_OUT,
  SPRING_CRITICALLY_DAMPED,
  SUCCESS_PULSE_ANIMATE,
  VIEW_ENTER,
  VIEW_EXIT,
} from '@/lib/motion';
import {
  computeWordMatchScore,
  getSpeechRecognitionCtor,
  isSpeechSynthesisSupported,
  speakEnglishText,
  stopEnglishSpeech,
  type SpeechSpeed,
} from '@/lib/speech';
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
  speaking: 'Simak tekanan suku kata dan bunyi akhirnya.',
  listening: 'Ucapkan kalimatnya dengan santai dan jelas.',
  happy: 'Pas banget! Bacaan dan jawabanmu tepat.',
  encourage: 'Bagus, lanjut terus satu langkah lagi.',
  retry: 'Belum pas. Coba dengar ulang sekali lagi ya.',
};

export function LessonPlayerView({ unit, lesson, nextLesson }: LessonPlayerViewProps) {
  const {
    accent,
    setAccent,
    mascotId,
    theme,
    toggleTheme,
    progress,
    completeLesson,
    recordMistake,
    loseHeart,
  } = useLearning();
  const mascotRig = MASCOT_RIGS[mascotId];

  const [phase, setPhase] = useState<LessonPhase>('cards');
  const [cardIndex, setCardIndex] = useState(0);
  const [showIpa, setShowIpa] = useState(false);
  const [showAccentNote, setShowAccentNote] = useState(true);
  const [mascotState, setMascotState] = useState<MascotExpression>('idle');
  const [activeSpeed, setActiveSpeed] = useState<SpeechSpeed | null>(null);
  const [ttsSupported, setTtsSupported] = useState(true);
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

  useEffect(() => {
    setTtsSupported(isSpeechSynthesisSupported());
    setSttSupported(Boolean(getSpeechRecognitionCtor()));
    return () => {
      stopEnglishSpeech();
      recognitionRef.current?.abort();
    };
  }, []);

  const currentPhrase = lesson.phrases[cardIndex] ?? lesson.phrases[0];
  useEffect(() => {
    setShadowTranscript('');
    setShadowResult(null);
    setIsRecording(false);
    recognitionRef.current?.abort();
    stopEnglishSpeech();
    setActiveSpeed(null);
  }, [cardIndex, accent, phase]);

  const phonetic = usePhoneticPreview(
    phase === 'cards' ? currentPhrase.english : '',
    accent,
    120
  );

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
    if (phase !== 'done' || completedRef.current) return;
    completedRef.current = true;
    setMascotState('happy');
    completeLesson(lesson.id, lesson.xpReward, finalScorePercent);
  }, [phase, completeLesson, lesson.id, lesson.xpReward, finalScorePercent]);

  const handlePlaySpeech = useCallback(
    (text: string, rate: SpeechSpeed) => {
      if (!ttsSupported) return;
      setActiveSpeed(rate);
      setMascotState('speaking');
      const started = speakEnglishText(text, accent, rate, {
        onStart: () => {
          setActiveSpeed(rate);
          setMascotState('speaking');
        },
        onEnd: () => {
          setActiveSpeed(null);
          setMascotState('encourage');
        },
        onError: () => {
          setActiveSpeed(null);
          setMascotState('idle');
        },
      });
      if (!started) {
        setActiveSpeed(null);
        setMascotState('idle');
      }
    },
    [accent, ttsSupported]
  );

  const handleToggleShadowing = useCallback(() => {
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    stopEnglishSpeech();
    setShadowTranscript('');
    setShadowResult(null);

    const rec = new Ctor();
    rec.lang = accent === 'en-gb' ? 'en-GB' : 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onresult = (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript ?? '';
      setShadowTranscript(spoken);
      const score = computeWordMatchScore(currentPhrase.english, spoken);
      setShadowResult({ percent: score.percent, missedWords: score.missedWords });
      setMascotState(
        score.percent >= 75 ? 'happy' : score.percent >= 45 ? 'encourage' : 'retry'
      );
    };
    rec.onerror = () => {
      setIsRecording(false);
      setMascotState('retry');
    };
    rec.onend = () => {
      setIsRecording(false);
    };

    recognitionRef.current = rec;
    setIsRecording(true);
    setMascotState('listening');
    try {
      rec.start();
    } catch {
      setIsRecording(false);
      setMascotState('idle');
    }
  }, [isRecording, accent, currentPhrase.english]);

  const handleCheckMeaning = () => {
    if (selectedOption === null) return;
    const isCorrect = selectedOption === currentMeaning.correctIndex;
    setMeaningChecked(true);
    if (isCorrect) {
      setMeaningCorrectCount((c) => c + 1);
      setMascotState('happy');
    } else {
      setSessionMistakeCount((c) => c + 1);
      recordMistake({
        kind: 'meaning',
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        prompt: currentMeaning.promptEnglish,
        expectedAnswer: currentMeaning.options[currentMeaning.correctIndex],
        options: currentMeaning.options,
        correctIndex: currentMeaning.correctIndex,
        explanation: currentMeaning.explanation,
      });
      loseHeart();
      setMascotState('retry');
    }
  };

  const handleNextMeaning = () => {
    if (meaningIndex + 1 < lesson.meaningQuiz.length) {
      setMeaningIndex((i) => i + 1);
      setSelectedOption(null);
      setMeaningChecked(false);
      setMascotState('idle');
    } else if (lesson.orderQuiz.length > 0) {
      setPhase('order');
      setMascotState('encourage');
    } else {
      setPhase('done');
    }
  };

  const handleCheckOrder = () => {
    const built = pickedIndices.map((idx) => orderPool[idx]).join(' ').toLowerCase();
    const expected = currentOrder.correctTokens.join(' ').toLowerCase();
    if (built === expected) {
      setOrderChecked('correct');
      setOrderCorrectCount((c) => c + 1);
      setMascotState('happy');
    } else {
      setOrderChecked('wrong');
      if (!orderRecordedWrongRef.current.has(currentOrder.id)) {
        orderRecordedWrongRef.current.add(currentOrder.id);
        setSessionMistakeCount((c) => c + 1);
        recordMistake({
          kind: 'order',
          lessonId: lesson.id,
          lessonTitle: lesson.title,
          prompt: currentOrder.promptIndonesian,
          expectedAnswer: currentOrder.correctTokens.join(' '),
          explanation: currentOrder.hint,
        });
        loseHeart();
      }
      setMascotState('retry');
    }
  };

  const handleNextOrder = () => {
    if (orderIndex + 1 < lesson.orderQuiz.length) {
      setOrderIndex((i) => i + 1);
      setPickedIndices([]);
      setOrderChecked('idle');
      setMascotState('idle');
    } else {
      setPhase('done');
    }
  };

  const handleRestartLesson = () => {
    completedRef.current = false;
    setPhase('cards');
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
  };

  const availablePhases: Exclude<LessonPhase, 'done'>[] = ['cards', 'meaning', 'order'];

  return (
    <div className="flex flex-1 flex-col">
      {/* Focused session top bar with GPU-composited scaleX progress bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/92 pt-[env(safe-area-inset-top,0px)] backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-[1000px] items-center gap-2.5 px-3 sm:gap-4 sm:px-6">
          <Link
            href="/learn"
            aria-label="Kembali ke jalur belajar"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </Link>

          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div
              className="relative h-3 w-full overflow-hidden rounded-full bg-[var(--surface-high)]"
              role="progressbar"
              aria-label="Progres pelajaran"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progressRatio * 100)}
            >
              <div
                className="h-full w-full origin-left rounded-full bg-[var(--accent)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                style={{ transform: `scaleX(${progressRatio <= 0 ? 0 : Math.max(0.03, progressRatio)})` }}
              />
            </div>
            <span className="hidden shrink-0 text-[12px] font-bold text-[var(--ink-muted)] tabular-nums sm:inline">
              {Math.round(progressRatio * 100)}%
            </span>
          </div>

          <span
            title="Sisa nyawa belajar"
            className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border border-[var(--heart-border)] bg-[var(--heart-soft)] px-2.5 text-[12px] font-bold text-[var(--heart)] tabular-nums"
          >
            <Heart className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            {progress.hearts}
          </span>

          <AccentToggle
            value={accent}
            onChange={setAccent}
            layoutId="lesson-accent-pill"
            compact
          />

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={theme}
                initial={{ opacity: 0, scale: 0.85, filter: 'blur(2px)' }}
                animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                exit={{ opacity: 0, scale: 0.85, filter: 'blur(2px)' }}
                transition={{ duration: 0.16, ease: theme === 'dark' ? EASE_OUT : EASE_IN }}
                className="inline-flex"
              >
                {theme === 'dark' ? (
                  <Sun className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Moon className="h-4 w-4" aria-hidden="true" />
                )}
              </motion.span>
            </AnimatePresence>
          </button>
        </div>
      </header>

      {/* Main focused session workspace */}
      <div className="mx-auto flex w-full max-w-[960px] flex-1 flex-col gap-5 px-4 pt-5 sm:px-6 sm:pt-7">
        {/* Session title & phase switcher */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-0.5">
            <p className="text-[12px] font-bold text-[var(--accent)]">
              Unit {unit.order} · {lesson.level}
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
                      setMascotState('idle');
                    }}
                    className={`ocean-pill-btn relative min-h-10 flex-1 px-3.5 text-[13px] font-semibold whitespace-nowrap sm:flex-initial ${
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

        {/* Done state spans centered cleanly */}
        {phase === 'done' ? (
          <AnimatePresence mode="wait" initial={false}>
            <motion.section
              key="lesson-done"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1, transition: { duration: 0.28, ease: EASE_OUT } }}
              exit={{ opacity: 0, transition: { duration: 0.16, ease: EASE_IN } }}
              className="editor-card mx-auto flex w-full max-w-xl flex-col items-center gap-5 rounded-3xl p-7 text-center sm:p-10"
            >
              <div className="flex h-32 w-32 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-subtle)]">
                <Mascot character={mascotId} state="happy" size={104} />
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--xp-border)] bg-[var(--xp-soft)] px-3.5 py-1 text-[13px] font-bold text-[var(--xp)]">
                    <Award className="h-4 w-4" aria-hidden="true" />
                    +{lesson.xpReward}&nbsp;XP
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--gem-border)] bg-[var(--gem-soft)] px-3.5 py-1 text-[13px] font-bold text-[var(--gem)]">
                    <Gem className="h-4 w-4" aria-hidden="true" />
                    +20&nbsp;Permata
                  </span>
                </div>
                <h2 className="text-[28px] font-bold text-[var(--ink)]">
                  Pelajaran selesai
                </h2>
                <p className="mx-auto max-w-[38ch] text-[14px] leading-relaxed text-[var(--ink-muted)] tabular-nums">
                  Skor latihanmu {finalScorePercent}%. Progres dan streak tersimpan otomatis di
                  perangkat ini.
                </p>
                {sessionMistakeCount > 0 ? (
                  <p className="mx-auto max-w-[38ch] rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2 text-[12px] font-medium text-[var(--ink-muted)]">
                    {sessionMistakeCount} jawaban dicatat ke daftar Review Kesalahan di halaman
                    Latihan.
                  </p>
                ) : null}
              </div>

              <div className="flex w-full flex-col gap-2.5 pt-2 sm:flex-row sm:justify-center">
                {nextLesson ? (
                  <Link
                    href={`/learn/${nextLesson.id}`}
                    className="tactile-primary inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-[14px] font-bold"
                  >
                    Lanjut berikutnya
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                ) : (
                  <Link
                    href="/practice"
                    className="tactile-primary inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-[14px] font-bold"
                  >
                    Latihan kalimat
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                )}

                <button
                  type="button"
                  onClick={handleRestartLesson}
                  className="tactile-secondary inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-[14px] font-bold"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Ulangi sesi
                </button>
              </div>

              <Link
                href="/learn"
                className="inline-flex min-h-10 items-center justify-center text-[13px] font-semibold text-[var(--ink-muted)] hover:text-[var(--accent)]"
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
              className="ocean-glass order-first flex items-center gap-3 rounded-2xl p-3.5 lg:sticky lg:top-24 lg:order-last lg:flex-col lg:rounded-3xl lg:p-5 lg:text-center"
            >
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] lg:h-28 lg:w-28">
                <Mascot
                  character={mascotId}
                  state={mascotState}
                  size={52}
                  className="lg:hidden"
                />
                <Mascot
                  character={mascotId}
                  state={mascotState}
                  size={92}
                  className="hidden lg:block"
                />
              </div>

              <div className="relative min-w-0 flex-1 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-left lg:w-full lg:px-4 lg:py-3">
                <span
                  aria-hidden="true"
                  className="hidden lg:block lg:absolute lg:-top-1.5 lg:left-1/2 lg:h-3 lg:w-3 lg:-translate-x-1/2 lg:rotate-45 lg:border-t lg:border-l lg:border-[var(--border)] lg:bg-[var(--surface-subtle)]"
                />
                <p className="text-[12px] font-bold text-[var(--accent)]">
                  {mascotRig.displayName}
                </p>
                <p className="mt-0.5 text-[13px] leading-snug text-[var(--ink)]">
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
                    <div className="flex items-center justify-between gap-3">
                      <span className="rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1 text-[12px] font-semibold text-[var(--ink-muted)] tabular-nums">
                        Frasa {cardIndex + 1} dari {lesson.phrases.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowIpa((v) => !v)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-3 text-[12px] font-semibold text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]"
                      >
                        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        {showIpa ? 'Sembunyikan IPA' : 'Tampilkan IPA'}
                      </button>
                    </div>

                    {/* Star of the screen: English sentence + large casual reading guide */}
                    <div className="space-y-4">
                      <h2 className="text-[28px] leading-[1.18] font-bold tracking-tight text-[var(--ink)] sm:text-[36px]">
                        {currentPhrase.english}
                      </h2>

                      <div className="rounded-2xl border-2 border-[var(--accent-border)] bg-[var(--accent-tint)] px-5 py-4 sm:px-6 sm:py-5">
                        <p className="text-[12px] font-bold text-[var(--accent)]">
                          Cara baca santai ({accent === 'en-gb' ? 'UK' : 'US'})
                        </p>
                        <p className="mt-1.5 min-h-8 text-[22px] leading-snug font-bold tracking-tight text-[var(--ink)] sm:text-[27px]">
                          {phonetic.loading && !phonetic.readingLine ? (
                            <span className="inline-flex items-center gap-2 text-[15px] font-medium text-[var(--ink-muted)]">
                              <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                              Menyiapkan cara baca…
                            </span>
                          ) : phonetic.error ? (
                            <span className="text-[14px] font-medium text-[var(--danger)]">
                              {phonetic.error}
                            </span>
                          ) : (
                            phonetic.readingLine || '…'
                          )}
                        </p>
                        {showIpa && phonetic.ipaLine ? (
                          <p className="mt-2 border-t border-[var(--accent-border)] pt-2 text-[14px] text-[var(--ink-muted)]">
                            /{phonetic.ipaLine}/
                          </p>
                        ) : null}
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-[16px] font-semibold text-[var(--ink)] sm:text-[17px]">
                          {currentPhrase.indonesian}
                        </p>
                        {currentPhrase.exampleReply ? (
                          <p className="text-[13px] text-[var(--ink-muted)]">
                            Contoh balasan:{' '}
                            <span className="font-semibold text-[var(--ink)]">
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
                        disabled={!ttsSupported}
                        onClick={() => handlePlaySpeech(currentPhrase.english, 1.0)}
                        className={`inline-flex min-h-12 items-center gap-2 rounded-full px-5 text-[14px] font-bold disabled:opacity-50 ${
                          activeSpeed === 1.0 ? 'tactile-primary' : 'tactile-secondary'
                        }`}
                      >
                        <Volume2 className="h-4 w-4" aria-hidden="true" />
                        Dengar 1,0×
                      </button>

                      <button
                        type="button"
                        disabled={!ttsSupported}
                        onClick={() => handlePlaySpeech(currentPhrase.english, 0.75)}
                        className={`inline-flex min-h-12 items-center gap-2 rounded-full px-5 text-[14px] font-bold disabled:opacity-50 ${
                          activeSpeed === 0.75 ? 'tactile-primary' : 'tactile-secondary'
                        }`}
                      >
                        <Turtle className="h-4 w-4" aria-hidden="true" />
                        Lambat 0,75×
                      </button>

                      {sttSupported ? (
                        <button
                          type="button"
                          onClick={handleToggleShadowing}
                          className={`inline-flex min-h-12 items-center gap-2 rounded-full px-5 text-[14px] font-bold ${
                            isRecording
                              ? 'bg-[var(--danger)] text-[var(--danger-ink)] shadow-[0_4px_0_rgba(127,29,29,0.5)]'
                              : 'border border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--accent)] hover:border-[var(--accent)]'
                          }`}
                        >
                          {isRecording ? (
                            <MicOff className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Mic className="h-4 w-4" aria-hidden="true" />
                          )}
                          {isRecording ? 'Stop rekam' : 'Latih ucap'}
                        </button>
                      ) : (
                        <span className="inline-flex min-h-11 items-center rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 text-[12px] text-[var(--ink-muted)]">
                          Tirukan keras setelah audio selesai.
                        </span>
                      )}
                    </div>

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
                          Kecocokan kata: {shadowResult.percent}%
                        </p>
                        {shadowTranscript ? (
                          <p className="mt-1 text-[var(--ink-muted)]">
                            Terdengar: “{shadowTranscript}”
                          </p>
                        ) : null}
                        {shadowResult.missedWords.length > 0 ? (
                          <p className="mt-1 text-[var(--ink-muted)]">
                            Coba perjelas kata: {shadowResult.missedWords.join(', ')}.
                          </p>
                        ) : null}
                      </motion.div>
                    ) : null}

                    {/* Expandable US vs UK contrast */}
                    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]">
                      <button
                        type="button"
                        onClick={() => setShowAccentNote((v) => !v)}
                        aria-expanded={showAccentNote}
                        className="flex min-h-11 w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-[13px] font-bold text-[var(--ink)]"
                      >
                        <span>Beda aksen Amerika dan British</span>
                        {showAccentNote ? (
                          <ChevronUp className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
                        )}
                      </button>
                      {showAccentNote ? (
                        <div className="grid grid-cols-1 gap-3 border-t border-[var(--border)] px-4 py-3 text-[13px] sm:grid-cols-2">
                          <div
                            className={`rounded-xl border p-3 ${
                              accent === 'en-us'
                                ? 'border-[var(--accent-border)] bg-[var(--surface-elevated)]'
                                : 'border-[var(--border)] bg-transparent'
                            }`}
                          >
                            <p className="font-bold text-[var(--ink)]">Amerika (US)</p>
                            <p className="mt-1 leading-relaxed text-[var(--ink-muted)]">
                              {currentPhrase.usNote}
                            </p>
                          </div>
                          <div
                            className={`rounded-xl border p-3 ${
                              accent === 'en-gb'
                                ? 'border-[var(--accent-border)] bg-[var(--surface-elevated)]'
                                : 'border-[var(--border)] bg-transparent'
                            }`}
                          >
                            <p className="font-bold text-[var(--ink)]">British (UK)</p>
                            <p className="mt-1 leading-relaxed text-[var(--ink-muted)]">
                              {currentPhrase.ukNote}
                            </p>
                          </div>
                        </div>
                      ) : null}
                    </div>

                    {/* Footer card controls */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-5">
                      <button
                        type="button"
                        disabled={cardIndex === 0}
                        onClick={() => setCardIndex((i) => Math.max(0, i - 1))}
                        className="tactile-secondary inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[13px] font-bold disabled:opacity-40"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        Sebelumnya
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (cardIndex + 1 < lesson.phrases.length) {
                            setCardIndex((i) => i + 1);
                            setMascotState('encourage');
                          } else {
                            setPhase('meaning');
                            setMascotState('idle');
                          }
                        }}
                        className="tactile-primary inline-flex min-h-12 items-center gap-1.5 rounded-full px-6 text-[14px] font-bold"
                      >
                        {cardIndex + 1 < lesson.phrases.length
                          ? 'Frasa berikutnya'
                          : 'Mulai kuis arti'}
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </motion.section>
                ) : phase === 'meaning' ? (
                  <motion.section
                    key={`meaning-${currentMeaning.id}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0, transition: VIEW_ENTER }}
                    exit={{ opacity: 0, y: -6, transition: VIEW_EXIT }}
                    className="editor-card flex flex-col gap-5 rounded-3xl p-5 sm:p-8"
                  >
                    <span className="w-fit rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1 text-[12px] font-semibold text-[var(--ink-muted)] tabular-nums">
                      Soal arti {meaningIndex + 1} dari {lesson.meaningQuiz.length}
                    </span>

                    <div className="space-y-3">
                      <p className="text-[13px] font-medium text-[var(--ink-muted)]">
                        Pilih arti Indonesia yang paling pas:
                      </p>
                      <div className="flex flex-wrap items-center gap-3">
                        <h2 className="text-[24px] leading-snug font-bold text-[var(--ink)] sm:text-[28px]">
                          {currentMeaning.promptEnglish}
                        </h2>
                        <button
                          type="button"
                          disabled={!ttsSupported}
                          onClick={() => handlePlaySpeech(currentMeaning.promptEnglish, 0.75)}
                          aria-label="Dengarkan kalimat soal"
                          className="tactile-secondary inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:opacity-40"
                        >
                          <Volume2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col gap-3">
                      {currentMeaning.options.map((opt, idx) => {
                        const picked = selectedOption === idx;
                        const isRight = idx === currentMeaning.correctIndex;
                        let styleClass =
                          'border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--ink)] shadow-[0_3px_0_var(--neutral-lip)] hover:bg-[var(--surface-subtle)]';
                        if (meaningChecked) {
                          if (isRight) {
                            styleClass =
                              'border-[var(--success)] bg-[var(--success-soft)] text-[var(--ink)] shadow-[0_3px_0_var(--success-border)]';
                          } else if (picked && !isRight) {
                            styleClass =
                              'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--ink)] shadow-[0_3px_0_var(--danger-border)]';
                          }
                        } else if (picked) {
                          styleClass =
                            'border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--ink)] shadow-[0_3px_0_var(--accent-border)]';
                        }

                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={meaningChecked}
                            onClick={() => setSelectedOption(idx)}
                            className={`tactile-chip flex min-h-14 items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3 text-left text-[15px] font-semibold ${styleClass}`}
                          >
                            <span>{opt}</span>
                            {meaningChecked && isRight ? (
                              <CheckCircle2
                                className="h-5 w-5 shrink-0 text-[var(--success)]"
                                aria-hidden="true"
                              />
                            ) : meaningChecked && picked && !isRight ? (
                              <XCircle
                                className="h-5 w-5 shrink-0 text-[var(--danger)]"
                                aria-hidden="true"
                              />
                            ) : null}
                          </button>
                        );
                      })}
                    </div>

                    {meaningChecked ? (
                      <p className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-3 text-[13px] leading-relaxed text-[var(--ink)]">
                        {currentMeaning.explanation}
                      </p>
                    ) : null}

                    <div className="flex justify-end border-t border-[var(--border)] pt-5">
                      {meaningChecked ? (
                        <button
                          type="button"
                          onClick={handleNextMeaning}
                          className="tactile-primary inline-flex min-h-12 items-center gap-1.5 rounded-full px-6 text-[14px] font-bold"
                        >
                          {meaningIndex + 1 < lesson.meaningQuiz.length
                            ? 'Soal berikutnya'
                            : 'Lanjut susun kata'}
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={selectedOption === null}
                          onClick={handleCheckMeaning}
                          className="tactile-primary min-h-12 rounded-full px-6 text-[14px] font-bold"
                        >
                          Periksa jawaban
                        </button>
                      )}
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
                    <span className="w-fit rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1 text-[12px] font-semibold text-[var(--ink-muted)] tabular-nums">
                      Susun kalimat {orderIndex + 1} dari {lesson.orderQuiz.length}
                    </span>

                    <div className="space-y-1.5">
                      <p className="text-[13px] font-medium text-[var(--ink-muted)]">
                        Susun kata Inggris untuk arti ini:
                      </p>
                      <h2 className="text-[24px] leading-snug font-bold text-[var(--ink)] sm:text-[26px]">
                        “{currentOrder.promptIndonesian}”
                      </h2>
                      <p className="text-[13px] text-[var(--ink-muted)]">{currentOrder.hint}</p>
                    </div>

                    {/* Selected answer drop area */}
                    <div
                      className={`flex min-h-20 flex-wrap items-center gap-2 rounded-2xl border-2 border-dashed p-3.5 ${
                        orderChecked === 'correct'
                          ? 'border-[var(--success)] bg-[var(--success-soft)]'
                          : orderChecked === 'wrong'
                            ? 'border-[var(--danger)] bg-[var(--danger-soft)]'
                            : 'border-[var(--border-strong)] bg-[var(--surface-subtle)]'
                      }`}
                      aria-label="Susunan kata saat ini"
                    >
                      {pickedIndices.length === 0 ? (
                        <span className="text-[13px] text-[var(--ink-muted)]">
                          Ketuk kata di bawah untuk menyusun kalimat…
                        </span>
                      ) : (
                        pickedIndices.map((poolIdx, pos) => (
                          <button
                            key={`${poolIdx}-${pos}`}
                            type="button"
                            disabled={orderChecked === 'correct'}
                            onClick={() => {
                              setOrderChecked('idle');
                              setPickedIndices((prev) => prev.filter((_, i) => i !== pos));
                            }}
                            className="tactile-secondary min-h-11 rounded-xl px-3.5 text-[14px] font-bold"
                          >
                            {orderPool[poolIdx]}
                          </button>
                        ))
                      )}
                    </div>

                    {/* Token bank */}
                    <div className="flex flex-wrap gap-2.5">
                      {orderPool.map((tok, idx) => {
                        const used = pickedIndices.includes(idx);
                        return (
                          <button
                            key={`${tok}-${idx}`}
                            type="button"
                            disabled={used || orderChecked === 'correct'}
                            onClick={() => {
                              setOrderChecked('idle');
                              setPickedIndices((prev) => [...prev, idx]);
                            }}
                            className={`tactile-chip min-h-11 rounded-xl border-2 px-4 text-[14px] font-bold ${
                              used
                                ? 'border-transparent bg-[var(--surface-high)] text-transparent'
                                : 'border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--ink)] shadow-[0_3px_0_var(--neutral-lip)] hover:border-[var(--accent-border)]'
                            }`}
                          >
                            {tok}
                          </button>
                        );
                      })}
                    </div>

                    {orderChecked === 'wrong' ? (
                      <p className="text-[13px] font-semibold text-[var(--danger)]">
                        Urutannya belum pas. Ketuk kata di kotak atas lalu coba lagi.
                      </p>
                    ) : orderChecked === 'correct' ? (
                      <motion.p
                        animate={SUCCESS_PULSE_ANIMATE}
                        className="text-[14px] font-bold text-[var(--success)]"
                      >
                        Tepat! Kalimat: “{currentOrder.correctTokens.join(' ')}”.
                      </motion.p>
                    ) : null}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-5">
                      <button
                        type="button"
                        onClick={() => {
                          setPickedIndices([]);
                          setOrderChecked('idle');
                        }}
                        className="tactile-secondary inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[13px] font-bold"
                      >
                        <RotateCcw className="h-4 w-4" aria-hidden="true" />
                        Ulang susunan
                      </button>

                      {orderChecked === 'correct' ? (
                        <button
                          type="button"
                          onClick={handleNextOrder}
                          className="tactile-primary inline-flex min-h-12 items-center gap-1.5 rounded-full px-6 text-[14px] font-bold"
                        >
                          {orderIndex + 1 < lesson.orderQuiz.length
                            ? 'Susunan berikutnya'
                            : 'Selesaikan sesi'}
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={pickedIndices.length === 0}
                          onClick={handleCheckOrder}
                          className="tactile-primary min-h-12 rounded-full px-6 text-[14px] font-bold"
                        >
                          Periksa susunan
                        </button>
                      )}
                    </div>
                  </motion.section>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
