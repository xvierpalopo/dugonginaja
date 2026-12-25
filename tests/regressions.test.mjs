// One test per logic bug found in phase 7G.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { readSource } from './helpers.mjs';

const store = new Map();
globalThis.window = {
  localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
};
const p = await import('../apps/english-app/src/lib/progress.ts');
const { getLessons } = await import('../apps/english-app/src/data/curriculum.ts');
const { advance, buildSteps, packLesson, skipIntros, speakStep, startRun, unpackLesson } = await import('../apps/english-app/src/lib/lesson-steps.ts');
beforeEach(() => store.clear());

const day = (n, hour = 12) => new Date(2026, 11, 7 + n, hour);
const fresh = (extra = {}) => ({ ...p.DEFAULT_PROGRESS, ...p.sanitizeProfile({}, day(0)), ...extra });
const mistake = { kind: 'meaning', lessonId: 'x', lessonTitle: 'X', prompt: 'water', expectedAnswer: 'air' };
const lesson = getLessons('en')[0];
const view = (file) => readSource(`apps/english-app/src/components/${file}`);

test('a wrong answer costs nothing: no hearts in the progress, in old backups or on any screen', () => {
  assert.equal('hearts' in p.sanitizeProfile({ hearts: 0, gems: 30 }, day(0)), false);
  const source = ['components/LessonPlayerView.tsx', 'components/ShopView.tsx', 'components/layout/AppShell.tsx', 'components/LandingLessonDemo.tsx', 'lib/progress.ts'].map((file) => readSource(`apps/english-app/src/${file}`)).join('\n');
  assert.doesNotMatch(source, /heart/i);
  const shown = JSON.parse(readSource('apps/english-app/src/messages/id.json'));
  assert.deepEqual(Object.entries(shown).filter(([, text]) => /nyawa|\bhati(mu)?\b(?!-)/i.test(text)), []);
});

test('midnight with the app open: missions, streak and league are those of the new day', () => {
  let state = p.applyLessonCompletion(fresh({ streakFreezes: 1 }), 'a', 20, 100, day(0));
  for (let i = 0; i < 5; i += 1) state = p.recordAnswer(state, true, day(0));
  const next = p.rollDay(state, day(1));
  assert.deepEqual([next.daily.date, next.daily.lessonsCompleted, next.daily.bestRow, next.streakDays], ['2026-12-08', 0, 0, 1]);
  assert.equal(p.claimDailyQuestReward(next, 'row-5', day(1)), next, 'the chest of yesterday is closed');
  const later = p.rollDay(state, day(2));
  assert.deepEqual([later.streakDays, later.streakFreezes, later.dayMarks['2026-12-08']], [1, 0, 'beku']);
  assert.equal(p.rollDay(state, day(7)).league.result.rank > 0, true, 'the week was closed');
  assert.match(view('quests/QuestList.tsx'), /if \(!claimQuest\(quest\.id\)\) return;/);
});

test('putting a mistake away pays nothing; solving it does', () => {
  const state = p.recordQuizMistake(fresh(), mistake);
  const { id } = state.mistakes[0];
  const away = p.dismissQuizMistake(state, id);
  assert.deepEqual([away.mistakes.length, away.xp, away.gems, away.league.xp], [0, state.xp, state.gems, state.league.xp]);
  assert.equal(p.resolveQuizMistake(state, id, day(0)).xp - state.xp, 5);
  assert.match(view('PracticeView.tsx'), /onClick=\{\(\) => dismissMistake\(mistake\.id\)\}/);
});

test('the backup keeps a language that only has mistakes so far', () => {
  p.persistLearnerProgress(p.recordQuizMistake({ ...p.switchCourse(p.loadLearnerProgress('en'), 'ko') }, mistake));
  const file = p.buildBackup();
  store.clear();
  assert.ok(p.restoreBackup(file));
  assert.equal(p.loadLearnerProgress('ko').mistakes.length, 1);
  assert.equal(p.loadLearnerProgress('ja').mistakes.length, 0);
});

test('the path promises the XP that a repeated lesson really gives', () => {
  assert.deepEqual([p.lessonXp(20, false), p.lessonXp(20, true)], [20, 5]);
  const done = p.applyLessonCompletion(fresh(), 'a', 20, 50, day(0));
  assert.equal(p.gainFor(done, 'a', 20, 50, 0, day(0)).total, p.lessonXp(20, true));
  assert.match(view('LearningPathView.tsx'), /lessonXp\(lesson\.xpReward, status === 'done'\)/);
});

test('a reload in the middle of a lesson goes on with the same question', () => {
  let run = skipIntros(startRun([...buildSteps(lesson), speakStep(lesson)]));
  run = advance(advance(run, 'done'), 'wrong');
  const saved = packLesson(lesson.id, { run, inARow: 0, bestRow: 1 });
  assert.deepEqual(unpackLesson(saved, lesson), { run, inARow: 0, bestRow: 1 });
  assert.equal(unpackLesson(saved, getLessons('en')[1]), null, 'another lesson starts fresh');
  for (const raw of [null, '', '{', '{}', saved.replace('"total":', '"total":-'), JSON.stringify({ ...JSON.parse(saved), queue: [['nope']] }), JSON.stringify({ ...JSON.parse(saved), queue: [] })]) {
    assert.equal(unpackLesson(raw, lesson), null, String(raw));
  }
});

test('every lesson of every language survives the round trip', () => {
  for (const id of ['en', 'ko', 'ja', 'id', 'ar', 'th']) {
    for (const item of getLessons(id)) {
      const run = startRun([...buildSteps(item), speakStep(item)]);
      assert.deepEqual(unpackLesson(packLesson(item.id, { run, inARow: 0, bestRow: 0 }), item)?.run, run, item.id);
    }
  }
});

test('a double tap never answers for the next button, and Back does not reopen a finished lesson', () => {
  const source = view('LessonPlayerView.tsx');
  assert.match(source, /performance\.now\(\) - changedAt\.current >= \(done \? DONE_GUARD_MS : TAP_GUARD_MS\)\) press\(\)/);
  assert.match(source, /prev\.includes\(index\) \? prev : \[\.\.\.prev, index\]/);
  assert.match(source, /const next = plan\?\.kind === 'review' \? home : '\/learn';[\s\S]{0,200}router\.replace\(next\)/);
  assert.doesNotMatch(source, /router\.push/);
  assert.match(source, /href=\{home\}\s+replace/);
});

test('two tabs: what one saves, the other one loads, and neither changes the language of the other', () => {
  const provider = view('providers/LearningProvider.tsx');
  assert.match(provider, /addEventListener\('storage', onStorage\)/);
  assert.match(provider, /\{ \.\.\.loadPrefs\(\), courseId: prev\.courseId, uiLocale: prev\.uiLocale \}/);
});

test('songs for a saved sentence are searched in its own language', () => {
  assert.match(view('PracticeView.tsx'), /query: item\.text,\s+sourceLang: item\.sourceLang/);
});

test('a week that ends while the league page is open still shows its result', () => {
  assert.match(view('league/LeaderboardView.tsx'), /if \(league\.result && !opened\.result\)/);
});

test('two purchases in a row: the first notice does not clear the second one early', () => {
  assert.match(view('ShopView.tsx'), /window\.clearTimeout\(noticeTimer\.current\);\s+noticeTimer\.current = window\.setTimeout\(\(\) => setNotice\(null\), 2600\)/);
});
