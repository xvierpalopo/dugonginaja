// Run: node --test packages/mascot/test/  (Node >= 23 strips TS types natively)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  POSE_LOOP_LAYERS,
  RIG_SCOPE_TOKEN as T,
  normalizeRigSvg,
  scopeRigMarkup,
  toScopePrefix,
} from '../src/rig/normalizeSvg.ts';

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
    assert.equal(out.viewBox, '0 0 512 512');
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
          `<g data-rig="Pupil_${side}" clip-path="url\\(#${T}clip-Sclera_${side}\\)"><g data-rig="Pupil_${side}_Look">`
        )
      );
    }
    const clip = out.inner.match(/<clipPath[^>]*>([\s\S]*?)<\/clipPath>/)![1];
    assert.ok(!/<g\b/.test(clip), 'clipPath must not contain <g>');
    assert.ok(clip.includes('<path'));
  });

  test(`${id}: pose wrapper sits directly around each loop layer`, () => {
    const out = normalizeRigSvg(readFileSync(`${svgDir}${id}.svg`, 'utf8'))!;
    for (const layer of POSE_LOOP_LAYERS) {
      assert.equal(countMatches(out.inner, new RegExp(`data-rig-pose="${layer}"`, 'g')), 1, layer);
      assert.ok(out.inner.includes(`<g data-rig-pose="${layer}"><g data-rig="${layer}"`), layer);
    }
    // Pose-only / blink layers stay single.
    for (const layer of ['Eye_L', 'Eyebrow_R', 'Body', 'Ground_Shadow']) {
      assert.ok(!out.inner.includes(`data-rig-pose="${layer}"`), layer);
    }
    // Arm_R still renders before Head_Group (shoulder joint hidden under the head/neck).
    assert.ok(out.inner.indexOf('data-rig-pose="Arm_R"') < out.inner.indexOf('data-rig-pose="Head_Group"'));
    assert.equal(countMatches(out.inner, /<g\b/g), countMatches(out.inner, /<\/g>/g));
  });

  test(`${id}: blink lid uses Face_Base skin inside a grown Sclera clip`, () => {
    const src = readFileSync(`${svgDir}${id}.svg`, 'utf8');
    const skin = /id="Face_Base"[^]*?fill="(#[0-9A-Fa-f]+)"/.exec(src)![1];
    const out = normalizeRigSvg(src)!;
    for (const side of ['L', 'R']) {
      const eye = new RegExp(
        `<g data-rig="Eye_${side}" style="--mr-lid:([\\d.]+)px">[^]*?` +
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
        /data-rig="Sclera_[LR]"><path transform="matrix\(1 0 0 1 [\d.]+ ([\d.]+)\)"/.exec(
          out.inner.slice(out.inner.indexOf(`data-rig="Sclera_${side}"`) - 3)
        )![1]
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
  assert.ok(!out.inner.includes('--mr-lid'));
});

test('scopes referenced ids and rewrites url()/href refs (master export with clip1)', () => {
  const src =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><clipPath id="clip1"><rect width="10" height="10"/></clipPath></defs>' +
    '<g id="a" clip-path="url(#clip1)"><use href="#a"/><use xlink:href="#clip1"/></g></svg>';
  const out = normalizeRigSvg(src)!;
  assert.equal(out.viewBox, '0 0 10 10');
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
