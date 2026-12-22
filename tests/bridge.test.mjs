import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildPracticeLink, parsePracticeLink, parseKaraokeLink } from '../packages/bridge/src/index.ts';
import { practiceHrefFor } from '../apps/dugonginaja/src/lib/cross-app.ts';
import { karaokeHrefFor } from '../apps/english-app/src/lib/bridge-config.ts';
import { COURSES, courseIdOf, phraseLangFor } from '../apps/english-app/src/data/courses/registry.ts';

const word = (detectedLang, sourceText, readingText) => ({ detectedLang, sourceText, readingText });

test('a tapped word opens the course of its own language, with its reading', () => {
  for (const [lang, text, reading, course] of [
    ['en-us', 'forever', 'forever', 'en'],
    ['en-gb', 'water', 'wote', 'en'],
    ['ko', '사랑', 'sa rang', 'ko'],
    ['ja', '桜', 'sa ku ra', 'ja'],
    ['id', 'rindu', 'rindu', 'id'],
    ['fr-fr', 'toujours', 'tuzur', 'fr'],
    ['zh', '月亮', 'ywe lyang', 'zh'],
    ['th', 'รัก', 'rak', 'th'],
    ['tl', 'mahal', 'ma hal', 'tl'],
  ]) {
    const link = parsePracticeLink(practiceHrefFor(word(lang, text, reading)));
    assert.equal(link.word, text);
    assert.equal(link.reading, reading);
    assert.equal(courseIdOf(link.sourceLang), course, lang);
  }
});

test('every course can be reached, and unknown languages get no link', () => {
  for (const { id } of COURSES) {
    const lang = phraseLangFor(id, 'en-gb');
    const link = parsePracticeLink(buildPracticeLink('/practice', { word: 'a', sourceLang: lang }));
    assert.equal(courseIdOf(link.sourceLang), id);
  }
  assert.equal(practiceHrefFor(word('xx', 'a', 'a')), null);
  assert.equal(parsePracticeLink('/practice?word=a&sourceLang=xx'), null);
});

test('the way back carries the language too', () => {
  const korean = COURSES.find((c) => c.id === 'ko');
  assert.equal(parseKaraokeLink(karaokeHrefFor(korean, 'en-us')).sourceLang, 'ko');
});
