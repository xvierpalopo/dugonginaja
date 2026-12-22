import type { MascotId } from '@dugongin/mascot';
import { LipSync, type LipOptions } from '@dugongin/mascot/lip-sync';
import { SLOW, characterSpeech, voicesFor } from './character-voice';
import { voiceClips } from './voice-clips';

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
let speaking: object | null = null;
function setSpeaking(next: object | null) {
  if (Boolean(speaking) !== Boolean(next)) voiceListeners.forEach((fn) => fn(Boolean(next)));
  speaking = next;
}
/** Every sentence has a number, so one that is still loading never talks over a newer one. */
let turn = 0;

/** The device has voices, but none for this language. */
export function isVoiceMissing(locale: string): boolean {
  if (!isSpeechSynthesisSupported()) return true;
  return window.speechSynthesis.getVoices().length > 0 && !findVoiceForLocale(locale);
}

/** The mouth that is moving right now. */
let mouthNow = voiceLips;

export function stopSpeech(): void {
  turn += 1;
  mouthNow.stop();
  setSpeaking(null);
  voiceClips.stop();
  if (isSpeechSynthesisSupported()) window.speechSynthesis.cancel();
}

export interface SpeechCalls {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}
/** How the text sounds, when its letters do not say so. */
type Sound = Pick<LipOptions, 'reading' | 'words'>;

/**
 * Reads a sentence aloud in the voice of a character: the recording if there is one, otherwise a voice of
 * the device. False when neither can be had. `lips`: the mouth to move, for a mascot that speaks for itself.
 */
export function speakText(character: MascotId, text: string, locale: string, speed: SpeechSpeed, calls: SpeechCalls = {}, sound?: Sound, lips: LipSync = voiceLips): boolean {
  const clean = text.trim();
  if (!clean) return false;
  const url = voiceClips.find(character, clean, locale);
  if (url === null) {
    if (isVoiceMissing(locale)) return false;
    stopSpeech();
    mouthNow = lips;
    return speakWithDevice(character, clean, locale, speed, calls, sound);
  }

  stopSpeech();
  mouthNow = lips;
  const mine = turn;
  const fallBack = () => {
    if (mine === turn && !speakWithDevice(character, clean, locale, speed, calls, sound)) calls.onError?.();
  };
  const play = (address: string) => {
    let mouth = 0;
    const over = () => {
      lips.stop(mouth);
      if (speaking === calls) setSpeaking(null);
    };
    voiceClips.play(address, speed === SLOW, {
      onStart: (ms) => {
        mouth = lips.play(clean, { ...sound, ...(ms > 0 ? { duration: ms } : {}) });
        setSpeaking(calls);
        calls.onStart?.();
      },
      onLevel: (level) => lips.loudness(level),
      onEnd: () => {
        over();
        calls.onEnd?.();
      },
      onError: (blocked) => {
        over();
        // Before the first tap no voice may speak, recorded or not.
        if (blocked) calls.onError?.();
        else fallBack();
      },
    });
  };
  if (url) play(url);
  else {
    void voiceClips.prepare().then(() => {
      if (mine !== turn) return;
      const found = voiceClips.find(character, clean, locale);
      if (found) play(found);
      else fallBack();
    });
  }
  return true;
}

/** The Web Speech API, with whatever voices this device has. */
function speakWithDevice(character: MascotId, text: string, locale: string, speed: SpeechSpeed, calls: SpeechCalls, sound?: Sound): boolean {
  if (isVoiceMissing(locale)) return false;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = locale;
  // Asked at the moment of speaking: Chrome fills the list late and phones add voices while we run.
  const { voice, pitch, rate } = characterSpeech(window.speechSynthesis.getVoices(), locale, character, speed === SLOW);
  if (voice) utterance.voice = voice;
  utterance.pitch = pitch;
  utterance.rate = rate;

  const lips = mouthNow;
  let mouth = 0;
  utterance.onstart = () => {
    mouth = lips.play(utterance.text, { ...sound, rate });
    setSpeaking(utterance);
    calls.onStart?.();
  };
  utterance.onboundary = (event) => {
    if (event.name !== 'sentence') lips.boundary(event.charIndex);
  };
  utterance.onend = () => {
    lips.stop(mouth);
    if (speaking === utterance) setSpeaking(null);
    calls.onEnd?.();
  };
  utterance.onerror = () => {
    lips.stop(mouth);
    if (speaking === utterance) setSpeaking(null);
    calls.onError?.();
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
  continuous: boolean;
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
