'use client';

import { useEffect, useRef } from 'react';
import { MASCOT_RIGS, type MascotId } from '@dugongin/mascot';
import { ArrowRight, ArrowUpRight, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { NoteIcon } from '@/components/icons';
import { useLearning } from '@/components/providers/LearningProvider';
import { useVictory } from '@/hooks/useVictory';
import { karaokeHrefForSong } from '@/lib/bridge-config';
import { songSlot } from '@/lib/song-slot';
import { VICTORY_SONGS, victoryMusic, watchUrlOf } from '@/lib/victory-music';
import { t } from '@/lib/i18n';

const CONTROL = 'inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[var(--line)] bg-[var(--surface-elevated)] text-[var(--ink-muted)] hover:text-[var(--ink)]';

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
    <section
      data-testid="song-card"
      data-source={source}
      aria-label={t('song.victory')}
      className="flex w-full flex-col-reverse gap-2 rounded-2xl border-2 border-[var(--line)] bg-[var(--surface-solid)] p-2 text-left sm:flex-row sm:items-stretch sm:gap-2.5"
    >
      {musical ? (
        // YouTube asks for 200 by 200 px at least, in plain sight: nothing lies over it and nothing cuts it.
        <div className="flex shrink-0 justify-center sm:w-[240px]">
          <div ref={slot} data-testid="song-slot" className="flex aspect-video min-h-[200px] w-full max-w-[356px] items-center justify-center bg-[var(--surface-high)]">
            {video ? null : (
              <a href={watchUrlOf(song)} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-1.5 px-4 text-[14px] font-bold text-[var(--ink-muted)] hover:text-[var(--ink)]">
                {t('song.youtube')}
                <ArrowUpRight className="h-4 w-4" strokeWidth={2.75} aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      ) : null}
      <div className="flex min-w-0 flex-1 items-center gap-2 pl-1 sm:flex-col sm:items-stretch sm:justify-between sm:gap-1 sm:py-1 sm:pl-0">
        <p data-testid="song-status" className="hidden items-center gap-1.5 text-[13px] font-bold text-[var(--ink-muted)] sm:flex">
          <NoteIcon className="h-5 w-5 shrink-0" />
          {t(source === 'song' && !still ? 'song.playing' : 'song.victory')}
        </p>
        <a href={karaokeHrefForSong(song)} target="_blank" rel="noopener noreferrer" className="block min-h-13 min-w-0 flex-1 leading-tight sm:pt-1">
          <span data-testid="song-title" className="block truncate text-[15px] font-bold sm:line-clamp-2 sm:text-[16px] sm:whitespace-normal">{song.title}</span>
          <span data-testid="song-artist" className="mt-0.5 block truncate text-[13px] text-[var(--ink-muted)] sm:line-clamp-2 sm:whitespace-normal">
            <span className="font-bold text-[var(--ink)]">{MASCOT_RIGS[character].displayName}</span> · {song.artist}
          </span>
          <span className="mt-0.5 block text-[13px] font-bold text-[var(--accent)] sm:mt-1.5">
            {t('song.karaoke')}
            {/* Joined to the last word, so the arrow never stands on a line of its own. */}
            <span className="whitespace-nowrap">
              {'\u2060\u00a0'}
              <ArrowRight className="inline h-3 w-3 align-[-1px]" strokeWidth={3} aria-hidden="true" />
            </span>
          </span>
        </a>
        <div className="flex shrink-0 gap-1.5">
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
    </section>
  );
}
