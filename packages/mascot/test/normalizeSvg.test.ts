// Run: node --test packages/mascot/test/  (Node >= 23 strips TS types natively)
import './support/resolveTs.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Dynamic: the sources import siblings without an extension, resolved by the hook above.
const {
  RIG_HEADROOM,
  RIG_SCOPE_TOKEN: T,
  normalizeRigSvg,
  scopeRigMarkup,
  toScopePrefix,
} = await import('../src/rig/normalizeSvg.ts');
const VARIANTS = ['Happy_Open', 'Speak_A', 'Speak_E', 'Speak_O', 'Speak_MBP', 'Speak_FV', 'Encourage_Warm', 'Retry_Hmm'];

const svgDir = fileURLToPath(
  new URL('../../../apps/english-app/public/mascot/svg/', import.meta.url)
);

function countMatches(s: string, re: RegExp): number {
  return (s.match(re) ?? []).length;
}

for (const id of ['nath', 'jejes', 'vanvan', 'zazam']) {
  test(`${id}: every id becomes data-rig, no raw ids leak`, () => {
    const out = normalizeRigSvg(readFileSync(`${svgDir}${id}.svg`, 'utf8'));
    assert.ok(out);
    assert.equal(out.sourceViewBox, '0 0 512 512');
    const ids = [...out.inner.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1]);
    assert.ok(ids.length > 0);
    for (const v of ids) assert.ok(v.startsWith(T), `unscoped id ${v}`);
    for (const layer of ['Character_Root', 'Head_Group', 'Eyelid_L', 'Pupil_R', 'Mouth', 'Hair_Back']) {
      assert.ok(out.inner.includes(`data-rig="${layer}"`), layer);
    }
  });

  test(`${id}: Body wrapper keeps Ground_Shadow outside and z-order intact`, () => {
    const out = normalizeRigSvg(readFileSync(`${svgDir}${id}.svg`, 'utf8'))!;
    const shadow = out.inner.indexOf('data-rig="Ground_Shadow"');
    const body = out.inner.indexOf('data-rig="Body"');
    const hairBack = out.inner.indexOf('data-rig="Hair_Back"');
    const head = out.inner.indexOf('data-rig="Head_Group"');
    assert.ok(shadow > 0 && shadow < body && body < hairBack && hairBack < head);
    assert.equal(countMatches(out.inner, /<g\b/g), countMatches(out.inner, /<\/g>/g));
  });

  test(`${id}: pupils clipped by a copy of their sclera`, () => {
    const out = normalizeRigSvg(readFileSync(`${svgDir}${id}.svg`, 'utf8'))!;
    for (const side of ['L', 'R']) {
      assert.ok(out.inner.includes(`<clipPath id="${T}clip-Sclera_${side}">`));
      assert.match(
        out.inner,
        new RegExp(
          `<g data-rig="Pupil_${side}"[^>]* clip-path="url\\(#${T}clip-Sclera_${side}\\)"><g data-rig="Pupil_${side}_Look">`
        )
      );
    }
    const clip = out.inner.match(/<clipPath[^>]*>([\s\S]*?)<\/clipPath>/)![1];
    assert.ok(!/<g\b/.test(clip), 'clipPath must not contain <g>');
    assert.ok(clip.includes('<path'));
  });

  test(`${id}: headroom viewBox: ${RIG_HEADROOM} units above, centred, bottom edge unchanged`, () => {
    const out = normalizeRigSvg(readFileSync(`${svgDir}${id}.svg`, 'utf8'))!;
    const [x, y, w, h] = out.viewBox.split(' ').map(Number);
    assert.deepEqual([x, y, w, h], [-RIG_HEADROOM / 2, -RIG_HEADROOM, 512 + RIG_HEADROOM, 512 + RIG_HEADROOM]);
    assert.equal(y + h, 512);
    assert.equal(x + w / 2, 256);
  });

  test(`${id}: mouth Solo holds the original smile plus eight hidden variants`, () => {
    const out = normalizeRigSvg(readFileSync(`${svgDir}${id}.svg`, 'utf8'))!;
    const solo = /<g data-rig="Mouth_Solo" data-pivot="([\d.]+) ([\d.]+)">(<g data-rig="Mouth"[^>]*>)/.exec(out.inner);
    assert.ok(solo, 'Mouth_Solo wraps Mouth first');
    assert.ok(!/display=/.test(solo[3]), 'idle smile visible by default');
    const [ax, ay] = [Number(solo[1]), Number(solo[2])];
    assert.ok(ax > 250 && ax < 262 && ay > 145 && ay < 165, `pivot ${ax},${ay}`);
    let last = out.inner.indexOf('data-rig="Mouth_Solo"');
    for (const v of VARIANTS) {
      const m = new RegExp(`<g data-rig="Mouth_${v}" display="none" transform="matrix\\(([^)]*)\\)">`).exec(out.inner);
      assert.ok(m, v);
      assert.ok(m.index > last, `${v} order`);
      last = m.index;
    }
    // Teeth and tongue stay inside their own cavity clip.
    for (const v of ['Happy_Open', 'Speak_A', 'Speak_E', 'Speak_FV']) {
      assert.ok(out.inner.includes(`<clipPath id="${T}clip-${v}">`), `${v} clip`);
    }
  });

  test(`${id}: eye Solo holds the open eye plus a hidden happy arc in the lash colour`, () => {
    const src = readFileSync(`${svgDir}${id}.svg`, 'utf8');
    const out = normalizeRigSvg(src)!;
    const ink = /id="Eyelid_L"[^]*?fill="(#[0-9A-Fa-f]+)"/.exec(src)![1];
    for (const side of ['L', 'R']) {
      assert.match(out.inner, new RegExp(`<g data-rig="Eye_${side}_Solo" data-pivot="[\\d.]+ [\\d.]+"><g data-rig="Eye_${side}"`));
      const arc = new RegExp(`<g data-rig="Eye_${side}_Happy" display="none" transform="matrix\\(([\\d.]+) 0 0 ([\\d.]+) [\\d.]+ [\\d.]+\\)"><path d="[^"]+" fill="none" stroke="${ink}"`).exec(out.inner);
      assert.ok(arc, `happy arc ${side}`);
      assert.equal(arc[1], arc[2]);
      assert.ok(Number(arc[1]) > 0.75 && Number(arc[1]) < 1.1, `arc scale ${arc[1]}`);
    }
  });

  test(`${id}: shoes leave the leg group (same z-order) so the leg can stretch alone`, () => {
    const out = normalizeRigSvg(readFileSync(`${svgDir}${id}.svg`, 'utf8'))!;
    for (const side of ['L', 'R']) {
      const leg = out.inner.indexOf(`data-rig="Leg_${side}"`);
      const ankle = out.inner.indexOf(`data-rig="Ankle_${side}"`);
      const shoe = out.inner.indexOf(`data-rig="Shoe_${side}"`);
      assert.ok(leg < ankle && ankle < shoe, side);
      // Between the leg's opening and the shoe, groups balance: the shoe is a sibling, not a child.
      const between = out.inner.slice(out.inner.lastIndexOf('<g', leg), out.inner.lastIndexOf('<g', shoe));
      assert.equal(countMatches(between, /<g\b/g), countMatches(between, /<\/g>/g), side);
    }
    assert.equal(countMatches(out.inner, /<g\b/g), countMatches(out.inner, /<\/g>/g));
  });

  test(`${id}: measured layers carry data-box bounds for the engine`, () => {
    const out = normalizeRigSvg(readFileSync(`${svgDir}${id}.svg`, 'utf8'))!;
    for (const layer of ['Face_Base', 'Torso', 'Sclera_L', 'Sclera_R', 'Pupil_L', 'Pupil_R', 'Eyebrow_L', 'Eyebrow_R', 'Blush_L', 'Blush_R', 'Nose']) {
      const m = new RegExp(`data-rig="${layer}"[^>]*data-box="([^"]+)"`).exec(out.inner);
      assert.ok(m, layer);
      const [x0, y0, x1, y1] = m[1].split(' ').map(Number);
      assert.ok(x1 > x0 && y1 > y0 && x0 > 150 && x1 < 362 && y0 > 40 && y1 < 400, `${layer} ${m[1]}`);
    }
    // Character-only layers are measured only where they exist.
    assert.equal(/data-rig="Glasses"[^>]*data-box=/.test(out.inner), id === 'vanvan' || id === 'zazam');
    assert.equal(/data-rig="Chin_Goatee"[^>]*data-box=/.test(out.inner), id === 'zazam');
    assert.equal(/data-rig="Mole_L"[^>]*data-box=/.test(out.inner), id === 'nath');
  });

  test(`${id}: blink lid uses Face_Base skin inside a grown Sclera clip`, () => {
    const src = readFileSync(`${svgDir}${id}.svg`, 'utf8');
    const skin = /id="Face_Base"[^]*?fill="(#[0-9A-Fa-f]+)"/.exec(src)![1];
    const out = normalizeRigSvg(src)!;
    for (const side of ['L', 'R']) {
      const eye = new RegExp(
        `<g data-rig="Eye_${side}" data-lid="([\\d.]+)">[^]*?` +
          `<g clip-path="url\\(#${T}clip-Lid_${side}\\)"><g data-rig="Lid_${side}">` +
          `<rect x="[\\d.]+" y="([\\d.]+)" width="[\\d.]+" height="([\\d.]+)" fill="${skin}"/></g></g>` +
          `<g data-rig="Eyelid_${side}"`
      ).exec(out.inner);
      assert.ok(eye, `lid ${side}`);
      const [travel, y, h] = eye.slice(1).map(Number);
      // Sclera almonds are ~12–16 units tall (+2 for the grown clip); lid travels its own height.
      assert.ok(travel > 9 && travel < 20, `travel ${travel}`);
      assert.equal(h, travel);
      // Parked lid ends at the sclera top: clipped away while open, flush cover when closed.
      const scleraTop = Number(
        new RegExp(`data-rig="Sclera_${side}" data-box="[\\d.]+ ([\\d.]+)`).exec(out.inner)![1]
      );
      assert.ok(Math.abs(y + h - scleraTop) < 6, `lid bottom ${y + h} vs sclera ${scleraTop}`);
      // Lid clip = the same sclera path scaled up about its centre (covers the AA fringe).
      const lidClip = new RegExp(`<clipPath id="${T}clip-Lid_${side}"><path transform="matrix\\(([\\d.]+) 0 0 ([\\d.]+) `).exec(out.inner);
      assert.ok(lidClip, `lid clip ${side}`);
      for (const k of lidClip.slice(1).map(Number)) assert.ok(k > 1 && k < 1.25, `scale ${k}`);
    }
  });
}

