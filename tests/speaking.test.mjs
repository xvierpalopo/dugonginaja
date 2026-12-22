import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { readSource } from './helpers.mjs';

const { ALL_HEARD_MS, LONGEST_MS, NOTHING_HEARD_MS, RESULT_WAIT_MS, SILENCE_MS, START_WAIT_MS, SpeakingCheck } = await import('../apps/english-app/src/lib/speaking-check.ts');

beforeEach(() => {
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
});
const { joinHeard, matchWords } = await import('../apps/english-app/src/lib/word-match.ts');
const { CANNOT_SPEAK_MS, cannotSpeak, pauseSpeaking } = await import('../apps/english-app/src/lib/cannot-speak.ts');
const { accuracyOf, advance, buildSteps, dropSpeaking, speakStep, startRun } = await import('../apps/english-app/src/lib/lesson-steps.ts');
const { getLessons } = await import('../apps/english-app/src/data/curriculum.ts');

const settle = async () => { for (let i = 0; i < 8; i += 1) await null; };
const named = (name) => Object.assign(new Error(name), { name });

/** A phone: `listener` false for browsers without speech recognition. */
function phone({ listener = true, recorder = true, refuse = null } = {}) {
  const log = { listeners: [], recorders: [], opened: 0, closed: 0, dropped: [], clips: [], heard: [] };
  class Listener {
    constructor() { log.listeners.push(this); }
    start() { this.started = true; }
    stop() { this.stopped = true; }
    abort() { this.aborted = true; this.onerror?.({ error: 'aborted' }); this.onend?.(); }
  }
  const devices = {
    recognition: () => (listener ? Listener : null),
    canRecord: () => recorder,
    openMicrophone: async () => {
      if (refuse) throw named(refuse);
      log.opened += 1;
      return { getTracks: () => [{ stop: () => { log.closed += 1; } }] };
    },
    createRecorder: () => {
      const rec = { state: 'inactive', mimeType: 'audio/mp4', start() { this.state = 'recording'; }, stop() { this.state = 'inactive'; this.ondataavailable?.({ data: new Blob(['suara']) }); this.onstop?.(); } };
      log.recorders.push(rec);
      return rec;
    },
    createClip: (url) => { const clip = { url, play: async () => { clip.on = true; }, pause: () => { clip.on = false; } }; log.clips.push(clip); return clip; },
    toUrl: () => `blob:${log.recorders.length}`,
    dropUrl: (url) => log.dropped.push(url),
  };
  const check = new SpeakingCheck({ devices, onHeard: (percent) => log.heard.push(percent) });
  check.detect();
  return { check, log, state: () => check.getState(), last: () => log.listeners.at(-1) };
}
const TEXT = 'Nice to meet you.';

/** What a browser reports: every piece of the session so far. */
const say = (listener, ...pieces) => listener.onresult({ results: pieces.map((transcript) => [{ transcript }]) });

test('listening: the tap itself starts it, with everything that keeps the microphone open', () => {
  const { check, state, last } = phone();
  assert.equal(state().mode, 'listen');
  check.toggle(TEXT, 'en-US');
  assert.equal(last().started, true, 'started before toggle() returned');
  assert.deepEqual([last().lang, last().continuous, last().interimResults], ['en-US', true, true]);
  assert.equal(state().phase, 'asking');
  last().onstart();
  assert.deepEqual([state().phase, state().live], ['live', { text: '', matched: [false, false, false, false] }]);
});

test('the first word neither closes the microphone nor grades it; words light up while they are said', () => {
  const { check, log, state, last } = phone();
  check.toggle(TEXT, 'en-US');
  last().onstart();
  say(last(), 'nice');
  assert.deepEqual([state().phase, state().live.matched, state().heard], ['live', [true, false, false, false], null]);
  mock.timers.tick(SILENCE_MS - 100);
  assert.equal(state().phase, 'live', 'a short pause is fine');
  say(last(), 'nice to', ' you');
  assert.deepEqual([state().phase, state().live.text, state().live.matched], ['live', 'nice to you', [true, true, false, true]]);
  mock.timers.tick(SILENCE_MS - 100);
  assert.deepEqual([state().phase, last().stopped, log.heard], ['live', undefined, []], 'every word starts the wait again');
});

test('it stops by itself in two cases only: every word was said, or 2.5 s of silence after the last one', () => {
  assert.ok(SILENCE_MS >= 2500);
  const all = phone();
  all.check.toggle(TEXT, 'en-US');
  all.last().onstart();
  say(all.last(), 'nice to meet you');
  assert.equal(all.state().phase, 'live');
  mock.timers.tick(ALL_HEARD_MS + 1);
  assert.deepEqual([all.state().phase, all.log.heard, all.last().aborted], ['done', [100], true]);

  const quiet = phone();
  quiet.check.toggle(TEXT, 'en-US');
  quiet.last().onstart();
  say(quiet.last(), 'nice to', 'you');
  mock.timers.tick(SILENCE_MS + 1);
  assert.deepEqual([quiet.last().stopped, quiet.state().phase], [true, 'checking']);
  quiet.last().onend();
  assert.deepEqual([quiet.state().phase, quiet.state().heard.percent, quiet.state().heard.missed], ['done', 75, ['meet']]);
  assert.deepEqual(quiet.log.heard, [75]);
});

