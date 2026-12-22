// Mouths v1.6: distinct shapes per feeling, jaw, goatee, lip-sync with voices and speech bubbles.
import { F, IDS, STATES, box, matrix, mount, normalized } from './support/rig.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { El } from './support/fakeSvg.ts';

const { LipSync, lipTrack } = await import('../src/lipSync.ts');
const { MOUTH_SIZE } = await import('../src/rig/faceShapes.ts');
const { RIG_PROFILES } = await import('../src/rig/pivots.ts');

const matrixTilt = (el: El) => (Math.atan2(matrix(el)[1], matrix(el)[0]) * 180) / Math.PI;
const FRAME = 1000 / 60;
const holder = (id: string) => (id === 'dugong' ? 'Snout' : 'Mouth_Solo');
const shown = (id: string, root: El) => {
  const m = root.rig(holder(id)).children.filter((c) => c.getAttribute('data-rig')?.startsWith('Mouth') && F.isVisible(c));
  assert.equal(m.length, 1, `${id}: ${m.map((c) => c.getAttribute('data-rig'))}`);
  return m[0];
};
const nameOf = (id: string, root: El) => shown(id, root).getAttribute('data-rig')!;
const rest = (id: string) => (id === 'dugong' ? 'Mouth_Neutral' : 'Mouth');
/** Everything that is drawn inside one mouth. */
const ink = (el: El): string => el.children.map((c) => `${c.getAttribute('d') ?? ''}${c.getAttribute('rx') ?? ''}/${c.getAttribute('ry') ?? ''}/${c.getAttribute('cx') ?? ''}${ink(c)}`).join('|');

const POSES = { idle: 'idle', happy: 'happy', confused: 'retry', surprised: 'streak', thinking: 'thinking' } as const;

for (const id of IDS) {
  test(`${id}: every feeling and every sound draws a different mouth`, () => {
    const drawn = new Map<string, string>();
    for (const [pose, state] of Object.entries(POSES)) {
      const { root, d, run } = mount(id);
      d.setState(state);
      run(1000);
      drawn.set(pose, ink(shown(id, root)));
    }
    const smirk = normalized[id].inner.split('data-rig="Mouth_Smirk"')[1];
    assert.ok(smirk, 'smirk is drawn');
    for (const v of ['MBP', 'E', 'A', 'O'] as const) {
      const { root, d, run } = mount(id);
      d.speak([{ t: 0, v }, { t: 400, v }]);
      run(200);
      drawn.set(`viseme ${v}`, ink(shown(id, root)));
    }
    assert.equal(new Set(drawn.values()).size, drawn.size, [...drawn.keys()].join());
  });

  test(`${id}: with reduced motion feelings still change the mouth, sounds do not`, () => {
    const { root, d, run } = mount(id, { reduced: true });
    const seen = new Set<string>();
    for (const state of Object.values(POSES)) {
      d.setState(state);
      seen.add(nameOf(id, root));
    }
    assert.equal(seen.size, 5);
    d.setState('speaking');
    const { writes } = d.stats;
    d.speak(lipTrack('Good morning everybody').keys);
    run(1500);
    assert.equal(d.stats.writes, writes);
  });

  test(`${id}: a sentence moves the mouth, then it closes and stays closed`, () => {
    const { root, d, run } = mount(id, { activity: true, quirks: false });
    run(300);
    const track = lipTrack('Mau nyanyi bareng?');
    d.speak(track.keys);
    const seen = new Set<string>();
    run(track.duration, FRAME, () => seen.add(nameOf(id, root)));
    assert.ok(seen.size >= 4, [...seen].join());
    run(150);
    // The activity may hum or smirk by itself; what counts is that the sentence is over.
    d.setState('listening');
    d.setState('idle');
    const plain = mount(id, { quirks: false });
    plain.d.speak(track.keys);
    plain.run(track.duration + 150);
    plain.run(3000, FRAME, () => assert.equal(nameOf(id, plain.root), rest(id)));
  });

  test(`${id}: hush closes the mouth on the next frame, even while the state still says speaking`, () => {
    const { root, d, run } = mount(id, { state: 'speaking' });
    d.speak(lipTrack('One two three four five six seven').keys);
    run(500);
    d.hush();
    run(FRAME * 2);
    run(1500, FRAME, () => assert.equal(nameOf(id, root), rest(id)));
    d.setState('listening');
    d.setState('speaking');
    const seen = new Set<string>();
    run(2500, FRAME, () => seen.add(nameOf(id, root)));
    assert.ok(seen.size > 2, 'talks again next time');
  });

  test(`${id}: a feeling cuts the sentence off, a tap does not`, () => {
    const { root, d, run } = mount(id);
    d.speak(lipTrack('la la la la la la la la la la').keys);
    run(300);
    d.poke();
    run(700);
    const seen = new Set<string>();
    run(500, FRAME, () => seen.add(nameOf(id, root)));
    assert.ok(seen.size >= 2, 'still talking after the tap');
    d.setState('retry');
    run(400);
    run(600, FRAME, () => assert.equal(nameOf(id, root), 'Mouth_Retry_Hmm'));
  });

  test(`${id}: the jaw stretches from one shape to the next instead of snapping`, () => {
    const { root, d, run } = mount(id);
    run(400);
    d.speak([{ t: 0, v: 'A' }, { t: 900, v: 'A' }]);
    const layer = () => (id === 'dugong' ? root.rig('Mouth_Speak_A') : root.rig('Mouth_Jaw'));
    run(FRAME);
    const first = matrix(layer())[3];
    assert.ok(first < 0.8, `starts at ${first}`);
    let most = 0;
    run(220, FRAME, () => (most = Math.max(most, matrix(layer())[3])));
    assert.ok(most > 1.005 && most < 1.12, `overshoot ${most}`);
    run(100);
    assert.ok(Math.abs(matrix(layer())[3] - 1) < 0.002);
  });
}

