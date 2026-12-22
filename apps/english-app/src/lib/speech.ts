import type { MascotId } from '@dugongin/mascot';
import { LipSync, type LipOptions } from '@dugongin/mascot/lip-sync';
import { SLOW, characterSpeech, voicesFor } from './character-voice';

export { SLOW };
export type SpeechSpeed = typeof SLOW | 1;

/** The mouth of whichever mascot stands next to the text that is read aloud. */
export const voiceLips = new LipSync();

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function pickVoice<V extends { lang: string; name?: string }>(voices: readonly V[], locale: string): V | null {
  return voicesFor(voices, locale)[0] ?? null;
}

export function findVoiceForLocale(locale: string): SpeechSynthesisVoice | null {
  return isSpeechSynthesisSupported() ? pickVoice(window.speechSynthesis.getVoices(), locale) : null;
}

const voiceListeners = new Set<(talking: boolean) => void>();
/** Tells whether a voice is speaking right now, so music and effects can step back. */
export function onVoice(listener: (talking: boolean) => void): () => void {
  voiceListeners.add(listener);
  return () => {
    voiceListeners.delete(listener);
  };
}
/** The sentence that is being read. A cancelled one reports its end late, after the next has begun. */
let speaking: SpeechSynthesisUtterance | null = null;
function setSpeaking(next: SpeechSynthesisUtterance | null) {
  if (Boolean(speaking) !== Boolean(next)) voiceListeners.forEach((fn) => fn(Boolean(next)));
  speaking = next;
}

/** The device has voices, but none for this language. */
export function isVoiceMissing(locale: string): boolean {
  if (!isSpeechSynthesisSupported()) return true;
  return window.speechSynthesis.getVoices().length > 0 && !findVoiceForLocale(locale);
}

export function stopSpeech(): void {
  voiceLips.stop();
  setSpeaking(null);
  if (isSpeechSynthesisSupported()) window.speechSynthesis.cancel();
}

/** Reads a sentence aloud in the voice of a character. */
export function speakText(
  character: MascotId,
  text: string,
  locale: string,
  speed: SpeechSpeed,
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
  // Asked at the moment of speaking: Chrome fills the list late and phones add voices while we run.
  const { voice, pitch, rate } = characterSpeech(window.speechSynthesis.getVoices(), locale, character, speed === SLOW);
  if (voice) utterance.voice = voice;
  utterance.pitch = pitch;
  utterance.rate = rate;

  let mouth = 0;
  utterance.onstart = () => {
    mouth = voiceLips.play(utterance.text, { ...sound, rate });
    setSpeaking(utterance);
    callbacks?.onStart?.();
  };
  utterance.onboundary = (event) => {
    if (event.name !== 'sentence') voiceLips.boundary(event.charIndex);
  };
  utterance.onend = () => {
    voiceLips.stop(mouth);
    if (speaking === utterance) setSpeaking(null);
    callbacks?.onEnd?.();
  };
  utterance.onerror = () => {
    voiceLips.stop(mouth);
    if (speaking === utterance) setSpeaking(null);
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

export interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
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
