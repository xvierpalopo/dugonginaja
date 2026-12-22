// Motion personalities (MOTION_SPEC_V1_3 §3–§5, §9): registry, anti-unison, quirks, clips, visibility.
import { IDS, F, RIG_PROFILES, STATES, box, mount, matrix, normalized, rotationOf, snapshot } from './support/rig.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Quirk } from '../src/rig/engine/types.ts';

const { MASCOT_IDS, MASCOT_EXPRESSIONS, MASCOT_EXPRESSION_INDEX, MASCOT_RIGS } = await import('../src/types.ts');
const { MOTION_PROFILES } = await import('../src/rig/engine/profiles.ts');
const { CHANNELS } = await import('../src/rig/engine/types.ts');
const { QuirkScheduler, Shots } = await import('../src/rig/engine/micro.ts');
const M = await import('../src/rig/engine/math.ts');

const pairs = IDS.flatMap((a, i) => IDS.slice(i + 1).map((b) => [a, b] as const));

test('registry: five mascots, nine expressions, original Rive indices kept, no .riv', () => {
  assert.deepEqual([...MASCOT_IDS], IDS);
  assert.deepEqual([...MASCOT_EXPRESSIONS], STATES);
  STATES.forEach((s, i) => assert.equal(MASCOT_EXPRESSION_INDEX[s], i));
  for (const id of IDS) {
    assert.equal(MASCOT_RIGS[id].rivAvailable, false, id);
    assert.equal(MASCOT_RIGS[id].svgSrc, `/mascot/svg/${id}.svg`);
    assert.equal(RIG_PROFILES[id].motion, MOTION_PROFILES[id]);
  }
  assert.equal(RIG_PROFILES.dugong.kind, 'aquatic');
  assert.equal(MASCOT_RIGS.dugong.rivSrc, undefined);
});

test('anti-unison: tempo ratios stay away from small fractions, phases are spread', () => {
  for (const [a, b] of pairs) {
    const r = MOTION_PROFILES[a].tempo / MOTION_PROFILES[b].tempo;
    for (let q = 1; q <= 4; q += 1) {
      const gap = Math.abs(r * q - Math.round(r * q));
      assert.ok(gap > 0.01, `${a}/${b} ratio ${r.toFixed(4)} ≈ ${Math.round(r * q)}/${q}`);
    }
    const d = Math.abs(MOTION_PROFILES[a].phase - MOTION_PROFILES[b].phase);
    assert.ok(Math.min(d, 1 - d) >= 0.1, `${a}/${b} phase gap ${d.toFixed(3)}`);
    assert.equal(MOTION_PROFILES[a].clips.idle.duration, 4000 / MOTION_PROFILES[a].tempo);
  }
});

test('anti-unison: five mascots mounted together never share a pose for 60 s of idle', () => {
  const rigs = IDS.map((id) => mount(id, { size: 80 }));
  const poseOf = (r: (typeof rigs)[number], i: number) => {
    const body = i === 4 ? 'Body_Group' : 'Pelvis';
    return [rotationOf(r.root.rig(i === 4 ? 'Head_Snout' : 'Head_Group')), matrix(r.root.rig(body))[5]];
  };
  const series: number[][][] = rigs.map(() => []);
  for (let t = 0; t < 60000; t += 100) {
    rigs.forEach((r, i) => {
      r.run(100, 1000 / 30);
      series[i].push(poseOf(r, i));
    });
    // Same timestamp: every pair of full poses differs.
    const now = series.map((s) => s[s.length - 1].map((v) => v.toFixed(3)).join());
    assert.equal(new Set(now).size, 5, `shared pose at ${t} ms`);
  }
  // Over the minute no pair moves together: head-rotation correlation stays low.
  for (const [a, b] of pairs) {
    const x = series[IDS.indexOf(a)].map((p) => p[0]);
    const y = series[IDS.indexOf(b)].map((p) => p[0]);
    const mean = (v: number[]) => v.reduce((s, n) => s + n, 0) / v.length;
    const [mx, my] = [mean(x), mean(y)];
    const cov = x.reduce((s, n, i) => s + (n - mx) * (y[i] - my), 0);
    const r = cov / Math.sqrt(x.reduce((s, n) => s + (n - mx) ** 2, 0) * y.reduce((s, n) => s + (n - my) ** 2, 0));
    assert.ok(Math.abs(r) < 0.35, `${a}/${b} correlation ${r.toFixed(2)}`);
  }
});

