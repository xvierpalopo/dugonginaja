'use client';

import { useEffect, useMemo, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { parsePracticeLink } from '@dugongin/bridge';
import { MASCOT_RIGS, Mascot, type MascotExpression } from '@dugongin/mascot';
import {
  Bookmark,
  BookmarkCheck,
  ExternalLink,
  Inbox,
  Loader2,
  Music,
  Trash2,
  Turtle,
  Volume2,
} from 'lucide-react';
import { AccentToggle } from '@/components/AccentToggle';
import { useLearning } from '@/components/providers/LearningProvider';
import { usePhoneticPreview } from '@/hooks/usePhoneticPreview';
import { buildDugongKaraokeHref } from '@/lib/bridge-config';
import { EASE_OUT, SUCCESS_PULSE_ANIMATE } from '@/lib/motion';
import {
  isSpeechSynthesisSupported,
  speakEnglishText,
  stopEnglishSpeech,
  type SpeechSpeed,
} from '@/lib/speech';
import type { LearningAccent } from '@/lib/types';

const SAMPLE_PROMPTS = [
  'Could I get a glass of water please?',
  'I better finish this report before noon.',
  'Never mind, let us meet tomorrow morning.',
];

export function PracticeView() {
  const searchParams = useSearchParams();
  const { accent, setAccent, mascotId, progress, savePhrase, deletePhrase } = useLearning();
  const mascotRig = MASCOT_RIGS[mascotId];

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
  const [mascotState, setMascotState] = useState<MascotExpression>('idle');
  const [justSavedKey, setJustSavedKey] = useState<string | null>(null);

  useEffect(() => {
    setTtsSupported(isSpeechSynthesisSupported());
    return () => stopEnglishSpeech();
  }, []);

  useEffect(() => {
    if (incomingBridge) {
      setBridgeAccent(incomingBridge.sourceLang);
    }
  }, [incomingBridge]);

  const bridgePhonetic = usePhoneticPreview(
    incomingBridge?.word ?? '',
    bridgeAccent,
    80
  );
  const freePhonetic = usePhoneticPreview(practiceText, accent, 140);

  const savedKeys = useMemo(() => {
    return new Set(progress.savedPhrases.map((p) => `${p.sourceLang}:${p.text.toLowerCase()}`));
  }, [progress.savedPhrases]);

  const bridgeSavedCount = useMemo(() => {
    return progress.savedPhrases.filter((p) => p.origin === 'dugonginaja').length;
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
    setMascotState('happy');
    setTimeout(() => {
      setJustSavedKey((curr) => (curr === key ? null : curr));
    }, 1500);
  };

  const handleFreeSubmit = (e?: FormEvent) => {
    e?.preventDefault();
    const trimmed = draftText.trim();
    if (!trimmed) return;
    setPracticeText(trimmed);
    setMascotState('encourage');
  };

  const handleTextareaKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      handleFreeSubmit();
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

  const coachLine = incomingBridge
    ? 'Ada kata kiriman dari karaoke. Coba dengar pelan lalu simpan.'
    : mascotState === 'speaking'
      ? 'Perhatikan jeda dan tekanan kata yang sedang diputar.'
      : mascotState === 'happy'
        ? 'Frasa tersimpan. Siap diulang kapan saja.'
        : 'Tulis kalimat Inggris apa saja, nanti langsung kubuatkan bacaannya.';

  return (
    <div className="flex w-full flex-col gap-7">
      {/* Compact workspace header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-[24px] leading-tight font-bold text-[var(--ink)] sm:text-[28px]">
            Latihan kalimat
          </h1>
          <p className="max-w-[52ch] text-[14px] leading-relaxed text-[var(--ink-muted)]">
            Cek cara baca santai Indonesia, simpan frasa penting, atau bawa ke karaoke DugonginAja.
          </p>
        </div>

        <div className="ocean-glass flex items-center gap-3 rounded-2xl px-3.5 py-2.5 sm:max-w-[300px]">
          <Mascot character={mascotId} state={mascotState} size={46} className="shrink-0" />
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[var(--accent)]">{mascotRig.displayName}</p>
            <p className="text-[12px] leading-snug text-[var(--ink)]">{coachLine}</p>
          </div>
        </div>
      </header>

      {/* Tier 1: Bridge Inbox (highlighted when deep-linked, calm single bar otherwise) */}
      <section aria-label="Kotak masuk lirik dari DugonginAja">
        {incomingBridge ? (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.26, ease: EASE_OUT }}
            className="editor-card rounded-3xl border-[var(--accent-border)] border-t-4 border-t-[var(--accent)] p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 space-y-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-tint)] px-3 py-1 text-[12px] font-bold text-[var(--accent)]">
                  <Music className="h-3.5 w-3.5" aria-hidden="true" />
                  {incomingBridge.origin === 'dugonginaja'
                    ? 'Kiriman dari DugonginAja'
                    : 'Kotak masuk kata'}
                </span>
                <h2 className="pt-1 text-[26px] leading-tight font-bold text-[var(--ink)]">
                  {incomingBridge.word}
                </h2>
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
                className="tactile-secondary inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[13px] font-bold disabled:opacity-45"
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                Dengar 1,0×
              </button>
              <button
                type="button"
                disabled={!ttsSupported}
                onClick={() => handleSpeak(incomingBridge.word, bridgeAccent, 0.75)}
                className="tactile-secondary inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[13px] font-bold disabled:opacity-45"
              >
                <Turtle className="h-4 w-4" aria-hidden="true" />
                Lambat 0,75×
              </button>
              <motion.button
                type="button"
                animate={justSavedKey === bridgeKey ? SUCCESS_PULSE_ANIMATE : undefined}
                onClick={() =>
                  handleSave({
                    text: incomingBridge.word,
                    sourceLang: bridgeAccent,
                    reading: bridgePhonetic.readingLine || incomingBridge.reading,
                    ipa: bridgePhonetic.ipaLine || incomingBridge.ipa,
                    context: incomingBridge.context,
                    origin: incomingBridge.origin ?? 'dugonginaja',
                    videoId: incomingBridge.videoId,
                    lineIndex: incomingBridge.lineIndex,
                  })
                }
                className="tactile-primary inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-[13px] font-bold"
              >
                {bridgeAlreadySaved ? (
                  <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Bookmark className="h-4 w-4" aria-hidden="true" />
                )}
                {bridgeAlreadySaved ? 'Tersimpan' : 'Simpan ke latihan'}
              </motion.button>
            </div>
          </motion.div>
        ) : (
          <div className="ocean-glass flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--accent)]">
                <Inbox className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-bold text-[var(--ink)]">Kotak lirik DugonginAja</p>
                <p className="text-[12px] text-[var(--ink-muted)]">
                  Kata yang kamu kirim dari mode karaoke muncul di bagian ini.
                </p>
              </div>
            </div>
            {bridgeSavedCount > 0 ? (
              <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-tint)] px-3 py-1 text-[12px] font-bold text-[var(--accent)] tabular-nums">
                {bridgeSavedCount} tersimpan
              </span>
            ) : null}
          </div>
        )}
      </section>

      {/* Tier 2: Free practice split editor (DugonginAja Source + Output DNA) */}
      <section
        aria-labelledby="free-practice-heading"
        className="editor-card overflow-hidden rounded-3xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface-subtle)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <h2 id="free-practice-heading" className="text-[14px] font-bold text-[var(--ink)]">
              Latihan kalimat bebas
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

        <div className="grid grid-cols-1 divide-y divide-[var(--border)] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          {/* Source input pane */}
          <form onSubmit={handleFreeSubmit} className="flex flex-col gap-4 p-5 sm:p-6">
            <label
              htmlFor="free-practice-input"
              className="text-[12px] font-bold tracking-wide text-[var(--accent)] uppercase"
            >
              Teks Inggris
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

            <div className="flex flex-wrap items-center gap-2">
              {SAMPLE_PROMPTS.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => {
                    setDraftText(sample);
                    setPracticeText(sample);
                  }}
                  className="inline-flex min-h-9 items-center rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-3 text-[12px] font-medium text-[var(--ink-muted)] hover:border-[var(--accent-border)] hover:text-[var(--ink)]"
                >
                  {sample.split(' ').slice(0, 4).join(' ')}…
                </button>
              ))}
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={!draftText.trim()}
                className="tactile-primary min-h-11 rounded-full px-6 text-[13px] font-bold"
              >
                Proses kalimat
              </button>
            </div>
          </form>

          {/* Reading output pane */}
          <div className="flex flex-col gap-4 p-5 sm:p-6">
            <span className="text-[12px] font-bold tracking-wide text-[var(--accent)] uppercase">
              Panduan baca ({accent === 'en-gb' ? 'British' : 'Amerika'})
            </span>

            <div className="rounded-2xl border-2 border-[var(--accent-border)] bg-[var(--accent-tint)] px-4 py-4 sm:px-5">
              <p className="min-h-8 text-[21px] leading-snug font-bold text-[var(--ink)] sm:text-[24px]">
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
                <p className="mt-2 border-t border-[var(--accent-border)] pt-2 text-[13px] text-[var(--ink-muted)]">
                  /{freePhonetic.ipaLine}/
                </p>
              ) : null}
            </div>

            {freePhonetic.words.length > 0 ? (
              <div className="space-y-2">
                <p className="text-[12px] font-semibold text-[var(--ink-muted)]">
                  Ketuk kata untuk dengar pelan
                </p>
                <div className="flex flex-wrap gap-2">
                  {freePhonetic.words.map((w, idx) => (
                    <button
                      key={`${w.source}-${idx}`}
                      type="button"
                      disabled={!ttsSupported}
                      onClick={() => handleSpeak(w.source, accent, 0.75)}
                      className="tactile-chip flex min-h-11 flex-col items-start rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5 text-left hover:border-[var(--accent-border)] disabled:opacity-50"
                    >
                      <span className="text-[13px] font-bold text-[var(--ink)]">{w.source}</span>
                      <span className="text-[11px] font-semibold text-[var(--accent)]">
                        {w.reading}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
              <button
                type="button"
                disabled={!ttsSupported || !practiceText.trim()}
                onClick={() => handleSpeak(practiceText, accent, 1.0)}
                className="tactile-secondary inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[13px] font-bold disabled:opacity-45"
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                Dengar 1,0×
              </button>
              <button
                type="button"
                disabled={!ttsSupported || !practiceText.trim()}
                onClick={() => handleSpeak(practiceText, accent, 0.75)}
                className="tactile-secondary inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[13px] font-bold disabled:opacity-45"
              >
                <Turtle className="h-4 w-4" aria-hidden="true" />
                Lambat 0,75×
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
                className="tactile-secondary inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[13px] font-bold disabled:opacity-45"
              >
                {freeAlreadySaved ? (
                  <BookmarkCheck className="h-4 w-4 text-[var(--success)]" aria-hidden="true" />
                ) : (
                  <Bookmark className="h-4 w-4" aria-hidden="true" />
                )}
                {freeAlreadySaved ? 'Tersimpan' : 'Simpan frasa'}
              </motion.button>

              {karaokeHref ? (
                <a
                  href={karaokeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tactile-primary inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[13px] font-bold"
                >
                  <Music className="h-4 w-4" aria-hidden="true" />
                  Nyanyiin di DugonginAja
                  <ExternalLink className="h-3.5 w-3.5 opacity-85" aria-hidden="true" />
                </a>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/* Tier 3: Saved phrases list (44x44 minimum delete hit target) */}
      <section className="space-y-3" aria-labelledby="saved-phrases-heading">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="saved-phrases-heading" className="text-[19px] font-bold text-[var(--ink)]">
            Frasa tersimpan
          </h2>
          <span className="text-[13px] font-semibold text-[var(--ink-muted)] tabular-nums">
            {progress.savedPhrases.length} frasa
          </span>
        </div>

        {progress.savedPhrases.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] px-5 py-6 text-[13px] leading-relaxed text-[var(--ink-muted)]">
            Belum ada frasa tersimpan. Simpan kalimat dari kotak latihan atau kirim lirik dari
            DugonginAja agar bisa kamu ulang kapan saja.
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
                  <p className="pr-2 text-[16px] leading-snug font-bold text-[var(--ink)]">
                    {item.text}
                  </p>
                  {item.reading ? (
                    <p className="text-[14px] font-semibold text-[var(--accent)]">{item.reading}</p>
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
                    className="tactile-secondary inline-flex min-h-11 items-center rounded-full px-3.5 text-[12px] font-bold"
                  >
                    Latih lagi
                  </button>
                  <button
                    type="button"
                    disabled={!ttsSupported}
                    onClick={() => handleSpeak(item.text, item.sourceLang, 0.75)}
                    className="tactile-secondary inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-bold disabled:opacity-45"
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
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-tint)] px-3.5 text-[12px] font-bold text-[var(--accent)] hover:border-[var(--accent)]"
                  >
                    Karaoke
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
