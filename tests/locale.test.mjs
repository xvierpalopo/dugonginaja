import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { contentTexts } from '../scripts/list-content-texts.mjs';
import { LOCALES, messagesOf, readSource, sourceFiles } from './helpers.mjs';

const store = new Map();
globalThis.window = {
  localStorage: { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)), removeItem: (key) => store.delete(key) },
};
const { UI_LOCALES, formatNumber, setUiLocale, t, tr, uiLocale } = await import('../apps/english-app/src/lib/i18n.ts');
const { COURSES, courseName, coursesFor, isCourseOpen, openCourse } = await import('../apps/english-app/src/data/courses/registry.ts');
const { getLessons, getUnits } = await import('../apps/english-app/src/data/curriculum.ts');
const { readingIn } = await import('../apps/english-app/src/lib/reading-script.ts');
const { DEFAULT_PREFS, sanitizePrefs } = await import('../apps/english-app/src/lib/prefs.ts');
const p = await import('../apps/english-app/src/lib/progress.ts');
const { nextMascotLine } = await import('../apps/english-app/src/lib/mascot-lines.ts');

beforeEach(async () => {
  store.clear();
  await setUiLocale('id');
});

test('four app languages with the same messages and the same blanks in each of them', () => {
  assert.deepEqual(UI_LOCALES.map(({ id }) => id), LOCALES);
  const blanks = (text) => [...text.matchAll(/\{\w+\}|<\/?[ab]>/g)].map(([m]) => m).sort();
  const original = messagesOf('id');
  for (const locale of LOCALES) {
    const own = messagesOf(locale);
    assert.deepEqual(Object.keys(own).sort(), Object.keys(original).sort(), locale);
    for (const [key, text] of Object.entries(own)) {
      assert.ok(text.trim(), `${locale} ${key}`);
      assert.deepEqual([...new Set(blanks(text))], [...new Set(blanks(original[key]))], `${locale} ${key}`);
    }
  }
});

test('every message that is used exists, and every one that exists is used', () => {
  const source = sourceFiles('apps/english-app/src').map(readSource).join('\n');
  const unused = Object.keys(messagesOf('id')).filter((key) => !source.includes(`'${key}'`) && !/^(lang\.|league\.name)/.test(key));
  assert.deepEqual(unused, []);
});

test('meanings, tips, glosses and what the mascots say are translated for every course that can be seen', () => {
  for (const locale of ['en', 'ja', 'ko']) {
    const content = JSON.parse(readSource(`apps/english-app/src/messages/content.${locale}.json`));
    const wanted = contentTexts(locale);
    assert.deepEqual(wanted.filter((text) => !content[text]), [], locale);
    for (const text of wanted) assert.deepEqual((content[text].match(/\{\w+\}/g) ?? []).sort(), (text.match(/\{\w+\}/g) ?? []).sort(), text);
  }
});

test('no course in the language of the app, in any list', () => {
  for (const locale of LOCALES) {
    assert.equal(coursesFor(locale).length, COURSES.length - 1);
    assert.equal(isCourseOpen(locale, locale), false);
    assert.notEqual(openCourse(locale, locale), locale);
    assert.ok(isCourseOpen(openCourse(locale, locale), locale));
  }
  assert.deepEqual([openCourse('id', 'id'), openCourse('id', 'en'), openCourse('en', 'en'), openCourse('fr', 'ja')], ['en', 'id', 'ko', 'fr']);
  for (const file of ['LanguageSwitcher.tsx', 'LandingLanguages.tsx']) assert.match(readSource(`apps/english-app/src/components/${file}`), /coursesFor\(uiLocale\(\)\)/, file);
  assert.match(readSource('apps/english-app/src/components/providers/LearningProvider.tsx'), /if \(isCourseOpen\(next, uiLocale\(\)\)\) setProgress/);
  assert.match(readSource('apps/english-app/src/components/LessonPlayerView.tsx'), /if \(hydrated && !open\) router\.replace\('\/learn'\)/);
});

for (const locale of LOCALES) {
  test(`${locale}: lessons have readings in its own script and answers that differ`, async () => {
    await setUiLocale(locale);
    assert.equal(uiLocale(), locale);
    const script = { id: /^[\p{Script=Latin}\p{M}\s'’\-?!.,]+$/u, en: /^[\p{Script=Latin}\p{M}\s'’\-?!.,]+$/u, ja: /^[\p{Script=Katakana}ー\s'’\-?!.,]+$/u, ko: /^[\p{Script=Hangul}\s'’\-?!.,]+$/u }[locale];
    for (const { id } of coursesFor(locale)) {
      for (const lesson of getLessons(id)) {
        for (const phrase of lesson.phrases) assert.match(phrase.reading, script, `${phrase.id}: ${phrase.reading}`);
        for (const quiz of lesson.meaningQuiz) assert.equal(new Set(quiz.options).size, 3, `${quiz.id}: ${quiz.options}`);
        assert.ok(lesson.orderQuiz[0].prompt && lesson.orderQuiz[0].hint);
      }
    }
  });
}

test('the ids of lessons and units are the same in every language, so progress survives the change', async () => {
  const ids = async (locale) => {
    await setUiLocale(locale);
    return COURSES.flatMap(({ id }) => getUnits(id).flatMap((unit) => [unit.id, ...unit.lessons.map((lesson) => lesson.id)]));
  };
  const [first, ...others] = [await ids('id'), await ids('en'), await ids('ja'), await ids('ko')];
  for (const other of others) assert.deepEqual(other, first);
});

