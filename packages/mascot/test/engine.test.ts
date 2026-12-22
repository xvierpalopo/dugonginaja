// Run: node --test packages/mascot/test/
// Rig engine v1.2: math, clips, visemes, Solo mapping, inertialization, foot solver, LOD, graceful
// degrade, and world-space clearance checks on the real FigCraft exports (fake DOM, no browser).
import './support/resolveTs.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { MascotExpression, MascotId } from '../src/types.ts';
import type { El } from './support/fakeSvg.ts';

const { normalizeRigSvg } = await import('../src/rig/normalizeSvg.ts');
const { createRigDriver } = await import('../src/rig/engine/driver.ts');
const M = await import('../src/rig/engine/math.ts');
const { CLIPS } = await import('../src/rig/engine/clips.ts');
const micro = await import('../src/rig/engine/micro.ts');
const { CHANNELS, lodForSize } = await import('../src/rig/engine/types.ts');
const { rigScheduler } = await import('../src/rig/engine/scheduler.ts');
const { RIG_PROFILES } = await import('../src/rig/pivots.ts');
const F = await import('./support/fakeSvg.ts');

const svgDir = fileURLToPath(new URL('../../../apps/english-app/public/mascot/svg/', import.meta.url));
const IDS: MascotId[] = ['nath', 'jejes', 'vanvan', 'zazam'];
const STATES: MascotExpression[] = ['idle', 'listening', 'speaking', 'happy', 'encourage', 'retry'];
const VARIANTS = ['Happy_Open', 'Speak_A', 'Speak_E', 'Speak_O', 'Speak_MBP', 'Speak_FV', 'Encourage_Warm', 'Retry_Hmm'];
const normalized = Object.fromEntries(
  IDS.map((id) => [id, normalizeRigSvg(readFileSync(`${svgDir}${id}.svg`, 'utf8'))!])
) as Record<MascotId, NonNullable<ReturnType<typeof normalizeRigSvg>>>;

type Opts = Parameters<typeof createRigDriver>[2];
function mount(id: MascotId, opts: Opts = {}, markup = normalized[id].inner) {
  const root = F.parseSvg(markup);
  const clock = { now: 0 };
  const d = createRigDriver(root, RIG_PROFILES[id], { clock: () => clock.now, schedule: false, size: 200, seed: 7, ...opts });
  const run = (ms: number, step = 1000 / 60, each?: () => void) => {
    for (let i = Math.round(ms / step); i > 0; i -= 1) {
      clock.now += step;
      d.tick(clock.now);
      each?.();
    }
  };
  return { root, d, clock, run };
}

