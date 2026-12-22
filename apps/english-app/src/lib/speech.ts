import { LipSync, type LipOptions } from '@dugongin/mascot/lip-sync';

export type SpeechSpeed = 0.75 | 1.0;

/** The mouth of whichever mascot stands next to the text that is read aloud. */
export const voiceLips = new LipSync();

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

/** Codes some phones still use for the same language. */
const LANGUAGE_ALIASES: Record<string, readonly string[]> = { id: ['id', 'in'], fil: ['fil', 'tl'] };

export function pickVoice<V extends { lang: string }>(voices: readonly V[], locale: string): V | null {
  const tagOf = (voice: V) => voice.lang.toLowerCase().replace('_', '-');
  const target = locale.toLowerCase();
  const base = target.split('-')[0];
  const bases = LANGUAGE_ALIASES[base] ?? [base];
  return (
    voices.find((voice) => tagOf(voice) === target) ??
    voices.find((voice) => bases.includes(tagOf(voice).split('-')[0]) && tagOf(voice) !== 'zh-hk') ??
    null
  );
}

export function findVoiceForLocale(locale: string): SpeechSynthesisVoice | null {
  return isSpeechSynthesisSupported() ? pickVoice(window.speechSynthesis.getVoices(), locale) : null;
}

/** The device has voices, but none for this language. */
export function isVoiceMissing(locale: string): boolean {
  if (!isSpeechSynthesisSupported()) return true;
  return window.speechSynthesis.getVoices().length > 0 && !findVoiceForLocale(locale);
}

export function stopSpeech(): void {
  voiceLips.stop();
  if (isSpeechSynthesisSupported()) window.speechSynthesis.cancel();
}

export function speakText(
  text: string,
  locale: string,
  rate: SpeechSpeed,
  callbacks?: {
    onStart?: () => void;
    onEnd?: () => void;
    onError?: () => void;
  },
  /** How the text sounds, when its letters do not say so. */
  sound?: Pick<LipOptions, 'reading' | 'words'>
): boolean {
  if (!text.trim() || isVoiceMissing(locale)) return false;

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text.trim());
  utterance.lang = locale;
  utterance.rate = rate;

  const matched = findVoiceForLocale(locale);
  if (matched) utterance.voice = matched;

  let mouth = 0;
  utterance.onstart = () => {
    mouth = voiceLips.play(utterance.text, { ...sound, rate });
    callbacks?.onStart?.();
  };
  utterance.onboundary = (event) => {
    if (event.name !== 'sentence') voiceLips.boundary(event.charIndex);
  };
  utterance.onend = () => {
    voiceLips.stop(mouth);
    callbacks?.onEnd?.();
  };
  utterance.onerror = () => {
    voiceLips.stop(mouth);
    callbacks?.onError?.();
  };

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

/** Japanese, Chinese and Thai write without spaces, so they are compared per character. */
const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

function speechUnits(text: string, perCharacter: boolean): string[] {
  const clean = text
    .normalize('NFKC')
    .toLowerCase()
    // Arabic vowel signs are optional in writing, and speech recognition leaves them out.
    .replace(/[\u064B-\u0652]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}'\s]/gu, ' ');
  return perCharacter ? [...clean.replace(/\s+/g, '')] : clean.split(/\s+/).filter(Boolean);
}

export function computeWordMatchScore(
  target: string,
  spoken: string
): { percent: number; missedWords: string[] } {
  const perCharacter = NO_SPACES.test(target);
  const wanted = speechUnits(target, perCharacter);
  if (wanted.length === 0) return { percent: 0, missedWords: [] };
  const heard = new Set(speechUnits(spoken, perCharacter));
  const missed = wanted.filter((unit) => !heard.has(unit));
  return {
    percent: Math.round(((wanted.length - missed.length) / wanted.length) * 100),
    missedWords: perCharacter ? [] : missed,
  };
}
