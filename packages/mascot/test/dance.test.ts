// Victory dance v1.8: locked to the song, whole body in it (knees and feet, not only arms), five temperaments.
import { F, IDS, RIG_PROFILES, box, matrix, mount, normalized, rotationOf } from './support/rig.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { El } from './support/fakeSvg.ts';
import type { MascotId } from '../src/types.ts';

const { DANCE_BPM } = await import('../src/tempo.ts');
const { DANCE_BEATS, HEART_BEAT } = await import('../src/rig/engine/dance.ts');
const { KNEE_MAX, creasePath, kneeBow, pantPath } = await import('../src/rig/engine/leg.ts');
const { ARM_LIMITS } = await import('../src/rig/engine/arm.ts');
const { sampleTrack } = await import('../src/rig/engine/math.ts');

const HUMANS = ['nath', 'jejes', 'vanvan', 'zazam'] as const;
const FRAME = 1000 / 60;
const clipOf = (id: MascotId) => RIG_PROFILES[id].motion!.clips['victory-dance'];
const beatOf = (id: MascotId) => 60_000 / DANCE_BPM[id];

/** A dancer whose blend from idle is over, at beat 0 of a loop. */
function dancer(id: MascotId) {
  const m = mount(id, { quirks: false });
  m.d.setState('victory-dance');
  m.run(DANCE_BEATS * beatOf(id));
  return m;
}
/** Knee, away from the straight line between hip and hem, outwards = positive. Read from the drawn path. */
function kneeOf(root: El, side: 'L' | 'R'): number {
  const el = root.rig(`Pant_${side}`);
  const rest = el.getAttribute('data-pant')!.split(' ').map(Number);
  const nums = el.getAttribute('d')!.match(/-?[\d.]+/g)!.map(Number);
  if (nums.length === rest.length) return 0;
  // M2 C6, then L2 Q4: the control point of the right edge is number 6 and 7 after them.
  const control = nums[10];
  const straight = (rest[6] + rest[8]) / 2;
  return (control - straight) * (side === 'L' ? -1 : 1);
}
/** Height of the hips: the middle of the pelvis, whatever the lean. */
const hipY = (root: El) => {
  const [, b, , d, , f] = matrix(root.rig('Pelvis'));
  return b * 256 + d * 300 + f;
};

for (const id of IDS) {
  test(`${id}: the loop is 16 beats of the song and closes without a jump`, () => {
    for (const state of ['victory-dance', 'victory-sway'] as const) {
      const clip = RIG_PROFILES[id].motion!.clips[state];
      assert.ok(Math.abs(clip.beat! - beatOf(id)) < 1e-9);
      assert.ok(Math.abs((clip.duration / clip.beat!) % 4) < 1e-6);
      for (const [ch, track] of Object.entries(clip.tracks)) {
        track!.reduce((last, k) => (assert.ok(k[0] >= last, `${ch} keys in order`), k[0]), -1);
        assert.ok(Math.abs(sampleTrack(track!, 0) - sampleTrack(track!, clip.duration)) < 1e-6, `${state} ${ch}`);
      }
    }
    assert.equal(clipOf(id).duration, DANCE_BEATS * clipOf(id).beat!);
  });

  test(`${id}: hands hold a heart on beat 3, and only then`, () => {
    const { root, run } = dancer(id);
    run(HEART_BEAT * beatOf(id));
    assert.ok(F.isVisible(root.rig('FX_Heart')));
    const heart = box(root, 'FX_Heart');
    const names = id === 'dugong' ? (['Flipper_L', 'Flipper_R'] as const) : (['Hand_Mitten_L', 'Hand_Mitten_R'] as const);
    const [l, r] = names.map((n) => box(root, n));
    assert.ok(l.x1 > heart.x0 - 4 && r.x0 < heart.x1 + 4, `hands ${l.x1.toFixed(0)} | ${heart.x0.toFixed(0)}–${heart.x1.toFixed(0)} | ${r.x0.toFixed(0)}`);
    const face = box(root, id === 'dugong' ? 'Head_Base' : 'Face_Base');
    assert.ok(heart.y1 > face.y1, 'the face stays free');
    run(2 * beatOf(id));
    assert.ok(!F.isVisible(root.rig('FX_Heart')));
  });

  test(`${id}: joins the beat of the song from anywhere, without a jump`, () => {
    const { root, d, clock, run } = mount(id, { quirks: false });
    d.setState('victory-dance');
    run(700);
    const body = id === 'dugong' ? 'Body_Group' : 'Pelvis';
    const before = matrix(root.rig(body))[5];
    const at = clock.now + 137;
    d.alignBeat(at);
    d.tick(clock.now);
    assert.ok(Math.abs(matrix(root.rig(body))[5] - before) < 0.01, 'same pose on the switching frame');
    run(4000);
    // Lowest point of the body falls on a beat.
    let low = { y: -Infinity, t: 0 };
    run(beatOf(id), FRAME, () => {
      const y = id === 'dugong' ? matrix(root.rig(body))[5] : hipY(root);
      if (y > low.y) low = { y, t: clock.now };
    });
    const off = ((((low.t - at) % beatOf(id)) + 1.5 * beatOf(id)) % beatOf(id)) - beatOf(id) / 2;
    assert.ok(Math.abs(off) < 45, `${off.toFixed(0)} ms off the beat`);
  });

  test(`${id}: reduced motion shows the heart and stands still`, () => {
    const { root, d, run } = mount(id, { reduced: true, state: 'victory-dance' });
    assert.ok(F.isVisible(root.rig('FX_Heart')));
    const { writes } = d.stats;
    run(2000);
    assert.equal(d.stats.writes, writes);
  });
}