test('“done” grades what was heard, late words included, and does not wait for ever', () => {
  const { check, state, last, log } = phone();
  check.toggle(TEXT, 'en-US');
  last().onstart();
  say(last(), 'nice to');
  check.toggle(TEXT, 'en-US');
  assert.deepEqual([last().stopped, state().phase], [true, 'checking']);
  say(last(), 'nice to meet');
  mock.timers.tick(RESULT_WAIT_MS + 1);
  assert.deepEqual([state().phase, state().heard.percent, log.heard], ['done', 75, [75]]);
});

test('a browser that closes the listener after a pause: it opens again and nothing said is lost', () => {
  const { check, log, state, last } = phone();
  check.toggle(TEXT, 'en-US');
  last().onstart();
  say(last(), 'nice to');
  mock.timers.tick(1000);
  const first = last();
  first.onerror({ error: 'no-speech' });
  first.onend();
  assert.equal(log.listeners.length, 2);
  assert.deepEqual([state().phase, last().started, state().live.matched], ['live', true, [true, true, false, false]]);
  last().onstart();
  say(last(), 'meet you');
  assert.deepEqual([state().live.text, state().live.matched.every(Boolean)], ['nice to meet you', true]);
  mock.timers.tick(ALL_HEARD_MS + 1);
  assert.deepEqual(log.heard, [100]);
});

test('a listener that closes at once, again and again, does not spin', () => {
  const { check, log, state, last } = phone();
  check.toggle(TEXT, 'en-US');
  for (let i = 0; i < 10 && state().phase !== 'idle'; i += 1) {
    last().onstart();
    last().onend();
  }
  assert.deepEqual([state().phase, state().issue], ['idle', 'silent']);
  assert.ok(log.listeners.length <= 4, `${log.listeners.length} listeners`);
});

test('nothing heard: a kind word and another try', () => {
  const waits = phone();
  waits.check.toggle(TEXT, 'en-US');
  waits.last().onstart();
  say(waits.last(), ' ');
  mock.timers.tick(NOTHING_HEARD_MS + 1);
  assert.deepEqual([waits.state().phase, waits.state().issue], ['idle', 'silent']);
  const pressed = phone();
  pressed.check.toggle(TEXT, 'en-US');
  pressed.last().onstart();
  pressed.check.toggle(TEXT, 'en-US');
  mock.timers.tick(RESULT_WAIT_MS + 1);
  assert.deepEqual([pressed.state().phase, pressed.state().issue, pressed.state().mode], ['idle', 'silent', 'listen']);
  pressed.check.toggle(TEXT, 'en-US');
  assert.equal(pressed.state().issue, null);
});

test('matching words: short forms, small slips, scripts without spaces, doubled words', () => {
  assert.deepEqual(matchWords(['I', 'would', 'like', 'an', 'iced', 'coffee.'], "I'd like an iced coffee"), Array(6).fill(true));
  assert.deepEqual(matchWords(['The', 'river', 'is', 'the', 'end'], 'the river is'), [true, true, true, false, false]);
  assert.deepEqual(matchWords(['手'], '手'), [true]);
  assert.deepEqual(matchWords(['お水', 'を', 'ください'], 'お水 を'), [true, true, false]);
  assert.deepEqual(matchWords(['사랑해요'], '사랑 해요'), [true]);
  assert.deepEqual(matchWords(['ship'], 'sheep'), [false], 'short words have to be right');
  assert.equal(joinHeard(['nice', 'nice to', 'nice to meet you']), 'nice to meet you', 'phones that repeat the sentence so far');
  assert.equal(joinHeard(['nice to ', ' meet you']), 'nice to meet you');
});

test('permission refused while listening: said so, and the next tap asks through the recorder', async () => {
  const { check, state, last } = phone({ refuse: 'NotAllowedError' });
  check.toggle(TEXT, 'en-US');
  last().onerror({ error: 'not-allowed' });
  assert.deepEqual([state().phase, state().issue, state().mode], ['idle', 'denied', 'record']);
  check.toggle(TEXT, 'en-US');
  await settle();
  assert.deepEqual([state().phase, state().issue], ['idle', 'denied']);
});

test('a listener that exists but does not work (Chrome on iPhone, in-app browsers) hands over to the recorder', () => {
  for (const broken of [
    (l) => l.onerror({ error: 'service-not-allowed' }),
    (l) => l.onerror({ error: 'network' }),
    (l) => l.onerror({ error: 'language-not-supported' }),
    () => mock.timers.tick(START_WAIT_MS + 1),
  ]) {
    const { check, state, last } = phone();
    check.toggle(TEXT, 'en-US');
    broken(last());
    assert.deepEqual([state().phase, state().issue, state().mode], ['idle', 'switched', 'record']);
    check.reset();
    assert.equal(check.detect(), 'record', 'remembered for the next sentence');
  }
});

