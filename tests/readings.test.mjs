import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readAloud } from '../scripts/node-engine.mjs';
import { EN_UNITS } from '../apps/english-app/src/data/courses/en.ts';

test('English lesson readings match the reading engine in both accents', async () => {
  for (const phrase of EN_UNITS.flatMap((u) => u.lessons.flatMap((l) => l.phrases))) {
    assert.equal(phrase.reading, await readAloud(phrase.text, 'en-us'), phrase.id);
    assert.equal(phrase.readingUk ?? phrase.reading, await readAloud(phrase.text, 'en-gb'), phrase.id);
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