for (const id of HUMANS) {
  test(`${id}: both knees bend outwards on the beat and straighten between beats`, () => {
    const { root, run } = dancer(id);
    const beat = beatOf(id);
    for (let b = 0; b < 4; b += 1) {
      const deep = [kneeOf(root, 'L'), kneeOf(root, 'R')];
      const low = hipY(root);
      run(beat / 2);
      const tall = [kneeOf(root, 'L'), kneeOf(root, 'R')];
      for (const i of [0, 1]) {
        assert.ok(deep[i] > 14, `beat ${b}: knee ${deep[i].toFixed(1)}`);
        assert.ok(tall[i] < deep[i] * 0.75, `beat ${b}.5: ${tall[i].toFixed(1)} after ${deep[i].toFixed(1)}`);
      }
      assert.ok(low > hipY(root) + 3, 'hips come down with the knees');
      run(beat / 2);
    }
  });

  test(`${id}: weight changes foot: one lifts and bends, the other stays where it is`, () => {
    const { root, run } = dancer(id);
    const beat = beatOf(id);
    const ground = ['L', 'R'].map((s) => box(root, `Shoe_${s}`).y1);
    const tops = ['L', 'R'].map((s) => box(root, `Shoe_${s}`).y0);
    const xs = ['L', 'R'].map((s) => box(root, `Shoe_${s}`).x0);
    // Four beats on both feet: nothing slides.
    run(4 * beat, FRAME, () => ['L', 'R'].forEach((s, i) => {
      assert.ok(Math.abs(box(root, `Shoe_${s}`).y1 - ground[i]) < 1.2, `${s} on the floor`);
      assert.ok(Math.abs(box(root, `Shoe_${s}`).x0 - xs[i]) < 1.2, `${s} does not slide`);
    }));
    const lifted: string[] = [];
    for (let b = 4; b < 8; b += 1) {
      run(beat / 2);
      const up = ['L', 'R'].filter((s, i) => box(root, `Shoe_${s}`).y0 < tops[i] - 4);
      assert.equal(up.length, 1, `beat ${b}.5: ${up.join('+') || 'none'}`);
      const other = up[0] === 'L' ? 'R' : 'L';
      assert.ok(kneeOf(root, up[0] as 'L' | 'R') > kneeOf(root, other) + 4, 'the free leg bends more');
      // The hips moved over the foot that stays: left foot free, hips to the right.
      const [a, , c, , e] = matrix(root.rig('Pelvis'));
      assert.equal(Math.sign(a * 256 + c * 300 + e - 256), up[0] === 'L' ? 1 : -1, `beat ${b}.5`);
      lifted.push(up[0]);
      run(beat / 2);
    }
    assert.deepEqual(lifted, ['L', 'R', 'L', 'R']);
  });

  test(`${id}: every joint keeps its limits for the whole dance`, () => {
    const clip = clipOf(id);
    for (const [ch, [lo, hi]] of [['arm', ARM_LIMITS.shoulder], ['elbow', ARM_LIMITS.elbow], ['wrist', ARM_LIMITS.wrist]] as const) {
      for (const [side, out] of [['L', 1], ['R', -1]] as const) {
        for (const [t, v] of clip.tracks[`${ch}${side}.rot`]!) assert.ok(out * v >= lo && out * v <= hi, `${ch}${side} ${v} at ${t}`);
      }
    }
    const { root, run } = dancer(id);
    run(clip.duration, FRAME, () => {
      for (const side of ['L', 'R'] as const) {
        const knee = kneeOf(root, side);
        assert.ok(knee >= -0.5 && knee <= KNEE_MAX * 2, `knee ${knee}`);
        assert.ok(!/NaN|Infinity/.test(root.rig(`Pant_${side}`).getAttribute('d')!));
      }
    });
  });

  test(`${id}: glasses, goatee and mouth ride with the head`, () => {
    const { root, run } = dancer(id);
    const parts = ['Glasses', 'Chin_Goatee'].filter((n) => normalized[id].inner.includes(`data-rig="${n}"`));
    run(clipOf(id).duration, FRAME, () => {
      for (const n of parts) assert.ok(Math.hypot(matrix(root.rig(n))[4], matrix(root.rig(n))[5]) < 6, n);
    });
  });
}

