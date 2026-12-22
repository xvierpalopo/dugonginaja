import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COURSES, speechLocaleFor, phraseLangFor } from '../apps/english-app/src/data/courses/registry.ts';
import { glossOf } from '../apps/english-app/src/data/glosses.ts';
import { ALL_LESSONS, getLessonById, getLessons, getUnits, phraseForAccent, wordsOf } from '../apps/english-app/src/data/curriculum.ts';
import { readSource } from './helpers.mjs';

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

test('16 languages: four main ones with several units, every other one with at least three lessons', () => {
  assert.equal(COURSES.length, 16);
  assert.deepEqual(COURSES.filter((c) => c.tier === 'main').map((c) => c.id), ['en', 'ko', 'ja', 'id']);
  for (const { id, tier } of COURSES) {
    assert.ok(getLessons(id).length >= (tier === 'main' ? 8 : 3), id);
    assert.ok(getUnits(id).length >= (tier === 'main' ? 3 : 1), id);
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

test('English keeps the lesson ids that saved progress points to', () => {
  assert.equal(getLessons('en')[0].id, 'u1-salam-santai');
  assert.equal(getUnits('en')[0].id, 'unit-1-greetings');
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
        if (source && course.id !== 'en') {
          assert.equal(quiz.options[quiz.correctIndex], course.id === 'id' ? source.reading : source.meaning, quiz.id);
        }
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

test('every word of every lesson sentence has a meaning to show', () => {
  const missing = COURSES.flatMap(({ id }) =>
    getLessons(id).flatMap((lesson) =>
      lesson.phrases.flatMap((phrase) => wordsOf(phrase).filter((word) => !glossOf(id, word)).map((word) => `${id}: ${word}`))
    )
  );
  assert.deepEqual(missing, []);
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
