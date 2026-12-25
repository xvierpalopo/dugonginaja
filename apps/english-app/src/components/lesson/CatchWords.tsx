'use client';

import { useEffect, useRef, useState } from 'react';
import type { SongLessonRef } from '@dugongin/bridge';
import { ArrowUpRight } from 'lucide-react';
import { CheckIcon } from '@/components/icons';
import type { SongWord } from '@/data/song-lessons';
import { t } from '@/lib/i18n';
import { soundEngine } from '@/lib/sound-engine';
import type { CourseMeta } from '@/lib/types';
import { makeYouTubePlayer, type SongPlayer } from '@/lib/victory-music';
import { heardAt } from '@/lib/word-catch';

const PLAYING = 1;

/**
 * The song itself, in the player of YouTube and in full view, with the six words under it. Catching words is
 * for fun: it pays nothing, and the way on to the quiz is open from the start.
 */
export function CatchWords({ song, words, course, readings }: { song: SongLessonRef; words: readonly SongWord[]; course: CourseMeta; readings: readonly string[] }) {
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<SongPlayer | null>(null);
  const playing = useRef(false);
  const [broken, setBroken] = useState(false);
  const [caught, setCaught] = useState<ReadonlySet<string>>(new Set());
  const [last, setLast] = useState<{ id: string; hit: boolean; n: number } | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const box = host.current;
    if (!box) return;
    let gone = false;
    let made: SongPlayer | null = null;
    void makeYouTubePlayer(
      box,
      {
        // The learner has just tapped their way here. Where the browser wants one more tap, the video waits for it.
        onReady: () => !gone && made?.playVideo(),
        onState: (state) => {
          playing.current = state === PLAYING;
        },
        onError: () => !gone && setBroken(true),
      },
      { title: `${song.title}, ${song.artist}`, videoId: song.videoId }
    )
      .then((next) => {
        if (gone) return next.destroy();
        made = next;
        player.current = next;
      })
      .catch(() => !gone && setBroken(true));
    return () => {
      gone = true;
      player.current = null;
      made?.destroy();
    };
  }, [song]);

  const tap = (word: SongWord) => {
    const at = player.current?.getCurrentTime?.() ?? 0;
    if (!broken && !playing.current && at === 0) return setMessage(t('songs.playFirst'));
    // Without a video there is nothing to listen for; the learner may sing it themselves.
    const hit = broken || heardAt(word.heard, at) >= 0;
    setLast((prev) => ({ id: word.id, hit, n: (prev?.n ?? 0) + 1 }));
    setMessage(hit ? t('songs.hit', { word: word.word.text }) : t('songs.notYet'));
    if (!hit) return;
    soundEngine.play('tile');
    setCaught((prev) => new Set(prev).add(word.id));
  };

  return (
    <div data-testid="catch-words">
      {/* As large as the screen allows with all six words still under it. */}
      <div className="relative mx-auto aspect-video min-h-[200px] w-full max-w-[clamp(356px,calc((100dvh-570px)*1.78),560px)] overflow-hidden rounded-xl bg-black">
        <div ref={host} data-testid="catch-video" className="absolute inset-0 [&>iframe]:h-full [&>iframe]:w-full" />
        {broken ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[var(--surface-high)] px-5 text-center text-[15px] text-[var(--ink)]">
            <p>{t('songs.noVideo')}</p>
            <a href={`https://www.youtube.com/watch?v=${song.videoId}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 font-bold text-[var(--accent)]">
              {t('song.youtube')}
              <ArrowUpRight className="h-4 w-4" strokeWidth={2.75} aria-hidden="true" />
            </a>
          </div>
        ) : null}
      </div>

      <div className="mt-3 flex h-6 items-center justify-between gap-3 text-[15px]">
        <p role="status" data-testid="catch-status" className="min-w-0 truncate font-medium text-[var(--ink)]">
          {message}
        </p>
        <p data-testid="catch-count" className="shrink-0 font-bold text-[var(--ink-muted)] tabular-nums">
          {t('songs.caught', { n: caught.size, all: words.length })}
        </p>
      </div>

      {/* One row where the screen is wide but low. */}
      <div className="mt-3 grid grid-cols-3 gap-2.5 sm:[@media(max-height:760px)]:grid-cols-6 sm:[@media(max-height:760px)]:gap-1.5">
        {words.map((word, i) => {
          const done = caught.has(word.id);
          const now = last?.id === word.id ? last : null;
          return (
            <button
              // A new key plays the little answer again on every tap.
              key={`${word.id}-${now?.n ?? 0}`}
              type="button"
              data-catch={word.word.text}
              data-sound="none"
              data-state={done ? 'correct' : 'default'}
              data-answered={now ? (now.hit ? 'hit' : 'miss') : undefined}
              onClick={() => tap(word)}
              className="catch-word tactile-option relative flex min-h-16 min-w-0 flex-col items-center justify-center rounded-xl px-1.5 py-2 text-center"
            >
              <span lang={course.id} dir={course.dir} className="max-w-full truncate text-[18px] leading-6 font-bold sm:[@media(max-height:760px)]:text-[16px]">{word.word.text}</span>
              {readings[i] ? <span className="max-w-full truncate text-[13px] leading-4 font-medium text-[var(--reading)]">{readings[i]}</span> : null}
              {done ? <CheckIcon className="absolute top-1.5 right-1.5 h-4 w-4 text-[var(--success)]" /> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
