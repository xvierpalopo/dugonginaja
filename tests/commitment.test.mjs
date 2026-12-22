import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { readSource } from './helpers.mjs';

const store = new Map();
globalThis.window = {
  localStorage: {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  },
};
const c = await import('../apps/english-app/src/lib/commitment.ts');
const p = await import('../apps/english-app/src/lib/progress.ts');
const { DEFAULT_PREFS, sanitizePrefs } = await import('../apps/english-app/src/lib/prefs.ts');

beforeEach(() => store.clear());

/** Noon on day n; day 0 is Monday 7 December 2026. */
const day = (n) => new Date(2026, 11, 7 + n, 12);
const fresh = (extra = {}) => ({ ...p.DEFAULT_PROGRESS, ...p.sanitizeProfile({}, day(0)), xp: 500, ...extra });
const study = (state, n) => p.applyLessonCompletion(state, `pelajaran-${n}`, 40, 80, day(n));
/** Close the app and open it again on day n. */
const reopen = (state, n) => ({ ...state, ...p.sanitizeProfile(JSON.parse(JSON.stringify(state)), day(n)) });
const run = (state, from, to) => {
  for (let n = from; n <= to; n += 1) state = study(reopen(state, n), n);
  return state;
};
const now = (state) => state.commitment.current;

test('the prizes are exactly the ones that are promised', () => {
  const table = (mode) => c.COMMITMENT_DAYS.map((d) => Object.values(c.prizeOf(mode, d)));
  assert.deepEqual(table('apresiasi'), [[100, 1, 0], [250, 1, 0], [600, 2, 0], [1000, 3, 0]]);
  assert.deepEqual(table('taruhan'), [[100, 1, 50], [250, 2, 100], [600, 2, 200], [1000, 3, 300]]);
  assert.equal(c.prizeText('apresiasi', 7), '+100 XP, 1 Beku Streak, dan lencana');
  assert.equal(c.prizeText('taruhan', 14), '+250 XP dan 2 Beku Streak');
  assert.equal(c.prizeText('taruhan', 50), '+1.000 XP, 3 Beku Streak, dan gelar Dugong Setia');
  assert.deepEqual(c.COMMITMENT_DAYS.map(c.nextDays), [14, 30, 50, 50]);
});

test('Apresiasi, 7 days: counts one lesson a day, pays once, and gives a badge', () => {
  let state = p.startCommitment(study(fresh(), 0), 7, 'apresiasi', day(0));
  assert.deepEqual([now(state).kept, now(state).status], [1, 'active'], 'today was already done');
  state = study(state, 0);
  assert.equal(now(state).kept, 1, 'a second lesson on the same day adds nothing');
  state = run(state, 1, 5);
  assert.equal(p.claimCommitment(state, day(5)), state, 'nothing to take early');
  state = run(state, 6, 6);
  assert.deepEqual([now(state).kept, now(state).status], [7, 'won']);
  // It waits for the learner, however long that takes.
  const waiting = reopen(state, 12);
  assert.equal(now(waiting).status, 'won');
  const paid = p.claimCommitment(state, day(6));
  assert.equal(paid.xp - state.xp, 100);
  assert.equal(paid.league.xp - state.league.xp, 100);
  assert.equal(paid.streakFreezes, 1);
  assert.deepEqual([paid.commitment.current, paid.commitment.medals, paid.commitment.loyal], [null, [7], false]);
  assert.equal(p.claimCommitment(paid, day(6)), paid);
});

test('Taruhan: the stake leaves at the start and comes back inside the prize', () => {
  const before = study(fresh(), 0);
  let state = p.startCommitment(before, 14, 'taruhan', day(0));
  assert.equal(before.xp - state.xp, 100);
  assert.equal(state.league.xp, before.league.xp, 'the ranking of this week is not touched');
  state = run(state, 1, 13);
  const paid = p.claimCommitment(state, day(13));
  assert.equal(paid.xp - state.xp, 250);
  assert.equal(paid.streakFreezes, 2);
  assert.deepEqual(paid.commitment.medals, [], 'badges belong to Apresiasi');
});

