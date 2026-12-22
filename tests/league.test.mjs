import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import fs from 'node:fs';
import { LOCALES, messagesOf, readSource } from './helpers.mjs';

const store = new Map();
globalThis.window = {
  localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
};
const l = await import('../apps/english-app/src/lib/league.ts');
const p = await import('../apps/english-app/src/lib/progress.ts');
beforeEach(() => store.clear());

const MONDAY = new Date(2026, 11, 21, 9);
const THURSDAY = new Date(2026, 11, 24, 12);
const NEXT_WEEK = new Date(2026, 11, 29, 8);
const league = (over = {}) => ({ week: '2026-12-21', tier: 0, xp: 0, seenRank: null, result: null, ...over });

test('weeks start on Monday and count down to the next one', () => {
  assert.equal(l.weekOf(MONDAY), '2026-12-21');
  assert.equal(l.weekOf(new Date(2026, 11, 27, 23, 59)), '2026-12-21');
  assert.equal(l.weekOf(new Date(2027, 0, 1)), '2026-12-28');
  assert.equal(l.daysLeft(MONDAY), 7);
  assert.equal(l.daysLeft(new Date(2026, 11, 27, 20)), 1);
});

test('seven leagues in order, each with a badge, and chests closed and open', () => {
  assert.deepEqual(l.LEAGUES.map((_, i) => l.leagueName(i)), ['Perunggu', 'Perak', 'Emas', 'Safir', 'Rubi', 'Zamrud', 'Berlian']);
  const files = fs.readdirSync('apps/english-app/public/assets/flow');
  for (const { id } of l.LEAGUES) assert.ok(files.includes(`liga-${id}.webp`), id);
  for (const chest of ['perunggu', 'perak', 'emas']) for (const end of ['', '-buka']) assert.ok(files.includes(`peti-${chest}${end}.webp`));
  for (const file of files) assert.ok(fs.statSync(`apps/english-app/public/assets/flow/${file}`).size < 40_000, `${file} is heavy`);
});

test('the group is the same on every visit, and partners only gain XP as the week goes on', () => {
  for (let tier = 0; tier < 7; tier += 1) {
    const at = (now) => l.standings(league({ tier, xp: 30 }), 'Sari', now);
    assert.deepEqual(at(THURSDAY), at(THURSDAY));
    const rows = at(THURSDAY);
    assert.equal(rows.length, l.GROUP_SIZE);
    assert.equal(new Set(rows.map((r) => r.name)).size, l.GROUP_SIZE);
    assert.deepEqual(rows.map((r) => r.rank), rows.map((_, i) => i + 1));
    for (let i = 1; i < rows.length; i += 1) assert.ok(rows[i - 1].xp >= rows[i].xp);
    const early = new Map(at(MONDAY).map((r) => [r.id, r.xp]));
    for (const r of rows) assert.ok(r.xp >= early.get(r.id), r.name);
  }
});

test('zones: nobody drops out of the first league or climbs out of the last', () => {
  const zones = (tier) => l.standings(league({ tier, xp: 1 }), 'x', THURSDAY).map((r) => r.zone);
  const count = (tier, zone) => zones(tier).filter((z) => z === zone).length;
  assert.deepEqual([count(0, 'promotion'), count(0, 'demotion')], [l.PROMOTED, 0]);
  assert.deepEqual([count(3, 'promotion'), count(3, 'demotion')], [l.PROMOTED, l.DEMOTED]);
  assert.deepEqual([count(6, 'promotion'), count(6, 'demotion')], [0, l.DEMOTED]);
});

test('finishing one lesson raises XP, joins the league and never lowers the rank', () => {
  let state = p.loadLearnerProgress('en', THURSDAY);
  assert.equal(l.placeOf(state.league, THURSDAY), null);
  state = p.applyLessonCompletion(state, 'u1-salam-santai', 20, 100, THURSDAY, 5);
  assert.equal(state.league.xp, state.xp);
  let rank = l.placeOf(state.league, THURSDAY).rank;
  const first = rank;
  for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) {
    state = p.applyLessonCompletion(state, id, 20, 100, THURSDAY, 5);
    const now = l.placeOf(state.league, THURSDAY).rank;
    assert.ok(now <= rank, `${rank} → ${now}`);
    rank = now;
  }
  assert.ok(rank < first, 'six good lessons climb');
  assert.equal(l.placeOf(state.league, THURSDAY).zone, 'promotion');
});

test('accuracy, answers in a row and the streak each add XP; repeating is worth a quarter', () => {
  const gain = (accuracy, bestRow, streakDays) => l.lessonGain(20, { accuracy, bestRow, streakDays }).total;
  assert.equal(gain(60, 1, 1), 20);
  assert.equal(gain(90, 1, 1), 23);
  assert.equal(gain(100, 1, 1), 25);
  assert.equal(gain(60, 3, 1), 22);
  assert.equal(gain(60, 5, 1), 25);
  assert.equal(gain(60, 1, 4), 23);
  assert.equal(gain(100, 8, 60), 35);
  let state = p.applyLessonCompletion(p.loadLearnerProgress('en', THURSDAY), 'x', 20, 60, THURSDAY);
  const before = state.xp;
  state = p.applyLessonCompletion(state, 'x', 20, 60, THURSDAY);
  assert.equal(state.xp - before, 5);
});