test('skips the lid when the sclera path is not plain M/L/C/Z', () => {
  const src =
    '<svg viewBox="0 0 10 10"><g id="Face_Base"><path d="M0 0L10 0L10 10Z" fill="#ABCDEF"/></g>' +
    '<g id="Eye_L"><g id="Sclera_L"><path d="M0 0a2 2 0 1 0 4 0z" fill="#FFF"/></g>' +
    '<g id="Pupil_L"><path d="M1 1L2 2Z"/></g><g id="Eyelid_L"><path d="M0 0L1 1Z"/></g></g></svg>';
  const out = normalizeRigSvg(src)!;
  assert.ok(out.inner.includes(`clip-path="url(#${T}clip-Sclera_L)"`));
  assert.ok(!out.inner.includes('Lid_L'));
  assert.ok(!out.inner.includes('data-lid'));
});

test('scopes referenced ids and rewrites url()/href refs (master export with clip1)', () => {
  const src =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><clipPath id="clip1"><rect width="10" height="10"/></clipPath></defs>' +
    '<g id="a" clip-path="url(#clip1)"><use href="#a"/><use xlink:href="#clip1"/></g></svg>';
  const out = normalizeRigSvg(src)!;
  assert.equal(out.sourceViewBox, '0 0 10 10');
  assert.ok(out.inner.includes(`id="${T}clip1" data-rig="clip1"`));
  assert.ok(out.inner.includes(`clip-path="url(#${T}clip1)"`));
  assert.ok(out.inner.includes(`href="#${T}a"`));
  assert.ok(out.inner.includes(`xlink:href="#${T}clip1"`));
});

