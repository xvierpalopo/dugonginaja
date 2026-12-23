// Victory dances v1.8: nath, jejes and zazam, each after its own reference, on beat 0 of its own song.
import { F, IDS, RIG_PROFILES, box, matrix, mount, rotationOf } from './support/rig.ts';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { El } from './support/fakeSvg.ts';
import type { MascotId } from '../src/types.ts';

const { DANCE_BPM } = await import('../src/tempo.ts');
const { JEJES_PARTS, NATH_HITS, ROUNDS, STILLS, ZAZAM_CUES } = await import('../src/rig/engine/choreography.ts');
const { sampleTrack } = await import('../src/rig/engine/math.ts');

const OWN = ['nath', 'jejes', 'zazam'] as const;
type Own = (typeof OWN)[number];
const FRAME = 1000 / 60;
const beatOf = (id: MascotId) => 60_000 / DANCE_BPM[id];
const clipOf = (id: MascotId) => RIG_PROFILES[id].motion!.clips['victory-dance'];
const middle = (root: El, name: string) => { const b = box(root, name); return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }; };
const hands = (root: El) => ({ L: middle(root, 'Hand_Mitten_L'), R: middle(root, 'Hand_Mitten_R') });
const hipY = (root: El) => { const [, b, , d, , f] = matrix(root.rig('Pelvis')); return b * 256 + d * 300 + f + matrix(root.rig('Body'))[5]; };

/** Reads the dance at the given beats of one round, in rising order. */
function at<T>(id: Own, beats: readonly number[], look: (root: El, beat: number) => T): T[] {
  const m = mount(id, { quirks: false });
  m.d.alignBeat(0);
  m.d.setState('victory-dance');
  m.run(ROUNDS[id] * beatOf(id));
  const from = m.clock.now;
  return beats.map((b) => {
    m.run(from + b * beatOf(id) - m.clock.now);
    return look(m.root, b);
  });
}

test('tempo: the round is whole bars of the measured song', () => {
  assert.deepEqual([DANCE_BPM.nath, DANCE_BPM.jejes, DANCE_BPM.zazam], [130, 128, 117.45]);
  for (const id of OWN) {
    assert.ok(Math.abs(clipOf(id).duration / beatOf(id) - ROUNDS[id]) < 1e-9);
    assert.equal(ROUNDS[id] % 16, 0);
    assert.equal(clipOf(id).staticAt, STILLS[id] * beatOf(id));
  }
});

test('three different dances, not one with other numbers', () => {
  const shape = (id: Own) => clipOf(id).tracks['armR.rot']!.map(([t]) => Math.round((t / beatOf(id)) * 100) / 100).join();
  assert.equal(new Set(OWN.map(shape)).size, OWN.length);
});

test('vanvan and the dugong dance exactly as before', () => {
  const print = (id: MascotId, state: 'victory-dance' | 'victory-sway') => createHash('sha256').update(JSON.stringify(RIG_PROFILES[id].motion!.clips[state])).digest('hex').slice(0, 16);
  assert.deepEqual(
    [print('vanvan', 'victory-dance'), print('vanvan', 'victory-sway'), print('dugong', 'victory-dance'), print('dugong', 'victory-sway')],
    ['fab360f9f4b214e8', 'c231dbe6b372d451', '60931167457a252c', '8b2cb07eb4cde010']
  );
});

test('beat 0 of the dance falls on the beat the song names, however late the song starts', () => {
  for (const id of OWN) {
    for (const wait of [137, 3000, 9100]) {
      const m = mount(id, { quirks: false });
      m.d.alignBeat(300);
      m.d.setState('victory-dance');
      m.run(wait);
      const before = matrix(m.root.rig('Pelvis'));
      const start = m.clock.now + 350;
      m.d.alignBeat(start);
      m.d.tick(m.clock.now);
      matrix(m.root.rig('Pelvis')).forEach((v, i) => assert.ok(Math.abs(v - before[i]) < 0.05, `${id}: no jump`));
      const b = id === 'zazam' ? 12 : 2.5;
      m.run(start + (ROUNDS[id] + b) * beatOf(id) - m.clock.now);
      const wanted = at(id, [b], (root) => hands(root))[0];
      const got = hands(m.root);
      for (const side of ['L', 'R'] as const) assert.ok(Math.hypot(got[side].x - wanted[side].x, got[side].y - wanted[side].y) < 9, `${id} after ${wait} ms: ${side} at beat ${b}`);
    }
  }
});