test('XP of every language counts for the same league', () => {
  let state = p.applyLessonCompletion(p.loadLearnerProgress('en', THURSDAY), 'x', 20, 60, THURSDAY);
  p.persistLearnerProgress(state);
  state = p.switchCourse(state, 'ko');
  state = p.applyLessonCompletion(state, 'y', 20, 60, THURSDAY);
  assert.equal(state.xp, 20);
  assert.equal(state.league.xp, 40);
});

test('a new week: the top climbs, the bottom drops, absence costs nothing', () => {
  const settled = (over) => l.settleLeague(league(over), NEXT_WEEK);
  assert.deepEqual(settled({ tier: 2, xp: 5000 }), { week: '2026-12-28', tier: 3, xp: 0, seenRank: null, result: { from: 2, to: 3, rank: 1 } });
  assert.equal(settled({ tier: 2, xp: 1 }).tier, 1);
  assert.equal(settled({ tier: 0, xp: 1 }).tier, 0);
  assert.equal(settled({ tier: 6, xp: 5000 }).tier, 6);
  assert.deepEqual(settled({ tier: 4, xp: 0 }), league({ week: '2026-12-28', tier: 4 }));
  const same = league({ xp: 10 });
  assert.equal(l.settleLeague(same, THURSDAY), same);
});

test('the league survives reload and backup, and broken data starts over', () => {
  const now = new Date();
  let state = p.applyLessonCompletion(p.loadLearnerProgress('en', now), 'x', 20, 100, now);
  p.persistLearnerProgress(state);
  assert.deepEqual(p.loadLearnerProgress('en', now).league, state.league);
  const backup = p.buildBackup(now);
  store.clear();
  assert.ok(p.restoreBackup(backup, now));
  assert.equal(p.loadLearnerProgress('en', now).league.xp, state.league.xp);
  for (const raw of [null, 3, {}, { week: 'soon', xp: 5 }, { week: '2026-99-99', xp: 5 }]) assert.deepEqual(l.sanitizeLeague(raw, THURSDAY), l.emptyLeague(THURSDAY));
  assert.equal(l.sanitizeLeague({ week: '2026-12-21', tier: 99, xp: -4 }, THURSDAY).tier, 6);
  state = p.markLeagueSeen({ ...state, league: { ...state.league, result: { from: 0, to: 1, rank: 2 } } }, 4);
  assert.deepEqual([state.league.seenRank, state.league.result], [4, null]);
  assert.equal(p.markLeagueSeen(state, 4), state);
});

test('missions: two lessons, a 90% score and five in a row; each chest opens once and pays into the league', () => {
  const quest = (state, id) => p.getDailyQuestDefs(state.daily, state.dailyLessons).find((q) => q.id === id);
  let state = p.loadLearnerProgress('en', THURSDAY);
  assert.deepEqual(p.getDailyQuestDefs(state.daily).map((q) => q.chest), ['perunggu', 'perak', 'emas']);
  state = p.applyLessonCompletion(state, 'x', 45, 80, THURSDAY);
  assert.deepEqual([quest(state, 'xp-40').current, quest(state, 'xp-40').completed], [1, false]);
  assert.equal(quest(state, 'score-90').completed, false);
  state = p.applyLessonCompletion(state, 'y', 20, 92, THURSDAY);
  assert.equal(quest(state, 'score-90').completed, true);
  assert.equal(quest(state, 'xp-40').completed, true);

  for (const right of [true, true, true, false, true, true, true, true]) state = p.recordAnswer(state, right, THURSDAY);
  assert.equal(quest(state, 'row-5').current, 4);
  assert.equal(p.claimDailyQuestReward(state, 'row-5', THURSDAY), state);
  state = p.recordAnswer(state, true, THURSDAY);
  state = p.recordAnswer(state, false, THURSDAY);
  assert.equal(quest(state, 'row-5').completed, true);

  const claimed = p.claimDailyQuestReward(state, 'row-5', THURSDAY);
  assert.equal(claimed.xp - state.xp, quest(state, 'row-5').rewardXp);
  assert.equal(claimed.league.xp - state.league.xp, quest(state, 'row-5').rewardXp);
  assert.equal(quest(claimed, 'row-5').claimed, true);
  assert.equal(p.claimDailyQuestReward(claimed, 'row-5', THURSDAY), claimed);
  // Tomorrow starts from zero.
  assert.equal(p.sanitizeProfile(claimed, new Date(2026, 11, 25)).daily.bestRow, 0);
});

test('the league page says that partners are not people, and every small link has a page', () => {
  assert.match(readSource('apps/english-app/src/components/league/LeaderboardView.tsx'), /t\('league\.honest'\)/);
  assert.match(messagesOf('id')['league.honest'], /teman latihan otomatis, bukan orang sungguhan/);
  for (const locale of LOCALES) assert.match(messagesOf(locale)['league.honest'], /not real people|実在の人ではありません|실제 사람이 아니에요|bukan orang sungguhan/, locale);
  const rail = readSource('apps/english-app/src/components/layout/RightRail.tsx');
  const links = [...rail.matchAll(/<Link href="(\/[a-z]+)"/g)].map((m) => m[1]);
  assert.ok(links.length >= 6);
  assert.match(rail, /min-h-11/, 'every small link is 44 px high');
  assert.doesNotMatch(rail, /(?:sm|md|lg|xl):min-h-/, 'on a computer too');
  for (const href of links) assert.ok(fs.existsSync(`apps/english-app/src/app${href}/page.tsx`), href);
  for (const page of ['leaderboard', 'tentang', 'panduan', 'privasi', 'bantuan']) assert.match(readSource('apps/english-app/public/sw.js'), new RegExp(`'/${page}'`));
});
