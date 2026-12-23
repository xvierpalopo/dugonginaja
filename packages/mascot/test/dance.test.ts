// Victory dance v1.9: locked to the song, whole body in it (knees and feet, not only arms), five temperaments.
import { F, IDS, RIG_PROFILES, box, matrix, mount, normalized, rotationOf, snapshot } from './support/rig.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { El } from './support/fakeSvg.ts';
import type { MascotId } from '../src/types.ts';

const { DANCE_BPM } = await import('../src/tempo.ts');
const { DANCE_BEATS, SWAPS, PHASES, STILL_BEAT } = await import('../src/rig/engine/dance.ts');
const { KNEE_MAX, creasePath, kneeBow, pantPath } = await import('../src/rig/engine/leg.ts');
const { ARM_LIMITS } = await import('../src/rig/engine/arm.ts');
const { sampleTrack } = await import('../src/rig/engine/math.ts');

const HUMANS = ['nath', 'jejes', 'vanvan', 'zazam'] as const;
/** Who dances the Brazil dance of v1.9; the others have their own, see choreography.test.ts. */
const BRAZIL: readonly MascotId[] = ['vanvan', 'dugong'];
const roundOf = (id: MascotId) => clipOf(id).duration / clipOf(id).beat!;
const FRAME = 1000 / 60;
const clipOf = (id: MascotId) => RIG_PROFILES[id].motion!.clips['victory-dance'];
const beatOf = (id: MascotId) => 60_000 / DANCE_BPM[id];

