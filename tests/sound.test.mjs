import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import fs from 'node:fs';
import { readSource, sourceFiles } from './helpers.mjs';

const { COOLDOWN_MS, DUCKED, SoundEngine, TUNES, comboTier, fanfareOf, isComboMoment, lengthOf, scoreOf } = await import('../apps/english-app/src/lib/sound-engine.ts');
const { SHOW, SONG_WAIT_MS, VICTORY_SONGS, VictoryMusic, watchUrlOf } = await import('../apps/english-app/src/lib/victory-music.ts');

const { frameBox } = await import('../apps/english-app/src/lib/song-slot.ts');

const IDS = ['nath', 'jejes', 'vanvan', 'zazam', 'dugong'];
const EVENTS = ['tap', 'node', 'tile', 'correct', 'wrong', 'combo', 'skip', 'slow', 'chest', 'league', 'finish'];

/** Just enough of the Web Audio API to count what is played. */
function fakeAudio() {
  const log = { notes: [], resumed: 0, master: null };
  const param = (value = 1) => ({
    value,
    goals: [],
    setValueAtTime() {},
    exponentialRampToValueAtTime(v) { assert.ok(v > 0, 'exponential ramps cannot reach 0'); },
    setTargetAtTime(v) { this.goals.push(v); },
  });
  const node = (extra = {}) => ({ connect: (to) => to, disconnect() {}, ...extra });
  const source = (kind) => node({ kind, frequency: param(), start(at) { log.notes.push({ kind, at }); }, stop() {} });
  const context = {
    state: 'suspended', currentTime: 0, sampleRate: 8000, destination: node(),
    resume: async () => { log.resumed += 1; context.state = 'running'; },
    createGain: () => { const g = node({ gain: param() }); log.master ??= g; return g; },
    createOscillator: () => source('tone'),
    createBufferSource: () => source('noise'),
    createBiquadFilter: () => node({ frequency: param(), Q: param() }),
    createBuffer: (_c, length) => ({ getChannelData: () => new Float32Array(length) }),
  };
  return { log, context };
}
function engineWith(audio = fakeAudio()) {
  const clock = { now: 0 };
  return { ...audio, clock, engine: new SoundEngine({ create: () => audio.context, now: () => clock.now }) };
}

test('every event has a short sound of its own, and none of them can clip', () => {
  const seen = new Set();
  for (const event of EVENTS) {
    const score = scoreOf(event, 3);
    assert.ok(score.length > 0, event);
    assert.ok(lengthOf(score) <= 1.6, `${event} ${lengthOf(score)}`);
    seen.add(JSON.stringify(score));
    for (let t = 0; t < lengthOf(score); t += 0.01) {
      const loud = score.filter((n) => t >= n.at && t < n.at + n.dur).reduce((sum, n) => sum + n.gain, 0);
      assert.ok(loud < 0.75, `${event} at ${t.toFixed(2)}: ${loud}`);
    }
  }
  assert.equal(seen.size, EVENTS.length);
});

test('right goes up and is bright, wrong goes down and stays low and warm', () => {
  const right = scoreOf('correct').filter((n) => n.wave === 'triangle').map((n) => n.freq);
  assert.deepEqual(right, [...right].sort((a, b) => a - b));
  const wrong = scoreOf('wrong');
  for (const n of wrong) assert.ok(n.freq < 260 && n.to < n.freq && n.cutoff <= 900);
  assert.ok(Math.max(...wrong.map((n) => n.freq)) < Math.min(...right));
});

test('combos at 3, 5 and 10 climb in pitch and in length', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 9, 10, 14, 15].map(comboTier), [0, 0, 1, 1, 2, 2, 3, 3, 3]);
  assert.deepEqual([...Array(21).keys()].filter(isComboMoment), [3, 5, 10, 15, 20]);
  const top = [3, 5, 10].map((row) => Math.max(...scoreOf('combo', row).map((n) => n.freq)));
  assert.ok(top[0] < top[1] && top[1] < top[2], top.join());
  const count = [3, 5, 10].map((row) => scoreOf('combo', row).length);
  assert.ok(count[0] < count[1] && count[1] < count[2]);
});

