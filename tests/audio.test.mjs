import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { DIALOGUE } from '../packages/mascot/src/dialogue.ts';
import { LipSync } from '../packages/mascot/src/lipSync.ts';
import { MASCOT_IDS } from '../packages/mascot/src/types.ts';
import { SONG_LESSONS } from '../packages/bridge/src/index.ts';
import { getLessons, wordsOf } from '../apps/english-app/src/data/curriculum.ts';
import { getSongLesson } from '../apps/english-app/src/data/song-lessons.ts';
import { MASCOT_INTRO, inviteLine, ownLines } from '../apps/english-app/src/lib/mascot-lines.ts';
import { AUDIO_CACHE, SLOW_PLAYBACK, clipKey, clipUrl, hasClips } from '../apps/english-app/src/lib/voice-clips.ts';
import { ROOT, readSource } from './helpers.mjs';

const PUBLIC = path.join(ROOT, 'apps/english-app/public');
const manifest = JSON.parse(fs.readFileSync(path.join(PUBLIC, 'audio/manifest.json'), 'utf8'));
const files = fs.readdirSync(path.join(PUBLIC, 'audio'), { recursive: true }).filter((name) => name.endsWith('.mp3'));

test('the recordings are small, named by their content, and exactly the ones in the list', () => {
  const listed = [
    ...['en-us', 'en-gb', 'ko-kr', 'ja-jp'].flatMap((dir) => Object.values(manifest[dir]).flat().map((hash) => `${dir}/${hash}.mp3`)),
    ...Object.entries(manifest.mascot).flatMap(([id, lines]) => Object.values(lines).map((hash) => `mascot/${id}-${hash}.mp3`)),
  ];
  assert.deepEqual([...new Set(listed)].sort(), [...files].sort());
  for (const file of files) assert.match(file, /^(en-us\/|en-gb\/|ko-kr\/|ja-jp\/|mascot\/(nath|jejes|vanvan|zazam|dugong)-)[0-9a-f]{12}\.mp3$/);
  const sizes = files.map((file) => fs.statSync(path.join(PUBLIC, 'audio', file)).size);
  assert.ok(Math.min(...sizes) > 1024, 'no empty file');
  const total = sizes.reduce((a, b) => a + b, 0) + fs.statSync(path.join(PUBLIC, 'audio/manifest.json')).size;
  assert.ok(total <= 8 * 1024 * 1024, `${(total / 1024 / 1024).toFixed(2)} MB`);
});

test('every file is MPEG audio: 24 kHz, mono, 32 kbit/s, longer than a quarter of a second', () => {
  for (const file of files) {
    const whole = fs.readFileSync(path.join(PUBLIC, 'audio', file));
    assert.equal(whole[0], 0xff, file);
    // LAME puts a frame of notes in front, 192 bytes at 64 kbit/s; the sound starts after it.
    const data = whole.includes('Info') ? whole.subarray(192) : whole;
    // MPEG 2 layer III without checksum; bit rate 4 = 32 kbit/s, sample rate 1 = 24 kHz; both channel bits = mono.
    assert.deepEqual([data[1] & 0xfe, data[2] >> 4, (data[2] >> 2) & 3, data[3] >> 6], [0xf2, 4, 1, 3], file);
    assert.ok((data.length * 8) / 32_000 > 0.25, file);
  }
});

test('none of them is silent or broken', { skip: process.env.CI ? 'needs ffmpeg' : false }, async (t) => {
  try {
    await promisify(execFile)('ffmpeg', ['-version']);
  } catch {
    return t.skip('needs ffmpeg');
  }
  const run = promisify(execFile);
  const rest = [...files];
  const silent = [];
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      for (let file = rest.pop(); file; file = rest.pop()) {
        const { stdout } = await run('ffmpeg', ['-v', 'error', '-xerror', '-i', path.join(PUBLIC, 'audio', file), '-f', 's16le', '-ac', '1', '-'], { encoding: 'buffer', maxBuffer: 1 << 26 });
        let sum = 0;
        for (let i = 0; i + 1 < stdout.length; i += 2) sum += stdout.readInt16LE(i) ** 2;
        if (Math.sqrt(sum / (stdout.length / 2)) < 200) silent.push(file);
      }
    })
  );
  assert.deepEqual(silent, []);
});

test('every English sentence and word is recorded in both accents, for female and male characters', () => {
  for (const phrase of getLessons('en').flatMap((lesson) => lesson.phrases)) {
    for (const text of [phrase.text, phrase.exampleReply, ...wordsOf(phrase)].filter(Boolean)) {
      for (const locale of ['en-US', 'en-GB']) {
        const [female, male] = ['nath', 'vanvan'].map((id) => clipUrl(manifest, id, text, locale));
        assert.ok(female && male && female !== male, `${locale}: ${text}`);
        assert.ok(fs.existsSync(path.join(PUBLIC, female)) && fs.existsSync(path.join(PUBLIC, male)), text);
      }
    }
  }
  assert.notEqual(clipUrl(manifest, 'nath', 'today', 'en-US'), clipUrl(manifest, 'nath', 'today', 'en-GB'));
});

