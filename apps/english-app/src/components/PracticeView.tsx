'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { parsePracticeLink } from '@dugongin/bridge';
import { Mascot, type MascotExpression } from '@dugongin/mascot';
import {
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ExternalLink,
  Headphones,
  Loader2,
  Mic,
  MicOff,
  Music,
  RefreshCw,
  Trash2,
  Turtle,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import { AccentToggle } from '@/components/AccentToggle';
import { useLearning } from '@/components/providers/LearningProvider';
import { ALL_LESSONS } from '@/data/curriculum';
import { usePhoneticPreview } from '@/hooks/usePhoneticPreview';
import { buildDugongKaraokeHref } from '@/lib/bridge-config';
import { EASE_OUT, POPOVER_ENTER, POPOVER_EXIT, SUCCESS_PULSE_ANIMATE } from '@/lib/motion';
import {
  computeWordMatchScore,
  getSpeechRecognitionCtor,
  isSpeechSynthesisSupported,
  speakEnglishText,
  stopEnglishSpeech,
  type SpeechSpeed,
} from '@/lib/speech';
import type { LearningAccent, MistakeItem } from '@/lib/types';

const SAMPLE_PROMPTS = [
  'Could I get a glass of water please?',
  'I better finish this report before noon.',
  'Never mind, let us meet tomorrow morning.',
];

const SHADOW_POOL = ALL_LESSONS.flatMap((lesson) => lesson.phrases).slice(0, 12);

export function PracticeView() {
  const searchParams = useSearchParams();
  const {
    accent,
    setAccent,
    mascotId,
    progress,
    savePhrase,
    deletePhrase,
    resolveMistake,
    logPracticeSentence,
  } = useLearning();

  const incomingBridge = useMemo(
    () => parsePracticeLink(new URLSearchParams(searchParams.toString())),
    [searchParams]
  );

  const [draftText, setDraftText] = useState('Could I get a glass of water please?');
  const [practiceText, setPracticeText] = useState('Could I get a glass of water please?');
  const [bridgeAccent, setBridgeAccent] = useState<LearningAccent>(
    incomingBridge?.sourceLang ?? accent
  );
  const [ttsSupported, setTtsSupported] = useState(true);
  const [sttSupported, setSttSupported] = useState(false);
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
  const [isRecording, setIsRecording] = useState(false);
  const [shadowTranscript, setShadowTranscript] = useState('');
  const [shadowScore, setShadowScore] = useState<{ percent: number; missedWords: string[] } | null>(
    null
  );
  const recognitionRef = useRef<{ stop: () => void; abort: () => void } | null>(null);

  // Collections interactive panels
  const [showSavedList, setShowSavedList] = useState(true);
  const [showMistakes, setShowMistakes] = useState(false);
  const [mistakeDraftChoice, setMistakeDraftChoice] = useState<Record<string, number>>({});
  const [mistakeOrderDraft, setMistakeOrderDraft] = useState<Record<string, string>>({});
  const [mistakeFeedback, setMistakeFeedback] = useState<Record<string, 'correct' | 'wrong'>>({});

  useEffect(() => {
    setTtsSupported(isSpeechSynthesisSupported());
    setSttSupported(Boolean(getSpeechRecognitionCtor()));
    return () => {
      stopEnglishSpeech();
      recognitionRef.current?.abort();
      if (mascotTimerRef.current !== null) window.clearTimeout(mascotTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (incomingBridge) {
      setBridgeAccent(incomingBridge.sourceLang);
    }
  }, [incomingBridge]);

  const currentShadow = SHADOW_POOL[shadowIdx % SHADOW_POOL.length];
  const shadowPhonetic = usePhoneticPreview(
    shadowOpen && currentShadow ? currentShadow.english : '',
    accent,
    100
  );
  const bridgePhonetic = usePhoneticPreview(incomingBridge?.word ?? '', bridgeAccent, 80);
  const freePhonetic = usePhoneticPreview(practiceText, accent, 140);

  const savedKeys = useMemo(() => {
    return new Set(progress.savedPhrases.map((p) => `${p.sourceLang}:${p.text.toLowerCase()}`));
  }, [progress.savedPhrases]);

  const handleSpeak = (text: string, lang: LearningAccent, rate: SpeechSpeed) => {
    if (!ttsSupported) return;
    setMascotState('speaking');
    const started = speakEnglishText(text, lang, rate, {
      onStart: () => setMascotState('speaking'),
      onEnd: () => setMascotState('encourage'),
      onError: () => setMascotState('idle'),
    });
    if (!started) setMascotState('idle');
  };

  const handleToggleShadowMic = () => {
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || !currentShadow) return;

    stopEnglishSpeech();
    setShadowTranscript('');
    setShadowScore(null);

    const rec = new Ctor();
    rec.lang = accent === 'en-gb' ? 'en-GB' : 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onresult = (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript ?? '';
      setShadowTranscript(spoken);
      const score = computeWordMatchScore(currentShadow.english, spoken);
      setShadowScore({ percent: score.percent, missedWords: score.missedWords });
      setTransientMascot(score.percent >= 70 ? 'happy' : 'encourage', score.percent >= 70 ? 2800 : undefined);
      logPracticeSentence();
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
  };

  const handleNextShadowPhrase = () => {
    recognitionRef.current?.abort();
    setIsRecording(false);
    setShadowTranscript('');
    setShadowScore(null);
    setShadowIdx((i) => (i + 1) % SHADOW_POOL.length);
    logPracticeSentence();
  };

  const handleSave = (payload: {
    text: string;
    sourceLang: LearningAccent;
    reading?: string;
    ipa?: string;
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

    const answer = (mistakeOrderDraft[mistake.id] ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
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

  const bridgeKey = incomingBridge
    ? `${bridgeAccent}:${incomingBridge.word.trim().toLowerCase()}`
    : '';
  const bridgeAlreadySaved = incomingBridge ? savedKeys.has(bridgeKey) : false;

  return (
    <div className="flex w-full flex-col gap-7 pb-6">
      <h1 className="sr-only">Pusat latihan bahasa Inggris</h1>

      {/* Section 1: Latihan Hari Ini (Bridge Inbox if deep-linked, else Listen & Shadow hero banner) */}
      <section className="space-y-3" aria-labelledby="today-practice-heading">
        <h2
          id="today-practice-heading"
          className="text-[20px] font-bold tracking-tight text-[var(--ink)] sm:text-[22px]"
        >
          Latihan hari ini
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
                  <Music className="h-3.5 w-3.5" aria-hidden="true" />
                  {incomingBridge.origin === 'dugonginaja'
                    ? 'Kiriman dari DugonginAja'
                    : 'Bridge inbox'}
                </span>
                <p className="pt-1 text-[26px] leading-tight font-bold text-[var(--ink)]">
                  {incomingBridge.word}
                </p>
                {incomingBridge.context ? (
                  <p className="max-w-[58ch] text-[13px] text-[var(--ink-muted)]">
                    Baris asal: “{incomingBridge.context}”
                  </p>
                ) : null}
              </div>

              <AccentToggle
                value={bridgeAccent}
                onChange={setBridgeAccent}
                layoutId="bridge-accent-pill"
                compact
              />
            </div>

            <div className="mt-4 rounded-2xl border-2 border-[var(--accent-border)] bg-[var(--accent-tint)] px-5 py-4">
              <p className="text-[12px] font-bold text-[var(--accent)]">
                Cara baca santai ({bridgeAccent === 'en-gb' ? 'UK' : 'US'})
              </p>
              <p className="mt-1 min-h-7 text-[21px] font-bold text-[var(--ink)] sm:text-[24px]">
                {bridgePhonetic.loading && !bridgePhonetic.readingLine ? (
                  <span className="inline-flex items-center gap-2 text-[14px] font-medium text-[var(--ink-muted)]">
                    <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                    Menghitung cara baca…
                  </span>
                ) : (
                  bridgePhonetic.readingLine || incomingBridge.reading || '…'
                )}
              </p>
              {bridgePhonetic.ipaLine || incomingBridge.ipa ? (
                <p className="mt-1 text-[13px] text-[var(--ink-muted)]">
                  /{bridgePhonetic.ipaLine || incomingBridge.ipa}/
                </p>
              ) : null}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={!ttsSupported}
                onClick={() => handleSpeak(incomingBridge.word, bridgeAccent, 1.0)}
                className="tactile-secondary inline-flex min-h-11 items-center gap-2 rounded-2xl px-4 text-[13px] font-bold disabled:opacity-45"
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                Dengar 1,0×
              </button>
              <button
                type="button"
                disabled={!ttsSupported}
                onClick={() => handleSpeak(incomingBridge.word, bridgeAccent, 0.75)}
                className="tactile-secondary inline-flex min-h-11 items-center gap-2 rounded-2xl px-4 text-[13px] font-bold disabled:opacity-45"
              >
                <Turtle className="h-4 w-4" aria-hidden="true" />
                Lambat 0,75×
              </button>
              <motion.button
                type="button"
                animate={justSavedKey === bridgeKey ? SUCCESS_PULSE_ANIMATE : undefined}
                onClick={() => {
                  handleSave({
                    text: incomingBridge.word,
                    sourceLang: bridgeAccent,
                    reading: bridgePhonetic.readingLine || incomingBridge.reading,
                    ipa: bridgePhonetic.ipaLine || incomingBridge.ipa,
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
                  <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Bookmark className="h-4 w-4" aria-hidden="true" />
                )}
                {bridgeAlreadySaved ? 'Tersimpan' : 'Simpan frasa'}
              </motion.button>
            </div>
          </motion.div>
        ) : (
          <div
            className="relative overflow-hidden rounded-3xl p-5 text-white sm:p-6"
            style={{
              background: 'var(--hero-gradient)',
              boxShadow: '0 6px 0 var(--hero-lip)',
            }}
          >
            <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="max-w-[42ch] space-y-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold tracking-[0.04em] uppercase">
                  <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                  Listen &amp; Shadow
                </span>
                <h3 className="text-[22px] leading-snug font-bold sm:text-[26px]">
                  Latihan dengar dan ucap
                </h3>
                <p className="text-[13px] leading-relaxed text-white/85 sm:text-[14px]">
                  Putar frasa aksen {accent === 'en-gb' ? 'British' : 'Amerika'}, lihat ejaan
                  santai, lalu tirukan pelan.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setShadowOpen((v) => !v)}
                    className="tactile-white inline-flex min-h-11 items-center justify-center rounded-2xl px-5 text-[13px] font-bold tracking-[0.02em] uppercase"
                  >
                    {shadowOpen ? 'Tutup sesi' : 'Mulai latihan'}
                  </button>
                </div>
              </div>

              <div
                data-mascot-slot={mascotId}
                className="flex shrink-0 items-center justify-center self-center sm:self-end"
              >
                <Mascot character={mascotId} state={mascotState} size={108} />
              </div>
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
                  Frasa {shadowIdx + 1} dari {SHADOW_POOL.length}
                </span>
                <button
                  type="button"
                  onClick={() => setShadowOpen(false)}
                  aria-label="Tutup latihan dengar dan ucap"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-1.5">
                <p className="text-[22px] leading-snug font-bold text-[var(--ink)] sm:text-[26px]">
                  {currentShadow.english}
                </p>
                <p className="text-[14px] text-[var(--ink-muted)]">{currentShadow.indonesian}</p>
              </div>

              <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-tint)] px-4 py-3">
                <p className="text-[11px] font-bold text-[var(--accent)]">
                  Cara baca santai ({accent === 'en-gb' ? 'UK' : 'US'})
                </p>
                <p className="mt-0.5 text-[18px] font-bold text-[var(--ink)]">
                  {shadowPhonetic.readingLine || '…'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!ttsSupported}
                  onClick={() => handleSpeak(currentShadow.english, accent, 1.0)}
                  className="tactile-secondary inline-flex min-h-11 items-center gap-2 rounded-2xl px-4 text-[13px] font-bold disabled:opacity-45"
                >
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                  1,0×
                </button>
                <button
                  type="button"
                  disabled={!ttsSupported}
                  onClick={() => handleSpeak(currentShadow.english, accent, 0.75)}
                  className="tactile-secondary inline-flex min-h-11 items-center gap-2 rounded-2xl px-4 text-[13px] font-bold disabled:opacity-45"
                >
                  <Turtle className="h-4 w-4" aria-hidden="true" />
                  0,75×
                </button>
                {sttSupported ? (
                  <button
                    type="button"
                    onClick={handleToggleShadowMic}
                    className={`min-h-11 rounded-2xl px-4 text-[13px] font-bold inline-flex items-center gap-2 ${
                      isRecording
                        ? 'tactile-danger'
                        : 'tactile-secondary border-[var(--accent-border)] text-[var(--accent)]'
                    }`}
                  >
                    {isRecording ? (
                      <MicOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Mic className="h-4 w-4" aria-hidden="true" />
                    )}
                    {isRecording ? 'Berhenti' : 'Ucapkan'}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={handleNextShadowPhrase}
                  className="tactile-primary ml-auto inline-flex min-h-11 items-center rounded-2xl px-4 text-[13px] font-bold"
                >
                  Frasa berikutnya
                </button>
              </div>

              {shadowScore ? (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-3 text-[13px]">
                  <p className="font-bold text-[var(--ink)] tabular-nums">
                    Kecocokan kata: {shadowScore.percent}%
                  </p>
                  {shadowTranscript ? (
                    <p className="text-[var(--ink-muted)]">Terdengar: “{shadowTranscript}”</p>
                  ) : null}
                </div>
              ) : null}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </section>

      {/* Section 2: Latihan Bebas (Split Editor) */}
      <section
        aria-labelledby="free-practice-heading"
        className="editor-card overflow-hidden rounded-3xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface-subtle)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <h2 id="free-practice-heading" className="text-[15px] font-bold text-[var(--ink)]">
              Latihan bebas
            </h2>
            <span className="hidden rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-muted)] sm:inline-flex">
              Cmd/Ctrl + Enter
            </span>
          </div>
          <AccentToggle
            value={accent}
            onChange={setAccent}
            layoutId="practice-accent-pill"
            compact
          />
        </div>

        <div className="grid grid-cols-1 divide-y divide-[var(--border)] md:grid-cols-2 md:divide-x md:divide-y-0">
          {/* Source input pane */}
          <form onSubmit={handleFreeSubmit} className="flex flex-col gap-3.5 p-5">
            <label
              htmlFor="free-practice-input"
              className="text-[12px] font-bold tracking-wide text-[var(--accent)] uppercase"
            >
              Kalimat Inggris
            </label>

            <textarea
              id="free-practice-input"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              onKeyDown={handleTextareaKeyDown}
              placeholder="Contoh: Nice to meet you, how are you doing today?"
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
                Proses kalimat
              </button>
            </div>
          </form>

          {/* Output reading pane */}
          <div className="flex flex-col gap-3.5 p-5">
            <span className="text-[12px] font-bold tracking-wide text-[var(--accent)] uppercase">
              Cara baca ({accent === 'en-gb' ? 'UK' : 'US'})
            </span>

            <div className="rounded-2xl border-2 border-[var(--accent-border)] bg-[var(--accent-tint)] px-4 py-3.5">
              <p className="min-h-7 text-[20px] leading-snug font-bold text-[var(--ink)] sm:text-[22px]">
                {freePhonetic.loading && !freePhonetic.readingLine ? (
                  <span className="inline-flex items-center gap-2 text-[14px] font-medium text-[var(--ink-muted)]">
                    <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                    Menyiapkan cara baca…
                  </span>
                ) : freePhonetic.error ? (
                  <span className="text-[14px] font-medium text-[var(--danger)]">
                    {freePhonetic.error}
                  </span>
                ) : (
                  freePhonetic.readingLine || '…'
                )}
              </p>
              {freePhonetic.ipaLine ? (
                <p className="mt-2 border-t border-[var(--accent-border)] pt-2 text-[12px] text-[var(--ink-muted)]">
                  /{freePhonetic.ipaLine}/
                </p>
              ) : null}
            </div>

            {freePhonetic.words.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {freePhonetic.words.map((w, idx) => (
                  <button
                    key={`${w.source}-${idx}`}
                    type="button"
                    disabled={!ttsSupported}
                    onClick={() => handleSpeak(w.source, accent, 0.75)}
                    className="tactile-chip flex min-h-11 flex-col items-start rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-left hover:border-[var(--accent-border)] disabled:opacity-50"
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
                disabled={!ttsSupported || !practiceText.trim()}
                onClick={() => handleSpeak(practiceText, accent, 1.0)}
                className="tactile-secondary inline-flex min-h-11 items-center gap-1.5 rounded-2xl px-3.5 text-[12px] font-bold disabled:opacity-45"
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                1,0×
              </button>
              <button
                type="button"
                disabled={!ttsSupported || !practiceText.trim()}
                onClick={() => handleSpeak(practiceText, accent, 0.75)}
                className="tactile-secondary inline-flex min-h-11 items-center gap-1.5 rounded-2xl px-3.5 text-[12px] font-bold disabled:opacity-45"
              >
                <Turtle className="h-4 w-4" aria-hidden="true" />
                0,75×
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
                    ipa: freePhonetic.ipaLine || undefined,
                    origin: 'english-app',
                  })
                }
                className="tactile-secondary inline-flex min-h-11 items-center gap-1.5 rounded-2xl px-3.5 text-[12px] font-bold disabled:opacity-45"
              >
                {freeAlreadySaved ? (
                  <BookmarkCheck className="h-4 w-4 text-[var(--success)]" aria-hidden="true" />
                ) : (
                  <Bookmark className="h-4 w-4" aria-hidden="true" />
                )}
                {freeAlreadySaved ? 'Tersimpan' : 'Simpan'}
              </motion.button>

              {karaokeHref ? (
                <a
                  href={karaokeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tactile-primary inline-flex min-h-11 items-center gap-1.5 rounded-2xl px-3.5 text-[12px] font-bold"
                >
                  <Music className="h-4 w-4" aria-hidden="true" />
                  Buka di DugonginAja
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Koleksimu (Saved Phrases + Review Kesalahan cards mirroring reference) */}
      <section className="space-y-4" aria-labelledby="collections-heading">
        <h2
          id="collections-heading"
          className="text-[20px] font-bold tracking-tight text-[var(--ink)] sm:text-[22px]"
        >
          Koleksimu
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
              <p className="text-[16px] font-bold text-[var(--ink)]">Frasa tersimpan</p>
              <p className="text-[13px] text-[var(--ink-muted)]">
                Ulang kata pilihan dan lirik yang disimpan.
              </p>
            </div>
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-tint)] text-[var(--accent)]">
              <Bookmark className="h-6 w-6" aria-hidden="true" />
            </span>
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
              <p className="text-[16px] font-bold text-[var(--ink)]">Review kesalahan</p>
              <p className="text-[13px] text-[var(--ink-muted)]">
                {progress.mistakes.length === 0
                  ? 'Semua bersih. Belum ada salah jawab.'
                  : 'Latih ulang soal yang sempat keliru.'}
              </p>
            </div>
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--streak-soft)] text-[var(--streak)]">
              <RefreshCw className="h-6 w-6" aria-hidden="true" />
            </span>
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
                <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] px-5 py-5 text-[13px] text-[var(--ink-muted)]">
                  Belum ada kesalahan kuis. Salah jawab saat sesi pelajaran otomatis tercatat di
                  sini untuk kamu ulangi.
                </div>
              ) : (
                progress.mistakes.map((mistake) => {
                  const fb = mistakeFeedback[mistake.id];
                  return (
                    <div
                      key={mistake.id}
                      className="editor-card flex flex-col gap-3 rounded-2xl p-4 sm:p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-full border border-[var(--streak-border)] bg-[var(--streak-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--streak)]">
                          {mistake.kind === 'meaning' ? 'Pilihan arti' : 'Susun kata'} ·{' '}
                          {mistake.lessonTitle}
                        </span>
                        <button
                          type="button"
                          onClick={() => resolveMistake(mistake.id)}
                          className="inline-flex min-h-11 items-center rounded-xl px-2.5 text-[12px] font-semibold text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                        >
                          Lewati
                        </button>
                      </div>

                      <p className="text-[17px] font-bold text-[var(--ink)]">{mistake.prompt}</p>

                      {mistake.kind === 'meaning' && mistake.options ? (
                        <div className="flex flex-col gap-2">
                          {mistake.options.map((opt, idx) => {
                            const selected = mistakeDraftChoice[mistake.id] === idx;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => {
                                  setMistakeFeedback((prev) => {
                                    const next = { ...prev };
                                    delete next[mistake.id];
                                    return next;
                                  });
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
                      ) : (
                        <input
                          type="text"
                          value={mistakeOrderDraft[mistake.id] ?? ''}
                          onChange={(e) => {
                            setMistakeFeedback((prev) => {
                              const next = { ...prev };
                              delete next[mistake.id];
                              return next;
                            });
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
                          placeholder="Ketik kalimat Inggris yang tepat…"
                          className="min-h-11 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3.5 text-[15px] text-[var(--ink)]"
                        />
                      )}

                      {fb === 'correct' ? (
                        <p className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[var(--success)]">
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          Benar! +5 XP &amp; +2 Permata.
                        </p>
                      ) : fb === 'wrong' ? (
                        <p className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--danger)]">
                          <XCircle className="h-4 w-4" aria-hidden="true" />
                          Belum tepat. Petunjuk: {mistake.explanation ?? 'coba cek ejaan lagi.'}
                        </p>
                      ) : null}

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleCheckMistake(mistake)}
                          className="tactile-primary min-h-11 rounded-2xl px-4 text-[13px] font-bold"
                        >
                          Periksa ulang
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
            <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] px-5 py-6 text-[13px] leading-relaxed text-[var(--ink-muted)]">
              Belum ada frasa tersimpan. Simpan kalimat dari kotak latihan bebas atau kirim lirik
              dari DugonginAja.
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
                        {item.sourceLang === 'en-gb' ? 'UK' : 'US'}
                        {item.origin === 'dugonginaja' ? ' · Lirik' : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => deletePhrase(item.id)}
                        aria-label={`Hapus frasa ${item.text}`}
                        className="inline-flex h-11 w-11 min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-transparent text-[var(--ink-muted)] hover:border-[var(--danger-border)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    <p className="pr-1 text-[15px] leading-snug font-bold text-[var(--ink)]">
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
                    <button
                      type="button"
                      onClick={() => {
                        setDraftText(item.text);
                        setPracticeText(item.text);
                        setAccent(item.sourceLang);
                      }}
                      className="tactile-secondary inline-flex min-h-11 items-center rounded-2xl px-3 text-[12px] font-bold"
                    >
                      Latih lagi
                    </button>
                    <button
                      type="button"
                      disabled={!ttsSupported}
                      onClick={() => handleSpeak(item.text, item.sourceLang, 0.75)}
                      className="tactile-secondary inline-flex min-h-11 items-center gap-1 rounded-2xl px-3 text-[12px] font-bold disabled:opacity-45"
                    >
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Dengar
                    </button>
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
                      Karaoke
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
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
