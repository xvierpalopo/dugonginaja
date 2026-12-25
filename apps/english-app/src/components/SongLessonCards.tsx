'use client';

import Link from 'next/link';
import { Mascot, type MascotId } from '@dugongin/mascot';
import { CourseFlag } from '@/components/CourseFlag';
import { PlayIcon } from '@/components/icons';
import { useLearning } from '@/components/providers/LearningProvider';
import { courseName } from '@/data/courses/registry';
import { SONG_WORDS, songCourse, songsFor } from '@/data/song-lessons';
import { t } from '@/lib/i18n';

const SINGERS: readonly MascotId[] = ['jejes', 'nath', 'vanvan'];

/** One tap from here to the first word of a song. No cover art: this page does not talk to YouTube. */
export function SongLessonCards({ className = '' }: { className?: string }) {
  const { accent } = useLearning();
  return (
    <ul data-testid="song-lessons" className={`grid gap-4 md:grid-cols-3 ${className}`}>
      {songsFor().map((song, i) => {
        const courseId = songCourse(song);
        return (
          <li key={song.id}>
            <Link
              href={`/lagu/${song.id}`}
              data-song={song.id}
              className="song-lesson group relative flex min-h-[172px] flex-col justify-between overflow-hidden rounded-3xl p-5 text-white"
              style={{ backgroundColor: `var(--unit-${i + 1}-bg)`, boxShadow: `0 6px 0 var(--unit-${i + 1}-lip)` }}
            >
              <span className="max-w-[calc(100%-84px)]">
                <span className="flex items-center gap-2 text-[14px] font-bold">
                  <CourseFlag courseId={courseId} accent={accent} className="h-5 w-7.5" />
                  {courseName(courseId)}
                </span>
                <span className="mt-2 block text-[24px] leading-tight font-bold">{song.title}</span>
                <span className="block text-[15px] text-white/85">{song.artist}</span>
              </span>
              <span className="flex items-end justify-between gap-3">
                <span lang={courseId} className="max-w-[calc(100%-84px)] truncate pb-1 text-[15px] font-semibold text-white/85">
                  {SONG_WORDS[song.id].slice(0, 3).map(({ word }) => word).join(' · ')}
                </span>
                <span className="tactile-white pointer-events-none inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl">
                  <PlayIcon className="h-6 w-6" />
                </span>
              </span>
              <span aria-hidden="true" className="absolute -top-1 right-1">
                <Mascot character={SINGERS[i % SINGERS.length]} state="happy" size={104} quirks={false} />
              </span>
              <span className="sr-only">{t('path.start')}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
