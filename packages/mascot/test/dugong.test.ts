// Dugong rig (MOTION_SPEC_V1_3 §6): artwork rules, Solo mouths/eyes, bounds, closed joints, buoyancy.
import { F, RIG_PROFILES, STATES, box, matrix, mount, normalized, rotationOf, source } from './support/rig.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { El } from './support/fakeSvg.ts';

const svg = source('dugong');
const [minX, minY, w, h] = normalized.dugong.viewBox.split(' ').map(Number);
const mouths = (root: El) =>
  root.rig('Snout').children.filter((c) => c.getAttribute('data-rig')?.startsWith('Mouth') && F.isVisible(c)).map((c) => c.getAttribute('data-rig'));

test('dugong: the shipped SVG is the packaged master', () => {
  const master = readFileSync(fileURLToPath(new URL('../assets/dugong.svg', import.meta.url)), 'utf8');
  assert.equal(svg, master);
});

test('dugong: flat, lineless artwork in the agreed palette with every layer in place', () => {
  assert.doesNotMatch(svg, /<(linearGradient|radialGradient|filter|image|pattern|mask|text)\b/);
  const palette = ['#5B8FB9', '#7EB2DD', '#3E6D96', '#F1F5F9', '#071B2B', '#F4978E', '#FFFFFF', '#C6D6E4', '#6AA0CD', '#244F76', '#E6E8EC'];
  for (const [, c] of svg.matchAll(/(?:fill|stroke)="(#[0-9A-Fa-f]+)"/g)) assert.ok(palette.includes(c), c);
  const ids = ['Root', 'Body_Group', 'Tail_Fluke', 'Torso_Base', 'Belly', 'Flipper_L', 'Flipper_R', 'Head_Snout', 'Cheek_L', 'Cheek_R', 'Eye_L', 'Eye_R', 'Brow_L', 'Brow_R', 'Mouth_Neutral', 'Mouth_Happy', 'Mouth_Thinking', 'Mouth_Oops'];
  for (const id of ids) assert.equal(svg.split(`id="${id}"`).length - 1, 1, id);
  // Strokes draw facial features only; no body part carries an outline.
  const root = F.parseSvg(normalized.dugong.inner);
  for (const part of ['Tail_Fluke', 'Torso_Base', 'Belly', 'Flipper_L', 'Flipper_R', 'Head_Base']) {
    const walk = (e: El) => {
      assert.equal(e.getAttribute('stroke'), null, part);
      e.children.forEach(walk);
    };
    walk(root.rig(part));
  }
  // Inline markup loses the root fill="none": every stroke has to say so itself.
  for (const [tag] of svg.matchAll(/<path\b[^>]*stroke=[^>]*>/g)) assert.match(tag, /fill="none"/);
});

test('dugong: one mouth, one eye shape, finite transforms and headroom in every state and look', () => {
  const expected = { idle: 'Mouth_Neutral', listening: 'Mouth_Thinking', happy: 'Mouth_Happy', encourage: 'Mouth_Encourage_Warm', retry: 'Mouth_Retry_Hmm', thinking: 'Mouth_Thinking', oops: 'Mouth_Oops', streak: 'Mouth_Neutral', 'victory-dance': 'Mouth_Happy', 'victory-sway': 'Mouth_Encourage_Warm' } as const;
  for (const [lx, ly] of [[50, 50], [0, 0], [100, 100], [0, 100], [100, 0]]) {
    const { root, d, run } = mount('dugong', { lookX: lx, lookY: ly });
    for (const state of STATES) {
      d.setState(state);
      const seen = new Set<string>();
      run(3400, 1000 / 30, () => {
        const m = mouths(root);
        assert.equal(m.length, 1, `${state} ${m}`);
        seen.add(m[0]!);
        for (const s of ['L', 'R']) {
          const smiles = state === 'happy' || state === 'victory-dance';
          assert.equal(F.isVisible(root.rig(`Eye_${s}_Happy`)), smiles);
          assert.equal(F.isVisible(root.rig(`Eye_${s}`)), !smiles);
        }
        const b = box(root, 'Root');
        assert.ok(Object.values(b).every(Number.isFinite), state);
        assert.ok(b.x0 >= minX + 2 && b.x1 <= minX + w - 2 && b.y0 >= minY + 2 && b.y1 <= minY + h, `${state} ${JSON.stringify(b)}`);
      });
      if (state === 'speaking') assert.ok(seen.has('Mouth_Speak_A') && seen.has('Mouth_Neutral'), [...seen].join());
      else assert.equal(mouths(root)[0], expected[state], state);
    }
  }
});