test('Taruhan needs enough XP, and nobody can start twice', () => {
  const poor = fresh({ xp: 49 });
  assert.equal(p.startCommitment(poor, 7, 'taruhan', day(0)), poor);
  assert.ok(now(p.startCommitment(poor, 7, 'apresiasi', day(0))));
  const running = p.startCommitment(fresh({ xp: 50 }), 7, 'taruhan', day(0));
  assert.equal(running.xp, 0);
  assert.equal(p.startCommitment(running, 14, 'apresiasi', day(0)), running);
});

test('one missed day: a Beku Streak is used by itself, once, for streak and promise together', () => {
  for (const reload of [true, false]) {
    let state = { ...study(fresh(), 0), streakFreezes: 1 };
    state = run(p.startCommitment(state, 7, 'taruhan', day(0)), 1, 2);
    // Nothing on day 3. The app was closed, or stayed open all night.
    state = study(reload ? reopen(state, 4) : state, 4);
    assert.deepEqual([now(state).status, now(state).kept, now(state).saved, state.streakFreezes, state.streakDays], ['active', 4, 1, 0, 4]);
    state = run(state, 5, 7);
    assert.equal(now(state).status, 'won', 'a frozen day is saved, not counted');
  }
});

test('two missed days need two of them', () => {
  const base = p.startCommitment(study(fresh(), 0), 7, 'apresiasi', day(0));
  const two = reopen({ ...base, streakFreezes: 3 }, 3);
  assert.deepEqual([now(two).status, two.streakFreezes, two.streakDays], ['active', 1, 1]);
  const one = reopen({ ...base, streakFreezes: 1 }, 3);
  assert.deepEqual([now(one).status, one.streakFreezes, one.streakDays], ['broken', 1, 0]);
});

test('broken without a Beku Streak: only the stake is gone, and starting over is one tap', () => {
  const start = p.startCommitment(study(fresh(), 0), 7, 'taruhan', day(0));
  const broken = reopen(run(start, 1, 2), 5);
  assert.deepEqual([now(broken).status, now(broken).kept, broken.streakDays], ['broken', 3, 0]);
  assert.equal(broken.xp, run(start, 1, 2).xp, 'no second penalty');
  assert.equal(p.claimCommitment(broken, day(5)), broken);
  const again = p.startCommitment(broken, 7, 'apresiasi', day(5));
  assert.deepEqual([now(again).status, now(again).kept], ['active', 0]);
  const read = p.dismissCommitment(broken);
  assert.equal(read.commitment.current, null);
  assert.equal(p.dismissCommitment(read), read);
  // Apresiasi takes nothing at all.
  const kind = p.startCommitment(study(fresh(), 0), 30, 'apresiasi', day(0));
  assert.equal(reopen(kind, 4).xp, kind.xp);
});

test('started before today’s lesson: today is free, tomorrow counts', () => {
  const state = p.startCommitment(fresh(), 7, 'apresiasi', day(0));
  assert.equal(now(state).kept, 0);
  assert.equal(now(study(state, 0)).kept, 1);
  assert.equal(now(study(reopen(state, 1), 1)).kept, 1);
  assert.equal(now(reopen(state, 2)).status, 'broken');
});

test('the ladder 7, 14, 30, 50 ends with the title Dugong Setia', () => {
  let state = study(fresh(), 0);
  let n = 0;
  let days = 7;
  for (const want of [7, 14, 30, 50]) {
    assert.equal(days, want);
    state = p.startCommitment(state, days, 'apresiasi', day(n));
    state = run(state, n + 1, n + days - 1);
    n += days - 1;
    assert.equal(now(state).status, 'won', `${days}`);
    state = p.claimCommitment(state, day(n));
    days = c.nextDays(days);
  }
  assert.deepEqual([state.commitment.medals, state.commitment.loyal, state.streakFreezes], [[7, 14, 30], true, 7]);
});

test('rewards may lift Beku Streak above what the shop sells, and survive a reload', () => {
  const rich = reopen(study(fresh({ streakFreezes: 3, gems: 500 }), 0), 0);
  assert.equal(rich.streakFreezes, 3);
  assert.equal(p.buyStreakFreeze(rich), rich);
});

