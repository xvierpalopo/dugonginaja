'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { parsePracticeLink } from '@dugongin/bridge';
import type { MascotExpression } from '@dugongin/mascot';
import { ExternalLink, Loader2, Trash2, X } from 'lucide-react';
import { CompanionMascot } from '@/components/CompanionMascot';
import { TappableSentence } from '@/components/lesson/PromptBubble';
import { SpeakButton } from '@/components/lesson/SpeakButton';
import { TileText } from '@/components/TileText';
import {
  BookmarkIcon,
  CheckIcon,
  CrossIcon,
  NoteIcon,
  ReviewIcon,
  SavedIcon,
  SpeakerIcon,
  TurtleIcon,
} from '@/components/icons';
import { useLearning } from '@/components/providers/LearningProvider';
import { courseIdOf, courseName, getCourse, phraseLangFor, speechLocaleFor } from '@/data/courses/registry';
import { SAMPLE_PROMPTS } from '@/data/sample-prompts';
import { getLessonById, getLessons, localizeMistake, phraseForAccent, soundOf, wordsOf } from '@/data/curriculum';
import { courseOfWord, songsFor } from '@/data/song-lessons';
import { usePhoneticPreview } from '@/hooks/usePhoneticPreview';
import { useSpeakingCheck } from '@/hooks/useSpeakingCheck';
import { useVoiceMissing } from '@/hooks/useVoice';
import { buildDugongKaraokeHref } from '@/lib/bridge-config';
import { dueCards, nextDue } from '@/lib/review';
import { readingIn } from '@/lib/reading-script';
import { EASE_OUT, POPOVER_ENTER, POPOVER_EXIT, SUCCESS_PULSE_ANIMATE } from '@/lib/motion';
import { SLOW, speakText, stopSpeech, type SpeechSpeed } from '@/lib/speech';
import type { CourseMeta, MistakeItem, PhraseLang } from '@/lib/types';
import { intlLocale, t, uiLocale } from '@/lib/i18n';


