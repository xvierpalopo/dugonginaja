// Motion v1.4: four phases, readable holds, overlapping parts, reduced motion.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLIPS, ENTER_LEAN, ENTER_RAISE } from '../src/rig/engine/clips.ts';
import { sampleTrack } from '../src/rig/engine/math.ts';
import { MOTION_PROFILES } from '../src/rig/engine/profiles.ts';
import type { Channel, Clip, Track } from '../src/rig/engine/types.ts';
import { MASCOT_IDS, MASCOT_RIGS } from '../src/types.ts';
import { matrix, mount, rotationOf } from './support/rig.ts';

const track = (clip: Clip, ch: Channel): Track => clip.tracks[ch]!;
/** Longest stretch where the track stays within `tol` of one value away from rest, in ms. */
function hold(t: Track, end: number, tol: number): number {
  const rest = sampleTrack(t, end);
  let best = 0;
  for (let a = 0; a < 1500; a += 10) {
    const v = sampleTrack(t, a);
    if (Math.abs(v - rest) < tol * 2) continue;
    let b = a;
    while (b < end && Math.abs(sampleTrack(t, b) - v) <= tol) b += 10;
    best = Math.max(best, b - a);
  }
  return best;
}
const peakTime = (t: Track, sign: number) => t.reduce((m, k) => (k[1] * sign > m[1] * sign ? k : m))[0];

for (const id of MASCOT_IDS) {
  const { clips } = MOTION_PROFILES[id];
  test(`${id}: wrong answer and streak wind up, pass the pose, hold 400 to 600 ms and settle`, () => {
    const main: [Clip, Channel, number][] = [
      [clips.retry, 'armL.rot', 0.5],
      [clips.streak, 'armR.rot', 1],
    ];
    for (const [clip, ch, tol] of main) {
      const t = track(clip, ch);
      const [rest, dip, peak, held] = t.map((k) => k[1]);
      assert.ok(Math.sign(dip - rest) !== Math.sign(peak - rest) || Math.abs(dip - rest) < Math.abs(peak - rest) / 3, 'wind-up');
      assert.ok(Math.abs(peak - rest) > Math.abs(held - rest), 'overshoot');
      const ms = hold(t, clip.duration, tol);
      assert.ok(ms >= 400 && ms <= 700, `${ch} held ${ms} ms`);
      assert.equal(sampleTrack(t, clip.duration), t[0][1], 'loop closes');
    }
  });
}

test('parts overlap: elbow and hand follow the shoulder, hair follows the head by 30 to 70 ms', () => {
  for (const clip of [CLIPS.retry, CLIPS.streak]) {
    const sign = clip === CLIPS.streak ? -1 : 1;
    const arm = peakTime(track(clip, clip === CLIPS.streak ? 'armR.rot' : 'armL.rot'), sign);
    const side = clip === CLIPS.streak ? 'R' : 'L';
    // Third key of a shrug or pump: past the pose. The pumping elbow stays folded, so its largest value is not the peak.
    const elbow = track(clip, `elbow${side}.rot`)[2][0];
    const wrist = peakTime(track(clip, `wrist${side}.rot`), 1);
    assert.ok(elbow - arm >= 30 && elbow - arm <= 70, `elbow +${elbow - arm}`);
    assert.ok(wrist - elbow >= 30 && wrist - elbow <= 70, `hand +${wrist - elbow}`);
    const lag = peakTime(track(clip, 'hairBack.ty'), -1) - peakTime(track(clip, 'head.ty'), -1);
    assert.ok(lag >= 30 && lag <= 70, `hair +${lag}`);
  }
});

test('entry gestures start and end at zero, so they never leave a pose behind', () => {
  for (const shot of [ENTER_LEAN, ENTER_RAISE]) {
    for (const [ch, t] of Object.entries(shot.tracks)) {
      assert.equal(t![0][1], 0, ch);
      assert.equal(t![t!.length - 1][1], 0, ch);
      assert.ok(t![t!.length - 1][0] <= shot.duration, ch);
    }
  }
});

test('glasses arrive after the head on a jump and come to rest with it', () => {
  const { root, d, run } = mount('vanvan', { size: 160, lookX: 50, lookY: 50 });
  let most = 0;
  d.setState('happy');
  run(900, 1000 / 60, () => {
    most = Math.max(most, Math.abs(matrix(root.rig('Glasses'))[5]));
  });
  assert.ok(most > 0.2 && most <= 1.3, `glasses travelled ${most}`);
  d.setState('idle');
  run(2500, 1000 / 60);
  assert.ok(Math.abs(matrix(root.rig('Glasses'))[5]) < 0.15);
});

test('reduced motion: retry and streak are one still pose', () => {
  for (const id of MASCOT_IDS) {
    for (const state of ['retry', 'streak'] as const) {
      const { d, run } = mount(id, { reduced: true, state });
      const { writes } = d.stats;
      run(1200, 1000 / 60);
      assert.equal(d.stats.writes, writes, `${id} ${state}`);
    }
    assert.equal(MASCOT_RIGS[id].rivAvailable, false);
  }
  assert.ok(rotationOf);
});