test('nothing sounds before the first tap; the tap opens the audio', () => {
  const { engine, log } = engineWith();
  assert.equal(engine.play('correct'), false);
  assert.equal(log.notes.length, 0);
  let ran = 0;
  engine.whenUnlocked(() => (ran += 1));
  assert.equal(ran, 0);
  engine.unlock();
  assert.deepEqual([ran, log.resumed], [1, 1]);
  assert.equal(engine.play('correct'), true);
  assert.ok(log.notes.length > 0);
});

test('audio that was interrupted, by a call for example, resumes with the next tap', () => {
  const { engine, log, context } = engineWith();
  engine.unlock();
  context.state = 'interrupted';
  engine.unlock();
  engine.unlock();
  assert.equal(log.resumed, 2);
});

test('quick taps: the same sound waits 50 ms, another one does not', () => {
  const { engine, clock } = engineWith();
  assert.ok(COOLDOWN_MS >= 40 && COOLDOWN_MS <= 60);
  engine.unlock();
  assert.equal(engine.play('tile'), true);
  clock.now = COOLDOWN_MS - 1;
  assert.equal(engine.play('tile'), false);
  assert.equal(engine.play('correct'), true);
  clock.now = COOLDOWN_MS;
  assert.equal(engine.play('tile'), true);
});

test('volume: off is silent, a talking mascot brings everything down to about a fifth', () => {
  const { engine, log } = engineWith();
  engine.unlock();
  engine.duck(true);
  assert.ok(DUCKED >= 0.2 && DUCKED <= 0.25);
  assert.equal(log.master.gain.goals.at(-1), DUCKED);
  engine.duck(false);
  assert.equal(log.master.gain.goals.at(-1), 1);
  engine.setLevel('soft');
  assert.ok(log.master.gain.goals.at(-1) > 0.3 && log.master.gain.goals.at(-1) < 0.6);
  engine.setLevel('off');
  assert.equal(engine.play('finish'), false);
  assert.equal(engine.playFanfare('nath'), null);
});

test('a browser without audio never throws', () => {
  const engine = new SoundEngine({ create: () => null });
  engine.unlock();
  assert.equal(engine.play('tap'), false);
  const broken = new SoundEngine({ create: () => { throw new Error('no'); } });
  broken.unlock();
  assert.equal(broken.play('tap'), false);
});

test('five tunes, each at the tempo of its song, different, and 6 to 9 seconds long', () => {
  const leads = new Set();
  for (const id of IDS) {
    assert.equal(TUNES[id].bpm, VICTORY_SONGS[id].bpm);
    const seconds = lengthOf(fanfareOf(id));
    assert.ok(seconds >= 6 && seconds <= 9, `${id} ${seconds}`);
    leads.add(TUNES[id].lead.join());
  }
  assert.equal(leads.size, IDS.length);
});

test('songs: a full id, a chorus, a tempo, and a beat inside the first beat', () => {
  for (const id of IDS) {
    const song = VICTORY_SONGS[id];
    assert.match(song.videoId, /^[\w-]{11}$/);
    assert.ok(song.start >= 0 && song.bpm >= 80 && song.bpm <= 180);
    assert.ok(song.beat >= 0 && song.beat < 60 / song.bpm, id);
    assert.equal(watchUrlOf(song), `https://www.youtube.com/watch?v=${song.videoId}&t=${Math.floor(song.start)}s`);
  }
});

/* ---------- the show ---------- */

let clock;
beforeEach(() => {
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  clock = 0;
});
const pass = (ms) => {
  for (let i = 0; i < ms; i += 10) {
    clock += 10;
    mock.timers.tick(10);
  }
};

async function show({ online = true, fail = false, unlocked = true, ready = true } = {}) {
  const calls = [];
  const audio = engineWith();
  if (unlocked) audio.engine.unlock();
  let events;
  const player = Object.fromEntries(
    ['cueVideoById', 'seekTo', 'playVideo', 'pauseVideo', 'setVolume', 'mute', 'unMute', 'destroy'].map((name) => [name, (...args) => void calls.push([name, ...args])])
  );
  const music = new VictoryMusic({
    engine: audio.engine,
    now: () => clock,
    online: () => online,
    makePlayer: async (_host, e) => {
      if (fail) throw new Error('blocked');
      events = e;
      return player;
    },
  });
  const names = () => calls.map(([name]) => name);
  const settle = async () => { for (let i = 0; i < 5; i += 1) await null; };
  music.mount({});
  music.prepare('nath');
  await settle();
  if (ready) {
    events?.onReady();
    events?.onState(5);
  }
  return { music, calls, names, events: () => events, audio, settle };
}

