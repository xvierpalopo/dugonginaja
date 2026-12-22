// Motion v1.5: activities beside the learning path and the four-phase answer to a tap.
import { IDS, F, box, matrix, mount, normalized, rotationOf, snapshot } from './support/rig.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Channel, Track } from '../src/rig/engine/types.ts';

const { MOTION_PROFILES } = await import('../src/rig/engine/profiles.ts');
const { CHANNELS } = await import('../src/rig/engine/types.ts');
const { sampleTrack } = await import('../src/rig/engine/math.ts');

const FRAME = 1000 / 60;
const pairs = IDS.flatMap((a, i) => IDS.slice(i + 1).map((b) => [a, b] as const));
const body = (id: string) => (id === 'dugong' ? 'Body_Group' : 'Body');
const head = (id: string) => (id === 'dugong' ? 'Head_Snout' : 'Head_Group');
const visible = (el: { getAttribute(n: string): string | null }) => el.getAttribute('display') !== 'none';

for (const id of IDS) {
  const { activity, poke } = MOTION_PROFILES[id];

  test(`${id}: the activity uses known channels, sorted keys and loops without a jump`, () => {
    for (const [ch, track] of Object.entries(activity.tracks) as [Channel, Track][]) {
      assert.ok(CHANNELS.includes(ch), ch);
      for (let i = 1; i < track.length; i += 1) assert.ok(track[i][0] >= track[i - 1][0], `${ch} key ${i}`);
      assert.ok(Math.abs(sampleTrack(track, 0) - sampleTrack(track, activity.duration - 0.001)) < 0.02, `${ch} jumps at the loop`);
    }
  });

  test(`${id}: the activity never stops for long and stays inside the frame`, () => {
    const { root, run } = mount(id, { activity: true, quirks: false });
    const [, minY, , vbH] = normalized[id].viewBox.split(' ').map(Number);
    let last = '';
    let still = 0;
    let longest = 0;
    run(activity.duration * 1.2, FRAME, () => {
      const now = snapshot(root);
      still = now === last ? still + FRAME : 0;
      longest = Math.max(longest, still);
      last = now;
      const b = box(root, body(id));
      assert.ok(b.y0 >= minY + 2 && b.y1 <= minY + vbH, `${b.y0}..${b.y1}`);
    });
    assert.ok(longest < 250, `stood still for ${longest} ms`);
  });

  test(`${id}: a tap winds up, stretches, overshoots and settles within 1.1 s`, () => {
    const t = poke.tracks['body.sy']!;
    const [dip, peak, over] = [90, 250, 450].map((ms) => sampleTrack(t, ms));
    assert.ok(dip < 0 && peak > 0 && over < 0, `${dip} ${peak} ${over}`);
    assert.ok(Math.abs(over) < Math.abs(peak), 'overshoot is smaller than the stretch');
    for (const [ch, track] of Object.entries(poke.tracks) as [Channel, Track][]) {
      assert.equal(track[0][1], 0, ch);
      assert.equal(track[track.length - 1][1], 0, ch);
      assert.ok(track[track.length - 1][0] <= poke.duration, ch);
    }
  });

  test(`${id}: loose parts follow the leading part by 30 to 70 ms`, () => {
    const top = (ch: Channel) => {
      const track = poke.tracks[ch]!;
      return track.reduce((m, k) => (Math.abs(k[1]) > Math.abs(m[1]) ? k : m))[0];
    };
    const lag = (lead: Channel, follow: Channel) => {
      const ms = top(follow) - top(lead);
      assert.ok(ms >= 30 && ms <= 70, `${follow} follows ${lead} by ${ms} ms`);
    };
    if (id === 'dugong') {
      lag('body.sy', 'head.rot');
      lag('body.sy', 'armL.rot');
      lag('body.sy', 'tail.rot');
    } else {
      lag('head.rot', 'hairBack.rot');
      // Vanvan keeps his left hand on the hip.
      if (id !== 'vanvan') lag('armL.rot', 'elbowL.rot');
      lag('armR.rot', 'elbowR.rot');
    }
  });

  test(`${id}: a tap answers on the next frame, stays in the frame and gives the activity back`, () => {
    const a = mount(id, { activity: true, quirks: false });
    const b = mount(id, { activity: true, quirks: false });
    a.run(700);
    b.run(700);
    assert.equal(snapshot(a.root), snapshot(b.root));
    a.d.poke();
    a.run(FRAME * 2);
    b.run(FRAME * 2);
    assert.notEqual(snapshot(a.root), snapshot(b.root), 'no answer after two frames');
    const [, minY] = normalized[id].viewBox.split(' ').map(Number);
    a.run(1200, FRAME, () => assert.ok(box(a.root, body(id)).y0 >= minY + 1.5, `top ${box(a.root, body(id)).y0}`));
    b.run(1200);
    a.run(1500);
    b.run(1500);
    assert.ok(Math.abs(rotationOf(a.root.rig(head(id))) - rotationOf(b.root.rig(head(id)))) < 0.6);
    assert.ok(Math.abs(matrix(a.root.rig(body(id)))[5] - matrix(b.root.rig(body(id)))[5]) < 0.6);
  });

  test(`${id}: tapping over and over never makes the body jump`, () => {
    // Fastest squash per frame, for one tap and for twelve in a row.
    const fastest = (taps: number) => {
      const { root, d, run } = mount(id, { activity: true, quirks: false });
      run(500);
      let last = matrix(root.rig(body(id)))[3];
      let most = 0;
      for (let i = 0; i < 12; i += 1) {
        if (i < taps) d.poke();
        run(130, FRAME, () => {
          const now = matrix(root.rig(body(id)))[3];
          most = Math.max(most, Math.abs(now - last));
          last = now;
        });
      }
      return most;
    };
    const [one, many] = [fastest(1), fastest(12)];
    assert.ok(many <= one * 1.35, `${many} per frame against ${one}`);
  });

  test(`${id}: reduced motion shows the activity as one still pose and ignores taps`, () => {
    const { root, d, run } = mount(id, { activity: true, reduced: true });
    const { writes } = d.stats;
    const pose = snapshot(root);
    d.poke();
    run(1500);
    assert.equal(d.stats.writes, writes);
    assert.equal(snapshot(root), pose);
  });
}

