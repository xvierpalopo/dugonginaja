// Lessons from a song: six words, by ear, in the song itself, then in sentences, and back again on another day.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { LOCALES, readSource } from './helpers.mjs';

const store = new Map();
globalThis.window = {
  localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
};
const bridge = await import('../packages/bridge/src/index.ts');
const { SONG_WORDS, courseOfWord, getSongLesson, reviewSteps, songsFor } = await import('../apps/english-app/src/data/song-lessons.ts');
const { countDone } = await import('../apps/english-app/src/data/curriculum.ts');
const { accuracyOf, advance, isQuiz, packLesson, skipIntros, speakStep, startRun, unpackLesson } = await import('../apps/english-app/src/lib/lesson-steps.ts');
const { REVIEW_DAYS, dueCards, missWord, nextDue, passWord, sanitizeDeck } = await import('../apps/english-app/src/lib/review.ts');
const { heardAt } = await import('../apps/english-app/src/lib/word-catch.ts');
const { setUiLocale } = await import('../apps/english-app/src/lib/i18n.ts');
const p = await import('../apps/english-app/src/lib/progress.ts');
const { songLessonHrefFor } = await import('../apps/dugonginaja/src/lib/cross-app.ts');
const { CURATED_CATALOG } = await import('../apps/dugonginaja/src/lib/recommendations/catalog.ts');

const SONGS = bridge.SONG_LESSONS.map(({ id }) => getSongLesson(id));
const player = readSource('apps/english-app/src/components/LessonPlayerView.tsx');
const catching = readSource('apps/english-app/src/components/lesson/CatchWords.tsx');
beforeEach(async () => {
  store.clear();
  await setUiLocale('id');
});

test('three songs, one Korean, one Japanese and one English, with the recordings the karaoke plays', () => {
  assert.deepEqual(SONGS.map(({ courseId }) => courseId), ['ko', 'ja', 'en']);
  for (const { id, videoId, title, artist } of bridge.SONG_LESSONS) {
    assert.ok(CURATED_CATALOG.some((track) => track.videoId === videoId && track.title === title && track.artist === artist), id);
  }
});

test('six words each, inside a sentence of our own that really holds the word', () => {
  for (const { ref, words } of SONGS) {
    assert.equal(words.length, 6);
    assert.equal(new Set(words.map(({ word }) => word.meaning)).size, 6, ref.id);
    for (const { word, sentence, before, after, heard } of words) {
      assert.equal(before + word.text + after, sentence.text);
      if (sentence.words) assert.equal(sentence.words.length, sentence.reading.split(' ').length, sentence.text);
      assert.ok(heard.length > 0 && heard.every(([from, to], i) => from < to && (i === 0 || from >= heard[i - 1][0])), word.text);
    }
    // Nobody has to sit through the whole song.
    assert.ok(Math.max(...words.map(({ heard }) => heard[0][0])) < 95, ref.id);
  }
});

test('one line: meet, hear, catch, use, say; every word is asked at least once', () => {
  for (const { ref, words, steps, lesson } of SONGS) {
    const kinds = [...steps, speakStep(lesson)].map(({ kind }) => kind);
    assert.deepEqual(kinds, [...Array(6).fill('word'), 'listen', 'listen', 'listen', 'catch', 'order', 'gap', 'order', 'gap', 'speak'], ref.id);
    assert.deepEqual([...new Set(steps.filter(isQuiz).map(({ wordId }) => wordId))].sort(), words.map(({ id }) => id).sort());
    assert.equal(new Set(steps.map(({ id }) => id)).size, steps.length);
    for (const step of steps.filter(({ kind }) => kind === 'listen' || kind === 'gap')) {
      const { options, correctIndex } = step.quiz;
      assert.equal(new Set(options).size, 3, step.id);
      const word = words.find(({ id }) => id === step.wordId);
      assert.equal(options[correctIndex], step.kind === 'gap' ? word.word.text : step.phrase.meaning, step.id);
    }
  }
});

