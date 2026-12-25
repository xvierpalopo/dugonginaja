import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readSource, sourceFiles, visibleStrings } from './helpers.mjs';
import { COURSES } from '../apps/english-app/src/data/courses/registry.ts';
import { getLessons } from '../apps/english-app/src/data/curriculum.ts';
import {
  accuracyOf, advance, buildSteps, dropListening, isQuiz, progressOf, skipIntros, speakStep, startRun,
} from '../apps/english-app/src/lib/lesson-steps.ts';

const lesson = getLessons('en')[0];
const RANK = { intro: 0, meaning: 1, listen: 2, order: 3, speak: 4 };

test('every lesson runs in one line: listen, pick the meaning, by ear alone, build the sentence, speak', () => {
  for (const { id } of COURSES) {
    for (const item of getLessons(id)) {
      const ranks = [...buildSteps(item), speakStep(item)].map((step) => RANK[step.kind]);
      assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b), item.id);
      assert.equal(new Set(ranks).size, 5, `${item.id} misses a kind`);
    }
  }
});

test('every sentence of every lesson is asked at least once', () => {
  for (const { id } of COURSES) {
    for (const item of getLessons(id)) {
      const asked = new Set([...item.meaningQuiz, ...item.listenQuiz].map((quiz) => quiz.prompt));
      assert.deepEqual(item.phrases.filter((phrase) => !asked.has(phrase.text)).map((phrase) => phrase.id), []);
    }
  }
});

test('the question for the ear shows no text before the answer, and leaves without costing anything where no voice can be had', () => {
  const player = readSource('apps/english-app/src/components/LessonPlayerView.tsx');
  assert.match(player, /\{verdict \? spoken\(phrase, [^\n]+ : <EarPrompt /);
  const ear = readSource('apps/english-app/src/components/lesson/EarPrompt.tsx');
  assert.doesNotMatch(ear, /phrase|reading|text\}/);
  const run = startRun(buildSteps(lesson));
  const without = dropListening(run);
  assert.deepEqual([run.total - without.total, run.quizzes - without.quizzes], [1, 1]);
  assert.ok(!without.queue.some((step) => step.kind === 'listen'));
  assert.equal(accuracyOf(without.queue.reduce((r) => advance(r, 'done'), without)), 100);
});

test('a perfect run ends at 100% and the bar never moves back', () => {
  let run = startRun(buildSteps(lesson));
  let last = progressOf(run);
  while (run.queue.length > 0) {
    run = advance(run, 'done');
    assert.ok(progressOf(run) > last);
    last = progressOf(run);
  }
  assert.equal(last, 1);
  assert.equal(accuracyOf(run), 100);
});

test('a wrong answer comes back at the end until it is right, and costs accuracy once', () => {
  let run = skipIntros(startRun(buildSteps(lesson)));
  const first = run.queue[0];
  run = advance(run, 'wrong');
  assert.equal(run.queue.at(-1).id, first.id);
  assert.equal(run.queue.at(-1).retry, true);
  while (run.queue.length > 1) run = advance(run, 'done');
  run = advance(run, 'wrong');
  assert.equal(run.queue[0].id, first.id);
  run = advance(run, 'done');
  assert.equal(run.queue.length, 0);
  assert.equal(accuracyOf(run), Math.round(((run.quizzes - 1) / run.quizzes) * 100));
});

test('skipping never traps the learner', () => {
  let run = skipIntros(startRun([...buildSteps(lesson), speakStep(lesson)]));
  const quizzes = run.queue.filter(isQuiz).length;
  let taps = 0;
  while (run.queue.length > 0 && taps < 100) {
    run = advance(run, 'skipped');
    taps += 1;
  }
  assert.equal(taps, quizzes * 2 + 1);
  assert.equal(accuracyOf(run), 0);
});

test('the lesson screen has no cards, no mode tabs and no leftover theory', () => {
  const files = ['apps/english-app/src/components/LessonPlayerView.tsx', ...sourceFiles('apps/english-app/src/components/lesson')];
  for (const file of files) {
    // The “leave the lesson?” dialog is a panel on purpose.
    const source = readSource(file).replace(/function ExitConfirmModal[\s\S]*?\n}\n/, '');
    assert.ok(!/editor-card|tactile-card|ocean-glass|role="tab"|exampleReply|\btip\b/.test(source), file);
    const texts = visibleStrings(file).map(({ text }) => text);
    for (const old of ['Pelajari', 'Pilihan arti', 'Susun kata', 'Sebelumnya', 'Balasannya']) {
      assert.ok(!texts.some((text) => text.trim() === old), `${file}: ${old}`);
    }
  }
});

test('the theory taken out of lessons is in the unit guide', () => {
  const guide = readSource('apps/english-app/src/components/UnitGuide.tsx');
  for (const part of ['reading', 'phrase.meaning', 'phrase.exampleReply', 'tip']) assert.ok(guide.includes(part), part);
});

test('every unit on the path has a busy, tappable mascot, and the rail sells nothing', () => {
  const path = readSource('apps/english-app/src/components/LearningPathView.tsx');
  const loop = path.slice(path.indexOf('{units.map('));
  assert.match(loop, /<CompanionMascot[\s\S]{0,300}\bactivity\b/);
  const rail = readSource('apps/english-app/src/components/layout/RightRail.tsx');
  const order = ['<HighlightCard />', '<LeagueCard />', '<QuestList />', '<MiniFooter />'].map((block) => rail.indexOf(block));
  assert.ok(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1])), order.join());
  assert.doesNotMatch(rail, /Super|Premium|Langganan|gratis|Rp ?\d|\/shop/i);
});
