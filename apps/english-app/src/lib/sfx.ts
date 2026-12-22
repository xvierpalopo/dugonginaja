/** Short tones made on the spot, so there is no audio file to download. */
type Effect = 'correct' | 'wrong' | 'finish';

const NOTES: Record<Effect, readonly number[]> = {
  correct: [659, 880],
  wrong: [262, 208],
  finish: [523, 659, 784, 1047],
};
const NOTE_SEC = 0.11;

let context: AudioContext | null = null;

export function playEffect(effect: Effect): void {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return;
  try {
    context ??= new AudioContext();
    void context.resume();
    const start = context.currentTime + 0.01;
    NOTES[effect].forEach((frequency, i) => {
      const at = start + i * NOTE_SEC;
      const osc = context!.createOscillator();
      const gain = context!.createGain();
      osc.type = 'triangle';
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.14, at + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + NOTE_SEC * 1.7);
      osc.connect(gain).connect(context!.destination);
      osc.start(at);
      osc.stop(at + NOTE_SEC * 1.8);
    });
  } catch {
    // No sound is fine.
  }
}