test('the song is cued early, at its chorus, and only after a first tap', async () => {
  const { calls } = await show();
  assert.deepEqual(calls, [['cueVideoById', { videoId: VICTORY_SONGS.nath.videoId, startSeconds: VICTORY_SONGS.nath.start }]]);
  const locked = await show({ unlocked: false });
  assert.equal(locked.events(), undefined);
  locked.audio.engine.unlock();
  await locked.settle();
  assert.ok(locked.events());
});

test('the last tap: chime, seek and play all happen before play() returns', async () => {
  const { music, names, audio } = await show();
  music.play('nath');
  assert.ok(audio.log.notes.length > 0, 'chime at 0 ms');
  assert.deepEqual(names().slice(-2), ['seekTo', 'playVideo']);
  assert.equal(music.getState().source, 'waiting');
});

test('the song plays for about half a minute at full volume, then fades and pauses', async () => {
  const { music, calls, events, audio } = await show();
  assert.ok(SHOW.end >= 25_000 && SHOW.end <= 30_000);
  music.play('nath');
  pass(400);
  events().onState(1);
  assert.ok(Math.abs(music.getState().beatAt - (clock + VICTORY_SONGS.nath.beat * 1000)) < 1);
  const notes = audio.log.notes.length;
  const volume = () => calls.filter(([n]) => n === 'setVolume').at(-1)[1];
  pass(24_000);
  assert.deepEqual([music.getState().source, music.getState().phase, volume()], ['song', 'dance', 100]);
  assert.equal(audio.log.notes.length, notes, 'the tune stays out of it');
  pass(SHOW.end - SHOW.dance - 24_000 - 50);
  assert.equal(music.getState().phase, 'outro');
  assert.ok(volume() <= 2, `faded to ${volume()}`);
  pass(100);
  assert.equal(calls.at(-1)[0], 'pauseVideo');
  assert.deepEqual([music.getState().phase, music.getState().source], ['done', 'off']);
});

test('YouTube too slow: the tune fills in after 1.2 s and loops; the song takes over when it comes', async () => {
  const { music, names, events, audio } = await show();
  music.play('nath');
  const before = audio.log.notes.length;
  pass(SONG_WAIT_MS - 20);
  assert.equal(audio.log.notes.length, before);
  pass(40);
  assert.equal(music.getState().source, 'tune');
  const once = audio.log.notes.length - before;
  assert.ok(once > 20);
  pass(8000);
  assert.equal(audio.log.notes.length - before, 2 * once, 'the tune starts over');
  // After an advertisement, or because the learner pressed play on the video itself.
  events().onState(1);
  assert.equal(music.getState().source, 'song');
  assert.notEqual(names().at(-1), 'pauseVideo');
  pass(20_000);
  assert.equal(audio.log.notes.length - before, 2 * once);
  assert.equal(music.getState().source, 'song', 'a late song still gets its full length');
  pass(SHOW.end - 20_000);
  assert.equal(music.getState().phase, 'done');
});

test('a player that is ready only after the last tap still gets its turn', async () => {
  const { music, names, events } = await show({ ready: false });
  music.play('nath');
  pass(2000);
  assert.deepEqual([music.getState().source, music.getState().video], ['tune', false]);
  events().onReady();
  assert.deepEqual(names(), ['cueVideoById'], 'play before the video is in place is error 2');
  events().onError(2);
  events().onState(-1);
  assert.equal(music.getState().video, true);
  events().onState(5);
  assert.deepEqual(names(), ['cueVideoById', 'playVideo']);
  events().onState(1);
  assert.deepEqual([music.getState().source, music.getState().video], ['song', true]);
});

