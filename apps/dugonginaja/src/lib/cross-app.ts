import { buildPracticeLink } from '@dugongin/bridge';
import type { AlignedWord } from '@dugongin/phonetic-engine/types';

/** Sister app: short language lessons with the same dugong. */
export const LEARN_APP_URL =
  process.env.NEXT_PUBLIC_ENGLISH_APP_URL || 'https://dugongin-inggris.vercel.app';

/** Opens an English word in the sister app's practice page. Other languages have no word practice there. */
export function practiceHrefFor(
  word: AlignedWord,
  song: { context?: string; videoId?: string | null } = {}
): string | null {
  if (word.detectedLang !== 'en-us' && word.detectedLang !== 'en-gb') return null;
  return buildPracticeLink(`${LEARN_APP_URL}/practice`, {
    word: word.sourceText,
    sourceLang: word.detectedLang,
    reading: word.readingText,
    origin: 'dugonginaja',
    context: song.context,
    videoId: song.videoId ?? undefined,
  });
}