test('five temperaments: how deep, how wide and how fast differ for everybody', () => {
  const stats = Object.fromEntries(IDS.map((id) => {
    const { root, run } = dancer(id);
    const m = { hip: [] as number[], side: [] as number[] };
    run(clipOf(id).duration, FRAME, () => {
      m.hip.push(id === 'dugong' ? matrix(root.rig('Body_Group'))[5] : hipY(root));
      m.side.push(box(root, id === 'dugong' ? 'Torso_Base' : 'Pelvis').x0);
    });
    const span = (v: number[]) => Math.max(...v) - Math.min(...v);
    return [id, { deep: span(m.hip), wide: span(m.side) }];
  })) as Record<MascotId, { deep: number; wide: number }>;
  assert.ok(stats.vanvan.deep > stats.jejes.deep && stats.vanvan.deep > stats.nath.deep, 'vanvan goes lowest');
  assert.ok(stats.zazam.deep < stats.jejes.deep && stats.zazam.deep < stats.nath.deep, 'zazam stays cool');
  assert.ok(stats.nath.wide > stats.jejes.wide && stats.nath.wide > stats.zazam.wide, 'nath swings the hips');
  assert.equal(new Set(IDS.map((id) => JSON.stringify(clipOf(id).tracks['head.rot']))).size, IDS.length);
});

test('jejes keeps the smirk, tilted 14.6 degrees, and holds the heart crooked', () => {
  const { root, run } = dancer('jejes');
  run(clipOf('jejes').duration, FRAME * 2, () => assert.ok(F.isVisible(root.rig('Mouth_Smirk'))));
  const placed = /matrix\(([^)]+)\)/.exec(root.rig('Mouth_Smirk').children[0].getAttribute('transform') ?? root.rig('Mouth_Smirk').getAttribute('transform') ?? '')?.[1].split(' ').map(Number);
  assert.ok(placed);
  assert.ok(Math.abs((Math.atan2(placed[1], placed[0]) * 180) / Math.PI + 14.6) < 0.2);
  const at = (id: MascotId, side: 'L' | 'R') => Math.abs(sampleTrack(clipOf(id).tracks[`arm${side}.rot`]!, HEART_BEAT * beatOf(id)));
  assert.ok(Math.abs(at('jejes', 'L') - at('jejes', 'R')) > 8);
  assert.ok(Math.abs(at('nath', 'L') - at('nath', 'R')) < 1);
});