test('every Korean and Japanese sentence, and every word and sentence of the songs, is recorded', () => {
  const songs = SONG_LESSONS.map(({ id }) => getSongLesson(id));
  for (const [course, locales] of [['ko', ['ko-KR']], ['ja', ['ja-JP']], ['en', ['en-US', 'en-GB']]]) {
    const lessons = course === 'en' ? [] : getLessons(course).flatMap((lesson) => lesson.phrases.flatMap((phrase) => [phrase.text, phrase.exampleReply].filter(Boolean)));
    const sung = songs.filter((song) => song.courseId === course).flatMap((song) => song.words.flatMap(({ word, sentence }) => [word.text, sentence.text]));
    assert.equal(sung.length, 12, course);
    for (const text of [...lessons, ...sung]) for (const locale of locales) for (const id of ['nath', 'vanvan']) assert.ok(clipUrl(manifest, id, text, locale), `${locale}: ${text}`);
  }
});

test('every Indonesian line of every character is recorded in its own voice', () => {
  for (const id of MASCOT_IDS) {
    const lines = Object.entries(DIALOGUE[id]).flatMap(([context, all]) => all.map((line, i) => (line.includes('{bahasa}') ? inviteLine(id, context, i, 'en') : line)));
    for (const text of [...lines, ...ownLines(id), MASCOT_INTRO[id]]) assert.ok(clipUrl(manifest, id, text, 'id-ID'), `${id}: ${text}`);
  }
  const makes = readSource('scripts/list-tts-lines.mjs');
  for (const [id, voice] of [['nath', 'Gadis'], ['jejes', 'Gadis'], ['vanvan', 'Ardi'], ['zazam', 'Ardi'], ['dugong', 'Gadis']]) {
    const [, pitch] = new RegExp(`${id}: \\{ voice: 'id-ID-${voice}Neural', rate: '[+-]\\d+%', pitch: '([+-]\\d+)Hz'`).exec(makes);
    assert.ok(Math.abs(Number(pitch)) <= 20, `${id}: no cartoon voice`);
  }
});

test('anything else goes to the voices of the device', () => {
  assert.equal(clipUrl(manifest, 'nath', 'A sentence nobody recorded.', 'en-US'), null);
  assert.equal(clipUrl(manifest, 'nath', '아무도 녹음하지 않은 문장', 'ko-KR'), null);
  assert.equal(clipUrl(manifest, 'nath', 'constructor', 'en-US'), null);
  assert.deepEqual(['en-US', 'en-GB', 'id-ID', 'ko-KR', 'fr-FR'].map(hasClips), [true, true, true, true, false]);
  assert.equal(clipKey('“Today?”'), 'today');
  assert.equal(clipKey('I’ll  go.'), "I'll go.");
});

/* ---------- The player ---------- */

/** A browser just big enough for speech.ts. */
async function browser({ recorded = true, deviceVoice = true, blocked = false } = {}) {
  const log = { fetched: [], played: [], spoken: [], cached: new Map() };
  const element = () => ({
    paused: true, duration: 2, onended: null, onerror: null, src: '', playbackRate: 1, preservesPitch: false,
    async play() {
      if (this.src.startsWith('data:')) return;
      if (blocked) throw new DOMException('tap first', 'NotAllowedError');
      this.paused = false;
      log.played.push(this);
    },
    pause() { this.paused = true; },
  });
  const synth = {
    getVoices: () => (deviceVoice ? [{ lang: 'en-US', name: 'Samantha' }, { lang: 'ko-KR', name: 'Yuna' }] : [{ lang: 'fr-FR', name: 'Thomas' }]),
    speak: (utterance) => { log.spoken.push(utterance); utterance.onstart?.(); },
    cancel() {},
  };
  const old = Object.fromEntries(['window', 'Audio', 'fetch', 'caches', 'SpeechSynthesisUtterance', 'requestAnimationFrame', 'cancelAnimationFrame'].map((k) => [k, globalThis[k]]));
  Object.assign(globalThis, {
    window: { speechSynthesis: synth },
    Audio: function Audio() { return element(); },
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    caches: { open: async (name) => ({ match: async (url) => log.cached.get(name + url)?.clone(), put: async (url, r) => void log.cached.set(name + url, r) }) },
    fetch: async (url) => {
      log.fetched.push(url);
      if (url.endsWith('manifest.json')) return new Response(JSON.stringify(recorded ? manifest : { version: 1, 'en-us': {}, 'en-gb': {}, mascot: {} }));
      return new Response(new Blob(['mp3']));
    },
  });
  const tag = `?${Math.random()}`;
  const speech = await import(`../apps/english-app/src/lib/speech.ts${tag}`);
  const { voiceClips } = await import('../apps/english-app/src/lib/voice-clips.ts');
  // One player for all tests: forget what the last one loaded.
  Object.assign(voiceClips, { manifest: null, loading: null, element: null, analyser: null });
  const settle = async () => { for (let i = 0; i < 40; i += 1) await new Promise((r) => setImmediate(r)); };
  return { log, speech, settle, restore: () => Object.assign(globalThis, old) };
}

