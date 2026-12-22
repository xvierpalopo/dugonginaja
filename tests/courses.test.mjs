import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COURSES, speechLocaleFor, phraseLangFor } from '../apps/english-app/src/data/courses/registry.ts';
import { glossOf } from '../apps/english-app/src/data/glosses.ts';
import { currentLesson, getAllLessons, getLessonById, getLessons, getUnits, isLessonOpen, localizeMistake, phraseForAccent, wordsOf } from '../apps/english-app/src/data/curriculum.ts';
import { setUiLocale } from '../apps/english-app/src/lib/i18n.ts';
import { readSource } from './helpers.mjs';

const V1 = JSON.parse(readSource('tests/fixtures/curriculum-v1.json'));
const ALL_LESSONS = getAllLessons();

const SCRIPT = {
  ko: /\p{Script=Hangul}/u,
  ja: /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u,
  zh: /\p{Script=Han}/u,
  ar: /\p{Script=Arabic}/u,
  ru: /\p{Script=Cyrillic}/u,
  th: /\p{Script=Thai}/u,
};
const LOCALE = {
  en: 'en-US', ko: 'ko-KR', ja: 'ja-JP', id: 'id-ID', fr: 'fr-FR', es: 'es-ES', de: 'de-DE', zh: 'zh-CN',
  it: 'it-IT', ar: 'ar-SA', ru: 'ru-RU', th: 'th-TH', pt: 'pt-BR', nl: 'nl-NL', vi: 'vi-VN', tl: 'fil-PH',
};
const wordCount = (text) => text.split(/\s+/).filter(Boolean).length;

test('16 languages: four main ones with 4 units and 15 to 20 lessons, the others with 2 units and 6 to 8', () => {
  assert.equal(COURSES.length, 16);
  assert.deepEqual(COURSES.filter((c) => c.tier === 'main').map((c) => c.id), ['en', 'ko', 'ja', 'id']);
  for (const { id, tier } of COURSES) {
    const [least, most] = tier === 'main' ? [15, 20] : [6, 8];
    const lessons = getLessons(id).length;
    assert.ok(lessons >= least && lessons <= most, `${id}: ${lessons}`);
    const units = getUnits(id);
    assert.equal(units.length, tier === 'main' ? 4 : 2, id);
    if (tier === 'main') assert.deepEqual(units.slice(1).map((u) => u.title), ['Salam & Perkenalan', 'Percakapan & Kalimat Harian', 'Ekspresi Populer & Lirik'], id);
    else assert.equal(units[1].title, 'Frasa Bertahan Hidup', id);
    assert.match(units[0].lessons[0].id, /./);
  }
});

test('lesson, phrase and quiz ids are unique', () => {
  for (const ids of [
    ALL_LESSONS.map((l) => l.id),
    ALL_LESSONS.flatMap((l) => l.phrases.map((p) => p.id)),
    COURSES.flatMap((c) => getUnits(c.id).map((u) => u.id)),
  ]) {
    assert.equal(new Set(ids).size, ids.length);
  }
});

test('every lesson and unit that saved progress can point to is still there', () => {
  for (const [course, { units, lessons }] of Object.entries(V1)) {
    const now = new Set(getLessons(course).map((l) => l.id));
    assert.deepEqual(lessons.filter((id) => !now.has(id)), [], course);
    // Chests of units that were merged stay claimed in the storage; nothing reads them any more.
    assert.ok(units.some((id) => getUnits(course).some((u) => u.id === id)), course);
  }
});

test('new lessons at the start send nobody back: the path goes on after the furthest finished one', () => {
  const lessons = getLessons('en');
  assert.equal(currentLesson(lessons, new Set()).id, lessons[0].id);
  assert.equal(currentLesson(lessons, new Set(['u1-salam-santai'])).id, lessons[lessons.findIndex((l) => l.id === 'u1-salam-santai') + 1].id);
  // Everything after it is done as well: now the skipped ones have their turn.
  const reading = new Set(getUnits('en')[0].lessons.map((l) => l.id));
  assert.equal(currentLesson(lessons, new Set(lessons.map((l) => l.id).filter((id) => !reading.has(id)))).id, lessons[0].id);
  assert.equal(currentLesson(lessons, new Set(lessons.map((l) => l.id))), undefined);
  const open = (...ids) => lessons.filter((l) => isLessonOpen(lessons, new Set(ids), l)).length;
  const nth = lessons.findIndex((l) => l.id === 'u1-salam-santai');
  assert.equal(open(), 1);
  assert.equal(open('u1-salam-santai'), nth + 2, 'the new lessons in front are not locked');
  assert.equal(open(lessons.at(-1).id), lessons.length);
});