test('dugong: fluke, flipper and head joints stay buried in the torso', () => {
  const J = RIG_PROFILES.dugong.joints;
  const { root, d, run } = mount('dugong');
  const inTorso = ([x, y]: readonly [number, number]) => {
    const pts = F.shapes(root.rig('Torso_Base'))[0].pts;
    return pts.reduce((inside, [ax, ay], i) => {
      const [bx, by] = pts[(i + 1) % pts.length];
      return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !inside : inside;
    }, false);
  };
  let swing = 0;
  for (const state of STATES) {
    d.setState(state);
    run(2600, 1000 / 30, () => {
      swing = Math.max(swing, Math.abs(rotationOf(root.rig('Tail_Fluke')) - rotationOf(root.rig('Body_Group'))));
      assert.ok(inTorso(F.worldPoint(root.rig('Tail_Fluke'), J.tail!)), `${state} tail`);
      assert.ok(inTorso(F.worldPoint(root.rig('Head_Snout'), J.head!)), `${state} head`);
      for (const s of ['L', 'R'] as const) {
        // Flippers slide over the belly when folded: their shape must keep touching the torso.
        assert.ok(F.overlaps(F.shapes(root.rig(`Flipper_${s}`)), F.shapes(root.rig('Torso_Base'))), `${state} flipper ${s}`);
      }
    });
  }
  assert.ok(swing > 12 && swing <= 32, `tail swing ${swing.toFixed(1)}`);
});

test('dugong: floats instead of standing; the fluke trails and the flippers alternate', () => {
  const { root, run } = mount('dugong', { quirks: false });
  const s = { body: [] as number[], tail: [] as number[], l: [] as number[], r: [] as number[], shadow: [] as number[] };
  run(13000, 1000 / 30, () => {
    s.body.push(matrix(root.rig('Body_Group'))[5]);
    s.tail.push(rotationOf(root.rig('Tail_Fluke')));
    s.l.push(rotationOf(root.rig('Flipper_L')));
    s.r.push(-rotationOf(root.rig('Flipper_R')));
    s.shadow.push(matrix(root.rig('Ground_Shadow'))[0]);
  });
  assert.ok(Math.min(...s.body) < -9 && Math.max(...s.body) <= 0.01, 'bobs upward from rest');
  const cor = (x: number[], y: number[]) => {
    const m = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
    const [mx, my] = [m(x), m(y)];
    return x.reduce((a, v, i) => a + (v - mx) * (y[i] - my), 0) / Math.sqrt(x.reduce((a, v) => a + (v - mx) ** 2, 0) * y.reduce((a, v) => a + (v - my) ** 2, 0));
  };
  assert.ok(Math.abs(cor(s.body, s.tail)) < 0.85, 'tail is not locked to the bob');
  assert.ok(cor(s.l, s.r) < 0.2, 'flippers do not paddle together');
  assert.ok(cor(s.body, s.shadow) > 0.9, 'shadow shrinks as the body rises');
});

test('dugong: blink covers the eye and thinking brings a flipper to the snout', () => {
  const { root, d, run } = mount('dugong', { quirks: false });
  let closed = 0;
  run(20000, 1000 / 60, () => (closed = Math.max(closed, matrix(root.rig('Lid_L'))[5])));
  assert.ok(closed > 55, `lid travel ${closed}`);
  d.setState('thinking');
  run(1200);
  assert.ok(F.overlaps(F.shapes(root.rig('Flipper_R')), F.shapes(root.rig('Snout_Base'))));
});
