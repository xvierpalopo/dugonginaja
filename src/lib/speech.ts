export type PlaybackSpeed = 0.6 | 0.7 | 0.8 | 1.0;

export type SpeechState = 'idle' | 'playing' | 'paused';

export interface VoiceAvailability {
  supported: boolean;
  hasMatchingVoice: boolean;
  matchedVoiceName: string | null;
}

export function getSpeechVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return [];
  }
  return window.speechSynthesis.getVoices();
}

export function findVoiceForLocale(locale: string): SpeechSynthesisVoice | null {
  const voices = getSpeechVoices();
  if (voices.length === 0) return null;

  const target = locale.toLowerCase();
  const base = target.split('-')[0];

  const exact = voices.find((v) => v.lang.toLowerCase() === target);
  if (exact) return exact;

  const prefix = voices.find((v) => v.lang.toLowerCase().startsWith(`${base}-`) || v.lang.toLowerCase() === base);
  return prefix ?? null;
}

export function checkVoiceAvailability(locale: string): VoiceAvailability {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { supported: false, hasMatchingVoice: false, matchedVoiceName: null };
  }
  const match = findVoiceForLocale(locale);
  return {
    supported: true,
    hasMatchingVoice: Boolean(match),
    matchedVoiceName: match?.name ?? null,
  };
}

export function stopSpeech(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
}

export function pauseSpeech(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.pause();
}

export function resumeSpeech(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.resume();
}

export function speakText(
  text: string,
  locale: string,
  rate: PlaybackSpeed,
  callbacks?: {
    onStart?: () => void;
    onEnd?: () => void;
    onError?: () => void;
  }
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) {
    return false;
  }

  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = locale;
  utterance.rate = rate;

  const voice = findVoiceForLocale(locale);
  if (voice) {
    utterance.voice = voice;
  }

  utterance.onstart = () => callbacks?.onStart?.();
  utterance.onend = () => callbacks?.onEnd?.();
  utterance.onerror = () => callbacks?.onError?.();

  window.speechSynthesis.speak(utterance);
  return true;
}