test('no listener: record, play back, record again; nothing leaves the device', async () => {
  const { check, log, state } = phone({ listener: false });
  assert.equal(state().mode, 'record');
  check.toggle(TEXT, 'en-US');
  assert.equal(log.opened, 1, 'asked inside the tap');
  await settle();
  assert.equal(state().phase, 'live');
  check.toggle(TEXT, 'en-US');
  assert.deepEqual([state().phase, state().clip, log.closed], ['done', 'blob:1', 1]);
  assert.deepEqual(log.heard, [], 'a recording is not graded');
  check.playBack();
  assert.deepEqual([state().playing, log.clips[0].on], [true, true]);
  log.clips[0].onended();
  assert.equal(state().playing, false);
  check.toggle(TEXT, 'en-US');
  assert.deepEqual(log.dropped, ['blob:1']);
  await settle();
  mock.timers.tick(LONGEST_MS + 1);
  assert.equal(state().clip, 'blob:2');
  check.reset();
  assert.deepEqual([state().clip, state().phase, log.closed], [null, 'idle', 2]);
  assert.doesNotMatch(readSource('apps/english-app/src/lib/speaking-check.ts'), /fetch\(|sendBeacon|XMLHttpRequest|WebSocket/);
});

test('recorder: refused, missing or broken microphones never trap anybody', async () => {
  for (const [refuse, issue] of [['NotAllowedError', 'denied'], ['SecurityError', 'denied'], ['NotFoundError', 'missing'], ['AbortError', 'failed']]) {
    const { check, state } = phone({ listener: false, refuse });
    check.toggle(TEXT, 'en-US');
    await settle();
    assert.deepEqual([state().phase, state().issue], ['idle', issue], refuse);
  }
  const bare = phone({ listener: false, recorder: false });
  assert.equal(bare.state().mode, 'none');
  bare.check.toggle(TEXT, 'en-US');
  assert.equal(bare.state().issue, 'missing');
});

test('moving on while the browser still asks: the microphone closes at once and late answers are ignored', async () => {
  const { check, log, state } = phone({ listener: false });
  check.toggle(TEXT, 'en-US');
  check.reset();
  await settle();
  assert.deepEqual([log.opened, log.closed, log.recorders.length, state().phase], [1, 1, 0, 'idle']);
  const l = phone();
  l.check.toggle(TEXT, 'en-US');
  const old = l.last();
  l.check.reset();
  assert.deepEqual([old.aborted, l.state().issue], [true, null], 'an aborted try is not a mistake');
  old.onresult({ results: [[{ transcript: TEXT }]] });
  assert.deepEqual(l.log.heard, []);
});

test('“Tidak bisa berbicara sekarang”: the question leaves, the score stays whole', () => {
  const lesson = getLessons('en')[0];
  let run = startRun([...buildSteps(lesson), speakStep(lesson)]);
  while (run.queue[0].kind !== 'speak') run = advance(run, 'done');
  const without = dropSpeaking(run);
  assert.deepEqual([without.queue.length, accuracyOf(without), without.total], [0, 100, run.total - 1]);
  assert.equal(dropSpeaking(without), without);
  pauseSpeaking(1000);
  assert.equal(cannotSpeak.get(), 1000 + CANNOT_SPEAK_MS);
  assert.equal(CANNOT_SPEAK_MS, 15 * 60_000);
  cannotSpeak.set(0);
  const view = readSource('apps/english-app/src/components/LessonPlayerView.tsx');
  const handler = view.slice(view.indexOf('const cannotSpeak = () =>'), view.indexOf('const restart'));
  assert.doesNotMatch(handler, /loseHeart|recordMistake|judge/);
});

test('every place that says “repeat” shows the same microphone, whatever the browser can do', () => {
  const read = (file) => readSource(`apps/english-app/src/components/${file}`);
  for (const file of ['LessonPlayerView.tsx', 'PracticeView.tsx', 'SettingsView.tsx']) {
    assert.doesNotMatch(read(file), /getSpeechRecognitionCtor|sttSupported|canListen/, file);
  }
  const lesson = read('LessonPlayerView.tsx');
  assert.equal(lesson.match(/<SpeakButton/g).length, 1, 'one microphone, used by both steps');
  assert.match(lesson, /current\.kind === 'intro'[\s\S]*?speaking \? microphone\(current\.phrase\) : null[\s\S]*?current\.kind === 'speak'[\s\S]*?\{microphone\(current\.phrase\)\}/);
  assert.match(lesson, /speaking \? \(listening \? 'lesson\.listenRepeat' : 'lesson\.readRepeat'\) : listening \? 'lesson\.justListen'/, 'without a microphone the title does not ask to repeat');
  assert.equal(read('PracticeView.tsx').match(/<SpeakButton/g).length, 2, 'the sentences, and the word from DugonginAja');
  const button = read('lesson/SpeakButton.tsx');
  assert.match(button, /flex h-16 w-full/);
  assert.doesNotMatch(button, /(?:sm|md|lg|xl):hidden|hidden (?:sm|md|lg|xl):/, 'on every screen size');
  assert.match(button, /t\('mic\.cannotSpeak'\)/);
});