/** Rebuild a sentence that went wrong, from the same tiles as in the lesson. */
function OrderReview({
  mistake,
  course,
  picked,
  onChange,
}: {
  mistake: MistakeItem;
  course: CourseMeta;
  picked: number[];
  onChange: (next: number[]) => void;
}) {
  const tokens = mistake.options ?? [];
  const readings = getLessonById(mistake.lessonId)?.lesson.orderQuiz[0]?.tokenReadings;
  return (
    <div lang={course.id} dir={course.dir} className="flex flex-col gap-3">
      <div className="flex min-h-15 flex-wrap items-center gap-2 rounded-2xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] p-2.5">
        {picked.map((tokenIdx, pos) => (
          <button
            key={tokenIdx}
            type="button"
            onClick={() => onChange(picked.filter((_, i) => i !== pos))}
            className="tactile-tile min-h-11 rounded-xl px-3.5 py-1 text-[15px] font-bold"
          >
            <TileText token={tokens[tokenIdx]} reading={readings?.[tokens[tokenIdx]]} />
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {tokens.map((token, idx) => (
          <button
            key={idx}
            type="button"
            disabled={picked.includes(idx)}
            onClick={() => onChange([...picked, idx])}
            className={`min-h-11 rounded-xl px-3.5 py-1 text-[15px] font-bold ${
              picked.includes(idx) ? 'tactile-tile-slot' : 'tactile-tile'
            }`}
          >
            <TileText token={token} reading={readings?.[token]} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** Words from songs, on the day they are due. */
function WordReview() {
  const { course, reviewDeck } = useLearning();
  const deck = reviewDeck.filter(({ wordId }) => courseOfWord(wordId) === course.id);
  const due = dueCards(deck).length;
  const next = nextDue(deck);
  const [song] = songsFor(course.id);
  const note = due > 0
    ? t('review.due', { n: due })
    : next
      ? t('review.later', { date: new Intl.DateTimeFormat(intlLocale(), { day: 'numeric', month: 'long' }).format(new Date(`${next}T00:00:00`)) })
      : t('review.empty');
  return (
    <section aria-labelledby="word-review-heading" data-testid="word-review" data-due={due} className="flex flex-wrap items-center gap-4 rounded-3xl border-2 border-[var(--line)] p-5">
      <ReviewIcon className="h-12 w-12 shrink-0" />
      <div className="min-w-0 flex-1 basis-40">
        <h2 id="word-review-heading" className="text-[18px] leading-snug font-bold text-[var(--ink)]">{t('review.title')}</h2>
        <p className="mt-0.5 text-[15px] leading-snug text-[var(--ink-muted)]">{note}</p>
      </div>
      <Link
        href={due > 0 ? '/ulangan' : `/lagu/${song.id}`}
        className={`${due > 0 ? 'tactile-primary' : 'tactile-secondary'} inline-flex min-h-12 items-center justify-center rounded-2xl px-5 text-[15px] font-bold`}
      >
        {t(due > 0 ? 'review.start' : 'songs.title')}
      </Link>
    </section>
  );
}

export function PracticeView() {
  const searchParams = useSearchParams();
  const {
    hydrated,
    course,
    setCourseId,
    accent,
    mascotId,
    progress,
    savePhrase,
    deletePhrase,
    resolveMistake,
    dismissMistake,
    logPracticeSentence,
  } = useLearning();

  const incomingBridge = useMemo(
    () => parsePracticeLink(new URLSearchParams(searchParams.toString())),
    [searchParams]
  );

  const [draftText, setDraftText] = useState(SAMPLE_PROMPTS[0]);
  // Empty until the learner asks for a reading, so opening this page downloads nothing extra.
  const [practiceText, setPracticeText] = useState('');
  const bridgeLang: PhraseLang = incomingBridge?.sourceLang ?? accent;
  const bridgeCourse = getCourse(courseIdOf(bridgeLang));
  // Only English is read again here. Other languages keep the reading DugonginAja sent.
  const bridgeInEnglish = bridgeCourse.id === 'en';
  // It arrives in Indonesian spelling.
  const bridgeReading = incomingBridge?.reading ? readingIn(uiLocale(), bridgeCourse.id, incomingBridge.reading) : undefined;
  const phraseLang = phraseLangFor(course.id, accent);
  const voiceMissing = useVoiceMissing(speechLocaleFor(phraseLang));
  // Typed or sent texts have no recording.
  const freeVoiceMissing = useVoiceMissing(speechLocaleFor(phraseLang), true);
  const bridgeVoiceMissing = useVoiceMissing(speechLocaleFor(bridgeLang), true);
  const [mascotState, setMascotState] = useState<MascotExpression>('listening');
  const [justSavedKey, setJustSavedKey] = useState<string | null>(null);
  const mascotTimerRef = useRef<number | null>(null);

  const setTransientMascot = (next: MascotExpression, settleAfterMs?: number) => {
    if (mascotTimerRef.current !== null) {
      window.clearTimeout(mascotTimerRef.current);
      mascotTimerRef.current = null;
    }
    setMascotState(next);
    if (settleAfterMs && typeof window !== 'undefined') {
      const reduced =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!reduced) {
        mascotTimerRef.current = window.setTimeout(() => {
          setMascotState('idle');
          mascotTimerRef.current = null;
        }, settleAfterMs);
      }
    }
  };

  // Listen & Shadow inline drill state
  const [shadowOpen, setShadowOpen] = useState(false);
  const [shadowIdx, setShadowIdx] = useState(0);
  const { check: mic, state: micState } = useSpeakingCheck((percent) => {
    setTransientMascot(percent >= 70 ? 'happy' : 'encourage', percent >= 70 ? 2800 : undefined);
    logPracticeSentence();
  });
  /** The word from DugonginAja has a microphone of its own. */
  const { check: bridgeMic, state: bridgeMicState } = useSpeakingCheck((percent) => {
    setTransientMascot(percent >= 70 ? 'happy' : 'encourage', percent >= 70 ? 2800 : undefined);
    logPracticeSentence();
  });
  useEffect(() => bridgeMic.reset(), [bridgeMic, incomingBridge]);
  // Closing the panel lets the microphone go.
  useEffect(() => {
    if (!shadowOpen) mic.reset();
  }, [shadowOpen, mic]);

  // Collections interactive panels
  const [showSavedList, setShowSavedList] = useState(true);
  const [showMistakes, setShowMistakes] = useState(false);
  const [mistakeDraftChoice, setMistakeDraftChoice] = useState<Record<string, number>>({});
  const [mistakeOrderDraft, setMistakeOrderDraft] = useState<Record<string, string>>({});
  const [mistakeTiles, setMistakeTiles] = useState<Record<string, number[]>>({});
  const [mistakeFeedback, setMistakeFeedback] = useState<Record<string, 'correct' | 'wrong'>>({});

  useEffect(() => {
    return () => {
      stopSpeech();
      if (mascotTimerRef.current !== null) window.clearTimeout(mascotTimerRef.current);
    };
  }, []);

  // A word from DugonginAja opens the course of its own language.
  useEffect(() => {
    if (hydrated && incomingBridge) setCourseId(courseIdOf(incomingBridge.sourceLang));
  }, [hydrated, incomingBridge, setCourseId]);

  const shadowPool = useMemo(() => getLessons(course.id).flatMap((lesson) => lesson.phrases), [course.id]);
  useEffect(() => {
    setShadowIdx(0);
    mic.reset();
  }, [course.id, mic]);
  const currentShadow = shadowPool[shadowIdx % shadowPool.length];
  const shadowReading = phraseForAccent(currentShadow, accent).reading;
  const bridgePhonetic = usePhoneticPreview(
    bridgeInEnglish ? (incomingBridge?.word ?? '') : '',
    bridgeLang === 'en-gb' ? 'en-gb' : 'en-us',
    80
  );
  const freePhonetic = usePhoneticPreview(practiceText, accent, 140);

  const savedKeys = useMemo(() => {
    return new Set(progress.savedPhrases.map((p) => `${p.sourceLang}:${p.text.toLowerCase()}`));
  }, [progress.savedPhrases]);

  const handleSpeak = (text: string, lang: PhraseLang, rate: SpeechSpeed) => {
    // An open microphone would hear the example.
    for (const open of [mic, bridgeMic]) if (['asking', 'live'].includes(open.getState().phase)) open.reset();
    setMascotState('speaking');
    const started = speakText(mascotId, text, speechLocaleFor(lang), rate, {
      onStart: () => setMascotState('speaking'),
      onEnd: () => setMascotState('encourage'),
      onError: () => setMascotState('idle'),
    }, soundOf(course.id, text));
    if (!started) setMascotState('idle');
  };

  const handleNextShadowPhrase = () => {
    mic.reset();
    setShadowIdx((i) => (i + 1) % shadowPool.length);
    logPracticeSentence();
  };

  const handleSave = (payload: {
    text: string;
    sourceLang: PhraseLang;
    reading?: string;
    context?: string;
    origin?: 'dugonginaja' | 'english-app';
    videoId?: string;
    lineIndex?: number;
  }) => {
    savePhrase(payload);
    const key = `${payload.sourceLang}:${payload.text.trim().toLowerCase()}`;
    setJustSavedKey(key);
    setTransientMascot('happy', 2800);
    window.setTimeout(() => {
      setJustSavedKey((curr) => (curr === key ? null : curr));
    }, 1500);
  };

  const clearMistakeFeedback = (id: string) =>
    setMistakeFeedback((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });

  const handleFreeSubmit = (e?: FormEvent) => {
    e?.preventDefault();
    const trimmed = draftText.trim();
    if (!trimmed) return;
    setPracticeText(trimmed);
    logPracticeSentence();
    setMascotState('encourage');
  };

  const handleTextareaKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      handleFreeSubmit();
    }
  };

  const handleCheckMistake = (mistake: MistakeItem) => {
    if (mistake.kind === 'meaning' && mistake.correctIndex !== undefined) {
      const picked = mistakeDraftChoice[mistake.id];
      if (picked === undefined) return;
      if (picked === mistake.correctIndex) {
        setMistakeFeedback((prev) => ({ ...prev, [mistake.id]: 'correct' }));
        window.setTimeout(() => resolveMistake(mistake.id), 450);
      } else {
        setMistakeFeedback((prev) => ({ ...prev, [mistake.id]: 'wrong' }));
      }
      return;
    }

    const built = mistake.options
      ? (mistakeTiles[mistake.id] ?? []).map((idx) => mistake.options![idx]).join(' ')
      : (mistakeOrderDraft[mistake.id] ?? '');
    const answer = built.trim().toLowerCase().replace(/\s+/g, ' ');
    const expected = mistake.expectedAnswer.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!answer) return;
    if (answer === expected) {
      setMistakeFeedback((prev) => ({ ...prev, [mistake.id]: 'correct' }));
      window.setTimeout(() => resolveMistake(mistake.id), 450);
    } else {
      setMistakeFeedback((prev) => ({ ...prev, [mistake.id]: 'wrong' }));
    }
  };

  const freeKey = `${accent}:${practiceText.trim().toLowerCase()}`;
  const freeAlreadySaved = savedKeys.has(freeKey);
  const karaokeHref = useMemo(() => {
    const query = practiceText.trim();
    if (!query) return null;
    return buildDugongKaraokeHref({ query, sourceLang: accent });
  }, [practiceText, accent]);

  const shadowKey = `${phraseLang}:${currentShadow.text.toLowerCase()}`;
  const bridgeKey = incomingBridge
    ? `${bridgeLang}:${incomingBridge.word.trim().toLowerCase()}`
    : '';
  const bridgeAlreadySaved = incomingBridge ? savedKeys.has(bridgeKey) : false;

  return (
    <div data-course-content className="flex w-full flex-col gap-7 pb-6">
      <h1 className="sr-only">{t('practice.title', { language: courseName(course.id) })}</h1>

      {/* Section 1: Latihan Hari Ini (Bridge Inbox if deep-linked, else Listen & Shadow hero banner) */}
      <section className="space-y-3" aria-labelledby="today-practice-heading">
        <h2
          id="today-practice-heading"
          className="text-[20px] font-bold tracking-tight text-[var(--ink)] sm:text-[22px]"
        >
          {t('practice.today')}
        </h2>

        {incomingBridge ? (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: EASE_OUT }}
            className="editor-card rounded-3xl border-t-4 border-[var(--accent-border)] border-t-[var(--accent)] p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 space-y-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-tint)] px-3 py-1 text-[12px] font-bold text-[var(--accent)]">
                  <NoteIcon className="h-4 w-4" />
                  {t(incomingBridge.origin === 'dugonginaja' ? 'practice.fromAja' : 'practice.sent')}
                  {` · ${courseName(bridgeCourse.id)}`}
                </span>
                <p
                  lang={bridgeCourse.id}
                  dir={bridgeCourse.dir}
                  className="pt-1 text-[26px] leading-tight font-bold text-[var(--ink)]"
                >
                  {incomingBridge.word}
                </p>
                {incomingBridge.context ? (
                  <p className="max-w-[58ch] text-[13px] text-[var(--ink-muted)]">
                    {t('practice.fromLyric', { text: incomingBridge.context })}
                  </p>
                ) : null}
              </div>

            </div>

            <div className="mt-4 rounded-2xl border-2 border-[var(--accent-border)] bg-[var(--accent-tint)] px-5 py-4">
              <p className="text-[12px] font-bold text-[var(--accent)]">
                {t('common.reading')}
              </p>
              <p className="mt-1 min-h-7 text-[21px] font-bold text-[var(--ink)] sm:text-[24px]">
                {bridgePhonetic.loading && !bridgePhonetic.readingLine ? (
                  <span className="inline-flex items-center gap-2 text-[14px] font-medium text-[var(--ink-muted)]">
                    <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                    {t('practice.preparing')}
                  </span>
                ) : (
                  bridgePhonetic.readingLine || bridgeReading || '…'
                )}
              </p>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={bridgeVoiceMissing}
                onClick={() => handleSpeak(incomingBridge.word, bridgeLang, 1.0)}
                className="tactile-secondary inline-flex min-h-11 items-center gap-2 rounded-2xl px-4 text-[13px] font-bold disabled:opacity-45"
              >
                <SpeakerIcon className="h-5 w-5" />
                {t('practice.hear')}
              </button>
              <button
                type="button"
                disabled={bridgeVoiceMissing}
                onClick={() => handleSpeak(incomingBridge.word, bridgeLang, SLOW)}
                className="tactile-secondary inline-flex min-h-11 items-center gap-2 rounded-2xl px-4 text-[13px] font-bold disabled:opacity-45"
              >
                <TurtleIcon className="h-5 w-5" />
                {t('common.slow')}
              </button>
              <motion.button
                type="button"
                animate={justSavedKey === bridgeKey ? SUCCESS_PULSE_ANIMATE : undefined}
                onClick={() => {
                  handleSave({
                    text: incomingBridge.word,
                    sourceLang: bridgeLang,
                    reading: bridgePhonetic.readingLine || bridgeReading,
                    context: incomingBridge.context,
                    origin: incomingBridge.origin ?? 'dugonginaja',
                    videoId: incomingBridge.videoId,
                    lineIndex: incomingBridge.lineIndex,
                  });
                  logPracticeSentence();
                }}
                className="tactile-primary inline-flex min-h-11 items-center gap-2 rounded-2xl px-5 text-[13px] font-bold"
              >
                {bridgeAlreadySaved ? (
                  <CheckIcon className="h-4 w-4" />
                ) : (
                  <BookmarkIcon className="h-4 w-4" />
                )}
                {t(bridgeAlreadySaved ? 'common.saved' : 'common.save')}
              </motion.button>
            </div>

            <div className="mt-5">
              <SpeakButton
                check={bridgeMic}
                state={bridgeMicState}
                text={incomingBridge.word}
                locale={speechLocaleFor(bridgeLang)}
                onExample={bridgeVoiceMissing ? undefined : () => handleSpeak(incomingBridge.word, bridgeLang, 1.0)}
              />
            </div>
          </motion.div>
        ) : (
          <div
            className="relative overflow-hidden rounded-3xl p-5 text-white sm:p-6"
            style={{
              backgroundColor: 'var(--panel-bg)',
              boxShadow: '0 6px 0 var(--hero-lip)',
            }}
          >
            <div className="relative z-10 flex items-center justify-between gap-3">
              <div data-bubble-avoid="4" className="max-w-[42ch] min-w-0 space-y-2">
                <h3 className="text-[22px] leading-snug font-bold sm:text-[26px]">
                  {t('practice.shadowTitle')}
                </h3>
                <p className="text-[13px] leading-relaxed text-white/85 sm:text-[14px]">
                  {t('practice.shadowText', { n: shadowPool.length, language: courseName(course.id) })}
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setShadowOpen((v) => !v)}
                    className="tactile-white inline-flex min-h-11 items-center justify-center rounded-2xl px-5 text-[13px] font-bold tracking-[0.02em] uppercase"
                  >
                    {t(shadowOpen ? 'practice.closeSession' : 'practice.startSession')}
                  </button>
                </div>
              </div>

              <CompanionMascot
                character={mascotId}
                size={128}
                sizeLg={144}
                state={micState.phase === 'live' ? 'listening' : mascotState}
                moment={micState.heard !== null && micState.heard.percent >= 70 ? 'correct' : null}
                lookX={26}
                lookY={64}
                voice
              />
            </div>
          </div>
        )}

        {/* Inline Listen & Shadow drill panel */}
        <AnimatePresence>
          {shadowOpen && currentShadow ? (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0, transition: POPOVER_ENTER }}
              exit={{ opacity: 0, y: -6, transition: POPOVER_EXIT }}
              className="editor-card flex flex-col gap-4 rounded-3xl p-5 sm:p-6"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-bold text-[var(--accent)] tabular-nums">
                  {t('practice.sentenceOf', { i: (shadowIdx % shadowPool.length) + 1, n: shadowPool.length })}
                </span>
                <button
                  type="button"
                  onClick={() => setShadowOpen(false)}
                  aria-label={t('practice.closeShadow')}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-1.5">
                <p
                  lang={course.id}
                  dir={course.dir}
                  className="text-[22px] leading-snug font-bold text-[var(--ink)] sm:text-[26px]"
                >
                  <TappableSentence words={wordsOf(currentShadow)} course={course} matched={micState.live?.matched} />
                </p>
                <p className="text-[14px] text-[var(--ink-muted)]">{currentShadow.meaning}</p>
              </div>

              <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-tint)] px-4 py-3">
                <p className="text-[11px] font-bold text-[var(--accent)]">
                  {t('common.reading')}
                </p>
                <p className="mt-0.5 text-[18px] font-bold text-[var(--ink)]">
                  {shadowReading}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={voiceMissing}
                  onClick={() => handleSpeak(currentShadow.text, phraseLang, 1.0)}
                  className="tactile-secondary inline-flex min-h-11 items-center gap-2 rounded-2xl px-4 text-[13px] font-bold disabled:opacity-45"
                >
                  <SpeakerIcon className="h-5 w-5" />
                  {t('common.listen')}
                </button>
                <button
                  type="button"
                  disabled={voiceMissing}
                  onClick={() => handleSpeak(currentShadow.text, phraseLang, SLOW)}
                  className="tactile-secondary inline-flex min-h-11 items-center gap-2 rounded-2xl px-4 text-[13px] font-bold disabled:opacity-45"
                >
                  <TurtleIcon className="h-5 w-5" />
                  {t('common.slow')}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleSave({
                      text: currentShadow.text,
                      sourceLang: phraseLang,
                      reading: shadowReading,
                      origin: 'english-app',
                    })
                  }
                  className="tactile-secondary inline-flex min-h-11 items-center gap-2 rounded-2xl px-4 text-[13px] font-bold"
                >
                  {savedKeys.has(shadowKey) ? (
                    <CheckIcon className="h-4 w-4 text-[var(--success)]" />
                  ) : (
                    <BookmarkIcon className="h-4 w-4" />
                  )}
                  {t(savedKeys.has(shadowKey) ? 'common.saved' : 'common.save')}
                </button>
                <button
                  type="button"
                  onClick={handleNextShadowPhrase}
                  className="tactile-primary ml-auto inline-flex min-h-11 items-center rounded-2xl px-4 text-[13px] font-bold"
                >
                  {t('practice.next')}
                </button>
              </div>

              {voiceMissing ? (
                <p role="status" className="text-[13px] text-[var(--ink-muted)]">
                  {t('practice.voiceMissing', { language: courseName(course.id) })}
                </p>
              ) : null}

              <SpeakButton
                check={mic}
                state={micState}
                text={currentShadow.text}
                words={wordsOf(currentShadow)}
                locale={speechLocaleFor(phraseLang)}
                onExample={voiceMissing ? undefined : () => handleSpeak(currentShadow.text, phraseLang, 1.0)}
              />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </section>

      {/* Section 2: any English sentence. Other languages practise with their own lessons. */}
      {course.id === 'en' ? (
      <section
        aria-labelledby="free-practice-heading"
        className="editor-card overflow-hidden rounded-3xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface-subtle)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <h2 id="free-practice-heading" className="text-[15px] font-bold text-[var(--ink)]">
              {t('practice.write')}
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-1 divide-y divide-[var(--border)] md:grid-cols-2 md:divide-x md:divide-y-0">
          {/* Source input pane */}
          <form onSubmit={handleFreeSubmit} className="flex flex-col gap-3.5 p-5">
            <label
              htmlFor="free-practice-input"
              className="text-[12px] font-bold tracking-wide text-[var(--accent)] uppercase"
            >
              {t('practice.englishSentence')}
            </label>

            <textarea
              id="free-practice-input"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              onKeyDown={handleTextareaKeyDown}
              placeholder="Nice to meet you!"
              maxLength={320}
              className="practice-textarea flex-1 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-4 py-3 text-[16px] leading-relaxed text-[var(--ink)] focus:border-[var(--accent)]"
            />

            <div className="flex flex-wrap items-center gap-1.5">
              {SAMPLE_PROMPTS.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => {
                    setDraftText(sample);
                    setPracticeText(sample);
                  }}
                  className="inline-flex min-h-11 items-center rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 text-[12px] font-medium text-[var(--ink-muted)] hover:border-[var(--accent-border)] hover:text-[var(--ink)]"
                >
                  {sample.split(' ').slice(0, 3).join(' ')}…
                </button>
              ))}
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={!draftText.trim()}
                className="tactile-primary min-h-11 rounded-2xl px-5 text-[13px] font-bold"
              >
                {t('practice.seeReading')}
              </button>
            </div>
          </form>

          {/* Output reading pane */}
          <div className="flex flex-col gap-3.5 p-5">
            <span className="text-[12px] font-bold tracking-wide text-[var(--accent)] uppercase">
              {t('common.reading')}
            </span>

            <div className="rounded-2xl border-2 border-[var(--accent-border)] bg-[var(--accent-tint)] px-4 py-3.5">
              <p className="min-h-7 text-[20px] leading-snug font-bold text-[var(--ink)] sm:text-[22px]">
                {freePhonetic.loading && !freePhonetic.readingLine ? (
                  <span className="inline-flex items-center gap-2 text-[14px] font-medium text-[var(--ink-muted)]">
                    <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                    {t('practice.preparing')}
                  </span>
                ) : freePhonetic.error ? (
                  <span className="text-[14px] font-medium text-[var(--danger)]">
                    {freePhonetic.error}
                  </span>
                ) : (
                  freePhonetic.readingLine || (
                    <span className="text-[14px] font-medium text-[var(--ink-muted)]">{t('practice.appearsHere')}</span>
                  )
                )}
              </p>
            </div>

            {freePhonetic.words.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {freePhonetic.words.map((w, idx) => (
                  <button
                    key={`${w.source}-${idx}`}
                    type="button"
                    disabled={voiceMissing}
                    onClick={() => handleSpeak(w.source, accent, SLOW)}
                    className="tactile-chip flex min-h-11 min-w-11 flex-col items-start rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-left hover:border-[var(--accent-border)] disabled:opacity-50"
                  >
                    <span className="text-[12px] font-bold text-[var(--ink)]">{w.source}</span>
                    <span className="text-[11px] font-semibold text-[var(--accent)]">
                      {w.reading}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}

            <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={freeVoiceMissing || !practiceText.trim()}
                onClick={() => handleSpeak(practiceText, accent, 1.0)}
                className="tactile-secondary inline-flex min-h-11 items-center gap-1.5 rounded-2xl px-3.5 text-[12px] font-bold disabled:opacity-45"
              >
                <SpeakerIcon className="h-5 w-5" />
                {t('common.listen')}
              </button>
              <button
                type="button"
                disabled={freeVoiceMissing || !practiceText.trim()}
                onClick={() => handleSpeak(practiceText, accent, SLOW)}
                className="tactile-secondary inline-flex min-h-11 items-center gap-1.5 rounded-2xl px-3.5 text-[12px] font-bold disabled:opacity-45"
              >
                <TurtleIcon className="h-5 w-5" />
                {t('common.slow')}
              </button>
              <motion.button
                type="button"
                disabled={!practiceText.trim()}
                animate={justSavedKey === freeKey ? SUCCESS_PULSE_ANIMATE : undefined}
                onClick={() =>
                  handleSave({
                    text: practiceText,
                    sourceLang: accent,
                    reading: freePhonetic.readingLine || undefined,
                    origin: 'english-app',
                  })
                }
                className="tactile-secondary inline-flex min-h-11 items-center gap-1.5 rounded-2xl px-3.5 text-[12px] font-bold disabled:opacity-45"
              >
                {freeAlreadySaved ? (
                  <CheckIcon className="h-4 w-4 text-[var(--success)]" />
                ) : (
                  <BookmarkIcon className="h-4 w-4" />
                )}
                {t(freeAlreadySaved ? 'common.saved' : 'common.save')}
              </motion.button>

              {karaokeHref ? (
                <a
                  href={karaokeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tactile-primary inline-flex min-h-11 items-center gap-1.5 rounded-2xl px-3.5 text-[12px] font-bold"
                >
                  <NoteIcon className="h-5 w-5" />
                  {t('practice.findSong')}
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      ) : null}

      {songsFor(course.id).length > 0 ? <WordReview /> : null}

      {/* Section 3: saved sentences and mistakes to review */}
      <section className="space-y-4" aria-labelledby="collections-heading">
        <h2
          id="collections-heading"
          className="text-[20px] font-bold tracking-tight text-[var(--ink)] sm:text-[22px]"
        >
          {t('practice.collection')}
        </h2>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setShowSavedList((v) => !v)}
            className={`tactile-card relative flex min-h-24 items-center justify-between gap-4 rounded-3xl p-5 text-left ${
              showSavedList ? 'border-[var(--accent)]' : ''
            }`}
          >
            {progress.savedPhrases.length > 0 ? (
              <span className="absolute top-3 right-3 rounded-full bg-[var(--danger)] px-2.5 py-0.5 text-[11px] font-bold text-white tabular-nums">
                {progress.savedPhrases.length}
              </span>
            ) : null}
            <div className="space-y-1">
              <p className="text-[16px] font-bold text-[var(--ink)]">{t('practice.savedTitle')}</p>
              <p className="text-[13px] text-[var(--ink-muted)]">
                {t('practice.savedNote')}
              </p>
            </div>
            <SavedIcon className="h-12 w-12" />
          </button>

          <button
            type="button"
            onClick={() => setShowMistakes((v) => !v)}
            className={`tactile-card relative flex min-h-24 items-center justify-between gap-4 rounded-3xl p-5 text-left ${
              showMistakes ? 'border-[var(--streak-border)]' : ''
            }`}
          >
            {progress.mistakes.length > 0 ? (
              <span className="absolute top-3 right-3 rounded-full bg-[var(--streak)] px-2.5 py-0.5 text-[11px] font-bold text-white tabular-nums">
                {progress.mistakes.length}
              </span>
            ) : null}
            <div className="space-y-1">
              <p className="text-[16px] font-bold text-[var(--ink)]">{t('practice.reviewTitle')}</p>
              <p className="text-[13px] text-[var(--ink-muted)]">
                {t(progress.mistakes.length === 0 ? 'practice.reviewNone' : 'practice.reviewNote')}
              </p>
            </div>
            <ReviewIcon className="h-12 w-12" />
          </button>
        </div>

        {/* Review Kesalahan interactive drawer */}
        <AnimatePresence>
          {showMistakes ? (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0, transition: POPOVER_ENTER }}
              exit={{ opacity: 0, y: -6, transition: POPOVER_EXIT }}
              className="space-y-3"
            >
              {progress.mistakes.length === 0 ? (
                <div className="rounded-2xl bg-[var(--surface-subtle)] px-5 py-5 text-[13px] text-[var(--ink-muted)]">
                  {t('practice.reviewEmpty')}
                </div>
              ) : (
                progress.mistakes.map(localizeMistake).map((mistake) => {
                  const fb = mistakeFeedback[mistake.id];
                  return (
                    <div
                      key={mistake.id}
                      className="editor-card flex flex-col gap-3 rounded-2xl p-4 sm:p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-full border border-[var(--streak-border)] bg-[var(--streak-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--streak)]">
                          {t(mistake.kind === 'meaning' ? 'practice.kindMeaning' : 'practice.kindOrder')} ·{' '}
                          {mistake.lessonTitle}
                        </span>
                        <button
                          type="button"
                          onClick={() => dismissMistake(mistake.id)}
                          className="inline-flex min-h-11 items-center rounded-xl px-2.5 text-[12px] font-semibold text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                        >
                          {t('lesson.skip')}
                        </button>
                      </div>

                      <p
                        {...(mistake.kind === 'meaning' ? { lang: course.id, dir: course.dir } : {})}
                        className="text-[17px] font-bold text-[var(--ink)]"
                      >
                        {mistake.prompt}
                      </p>

                      {mistake.kind === 'meaning' && mistake.options ? (
                        <div className="flex flex-col gap-2">
                          {mistake.options.map((opt, idx) => {
                            const selected = mistakeDraftChoice[mistake.id] === idx;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => {
                                  clearMistakeFeedback(mistake.id);
                                  setMistakeDraftChoice((prev) => ({
                                    ...prev,
                                    [mistake.id]: idx,
                                  }));
                                }}
                                className="tactile-option min-h-12 rounded-2xl px-4 py-2.5 text-left text-[14px] font-semibold"
                                data-state={selected ? 'selected' : 'default'}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      ) : mistake.options ? (
                        <OrderReview
                          mistake={mistake}
                          course={course}
                          picked={mistakeTiles[mistake.id] ?? []}
                          onChange={(next) => {
                            clearMistakeFeedback(mistake.id);
                            setMistakeTiles((prev) => ({ ...prev, [mistake.id]: next }));
                          }}
                        />
                      ) : (
                        <input
                          type="text"
                          value={mistakeOrderDraft[mistake.id] ?? ''}
                          onChange={(e) => {
                            clearMistakeFeedback(mistake.id);
                            setMistakeOrderDraft((prev) => ({
                              ...prev,
                              [mistake.id]: e.target.value,
                            }));
                          }}
                          onKeyDown={(e) => {
                            if (e.nativeEvent.isComposing) return;
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleCheckMistake(mistake);
                            }
                          }}
                          placeholder={t('practice.typeSentence')}
                          className="min-h-11 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3.5 text-[15px] text-[var(--ink)]"
                        />
                      )}

                      {fb === 'correct' ? (
                        <p className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[var(--success)]">
                          <CheckIcon className="h-4 w-4" />
                          {t('practice.rightGain')}
                        </p>
                      ) : fb === 'wrong' ? (
                        <p className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--danger)]">
                          <CrossIcon className="h-4 w-4" />
                          {t('practice.notYet', { hint: mistake.explanation ?? t('practice.tryAgain') })}
                        </p>
                      ) : null}

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleCheckMistake(mistake)}
                          className="tactile-primary min-h-11 rounded-2xl px-4 text-[13px] font-bold"
                        >
                          {t('practice.recheck')}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* Saved Phrases list */}
        {showSavedList ? (
          progress.savedPhrases.length === 0 ? (
            <div className="rounded-2xl bg-[var(--surface-subtle)] px-5 py-6 text-[13px] leading-relaxed text-[var(--ink-muted)]">
              {t('practice.savedEmpty')}
            </div>
          ) : (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {progress.savedPhrases.map((item) => (
                <li
                  key={item.id}
                  className="editor-card flex flex-col justify-between gap-3 rounded-2xl p-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-bold text-[var(--ink-muted)]">
                        {item.origin === 'dugonginaja' ? t('practice.fromLyrics') : courseName(course.id)}
                      </span>
                      <button
                        type="button"
                        onClick={() => deletePhrase(item.id)}
                        aria-label={t('practice.delete', { text: item.text })}
                        className="inline-flex h-11 w-11 min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-transparent text-[var(--ink-muted)] hover:border-[var(--danger-border)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    <p
                      lang={course.id}
                      dir={course.dir}
                      className="pr-1 text-[15px] leading-snug font-bold text-[var(--ink)]"
                    >
                      {item.text}
                    </p>
                    {item.reading ? (
                      <p className="text-[13px] font-semibold text-[var(--accent)]">
                        {item.reading}
                      </p>
                    ) : null}
                    {item.context ? (
                      <p className="text-[12px] text-[var(--ink-muted)]">“{item.context}”</p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3">
                    {course.id === 'en' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setDraftText(item.text);
                          setPracticeText(item.text);
                          document.getElementById('free-practice-heading')?.scrollIntoView({ block: 'start' });
                        }}
                        className="tactile-secondary inline-flex min-h-11 items-center rounded-2xl px-3 text-[12px] font-bold"
                      >
                        {t('practice.again')}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      disabled={freeVoiceMissing}
                      onClick={() => handleSpeak(item.text, item.sourceLang, SLOW)}
                      className="tactile-secondary inline-flex min-h-11 items-center gap-1 rounded-2xl px-3 text-[12px] font-bold disabled:opacity-45"
                    >
                      <SpeakerIcon className="h-5 w-5" />
                      {t('common.listen')}
                    </button>
                    {item.origin === 'dugonginaja' ? (
                    <a
                      href={buildDugongKaraokeHref({
                        query: item.text,
                        sourceLang: item.sourceLang,
                        ...(item.videoId ? { videoId: item.videoId } : {}),
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center gap-1 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-tint)] px-3 text-[12px] font-bold text-[var(--accent)] hover:border-[var(--accent)]"
                    >
                      {t('practice.karaoke')}
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )
        ) : null}
      </section>
    </div>
  );
}