test('a tap ends with a double blink', () => {
  const { root, d, run } = mount('jejes', { activity: true, quirks: false });
  run(300);
  d.poke();
  const travel = Number(root.rig('Eye_L').getAttribute('data-lid'));
  let shut = 0;
  let was = false;
  run(1250, FRAME, () => {
    const now = matrix(root.rig('Lid_L'))[5] > travel * 0.9;
    if (now && !was) shut += 1;
    was = now;
  });
  assert.ok(shut >= 2, `${shut} blinks`);
});

test('five activities side by side do not move together', () => {
  for (const [a, b] of pairs) {
    const r = MOTION_PROFILES[a].activity.duration / MOTION_PROFILES[b].activity.duration;
    for (let q = 1; q <= 4; q += 1) assert.ok(Math.abs(r * q - Math.round(r * q)) > 0.008, `${a}/${b} ${r}`);
  }
  const rigs = IDS.map((id) => mount(id, { activity: true, size: 180 }));
  const series: number[][] = rigs.map(() => []);
  for (let t = 0; t < 40000; t += 100) {
    rigs.forEach((r, i) => {
      r.run(100, 1000 / 30);
      series[i].push(rotationOf(r.root.rig(head(IDS[i]))));
    });
  }
  const mean = (v: number[]) => v.reduce((s, n) => s + n, 0) / v.length;
  for (const [a, b] of pairs) {
    const [x, y] = [series[IDS.indexOf(a)], series[IDS.indexOf(b)]];
    const [mx, my] = [mean(x), mean(y)];
    const cov = x.reduce((s, n, i) => s + (n - mx) * (y[i] - my), 0);
    const r = cov / Math.sqrt(x.reduce((s, n) => s + (n - mx) ** 2, 0) * y.reduce((s, n) => s + (n - my) ** 2, 0));
    assert.ok(Math.abs(r) < 0.35, `${a}/${b} correlation ${r.toFixed(2)}`);
  }
});

test('zazam opens the book only while busy with it', () => {
  const { root, d, run } = mount('zazam', { activity: true, quirks: false });
  run(200);
  assert.ok(visible(root.rig('Prop_Book')));
  d.setState('happy');
  run(900);
  assert.ok(!visible(root.rig('Prop_Book')));
  d.setState('idle');
  run(900);
  assert.ok(visible(root.rig('Prop_Book')));
  const plain = mount('zazam');
  plain.run(500);
  assert.ok(!visible(plain.root.rig('Prop_Book')));
  assert.ok(F);
});
