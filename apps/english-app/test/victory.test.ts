// Victory songs, their beat, and the song card. Run from the repo root:
// node --import ./scripts/ts-hooks.mjs --test apps/english-app/test/victory.test.ts
import test, { beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DANCE_BPM } from '../../../packages/mascot/src/tempo.ts';
import { RIG_PROFILES } from '../../../packages/mascot/src/rig/pivots.ts';
import { SHOW, SONG_WAIT_MS, VICTORY_SONGS, VictoryMusic, type PlayerEvents } from '../src/lib/victory-music.ts';
import { fanfareOf, lengthOf, SoundEngine } from '../src/lib/sound-engine.ts';
import { karaokeHrefForSong } from '../src/lib/bridge-config.ts';

const read = (file: string) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
const IDS = ['nath', 'jejes', 'vanvan', 'zazam', 'dugong'] as const;
const PLAY_S = (SHOW.end - SHOW.dance) / 1000;

test('the five videos, the second each one starts at, and the tempo', () => {
  const list = Object.fromEntries(IDS.map((id) => [id, [VICTORY_SONGS[id].videoId, VICTORY_SONGS[id].start, VICTORY_SONGS[id].bpm]]));
  assert.deepEqual(list, {
    nath: ['k7Nns3-L-9I', 30.3, 130],
    jejes: ['9s4u7Jg3WCw', 24.1, 128],
    zazam: ['7DWGyMbNoGw', 41, 117.45],
    // Unchanged.
    vanvan: ['putCWm1pff4', 16.9, 134.75],
    dugong: ['2NvinfnNd1c', 3.5, 120],
  });
  for (const id of IDS) assert.equal(VICTORY_SONGS[id].bpm, DANCE_BPM[id]);
});

test('the song plays 27.7 seconds, inside the recording, and beat 0 is the measured drop', () => {
  assert.ok(Math.abs(PLAY_S - 27.7) < 1e-9);
  // Length of the recordings, and the drops found in them, in seconds.
  const measured = { nath: [343, 30.646], jejes: [231, 24.43], zazam: [362, 41.347] } as const;
  for (const [id, [length, drop]] of Object.entries(measured) as [keyof typeof measured, readonly [number, number]][]) {
    const { start, beat } = VICTORY_SONGS[id];
    assert.ok(start + PLAY_S < length, id);
    assert.ok(Math.abs(start + beat - drop) < 0.02, `${id}: ${start + beat} for ${drop}`);
  }
});

test('dance, song and spare tune share one tempo', () => {
  for (const id of IDS) {
    const { beat } = RIG_PROFILES[id].motion!.clips['victory-dance'];
    assert.ok(Math.abs(beat! - 60_000 / VICTORY_SONGS[id].bpm) < 1e-9, id);
    const seconds = lengthOf(fanfareOf(id));
    assert.ok(seconds > 6 && seconds < 9, id);
  }
});

test('karaoke opens each song in the language it is sung in', () => {
  assert.match(karaokeHrefForSong(VICTORY_SONGS.jejes), /sourceLang=vi/);
  for (const id of ['nath', 'zazam', 'vanvan', 'dugong'] as const) assert.match(karaokeHrefForSong(VICTORY_SONGS[id]), /sourceLang=id/);
});

/* ---------- the clock of the song ---------- */

let clock = 0;
beforeEach(() => {
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  clock = 0;
});
const pass = (ms: number) => {
  for (let i = 0; i < ms; i += 10) {
    clock += 10;
    mock.timers.tick(10);
  }
};
async function show(id: (typeof IDS)[number]) {
  let events!: PlayerEvents;
  const song = { at: VICTORY_SONGS[id].start };
  const nothing = () => {};
  const engine = new SoundEngine({ create: () => null });
  engine.unlock();
  const music = new VictoryMusic({
    engine,
    now: () => clock,
    online: () => true,
    makePlayer: (_host, e) => {
      events = e;
      return { cueVideoById: nothing, seekTo: nothing, playVideo: nothing, pauseVideo: nothing, setVolume: nothing, mute: nothing, unMute: nothing, destroy: nothing, getCurrentTime: () => song.at };
    },
  });
  music.mount({} as HTMLElement);
  music.prepare(id);
  for (let i = 0; i < 5; i += 1) await null;
  events.onReady();
  events.onState(5);
  return { music, song, events: () => events };
}