test('readings are respelled from Indonesian spelling', () => {
  for (const [course, reading, en, ja, ko] of [
    ['ja', 'konnichiwa', 'konnichiwa', 'コンニチワ', '콘니치와'],
    ['ja', 'gakkoo', 'gakkoo', 'ガッコー', '각코오'],
    ['en', 'Syi wontid', 'Shi wontid', 'シ ウォンティド', '시 원티드'],
    ['zh', 'wo yau yi bei cha', 'wo yau yi bei cha', null, null],
    ['de', 'ikh aukh', 'ikh aukh', null, null],
  ]) {
    assert.equal(readingIn('id', course, reading), reading);
    assert.equal(readingIn('en', course, reading), en);
    if (ja) assert.equal(readingIn('ja', course, reading), ja);
    if (ko) assert.equal(readingIn('ko', course, reading), ko);
  }
});

test('texts, numbers and mascots follow the chosen language', async () => {
  assert.deepEqual([t('common.next'), tr('Tolong bantu saya.'), courseName('ko'), formatNumber(1234)], ['Lanjut', 'Tolong bantu saya.', 'Korea', '1.234']);
  await setUiLocale('en');
  assert.deepEqual([t('common.next'), tr('Tolong bantu saya.'), courseName('ko'), formatNumber(1234)], ['Continue', 'Please help me.', 'Korean', '1,234']);
  assert.equal(t('settings.targetLine', { minutes: 10, lessons: 2 }), '10 min / 2 lessons');
  assert.match(nextMascotLine('nath', 'karaoke_invite', 'ko').text, /Korean/);
  await setUiLocale('ja');
  assert.match(nextMascotLine('zazam', 'greeting', 'ko').text, /\p{Script=Hiragana}/u);
});

test('moving over: people from before the welcome screen keep everything and do not see it', () => {
  assert.deepEqual(sanitizePrefs(null), DEFAULT_PREFS);
  assert.equal(p.loadPrefs().onboarded, false, 'a first visit');
  store.set('englishapp-prefs-v1', JSON.stringify({ accent: 'en-gb', mascotId: 'dugong', courseId: 'ko' }));
  assert.deepEqual([p.loadPrefs().onboarded, p.loadPrefs().uiLocale, p.loadPrefs().courseId], [true, 'id', 'ko']);
  store.clear();
  store.set('englishapp-progress-v1', JSON.stringify({ xp: 120, completedLessonIds: ['u1-salam-santai'] }));
  assert.equal(p.loadPrefs().onboarded, true, 'the first version had no preferences');
  assert.deepEqual(p.loadLearnerProgress('en').completedLessonIds, ['u1-salam-santai']);
});

test('moving over: the Indonesian course of an Indonesian learner closes, its progress stays', () => {
  store.set('englishapp-prefs-v1', JSON.stringify({ courseId: 'id' }));
  store.set('belajar-kursus-id-v1', JSON.stringify({ xp: 80, completedLessonIds: ['id-menyapa'], claimedChestUnitIds: ['id-salam'] }));
  const before = store.get('belajar-kursus-id-v1');
  const prefs = p.loadPrefs();
  assert.equal(prefs.courseId, 'en');
  p.persistLearnerProgress({ ...p.loadLearnerProgress(prefs.courseId), xp: 5 });
  assert.equal(store.get('belajar-kursus-id-v1'), before);
  assert.deepEqual(p.loadLearnerProgress('id').completedLessonIds, ['id-menyapa']);
  assert.ok(JSON.parse(p.buildBackup()).courses.id, 'and it is part of the backup');
});

test('moving over: broken values and old backups never crash', () => {
  for (const raw of ['{', '[]', '"x"', '{"uiLocale":"xx","onboarded":"yes","courseId":7}']) {
    store.set('englishapp-prefs-v1', raw);
    const prefs = p.loadPrefs();
    assert.equal(prefs.uiLocale, 'id');
    assert.equal(typeof prefs.onboarded, 'boolean');
    assert.ok(isCourseOpen(prefs.courseId, prefs.uiLocale));
  }
  store.clear();
  const old = { app: 'dugongin-belajar', version: 1, profile: {}, courses: { ko: { xp: 40, completedLessonIds: ['ko-menyapa'] } }, prefs: { courseId: 'ko' } };
  assert.equal(p.restoreBackup(JSON.stringify(old)), true);
  assert.deepEqual([p.loadPrefs().onboarded, p.loadPrefs().courseId, p.loadLearnerProgress('ko').completedLessonIds], [true, 'ko', ['ko-menyapa']]);
});

test('welcome: first the own language, then the one to learn, and both again in the settings', () => {
  const welcome = readSource('apps/english-app/src/components/Onboarding.tsx');
  assert.match(welcome, /step === 1 \? <UiLocaleOptions[\s\S]*: <CourseOptions/);
  assert.match(welcome, /step === 1 \? go\(2\) : finishOnboarding\(wanted\)/);
  const settings = readSource('apps/english-app/src/components/SettingsView.tsx');
  assert.match(settings, /<UiLocaleSwitcher wide/);
  assert.match(settings, /<LanguageSwitcher wide/);
  assert.match(readSource('apps/english-app/src/components/layout/AppShell.tsx'), /!prefs\.onboarded[^\n]*return <Onboarding \/>/);
});
