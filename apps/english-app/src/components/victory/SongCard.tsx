'use client';

import { useEffect, useRef } from 'react';
import type { MascotId } from '@dugongin/mascot';
import { ArrowRight, ArrowUpRight, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { NoteIcon } from '@/components/icons';
import { useLearning } from '@/components/providers/LearningProvider';
import { useVictory } from '@/hooks/useVictory';
import { karaokeHrefForSong } from '@/lib/bridge-config';
import { songSlot } from '@/lib/song-slot';
import { VICTORY_SONGS, victoryMusic, watchUrlOf } from '@/lib/victory-music';
import { t } from '@/lib/i18n';

const CONTROL = 'inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink)]';

/** The song of the character: the video itself, a way to hold or mute it, and the karaoke. */
export function SongCard({ character }: { character: MascotId }) {
  const { prefs } = useLearning();
  const { source, muted, paused, phase, video } = useVictory();
  const slot = useRef<HTMLDivElement>(null);
  const musical = prefs.victorySong && prefs.soundLevel !== 'off';
  const song = VICTORY_SONGS[character];
  const Speaker = muted ? VolumeX : Volume2;
  const still = paused || phase === 'done';

  // The player lives in SoundHost, because an iframe that moves in the page starts over. It lies down here.
  useEffect(() => {
    const el = slot.current;
    if (!el) return;
    const before = songSlot.get();
    songSlot.set(el);
    return () => {
      if (songSlot.get() === el) songSlot.set(before?.isConnected ? before : null);
    };
  }, [musical]);

  return (
    <div data-testid="song-card" data-source={source} className="w-full overflow-hidden rounded-2xl border-2 border-[var(--line)] bg-[var(--bg)]">
      {musical ? (
        <div ref={slot} data-testid="song-slot" className="mx-auto flex aspect-video min-h-[200px] w-full max-w-[356px] items-center justify-center bg-[var(--surface-solid)]">
          {video ? null : (
            <a href={watchUrlOf(song)} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-1.5 px-4 text-[14px] font-bold text-[var(--ink-muted)] hover:text-[var(--ink)]">
              {t('song.youtube')}
              <ArrowUpRight className="h-4 w-4" strokeWidth={2.75} aria-hidden="true" />
            </a>
          )}
        </div>
      ) : null}
      <div className="flex w-full items-center pr-1 pl-3">
        <a href={karaokeHrefForSong(song)} target="_blank" rel="noopener noreferrer" className="flex min-h-13 min-w-0 flex-1 items-center gap-2.5 text-left">
          <NoteIcon className="h-7 w-7 shrink-0" />
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[15px] font-bold">{song.title}</span>
            <span className="mt-0.5 flex items-center gap-1 text-[13px] font-bold whitespace-nowrap text-[var(--accent)]">
              {t('song.karaoke')}
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
            </span>
          </span>
        </a>
        <button
          type="button"
          data-testid="song-pause"
          aria-label={t(phase === 'done' ? 'song.replay' : paused ? 'song.resume' : 'song.pause')}
          onClick={() => victoryMusic.setPaused(!still)}
          className={CONTROL}
        >
          {still ? <Play className="h-6 w-6 fill-current" aria-hidden="true" /> : <Pause className="h-6 w-6 fill-current" aria-hidden="true" />}
        </button>
        {musical ? (
          <button
            type="button"
            data-testid="song-mute"
            aria-pressed={muted}
            aria-label={t(muted ? 'song.unmute' : 'song.mute')}
            onClick={() => victoryMusic.setMuted(!muted)}
            className={CONTROL}
          >
            <Speaker className="h-6 w-6" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </div>
  );
}
