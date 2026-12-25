import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readAloud } from '../scripts/node-engine.mjs';
import { EN_UNITS } from '../apps/english-app/src/data/courses/en.ts';
import { KO_UNITS } from '../apps/english-app/src/data/courses/ko.ts';
import { MORE_UNITS } from '../apps/english-app/src/data/courses/more.ts';
import { SONG_WORDS } from '../apps/english-app/src/data/song-lessons.ts';
import { CURATED_CATALOG } from '../apps/dugonginaja/src/lib/recommendations/catalog.ts';
import { scoreLines } from '../ml-training/eval_16lang.mjs';

test('English lesson readings match the reading engine in both accents', async () => {
  for (const { slug, phrases } of EN_UNITS.flatMap((u) => u.lessons)) {
    for (const [text, reading] of phrases) {
      // Long vowels are only written out where they are the subject of the lesson.
      const [us, uk] = (typeof reading === 'string' ? [reading, reading] : reading).map((r) => (slug === 'vokal' ? r.replace(/ii/g, 'i') : r));
      assert.equal(us, await readAloud(text, 'en-us'), text);
      assert.equal(uk, await readAloud(text, 'en-gb'), text);
    }
  }
});

test('the lesson about long and short vowels shows the difference', () => {
  const lesson = EN_UNITS.flatMap((u) => u.lessons).find(({ slug }) => slug === 'vokal');
  const read = new Map(lesson.phrases.flatMap(([text, reading]) => {
    const words = reading.toLowerCase().replace(/\./g, '').split(' ');
    return text.toLowerCase().replace(/\./g, '').split(' ').map((word, i) => [word, words[i]]);
  }));
  assert.deepEqual(['sit', 'seat', 'ship', 'cheap', 'cat', 'cup'].map((word) => read.get(word)), ['sit', 'siit', 'syip', 'ciip', 'ket', 'kap']);
});

test('Korean ㅡ is written “eu” in lessons, on the song cards and on the karaoke stage', async () => {
  assert.equal(await readAloud('너는 나는', 'ko'), 'no neun na neun');
  assert.equal(await readAloud('음악 를', 'ko'), 'eu mak reul');
  const cards = CURATED_CATALOG.filter(({ lang }) => lang === 'ko').map(({ previewLine }) => previewLine).join(' ');
  assert.match(cards, /\bneun\b/);
  const lessons = KO_UNITS.flatMap((u) => u.lessons.flatMap((l) => l.phrases));
  for (const [text, reading] of lessons.filter(([text]) => /는(\s|$)/.test(text))) assert.match(reading, /neun\b/, text);
  assert.doesNotMatch([cards, ...lessons.map(([, reading]) => reading)].join(' '), /\w*nun\b/);
});

test('words and sentences of the song lessons are read like the karaoke', async () => {
  const bare = (text) => text.toLowerCase().replace(/[^\p{L}]/gu, '');
  for (const { word, reading, sentence: [text, sound] } of SONG_WORDS['ko-blueming']) {
    assert.equal(bare(reading), bare(await readAloud(word, 'ko')), word);
    assert.equal(bare(sound), bare(await readAloud(text.replace(/[[\]]/g, ''), 'ko')), text);
  }
  for (const { word, reading, sentence } of SONG_WORDS['en-yellow']) {
    for (const [own, sound] of [[word, reading], [sentence[0].replace(/[[\]]/g, ''), sentence[1]]]) {
      const [us, uk] = typeof sound === 'string' ? [sound, sound] : sound;
      assert.equal(bare(us), bare(await readAloud(own, 'en-us')), own);
      assert.equal(bare(uk), bare(await readAloud(own, 'en-gb')), own);
    }
  }
});

test('Mandarin words outside our own table are still read in full', async () => {
  for (const [text, reading] of [
    ['我叫莎拉', 'wo jyau sya la'],
    ['我要一杯咖啡', 'wo yau yi bei ka fei'],
    ['谁把你的心弄丢了', 'sywei ba ni de syin nong dyu le'],
    ['睡觉', 'sywei jyau'],
  ]) {
    assert.equal(await readAloud(text, 'zh'), reading);
  }
});

const letters = (text) => text.toLowerCase().replace(/[^\p{L}\s]/gu, '').replace(/\s+/g, ' ').trim();

test('French, Spanish, German and Italian lessons read like the karaoke', async () => {
  for (const [course, lang] of [['fr', 'fr-fr'], ['es', 'es'], ['de', 'de'], ['it', 'it']]) {
    for (const [text, reading] of MORE_UNITS[course].flatMap((u) => u.lessons.flatMap((l) => l.phrases))) {
      assert.equal(reading, letters(await readAloud(text, lang)), text);
    }
  }
});

test('capitals: ordinary first words and German nouns are read, listed names are kept', async () => {
  for (const [text, lang, expected] of [
    ['Demain peut-être', 'fr-fr', 'demeng'],
    ['Perdón', 'es', 'perdon'],
    ['Pioggia e vento', 'it', 'pyojja e vento'],
    ['Die Straße ist lang', 'de', 'di sytrase ist lang'],
  ]) {
    const read = letters(await readAloud(text, lang));
    assert.ok(read.startsWith(expected), `${text}: ${read}`);
  }
  assert.match(await readAloud('Paris est grande', 'fr-fr'), /^Paris/);
});

test('何 is “nan” before d, t and n sounds', async () => {
  assert.match((await readAloud('お名前は何ですか', 'ja')).replace(/\s/g, ''), /onamaewanandesuka/);
});

/** Lines right before Phase 6, out of 12 (4 for Indonesian). Total 105 of 136. */
const BEFORE = { 'en-us': 7, 'en-gb': 6, 'fr-fr': 7, de: 10, es: 12, it: 8, ko: 11, ja: 11, zh: 9, th: 11, tl: 9, id: 4 };

test('lyric-line benchmark: better overall, worse in no language', async () => {
  const stats = await scoreLines();
  let total = 0;
  for (const [lang, before] of Object.entries(BEFORE)) {
    assert.ok(stats[lang].linesOk >= before, `${lang}: ${stats[lang].linesOk} of ${stats[lang].lines}`);
    total += stats[lang].linesOk;
  }
  assert.ok(total >= 118, `total ${total}`);
});