test('anti-unison: happy is a different performance for every character', () => {
  const shapes = IDS.map((id) => {
    const { root, d, run } = mount(id);
    run(300);
    d.setState('happy');
    const out: string[] = [];
    for (let i = 0; i < 12; i += 1) {
      run(200);
      out.push(matrix(root.rig(id === 'dugong' ? 'Body_Group' : 'Body'))[5].toFixed(1));
    }
    return out.join();
  });
  assert.equal(new Set(shapes).size, 5);
  const react = IDS.map((id) => MOTION_PROFILES[id].reactMs);
  assert.equal(new Set(react).size, 5, 'reaction delays are unique');
  assert.ok(Math.max(...react) <= 260);
});

test('jejes: the open laugh settles into the −14.6° smirk', () => {
  const { root, d, run } = mount('jejes');
  d.setState('happy');
  run(1000);
  assert.ok(F.isVisible(root.rig('Mouth_Happy_Open')));
  run(1200);
  assert.ok(F.isVisible(root.rig('Mouth')) && !F.isVisible(root.rig('Mouth_Happy_Open')));
  assert.ok(F.isVisible(root.rig('Eye_L_Happy')));
});

for (const id of IDS) {
  test(`${id}: every clip uses known channels, sorted keys and loops without a jump`, () => {
    for (const state of STATES) {
      const clip = MOTION_PROFILES[id].clips[state];
      for (const [ch, track] of Object.entries(clip.tracks)) {
        const at = `${id}.${state}.${ch}`;
        assert.ok((CHANNELS as readonly string[]).includes(ch), at);
        for (let i = 1; i < track!.length; i += 1) assert.ok(track![i][0] >= track![i - 1][0], `${at} order`);
        assert.ok(track!.every((k) => k[0] >= 0 && k[0] <= clip.duration + 1e-6), `${at} range`);
        const jump = Math.abs(M.sampleTrack(track!, 0) - M.sampleTrack(track!, clip.duration));
        assert.ok(jump < 0.02, `${at} loop jump ${jump}`);
      }
      assert.ok(clip.staticAt <= clip.duration);
    }
  });

  test(`${id}: quirks start and end at rest, stay in the frame and keep the locked features clear`, () => {
    const [minX, minY, w, h] = normalized[id].viewBox.split(' ').map(Number);
    for (const quirk of MOTION_PROFILES[id].quirks.pool as Quirk[]) {
      for (const [ch, track] of Object.entries(quirk.tracks)) {
        assert.equal(track![0][1], 0, `${quirk.id}.${ch} start`);
        assert.equal(track![track!.length - 1][1], 0, `${quirk.id}.${ch} end`);
        assert.ok(track![track!.length - 1][0] <= quirk.duration, `${quirk.id}.${ch} length`);
      }
      const { root, run } = mount(id, { quirk });
      run(quirk.duration + 60, 1000 / 30, () => {
        const b = box(root, id === 'dugong' ? 'Root' : 'Character_Root');
        assert.ok(b.x0 >= minX + 2 && b.x1 <= minX + w - 2 && b.y0 >= minY + 2 && b.y1 <= minY + h, `${quirk.id} ${JSON.stringify(b)}`);
        if (id === 'nath') {
          const mole = F.shapes(root.rig('Mole_L'));
          for (const layer of ['Eyebrow_L', 'Eyebrow_R', 'Nose', 'Mouth_Solo', 'Hair_Front', 'FX_Note']) {
            assert.ok(!F.overlaps(F.shapes(root.rig(layer)), mole), `${quirk.id} ${layer} over the mole`);
          }
        }
        if (id === 'zazam') assert.ok(box(root, 'Mouth_Solo').y1 <= box(root, 'Chin_Goatee').y0 - 1.5, `${quirk.id} mouth on goatee`);
        if (id === 'vanvan' || id === 'zazam') {
          const g = box(root, 'Glasses');
          const e = F.boxOf([...F.shapes(root.rig('Sclera_L')), ...F.shapes(root.rig('Sclera_R'))]);
          assert.ok(e.x0 > g.x0 && e.x1 < g.x1 && e.y0 > g.y0 && e.y1 < g.y1, `${quirk.id} glasses`);
        }
      });
    }
  });
}

