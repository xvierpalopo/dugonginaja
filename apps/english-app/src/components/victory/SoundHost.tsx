'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useLearning } from '@/components/providers/LearningProvider';
import { installSoundUnlock, soundEngine, type SoundEvent } from '@/lib/sound-engine';
import { onVoice } from '@/lib/speech';
import { victoryMusic } from '@/lib/victory-music';

/** What a tap sounds like. `data-sound` on the element wins; `none` keeps it quiet. */
const TAPS: readonly (readonly [string, SoundEvent])[] = [
  ['[data-lesson-node-btn], .guide-btn, [data-mascot-slot]', 'node'],
  ['.tactile-tile, .tactile-option', 'tile'],
  ['.tactile-primary, .tactile-secondary, .tactile-success, .tactile-danger, .tactile-white, .toggle', 'tap'],
];
function soundOfTap(target: EventTarget | null): SoundEvent | null {
  if (!(target instanceof Element)) return null;
  const chosen = target.closest<HTMLElement>('[data-sound]')?.dataset.sound;
  if (chosen) return chosen === 'none' ? null : (chosen as SoundEvent);
  return TAPS.find(([selector]) => target.closest(selector))?.[1] ?? null;
}

/** Keeps the sound engine and the song player in step with the settings and the voices. Mounted once. */
export function SoundHost() {
  const { prefs } = useLearning();
  const { soundLevel, victorySong } = prefs;
  const landing = usePathname() === '/';
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const uninstall = installSoundUnlock();
    const onClick = (e: MouseEvent) => {
      const event = soundOfTap(e.target);
      if (event) soundEngine.play(event);
    };
    document.addEventListener('click', onClick, true);
    return () => {
      uninstall();
      document.removeEventListener('click', onClick, true);
    };
  }, []);
  useEffect(
    () =>
      onVoice((talking) => {
        soundEngine.duck(talking);
        victoryMusic.duck(talking);
      }),
    []
  );
  useEffect(() => {
    soundEngine.setLevel(soundLevel);
    victoryMusic.configure(soundLevel, victorySong);
  }, [soundLevel, victorySong]);
  // The front page never talks to YouTube.
  useEffect(() => (landing || !host.current ? undefined : victoryMusic.mount(host.current)), [landing]);

  // Not `display: none`: browsers refuse to play what is not laid out.
  return landing ? null : <div ref={host} aria-hidden="true" className="pointer-events-none fixed bottom-0 left-0 h-px w-px overflow-hidden opacity-0" />;
}
