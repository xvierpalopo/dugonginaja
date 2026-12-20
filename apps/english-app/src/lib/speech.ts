import type { LearningAccent } from './types';

export type SpeechSpeed = 0.75 | 1.0;
export type SpeechPlaybackState = 'idle' | 'speaking';

export function accentToSpeechLocale(accent: LearningAccent): string {
  return accent === 'en-gb' ? 'en-GB' : 'en-US';
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function findVoiceForLocale(locale: string): SpeechSynthesisVoice | null {
  if (!isSpeechSynthesisSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return null;

  const target = locale.toLowerCase();
  const base = target.split('-')[0];
  const exact = voices.find((v) => v.lang.toLowerCase() === target);
  if (exact) return exact;
  return (
    voices.find(
      (v) => v.lang.toLowerCase().startsWith(`${base}-`) || v.lang.toLowerCase() === base
    ) ?? null
  );
}

export function stopEnglishSpeech(): void {
  if (!isSpeechSynthesisSupported()) return;
  window.speechSynthesis.cancel();
}

export function speakEnglishText(
  text: string,
  accent: LearningAccent,
  rate: SpeechSpeed,
  callbacks?: {
    onStart?: () => void;
    onEnd?: () => void;
    onError?: () => void;
  }
): boolean {
  if (!isSpeechSynthesisSupported() || !text.trim()) {
    return false;
  }

  const locale = accentToSpeechLocale(accent);
  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text.trim());
  utterance.lang = locale;
  utterance.rate = rate;

  const matched = findVoiceForLocale(locale);
  if (matched) utterance.voice = matched;

  utterance.onstart = () => callbacks?.onStart?.();
  utterance.onend = () => callbacks?.onEnd?.();
  utterance.onerror = () => callbacks?.onError?.();

  window.speechSynthesis.speak(utterance);
  return true;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function computeWordMatchScore(target: string, spoken: string): {
  percent: number;
  matchedWords: string[];
  missedWords: string[];
} {
  const tokenize = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9'\s]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);

  const targetWords = tokenize(target);
  if (targetWords.length === 0) {
    return { percent: 0, matchedWords: [], missedWords: [] };
  }
  const spokenSet = new Set(tokenize(spoken));
  const matchedWords: string[] = [];
  const missedWords: string[] = [];
  for (const w of targetWords) {
    if (spokenSet.has(w)) matchedWords.push(w);
    else missedWords.push(w);
  }
  return {
    percent: Math.round((matchedWords.length / targetWords.length) * 100),
    matchedWords,
    missedWords,
  };
}