test('no part moves in jumps: 65 units a frame at most (vanvan snaps with 78), the loop point included', () => {
  for (const id of OWN) {
    const m = mount(id, { quirks: false });
    m.d.setState('victory-dance');
    m.run(1000);
    let last = hands(m.root);
    m.run(clipOf(id).duration + 500, FRAME, () => {
      const now = hands(m.root);
      for (const side of ['L', 'R'] as const) assert.ok(Math.hypot(now[side].x - last[side].x, now[side].y - last[side].y) < 65, `${id} beat ${(m.clock.now / beatOf(id)).toFixed(1)}`);
      last = now;
    });
  }
});

test('arms lie over the face in these three dances only, and go back under it afterwards', () => {
  const over = (root: El) => {
    const order = root.rig('Head_Group').parent!.children.map((c) => c.getAttribute('data-rig'));
    return [order.indexOf('Arm_L') > order.indexOf('Head_Group'), order.indexOf('Arm_R') > order.indexOf('Head_Group')];
  };
  const names = (root: El) => root.rig('Head_Group').parent!.children.map((c) => c.getAttribute('data-rig')).join();
  for (const id of IDS.filter((i) => i !== 'dugong')) {
    const m = mount(id, { quirks: false });
    const home = names(m.root);
    m.d.setState('victory-dance');
    m.run(300);
    const own = (OWN as readonly string[]).includes(id);
    assert.deepEqual(over(m.root), [own, own], id);
    m.d.setState('victory-sway');
    m.run(1000);
    assert.equal(names(m.root), home, id);
    assert.equal(m.root.getAttribute('data-arms'), null);
    const still = mount(id, { reduced: true, state: 'victory-dance' });
    assert.deepEqual(over(still.root), [own, own], `${id}, reduced motion`);
    still.d.setState('idle');
    assert.equal(names(still.root), home, id);
  }
});

/* ---------- nath ---------- */

test('nath: slow, slow, slow, quick, quick; the arm that crosses and the foot that works are on one side', () => {
  const all = [...NATH_HITS, ...NATH_HITS.map((b) => b + 8)];
  const rest = mount('nath', { quirks: false }).root;
  const floor = { L: box(rest, 'Shoe_L').y1, R: box(rest, 'Shoe_R').y1 };
  const seen = at('nath', all.map((b) => b + 0.12), (root) => {
    const { L, R } = hands(root);
    const side = L.y < R.y ? ('L' as const) : ('R' as const);
    const other = side === 'L' ? 'R' : 'L';
    return { side, gap: Math.abs(L.y - R.y), free: Math.abs(rotationOf(root.rig(`Shoe_${side}`))) + Math.max(0, floor[side] - box(root, `Shoe_${side}`).y1), planted: Math.abs(rotationOf(root.rig(`Shoe_${other}`))), low: Math.abs(box(root, `Shoe_${other}`).y1 - floor[other]) };
  });
  assert.equal(seen.map((s) => s.side).join(''), 'RLRLRLRLRL');
  seen.forEach((s, i) => {
    assert.ok(s.gap > 30, `beat ${all[i]}: one hand high, one low (${s.gap.toFixed(0)})`);
    assert.ok(s.free > 4 && s.planted < 1, `beat ${all[i]}: ${s.free.toFixed(1)} and ${s.planted.toFixed(1)}`);
    assert.ok(s.low < 2, `beat ${all[i]}: the other foot stands`);
  });
  // The quick steps fling the low arm out to the side.
  const wide = at('nath', [0.1, 5.6], (root) => { const { L, R } = hands(root); return Math.abs(L.x - R.x); });
  assert.ok(wide[1] > wide[0] + 30, wide.map(Math.round).join(' then '));
});

/* ---------- jejes ---------- */

