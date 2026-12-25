import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

const store = new Map();
globalThis.window = {
  localStorage: {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  },
};
const p = await import('../apps/english-app/src/lib/progress.ts');
const { pickVoice } = await import('../apps/english-app/src/lib/speech.ts');
const { computeWordMatchScore } = await import('../apps/english-app/src/lib/word-match.ts');

beforeEach(() => store.clear());

const finish = (progress, lessonId, xp = 40) => {
  const next = p.applyLessonCompletion(progress, lessonId, xp, 100);
  const result = next.progress ?? next;
  p.persistLearnerProgress(result);
  return result;
};

test('each language keeps its own XP and lessons; gems and streak are shared', () => {
  let state = finish(p.loadLearnerProgress('en'), 'u1-salam-santai');
  const english = state.xp;
  const gems = state.gems;
  assert.ok(english > 0 && gems > 0);

  state = p.switchCourse(state, 'ko');
  assert.deepEqual([state.courseId, state.xp, state.completedLessonIds.length], ['ko', 0, 0]);
  assert.equal(state.gems, gems);
  assert.equal(state.streakDays, 1);

  state = finish(state, 'ko-menyapa');
  assert.deepEqual(state.completedLessonIds, ['ko-menyapa']);

  state = p.switchCourse(state, 'en');
  assert.equal(state.xp, english);
  assert.deepEqual(state.completedLessonIds, ['u1-salam-santai']);
  assert.deepEqual(p.loadLearnerProgress('ko').completedLessonIds, ['ko-menyapa']);
});

test('progress from the English-only version moves to English and the old copy stays', () => {
  const old = JSON.stringify({
    xp: 120, gems: 75, hearts: 4, streakDays: 0, completedLessonIds: ['u1-salam-santai'],
    savedPhrases: [{ id: 'a', text: 'water', sourceLang: 'en-gb', savedAt: '2026-12-01' }],
    profileName: 'Sari',
  });
  store.set(p.LEGACY_PROGRESS_KEY, old);
  const english = p.loadLearnerProgress('en');
  assert.deepEqual(
    [english.xp, english.gems, 'hearts' in english, english.profileName, english.savedPhrases.length],
    [120, 75, false, 'Sari', 1]
  );
  assert.equal(p.loadLearnerProgress('ja').xp, 0);
  p.persistLearnerProgress(english);
  assert.equal(store.get(p.LEGACY_PROGRESS_KEY), old);
});

test('backup file brings every language back, and other files change nothing', () => {
  finish(p.switchCourse(finish(p.loadLearnerProgress('en'), 'u1-salam-santai'), 'ar'), 'ar-menyapa');
  const backup = p.buildBackup();
  store.clear();
  assert.equal(p.restoreBackup('{"hello":1}'), false);
  assert.equal(p.restoreBackup('not json'), false);
  assert.equal(store.size, 0);
  assert.equal(p.restoreBackup(backup), true);
  assert.deepEqual(p.loadLearnerProgress('en').completedLessonIds, ['u1-salam-santai']);
  assert.deepEqual(p.loadLearnerProgress('ar').completedLessonIds, ['ar-menyapa']);
});

test('broken storage falls back to a fresh start', () => {
  store.set(p.PROFILE_STORAGE_KEY, '{oops');
  store.set(p.courseStorageKey('en'), '[]');
  const state = p.loadLearnerProgress('en');
  assert.deepEqual([state.xp, 'hearts' in state, state.dailyLessons], [0, false, 2]);
});

test('the daily target drives the first mission: 1, 2, 3 or 4 lessons', () => {
  const daily = { ...p.loadLearnerProgress('en').daily, lessonsCompleted: 2 };
  const first = (lessons) => p.getDailyQuestDefs(daily, lessons)[0];
  assert.deepEqual(p.DAILY_LESSONS.map((n) => first(n).completed), [true, true, false, false]);
  assert.deepEqual(p.DAILY_LESSONS.map((n) => first(n).target), [1, 2, 3, 4]);
  assert.match(first(4).title, /4 pelajaran atau lebih/);
});

test('a target that was saved in XP becomes the same pace in lessons', () => {
  assert.deepEqual([20, 40, 60, 999].map((dailyTargetXp) => p.sanitizeProfile({ dailyTargetXp }).dailyLessons), [1, 2, 3, 2]);
  assert.equal(p.sanitizeProfile({ dailyTargetXp: 20, dailyLessons: 4 }).dailyLessons, 4);
});

test('voices: exact language first, old Android codes, never Cantonese for Mandarin', () => {
  const v = (...langs) => langs.map((lang) => ({ lang }));
  assert.equal(pickVoice(v('ko_KR'), 'ko-KR')?.lang, 'ko_KR');
  assert.equal(pickVoice(v('in-ID'), 'id-ID')?.lang, 'in-ID');
  assert.equal(pickVoice(v('tl-PH'), 'fil-PH')?.lang, 'tl-PH');
  assert.equal(pickVoice(v('pt-PT'), 'pt-BR')?.lang, 'pt-PT');
  assert.equal(pickVoice(v('zh-HK'), 'zh-CN'), null);
  assert.equal(pickVoice(v('zh-HK', 'zh-TW'), 'zh-CN')?.lang, 'zh-TW');
  assert.equal(pickVoice(v('en-US'), 'ar-SA'), null);
});

test('speech check works in scripts without spaces and ignores Arabic vowel signs', () => {
  assert.equal(computeWordMatchScore('Nice to meet you.', 'nice to meet you').percent, 100);
  assert.deepEqual(computeWordMatchScore('Nice to meet you.', 'nice to you').missedWords, ['meet']);
  assert.equal(computeWordMatchScore('コーヒーをください', 'コーヒーをください').percent, 100);
  assert.equal(computeWordMatchScore('شكرًا جزيلًا', 'شكرا جزيلا').percent, 100);
  assert.equal(computeWordMatchScore('안녕하세요', '').percent, 0);
});