test('in every app language: meanings translated, readings in its own script, its own language left out', async () => {
  for (const locale of LOCALES) {
    await setUiLocale(locale);
    assert.ok(songsFor().every(({ sourceLang }) => sourceLang.slice(0, 2) !== locale), locale);
    assert.equal(songsFor().length, locale === 'id' ? 3 : 2);
    for (const { id } of songsFor()) {
      const [first] = getSongLesson(id).words;
      assert.notEqual(first.sentence.meaning === SONG_WORDS[id][0].sentence[2], locale !== 'id', `${locale} ${id}`);
      if (locale === 'ja') assert.match(first.word.reading, /^[\p{Script=Katakana}ー]+$/u);
    }
  }
});

test('XP comes from solved questions only: watching, skipping and meeting words pay nothing', () => {
  const [{ steps, lesson }] = SONGS;
  let run = skipIntros(startRun([...steps, speakStep(lesson)]));
  while (run.queue.length > 0) run = advance(run, run.queue[0].kind === 'catch' || run.queue[0].kind === 'speak' ? 'done' : 'skipped');
  assert.equal(run.solved, 0);
  run = startRun([...steps]);
  while (run.queue.length > 0) run = advance(run, 'done');
  assert.deepEqual([run.solved, run.quizzes, accuracyOf(run)], [7, 7, 100]);
  assert.match(player, /const xpReward = plan \? run\.solved \* QUESTION_XP : lesson\.xpReward;[\s\S]{0,140}if \(xpReward === 0\) return;/);
  assert.doesNotMatch(catching, /completeLesson|\bearn\b|\bxp\b/i);
});

test('the song: official player in full view, and the way to the quiz is never locked', () => {
  assert.match(catching, /aspect-video min-h-\[200px\] w-full max-w-\[clamp\(356px,[^\]]+,560px\)\]/);
  // Its finish screen has no video, so no second song may play from YouTube behind it.
  assert.match(player, /victoryMusic\.play\(mascotId, 'finish', !plan\)/);
  assert.match(player, /\{withSong \? <SongCard /);
  assert.doesNotMatch(catching, /opacity-0|\binvisible\b|display:|-z-/);
  assert.match(player, /step\.kind === 'catch'\s+\? \{ label: t\('songs\.toQuiz'\), onClick: \(\) => next\('done'\) \}/);
  assert.match(readSource('apps/english-app/src/lib/victory-music.ts'), /const PLAYER_ORIGIN = 'https:\/\/www\.youtube-nocookie\.com'/);
});

test('catching a word: right while it is sung and a moment after, wrong anywhere else', () => {
  const [{ words }] = SONGS;
  const rose = words.find(({ word }) => word.text === '장미').heard;
  assert.deepEqual([48, 49, 51, 55.9, 56.2, 100, 163].map((sec) => heardAt(rose, sec)), [-1, 0, 0, 0, -1, -1, 1]);
});

test('a reload in the middle of a song goes on with the same screen', () => {
  const [{ steps, lesson }] = SONGS;
  let run = startRun([...steps, speakStep(lesson)]);
  for (let i = 0; i < 8; i += 1) run = advance(run, 'done');
  const back = unpackLesson(packLesson(lesson.id, { run, inARow: 2, bestRow: 2 }), lesson, steps);
  assert.deepEqual([back.run.queue[0].id, back.run.solved, back.run.total], [run.queue[0].id, 2, run.total]);
});

/* ---------- Words that come back ---------- */

const day = (n) => new Date(2026, 11, 25 + n, 12);

test('a missed word is due today, then after 1, 3, 7, 14 and 30 days, and then it is learned', () => {
  const id = SONGS[0].words[2].id;
  let deck = missWord([], id, day(0));
  assert.deepEqual(deck, [{ wordId: id, box: 0, due: '2026-12-25' }]);
  let at = 0;
  for (const days of REVIEW_DAYS) {
    assert.equal(dueCards(deck, day(at)).length, 1);
    deck = passWord(deck, id, day(at));
    assert.equal(dueCards(deck, day(at + days - 1)).length, 0, `not before day ${days}`);
    at += days;
  }
  assert.equal(nextDue(deck), '2027-02-18');
  assert.deepEqual(passWord(deck, id, day(at)), []);
  const half = passWord(missWord([], id, day(0)), id, day(0));
  assert.equal(passWord(half, id, day(0)), half, 'right again on the same day changes nothing');
  assert.deepEqual(missWord(half, id, day(1)), [{ wordId: id, box: 0, due: '2026-12-26' }], 'a miss starts over');
});