test('jejes: hand on the mouth while the other arm sweeps down on the beat and flies up after it', () => {
  for (const from of [0, 4, 8, 12]) {
    const [down, up, again, cross, open] = at('jejes', [0, 0.55, 1, 1.55, 2].map((b) => from + b), (root) => ({ ...hands(root), hip: hipY(root), mouth: middle(root, 'Mouth_Smirk'), face: box(root, 'Face_Base') }));
    for (const p of [down, up, again]) assert.ok(p.L.y < p.face.y1 + 4 && p.L.x > p.face.x0 && p.L.x < p.face.x1, `beat ${from}: hand on the lower face`);
    assert.ok(down.R.y > 270 && up.R.y < 140 && again.R.y > 270, `${down.R.y.toFixed(0)} ${up.R.y.toFixed(0)} ${again.R.y.toFixed(0)}`);
    assert.ok(down.hip > up.hip + 10 && open.hip > cross.hip + 10, 'down on the beat, up between beats');
    assert.ok(cross.L.x > cross.R.x, 'forearms cross');
    assert.ok(open.R.x - open.L.x > 90 && open.L.y > cross.L.y + 50, 'and open low at both sides');
  }
});

test('jejes: the groove starts with the bass, one side per beat, then the phrase comes back turned round', () => {
  const { groove, turned } = JEJES_PARTS;
  const lean = at('jejes', Array.from({ length: turned - groove }, (_, i) => groove + i + 0.5), (root) => rotationOf(root.rig('Pelvis')));
  lean.forEach((v, i) => assert.ok((i % 2 === 0 ? v : -v) > 3, `beat ${groove + i}.5: ${v.toFixed(1)}`));
  const [up] = at('jejes', [turned + 0.55], hands);
  assert.ok(up.L.y < 140 && up.R.y > 160, 'the other arm flies up');
});

/* ---------- zazam ---------- */

test('zazam: fist on fist, then two finger guns beside the chin', () => {
  for (const [half, top, under] of [[0, 'R', 'L'], [16, 'L', 'R']] as const) {
    const hits = at('zazam', ZAZAM_CUES.fists.map((b) => half + b + 0.06), hands);
    hits.forEach((h, i) => {
      assert.ok(Math.abs(h.L.x - h.R.x) < 30, `fist ${i}: in the middle`);
      assert.ok(h[under].y - h[top].y > 12 && h[under].y - h[top].y < 60, `fist ${i}: ${(h[under].y - h[top].y).toFixed(0)} apart`);
    });
    const guns = at('zazam', ZAZAM_CUES.guns.map((b) => half + b + 0.25), (root) => ({ ...hands(root), chin: box(root, 'Face_Base').y1 }));
    guns.forEach((g) => assert.ok(g.L.y < g.chin + 8 && g.R.y < g.chin + 8 && g.R.x - g.L.x > 24 && Math.abs(g.L.y - g.R.y) < 24, JSON.stringify(g)));
  }
});

test('zazam: “call me” three times, a camera with a flash, and slow hands all the way down', () => {
  const { call, camera, slow } = ZAZAM_CUES;
  for (const b of call) {
    const [out, back] = at('zazam', [b + 0.12, b + 0.68], hands);
    assert.ok(out.R.y < 130, `beat ${b}: hand at the temple`);
    assert.ok(back.R.x > out.R.x + 15, `beat ${b}: and away again`);
  }
  const [frame, flash] = at('zazam', [camera + 0.2, camera + 0.5], (root) => ({ ...hands(root), glint: F.isVisible(root.rig('FX_Glint')), lid: matrix(root.rig('Lid_L')) }));
  assert.ok(frame.L.y - frame.R.y > 50, 'one hand above, one below the face');
  assert.ok(flash.glint, 'the glasses catch the flash');
  assert.notDeepEqual(flash.lid, frame.lid, 'and he blinks');
  const fall = at('zazam', Array.from({ length: 5 }, (_, i) => slow[0] + 0.5 + i * 0.5), hands);
  fall.slice(1).forEach((h, i) => assert.ok(h.L.y > fall[i].L.y && h.R.y > fall[i].R.y, `step ${i}`));
});

test('faces change with the moves', () => {
  for (const id of OWN) {
    const { mutter, beat, duration } = clipOf(id);
    assert.ok(new Set(mutter!.map(([, shape]) => shape)).size >= (id === 'jejes' ? 1 : 2), id);
    for (const [t, , len] of mutter!) assert.ok(t >= 0 && t + len <= duration + beat!, id);
  }
  assert.ok(sampleTrack(clipOf('zazam').tracks.lid!, 12.5 * beatOf('zazam')) > 0.9);
});