test('dugong: tail left and right, body squashed and stretched, no human joints', () => {
  const { tracks } = clipOf('dugong');
  assert.ok(!Object.keys(tracks).some((ch) => /^(elbow|wrist|knee|foot|shoe)/.test(ch)));
  const { root, run } = dancer('dugong');
  const tail: number[] = [];
  const tall: number[] = [];
  run(clipOf('dugong').duration, FRAME, () => {
    tail.push(rotationOf(root.rig('Tail_Fluke')) - rotationOf(root.rig('Torso_Base')));
    tall.push(matrix(root.rig('Body_Group'))[3]);
  });
  assert.ok(Math.max(...tail) > 8 && Math.min(...tail) < -8, `tail ${Math.min(...tail).toFixed(0)}…${Math.max(...tail).toFixed(0)}`);
  assert.ok(Math.max(...tall) > 1.02 && Math.min(...tall) < 0.97);
});

test('a voice moves the mouth while the body keeps swaying', () => {
  for (const id of IDS) {
    const { root, d, run } = mount(id, { quirks: false });
    d.setState('victory-sway');
    run(400);
    d.speak([{ t: 0, v: 'O' }, { t: 600, v: 'rest' }]);
    const x: number[] = [];
    run(500, FRAME, () => x.push(rotationOf(root.rig(id === 'dugong' ? 'Torso_Base' : 'Pelvis'))));
    assert.ok(F.isVisible(root.rig('Mouth_Speak_O')), id);
    assert.ok(Math.max(...x) - Math.min(...x) > 0.2, id);
  }
});

test('talking: one forearm folds as the knees bend, and they take turns', () => {
  for (const id of HUMANS) {
    const clip = RIG_PROFILES[id].motion!.clips['victory-sway'];
    const at = (ch: 'elbowL.rot' | 'elbowR.rot' | 'upper.ty', b: number) => sampleTrack(clip.tracks[ch]!, b * clip.beat!);
    assert.ok(at('elbowL.rot', 0) < -90 && at('elbowR.rot', 0) < 40);
    assert.ok(at('elbowR.rot', 1) > 90 && at('elbowL.rot', 1) > -40);
    for (const b of [0, 1, 2, 3]) assert.ok(at('upper.ty', b) > at('upper.ty', b + 0.5) + 2, `${id} beat ${b}`);
  }
});

test('knees: nothing to see when the leg is straight, never past the limit, always outwards', () => {
  assert.equal(kneeBow(160, 160), 0);
  assert.equal(kneeBow(160, 170), 0);
  let last = 0;
  for (let d = 160; d >= 60; d -= 1) {
    const bow = kneeBow(160, d);
    assert.ok(bow >= last && bow <= KNEE_MAX, `${d}: ${bow}`);
    last = bow;
  }
  for (const id of HUMANS) {
    const root = F.parseSvg(normalized[id].inner);
    for (const side of ['L', 'R']) {
      const n = root.rig(`Pant_${side}`).getAttribute('data-pant')!.split(' ').map(Number);
      const p = Array.from({ length: 13 }, (_, i) => [n[2 * i], n[2 * i + 1]] as const);
      assert.equal(root.rig(`Pant_${side}`).getAttribute('d'), pantPath(p, 0));
      // Hip and hem do not move with the knee.
      const bent = pantPath(p, 25);
      assert.ok(bent.startsWith(pantPath(p, 0).split('L')[0]));
      assert.ok(!/NaN/.test(bent + creasePath(p, -25)));
      assert.equal(root.rig(`Knee_Fold_${side}`).getAttribute('display'), 'none');
    }
  }
});

test('the other states keep the legs they had: no knee outside the dance', () => {
  for (const id of HUMANS) {
    const { root, d, run } = mount(id);
    for (const state of ['idle', 'happy', 'streak', 'retry', 'speaking'] as const) {
      d.setState(state);
      run(1500, FRAME * 2, () => assert.equal(kneeOf(root, 'L'), 0));
    }
  }
});
