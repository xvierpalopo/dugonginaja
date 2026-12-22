'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { sayLine, type MascotExpression } from '@dugongin/mascot';
import { X } from 'lucide-react';
import { CompanionMascot } from '@/components/CompanionMascot';
import { FlowImage, flowSrc } from '@/components/FlowImage';
import { BoltIcon, FlameIcon, ReviewIcon, TargetIcon } from '@/components/icons';
import { LessonFooter, type Verdict } from '@/components/lesson/LessonFooter';
import { rankMessage } from '@/components/league/LeagueCard';
import { LeagueMove, type Move } from '@/components/league/LeagueMove';
import { HeartMeter } from '@/components/lesson/HeartMeter';
import { PromptScene, SpokenPrompt } from '@/components/lesson/PromptBubble';
import { SpeakButton } from '@/components/lesson/SpeakButton';
import { WordBank } from '@/components/lesson/WordBank';
import { useLearning } from '@/components/providers/LearningProvider';
import { SongCard } from '@/components/victory/SongCard';
import { VictoryStage } from '@/components/victory/VictoryStage';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { courseName, getCourse, isCourseOpen, phraseLangFor, speechLocaleFor } from '@/data/courses/registry';
import { getLessonById, phraseForAccent, soundOf, wordsOf } from '@/data/curriculum';
import { announceNavigation } from '@/hooks/usePendingPath';
import { useNow } from '@/hooks/useNow';
import { usePromiseClaim } from '@/hooks/usePromiseClaim';
import { useSpeakingCheck } from '@/hooks/useSpeakingCheck';
import { useVoiceMissing } from '@/hooks/useVoice';
import {
  LESSON_STORAGE_KEY,
  accuracyOf,
  advance,
  buildSteps,
  dropSpeaking,
  packLesson,
  progressOf,
  skipIntros,
  speakStep,
  startRun,
  unpackLesson,
  type LessonStep,
} from '@/lib/lesson-steps';
import { pauseSpeaking, useCannotSpeak } from '@/lib/cannot-speak';
import { celebrationStore } from '@/lib/celebration';
import { t, tr, uiLocale } from '@/lib/i18n';
import { LEAGUES, placeOf, settleLeague, type LessonGain } from '@/lib/league';
import { POPOVER_ENTER, POPOVER_EXIT } from '@/lib/motion';
import { gainFor } from '@/lib/progress';
import { SLOW, speakText, stopSpeech, type SpeechSpeed } from '@/lib/speech';
import { isComboMoment, soundEngine } from '@/lib/sound-engine';
import { openPromise } from '@/lib/streak-screen';
import { victoryMusic } from '@/lib/victory-music';
import type { LessonItem, LessonPhrase } from '@/lib/types';

/** Enough of the sentence came through to call it right. */
const SPOKEN_WELL = 60;
/** Right answers in a row before the mascot pumps its fist instead of hopping. */
const STREAK_AT = 3;
/** A second tap this soon was meant for the button that just changed, not for the new one. */
const TAP_GUARD_MS = 380;
const DONE_GUARD_MS = 900;
const ZONE_ORDER = { demotion: 0, safe: 1, promotion: 2 } as const;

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

