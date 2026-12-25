'use client';

import { SongLessonCards } from '@/components/SongLessonCards';
import { t } from '@/lib/i18n';

export function SongLessonsView() {
  return (
    <div className="flex w-full flex-col gap-5 pb-6">
      <div data-bubble-avoid="4">
        <h1 className="text-[26px] leading-tight font-bold sm:text-[30px]">{t('songs.title')}</h1>
        <p className="mt-1.5 text-[16px] text-[var(--ink-muted)]">{t('songs.note')}</p>
      </div>
      <SongLessonCards className="md:grid-cols-1" />
    </div>
  );
}