test('broken or edited storage never breaks the app', () => {
  const today = '2026-12-07';
  for (const raw of [null, 'x', [], { current: 5 }, { current: { days: 9, mode: 'taruhan', anchor: today } }, { current: { days: 7, mode: 'apa', anchor: today } }, { current: { days: 7, mode: 'taruhan', anchor: 'kemarin' } }]) {
    assert.deepEqual(c.sanitizeCommitment(raw, today), c.emptyCommitment());
  }
  const ahead = c.sanitizeCommitment({ current: { days: 7, mode: 'apresiasi', kept: 2.9, anchor: '2027-05-01', saved: -4 }, medals: [7, 7, 50, 'x'] }, today);
  assert.deepEqual([ahead.current.anchor, ahead.current.kept, ahead.current.saved, ahead.medals], [today, 2, 0, [7]]);
});

test('offered once', () => {
  const state = fresh();
  assert.equal(state.commitment.offered, false);
  assert.equal(p.dismissCommitment(state).commitment.offered, true);
  assert.equal(p.startCommitment(state, 7, 'apresiasi', day(0)).commitment.offered, true);
  const lesson = readSource('apps/english-app/src/components/LessonPlayerView.tsx');
  assert.match(lesson, /!progress\.commitment\.offered && !progress\.commitment\.current\) openStreakSheet\(\)/);
});

test('the sheet leads with 7 days of Apresiasi, and says what a bet can cost', () => {
  const sheet = readSource('apps/english-app/src/components/streak/StreakSheet.tsx');
  assert.match(sheet, /useState<CommitmentMode>\('apresiasi'\)/);
  assert.match(sheet, /days === 7 \? 'Paling sering dipilih'/);
  assert.match(sheet, /XP itu hangus/);
  assert.match(sheet, /Nanti dulu/);
  assert.match(readSource('apps/english-app/src/lib/streak-sheet.ts'), /days: CommitmentDays = 7/);
});

/* ---------- Opsi belajar ---------- */

test('preferences: defaults, old switch, nonsense', () => {
  assert.deepEqual(sanitizePrefs(null), DEFAULT_PREFS);
  const old = sanitizePrefs({ accent: 'en-gb', mascotId: 'dugong', courseId: 'ko', sound: false });
  assert.deepEqual([old.accent, old.mascotId, old.courseId, old.soundLevel, old.listening, old.speaking], ['en-gb', 'dugong', 'ko', 'off', false, true]);
  assert.deepEqual(sanitizePrefs({ accent: 'fr', mascotId: 'x', courseId: 'xx', soundLevel: 'loud', slowVoice: 'yes' }), DEFAULT_PREFS);
  const mine = { ...DEFAULT_PREFS, showReading: false, showMeaning: false, soundLevel: 'soft', victorySong: false, slowVoice: true, speaking: false };
  assert.deepEqual(sanitizePrefs(JSON.parse(JSON.stringify(mine))), mine);
});

test('the backup file carries preferences, target and promise; an old file keeps the preferences here', () => {
  const mine = { ...DEFAULT_PREFS, mascotId: 'zazam', soundLevel: 'soft', showMeaning: false };
  p.savePrefs(mine);
  const today = new Date();
  p.persistLearnerProgress(p.startCommitment({ ...p.loadLearnerProgress('en'), xp: 80, dailyLessons: 4 }, 7, 'taruhan', today));
  const file = p.buildBackup(today);
  store.clear();
  assert.equal(p.restoreBackup(file, today), true);
  const back = p.loadLearnerProgress('en', today);
  assert.deepEqual(p.loadPrefs(), mine);
  assert.deepEqual([back.dailyLessons, back.xp, back.commitment.current.mode], [4, 30, 'taruhan']);
  const { prefs: _prefs, ...older } = JSON.parse(file);
  p.savePrefs({ ...mine, mascotId: 'nath' });
  assert.equal(p.restoreBackup(JSON.stringify(older), today), true);
  assert.equal(p.loadPrefs().mascotId, 'nath');
});

test('every option reaches the lesson, and a refused microphone never traps anybody', () => {
  const lesson = readSource('apps/english-app/src/components/LessonPlayerView.tsx');
  for (const rule of [/!speaking \|\| !getSpeechRecognitionCtor/, /!listening \|\| step/, /showReading \? reading/, /showMeaning \? current/, /slowVoice \? SLOW : 1/, /!heard && !micBlocked/, /'not-allowed'/]) assert.match(lesson, rule);
  const settings = readSource('apps/english-app/src/components/SettingsView.tsx');
  assert.match(settings, /title="Belajar & Suara"/);
  assert.match(settings, /course\.id === 'en' \? \(\s+<Row title="Aksen"/);
});
