// Arms v1.7: one flexible sleeve per arm, joints inside human limits, relaxed elbows, emblem left free.
import { F, RIG_PROFILES, STATES, matrix, mount, normalized, rotationOf } from './support/rig.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { El } from './support/fakeSvg.ts';

const { ARM_LIMITS, limitJoint, sleevePath, sleeveRings } = await import('../src/rig/engine/arm.ts');
const HUMANS = ['nath', 'jejes', 'vanvan', 'zazam'] as const;
type Human = (typeof HUMANS)[number];
const FRAME = 1000 / 60;
const wrap = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;

/** Shoulder and elbow as drawn, counted outwards from the body. */
function joints(id: Human, root: El, side: 'L' | 'R') {
  const out = side === 'L' ? 1 : -1;
  const shoulder = wrap(out * (rotationOf(root.rig(`Arm_${side}`)) - rotationOf(root.rig('Neck'))));
  const el = root.rig(`Sleeve_${side}`);
  const n = (el.getAttribute('d')!.split('M').at(-1)!.match(/-?[\d.]+/g) ?? []).map(Number);
  // Last piece: M(2) L(2) Q(4) L(2) Q(4): both ends of the cuff are the control points.
  const cuff = [(n[4] + n[10]) / 2, (n[5] + n[11]) / 2];
  const rest = el.getAttribute('data-arm')!.split(' ').map(Number).slice(3);
  const e = RIG_PROFILES[id].joints[`elbow${side}`]!;
  const angle = (p: readonly number[]) => (Math.atan2(p[1] - e[1], p[0] - e[0]) * 180) / Math.PI;
  return { shoulder, elbow: wrap(out * (angle(cuff) - angle(rest))) };
}

for (const id of HUMANS) {
  test(`${id}: shoulders and elbows stay human in every pose, tap, quirk and handover`, () => {
    const check = (root: El, label: string) => {
      for (const side of ['L', 'R'] as const) {
        const { shoulder, elbow } = joints(id, root, side);
        assert.ok(shoulder >= ARM_LIMITS.shoulder[0] - 0.5 && shoulder <= ARM_LIMITS.shoulder[1] + 0.5, `${label} shoulder ${side} ${shoulder.toFixed(1)}`);
        // Half a degree for the 0.1 unit rounding of the path.
        assert.ok(elbow >= ARM_LIMITS.elbow[0] - 0.5 && elbow <= ARM_LIMITS.elbow[1] + 0.5, `${label} elbow ${side} ${elbow.toFixed(1)}`);
      }
    };
    for (const state of STATES) {
      const { root, d, run } = mount(id, { quirks: false });
      run(300);
      d.setState(state);
      run(1700, FRAME, () => check(root, state));
      d.poke();
      run(500, FRAME, () => check(root, `${state} + tap`));
      d.setState('streak');
      run(500, FRAME, () => check(root, `${state} → streak`));
    }
    for (const quirk of RIG_PROFILES[id].motion!.quirks.pool) {
      const { root, run } = mount(id, { quirk });
      run(quirk.duration + 100, FRAME, () => check(root, quirk.id));
    }
    const busy = mount(id, { activity: true });
    busy.run(9000, FRAME * 2, () => check(busy.root, 'activity'));
  });

  test(`${id}: a hanging arm is bent 6 to 14 degrees and never a plank`, () => {
    const { root, run } = mount(id, { quirks: false });
    run(600);
    run(8000, FRAME * 2, () => {
      for (const side of ['L', 'R'] as const) {
        const { shoulder, elbow } = joints(id, root, side);
        assert.ok(elbow <= -5.5 && elbow >= -16.5, `elbow ${side} ${elbow.toFixed(1)}`);
        assert.ok(shoulder >= 0 && shoulder <= 13, `shoulder ${side} ${shoulder.toFixed(1)}`);
      }
    });
    const still = mount(id, { reduced: true });
    for (const side of ['L', 'R'] as const) {
      const { elbow } = joints(id, still.root, side);
      assert.ok(elbow <= -5.5 && elbow >= -14.5, `still ${side} ${elbow.toFixed(1)}`);
    }
  });

  test(`${id}: thinking brings a hand to the chin without covering the emblem`, () => {
    const { root, d, run } = mount(id, { quirks: false });
    d.setState('thinking');
    run(1500);
    const hand = F.boxOf(F.shapes(root.rig('Hand_Mitten_L')));
    const face = F.boxOf(F.shapes(root.rig('Face_Base')));
    assert.ok(hand.y0 - face.y1 < 6 && hand.y1 > face.y1, `hand ${hand.y0.toFixed(0)}–${hand.y1.toFixed(0)}, chin ${face.y1.toFixed(0)}`);
    assert.ok(hand.x1 > face.x0 + 20 && hand.x0 < face.x1 - 20, 'under the face');
    const emblem = F.boxOf(F.shapes(root.rig('Emblem_Makara')));
    for (const name of ['Sleeve_L', 'Hand_Mitten_L']) assert.ok(F.boxOf(F.shapes(root.rig(name))).x1 < emblem.x0, name);
  });

  test(`${id}: sleeve and hand never come apart`, () => {
    const { root, d, run } = mount(id, { quirks: false });
    for (const state of STATES) {
      d.setState(state);
      run(900, FRAME * 2, () => {
        for (const side of ['L', 'R'] as const) {
          const sleeve = F.boxOf(F.shapes(root.rig(`Sleeve_${side}`)));
          const hand = F.boxOf(F.shapes(root.rig(`Hand_Mitten_${side}`)));
          assert.ok(hand.x0 < sleeve.x1 && hand.x1 > sleeve.x0 && hand.y0 < sleeve.y1 && hand.y1 > sleeve.y0, `${state} ${side}`);
          assert.ok(Math.abs(matrix(root.rig(`Hand_Mitten_${side}`))[0]) <= 1);
        }
      });
    }
  });
}