test('playing: fetched once, kept, and slower with the same file and the same pitch', async () => {
  const { log, speech, settle, restore } = await browser();
  try {
    const said = [];
    const calls = { onStart: () => said.push('start'), onEnd: () => said.push('end') };
    assert.equal(speech.speakText('nath', 'I miss you so much.', 'en-US', 1, calls), true);
    await settle();
    assert.equal(log.played.length, 1);
    assert.deepEqual([log.played[0].playbackRate, log.played[0].preservesPitch], [1, true]);
    log.played[0].onended();
    assert.deepEqual(said, ['start', 'end']);
    speech.speakText('nath', 'I miss you so much.', 'en-US', speech.SLOW, calls);
    await settle();
    assert.equal(log.played[1].playbackRate, SLOW_PLAYBACK);
    assert.equal(SLOW_PLAYBACK, 0.72);
    assert.equal(log.fetched.filter((url) => url.endsWith('.mp3')).length, 1, 'the second time it comes from the cache');
    assert.ok([...log.cached.keys()].every((key) => key.startsWith(AUDIO_CACHE)));
    assert.equal(log.spoken.length, 0);
  } finally {
    restore();
  }
});

test('playing: no recording means the device reads it, and a blocked start stays quiet', async () => {
  for (const [options, text, locale, spoken] of [
    [{}, 'A sentence nobody recorded.', 'en-US', 1],
    [{ recorded: false }, 'I miss you so much.', 'en-US', 1],
    [{}, '아무도 녹음하지 않은 문장', 'ko-KR', 1],
    [{ blocked: true }, 'I miss you so much.', 'en-US', 0],
    [{ deviceVoice: false }, 'A sentence nobody recorded.', 'en-US', 0],
  ]) {
    const { log, speech, settle, restore } = await browser(options);
    try {
      let failed = 0;
      speech.speakText('nath', text, locale, 1, { onError: () => { failed += 1; } });
      await settle();
      assert.deepEqual([log.spoken.length, log.played.length, failed], [spoken, 0, spoken ? 0 : 1], `${text} ${JSON.stringify(options)}`);
    } finally {
      restore();
    }
  }
});

test('playing: a newer sentence replaces one that is still loading', async () => {
  const { log, speech, settle, restore } = await browser();
  try {
    speech.speakText('nath', 'I miss you so much.', 'en-US', 1);
    speech.speakText('nath', 'Are you serious?', 'en-US', 1);
    await settle();
    assert.equal(log.played.length, 1);
    speech.speakText('nath', 'You can do it!', 'en-US', 1);
    speech.stopSpeech();
    await settle();
    assert.equal(log.played.length, 1);
  } finally {
    restore();
  }
});

test('the mouth follows the length and the loudness of the recording', () => {
  const lips = new LipSync();
  const seen = { tempo: 0, loud: [], hushed: 0 };
  lips.subscribe({ speak: (_, { tempo }) => { seen.tempo = tempo; }, syncSpeech() {}, hush: () => { seen.hushed += 1; }, loudness: (v) => seen.loud.push(v) });
  lips.loudness(0.5);
  assert.deepEqual(seen.loud, [], 'nobody is talking');
  lips.play('I miss you so much.', { duration: 1000 });
  const fast = seen.tempo;
  lips.play('I miss you so much.', { duration: 2000 });
  assert.ok(fast > seen.tempo, 'a longer recording moves the mouth slower');
  lips.loudness(0.5);
  assert.deepEqual(seen.loud, [0.5]);
  const clips = readSource('apps/english-app/src/lib/voice-clips.ts');
  assert.match(clips, /createAnalyser\(\)[\s\S]*createMediaElementSource/);
  assert.match(readSource('packages/mascot/src/rig/engine/driver.ts'), /this\.loud < QUIET\) said = 'rest'/);
});

test('the front page downloads no sound, and the service worker keeps what was played', () => {
  assert.match(readSource('apps/english-app/src/components/layout/AppShell.tsx'), /hydrated && !isLandingRoute\) void voiceClips\.prepare\(\)/);
  const worker = readSource('apps/english-app/public/sw.js');
  assert.match(worker, new RegExp(`AUDIO_CACHE = '${AUDIO_CACHE}'`));
  assert.match(worker, /OUR_CACHES = \[[^\]]*AUDIO_CACHE/);
  assert.doesNotMatch(worker, /PRECACHE[^\]]*\/audio\//);
});
