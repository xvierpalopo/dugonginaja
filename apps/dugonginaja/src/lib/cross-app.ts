import { buildPracticeLink, buildSongLessonLink, normalizeBridgeSourceLang, songLessonFor } from '@dugongin/bridge';
import type { AlignedWord } from '@dugongin/phonetic-engine/types';

/** Sister app: short language lessons with the same dugong. */
export const LEARN_APP_URL =
  process.env.NEXT_PUBLIC_ENGLISH_APP_URL ||
  (process.env.NODE_ENV === 'production' ? 'https://dugongin-inggris.vercel.app' : 'http://localhost:3001');

/** Opens a word in the sister app, in the course of its own language. Null for a language without a course. */
export function practiceHrefFor(
  word: AlignedWord,
  song: { context?: string; videoId?: string | null } = {}
): string | null {
  const sourceLang = normalizeBridgeSourceLang(word.detectedLang);
  if (!sourceLang || !word.sourceText.trim()) return null;
  return buildPracticeLink(`${LEARN_APP_URL}/practice`, {
    word: word.sourceText,
    sourceLang,
    reading: word.readingText,
    origin: 'dugonginaja',
    context: song.context,
    videoId: song.videoId ?? undefined,
  });
}

/** The lesson for the song on stage, in the sister app. Null for a song without one. */
export function songLessonHrefFor(song: { videoId?: string | null; title?: string; artist?: string }): string | null {
  const lesson = songLessonFor(song);
  return lesson ? buildSongLessonLink(LEARN_APP_URL, lesson.id, 'dugonginaja') : null;
}