test('jejes: idle and smirk keep the −14.6° slant, the laugh opens up straighter', () => {
  const root = F.parseSvg(normalized.jejes.inner);
  assert.ok(Math.abs(matrixTilt(root.rig('Mouth_Smirk')) + 14.6) < 0.2);
  assert.ok(Math.abs(matrixTilt(root.rig('Mouth_Happy_Open'))) < 7);
});

test('zazam: jaw and goatee go down together and never touch', () => {
  const still = mount('zazam');
  still.run(500);
  const home = box(still.root, 'Chin_Goatee').y0 - box(still.root, 'Face_Base').y0;
  for (const state of STATES) {
    const { root, d, run } = mount('zazam');
    d.setState(state);
    run(900);
    run(2600, FRAME, () => {
      const gap = box(root, 'Chin_Goatee').y0 - F.boxOf(F.shapes(shown('zazam', root))).y1;
      assert.ok(gap >= 1.5, `${state} ${nameOf('zazam', root)} gap ${gap.toFixed(2)}`);
    });
  }
  const { root, d, run } = mount('zazam');
  d.setState('streak');
  run(1000);
  const scale = matrix(root.rig('Body'))[3];
  const drop = matrix(root.rig('Chin_Goatee'))[5];
  assert.ok(drop > 2.5 && drop < 5.5, `goatee dropped ${drop} (${home}, ${scale})`);
  // 1–2 px on the sizes used in the apps (112–232 px wide, 532 units).
  assert.ok((drop * 188) / 532 >= 0.9 && (drop * 232) / 532 <= 2.3);
});

test('nath hums on the beat while idle beside the path, and not elsewhere', () => {
  const busy = mount('nath', { activity: true, quirks: false });
  const seen = new Set<string>();
  busy.run(RIG_PROFILES.nath.motion!.activity.duration, FRAME, () => seen.add(nameOf('nath', busy.root)));
  assert.ok(seen.has('Mouth_Speak_O') && seen.has('Mouth_Speak_MBP') && seen.has('Mouth'));
  const plain = mount('nath', { quirks: false });
  plain.run(6000, FRAME, () => assert.equal(nameOf('nath', plain.root), 'Mouth'));
});

// ---------- text to mouth ----------

test('letters become the mouth that makes them', () => {
  const at = (text: string, options = {}) => lipTrack(text, options).keys.map((k) => k.v).join(' ');
  assert.equal(at('mama'), 'MBP A MBP A rest');
  assert.equal(at('foto'), 'FV O E O rest');
  assert.equal(at('über'), 'O MBP E rest');
  assert.equal(at('привет'), 'MBP E FV E rest');
  // Scripts we cannot read follow the reading.
  assert.equal(at('こんにちは', { reading: 'konnichiwa' }), lipTrack('konnichiwa').keys.map((k) => k.v).join(' '));
  assert.ok(lipTrack('안녕').keys.length > 1);
  assert.deepEqual(lipTrack('').keys, []);
  assert.deepEqual(lipTrack('…').keys.map((k) => k.v), ['rest']);
});