test('the sleeve is one closed shape at every elbow angle: rings overlap and the width never dips', () => {
  const s = [202, 209] as const;
  const e = [193.5, 247] as const;
  const rest = [174.2, 316.3] as const;
  for (let deg = ARM_LIMITS.elbow[0]; deg <= ARM_LIMITS.elbow[1]; deg += 2) {
    const a = (deg * Math.PI) / 180;
    const [x, y] = [rest[0] - e[0], rest[1] - e[1]];
    const cuff = [e[0] + x * Math.cos(a) - y * Math.sin(a), e[1] + x * Math.sin(a) + y * Math.cos(a)] as const;
    const rings = sleeveRings(s, e, cuff, [15, 13.5, 12]);
    rings.slice(1, -1).forEach((r, i) => {
      assert.ok(r.r >= 12.5 && r.r <= 15);
      if (i > 0) assert.ok(Math.hypot(r.x - rings[i].x, r.y - rings[i].y) < r.r, `gap at ${deg}`);
      assert.ok(Math.hypot(r.x - e[0], r.y - e[1]) < 26, `elbow leaves its joint at ${deg}`);
    });
    assert.ok(!/NaN|Infinity/.test(sleevePath(rings)));
  }
});

test('joint limits are soft: untouched inside, monotone, never passed', () => {
  const range = ARM_LIMITS.elbow;
  assert.equal(limitJoint(-90, range), -90);
  assert.equal(limitJoint(40, range), 40);
  let last = -Infinity;
  for (let v = -400; v <= 400; v += 1) {
    const x = limitJoint(v, range);
    assert.ok(x >= last && x >= range[0] && x <= range[1], `${v} → ${x}`);
    last = x;
  }
});

test('the artwork file keeps its two capsules; only the running rig draws one sleeve', () => {
  for (const id of HUMANS) {
    const root = F.parseSvg(normalized[id].inner);
    for (const side of ['L', 'R']) assert.match(root.rig(`Sleeve_${side}`).getAttribute('data-arm')!, /^1[3-6][\d.]* 1[2-4][\d.]* 1[01-3][\d.]* /);
    assert.ok(!normalized[id].inner.includes('Upper_Arm_'));
  }
});
