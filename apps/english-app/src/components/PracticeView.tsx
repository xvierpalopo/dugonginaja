'use client';

import { useEffect, useMemo, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { parsePracticeLink } from '@dugongin/bridge';
import { Mascot, type MascotExpression } from '@dugongin/mascot';
import {
  Bookmark,
  BookmarkCheck,
  ExternalLink,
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

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-[12px] font-semibold text-[var(--accent)]">
            Latihan Mandiri &amp; Kiriman Lirik
          </p>
          <h1 className="text-[28px] leading-tight font-bold text-[var(--ink)] sm:text-[34px]">
            Latihan kalimat bebas
          </h1>
          <p className="max-w-[54ch] text-[14px] leading-relaxed text-[var(--ink-muted)]">
            Ubah kalimat Inggris apa pun ke panduan cara baca santai, simpan untuk diulang, atau
            bawa langsung ke karaoke DugonginAja.
          </p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-end">
          <Mascot character={mascotId} state={mascotState} size={60} />
          <AccentToggle value={accent} onChange={setAccent} layoutId="practice-accent-pill" compact />
        </div>
      </div>

      {/* Bridge Inbox Card (rendered automatically when deep-linked from DugonginAja) */}
      {incomingBridge ? (
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: EASE_OUT }}
          className="surface-card rounded-2xl border-[var(--accent-border)] p-5 sm:p-6"
          aria-label="Kiriman kata dari DugonginAja"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent)]">
                <Music className="h-3.5 w-3.5" aria-hidden="true" />
                {incomingBridge.origin === 'dugonginaja'
                  ? 'Kiriman dari DugonginAja'
                  : 'Kata kiriman'}
              </span>
              <h2 className="pt-1 text-[24px] font-bold text-[var(--ink)]">
                {incomingBridge.word}
              </h2>
              {incomingBridge.context ? (
                <p className="max-w-[56ch] text-[13px] text-[var(--ink-muted)]">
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

          <div className="mt-4 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-3">
            <p className="text-[11px] font-semibold tracking-wide text-[var(--accent)] uppercase">
              Cara baca santai ({bridgeAccent === 'en-gb' ? 'UK' : 'US'})
            </p>
            <p className="mt-1 min-h-6 text-[18px] font-semibold text-[var(--ink)]">
              {bridgePhonetic.loading && !bridgePhonetic.readingLine ? (
                <span className="inline-flex items-center gap-2 text-[14px] font-medium text-[var(--ink-muted)]">
                  <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                  Menghitung cara baca…
                </span>
              ) : (
                bridgePhonetic.readingLine || incomingBridge.reading || '—'
              )}
            </p>
            {(bridgePhonetic.ipaLine || incomingBridge.ipa) ? (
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
              className="btn-secondary inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-[13px] font-semibold disabled:opacity-45"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              Dengar 1,0×
            </button>
            <button
              type="button"
              disabled={!ttsSupported}
              onClick={() => handleSpeak(incomingBridge.word, bridgeAccent, 0.75)}
              className="btn-secondary inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-[13px] font-semibold disabled:opacity-45"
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
              className="btn-primary inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-[13px] font-semibold"
            >
              {bridgeAlreadySaved ? (
                <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Bookmark className="h-4 w-4" aria-hidden="true" />
              )}
              {bridgeAlreadySaved ? 'Tersimpan' : 'Simpan ke Latihan'}
            </motion.button>
          </div>
        </motion.section>
      ) : null}

      {/* Free practice input & live phonetic output */}
      <section className="surface-card flex flex-col gap-5 rounded-2xl p-5 sm:p-6">
        <form onSubmit={handleFreeSubmit} className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <label
              htmlFor="free-practice-input"
              className="text-[14px] font-semibold text-[var(--ink)]"
            >
              Tulis kalimat bahasa Inggris
            </label>
            <span className="text-[12px] text-[var(--ink-muted)]">
              Tekan Cmd/Ctrl + Enter untuk memproses
            </span>
          </div>

          <textarea
            id="free-practice-input"
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            onKeyDown={handleTextareaKeyDown}
            placeholder="Contoh: Nice to meet you, how are you doing today?"
            maxLength={320}
            className="practice-textarea rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-3 text-[15px] leading-relaxed text-[var(--ink)] focus:border-[var(--accent)]"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {SAMPLE_PROMPTS.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => {
                    setDraftText(sample);
                    setPracticeText(sample);
                  }}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[12px] text-[var(--ink-muted)] hover:border-[var(--accent-border)] hover:text-[var(--ink)]"
                >
                  {sample.split(' ').slice(0, 4).join(' ')}…
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={!draftText.trim()}
              className="btn-primary min-h-11 rounded-xl px-5 text-[13px] font-semibold disabled:opacity-45"
            >
              Proses Kalimat
            </button>
          </div>
        </form>

        <div className="space-y-4 border-t border-[var(--border)] pt-5">
          <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-3.5">
            <p className="text-[11px] font-semibold tracking-wide text-[var(--accent)] uppercase">
              Panduan cara baca ({accent === 'en-gb' ? 'British' : 'Amerika'})
            </p>
            <p className="mt-1 min-h-7 text-[20px] font-semibold text-[var(--ink)]">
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
                freePhonetic.readingLine || '—'
              )}
            </p>
            {freePhonetic.ipaLine ? (
              <p className="mt-1.5 text-[13px] text-[var(--ink-muted)]">
                /{freePhonetic.ipaLine}/
              </p>
            ) : null}
          </div>

          {freePhonetic.words.length > 0 ? (
            <div className="space-y-2">
              <p className="text-[12px] font-semibold text-[var(--ink-muted)]">
                Ketuk satu kata untuk dengar terpisah
              </p>
              <div className="flex flex-wrap gap-2">
                {freePhonetic.words.map((w, idx) => (
                  <button
                    key={`${w.source}-${idx}`}
                    type="button"
                    disabled={!ttsSupported}
                    onClick={() => handleSpeak(w.source, accent, 0.75)}
                    className="flex min-h-11 flex-col items-start rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-left hover:border-[var(--accent-border)] disabled:opacity-50"
                  >
                    <span className="text-[13px] font-semibold text-[var(--ink)]">{w.source}</span>
                    <span className="text-[11px] text-[var(--accent)]">{w.reading}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={!ttsSupported || !practiceText.trim()}
              onClick={() => handleSpeak(practiceText, accent, 1.0)}
              className="btn-secondary inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-[13px] font-semibold disabled:opacity-45"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              Dengar 1,0×
            </button>
            <button
              type="button"
              disabled={!ttsSupported || !practiceText.trim()}
              onClick={() => handleSpeak(practiceText, accent, 0.75)}
              className="btn-secondary inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-[13px] font-semibold disabled:opacity-45"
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
              className="btn-secondary inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-[13px] font-semibold disabled:opacity-45"
            >
              {freeAlreadySaved ? (
                <BookmarkCheck className="h-4 w-4 text-[var(--success)]" aria-hidden="true" />
              ) : (
                <Bookmark className="h-4 w-4" aria-hidden="true" />
              )}
              {freeAlreadySaved ? 'Tersimpan' : 'Simpan Frasa'}
            </motion.button>

            {karaokeHref ? (
              <a
                href={karaokeHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-[13px] font-semibold"
              >
                <Music className="h-4 w-4" aria-hidden="true" />
                Nyanyiin di DugonginAja
                <ExternalLink className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
              </a>
            ) : null}
          </div>
        </div>
      </section>

      {/* Saved phrases inbox */}
      <section className="space-y-3" aria-labelledby="saved-phrases-heading">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="saved-phrases-heading" className="text-[18px] font-bold text-[var(--ink)]">
            Frasa tersimpan
          </h2>
          <span className="text-[12px] text-[var(--ink-muted)] tabular-nums">
            {progress.savedPhrases.length} frasa
          </span>
        </div>

        {progress.savedPhrases.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-5 py-7 text-[13px] text-[var(--ink-muted)]">
            Belum ada frasa yang disimpan. Ketuk “Simpan Frasa” atau kirim lirik dari DugonginAja
            untuk menampung daftar latihanmu di sini.
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {progress.savedPhrases.map((item) => (
              <li
                key={item.id}
                className="surface-card flex flex-col justify-between gap-3 rounded-2xl p-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-muted)]">
                      {item.sourceLang === 'en-gb' ? 'UK' : 'US'}
                      {item.origin === 'dugonginaja' ? ' · Lirik' : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => deletePhrase(item.id)}
                      aria-label={`Hapus frasa ${item.text}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                  <p className="text-[15px] font-semibold text-[var(--ink)]">{item.text}</p>
                  {item.reading ? (
                    <p className="text-[13px] font-medium text-[var(--accent)]">{item.reading}</p>
                  ) : null}
                  {item.context ? (
                    <p className="text-[12px] text-[var(--ink-muted)]">“{item.context}”</p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setDraftText(item.text);
                      setPracticeText(item.text);
                      setAccent(item.sourceLang);
                    }}
                    className="btn-secondary inline-flex min-h-9 items-center rounded-lg px-3 text-[12px] font-semibold"
                  >
                    Latih Lagi
                  </button>
                  <button
                    type="button"
                    disabled={!ttsSupported}
                    onClick={() => handleSpeak(item.text, item.sourceLang, 0.75)}
                    className="btn-secondary inline-flex min-h-9 items-center gap-1 rounded-lg px-3 text-[12px] font-semibold disabled:opacity-45"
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
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 text-[12px] font-semibold text-[var(--accent)]"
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