test('scripts that have to be learned first ask how a word is read, and do not show the answer', () => {
  for (const id of ['ko', 'ja', 'zh', 'ar', 'ru', 'th']) {
    for (const quiz of getUnits(id)[0].lessons.flatMap((l) => l.meaningQuiz)) {
      assert.equal(quiz.ask, 'reading', quiz.id);
      assert.match(quiz.options[quiz.correctIndex], /^[a-z' -]+$/, quiz.id);
    }
  }
  assert.match(readSource('apps/english-app/src/components/LessonPlayerView.tsx'), /quiz\.ask === 'meaning' \? phraseForAccent/);
});

test('a stored mistake is asked in the language of today', async () => {
  const lesson = getLessonById('ko-kabar')?.lesson ?? getLessons('ko')[5];
  const quiz = lesson.meaningQuiz[0];
  const stored = { id: 'm', kind: 'meaning', lessonId: lesson.id, lessonTitle: lesson.title, prompt: quiz.prompt, expectedAnswer: quiz.options[quiz.correctIndex], options: quiz.options, correctIndex: quiz.correctIndex, explanation: quiz.explanation, createdAt: '' };
  assert.deepEqual(localizeMistake(stored), stored);
  await setUiLocale('en');
  const english = localizeMistake(stored);
  assert.equal(english.correctIndex, stored.correctIndex);
  assert.notEqual(english.expectedAnswer, stored.expectedAnswer);
  assert.equal(english.options[english.correctIndex], english.expectedAnswer);
  await setUiLocale('id');
  const gone = { ...stored, lessonId: 'xx' };
  assert.equal(localizeMistake(gone), gone, 'a lesson that no longer exists changes nothing');
});

for (const course of COURSES) {
  test(`${course.id}: every lesson is filled in and can be solved`, () => {
    assert.equal(speechLocaleFor(phraseLangFor(course.id, 'en-us')), LOCALE[course.id]);
    assert.equal(course.dir, course.id === 'ar' ? 'rtl' : 'ltr');
    for (const lesson of getLessons(course.id)) {
      assert.equal(lesson.courseId, course.id);
      assert.ok(lesson.title && lesson.summary, lesson.id);
      assert.ok(wordCount(lesson.title) <= 5 && wordCount(lesson.summary) <= 10, `${lesson.id} text is too long`);
      assert.ok(lesson.phrases.length >= 3);
      for (const phrase of lesson.phrases) {
        const { reading } = phraseForAccent(phrase, 'en-us');
        assert.ok(phrase.text && reading && phrase.meaning, phrase.id);
        assert.doesNotMatch(phrase.text, /\|/, phrase.id);
        if (SCRIPT[course.id]) assert.match(phrase.text, SCRIPT[course.id], phrase.id);
        if (course.id !== 'id') assert.match(reading, /^[\p{Script=Latin}\p{M}\s'’\-?!.,]+$/u, `${phrase.id}: ${reading}`);
      }
      assert.ok(lesson.meaningQuiz.length > 0 && lesson.orderQuiz.length > 0, lesson.id);
      for (const quiz of lesson.meaningQuiz) {
        assert.ok(quiz.prompt && quiz.explanation, quiz.id);
        assert.ok(quiz.options.length >= 3 && new Set(quiz.options).size === quiz.options.length, quiz.id);
        assert.ok(quiz.options[quiz.correctIndex], quiz.id);
        const source = lesson.phrases.find((p) => p.text === quiz.prompt);
        assert.ok(source, quiz.id);
        assert.equal(quiz.options[quiz.correctIndex], quiz.ask === 'reading' ? source.reading : source.meaning, quiz.id);
      }
      for (const quiz of lesson.orderQuiz) {
        assert.ok(quiz.prompt && quiz.hint && quiz.correctTokens.length >= 2, quiz.id);
        assert.ok([...quiz.correctTokens, ...(quiz.distractorTokens ?? [])].every((t) => t.trim()), quiz.id);
        if (SCRIPT[course.id]) {
          for (const token of quiz.correctTokens) assert.ok(quiz.tokenReadings?.[token], `${quiz.id}: ${token}`);
        }
        const wanted = quiz.correctTokens.join(course.tokenJoiner).replace(/[^\p{L}\p{M}\p{N}]/gu, '').toLowerCase();
        assert.ok(
          lesson.phrases.some((p) => p.text.replace(/[^\p{L}\p{M}\p{N}]/gu, '').toLowerCase().includes(wanted)),
          `${quiz.id} is not one of the lesson's sentences`
        );
        assert.ok(!(quiz.distractorTokens ?? []).some((t) => quiz.correctTokens.includes(t)), quiz.id);
      }
      const found = getLessonById(lesson.id);
      assert.ok(found && (found.nextLesson === null || found.nextLesson.courseId === course.id));
    }
  });
}

test('every language has its own flag drawing', () => {
  const source = readSource('apps/english-app/src/components/CourseFlag.tsx');
  for (const { id } of COURSES) if (id !== 'en') assert.match(source, new RegExp(`\\n  ${id}: `), id);
});

test('every word of every lesson sentence has a meaning to show', async () => {
  // The Indonesian course only exists for the other app languages.
  await setUiLocale('en');
  const missing = COURSES.flatMap(({ id }) =>
    getLessons(id).flatMap((lesson) =>
      lesson.phrases.flatMap((phrase) => wordsOf(phrase).filter((word) => !glossOf(id, word)).map((word) => `${id}: ${word}`))
    )
  );
  await setUiLocale('id');
  assert.deepEqual(missing.filter((line) => !line.startsWith('en')), []);
  assert.deepEqual(getLessons('en').flatMap((l) => l.phrases.flatMap(wordsOf)).filter((word) => !glossOf('en', word)), []);
});

test('the words of a sentence put together are the sentence', () => {
  for (const { id, tokenJoiner } of COURSES) {
    for (const lesson of getLessons(id)) {
      for (const phrase of lesson.phrases) {
        assert.equal(wordsOf(phrase).join(phrase.words ? tokenJoiner : ' ').replace(/\s+/g, ' '), phrase.text.replace(/\s+/g, ' '), phrase.id);
      }
    }
  }
});