function ExitConfirmModal({
  open,
  onCancel,
  onLeave,
}: {
  open: boolean;
  onCancel: () => void;
  onLeave: () => void;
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
            aria-label={t('lesson.leaveCancelAria')}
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
                {t('lesson.leaveTitle')}
              </h2>
              <p className="text-[14px] leading-relaxed text-[var(--ink-muted)]">
                {t('lesson.leaveNote')}
              </p>
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={onCancel}
                className="tactile-primary min-h-12 w-full rounded-2xl text-[14px] font-bold tracking-[0.03em] uppercase"
              >
                {t('lesson.stay')}
              </button>
              <Link
                href="/learn"
                replace
                onClick={onLeave}
                className="tactile-danger inline-flex min-h-12 w-full items-center justify-center rounded-2xl text-[14px] font-bold tracking-[0.03em] uppercase"
              >
                {t('lesson.leave')}
              </Link>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

/** Lesson finished: the companion dances, and what was earned stands right under it. */
function LessonDone({ gain, accuracy, streak, move }: { gain: LessonGain | null; accuracy: number; streak: number; move: Move | null }) {
  const { mascotId, progress } = useLearning();
  const now = useNow();
  const promise = progress.commitment.current;
  const covered = useSyncExternalStore(celebrationStore.subscribe, celebrationStore.get, () => null) !== null;

  const extras = ([['lesson.bonusAccuracy', gain?.accuracy], ['lesson.bonusRow', gain?.combo], ['lesson.bonusStreak', gain?.streak]] as const).filter(([, xp]) => xp);
  const results = [
    { label: t('lesson.totalXp'), value: `+${gain?.total ?? 0}`, icon: BoltIcon, tone: 'var(--xp)' },
    { label: t('lesson.accuracy'), value: `${accuracy}%`, icon: TargetIcon, tone: 'var(--success)' },
    { label: t('nav.streakShort'), value: String(streak), icon: FlameIcon, tone: 'var(--streak)' },
  ];

  return (
    <section data-testid="lesson-done" className="flex w-full max-w-[460px] flex-col items-center gap-3 text-center lg:max-w-[880px] lg:flex-row lg:justify-center lg:gap-12">
      <div className="relative shrink-0">
        {/* Under a celebration there is one dancer, not two. */}
        {covered ? null : <VictoryStage character={mascotId} moment={move?.zoneUp ? 'rank_up_or_safe' : 'lesson_complete'} />}
        <FlowImage name="piala" height={58} className="stat-pop absolute right-0 bottom-3" />
      </div>
      <div className="flex w-full flex-col items-center gap-3 lg:max-w-[440px]">
      <h1 className="text-[28px] leading-none font-bold text-[var(--xp)] sm:text-[32px]">{t('lesson.done')}</h1>
      <dl className="grid w-full grid-cols-3 gap-2 sm:gap-3">
        {results.map(({ label, value, icon: Icon, tone }) => (
          <div key={label} className="flex min-w-0 flex-col rounded-2xl border-2" style={{ borderColor: tone, backgroundColor: tone }}>
            <dt className="py-1 text-[13px] leading-4 font-bold text-[var(--bg)]">{label}</dt>
            <dd
              className="flex h-[58px] items-center justify-center gap-1 rounded-[14px] bg-[var(--bg)] text-[25px] font-extrabold tracking-tight tabular-nums"
              style={{ color: tone }}
            >
              <Icon className="h-6 w-6 shrink-0" />
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <SongCard character={mascotId} />
      {extras.length > 0 ? (
        <p data-testid="xp-extras" className="text-[14px] leading-tight text-[var(--ink-muted)] tabular-nums">
          {t('lesson.bonus', { list: extras.map(([key, xp]) => t(key, { xp: xp ?? 0 })).join(', ') })}
        </p>
      ) : null}
      {move ? <LeagueMove move={move} note={promise?.status === 'active' ? t('lesson.promiseDay', { kept: promise.kept, days: promise.days, note: rankMessage(progress.league, now) }) : rankMessage(progress.league, now)} /> : null}
      </div>
    </section>
  );
}

/** The page only knows the id: the texts follow the language of the app. */
export function LessonPlayerView({ lessonId }: { lessonId: string }) {
  const router = useRouter();
  const { hydrated } = useLearning();
  const { lesson } = getLessonById(lessonId)!;
  const open = isCourseOpen(lesson.courseId, uiLocale());
  useEffect(() => {
    if (hydrated && !open) router.replace('/learn');
  }, [hydrated, open, router]);
  return hydrated && !open ? null : <LessonPlayer lesson={lesson} />;
}

function LessonPlayer({ lesson }: { lesson: LessonItem }) {
  const router = useRouter();
  const { hydrated, accent, prefs, setCourseId, mascotId, progress, completeLesson, logAnswer, recordMistake, loseHeart } =
    useLearning();
  const course = getCourse(lesson.courseId);
  const locale = speechLocaleFor(phraseLangFor(course.id, accent));
  const voiceMissing = useVoiceMissing(locale);

  const [run, setRun] = useState(() => startRun(buildSteps(lesson)));
  /** Counts screens, so a question that comes back is a new screen. */
  const [screen, setScreen] = useState(0);
  const [exitOpen, setExitOpen] = useState(false);
  const [verdict, setVerdict] = useState<Verdict>(null);
  const [skipped, setSkipped] = useState(false);
  const [inARow, setInARow] = useState(0);
  const [bestRow, setBestRow] = useState(0);
  const [reward, setReward] = useState<{ gain: LessonGain; move: Move | null } | null>(null);
  const [option, setOption] = useState<number | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [mood, setMood] = useState<MascotExpression>('idle');
  const [speed, setSpeed] = useState<SpeechSpeed | null>(null);
  const savedRef = useRef(false);
  const shownRef = useRef(-1);
  /** When the button last changed its meaning. */
  const changedAt = useRef(-Infinity);
  const [resumed, setResumed] = useState(false);

  const { check: mic, state: micState } = useSpeakingCheck((percent) => {
    const well = percent >= SPOKEN_WELL;
    // Repeating a new sentence is practice, not a question.
    if (well && step?.kind === 'speak') judge(true);
    else setMood(well ? 'happy' : 'retry');
  });

  const claimPromise = usePromiseClaim();
  const step = run.queue[0] as LessonStep | undefined;
  const done = !step;
  const accuracy = accuracyOf(run);

  // The speaking question joins wherever the learner wants it; SpeakButton finds out what the browser can do.
  const { listening, showReading, showMeaning } = prefs;
  const paused = useCannotSpeak();
  /** Said so in this lesson, which then stays without the microphone even when the pause is over. */
  const [quiet, setQuiet] = useState(false);
  const speaking = prefs.speaking && !paused && !quiet;
  const pace: SpeechSpeed = prefs.slowVoice ? SLOW : 1;
  useEffect(() => {
    if (!hydrated || !resumed || !speaking) return;
    setRun((prev) =>
      prev.queue.length === 0 || prev.queue.some((s) => s.kind === 'speak')
        ? prev
        : { ...prev, queue: [...prev.queue, speakStep(lesson)], total: prev.total + 1 }
    );
  }, [lesson, hydrated, resumed, speaking]);
  useEffect(
    () => () => {
      stopSpeech();
      victoryMusic.stop();
    },
    [lesson]
  );

  // A reload in the middle of a lesson goes on with the same question.
  useEffect(() => {
    if (!hydrated || resumed) return;
    try {
      const saved = unpackLesson(window.sessionStorage.getItem(LESSON_STORAGE_KEY), lesson);
      if (saved) {
        setRun(speaking ? saved.run : { ...saved.run, queue: saved.run.queue.filter((s) => s.kind !== 'speak') });
        setInARow(saved.inARow);
        setBestRow(saved.bestRow);
      }
    } catch {
      // Blocked storage: the lesson starts from the top.
    }
    setResumed(true);
  }, [hydrated, resumed, lesson, speaking]);
  const forgetRun = () => {
    try {
      window.sessionStorage.removeItem(LESSON_STORAGE_KEY);
    } catch {
      // Nothing was stored.
    }
  };
  useEffect(() => {
    if (!resumed) return;
    try {
      if (done) window.sessionStorage.removeItem(LESSON_STORAGE_KEY);
      else window.sessionStorage.setItem(LESSON_STORAGE_KEY, packLesson(lesson.id, { run, inARow, bestRow }));
    } catch {
      // The lesson works without it.
    }
  }, [resumed, done, lesson.id, run, inARow, bestRow]);

  // The song is cued while the learner is still answering.
  useEffect(() => {
    if (hydrated) victoryMusic.prepare(mascotId);
  }, [hydrated, mascotId]);
  // So are the pictures of the finish screen: the connection may be gone by then.
  const shield = LEAGUES[progress.league.tier].id;
  useEffect(() => {
    if (hydrated) for (const name of ['piala', `liga-${shield}`] as const) new Image().src = flowSrc(name);
  }, [hydrated, shield]);

  // A lesson opened by link belongs to its own language, whatever was active before.
  useEffect(() => {
    if (hydrated && progress.courseId !== lesson.courseId) setCourseId(lesson.courseId);
  }, [hydrated, progress.courseId, lesson.courseId, setCourseId]);

  useEffect(() => {
    if (!done || savedRef.current || progress.courseId !== lesson.courseId) return;
    savedRef.current = true;
    const now = new Date();
    const gain = gainFor(progress, lesson.id, lesson.xpReward, accuracy, bestRow, now);
    const before = settleLeague(progress.league, now);
    const from = placeOf(before, now);
    const to = placeOf({ ...before, xp: before.xp + gain.total }, now);
    setReward({
      gain,
      move: to && {
        tier: before.tier,
        from: from?.rank ?? null,
        to: to.rank,
        zone: to.zone,
        zoneUp: from ? ZONE_ORDER[to.zone] > ZONE_ORDER[from.zone] : to.zone === 'promotion',
      },
    });
    completeLesson(lesson.id, lesson.xpReward, accuracy, bestRow);
  }, [done, accuracy, bestRow, completeLesson, progress, lesson]);

  const speak = useCallback(
    (text: string, rate: SpeechSpeed) => {
      // The microphone would hear the example.
      if (['asking', 'live'].includes(mic.getState().phase)) mic.reset();
      const quiet = () => {
        setSpeed(null);
        setMood((m) => (m === 'speaking' ? 'idle' : m));
      };
      const started = speakText(mascotId, text, locale, rate, {
        onStart: () => {
          setSpeed(rate);
          setMood((m) => (m === 'idle' ? 'speaking' : m));
        },
        onEnd: quiet,
        onError: quiet,
      }, soundOf(course.id, text));
      if (!started) quiet();
    },
    [locale, course.id, mascotId, mic]
  );

  // A new sentence reads itself aloud, once.
  useEffect(() => {
    if (!hydrated || !resumed || voiceMissing || !listening || step?.kind !== 'intro' || shownRef.current === screen) return;
    shownRef.current = screen;
    const { text } = step.phrase;
    const timer = window.setTimeout(() => {
      if (mic.getState().phase === 'idle') speak(text, pace);
    }, 420);
    return () => window.clearTimeout(timer);
  }, [hydrated, resumed, voiceMissing, listening, pace, step, screen, speak, mic]);

  const pool = useMemo(() => {
    if (step?.kind !== 'order') return [];
    const { quiz } = step;
    // A question that comes back gets its tiles in a new order.
    return deterministicShuffle(
      [...quiz.correctTokens, ...(quiz.distractorTokens ?? [])],
      `${lesson.id}-${quiz.id}${step.retry ? '-lagi' : ''}`
    );
  }, [step, lesson.id]);

  const next = (result: 'done' | 'wrong' | 'skipped') => {
    stopSpeech();
    // Still inside the tap, which is what lets the song play.
    if (advance(run, result).queue.length === 0) victoryMusic.play(mascotId);
    mic.reset();
    changedAt.current = performance.now();
    setRun((prev) => advance(prev, result));
    setScreen((n) => n + 1);
    setVerdict(null);
    setSkipped(false);
    setOption(null);
    setPicked([]);
    setSpeed(null);
    setMood('idle');
  };

  const judge = (right: boolean) => {
    if (!step || verdict) return;
    changedAt.current = performance.now();
    setVerdict(right ? 'correct' : 'wrong');
    const streak = right ? inARow + 1 : 0;
    soundEngine.play(!right ? 'wrong' : isComboMoment(streak) ? 'combo' : 'correct', streak);
    setInARow(streak);
    setBestRow((best) => Math.max(best, streak));
    logAnswer(right);
    setMood(right ? (streak >= STREAK_AT ? 'streak' : 'happy') : 'retry');
    if (right || step.retry) return;
    if (step.kind === 'meaning') {
      const { quiz } = step;
      recordMistake({
        kind: 'meaning',
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        prompt: quiz.prompt,
        expectedAnswer: quiz.options[quiz.correctIndex],
        options: quiz.options,
        correctIndex: quiz.correctIndex,
        explanation: quiz.explanation,
      });
    } else if (step.kind === 'order') {
      const { quiz } = step;
      recordMistake({
        kind: 'order',
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        prompt: quiz.prompt,
        expectedAnswer: quiz.correctTokens.join(' '),
        options: pool,
        explanation: quiz.hint,
      });
    }
    loseHeart();
  };

  const check = () => {
    if (step?.kind === 'meaning' && option !== null) judge(option === step.quiz.correctIndex);
    if (step?.kind === 'order' && picked.length > 0) {
      const built = picked.map((i) => pool[i]).join(' ').toLowerCase();
      judge(built === step.quiz.correctTokens.join(' ').toLowerCase());
    }
  };

  const skip = () => {
    if (!step || verdict) return;
    changedAt.current = performance.now();
    if (step.kind === 'intro') {
      stopSpeech();
      setRun(skipIntros);
      setScreen((n) => n + 1);
      setMood('idle');
    } else if (step.kind === 'speak') next('done');
    else {
      // Show the answer first; the question comes back once at the end.
      setSkipped(true);
      setVerdict('wrong');
      setMood('encourage');
    }
  };

  /** No heart, no mistake: the speaking questions leave, the rest goes on. */
  const cannotSpeak = () => {
    pauseSpeaking();
    setQuiet(true);
    if (step?.kind === 'speak') next('done');
    else mic.reset();
    setRun(dropSpeaking);
  };

  const restart = () => {
    victoryMusic.stop();
    victoryMusic.prepare(mascotId);
    savedRef.current = false;
    shownRef.current = -1;
    setInARow(0);
    setBestRow(0);
    setReward(null);
    setRun({
      ...startRun([...buildSteps(lesson), ...(speaking ? [speakStep(lesson)] : [])]),
    });
    setScreen((n) => n + 1);
  };

  const primary = done
    ? {
        label: t('common.next'),
        onClick: () => {
          const leave = () => {
            announceNavigation('/learn');
            // Not on top of the lesson: Back would open it again from the start.
            router.replace('/learn');
          };
          if (claimPromise(leave)) return;
          leave();
          // Offered once, after the first finished lesson.
          if (!progress.commitment.offered && !progress.commitment.current) openPromise();
        },
      }
    : verdict
      ? { label: t('common.next'), onClick: () => next(verdict === 'correct' ? 'done' : skipped ? 'skipped' : 'wrong') }
      : step.kind === 'intro'
        ? { label: t('common.next'), onClick: () => next('done') }
        : step.kind === 'speak'
          ? { label: t('common.next'), onClick: () => next('done'), disabled: micState.phase !== 'done' && !['denied', 'missing', 'failed'].includes(micState.issue ?? '') }
          : { label: t('lesson.check'), onClick: check, disabled: step.kind === 'meaning' ? option === null : picked.length === 0, quiet: true };

  const { onClick: press } = primary;
  primary.onClick = () => {
    if (performance.now() - changedAt.current >= (done ? DONE_GUARD_MS : TAP_GUARD_MS)) press();
  };
  const pressLeft = () => {
    if (performance.now() - changedAt.current >= (done ? DONE_GUARD_MS : TAP_GUARD_MS)) (done ? restart : skip)();
  };

  // 1–4 pick an option, Enter is the big button, Backspace takes back a tile, Esc asks before leaving.
  const keysRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keysRef.current = (e) => {
    if (e.isComposing || e.repeat) return;
    if (e.key === 'Escape') {
      if (done) return;
      e.preventDefault();
      setExitOpen((open) => !open);
      return;
    }
    if (exitOpen || !(e.target instanceof Element) || e.target.matches('input, textarea, select')) return;
    if (step?.kind === 'meaning' && !verdict && /^[1-4]$/.test(e.key) && Number(e.key) <= step.quiz.options.length) {
      e.preventDefault();
      setOption(Number(e.key) - 1);
    } else if (e.key === 'Backspace' && step?.kind === 'order' && !verdict && picked.length > 0) {
      e.preventDefault();
      setPicked((prev) => prev.slice(0, -1));
    } else if (e.key === 'Enter') {
      // A focused button answers Enter by itself, except the tiles and options that were just pressed.
      if (e.target.closest('button, a') && !e.target.closest('[data-answer]')) return;
      e.preventDefault();
      if (!primary.disabled) primary.onClick();
    }
  };
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => keysRef.current(e);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const mascot = <CompanionMascot character={mascotId} state={micState.phase === 'live' ? 'listening' : mood} size={112} sizeLg={160} quirks={false} voice hush={['asking', 'live'].includes(micState.phase)} />;
  const canSpeak = !voiceMissing;

  const spoken = (phrase: { text: string; words?: string[] }, { reading, meaning }: { reading?: string; meaning?: string }) => (
    <SpokenPrompt
      words={wordsOf(phrase)}
      course={course}
      speed={speed}
      pace={pace}
      canSpeak={canSpeak}
      matched={micState.live?.matched}
      onSpeak={(rate) => speak(phrase.text, rate)}
      onWord={canSpeak ? (word) => speak(word, pace) : undefined}
      reading={showReading && reading !== phrase.text ? reading : undefined}
      meaning={meaning}
    />
  );

  const titleOf = (current: LessonStep) =>
    current.kind === 'intro'
      ? t(speaking ? (listening ? 'lesson.listenRepeat' : 'lesson.readRepeat') : listening ? 'lesson.justListen' : 'lesson.justRead')
      : current.kind === 'speak'
        ? t('lesson.say')
        : current.kind === 'meaning'
          ? t(current.quiz.ask === 'reading' ? 'lesson.howRead' : 'lesson.meaning')
          : t('lesson.order');

  /** The same microphone wherever a sentence is to be said. */
  const microphone = (phrase: LessonPhrase) => (
    <div className="mt-6 sm:mt-8">
      <SpeakButton
        check={mic}
        state={micState}
        text={phrase.text}
        words={wordsOf(phrase)}
        locale={locale}
        disabled={verdict !== null}
        onExample={canSpeak ? () => speak(phrase.text, pace) : undefined}
        onCannotSpeak={verdict === null ? cannotSpeak : undefined}
      />
    </div>
  );

  const renderStep = (current: LessonStep) => {
    if (current.kind === 'intro') {
      const { reading } = phraseForAccent(current.phrase, accent);
      return (
        <>
          <PromptScene mascot={mascot} wide={mascotId === 'dugong'}>{spoken(current.phrase, { reading, meaning: showMeaning ? current.phrase.meaning : undefined })}</PromptScene>
          {speaking ? microphone(current.phrase) : null}
        </>
      );
    }

    if (current.kind === 'speak') {
      const { reading } = phraseForAccent(current.phrase, accent);
      return (
        <>
          <PromptScene mascot={mascot} wide={mascotId === 'dugong'}>{spoken(current.phrase, { reading })}</PromptScene>
          {microphone(current.phrase)}
        </>
      );
    }

    if (current.kind === 'meaning') {
      const { quiz, phrase } = current;
      // Not where the reading is what is asked for.
      const reading = phrase && quiz.ask === 'meaning' ? phraseForAccent(phrase, accent).reading : undefined;
      return (
        <>
          <PromptScene mascot={mascot} wide={mascotId === 'dugong'}>{spoken(phrase ?? { text: quiz.prompt }, { reading })}</PromptScene>
          <div data-answer role="radiogroup" aria-label={titleOf(current)} className="mt-7 flex flex-col gap-2.5">
            {quiz.options.map((text, index) => {
              const right = index === quiz.correctIndex;
              const state = verdict
                ? right
                  ? 'correct'
                  : option === index
                    ? 'wrong'
                    : 'default'
                : option === index
                  ? 'selected'
                  : 'default';
              return (
                <button
                  key={text}
                  type="button"
                  role="radio"
                  aria-checked={option === index}
                  disabled={verdict !== null}
                  data-state={state}
                  data-quiz-option={index + 1}
                  onClick={() => setOption(index)}
                  className="tactile-option flex min-h-14 items-center gap-4 rounded-xl px-4 py-2.5 text-left text-[17px] leading-snug sm:text-[18px]"
                >
                  <span
                    aria-hidden="true"
                    className="option-key hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 text-[15px] font-bold sm:inline-flex"
                  >
                    {index + 1}
                  </span>
                  {text}
                </button>
              );
            })}
          </div>
        </>
      );
    }

    return (
      <>
        <PromptScene mascot={mascot} wide={mascotId === 'dugong'}>
          <p className="text-[18px] leading-8 text-[var(--ink)] sm:text-[20px]">{current.quiz.prompt}</p>
        </PromptScene>
        <div className="mt-6">
          <WordBank
            quiz={current.quiz}
            course={course}
            pool={pool}
            picked={picked}
            locked={verdict !== null}
            onPick={(index) => setPicked((prev) => (prev.includes(index) ? prev : [...prev, index]))}
            onReturn={(index) => setPicked((prev) => prev.filter((i) => i !== index))}
          />
        </div>
      </>
    );
  };

  /** The right answer, under a wrong or skipped question. */
  const solution =
    step?.kind === 'meaning'
      ? step.quiz.options[step.quiz.correctIndex]
      : step?.kind === 'order'
        ? step.quiz.correctTokens.join(course.tokenJoiner)
        : null;
  const answerInCourse = step?.kind === 'order';

  return (
    <div className="flex h-dvh flex-col">
      {done ? null : (
        <header className="shrink-0 pt-[env(safe-area-inset-top,0px)]">
          <div className="mx-auto flex w-full max-w-[1080px] items-center gap-2 px-3 pt-3 sm:gap-3 sm:px-10 lg:pt-9">
            <button
              type="button"
              onClick={() => setExitOpen(true)}
              aria-label={t('lesson.exitAria')}
              className="-ml-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink)] sm:-ml-3"
            >
              <X className="h-6 w-6" aria-hidden="true" />
            </button>
            <ProgressBar
              value={progressOf(run) * 100}
              label={t('lesson.progress')}
              heightClass="h-4"
              trackClass="bg-[var(--line)]"
              fillClass="bg-[var(--success)]"
              minVisibleRatio={0.04}
            />
            <HeartMeter hearts={progress.hearts} />
          </div>
        </header>
      )}

      <div className="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain" data-testid="lesson-canvas">
        <div className={`mx-auto flex min-h-full w-full justify-center px-4 sm:items-center ${done ? 'max-w-[912px] items-center py-4' : 'max-w-[632px] items-start py-6 sm:py-8'}`}>
          {done ? (
            <LessonDone gain={reward?.gain ?? null} accuracy={accuracy} streak={progress.streakDays} move={reward?.move ?? null} />
          ) : (
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.section
                key={screen}
                data-testid="lesson-step"
                data-kind={step.kind}
                initial={{ x: 100, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: -100, opacity: 0 }}
                transition={{ duration: 0.4, ease: 'easeOut' }}
                className="w-full"
              >
                {step.retry ? (
                  <p className="mb-1.5 flex items-center gap-2 text-[14px] font-bold text-[var(--streak)]">
                    <ReviewIcon className="h-6 w-6" />
                    {t('lesson.wasWrong')}
                  </p>
                ) : null}
                <h1 className="mb-4 text-[24px] leading-tight font-bold text-[var(--ink)] sm:mb-5 sm:text-[32px]">{titleOf(step)}</h1>
                {renderStep(step)}
                {voiceMissing && step.kind === 'intro' ? (
                  <p role="status" data-testid="voice-missing" className="mt-5 text-[14px] text-[var(--ink-muted)]">
                    {t('lesson.voiceMissing', { language: courseName(course.id) })}
                  </p>
                ) : null}
              </motion.section>
            </AnimatePresence>
          )}
        </div>
      </div>

      <LessonFooter
        narrow={done}
        verdict={verdict}
        title={skipped ? t('lesson.answerShown') : tr(sayLine(mascotId, verdict === 'wrong' ? 'wrong' : inARow >= STREAK_AT ? 'streak' : 'correct', screen))}
        detail={
          verdict === 'wrong' && solution ? (
            <p>
              {skipped ? null : <span>{t('lesson.answerIs')} </span>}
              <bdi lang={answerInCourse ? course.id : undefined} dir={answerInCourse ? course.dir : undefined} className="font-bold">
                {solution}
              </bdi>
            </p>
          ) : null
        }
        left={
          <button
            type="button"
            data-testid="lesson-skip"
            data-sound={done ? undefined : 'skip'}
            onClick={pressLeft}
            className={`tactile-secondary h-12.5 shrink-0 rounded-2xl px-5 text-[16px] font-bold tracking-[0.05em] text-[var(--ink-muted)]! uppercase ${done ? '' : 'sm:min-w-[150px]'}`}
          >
            {t(done ? 'lesson.again' : 'lesson.skip')}
          </button>
        }
        primary={primary}
      />

      <ExitConfirmModal open={exitOpen} onCancel={() => setExitOpen(false)} onLeave={forgetRun} />
    </div>
  );
}