test('reviews hide the reading until somebody asks for it', () => {
  const ids = SONGS.map(({ words }) => words[4].id);
  const steps = reviewSteps(ids.flatMap((wordId) => [{ wordId, box: 0 }, { wordId, box: 1 }]));
  assert.deepEqual(steps.map(({ kind }) => kind), ['gap', 'meaning', 'gap', 'meaning', 'gap', 'meaning']);
  assert.ok(steps.every((step) => step.hideReading && step.wordId && isQuiz(step)));
  assert.deepEqual(reviewSteps([{ wordId: 'ko-lagu-lama-1', box: 0 }]), []);
  assert.deepEqual(ids.map(courseOfWord), ['ko', 'ja', 'en']);
  assert.match(player, /\(current\.hideReading && !peeked && !verdict\) \|\| !showReading \? undefined : quiz\.readings/);
});

test('the review deck survives damage, travels in the backup and is not a lesson', () => {
  assert.deepEqual(sanitizeDeck([{ wordId: 'a', box: 1, due: '2026-12-26' }, { wordId: 'a', box: 0, due: '2026-12-25' }, { wordId: 'b', box: 9, due: '2026-12-25' }, null, { wordId: 'c', box: 0, due: 'besok' }]), [{ wordId: 'a', box: 1, due: '2026-12-26' }]);
  const deck = missWord([], SONGS[0].words[0].id, day(0));
  p.saveDeck(deck);
  const backup = p.buildBackup(day(0));
  store.clear();
  assert.equal(p.restoreBackup(backup, day(0)), true);
  assert.deepEqual(p.loadDeck(), deck);
  const studied = p.applyLessonCompletion({ ...p.DEFAULT_PROGRESS, ...p.sanitizeProfile({}, day(0)) }, p.REVIEW_LESSON_ID, 15, 100, day(0));
  assert.deepEqual([studied.completedLessonIds, studied.lessonScores, studied.streakDays, studied.gems], [[], {}, 1, 5]);
  assert.equal(countDone('ko', ['lagu-ko-blueming', 'ko-vokal']), 1, 'songs do not fill the path');
});

/* ---------- Between the apps ---------- */

test('the karaoke stage links to the lesson of the song, whichever upload is playing', () => {
  const href = songLessonHrefFor({ videoId: 'I0_ZXHzKysc' });
  assert.match(href, /\/lagu\/ko-blueming\?origin=dugonginaja$/);
  assert.equal(songLessonHrefFor({ videoId: 'abcdefghijk', title: 'lemon', artist: 'Kenshi Yonezu' }).includes('/lagu/ja-lemon'), true);
  assert.equal(songLessonHrefFor({ videoId: 'abcdefghijk', title: 'Lemon', artist: 'Somebody Else' }), null);
  assert.throws(() => bridge.buildSongLessonLink('https://x.y', 'nope'));
  assert.throws(() => bridge.buildSongLessonLink('javascript:alert(1)', 'ko-blueming'));
  assert.match(readSource('apps/dugonginaja/src/components/karaoke/KaraokeStage.tsx'), /data-testid="song-lesson-link"/);
});

test('singing it in DugonginAja opens the stage of that recording, not a list to choose from', () => {
  const view = readSource('apps/dugonginaja/src/components/KaraokeView.tsx');
  assert.match(view, /const linkedVideoId = searchParams\.get\('videoId'\);/);
  assert.match(view, /router\.replace\(stagePath\(linkedVideoId\)\)/);
  assert.match(view, /const urlQuery = toStage \? '' :/);
  assert.match(player, /buildDugongKaraokeHref\(\{ query: `\$\{ref\.artist\} \$\{ref\.title\}`, videoId: ref\.videoId/);
});

test('one tap from the front page to a song, and no questions in between', () => {
  assert.match(readSource('apps/english-app/src/components/LandingView.tsx'), /<SongLessonCards \/>/);
  assert.match(readSource('apps/english-app/src/components/SongLessonCards.tsx'), /href=\{`\/lagu\/\$\{song\.id\}`\}/);
  assert.match(readSource('apps/english-app/src/components/layout/AppShell.tsx'), /!pathname\.startsWith\('\/lagu'\)[^\n]+return <Onboarding \/>/);
  assert.doesNotMatch(readSource('apps/english-app/src/components/SongLessonCards.tsx'), /ytimg|youtube\.com/i);
});