test('PLAYING puts beat 0 of the dance on the drop, also when the song joins in the middle', async () => {
  for (const id of ['nath', 'jejes', 'zazam'] as const) {
    const { music, song, events } = await show(id);
    const { start, beat } = VICTORY_SONGS[id];
    music.play(id);
    pass(SONG_WAIT_MS + 100);
    assert.equal(music.getState().source, 'tune');
    const tune = music.getState().beatAt!;
    assert.ok(clock - tune <= 110, 'the tune starts on beat 0 as well');
    song.at = start + 5;
    events().onState(1);
    assert.equal(music.getState().source, 'song');
    assert.ok(Math.abs(music.getState().beatAt! - (clock + (beat - 5) * 1000)) < 1);
    music.stop();
  }
});

test('a song that lags behind its PLAYING event takes the dance along; small wobble does not', async () => {
  const { music, song, events } = await show('nath');
  music.play('nath');
  events().onState(1);
  const first = music.getState().beatAt!;
  const run = (ms: number, rate = 1) => {
    for (let i = 0; i < ms; i += 10) {
      song.at += 0.01 * rate;
      pass(10);
    }
  };
  run(990);
  song.at += 0.01 - 0.02;
  pass(10);
  assert.equal(music.getState().beatAt, first, '20 ms is left alone');
  song.at -= 0.18;
  run(1000);
  assert.ok(Math.abs(music.getState().beatAt! - first - 200) < 15, `${music.getState().beatAt! - first}`);
  music.stop();
  const { beatAt } = music.getState();
  pass(3000);
  assert.equal(music.getState().beatAt, beatAt, 'nothing is measured after the show');
});

test('the spare tune goes round without starting the dance over', async () => {
  const { music } = await show('zazam');
  music.play('zazam');
  pass(SONG_WAIT_MS + 20);
  const { beatAt } = music.getState();
  pass(9000);
  assert.deepEqual([music.getState().source, music.getState().beatAt], ['tune', beatAt]);
  music.setPaused(true);
  pass(5000);
  music.setPaused(false);
  assert.ok(music.getState().beatAt! > beatAt! + 9000, 'after a pause both start on beat 0');
  music.stop();
});

/* ---------- the card ---------- */

test('the player: 200 by 200 px at least at every width, visible, with nothing on top', () => {
  const card = read('components/victory/SongCard.tsx');
  // 240 px beside the text, up to 356 px on a phone; the height never goes below 200 px.
  assert.match(card, /sm:w-\[240px\]/);
  assert.match(card, /ref=\{slot\}[^>]*min-h-\[200px\] w-full max-w-\[356px\]/);
  const smallest = 320 - 2 * 16 - 2 * 8 - 2 * 2;
  assert.ok(Math.min(smallest, 240) >= 200);
  assert.doesNotMatch(card, /opacity-0|hidden[^"]*song-slot|scale-/);
  const host = read('components/victory/SoundHost.tsx');
  assert.match(host, /shown \? 'z-\[55\]'/);
  assert.match(host, /h-\[200px\] w-\[356px\]/);
  assert.ok(!/transition-all|ease-linear/.test(card + host));
});

test('the card names the song and the character, and its buttons are 48 px', () => {
  const card = read('components/victory/SongCard.tsx');
  for (const part of ['song.title', 'song.artist', 'displayName', 'song-pause', 'song-mute', 'song.karaoke']) assert.ok(card.includes(part), part);
  assert.match(card, /inline-flex h-12 w-12/);
  // “Now playing” is said of the song only, never of the spare tune.
  assert.match(card, /source === 'song' && !still \? 'song\.playing'/);
  for (const lang of ['id', 'en', 'ja', 'ko']) {
    const messages = JSON.parse(read(`messages/${lang}.json`));
    assert.ok(messages['song.playing'] && messages['song.victory'], lang);
  }
});

test('no TikTok player and no song file in the app', () => {
  for (const file of ['components/victory/SongCard.tsx', 'components/victory/SoundHost.tsx', 'lib/victory-music.ts']) assert.doesNotMatch(read(file), /tiktok|\.mp3/i);
});
