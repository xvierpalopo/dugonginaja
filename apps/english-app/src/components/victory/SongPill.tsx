'use client';

import type { MascotId } from '@dugongin/mascot';
import { ArrowRight, ArrowUpRight, Volume2, VolumeX } from 'lucide-react';
import { NoteIcon } from '@/components/icons';
import { useVictory } from '@/hooks/useVictory';
import { karaokeHrefForSong } from '@/lib/bridge-config';
import { VICTORY_SONGS, victoryMusic, watchUrlOf } from '@/lib/victory-music';

/** The song of the character: sing it, watch it, or make it quiet. */
export function SongPill({ character }: { character: MascotId }) {
  const { source, muted } = useVictory();
  const song = VICTORY_SONGS[character];
  const Speaker = muted ? VolumeX : Volume2;
  return (
    <div className="flex w-full flex-col items-center">
    <div data-testid="song-pill" data-source={source} className="flex w-full items-center gap-0.5 rounded-2xl border-2 border-[var(--line)] py-0.5 pr-1 pl-3">
      <a
        href={karaokeHrefForSong(song)}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 text-left"
      >
        <NoteIcon className="h-6 w-6 shrink-0" />
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-[15px] font-bold">{song.title}</span>
          <span className="mt-0.5 flex items-center gap-1 text-[13px] font-bold whitespace-nowrap text-[var(--accent)]">
            Karaoke di DugonginAja
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
          </span>
        </span>
      </a>
      <button
        type="button"
        data-testid="song-mute"
        aria-pressed={muted}
        aria-label={muted ? 'Nyalakan lagu' : 'Bisukan lagu'}
        onClick={() => victoryMusic.setMuted(!muted)}
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink)]"
      >
        <Speaker className="h-5.5 w-5.5" aria-hidden="true" />
      </button>
    </div>
      <a
        href={watchUrlOf(song)}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center gap-1 px-2 text-[14px] font-bold text-[var(--ink-muted)] hover:text-[var(--ink)]"
      >
        Putar di YouTube
        <ArrowUpRight className="h-4 w-4" strokeWidth={2.75} aria-hidden="true" />
      </a>
    </div>
  );
}
