import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { readSource } from './helpers.mjs';

const { LONGEST_MS, RESULT_WAIT_MS, START_WAIT_MS, SpeakingCheck } = await import('../apps/english-app/src/lib/speaking-check.ts');

beforeEach(() => {
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout'] });
});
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

test('listening: the tap itself starts it, and the words come back with a score', () => {
  const { check, log, state, last } = phone();
  assert.equal(state().mode, 'listen');
  check.toggle(TEXT, 'en-US');
  assert.equal(last().started, true, 'started before toggle() returned');
  assert.equal(last().lang, 'en-US');
  assert.equal(state().phase, 'asking');
  last().onstart();
  assert.equal(state().phase, 'live');
  last().onresult({ results: [[{ transcript: 'nice to' }], [{ transcript: 'you' }]] });
  assert.deepEqual([state().phase, state().heard.percent, state().heard.missed], ['done', 75, ['meet']]);
  assert.deepEqual(log.heard, [75]);
});

test('listening: “done” asks for the result and does not wait for ever', () => {
  const { check, state, last } = phone();
  check.toggle(TEXT, 'en-US');
  last().onstart();
  check.toggle(TEXT, 'en-US');
  assert.deepEqual([last().stopped, state().phase], [true, 'checking']);
  mock.timers.tick(RESULT_WAIT_MS + 1);
  assert.deepEqual([state().phase, state().issue], ['idle', 'silent']);
  check.toggle(TEXT, 'en-US');
  last().onstart();
  mock.timers.tick(LONGEST_MS + 1);
  assert.equal(last().stopped, true, 'a forgotten microphone closes by itself');
});

test('nothing heard: a kind word and another try', () => {
  for (const quiet of [(l) => l.onerror({ error: 'no-speech' }), (l) => l.onend(), (l) => l.onresult({ results: [[{ transcript: ' ' }]] })]) {
    const { check, state, last } = phone();
    check.toggle(TEXT, 'en-US');
    last().onstart();
    quiet(last());
    assert.deepEqual([state().phase, state().issue, state().mode], ['idle', 'silent', 'listen']);
    check.toggle(TEXT, 'en-US');
    assert.equal(state().issue, null);
  }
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

test('the microphone is on screen in lessons and practice, whatever the browser can do', () => {
  for (const file of ['LessonPlayerView.tsx', 'PracticeView.tsx', 'SettingsView.tsx']) {
    const source = readSource(`apps/english-app/src/components/${file}`);
    assert.doesNotMatch(source, /getSpeechRecognitionCtor|sttSupported|canListen/, file);
    if (file !== 'SettingsView.tsx') assert.match(source, /<SpeakButton/, file);
  }
  assert.match(readSource('apps/english-app/src/components/LessonPlayerView.tsx'), /Lewati soal bicara/);
  assert.match(readSource('apps/english-app/src/components/lesson/SpeakButton.tsx'), /flex h-16 w-full/);
});