test('pause holds the song, the dance and the clock; so does the button of YouTube', async () => {
  for (const ours of [true, false]) {
    const { music, names, events } = await show();
    music.play('nath');
    events().onState(1);
    pass(10_000);
    if (ours) music.setPaused(true);
    events().onState(2);
    if (ours) assert.equal(names().at(-1), 'pauseVideo');
    assert.equal(music.getState().paused, true);
    pass(60_000);
    assert.deepEqual([music.getState().paused, music.getState().source, music.getState().phase], [true, 'song', 'dance']);
    if (ours) music.setPaused(false);
    if (ours) assert.equal(names().at(-1), 'playVideo');
    events().onState(1);
    assert.equal(music.getState().paused, false);
    pass(15_000);
    assert.equal(music.getState().source, 'song');
    pass(4000);
    assert.equal(music.getState().phase, 'done');
    // The same button plays it all again.
    const { run } = music.getState();
    music.setPaused(false);
    assert.deepEqual([music.getState().run, music.getState().phase], [run + 1, 'intro']);
  }
});

test('pause and mute also work for the tune, and a loading song does not break the pause', async () => {
  const { music, names, audio } = await show({ online: false });
  music.play('dugong');
  pass(1000);
  music.setPaused(true);
  const quiet = audio.log.notes.length;
  pass(30_000);
  assert.equal(audio.log.notes.length, quiet);
  music.setPaused(false);
  assert.ok(audio.log.notes.length > quiet, 'the tune goes on');
  music.setMuted(true);
  const muted = audio.log.notes.length;
  pass(9000);
  assert.equal(audio.log.notes.length, muted);
  music.setMuted(false);
  assert.ok(audio.log.notes.length > muted);
  const slow = await show();
  slow.music.play('nath');
  pass(500);
  slow.music.setPaused(true);
  assert.equal(slow.names().at(-1), 'pauseVideo');
  assert.ok(!names().includes('playVideo'));
});

test('a video that may not be embedded is not asked for again', async () => {
  const { music, names, events } = await show();
  music.play('nath');
  events().onError(150);
  assert.deepEqual([music.getState().source, music.getState().video], ['tune', false]);
  pass(SHOW.end + 50);
  const plays = names().filter((n) => n === 'playVideo').length;
  music.play('nath');
  pass(SHOW.dance + 20);
  assert.equal(names().filter((n) => n === 'playVideo').length, plays);
  assert.equal(music.getState().source, 'tune');
});

test('offline, blocked, or no player at all: the tune follows the chime', async () => {
  for (const options of [{ online: false }, { fail: true }]) {
    const { music, names } = await show(options);
    music.play('dugong');
    pass(SHOW.dance + 20);
    assert.equal(music.getState().source, 'tune');
    assert.ok(!names().includes('playVideo'));
    music.stop();
  }
});

test('switched off: the show still runs, without music', async () => {
  const { music, names } = await show();
  music.configure('normal', false);
  music.play('nath');
  pass(SHOW.dance + 20);
  assert.deepEqual([music.getState().source, music.getState().phase], ['off', 'dance']);
  assert.ok(!names().includes('playVideo'));
});

test('nobody talks over the song: the finish screen has no spoken line and no ducking', () => {
  const stage = readSource('apps/english-app/src/components/victory/VictoryStage.tsx');
  assert.doesNotMatch(stage, /speakText|voiceLips/);
  assert.match(stage, /data-testid="victory-bubble"/);
  assert.doesNotMatch(readSource('apps/english-app/src/lib/victory-music.ts'), /duck/i);
  for (const file of ['victory/CelebrationLayer.tsx', 'quests/QuestList.tsx', 'league/LeaderboardView.tsx']) {
    assert.doesNotMatch(readSource(`apps/english-app/src/components/${file}`), /speakText/, file);
  }
});

test('the video follows its box and is cut off where the scrolling area ends', () => {
  const view = { left: 0, top: 0, width: 390, height: 700 };
  const box = (top) => frameBox({ left: 17, top, width: 356, height: 200 }, view);
  assert.deepEqual(box(300), { x: 17, y: 300, width: 356, height: 200, clip: [0, 0, 0, 0] });
  assert.deepEqual(box(560).clip, [0, 0, 60, 0]);
  assert.deepEqual(box(-50).clip, [50, 0, 0, 0]);
  assert.deepEqual(box(900).clip, [0, 0, 200, 0]);
});