/** A dancer whose blend from idle is over, at beat 0 of a loop. */
function dancer(id: MascotId) {
  const m = mount(id, { quirks: false });
  m.d.setState('victory-dance');
  m.run(roundOf(id) * beatOf(id));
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
  test(`${id}: the loop is whole bars of the song and closes without a jump`, () => {
    for (const state of ['victory-dance', 'victory-sway'] as const) {
      const clip = RIG_PROFILES[id].motion!.clips[state];
      assert.ok(Math.abs(clip.beat! - beatOf(id)) < 1e-9);
      assert.ok(Math.abs((clip.duration / clip.beat!) % 4) < 1e-6);
      for (const [ch, track] of Object.entries(clip.tracks)) {
        track!.reduce((last, k) => (assert.ok(k[0] >= last, `${ch} keys in order`), k[0]), -1);
        assert.ok(Math.abs(sampleTrack(track!, 0) - sampleTrack(track!, clip.duration)) < 1e-6, `${state} ${ch}`);
      }
    }
    if (BRAZIL.includes(id)) assert.equal(clipOf(id).duration, DANCE_BEATS * clipOf(id).beat!);
    else assert.ok([16, 32].includes(Math.round(roundOf(id) * 1e6) / 1e6), `${roundOf(id)} beats`);
  });

  test(`${id}: no heart anywhere in the dance`, () => {
    const { root, run } = dancer(id);
    run(clipOf(id).duration, FRAME, () => assert.ok(!F.isVisible(root.rig('FX_Heart'))));
    assert.ok(!clipOf(id).tracks['fx.heart']);
  });

  if (BRAZIL.includes(id)) test(`${id}: one arm is up across the body, the other is out low, and they trade places on every swap`, () => {
    const { root, run } = dancer(id);
    const names = id === 'dugong' ? (['Flipper_L', 'Flipper_R'] as const) : (['Hand_Mitten_L', 'Hand_Mitten_R'] as const);
    const middle = (n: string) => { const b = box(root, n); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; };
    const crossing: string[] = [];
    let at = 0;
    for (const from of [0, DANCE_BEATS / 2]) {
      for (const [i, swap] of SWAPS.entries()) {
        const until = SWAPS[i + 1] ?? DANCE_BEATS / 2;
        const t = from + (swap + Math.min(until, swap + 1)) / 2 - 0.2;
        run((t - at) * beatOf(id));
        at = t;
        const [l, r] = [middle(names[0]), middle(names[1])];
        const body = middle(id === 'dugong' ? 'Torso_Base' : 'Pelvis')[0];
        // How far each hand is out on its own side; the crossing one is close to the middle or past it.
        const [outL, outR] = [body - l[0], r[0] - body];
        const cross = outL < outR ? 'L' : 'R';
        crossing.push(cross);
        if (id !== 'dugong') {
          const [up, low] = cross === 'L' ? [l, r] : [r, l];
          assert.ok(up[1] < low[1] - 14, `beat ${t}: hand across at ${up[1].toFixed(0)}, other hand at ${low[1].toFixed(0)}`);
          assert.ok(Math.max(outL, outR) > 45, `beat ${t}: the low arm swings away from the hip`);
          assert.ok(Math.min(outL, outR) < 14, `beat ${t}: the forearm reaches the middle of the chest`);
        }
      }
    }
    assert.equal(crossing.join(''), 'RLRLRLRLRL');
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

  test(`${id}: reduced motion is one still pose out of the dance`, () => {
    const { root, d, run } = mount(id, { reduced: true, state: 'victory-dance' });
    assert.ok(!F.isVisible(root.rig('FX_Heart')));
    const pose = snapshot(root);
    const rest = snapshot(mount(id, { reduced: true }).root);
    assert.notEqual(pose, rest);
    if (BRAZIL.includes(id)) assert.equal(clipOf(id).staticAt, STILL_BEAT * beatOf(id));
    const { writes } = d.stats;
    run(2000);
    assert.equal(d.stats.writes, writes);
  });
}

for (const id of HUMANS) {
  if (BRAZIL.includes(id)) test(`${id}: both knees bend outwards on the beat, and the standing leg straightens between beats`, () => {
    const { root, run } = dancer(id);
    const beat = beatOf(id);
    for (let b = 0; b < 4; b += 1) {
      const deep = [kneeOf(root, 'L'), kneeOf(root, 'R')];
      const low = hipY(root);
      run(beat / 2);
      const tall = [kneeOf(root, 'L'), kneeOf(root, 'R')];
      for (const i of [0, 1]) assert.ok(deep[i] > 14, `beat ${b}: knee ${deep[i].toFixed(1)}`);
      const standing = b < 2 ? 0 : 1;
      assert.ok(tall[standing] < deep[standing] * 0.6, `beat ${b}.5: ${tall[standing].toFixed(1)} after ${deep[standing].toFixed(1)}`);
      assert.ok(low > hipY(root) + 3, 'hips come down with the knees');
      run(beat / 2);
    }
  });

  if (BRAZIL.includes(id)) test(`${id}: the foot under the crossing arm works, the other one stays planted`, () => {
    const { root, run } = dancer(id);
    const beat = beatOf(id);
    const still = mount(id, { quirks: false });
    const rest = Object.fromEntries(['L', 'R'].map((s) => [s, box(still.root, `Shoe_${s}`)]));
    const free = ['R', 'L', 'R', 'L', 'R'] as const;
    let b = 0;
    for (const [i, swap] of SWAPS.entries()) {
      const until = SWAPS[i + 1] ?? DANCE_BEATS / 2;
      const [foot, planted] = free[i] === 'R' ? (['R', 'L'] as const) : (['L', 'R'] as const);
      let lifted = 0;
      let knee = -Infinity;
      run((swap + 0.1 - b) * beat);
      run((until - swap - 0.65) * beat, FRAME, () => {
        lifted = Math.max(lifted, rest[foot].y0 - box(root, `Shoe_${foot}`).y0);
        knee = Math.max(knee, kneeOf(root, foot) - kneeOf(root, planted));
        assert.ok(Math.abs(box(root, `Shoe_${planted}`).y1 - rest[planted].y1) < 2, `beat ${swap}: ${planted} on the floor`);
        assert.ok(Math.abs(box(root, `Shoe_${planted}`).x0 - rest[planted].x0) < 2.5, `beat ${swap}: ${planted} does not slide`);
      });
      b = until - 0.55;
      assert.ok(lifted > 4, `beat ${swap}: ${foot} lifted ${lifted.toFixed(1)}`);
      if (swap < PHASES.heel[0]) assert.ok(knee > 4, `beat ${swap}: the free knee bends more (${knee.toFixed(1)})`);
    }
  });

  if (BRAZIL.includes(id)) test(`${id}: beats 4 and 5 tap the heel out to the side, toes up, with the body leaning away`, () => {
    const { root, run } = dancer(id);
    const home = box(mount(id, { quirks: false }).root, 'Shoe_R');
    run(4.1 * beatOf(id));
    for (const b of [4.1, 5.1]) {
      const shoe = box(root, 'Shoe_R');
      assert.ok(shoe.x1 > home.x1 + 6, `beat ${b}: ${(shoe.x1 - home.x1).toFixed(1)} units out`);
      assert.ok(rotationOf(root.rig('Shoe_R')) < -15, `beat ${b}: toes up`);
      assert.ok(rotationOf(root.rig('Pelvis')) < -3 && rotationOf(root.rig('Head_Group')) < -5, `beat ${b}: lean to the standing leg`);
      run(beatOf(id));
    }
  });

  if (BRAZIL.includes(id)) test(`${id}: the bounce runs along a diagonal, never straight sideways`, () => {
    const { root, run } = dancer(id);
    const hips = () => { const [a, , c, , e] = matrix(root.rig('Pelvis')); return [a * 256 + c * 300 + e, hipY(root)]; };
    // The first crossing goes up to the left, the second up to the right.
    for (const side of [-1, -1, 1, 1]) {
      const low = hips();
      run(beatOf(id) / 2);
      const high = hips();
      assert.ok(low[1] - high[1] > 4 && side * (high[0] - low[0]) > 2, `${low.map(Math.round)} to ${high.map(Math.round)}`);
      run(beatOf(id) / 2);
    }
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

test('jejes: the smirk, tilted 14.6 degrees, behind the hand; a laugh once the arms fly open', () => {
  const { root, run } = dancer('jejes');
  const smirk: boolean[] = [];
  run(clipOf('jejes').duration, FRAME * 2, () => smirk.push(F.isVisible(root.rig('Mouth_Smirk'))));
  const share = smirk.filter(Boolean).length / smirk.length;
  assert.ok(share > 0.3 && share < 0.6, `smirk for ${share.toFixed(2)} of the dance`);
  run(0.5 * beatOf('jejes'));
  assert.ok(F.isVisible(root.rig('Mouth_Smirk')));
  const placed = /matrix\(([^)]+)\)/.exec(root.rig('Mouth_Smirk').children[0].getAttribute('transform') ?? root.rig('Mouth_Smirk').getAttribute('transform') ?? '')?.[1].split(' ').map(Number);
  assert.ok(placed);
  assert.ok(Math.abs((Math.atan2(placed[1], placed[0]) * 180) / Math.PI + 14.6) < 0.2);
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

/* ---------- the heart: a tap, and now and then while idle ---------- */

const HEART_MS = 1900;
for (const id of IDS) {
  const names = id === 'dugong' ? (['Flipper_L', 'Flipper_R'] as const) : (['Hand_Mitten_L', 'Hand_Mitten_R'] as const);

  test(`${id}: the first tap makes a heart between the hands, the second one is the character's own`, () => {
    const { root, d, run } = mount(id, { activity: true, quirks: false });
    run(500);
    d.poke();
    run(850);
    assert.ok(F.isVisible(root.rig('FX_Heart')));
    const heart = box(root, 'FX_Heart');
    const [l, r] = names.map((n) => box(root, n));
    assert.ok(l.x1 > heart.x0 - 4 && r.x0 < heart.x1 + 4, `hands ${l.x1.toFixed(0)} | ${heart.x0.toFixed(0)}-${heart.x1.toFixed(0)} | ${r.x0.toFixed(0)}`);
    assert.ok(heart.y1 > box(root, id === 'dugong' ? 'Head_Base' : 'Face_Base').y1, 'the face stays free');
    run(HEART_MS);
    assert.ok(!F.isVisible(root.rig('FX_Heart')));
    d.poke();
    run(700, FRAME, () => assert.ok(!F.isVisible(root.rig('FX_Heart'))));
    run(1500);
    d.poke();
    run(850);
    assert.ok(F.isVisible(root.rig('FX_Heart')), 'and the third is a heart again');
  });

  test(`${id}: the heart fades in and out without a jump, also when a feeling interrupts it`, () => {
    for (const interrupt of [false, true]) {
      const { root, d, run } = mount(id, { activity: true, quirks: false });
      run(500);
      d.poke();
      let last = names.map((n) => box(root, n).x0);
      let most = 0;
      const watch = () => {
        const now = names.map((n) => box(root, n).x0);
        most = Math.max(most, ...now.map((x, i) => Math.abs(x - last[i])));
        last = now;
      };
      run(800, FRAME, watch);
      if (interrupt) d.setState('retry');
      run(1600, FRAME, watch);
      // Dropped arms swing down as fast as in any other change of state.
      assert.ok(most < (interrupt ? 36 : 20), `${interrupt} ${most.toFixed(1)} units in one frame`);
      assert.ok(!F.isVisible(root.rig('FX_Heart')));
    }
  });

  test(`${id}: a heart of its own while idle, not too often, and never with reduced motion or in a lesson`, () => {
    const count = (opts: object, ms: number) => {
      const { root, run } = mount(id, opts);
      let n = 0;
      let was = false;
      run(ms, 1000 / 30, () => {
        const now = F.isVisible(root.rig('FX_Heart'));
        if (now && !was) n += 1;
        was = now;
      });
      return n;
    };
    const busy = count({ activity: true, quirks: false }, 120_000);
    assert.ok(busy >= 3 && busy <= 8, `${busy} hearts in two minutes`);
    assert.equal(count({ quirks: false }, 60_000), 0);
    assert.equal(count({ activity: true, reduced: true }, 40_000), 0);
    assert.equal(count({ state: 'victory-dance' }, 40_000), 0);
  });
}

test('jejes holds the heart crooked, nath holds it straight', () => {
  const tilt = (id: MascotId) => {
    const t = RIG_PROFILES[id].motion!.heart.tracks;
    return Math.abs(Math.abs(t['armL.rot']![0][1]) - Math.abs(t['armR.rot']![0][1]));
  };
  assert.ok(tilt('jejes') > 8);
  assert.ok(tilt('nath') < 1);
});

test('drumming on a mascot does not restart the heart or stack it', () => {
  const { root, d, run } = mount('nath', { activity: true, quirks: false });
  run(500);
  let seen = 0;
  let was = false;
  for (let i = 0; i < 8; i += 1) {
    d.poke();
    run(200, FRAME, () => {
      const now = F.isVisible(root.rig('FX_Heart'));
      if (now && !was) seen += 1;
      was = now;
    });
  }
  assert.equal(seen, 1);
});
