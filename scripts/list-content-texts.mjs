/**
 * The Indonesian texts that apps/english-app/src/messages/content.*.json have to translate.
 *   node --import ./scripts/ts-hooks.mjs scripts/list-content-texts.mjs [en|ja|ko]   → only what that file is missing
 */
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { DIALOGUE } from '../packages/mascot/src/dialogue.ts';
import { MASCOT_IDS, MASCOT_RIGS } from '../packages/mascot/src/types.ts';
import { textsOf } from '../apps/english-app/src/data/courses/build.ts';
import { SEEDS, getLessons, wordsOf } from '../apps/english-app/src/data/curriculum.ts';
import { GLOSSES, bareWord } from '../apps/english-app/src/data/glosses.ts';
import { songTexts } from '../apps/english-app/src/data/song-lessons.ts';
import { PARTNERS } from '../apps/english-app/src/lib/league.ts';
import { LINES } from '../apps/english-app/src/lib/loading-lines.ts';
import { ownLines, wordTexts } from '../apps/english-app/src/lib/mascot-lines.ts';

/** Every text that is shown to somebody who uses the app in this language. */
export function contentTexts(locale) {
  const courses = Object.keys(SEEDS).filter((id) => id !== locale);
  return [
    ...new Set([
      ...courses.flatMap((id) => [...textsOf(SEEDS[id]), ...songTexts(id)]),
      ...getLessons('id').flatMap((lesson) => lesson.phrases.flatMap((phrase) => wordsOf(phrase).map(bareWord))),
      ...courses.flatMap((id) => {
        const used = new Set(getLessons(id).flatMap((lesson) => lesson.phrases.flatMap((phrase) => wordsOf(phrase).map(bareWord))));
        return Object.entries(GLOSSES[id]).flatMap(([word, meaning]) => (used.has(word) ? [meaning] : []));
      }),
      ...MASCOT_IDS.flatMap((id) => [...Object.values(DIALOGUE[id]).flat(), ...ownLines(id), MASCOT_RIGS[id].role]),
      ...wordTexts(),
      ...courses.map((id) => LINES[id]),
      ...PARTNERS,
    ]),
  ].filter(Boolean);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const locale = process.argv[2];
  const done = locale ? JSON.parse(fs.readFileSync(new URL(`../apps/english-app/src/messages/content.${locale}.json`, import.meta.url), 'utf8')) : {};
  for (const text of contentTexts(locale)) if (!Object.hasOwn(done, text)) console.log(text);
}