test('strips script, style, foreignObject, event handlers and external hrefs', () => {
  const src =
    '<svg viewBox="0 0 10 10"><style>body{display:none}</style><script>alert(1)</script>' +
    '<foreignObject><div>x</div></foreignObject><g id="b" onclick="x()" onLoad=\'y()\'>' +
    '<a href="javascript:alert(1)"><path d="M0 0"/></a><image xlink:href="https://evil.test/x.png"/></g></svg>';
  const out = normalizeRigSvg(src)!;
  for (const bad of ['<script', '<style', 'foreignObject', 'onclick', 'onLoad', 'javascript:', 'evil.test']) {
    assert.ok(!out.inner.includes(bad), bad);
  }
  assert.ok(out.inner.includes('data-rig="b"'));
});

test('rejects non-svg input', () => {
  assert.equal(normalizeRigSvg('<html><body>404</body></html>'), null);
  assert.equal(normalizeRigSvg(''), null);
});

test('scopeRigMarkup gives each instance a disjoint id set', () => {
  const out = normalizeRigSvg(readFileSync(`${svgDir}nath.svg`, 'utf8'))!;
  const a = scopeRigMarkup(out.inner, toScopePrefix(':r1:'));
  const b = scopeRigMarkup(out.inner, toScopePrefix('«r2»'));
  assert.ok(!a.includes(T) && !b.includes(T));
  const idsA = new Set([...a.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1]));
  const idsB = [...b.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1]);
  assert.ok(idsB.every((v) => !idsA.has(v)));
  assert.ok(a.includes('url(#mr1-clip-Sclera_L)'));
});

test('toScopePrefix sanitizes React useId formats', () => {
  assert.equal(toScopePrefix(':r1:'), 'mr1-');
  assert.equal(toScopePrefix('«r1»'), 'mr1-');
  assert.equal(toScopePrefix('_r_1_'), 'm_r_1_-');
});
