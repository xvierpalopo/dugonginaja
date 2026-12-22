import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readAloud } from '../scripts/node-engine.mjs';
import { lookupLazyHanziPinyin, loadMandarinPinyinTable } from '../packages/phonetic-engine/src/g2p/chinese.ts';

test('Arabic phonology: sun-letter assimilation, long vowels, and emphatic consonants', async () => {
  assert.equal(await readAloud('السَّلَامُ عَلَيْكُمْ', 'ar'), 'as-salamu alaikum');
  assert.equal(await readAloud('الشَّمْسُ', 'ar'), 'asy-syamsu');
  assert.equal(await readAloud('الْقَمَرُ', 'ar'), 'al-qamaru');
  assert.equal(await readAloud('شُكْرًا', 'ar'), 'syukran');
});

test('Russian phonology: palatalization, iotated vowels, unstressed o reduction, and devoicing', async () => {
  assert.equal(await readAloud('спасибо', 'ru'), 'spasiba');
  assert.equal(await readAloud('хорошо', 'ru'), 'kharasyo');
  assert.equal(await readAloud('любовь', 'ru'), 'lyubof');
  assert.equal(await readAloud('привет', 'ru'), 'privyet');
});

test('Brazilian Portuguese phonology: nasal vowels, lh/nh, palatalized ti/di, and coda l', async () => {
  assert.equal(await readAloud('coração', 'pt'), 'korasaung');
  assert.equal(await readAloud('saudade', 'pt'), 'saudaji');
  assert.equal(await readAloud('noite', 'pt'), 'noici');
  assert.equal(await readAloud('sonho', 'pt'), 'sonyu');
  assert.equal(await readAloud('brasil', 'pt'), 'braziw');
});

test('Dutch phonology: digraph vowels (ij, ui, oe, eu, au) and sch/ng/ch clusters', async () => {
  assert.equal(await readAloud('goedemorgen', 'nl'), 'khudemorkhen');
  assert.equal(await readAloud('liefde', 'nl'), 'lifde');
  assert.equal(await readAloud('bloem', 'nl'), 'blum');
  assert.equal(await readAloud('huis', 'nl'), 'hois');
  assert.equal(await readAloud('kijken', 'nl'), 'keiken');
});

test('Vietnamese phonology: northern consonants (nh, ng, gi, d, tr, ph) and vowel qualities', async () => {
  assert.equal(await readAloud('xin chào', 'vi'), 'sin cau');
  assert.equal(await readAloud('cảm ơn', 'vi'), 'kam en');
  assert.equal(await readAloud('yêu thương', 'vi'), 'yeu teung');
  assert.equal(await readAloud('người', 'vi'), 'ngeui');
});

test('Capitalized lyrics are read naturally while curated proper entities stay protected', async () => {
  const enCap = (await readAloud('Heartbeat in the rain', 'en-us')).toLowerCase();
  assert.notEqual(enCap.split(' ')[0], 'heartbeat', `Line-initial English noun should be phonetically read, got: ${enCap}`);
  assert.match(await readAloud('Listening on Spotify in Paris', 'en-us'), /Spotify/);
  assert.match(await readAloud('Listening on Spotify in Paris', 'en-us'), /Paris/);
  assert.equal((await readAloud('Perdón', 'es')).toLowerCase(), 'perdon');
});

test('Compact lazy Mandarin zh_pinyin_v1.bin resolves OOV Simplified and Traditional Hanzi', async () => {
  const ok = await loadMandarinPinyinTable();
  assert.equal(ok, true);
  assert.equal(lookupLazyHanziPinyin('莎'), 'sha');
  assert.equal(lookupLazyHanziPinyin('咖'), 'ka');
  assert.equal(lookupLazyHanziPinyin('啡'), 'fei');
  assert.equal(lookupLazyHanziPinyin('愛'), 'ai');
  assert.equal(await readAloud('我愛你', 'zh'), 'wo ai ni');
  assert.equal(await readAloud('窗外的麻雀', 'zh'), 'chwang wai de ma chwe');
});

test('Compact Kuromoji preserves exact readings on multi-clause Japanese lyrics', async () => {
  const compact = (s) => s.replace(/\s+/g, '');
  assert.equal(compact(await readAloud('フェンス越しに重なっていた', 'ja')), 'fensugoshinikasanatteita');
  assert.equal(compact(await readAloud('釣られて言葉にした時', 'ja')), 'tsuraretekotobanishitatoki');
  assert.equal(compact(await readAloud('お名前は何ですか', 'ja')), 'onamaewanandesuka');
});

test('Korean possessive particle 의 reads as e while word-initial 의 stays ui', async () => {
  assert.equal(await readAloud('나의 사랑', 'ko'), 'na e sa rang');
  assert.equal(await readAloud('의사', 'ko'), 'ui sa');
});