test('mute, replay and leaving', async () => {
  const { music, names, events } = await show();
  music.play('nath');
  events().onState(1);
  music.setMuted(true);
  assert.equal(names().at(-1), 'mute');
  const { run } = music.getState();
  music.play('nath');
  assert.deepEqual([music.getState().run, music.getState().muted, music.getState().phase], [run + 1, false, 'intro']);
  assert.equal(names().at(-1), 'playVideo');
  music.stop();
  assert.equal(names().at(-1), 'pauseVideo');
  pass(SHOW.end);
  assert.deepEqual([music.getState().id, music.getState().phase], [null, 'done']);
});

test('the song starts inside the tap, not in an effect or a timer', () => {
  const lesson = readSource('apps/english-app/src/components/LessonPlayerView.tsx');
  const next = lesson.slice(lesson.indexOf('const next ='), lesson.indexOf('const judge ='));
  assert.match(next, /victoryMusic\.play\(mascotId\)/);
  assert.doesNotMatch(next, /await|setTimeout|useEffect/);
});

test('the video is at least 200 by 200 px, waits out of reach, and is absent from the front page; effects are never files', () => {
  const host = readSource('apps/english-app/src/components/victory/SoundHost.tsx');
  assert.match(host, /fixed top-0 left-0 h-\[200px\] w-\[356px\]/);
  assert.match(host, /inert=\{!shown\}/);
  assert.doesNotMatch(host, /h-px|w-px/);
  assert.match(host, /landing \? null/);
  const card = readSource('apps/english-app/src/components/victory/SongCard.tsx');
  assert.match(card, /aspect-video min-h-\[200px\] w-full max-w-\[356px\]/);
  assert.match(card, /t\('song\.karaoke'\)/);
  assert.match(card, /CONTROL = 'inline-flex h-12 w-12/);
  const files = sourceFiles('apps/english-app/public', /\.(mp3|ogg|wav|m4a|aac|webm)$/i);
  assert.deepEqual(files.filter((file) => !file.startsWith('apps/english-app/public/audio/')), [], 'only recorded voices, see audio.test.mjs');
  assert.ok(!sourceFiles('apps/english-app/src').some((file) => /duolingo\.com|d35aaqx5ub95lt/.test(readSource(file))));
  assert.ok(!fs.existsSync('apps/english-app/src/lib/sfx.ts'));
});

test('played before YouTube is ready: its methods are left alone and the tune plays', async () => {
  const { music, names } = await show({ ready: false });
  music.play('nath');
  music.setMuted(true);
  music.setMuted(false);
  pass(SHOW.end + 50);
  music.play('nath', 'chest');
  music.stop();
  assert.deepEqual(names(), []);
});

test('the three big moments start the same show, each with its own chime, and none of them twice', () => {
  const quest = readSource('apps/english-app/src/components/quests/QuestList.tsx');
  assert.match(quest, /if \(!gold\) soundEngine\.play\('chest'\);\s+else celebrate\(/);
  assert.match(quest, /\}, 'chest'\)/);
  const league = readSource('apps/english-app/src/components/league/LeaderboardView.tsx');
  assert.match(league, /!cheered\.current && opened\.result && opened\.result\.to > opened\.result\.from/);
  assert.match(league, /\}, 'league'\)/);
  assert.match(readSource('apps/english-app/src/components/LessonPlayerView.tsx'), /<VictoryStage/);
});

test('finish screen: narrow column, bubble that hugs its text without a close button, footer inside the screen', () => {
  const stage = readSource('apps/english-app/src/components/victory/VictoryStage.tsx');
  assert.match(stage, /w-fit max-w-\[280px\]/);
  assert.doesNotMatch(stage, /<button|Tutup|×/);
  assert.match(readSource('apps/english-app/src/components/lesson/LessonFooter.tsx'), /mx-auto flex w-full max-w-\[480px\] items-center gap-3 px-4/);
  const lesson = readSource('apps/english-app/src/components/LessonPlayerView.tsx');
  assert.match(lesson, /data-testid="lesson-done" className="flex w-full max-w-\[460px\] [^"]*lg:flex-row/);
  assert.match(lesson, /name="piala"/);
  assert.match(readSource('apps/english-app/src/components/lesson/HeartMeter.tsx'), /name="hati"[\s\S]*name="hati-patah"/);
});