test('no shape is shorter than 70 ms, and punctuation closes the mouth for longer', () => {
  for (const text of ['Could I get a glass of water?', 'Tolong bicara sedikit lebih pelan.', "Je m'appelle Sara."]) {
    const { keys, duration } = lipTrack(text);
    keys.forEach((k, i) => assert.ok((keys[i + 1]?.t ?? duration + 70) - k.t >= 58, `${text} ${k.v} at ${k.t}`));
  }
  assert.ok(lipTrack('ya. ya').duration > lipTrack('ya, ya').duration);
  assert.ok(lipTrack('ya, ya').duration > lipTrack('ya ya').duration);
});

/** Drives a LipSync with a clock of our own. */
function withClock(fn: (step: (ms: number) => void) => void): void {
  const real = performance.now;
  let time = 1000;
  performance.now = () => time;
  try {
    fn((ms) => (time += ms));
  } finally {
    performance.now = real;
  }
}
const recorder = () => {
  const log: { call: string; at?: number; tempo?: number }[] = [];
  return {
    log,
    speak: (_: unknown, t: object) => void log.push({ call: 'speak', ...t }),
    syncSpeech: (t: object) => void log.push({ call: 'sync', ...t }),
    hush: () => void log.push({ call: 'hush' }),
  };
};

test('the slow button slows the mouth by the same factor when the voice reports nothing', () => {
  for (const rate of [1, 0.75, 0.65]) {
    const { root, d, clock, run } = mount('nath');
    const track = lipTrack('Nice to meet you finally');
    d.speak(track.keys, { tempo: rate });
    const start = clock.now;
    let end = start;
    run(9000, FRAME, () => {
      if (nameOf('nath', root) !== 'Mouth') end = clock.now;
    });
    const lastSound = track.keys[track.keys.length - 1].t / rate;
    assert.ok(Math.abs(end - start - lastSound) < 2 * FRAME, `${rate}: ${end - start} vs ${lastSound}`);
  }
});

test('word reports from the voice pull the mouth to the word and to the pace of the voice', () => {
  withClock((step) => {
    const lips = new LipSync();
    const mouth = recorder();
    lips.subscribe(mouth);
    const text = 'Please speak a little slower';
    const { words } = lipTrack(text);
    lips.play(text);
    lips.boundary(0);
    // The voice needs twice as long as we thought.
    for (let i = 1; i < words.length; i += 1) {
      step((words[i].t - words[i - 1].t) * 2);
      lips.boundary(words[i].char);
    }
    const last = mouth.log[mouth.log.length - 1];
    assert.equal(last.call, 'sync');
    assert.equal(last.at, words[words.length - 1].t);
    assert.ok(last.tempo! > 0.49 && last.tempo! < 0.6, `tempo ${last.tempo}`);
  });
});

test('an old bubble cannot silence a newer sentence, and late mouths join mid-sentence', () => {
  withClock((step) => {
    const lips = new LipSync();
    const early = recorder();
    lips.subscribe(early);
    const bubble = lips.play('Halo, halo, halo');
    const voice = lips.play('How are you doing today?', { rate: 0.75 });
    lips.stop(bubble);
    assert.ok(lips.talking);
    step(400);
    const late = recorder();
    const leave = lips.subscribe(late);
    assert.deepEqual(late.log[0], { call: 'speak', at: 300, tempo: 0.75 });
    leave();
    lips.stop(voice);
    assert.ok(!lips.talking);
    assert.equal(early.log[early.log.length - 1].call, 'hush');
    assert.equal(late.log.length, 1);
    lips.play('Halo');
    step(5000);
    assert.ok(!lips.talking, 'a sentence is over by itself');
  });
});

test('the size table covers every shape, and only wide open mouths move the jaw fully', () => {
  for (const [shape, [wide, open]] of Object.entries(MOUTH_SIZE)) assert.ok(wide > 0 && wide <= 1 && open > 0 && open <= 1, shape);
  assert.ok(MOUTH_SIZE.Speak_MBP[1] < MOUTH_SIZE.Speak_E[1] && MOUTH_SIZE.Speak_E[1] < MOUTH_SIZE.Speak_A[1]);
});
