'use client';

import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { useLearning } from '@/components/providers/LearningProvider';
import { useVictory } from '@/hooks/useVictory';
import { followSlot, songSlot } from '@/lib/song-slot';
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
  const frame = useRef<HTMLDivElement>(null);
  const { id, video } = useVictory();
  const slot = useSyncExternalStore(songSlot.subscribe, songSlot.get, () => null);
  const shown = Boolean(slot && video && id && !landing);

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
      onVoice((talking) => soundEngine.duck(talking)),
    []
  );
  useEffect(() => {
    soundEngine.setLevel(soundLevel);
    victoryMusic.configure(soundLevel, victorySong);
  }, [soundLevel, victorySong]);
  // The front page never talks to YouTube.
  useEffect(() => (landing || !host.current ? undefined : victoryMusic.mount(host.current)), [landing]);

  // Before the first paint of the finish screen, so the video never flashes in a corner.
  useLayoutEffect(() => (shown && slot && frame.current ? followSlot(frame.current, slot) : undefined), [shown, slot]);

  // While a lesson is under way the player only holds the song ready: laid out at full size, but not to be seen.
  return landing ? null : (
    <div
      ref={frame}
      data-testid="song-frame"
      data-shown={shown ? '' : undefined}
      inert={!shown}
      className={`song-frame fixed top-0 left-0 h-[200px] w-[356px] max-w-full overflow-hidden ${shown ? 'z-[55]' : 'pointer-events-none -z-10 opacity-0'}`}
    >
      <div ref={host} className="h-full w-full" />
    </div>
  );
}