test('quirk scheduler: cooldowns hold, nothing repeats back to back, the whole pool gets used', () => {
  for (const id of IDS) {
    const cfg = MOTION_PROFILES[id].quirks;
    const s = new QuirkScheduler(M.rng(5), cfg);
    const shots = new Shots();
    s.reset(0);
    const log: { id: string; t: number }[] = [];
    let plays = 0;
    const play = shots.play.bind(shots);
    shots.play = (shot, now) => {
      plays += 1;
      log.push({ id: (shot as Quirk).id, t: now });
      play(shot, now);
    };
    for (let t = 0; t < 600000; t += 33) s.update(t, shots);
    assert.equal(plays, log.length);
    assert.ok(log.length > 30, `${id} only ${log.length} quirks`);
    assert.equal(new Set(log.map((l) => l.id)).size, cfg.pool.length, id);
    log.forEach((l, i) => {
      if (i > 0) assert.notEqual(l.id, log[i - 1].id, `${id} repeats ${l.id}`);
      const prev = log.slice(0, i).reverse().find((p) => p.id === l.id);
      if (prev) assert.ok(l.t - prev.t >= cfg.pool.find((q) => q.id === l.id)!.cooldown, `${id} ${l.id} cooldown`);
    });
  }
});

test('quirk scheduler: a schedule missed in a hidden tab is redrawn, not fired in a burst', () => {
  const s = new QuirkScheduler(M.rng(3), MOTION_PROFILES.nath.quirks);
  s.reset(0);
  s.update(120000, new Shots());
  assert.equal(s.last, null);
});

test('quirks={false}: idle keeps breathing but never plays a quirk', () => {
  const { root, run } = mount('nath', { quirks: false });
  let widest = 0;
  run(30000, 1000 / 30, () => {
    assert.ok(!F.isVisible(root.rig('FX_Note')));
    widest = Math.max(widest, Math.abs(rotationOf(root.rig('Hand_Mitten_R'))));
  });
  assert.ok(widest <= 24, `forearm ${widest}`);
});

test('a running quirk hands over to the next state without a pop or a stacked arm', () => {
  const ponder = MOTION_PROFILES.zazam.quirks.pool.find((q) => q.id === 'ponder')!;
  const { root, d, clock, run } = mount('zazam', { quirk: ponder });
  run(1500);
  const fore = () => rotationOf(root.rig('Hand_Mitten_L'));
  const before = fore();
  assert.ok(Math.abs(before) > 100, `hand raised (${before})`);
  d.setState('happy');
  d.tick(clock.now);
  assert.ok(Math.abs(fore() - before) < 0.5, `pop ${before} → ${fore()}`);
  run(1200);
  assert.ok(Math.abs(fore()) < 20, `arm released (${fore()})`);
});

test('reduced motion: all characters write one still pose per state, without effects or quirks', () => {
  for (const id of IDS) {
    const { root, d, run } = mount(id, { reduced: true });
    for (const state of STATES) {
      d.setState(state);
      const [u, snap] = [d.stats.updates, snapshot(root)];
      run(4000, 100);
      assert.equal(d.stats.updates, u, `${id} ${state} ticks`);
      assert.equal(snapshot(root), snap);
    }
    if (id !== 'dugong') assert.ok(!F.isVisible(root.rig('FX_Note')));
  }
});

test('hidden tab: the shared loop cancels its frame and resumes when the page is visible again', async () => {
  const g = globalThis as unknown as Record<string, unknown>;
  let listener = () => {};
  const doc = { hidden: false, addEventListener: (_: string, fn: () => void) => (listener = fn) };
  const pending = new Set<number>();
  let next = 1;
  g.document = doc;
  g.requestAnimationFrame = () => (pending.add(next), next++);
  g.cancelAnimationFrame = (h: number) => pending.delete(h);
  try {
    const { rigScheduler } = await import('../src/rig/engine/scheduler.ts');
    const t = { tick() {} };
    rigScheduler.add(t);
    assert.equal(pending.size, 1);
    doc.hidden = true;
    listener();
    assert.equal(pending.size, 0);
    doc.hidden = false;
    listener();
    assert.equal(pending.size, 1);
    rigScheduler.remove(t);
    assert.equal(pending.size, 0);
  } finally {
    delete g.document;
    delete g.requestAnimationFrame;
    delete g.cancelAnimationFrame;
  }
});
