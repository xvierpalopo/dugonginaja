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
  HelpCircle,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Turtle,
  Volume2,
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
  meaning: 'Pilihan Arti',
  order: 'Susun Kata',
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
  idle: 'Dengarkan pelan dulu, lalu ikuti iramanya.',
  speaking: 'Perhatikan tekanan suku kata dan akhir bunyinya.',
  listening: 'Silakan ucapkan kalimatnya dengan jelas.',
  happy: 'Mantap! Pelafalan dan jawabanmu tepat.',
  encourage: 'Lanjut terus, ritmemu sudah makin natural.',
  retry: 'Belum tepat, santai saja. Coba dengar ulang sekali lagi.',
};

export function LessonPlayerView({ unit, lesson, nextLesson }: LessonPlayerViewProps) {
  const { accent, setAccent, mascotId, completeLesson } = useLearning();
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

  // Completion guard
  const completedRef = useRef(false);

  useEffect(() => {
    setTtsSupported(isSpeechSynthesisSupported());
    setSttSupported(Boolean(getSpeechRecognitionCtor()));
    return () => {
      stopEnglishSpeech();
      recognitionRef.current?.abort();
    };
  }, []);

  // Reset shadowing output when changing phrase or accent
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
    if (phase === 'meaning') return lesson.phrases.length + meaningIndex + (meaningChecked ? 1 : 0);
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
  }, [lesson.meaningQuiz.length, lesson.orderQuiz.length, meaningCorrectCount, orderCorrectCount]);

  // Persist lesson completion once on entering done phase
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
      setMascotState(score.percent >= 75 ? 'happy' : score.percent >= 45 ? 'encourage' : 'retry');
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
    setMascotState('idle');
  };

  const availablePhases: Exclude<LessonPhase, 'done'>[] = ['cards', 'meaning', 'order'];

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      {/* Top lesson header & progress */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-[13px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Jalur
          </Link>

          <AccentToggle value={accent} onChange={setAccent} layoutId="lesson-accent-pill" compact />
        </div>

        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <p className="text-[12px] font-semibold text-[var(--accent)]">
                Unit {unit.order} · {lesson.level}
              </p>
              <h1 className="text-[22px] leading-tight font-bold text-[var(--ink)] sm:text-[26px]">
                {lesson.title}
              </h1>
            </div>
            <span className="shrink-0 text-[13px] font-semibold text-[var(--ink-muted)] tabular-nums">
              {Math.round(progressRatio * 100)}%
            </span>
          </div>

          <div
            className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]"
            role="progressbar"
            aria-label="Progres pelajaran"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progressRatio * 100)}
          >
            <div
              className="h-full w-full origin-left rounded-full bg-[var(--accent)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              style={{ transform: `scaleX(${Math.max(0.03, progressRatio)})` }}
            />
          </div>
        </div>

        {/* Phase switcher tabs */}
        {phase !== 'done' ? (
          <div
            className="inline-flex w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 sm:w-fit"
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
                  className={`relative min-h-10 flex-1 rounded-lg px-3.5 text-[13px] font-semibold whitespace-nowrap sm:flex-initial ${
                    active
                      ? 'text-[var(--ink)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {active ? (
                    <motion.span
                      layoutId="lesson-phase-tab"
                      transition={SPRING_CRITICALLY_DAMPED}
                      className="absolute inset-0 rounded-lg bg-[var(--surface-elevated)] shadow-xs"
                    />
                  ) : null}
                  <span className="relative z-10">{PHASE_LABELS[p]}</span>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* Reactive Mascot Coach Strip */}
      <div
        className="flex items-center gap-3.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3"
        aria-live="polite"
      >
        <div className="shrink-0">
          <Mascot character={mascotId} state={mascotState} size={56} />
        </div>
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="text-[12px] font-semibold text-[var(--accent)]">
            {mascotRig.displayName}
          </p>
          <p className="text-[13px] leading-snug text-[var(--ink)]">
            {MASCOT_TIPS[mascotState]}
          </p>
        </div>
      </div>

      {/* Interactive Stage */}
      <AnimatePresence mode="wait" initial={false}>
        {phase === 'cards' ? (
          <motion.section
            key={`card-${currentPhrase.id}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0, transition: VIEW_ENTER }}
            exit={{ opacity: 0, y: -6, transition: VIEW_EXIT }}
            className="surface-card flex flex-col gap-5 rounded-2xl p-5 sm:p-7"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="text-[12px] font-semibold text-[var(--ink-muted)] tabular-nums">
                Frasa {cardIndex + 1} dari {lesson.phrases.length}
              </span>
              <button
                type="button"
                onClick={() => setShowIpa((v) => !v)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[12px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                {showIpa ? 'Sembunyikan IPA' : 'Tampilkan IPA'}
              </button>
            </div>

            <div className="space-y-3">
              <h2 className="text-[26px] leading-tight font-bold text-[var(--ink)] sm:text-[32px]">
                {currentPhrase.english}
              </h2>

              {/* Live casual Indonesian reading from Web Worker */}
              <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-3">
                <p className="text-[11px] font-semibold tracking-wide text-[var(--accent)] uppercase">
                  Cara baca santai ({accent === 'en-gb' ? 'UK' : 'US'})
                </p>
                <p className="mt-1 min-h-7 text-[19px] font-semibold text-[var(--ink)] sm:text-[21px]">
                  {phonetic.loading && !phonetic.readingLine ? (
                    <span className="inline-flex items-center gap-2 text-[14px] font-medium text-[var(--ink-muted)]">
                      <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                      Menyiapkan cara baca…
                    </span>
                  ) : phonetic.error ? (
                    <span className="text-[14px] font-medium text-[var(--danger)]">
                      {phonetic.error}
                    </span>
                  ) : (
                    phonetic.readingLine || '—'
                  )}
                </p>
                {showIpa && phonetic.ipaLine ? (
                  <p className="mt-1.5 border-t border-[var(--accent-border)] pt-1.5 text-[13px] text-[var(--ink-muted)]">
                    /{phonetic.ipaLine}/
                  </p>
                ) : null}
              </div>

              <p className="text-[16px] font-medium text-[var(--ink-muted)]">
                {currentPhrase.indonesian}
              </p>

              {currentPhrase.exampleReply ? (
                <p className="text-[13px] text-[var(--ink-muted)]">
                  Contoh balasan:{' '}
                  <span className="font-medium text-[var(--ink)]">
                    “{currentPhrase.exampleReply}”
                  </span>
                </p>
              ) : null}
            </div>

            {/* Audio + shadowing controls */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={!ttsSupported}
                onClick={() => handlePlaySpeech(currentPhrase.english, 1.0)}
                className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-[13px] font-semibold ${
                  activeSpeed === 1.0 ? 'btn-primary' : 'btn-secondary'
                } disabled:opacity-50`}
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                Dengar 1,0×
              </button>

              <button
                type="button"
                disabled={!ttsSupported}
                onClick={() => handlePlaySpeech(currentPhrase.english, 0.75)}
                className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-[13px] font-semibold ${
                  activeSpeed === 0.75 ? 'btn-primary' : 'btn-secondary'
                } disabled:opacity-50`}
              >
                <Turtle className="h-4 w-4" aria-hidden="true" />
                Lambat 0,75×
              </button>

              {sttSupported ? (
                <button
                  type="button"
                  onClick={handleToggleShadowing}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-[13px] font-semibold ${
                    isRecording
                      ? 'bg-[var(--danger)] text-white'
                      : 'border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent-soft)]/80'
                  }`}
                >
                  {isRecording ? (
                    <MicOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Mic className="h-4 w-4" aria-hidden="true" />
                  )}
                  {isRecording ? 'Stop Rekam' : 'Latih Ucap'}
                </button>
              ) : (
                <span className="inline-flex min-h-11 items-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[12px] text-[var(--ink-muted)]">
                  Coba tirukan keras setelah mendengar audio.
                </span>
              )}
            </div>

            {shadowResult ? (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
                className={`rounded-xl border px-4 py-3 text-[13px] ${
                  shadowResult.percent >= 75
                    ? 'border-[var(--success)]/30 bg-[var(--success-soft)] text-[var(--ink)]'
                    : 'border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--ink)]'
                }`}
              >
                <p className="font-semibold tabular-nums">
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

            {/* US vs UK accent contrast */}
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]">
              <button
                type="button"
                onClick={() => setShowAccentNote((v) => !v)}
                aria-expanded={showAccentNote}
                className="flex min-h-11 w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-[13px] font-semibold text-[var(--ink)]"
              >
                <span>Beda aksen Amerika (US) vs British (UK)</span>
                {showAccentNote ? (
                  <ChevronUp className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
                )}
              </button>
              {showAccentNote ? (
                <div className="grid grid-cols-1 gap-3 border-t border-[var(--border)] px-4 py-3 text-[13px] sm:grid-cols-2">
                  <div
                    className={`rounded-lg border p-3 ${
                      accent === 'en-us'
                        ? 'border-[var(--accent-border)] bg-[var(--surface-elevated)]'
                        : 'border-[var(--border)] bg-transparent'
                    }`}
                  >
                    <p className="font-semibold text-[var(--ink)]">Amerika (US)</p>
                    <p className="mt-1 leading-relaxed text-[var(--ink-muted)]">
                      {currentPhrase.usNote}
                    </p>
                  </div>
                  <div
                    className={`rounded-lg border p-3 ${
                      accent === 'en-gb'
                        ? 'border-[var(--accent-border)] bg-[var(--surface-elevated)]'
                        : 'border-[var(--border)] bg-transparent'
                    }`}
                  >
                    <p className="font-semibold text-[var(--ink)]">British (UK)</p>
                    <p className="mt-1 leading-relaxed text-[var(--ink-muted)]">
                      {currentPhrase.ukNote}
                    </p>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Footer navigation */}
            <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
              <button
                type="button"
                disabled={cardIndex === 0}
                onClick={() => setCardIndex((i) => Math.max(0, i - 1))}
                className="btn-secondary inline-flex min-h-11 items-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold disabled:opacity-40"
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
                className="btn-primary inline-flex min-h-11 items-center gap-1.5 rounded-xl px-5 text-[13px] font-semibold"
              >
                {cardIndex + 1 < lesson.phrases.length ? 'Frasa Berikutnya' : 'Mulai Kuis Arti'}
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
            className="surface-card flex flex-col gap-5 rounded-2xl p-5 sm:p-7"
          >
            <span className="text-[12px] font-semibold text-[var(--ink-muted)] tabular-nums">
              Soal arti {meaningIndex + 1} dari {lesson.meaningQuiz.length}
            </span>

            <div className="space-y-3">
              <p className="text-[13px] text-[var(--ink-muted)]">Pilih arti Indonesia yang paling pas:</p>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-[22px] font-bold text-[var(--ink)] sm:text-[26px]">
                  {currentMeaning.promptEnglish}
                </h2>
                <button
                  type="button"
                  disabled={!ttsSupported}
                  onClick={() => handlePlaySpeech(currentMeaning.promptEnglish, 0.75)}
                  aria-label="Dengarkan kalimat soal"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--accent-border)] disabled:opacity-40"
                >
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              {currentMeaning.options.map((opt, idx) => {
                const picked = selectedOption === idx;
                const isRight = idx === currentMeaning.correctIndex;
                let styleClass =
                  'border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--border-strong)]';
                if (meaningChecked) {
                  if (isRight) {
                    styleClass = 'border-[var(--success)] bg-[var(--success-soft)] text-[var(--ink)]';
                  } else if (picked && !isRight) {
                    styleClass = 'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--ink)]';
                  }
                } else if (picked) {
                  styleClass = 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink)]';
                }

                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={meaningChecked}
                    onClick={() => setSelectedOption(idx)}
                    className={`flex min-h-12 items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-[14px] font-medium ${styleClass}`}
                  >
                    <span>{opt}</span>
                    {meaningChecked && isRight ? (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--success)]" aria-hidden="true" />
                    ) : meaningChecked && picked && !isRight ? (
                      <XCircle className="h-5 w-5 shrink-0 text-[var(--danger)]" aria-hidden="true" />
                    ) : null}
                  </button>
                );
              })}
            </div>

            {meaningChecked ? (
              <p className="rounded-xl bg-[var(--surface)] px-4 py-3 text-[13px] leading-relaxed text-[var(--ink-muted)]">
                {currentMeaning.explanation}
              </p>
            ) : null}

            <div className="flex justify-end border-t border-[var(--border)] pt-4">
              {meaningChecked ? (
                <button
                  type="button"
                  onClick={handleNextMeaning}
                  className="btn-primary inline-flex min-h-11 items-center gap-1.5 rounded-xl px-5 text-[13px] font-semibold"
                >
                  {meaningIndex + 1 < lesson.meaningQuiz.length
                    ? 'Soal Berikutnya'
                    : 'Lanjut Susun Kata'}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={selectedOption === null}
                  onClick={handleCheckMeaning}
                  className="btn-primary min-h-11 rounded-xl px-5 text-[13px] font-semibold disabled:opacity-45"
                >
                  Periksa Jawaban
                </button>
              )}
            </div>
          </motion.section>
        ) : phase === 'order' ? (
          <motion.section
            key={`order-${currentOrder.id}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0, transition: VIEW_ENTER }}
            exit={{ opacity: 0, y: -6, transition: VIEW_EXIT }}
            className="surface-card flex flex-col gap-5 rounded-2xl p-5 sm:p-7"
          >
            <span className="text-[12px] font-semibold text-[var(--ink-muted)] tabular-nums">
              Susun kalimat {orderIndex + 1} dari {lesson.orderQuiz.length}
            </span>

            <div className="space-y-1.5">
              <p className="text-[13px] text-[var(--ink-muted)]">
                Susun kata Inggris untuk arti ini:
              </p>
              <h2 className="text-[22px] font-bold text-[var(--ink)]">
                “{currentOrder.promptIndonesian}”
              </h2>
              <p className="text-[12px] text-[var(--ink-muted)]">{currentOrder.hint}</p>
            </div>

            {/* Selected answer line */}
            <div
              className={`flex min-h-16 flex-wrap items-center gap-2 rounded-xl border-2 border-dashed p-3 ${
                orderChecked === 'correct'
                  ? 'border-[var(--success)] bg-[var(--success-soft)]'
                  : orderChecked === 'wrong'
                    ? 'border-[var(--danger)] bg-[var(--danger-soft)]'
                    : 'border-[var(--border-strong)] bg-[var(--surface)]'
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
                    className="min-h-10 rounded-lg border border-[var(--accent-border)] bg-[var(--surface-elevated)] px-3 text-[14px] font-semibold text-[var(--ink)]"
                  >
                    {orderPool[poolIdx]}
                  </button>
                ))
              )}
            </div>

            {/* Token bank */}
            <div className="flex flex-wrap gap-2">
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
                    className={`min-h-11 rounded-xl border px-3.5 text-[14px] font-medium ${
                      used
                        ? 'border-transparent bg-[var(--surface-muted)] text-transparent'
                        : 'border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:border-[var(--accent-border)]'
                    }`}
                  >
                    {tok}
                  </button>
                );
              })}
            </div>

            {orderChecked === 'wrong' ? (
              <p className="text-[13px] font-medium text-[var(--danger)]">
                Urutannya belum pas. Ketuk kata di kotak atas untuk menggeser lalu coba lagi.
              </p>
            ) : orderChecked === 'correct' ? (
              <motion.p
                animate={SUCCESS_PULSE_ANIMATE}
                className="text-[13px] font-semibold text-[var(--success)]"
              >
                Tepat! Kalimat: “{currentOrder.correctTokens.join(' ')}”.
              </motion.p>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
              <button
                type="button"
                onClick={() => {
                  setPickedIndices([]);
                  setOrderChecked('idle');
                }}
                className="btn-secondary inline-flex min-h-11 items-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Ulang Susunan
              </button>

              {orderChecked === 'correct' ? (
                <button
                  type="button"
                  onClick={handleNextOrder}
                  className="btn-primary inline-flex min-h-11 items-center gap-1.5 rounded-xl px-5 text-[13px] font-semibold"
                >
                  {orderIndex + 1 < lesson.orderQuiz.length
                    ? 'Susunan Berikutnya'
                    : 'Selesaikan Pelajaran'}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={pickedIndices.length === 0}
                  onClick={handleCheckOrder}
                  className="btn-primary min-h-11 rounded-xl px-5 text-[13px] font-semibold disabled:opacity-45"
                >
                  Periksa Susunan
                </button>
              )}
            </div>
          </motion.section>
        ) : (
          <motion.section
            key="lesson-done"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1, transition: { duration: 0.28, ease: EASE_OUT } }}
            exit={{ opacity: 0, transition: { duration: 0.16, ease: EASE_IN } }}
            className="surface-card flex flex-col items-center gap-5 rounded-2xl p-7 text-center sm:p-10"
          >
            <Mascot character={mascotId} state="happy" size={104} />
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--success-soft)] px-3 py-1 text-[12px] font-semibold text-[var(--success)]">
                <Award className="h-4 w-4" aria-hidden="true" />+{lesson.xpReward} XP ditambahkan
              </span>
              <h2 className="text-[26px] font-bold text-[var(--ink)]">
                Pelajaran selesai
              </h2>
              <p className="mx-auto max-w-[40ch] text-[14px] leading-relaxed text-[var(--ink-muted)] tabular-nums">
                Skor latihanmu {finalScorePercent}%. Progres dan streak harian tersimpan otomatis
                di perangkat ini.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {nextLesson ? (
                <Link
                  href={`/learn/${nextLesson.id}`}
                  className="btn-primary inline-flex min-h-12 items-center gap-2 rounded-xl px-5 text-[14px] font-semibold"
                >
                  Lanjut ke Berikutnya
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              ) : (
                <Link
                  href="/practice"
                  className="btn-primary inline-flex min-h-12 items-center gap-2 rounded-xl px-5 text-[14px] font-semibold"
                >
                  Latihan Kalimat Bebas
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              )}

              <button
                type="button"
                onClick={handleRestartLesson}
                className="btn-secondary inline-flex min-h-12 items-center gap-2 rounded-xl px-5 text-[14px] font-semibold"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Ulangi Pelajaran
              </button>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