const near = (a: number, b: number, eps: number, msg?: string) =>
  assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} ${a} vs ${b} (±${eps})`);
const visibleMouths = (root: El) =>
  root.rig('Mouth_Solo').children.filter((c) => F.isVisible(c)).map((c) => c.getAttribute('data-rig'));
const box = (root: El, name: string, ignoreDisplay = false) => F.boxOf(F.shapes(root.rig(name), { ignoreDisplay }));
const snapshot = (root: El) => {
  const out: string[] = [];
  const walk = (e: El) => {
    const r = e.getAttribute('data-rig');
    if (r) out.push(`${r}|${e.getAttribute('transform') ?? ''}|${e.getAttribute('display') ?? ''}`);
    e.children.forEach(walk);
  };
  walk(root);
  return out.join('\n');
};
const rotationOf = (el: El) => {
  const m = (el.getAttribute('transform') ?? 'matrix(1 0 0 1 0 0)').slice(7, -1).split(' ').map(Number);
  return (Math.atan2(m[1], m[0]) * 180) / Math.PI;
};

// ---------- math ----------

test('matrix: rotateAt keeps its pivot and turns clockwise on screen', () => {
  const m = M.rotateAt(90, 10, 20);
  const [px, py] = M.apply(m, 10, 20);
  near(px, 10, 1e-9);
  near(py, 20, 1e-9);
  const [x, y] = M.apply(m, 11, 20);
  near(x, 10, 1e-9);
  near(y, 21, 1e-9);
});

test('matrix: mul composes right-to-left and scaleAt fixes its pivot', () => {
  const a = M.rotateAt(33, 5, -2);
  const b = M.chain(M.translate(3, 4), M.scaleAt(1.2, 0.8, 256, 480));
  const [x1, y1] = M.apply(M.mul(a, b), 17, 9);
  const [x2, y2] = M.apply(a, ...M.apply(b, 17, 9));
  near(x1, x2, 1e-9);
  near(y1, y2, 1e-9);
  assert.deepEqual(M.apply(M.scaleAt(1.3, 0.7, 256, 480), 256, 480), [256, 480]);
});

test('matrix: attribute strings are rounded and never print -0', () => {
  assert.equal(M.matStr([1, -1e-9, 0, 1.000001, -0.00001, 3.14159]), 'matrix(1 0 0 1 0 3.142)');
});

test('easing: E1–E7 hit their endpoints; E6 overshoots, E1 is symmetric', () => {
  for (let e = 1; e <= 7; e += 1) {
    near(M.EASES[e](0), 0, 1e-6, `E${e}(0)`);
    near(M.EASES[e](1), 1, 1e-6, `E${e}(1)`);
  }
  near(M.EASES[1](0.5), 0.5, 1e-4);
  assert.ok(Math.max(...Array.from({ length: 99 }, (_, i) => M.EASES[6]((i + 1) / 100))) > 1.05);
});

test('tracks: hold keys stay flat, eased keys interpolate, ends clamp', () => {
  const tr = [[0, 2], [100, 2, 1], [200, 4]] as const;
  assert.equal(M.sampleTrack(tr, -5), 2);
  assert.equal(M.sampleTrack(tr, 50), 2);
  near(M.sampleTrack(tr, 150), 3, 1e-4);
  assert.equal(M.sampleTrack(tr, 999), 4);
});

test('springs: critical decay is exact across step sizes and never overshoots', () => {
  const a = { x: 1, v: 0 };
  M.decayCritical(a, 0.08, 0.1);
  const b = { x: 1, v: 0 };
  for (let i = 0; i < 10; i += 1) M.decayCritical(b, 0.08, 0.01);
  near(a.x, b.x, 1e-9);
  near(a.v, b.v, 1e-9);
  const c = { x: 1, v: 0 };
  for (let i = 0; i < 200; i += 1) {
    M.decayCritical(c, 0.08, 1 / 60);
    assert.ok(c.x >= -1e-12, 'overshoot');
  }
  assert.ok(c.x < 1e-6);
});

test('springs: under-damped follower is exact across step sizes and settles on its goal', () => {
  const a = { x: 0, v: 0 };
  M.followSpring(a, 1, 2.4, 0.45, 0.2);
  const b = { x: 0, v: 0 };
  for (let i = 0; i < 20; i += 1) M.followSpring(b, 1, 2.4, 0.45, 0.01);
  near(a.x, b.x, 1e-9);
  for (let i = 0; i < 600; i += 1) M.followSpring(a, 1, 2.4, 0.45, 1 / 60);
  near(a.x, 1, 1e-6);
});

test('prng: mulberry32 is deterministic per seed', () => {
  const a = M.rng(42);
  const b = M.rng(42);
  const c = M.rng(43);
  const sa = Array.from({ length: 5 }, a);
  assert.deepEqual(sa, Array.from({ length: 5 }, b));
  assert.notDeepEqual(sa, Array.from({ length: 5 }, c));
  assert.ok(sa.every((v) => v >= 0 && v < 1));
});

// ---------- clips ----------

test('clips: known channels, sorted keys inside the clip, seamless loops', () => {
  for (const [name, clip] of Object.entries(CLIPS)) {
    for (const [ch, track] of Object.entries(clip.tracks)) {
      assert.ok((CHANNELS as readonly string[]).includes(ch), `${name}.${ch}`);
      for (let i = 1; i < track!.length; i += 1) assert.ok(track![i][0] >= track![i - 1][0], `${name}.${ch} order`);
      assert.ok(track!.every((k) => k[0] >= 0 && k[0] <= clip.duration), `${name}.${ch} range`);
      near(M.sampleTrack(track!, 0), M.sampleTrack(track!, clip.duration), 1e-9, `${name}.${ch} loop`);
    }
    assert.ok(clip.staticAt >= 0 && clip.staticAt <= clip.duration);
  }
  // Decision 1B: full 32-unit jump.
  assert.equal(Math.min(...CLIPS.happy.tracks['body.ty']!.map((k) => k[1])), -32);
});

// ---------- visemes ----------

test('visemes: six visemes map to six distinct mouth shapes, each emitted for every character', () => {
  const shapes = Object.values(micro.VISEME_SHAPE);
  assert.equal(Object.keys(micro.VISEME_SHAPE).length, 6);
  assert.equal(new Set(shapes).size, 6);
  for (const id of IDS) {
    for (const s of shapes) {
      const name = s === 'Idle_Smile' ? 'Mouth' : `Mouth_${s}`;
      assert.ok(normalized[id].inner.includes(`data-rig="${name}"`), `${id} ${name}`);
    }
  }
});

test('visemes: generator holds every shape ≥ 67 ms, uses all six and accents word starts', () => {
  const g = new micro.VisemeGenerator(M.rng(9));
  g.reset(0);
  const runs: { v: string; len: number }[] = [];
  const seen = new Set<string>();
  let accents = 0;
  for (let t = 0; t < 20000; t += 1) {
    const { v, accent } = g.at(t);
    seen.add(v);
    if (accent) accents += 1;
    const last = runs[runs.length - 1];
    if (last && last.v === v) last.len += 1;
    else runs.push({ v, len: 1 });
  }
  for (const r of runs.slice(0, -1)) assert.ok(r.len >= micro.MIN_HOLD, `${r.v} held ${r.len} ms`);
  assert.deepEqual([...seen].sort(), ['A', 'E', 'FV', 'MBP', 'O', 'rest']);
  // 3–6 syllables of 140–220 ms plus a 120–200 ms rest: 0.54–1.52 s per word.
  assert.ok(accents >= 13 && accents <= 37, `${accents} words`);
});

test('visemes: an external track drives the mouth and hands back to the generator after it ends', () => {
  const { root, d, run } = mount('nath', { state: 'speaking' });
  d.speak([{ t: 0, v: 'MBP' }, { t: 120, v: 'O' }, { t: 260, v: 'rest' }]);
  run(50);
  assert.deepEqual(visibleMouths(root), ['Mouth_Speak_MBP']);
  run(150);
  assert.deepEqual(visibleMouths(root), ['Mouth_Speak_O']);
  run(100);
  assert.deepEqual(visibleMouths(root), ['Mouth']);
  assert.equal(micro.trackViseme([{ t: 0, v: 'A' }], 500), null);
});

// ---------- Solo, states, inertialization ----------

for (const id of IDS) {
  test(`${id}: Solo groups show exactly one mouth and one eye shape in every frame of every state`, () => {
    const { root, d, run } = mount(id);
    const mouthsSeen = new Set<string>();
    for (const state of STATES) {
      d.setState(state);
      run(state === 'speaking' ? 6000 : 1700, 1000 / 60, () => {
        const mouths = visibleMouths(root);
        assert.equal(mouths.length, 1, `${state} ${mouths}`);
        if (state === 'speaking') mouthsSeen.add(mouths[0]!);
        for (const side of ['L', 'R']) {
          const open = F.isVisible(root.rig(`Eye_${side}`));
          const happy = F.isVisible(root.rig(`Eye_${side}_Happy`));
          assert.ok(open !== happy, `${state} eye ${side}`);
          assert.equal(happy, state === 'happy');
        }
      });
      const expect = { idle: 'Mouth', listening: 'Mouth_Focus_Press', happy: 'Mouth_Happy_Open', encourage: 'Mouth_Encourage_Warm', retry: 'Mouth_Retry_Hmm' } as const;
      if (state !== 'speaking') assert.deepEqual(visibleMouths(root), [expect[state]], state);
    }
    for (const v of ['Mouth_Speak_A', 'Mouth_Speak_E', 'Mouth_Speak_O', 'Mouth_Speak_MBP', 'Mouth_Speak_FV', 'Mouth']) {
      assert.ok(mouthsSeen.has(v), `${id} speaking never showed ${v}`);
    }
  });
}

test('happy: closed smile through the 133 ms crouch, then the open mouth with a 50 ms pop', () => {
  const { root, d, run } = mount('nath');
  run(500);
  d.setState('happy');
  run(100);
  assert.deepEqual(visibleMouths(root), ['Mouth']);
  run(50);
  assert.deepEqual(visibleMouths(root), ['Mouth_Happy_Open']);
  const sy = Number(root.rig('Mouth_Solo').getAttribute('transform')!.slice(7, -1).split(' ')[3]);
  assert.ok(sy < 1 && sy >= 0.88, `pop scale ${sy}`);
  run(100);
  near(Number(root.rig('Mouth_Solo').getAttribute('transform')!.slice(7, -1).split(' ')[3]), 1, 0.002);
});

test('inertialization: a state change keeps every layer where it was on the switching frame', () => {
  for (const [from, to] of [['idle', 'speaking'], ['encourage', 'retry'], ['speaking', 'happy'], ['listening', 'encourage']] as const) {
    const { root, d, clock, run } = mount('nath', { state: from });
    run(1234);
    const before = snapshot(root).split('\n').filter((l) => !/^(Mouth|Eye_|Pupil|Lid_|Eyelid)/.test(l));
    d.setState(to);
    d.tick(clock.now);
    const after = snapshot(root).split('\n').filter((l) => !/^(Mouth|Eye_|Pupil|Lid_|Eyelid)/.test(l));
    assert.deepEqual(after, before, `${from}→${to}`);
  }
});

test('inertialization: velocity carries through the switch (no kink), big pose changes stay smooth', () => {
  for (const [from, to] of [['idle', 'speaking'], ['encourage', 'retry'], ['speaking', 'happy'], ['listening', 'encourage'], ['retry', 'idle']] as const) {
    const { root, d, clock, run } = mount('nath', { state: from });
    const hand = () => F.worldPoint(root.rig('Hand_Mitten_R'), [330, 320]);
    run(1234);
    // Joint angular velocity over 1 ms ticks either side of the switch (C1 continuity). The critical
    // spring's own acceleration adds ≤ y²·offset·dt ≈ 0.02°/ms; matrix rounding ≈ 0.006°/ms.
    const joints = ['Arm_R', 'Hand_Mitten_R', 'Head_Group'];
    const angles = () => joints.map((j) => rotationOf(root.rig(j)));
    run(1, 1);
    const a0 = angles();
    run(1, 1);
    const a1 = angles();
    d.setState(to);
    d.tick(clock.now);
    run(1, 1);
    const a2 = angles();
    joints.forEach((j, i) => {
      const before = a1[i] - a0[i];
      const after = a2[i] - a1[i];
      assert.ok(Math.abs(after - before) < 0.05, `${from}→${to} ${j} ${before.toFixed(4)} → ${after.toFixed(4)} °/ms`);
    });
    // The blend's first frames (interrupted − clean target clip, before the target's own moves) ease in.
    const ref = mount('nath', { state: to });
    ref.clock.now = 0;
    const refHand = () => F.worldPoint(ref.root.rig('Hand_Mitten_R'), [330, 320]);
    const diff = () => {
      const a = hand();
      const b = refHand();
      return [a[0] - b[0], a[1] - b[1]];
    };
    let prev = diff();
    let prevStep: number | null = null;
    for (let i = 0; i < 7; i += 1) {
      d.tick((clock.now += 1000 / 60));
      ref.d.tick((ref.clock.now += 1000 / 60));
      const cur = diff();
      const step = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
      // Critical spring: initial acceleration ≈ y²·offset (128° arm drop at r ≈ 100 → ~8 units/frame²).
      if (prevStep !== null) assert.ok(Math.abs(step - prevStep) < 10, `${from}→${to} blend step ${prevStep.toFixed(2)} → ${step.toFixed(2)}`);
      prev = cur;
      prevStep = step;
    }
  }
});

for (const to of ['listening', 'retry'] as const) {
  test(`interrupt: happy → ${to} mid-jump lands first, without a pop, then blends`, () => {
    // Reference: the uninterrupted jump's own fastest hip move (explosive E2 takeoff).
    const ref = mount('nath');
    const refHip = () => F.worldPoint(ref.root.rig('Pelvis'), [256, 300])[1];
    ref.run(400);
    ref.d.setState('happy');
    let refPrev = refHip();
    let refMax = 0;
    ref.run(1600, 1000 / 60, () => {
      refMax = Math.max(refMax, Math.abs(refHip() - refPrev));
      refPrev = refHip();
    });
    const { root, d, run } = mount('nath');
    run(400);
    d.setState('happy');
    run(250); // airborne: body.ty ≈ -26
    const hip = () => F.worldPoint(root.rig('Pelvis'), [256, 300])[1];
    assert.ok(hip() < 300 - 15, `airborne before interrupt (${hip()})`);
    d.setState(to);
    let prev = hip();
    let landedAt = -1;
    let t = 0;
    run(900, 1000 / 60, () => {
      t += 1000 / 60;
      const y = hip();
      assert.ok(Math.abs(y - prev) <= refMax + 1, `pop ${prev}→${y} at ${t.toFixed(0)} ms (clip max ${refMax.toFixed(2)})`);
      prev = y;
      if (landedAt < 0 && Math.abs(F.worldPoint(root.rig('Body'), [256, 480])[1] - 480) < 0.5 && t > 30) landedAt = t;
    });
    assert.ok(landedAt > 0 && landedAt <= 200, `landed after ${landedAt} ms`);
    // Grounded afterwards: no second jump, and the target pose took over.
    near(F.worldPoint(root.rig('Body'), [256, 480])[1], 480, 0.5);
    // Listening: head -7..-8°, yaw -0.35 adds 3°·u ≈ -1°, upper body -1..-1.5°.
    if (to === 'listening') near(rotationOf(root.rig('Head_Group')), -9.75, 1.5, 'listening head tilt');
    assert.deepEqual(visibleMouths(root), [to === 'listening' ? 'Mouth_Focus_Press' : 'Mouth_Retry_Hmm']);
  });
}

// ---------- body: foot plant, jump phases, clearance ----------

for (const id of IDS) {
  test(`${id}: feet stay planted in every grounded frame (heel drift < 0.75)`, () => {
    const { root, d, run } = mount(id);
    const heels = (['L', 'R'] as const).map((s) => RIG_PROFILES[id].joints[`heel${s}`]!);
    const rest = heels.map((h) => [h[0], h[1]]);
    for (const state of STATES) {
      d.setState(state);
      let t = 0;
      run(3200, 1000 / 60, () => {
        t += 1000 / 60;
        const body = F.worldPoint(root.rig('Body'), [256, 480]);
        if (Math.abs(body[1] - 480) > 0.05) return; // airborne happy frames
        (['L', 'R'] as const).forEach((s, i) => {
          const p = F.worldPoint(root.rig(`Shoe_${s}`), heels[i]);
          assert.ok(Math.hypot(p[0] - rest[i][0], p[1] - rest[i][1]) < 0.75, `${state} ${s} heel ${p} at ${t.toFixed(0)}`);
        });
      });
    }
  });

  test(`${id}: jump reads crouch → takeoff → open legs + tilted toes → squash → settle`, () => {
    const { root, d, run } = mount(id);
    run(300);
    d.setState('happy');
    run(133);
    const pelvisY = F.worldPoint(root.rig('Pelvis'), [256, 300])[1];
    assert.ok(pelvisY > 305, `crouch dips the hips (${pelvisY})`);
    run(267); // t = 400: hold of open legs
    const shoeL = rotationOf(root.rig('Shoe_L'));
    const shoeR = rotationOf(root.rig('Shoe_R'));
    near(shoeL, -14, 1.5, 'left toe');
    near(shoeR, 14, 1.5, 'right toe');
    const heelGap = F.worldPoint(root.rig('Shoe_R'), RIG_PROFILES[id].joints.heelR!)[0] - F.worldPoint(root.rig('Shoe_L'), RIG_PROFILES[id].joints.heelL!)[0];
    const restGap = RIG_PROFILES[id].joints.heelR![0] - RIG_PROFILES[id].joints.heelL![0];
    assert.ok(heelGap > restGap + 20, `legs open (${heelGap.toFixed(1)} vs ${restGap})`);
    run(267); // t = 667: landing squash
    const body = root.rig('Body').getAttribute('transform')!.slice(7, -1).split(' ').map(Number);
    assert.ok(body[3] < 0.97 && body[0] > 1.03, `squash ${body}`);
    run(400); // t = 1067: settled
    const settled = root.rig('Body').getAttribute('transform')!.slice(7, -1).split(' ').map(Number);
    near(settled[3], 1, 0.002);
    near(settled[5], 0, 0.5);
  });

  test(`${id}: hair and hands stay inside the headroom viewBox (≥ 2 units) in every frame`, () => {
    const [minX, minY, w, h] = normalized[id].viewBox.split(' ').map(Number);
    let top = Infinity;
    for (const [lx, ly] of [[50, 50], [0, 0], [100, 0], [50, 0], [0, 100], [100, 100]]) {
      const { root, d, run } = mount(id, { lookX: lx, lookY: ly });
      for (const state of STATES) {
        d.setState(state);
        run(state === 'happy' ? 3200 : 1600, 8, () => {
          const b = box(root, 'Character_Root');
          top = Math.min(top, b.y0);
          assert.ok(b.x0 >= minX + 2 && b.x1 <= minX + w - 2 && b.y1 <= minY + h, `${state} ${JSON.stringify(b)}`);
        });
      }
    }
    assert.ok(top >= minY + 2, `${id} top ${top.toFixed(2)} vs viewBox top ${minY}`);
  });
}

// ---------- face clearances ----------

for (const id of IDS) {
  test(`${id}: all nine mouth shapes clear the nose${id === 'zazam' ? ' and Chin_Goatee' : ''} at any look`, () => {
    for (const [lx, ly] of [[50, 50], [0, 0], [100, 100], [0, 100], [100, 0]]) {
      const { root } = mount(id, { reduced: true, lookX: lx, lookY: ly });
      const nose = box(root, 'Nose');
      const face = box(root, 'Face_Base');
      const goatee = root.querySelector('[data-rig="Chin_Goatee"]') ? box(root, 'Chin_Goatee') : null;
      for (const name of ['Mouth', ...VARIANTS.map((v) => `Mouth_${v}`)]) {
        const sh = F.shapes(root.rig(name), { ignoreDisplay: true });
        const b = F.boxOf(sh);
        for (const { p, pad } of F.points(sh)) {
          if (p[0] >= nose.x0 - 2 && p[0] <= nose.x1 + 2) assert.ok(p[1] - pad >= nose.y1 + 3, `${name} under nose ${p}`);
        }
        if (goatee) assert.ok(b.y1 <= goatee.y0 - 2, `${name} bottom ${b.y1.toFixed(2)} vs goatee ${goatee.y0}`);
        assert.ok(b.y1 <= face.y1 - 12, `${name} bottom ${b.y1.toFixed(2)} vs chin ${face.y1}`);
      }
    }
  });

  test(`${id}: eyes keep ≥ 2 units from the cheeks at extreme parallax`, () => {
    for (const [lx, ly] of [[50, 50], [0, 50], [100, 50], [50, 0], [50, 100], [0, 0], [100, 100]]) {
      const { root } = mount(id, { reduced: true, lookX: lx, lookY: ly });
      for (const s of ['L', 'R']) {
        const gap = F.minGap(F.shapes(root.rig(`Sclera_${s}`)), F.shapes(root.rig(`Blush_${s}`)));
        assert.ok(gap >= 2, `${id} ${s} look ${lx},${ly}: ${gap.toFixed(2)}`);
      }
    }
  });
}

test('nath: Mole_L is never covered — drawn above the eyes, clear of every later layer', () => {
  const order = normalized.nath.inner;
  const at = (n: string) => order.indexOf(`data-rig="${n}"`);
  assert.ok(at('Mole_L') > at('Eye_L_Solo') && at('Mole_L') > at('Eye_R_Solo'), 'mole above the eyes');
  assert.ok(at('Mole_L') < at('Eyebrow_L'), 'mole keeps its place under brows, nose, mouth, hair');
  const travel = Number(F.parseSvg(order).rig('Eye_R').getAttribute('data-lid'));
  for (const [lx, ly] of [[50, 50], [0, 50], [100, 50], [50, 0], [50, 100]]) {
    const { root, d, run } = mount('nath', { lookX: lx, lookY: ly });
    for (const state of STATES) {
      d.setState(state);
      run(1700, 1000 / 30, () => {
        const mole = F.shapes(root.rig('Mole_L'));
        for (const layer of ['Eyebrow_L', 'Eyebrow_R', 'Nose', 'Mouth_Solo', 'Hair_Front']) {
          const sh = F.shapes(root.rig(layer));
          assert.ok(F.minGap(sh, mole) >= 0.9 && !F.overlaps(sh, mole), `${state} ${layer} look ${lx},${ly}`);
        }
        // Open eye and happy arc keep their gap; a passing blink lash slides under the mole.
        const lashY = Number(root.rig('Eyelid_R').getAttribute('transform')?.slice(7, -1).split(' ')[5] ?? 0);
        if (lashY <= 0.2 * travel) {
          const gap = F.minGap(F.shapes(root.rig('Eye_R_Solo')), mole);
          assert.ok(gap >= 0.9, `${state} Eye_R look ${lx},${ly}: ${gap.toFixed(2)}`);
        }
      });
    }
  }
});

for (const id of ['vanvan', 'zazam'] as const) {
  test(`${id}: Glasses frame both eyes at extreme parallax`, () => {
    for (const [lx, ly] of [[0, 50], [100, 50], [50, 0], [50, 100], [0, 0], [100, 100]]) {
      const { root, run } = mount(id, { lookX: lx, lookY: ly });
      run(600);
      const g = box(root, 'Glasses');
      const eyes = F.boxOf([...F.shapes(root.rig('Sclera_L')), ...F.shapes(root.rig('Sclera_R'))]);
      assert.ok(eyes.x0 > g.x0 && eyes.x1 < g.x1 && eyes.y0 > g.y0 && eyes.y1 < g.y1, `look ${lx},${ly}`);
      // Glasses ride with the eyes (ratio 1.0, no scale): the lens-to-eye offset stays put.
      const rest = mount(id, { reduced: true }).root;
      const dg = box(root, 'Glasses').x0 - box(rest, 'Glasses').x0;
      const de = box(root, 'Pupil_L').x0 - box(rest, 'Pupil_L').x0;
      assert.ok(Math.abs(rotationOf(root.rig('Glasses'))) < 1e-6);
      assert.ok(Math.abs(dg) <= Math.abs(de) + 6, `glasses ${dg} vs pupil ${de}`);
    }
  });
}

test('zazam: Chin_Goatee stays clear while speaking all six visemes with accents', () => {
  for (const ly of [0, 100]) {
    const { root, d, run } = mount('zazam', { lookY: ly, state: 'speaking' });
    const seen = new Set<string>();
    run(6000, 1000 / 60, () => {
      const goatee = box(root, 'Chin_Goatee');
      const m = box(root, 'Mouth_Solo');
      seen.add(visibleMouths(root)[0]!);
      assert.ok(m.y1 <= goatee.y0 - 2, `${visibleMouths(root)} ${m.y1.toFixed(2)} vs ${goatee.y0.toFixed(2)}`);
    });
    assert.ok(seen.size === 6, [...seen].join());
    d.dispose();
  }
});

test('jejes: tilted lip chord keeps -14.6° / k 0.763 on stroke mouths', () => {
  const root = F.parseSvg(normalized.jejes.inner);
  for (const v of ['Encourage_Warm', 'Retry_Hmm', 'Speak_MBP']) {
    const m = root.rig(`Mouth_${v}`).getAttribute('transform')!.slice(7, -1).split(' ').map(Number);
    near((Math.atan2(m[1], m[0]) * 180) / Math.PI, -14.6, 0.15, v);
    near(Math.hypot(m[0], m[1]), 0.763, 0.003, v);
  }
});

// ---------- runtime behaviour ----------

test('determinism: same seed → identical frames; another seed → different blinks/darts', () => {
  const a = mount('vanvan', { seed: 11 });
  const b = mount('vanvan', { seed: 11 });
  const c = mount('vanvan', { seed: 12 });
  for (const r of [a, b, c]) r.run(9000);
  assert.equal(snapshot(a.root), snapshot(b.root));
  assert.notEqual(snapshot(a.root), snapshot(c.root));
});

test('reduced motion: one static write per change, no ticking, happy shows its held pose', () => {
  const { root, d, run } = mount('nath', { reduced: true });
  const writes = d.stats.writes;
  run(2000);
  assert.equal(d.stats.updates, 1);
  assert.equal(d.stats.writes, writes);
  d.setState('happy');
  assert.equal(d.stats.updates, 2);
  assert.deepEqual(visibleMouths(root), ['Mouth_Happy_Open']);
  assert.ok(F.isVisible(root.rig('Eye_L_Happy')));
  near(F.worldPoint(root.rig('Body'), [256, 480])[1], 480, 1e-6);
  run(2000);
  assert.equal(d.stats.updates, 2);
  d.setReduced(false);
  run(100);
  assert.ok(d.stats.updates > 2);
});

test('LOD: < 96 px ticks at 30 Hz with flat face parallax; ≥ 160 px at full rate', () => {
  assert.equal(lodForSize(72), 'S');
  assert.equal(lodForSize(120), 'M');
  assert.equal(lodForSize(200), 'L');
  const small = mount('jejes', { size: 72, lookX: 0 });
  assert.equal(small.root.getAttribute('data-lod'), 'S');
  const u0 = small.d.stats.updates;
  small.run(1000);
  near(small.d.stats.updates - u0, 30, 1);
  assert.equal(small.root.rig('Nose').getAttribute('transform'), 'matrix(1 0 0 1 0 0)');
  const big = mount('jejes', { size: 200, lookX: 0 });
  const u1 = big.d.stats.updates;
  big.run(1000);
  near(big.d.stats.updates - u1, 60, 1);
  assert.notEqual(big.root.rig('Nose').getAttribute('transform'), 'matrix(1 0 0 1 0 0)');
  big.d.setSize(80);
  assert.equal(big.root.getAttribute('data-lod'), 'S');
});

test('visibility: hidden drivers skip frames and resume without a jump', () => {
  const { root, d, run } = mount('nath');
  run(500);
  d.setVisible(false);
  const u = d.stats.updates;
  const snap = snapshot(root);
  run(3000);
  assert.equal(d.stats.updates, u);
  assert.equal(snapshot(root), snap);
  d.setVisible(true);
  run(100);
  assert.ok(d.stats.updates > u);
});

test('remount: a second driver on the same DOM (StrictMode) keeps exactly one mouth', () => {
  const root = F.parseSvg(normalized.nath.inner);
  const clock = { now: 0 };
  const first = createRigDriver(root, RIG_PROFILES.nath, { clock: () => clock.now, schedule: false, state: 'speaking', seed: 3 });
  first.speak([{ t: 0, v: 'A' }]);
  first.tick((clock.now += 16));
  assert.deepEqual(visibleMouths(root), ['Mouth_Speak_A']);
  first.dispose();
  createRigDriver(root, RIG_PROFILES.nath, { clock: () => clock.now, schedule: false, state: 'idle' });
  assert.deepEqual(visibleMouths(root), ['Mouth']);
});

test('writes: unchanged attributes are not rewritten on a still frame', () => {
  const { d, clock } = mount('nath', { state: 'listening' });
  d.tick(clock.now + 16);
  const w = d.stats.writes;
  d.tick(clock.now + 16); // same time again: nothing moves
  assert.equal(d.stats.writes, w);
});

test('scheduler: one shared rAF loop for all mascots, cancelled when the last leaves', () => {
  const g = globalThis as unknown as Record<string, unknown>;
  const pending = new Map<number, (t: number) => void>();
  let next = 1;
  let cancelled = 0;
  g.requestAnimationFrame = (cb: (t: number) => void) => (pending.set(next, cb), next++);
  g.cancelAnimationFrame = (h: number) => (pending.delete(h), cancelled++);
  try {
    const drivers = IDS.map((id) => createRigDriver(F.parseSvg(normalized[id].inner), RIG_PROFILES[id], { clock: () => 0 }));
    assert.equal(rigScheduler.size, 4);
    assert.equal(pending.size, 1);
    const [h, cb] = [...pending][0];
    pending.delete(h);
    const before = drivers.map((dr) => dr.stats.updates);
    cb(16);
    assert.ok(drivers.every((dr, i) => dr.stats.updates === before[i] + 1));
    assert.equal(pending.size, 1);
    drivers[0].setVisible(false);
    assert.equal(rigScheduler.size, 3);
    drivers.forEach((dr) => dr.dispose());
    assert.equal(rigScheduler.size, 0);
    assert.equal(pending.size, 0);
    assert.equal(cancelled, 1);
  } finally {
    delete g.requestAnimationFrame;
    delete g.cancelAnimationFrame;
  }
});

// ---------- graceful degrade ----------

function strip(markup: string, names: string[]): string {
  const root = F.parseSvg(markup);
  for (const n of names) {
    const el = root.querySelector(`[data-rig="${n}"]`);
    if (el?.parent) el.parent.children.splice(el.parent.children.indexOf(el), 1);
  }
  const ser = (e: El): string =>
    `<${e.tag}${[...e.attrs].map(([k, v]) => ` ${k}="${v}"`).join('')}>${e.children.map(ser).join('')}</${e.tag}>`;
  return root.children.map(ser).join('');
}

test('graceful: humanoid parts missing (legs, shoes, pelvis, glasses, mole, goatee, hair) never throw', () => {
  const missing = ['Leg_L', 'Leg_R', 'Shoe_L', 'Shoe_R', 'Pelvis', 'Glasses', 'Mole_L', 'Chin_Goatee', 'Hair_Front', 'Hair_Back', 'Ear_L', 'Blush_R', 'Neck'];
  for (const id of IDS) {
    const { root, d, run } = mount(id, {}, strip(normalized[id].inner, missing));
    for (const state of STATES) {
      d.setState(state);
      run(700);
    }
    assert.ok(root.rig('Head_Group').getAttribute('transform'));
    assert.equal(root.querySelector('[data-rig="Leg_L"]'), null);
  }
});

test('graceful: a non-humanoid mascot with no joints and no Solo groups still animates', () => {
  const markup =
    '<g data-rig="Character_Root"><g data-rig="Ground_Shadow"><path d="M0 0L1 0Z"/></g>' +
    '<g data-rig="Body"><g data-rig="Head_Group"><g data-rig="Mouth"><path d="M0 0L1 1Z"/></g>' +
    '<g data-rig="Eye_L"><path d="M0 0L1 1Z"/></g></g></g></g>';
  const root = F.parseSvg(markup);
  const clock = { now: 0 };
  const d = createRigDriver(root, { joints: {}, parallax: { p: 2, qUp: 2, qDown: 2 } }, { clock: () => clock.now, schedule: false, lookX: 0 });
  for (const state of STATES) {
    d.setState(state);
    for (let i = 0; i < 60; i += 1) d.tick((clock.now += 16));
  }
  d.speak([{ t: 0, v: 'A' }]);
  d.setLook(100, 0);
  d.setReduced(true);
  d.setReduced(false);
  for (let i = 0; i < 30; i += 1) d.tick((clock.now += 16));
  assert.ok(root.rig('Body').getAttribute('transform'));
  assert.ok(root.rig('Head_Group').getAttribute('transform'));
  // Happy arc missing: the open eye stays visible.
  assert.ok(F.isVisible(root.rig('Eye_L')));
  d.dispose();
  d.tick(clock.now + 16);
  // An empty root binds to nothing and stays quiet.
  const empty = F.parseSvg('');
  createRigDriver(empty, RIG_PROFILES.nath, { schedule: false, clock: () => 0 }).tick(16);
});
