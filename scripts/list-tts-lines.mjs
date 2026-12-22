/**
 * Everything that gets a recorded voice, as JSON for scripts/generate-tts.py.
 *   node --import ./scripts/ts-hooks.mjs scripts/list-tts-lines.mjs
 */
import { DIALOGUE } from '../packages/mascot/src/dialogue.ts';
import { MASCOT_IDS } from '../packages/mascot/src/types.ts';
import { SEEDS, wordsOf } from '../apps/english-app/src/data/curriculum.ts';
import { SAMPLE_PROMPTS } from '../apps/english-app/src/data/sample-prompts.ts';
import { aboutWord, inviteLine, ownLines } from '../apps/english-app/src/lib/mascot-lines.ts';
import { clipKey } from '../apps/english-app/src/lib/voice-clips.ts';

const ENGLISH = {
  'en-us': ['en-US-JennyNeural', 'en-US-GuyNeural'],
  'en-gb': ['en-GB-SoniaNeural', 'en-GB-RyanNeural'],
};
/** Two Indonesian voices for five characters: tempo and a few hertz apart, never a cartoon voice. */
const MASCOT = {
  nath: { voice: 'id-ID-GadisNeural', rate: '+5%', pitch: '+8Hz' },
  jejes: { voice: 'id-ID-GadisNeural', rate: '+4%', pitch: '-4Hz' },
  vanvan: { voice: 'id-ID-ArdiNeural', rate: '+0%', pitch: '+0Hz' },
  zazam: { voice: 'id-ID-ArdiNeural', rate: '-8%', pitch: '-6Hz' },
  dugong: { voice: 'id-ID-GadisNeural', rate: '+10%', pitch: '+20Hz' },
};
/** Languages with songs in the main courses: the invitations name them. */
const SUNG = ['en', 'ko', 'ja'];

const phrases = SEEDS.en.flatMap((unit) => unit.lessons.flatMap((lesson) => lesson.phrases));
const sentences = [...phrases.flatMap(([text, , , , extras]) => [text, extras?.reply].filter(Boolean)), ...SAMPLE_PROMPTS];
const words = phrases.flatMap(([text]) => wordsOf({ text }));
const texts = new Map();
for (const text of [...sentences, ...words]) {
  const key = clipKey(text);
  if (!texts.has(key)) texts.set(key, key.includes(' ') ? text : key === 'i' ? 'I' : key);
}

const lines = [];
for (const [dir, voices] of Object.entries(ENGLISH)) {
  for (const [key, text] of texts) voices.forEach((voice, slot) => lines.push({ dir, key, slot, text, voice, rate: '+0%', pitch: '+0Hz' }));
}
for (const id of MASCOT_IDS) {
  const own = Object.entries(DIALOGUE[id]).flatMap(([context, all]) =>
    all.flatMap((line, count) => (line.includes('{bahasa}') ? SUNG.map((course) => inviteLine(id, context, count, course)) : [line]))
  );
  for (const text of new Set([...own, ...ownLines(id), aboutWord(id, 'en')])) lines.push({ dir: 'mascot', key: text, slot: id, text, ...MASCOT[id] });
}
console.log(JSON.stringify(lines));
