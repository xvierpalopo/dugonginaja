#!/usr/bin/env node
/**
 * Filmstrip + performance QA for the inline-SVG rig (v1.3: five characters, quirks), in headless Chrome over the DevTools
 * protocol (no Playwright, no npm dependencies; Node ≥ 23 for TS stripping and global WebSocket).
 *
 *   node packages/mascot/scripts/filmstrip.mjs [--out=<dir>] [--only=nath,jejes] [--scale=2] [--skip-perf] [--sheets-only] [--sheets=dance] [--webkit]
 *
 * 1. Serves the package sources (TypeScript stripped on the fly) and the FigCraft SVGs from
 *    apps/english-app/public/mascot/svg on 127.0.0.1.
 * 2. Per character × theme (light, dark): one sheet with rows for every state (several frames each),
 *    look extremes, the six visemes and the interrupts happy → listening / happy → retry mid-jump.
 *    Every cell runs its own driver on a manual 60 Hz clock, then the page checks the real rendering:
 *    headroom (figure ≥ 2 units inside the viewBox), exactly one mouth and one eye shape visible,
 *    every transform finite, Mole_L / Chin_Goatee on top at their own pixels (elementFromPoint),
 *    Glasses framing both eyes.
 *    Then two sheets for all characters together: faces (every mouth), poses (every state, activity, tap)
 *    and dance (the victory dance, half a beat per cell).
 * 3. Gate 7.5: five mascots (68, 72, 76, 76, 92 px) on the shared rAF scheduler, CPU throttled 4×,
 *    6 s trace: tick p95, frame interval p95, update rate (30 Hz below 96 px), main-thread time per
 *    second by phase (script, style, layout, paint/composite).
 * 4. --webkit: the same nath sheet rendered by WKWebView (Swift, macOS) with the in-page checks.
 *
 * Writes PNGs and report.json to <out> (default: $TMPDIR/mascot-filmstrip). Exit 1 on any failed check.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { stripTypeScriptTypes } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PKG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = path.resolve(PKG, '../..');
const SVG_DIR = path.join(ROOT, 'apps/english-app/public/mascot/svg');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const argv = process.argv.slice(2);
const arg = (name) => argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const OUT = path.resolve(arg('out') ?? path.join(tmpdir(), 'mascot-filmstrip'));
const IDS = (arg('only') ?? 'nath,jejes,vanvan,zazam,dugong').split(',');
const THEMES = ['light', 'dark'];
const SCALE = Number(arg('scale') ?? 1);

// ---------- static server ----------

/** MascotRig.module.css as plain CSS: `:global(x)` → x, the `.rig` class kept as is. */
function rigCss() {
  const css = readFileSync(path.join(PKG, 'src/rig/MascotRig.module.css'), 'utf8');
  return css.replace(/:global\(((?:[^()]|\([^()]*\))*)\)/g, '$1');
}

const PAGE = String.raw`<!doctype html>
<html><head><meta charset="utf-8"><title>mascot filmstrip</title>
<style>
  :root { --bg: #FFFDF9; --ink: #0F172A; --muted: #64748B; --cell: #F1EDE6; }
  [data-theme='dark'] { --bg: #090A0F; --ink: #F8FAFC; --muted: #94A3B8; --cell: #11131B; }
  html, body { margin: 0; background: var(--bg); color: var(--ink); font: 12px/1.3 -apple-system, Helvetica, Arial, sans-serif; }
  body { padding: 16px; width: max-content; }
  h1 { font-size: 15px; margin: 0 0 10px; }
  .row { display: flex; gap: 6px; align-items: flex-end; margin-bottom: 8px; }
  .row > b { width: 128px; flex: none; font-size: 12px; align-self: center; }
  .cell { width: 168px; flex: none; }
  .cell .box { width: 168px; height: 168px; background: var(--cell); border-radius: 8px; position: relative; }
  .cell .box.fail { outline: 3px solid #DC2626; }
  .cell span { display: block; color: var(--muted); font-size: 11px; margin-top: 2px; }
  .perf { display: flex; gap: 12px; align-items: flex-end; }
  RIG_CSS
  /* QA only: hit-test the layers (the product rig ignores pointer events). */
  .cell .rig { pointer-events: auto; }
</style></head>
<body><div id="app"></div>
<script type="module">
import { normalizeRigSvg, scopeRigMarkup, toScopePrefix } from '/src/rig/normalizeSvg.ts';
import { createRigDriver } from '/src/rig/engine/driver.ts';
import { RIG_PROFILES } from '/src/rig/pivots.ts';

const q = new URLSearchParams(location.search);
const mode = q.get('mode');
document.documentElement.dataset.theme = q.get('theme') || 'light';
const app = document.getElementById('app');
const SVGNS = 'http://www.w3.org/2000/svg';
const load = async (id) => normalizeRigSvg(await (await fetch('/svg/' + id + '.svg')).text(), id);

let uid = 0;
function makeRig(parent, id, norm, size, opts) {
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('viewBox', norm.viewBox);
  svg.setAttribute('class', 'rig');
  svg.setAttribute('data-character', id);
  svg.style.width = size + 'px';
  svg.style.height = size + 'px';
  svg.innerHTML = scopeRigMarkup(norm.inner, toScopePrefix(':c' + (uid++) + ':'));
  parent.appendChild(svg);
  const { quirk, ...rest } = opts || {};
  const rig = RIG_PROFILES[id];
  // One quirk on demand: a pool of one, due right after mount.
  const solo = quirk ? { ...rig, motion: { ...rig.motion, quirks: { every: [1, 2], pool: [quirk] } } } : rig;
  return { svg, d: createRigDriver(svg, solo, { size, seed: 1000 + uid, ...rest }) };
}

const STEP = 1000 / 60;
function steps(d, clock, ms) {
  for (let i = Math.round(ms / STEP); i > 0; i -= 1) d.tick((clock.now += STEP));
}

/** Rows: [label, frames[]]; a frame is { at, label, setup(d, clock) } run on a fresh driver. */
function rows(id) {
  const enter = (state, at) => ({ at, label: state + ' ' + at + 'ms', run(d, c) { steps(d, c, 500); d.setState(state); steps(d, c, at); } });
  const states = [
    ['idle', [0, 700, 1400, 2100, 2800, 3500]],
    ['listening', [0, 250, 750, 1100, 1500, 2250]],
    ['speaking', [0, 250, 500, 750, 1000, 1500]],
    ['happy', [0, 133, 217, 367, 450, 600, 667, 833, 1200]],
    ['encourage', [0, 250, 500, 750, 1000, 1500]],
    ['retry', [120, 250, 550, 950, 1350, 1483, 2200]],
    ['thinking', [100, 250, 500, 1200, 2400, 3600]],
    ['oops', [80, 180, 400, 800, 1600, 2600]],
    ['streak', [150, 300, 460, 900, 1300, 2000]],
  ];
  const out = states.map(([s, ts]) => [s, ts.map((t) => enter(s, t))]);
  out.push(['happy tail', [1000, 1200, 1500, 1800, 2100, 2500, 3000].map((t) => enter('happy', t))]);
  for (const quirk of RIG_PROFILES[id].motion.quirks.pool) {
    out.push(['quirk ' + quirk.id, [0.12, 0.3, 0.45, 0.6, 0.75, 0.92].map((f) => ({
      label: Math.round(f * quirk.duration) + 'ms', opts: { quirk }, run(d, c) { steps(d, c, 20 + f * quirk.duration); },
    }))]);
  }
  const activity = RIG_PROFILES[id].motion.activity.duration;
  const phase = RIG_PROFILES[id].motion.phase;
  out.push(['activity', [0, 0.1, 0.2, 0.3, 0.42, 0.5, 0.56, 0.7, 0.84, 0.95].map((f) => ({
    label: Math.round(f * 100) + '%', opts: { activity: true, quirks: false }, run(d, c) { steps(d, c, (((f - phase) % 1) + 1) % 1 * activity); },
  }))]);
  out.push(['tap: heart', [90, 170, 250, 450, 700, 960, 1300, 1550, 1800].map((t) => ({
    label: '+' + t + 'ms', opts: { activity: true, quirks: false }, run(d, c) { steps(d, c, 600); d.poke(); steps(d, c, t); },
  }))]);
  out.push(['second tap', [60, 90, 170, 250, 350, 450, 680, 920, 1100].map((t) => ({
    label: '+' + t + 'ms', opts: { activity: true, quirks: false }, run(d, c) { steps(d, c, 600); d.poke(); steps(d, c, 2100); d.poke(); steps(d, c, t); },
  }))]);
  const looks = [[0, 50], [100, 50], [50, 0], [50, 100], [0, 0], [100, 100]];
  out.push(['look extremes', looks.map(([x, y]) => ({ label: 'look ' + x + ',' + y, opts: { lookX: x, lookY: y }, run(d, c) { steps(d, c, 900); } }))]);
  out.push(['visemes', ['A', 'E', 'O', 'MBP', 'FV', 'rest'].map((v) => ({ label: 'viseme ' + v, run(d, c) { d.setState('speaking'); steps(d, c, 200); d.speak([{ t: 0, v }]); steps(d, c, 50); } }))]);
  for (const to of ['listening', 'retry']) {
    out.push(['happy→' + to, [0, 50, 100, 150, 200, 300, 450, 700].map((t) => ({
      label: '+' + t + 'ms', run(d, c) { steps(d, c, 500); d.setState('happy'); steps(d, c, 250); d.setState(to); steps(d, c, t); },
    }))]);
  }
  return out;
}

function checkCell(id, svg, problems, label) {
  const rect = svg.getBoundingClientRect();
  const [, minY, vbW, vbH] = svg.getAttribute('viewBox').split(' ').map(Number);
  const k = rect.height / vbH;
  const root = svg.querySelector('[data-rig="Character_Root"], [data-rig="Root"]').getBoundingClientRect();
  const top = (root.top - rect.top) / k;
  if (top < 2) problems.push(label + ': figure ' + top.toFixed(2) + ' units from the top edge');
  if (root.left < rect.left + 2 * k || root.right > rect.right - 2 * k || root.bottom > rect.bottom + 0.5) problems.push(label + ': figure outside viewBox');
  const vis = (el) => { for (let e = el; e && e !== svg; e = e.parentElement) if (e.getAttribute('display') === 'none') return false; return true; };
  const mouthGroup = svg.querySelector('[data-rig="Mouth_Solo"], [data-rig="Snout"]');
  const mouths = [...mouthGroup.children].filter((m) => (m.getAttribute('data-rig') || '').startsWith('Mouth') && vis(m));
  if (mouths.length !== 1) problems.push(label + ': ' + mouths.length + ' mouths visible');
  for (const s of ['L', 'R']) {
    const open = vis(svg.querySelector('[data-rig="Eye_' + s + '"]'));
    const happy = vis(svg.querySelector('[data-rig="Eye_' + s + '_Happy"]'));
    if (open === happy) problems.push(label + ': eye ' + s + ' solo broken');
  }
  for (const el of svg.querySelectorAll('[transform]')) {
    if (/NaN|Infinity/.test(el.getAttribute('transform'))) problems.push(label + ': bad transform on ' + el.getAttribute('data-rig'));
  }
  // A mark is uncovered when the top-most element at every pixel inside its own fill is the mark.
  const onTop = (name) => {
    const g = svg.querySelector('[data-rig="' + name + '"]');
    if (!g) return;
    let probes = 0;
    for (const shape of g.querySelectorAll('path')) {
      const b = shape.getBBox();
      const m = shape.getScreenCTM();
      for (let i = 1; i < 6; i += 1) for (let j = 1; j < 6; j += 1) {
        const p = new DOMPoint(b.x + (b.width * i) / 6, b.y + (b.height * j) / 6);
        if (!shape.isPointInFill(p)) continue;
        const c = p.matrixTransform(m);
        const hit = document.elementFromPoint(c.x, c.y);
        probes += 1;
        if (!hit || !g.contains(hit)) {
          problems.push(label + ': ' + name + ' covered by ' + (hit?.closest('[data-rig]')?.getAttribute('data-rig') ?? 'nothing'));
          return;
        }
      }
    }
    if (probes === 0) problems.push(label + ': ' + name + ' has no probe pixels');
  };
  onTop('Mole_L');
  onTop('Chin_Goatee');
  const glasses = svg.querySelector('[data-rig="Glasses"]');
  if (glasses) {
    const g = glasses.getBoundingClientRect();
    for (const s of ['L', 'R']) {
      const open = svg.querySelector('[data-rig="Eye_' + s + '"]');
      const eye = vis(open) ? svg.querySelector('[data-rig="Sclera_' + s + '"]') : svg.querySelector('[data-rig="Eye_' + s + '_Happy"]');
      const e = eye.getBoundingClientRect();
      if (e.left <= g.left || e.right >= g.right || e.top <= g.top || e.bottom >= g.bottom) problems.push(label + ': Glasses do not frame eye ' + s);
    }
  }
}

async function strip(id) {
  const norm = await load(id);
  const h1 = document.createElement('h1');
  h1.textContent = id + ' · v1.3 rig · ' + document.documentElement.dataset.theme + ' · viewBox ' + norm.viewBox;
  app.appendChild(h1);
  const problems = [];
  let cells = 0;
  for (const [name, frames] of rows(id)) {
    const row = document.createElement('div');
    row.className = 'row';
    row.innerHTML = '<b>' + name + '</b>';
    app.appendChild(row);
    for (const f of frames) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.innerHTML = '<div class="box"></div><span>' + f.label + '</span>';
      row.appendChild(cell);
      const clock = { now: 0 };
      const { svg, d } = makeRig(cell.firstChild, id, norm, 168, { schedule: false, clock: () => clock.now, ...(f.opts || {}) });
      f.run(d, clock);
      const before = problems.length;
      checkCell(id, svg, problems, name + ' / ' + f.label);
      if (problems.length > before) cell.firstChild.classList.add('fail');
      cells += 1;
    }
  }
  return { id, theme: document.documentElement.dataset.theme, cells, problems };
}

/** Close-ups: every mouth shape and the look extremes per character (vector re-crop of the face). */
async function faces() {
  const cols = [
    ['idle', (d, c) => steps(d, c, 400)],
    ...['A', 'E', 'O', 'MBP', 'FV'].map((v) => ['viseme ' + v, (d, c) => { d.setState('speaking'); steps(d, c, 200); d.speak([{ t: 0, v }]); steps(d, c, 50); }]),
    ['happy', (d, c) => { d.setState('happy'); steps(d, c, 1000); }],
    ['encourage', (d, c) => { d.setState('encourage'); steps(d, c, 300); }],
    ['retry', (d, c) => { d.setState('retry'); steps(d, c, 1500); }],
    ['thinking', (d, c) => { d.setState('thinking'); steps(d, c, 1200); }],
    ['oops', (d, c) => { d.setState('oops'); steps(d, c, 700); }],
    ['listening', (d, c) => { d.setState('listening'); steps(d, c, 900); }],
    ['streak', (d, c) => { d.setState('streak'); steps(d, c, 1000); }],
    ['tap', (d, c) => { d.poke(); steps(d, c, 560); }],
    ['look 0,50', (d, c) => { d.setLook(0, 50); steps(d, c, 600); }],
    ['look 100,50', (d, c) => { d.setLook(100, 50); steps(d, c, 600); }],
    ['look 50,0', (d, c) => { d.setLook(50, 0); steps(d, c, 600); }],
  ];
  const problems = [];
  for (const id of q.get('ids').split(',')) {
    const norm = await load(id);
    const row = document.createElement('div');
    row.className = 'row';
    row.innerHTML = '<b>' + id + '</b>';
    app.appendChild(row);
    for (const [label, run] of cols) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.innerHTML = '<div class="box"></div><span>' + label + '</span>';
      row.appendChild(cell);
      const clock = { now: 0 };
      const { svg, d } = makeRig(cell.firstChild, id, norm, 168, { schedule: false, clock: () => clock.now, size: 400 });
      run(d, clock);
      checkCell(id, svg, problems, id + ' / ' + label);
      svg.setAttribute('viewBox', id === 'dugong' ? '166 40 240 240' : '190 58 132 132');
      svg.style.overflow = 'hidden';
      cell.firstChild.style.overflow = 'hidden';
    }
  }
  return { id: 'faces', theme: document.documentElement.dataset.theme, cells: problems.length, problems };
}

/** Contact sheet: every character in every pose, at the moment the pose reads best. */
async function poses() {
  const at = (state, ms) => [state, {}, (d, c) => { steps(d, c, 400); d.setState(state); steps(d, c, ms); }];
  const cols = [
    ['idle', {}, (d, c) => steps(d, c, 1400)], at('listening', 900), at('speaking', 750), at('happy', 400), at('encourage', 750), at('encourage', 1000),
    at('retry', 550), at('thinking', 1200), at('oops', 500), at('streak', 700),
    ['activity', { activity: true, quirks: false }, (d, c) => steps(d, c, 1200)],
    ['tap', { activity: true, quirks: false }, (d, c) => { steps(d, c, 600); d.poke(); steps(d, c, 900); }],
  ];
  const problems = [];
  for (const id of q.get('ids').split(',')) {
    const norm = await load(id);
    const row = document.createElement('div');
    row.className = 'row';
    row.innerHTML = '<b>' + id + '</b>';
    app.appendChild(row);
    for (const [label, opts, run] of cols) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.innerHTML = '<div class="box"></div><span>' + label + '</span>';
      row.appendChild(cell);
      const clock = { now: 0 };
      const { svg, d } = makeRig(cell.firstChild, id, norm, 168, { schedule: false, clock: () => clock.now, ...opts });
      run(d, clock);
      checkCell(id, svg, problems, id + ' / ' + label);
    }
  }
  return { id: 'poses', theme: document.documentElement.dataset.theme, cells: cols.length, problems };
}

/** The dance, half a beat per cell, eight beats per row, the whole round of every character. */
async function dance() {
  const problems = [];
  for (const id of q.get('ids').split(',')) {
    const norm = await load(id);
    const { beat, duration } = RIG_PROFILES[id].motion.clips['victory-dance'];
    const beats = Math.round(duration / beat);
    for (let from = 0; from < beats; from += 8) {
      const name = id + ' ' + from;
      const row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = '<b>' + name + '</b>';
      app.appendChild(row);
      for (let b = from; b < from + 8; b += 0.5) {
        const cell = document.createElement('div');
        cell.className = 'cell';
        cell.innerHTML = '<div class="box"></div><span>beat ' + b + '</span>';
        row.appendChild(cell);
        const clock = { now: 0 };
        const { svg, d } = makeRig(cell.firstChild, id, norm, 168, { schedule: false, clock: () => clock.now, quirks: false });
        steps(d, clock, 300);
        d.setState('victory-dance');
        steps(d, clock, (beats + b) * beat);
        checkCell(id, svg, problems, name + ' / beat ' + b);
      }
    }
  }
  return { id: 'dance', theme: document.documentElement.dataset.theme, cells: problems.length, problems };
}

async function perf() {
  const sizes = (q.get('sizes') || '68,72,76,76,92').split(',').map(Number);
  const ids = ['nath', 'jejes', 'vanvan', 'zazam', 'dugong'];
  const states = ['idle', 'speaking', 'happy', 'listening', 'encourage'];
  const wrap = document.createElement('div');
  wrap.className = 'perf';
  app.appendChild(wrap);
  const norms = Object.fromEntries(await Promise.all([...new Set(ids)].map(async (id) => [id, await load(id)])));
  const drivers = [];
  let acc = 0;
  sizes.forEach((size, i) => {
    const { d } = makeRig(wrap, ids[i], norms[ids[i]], size, { state: states[i] });
    const tick = d.tick.bind(d);
    d.tick = (t) => { const s = performance.now(); tick(t); acc += performance.now() - s; };
    drivers.push(d);
  });
  const sample = (ms) => new Promise((resolve) => {
    const ticks = [];
    const gaps = [];
    const u0 = drivers.map((d) => d.stats.updates);
    let last = 0;
    const t0 = performance.now();
    const loop = (t) => {
      if (last) { gaps.push(t - last); ticks.push(acc); }
      acc = 0;
      last = t;
      if (t - t0 < ms) requestAnimationFrame(loop);
      else resolve({ ticks, gaps, seconds: (t - t0) / 1000, rates: drivers.map((d, i) => (d.stats.updates - u0[i]) / ((t - t0) / 1000)) });
    };
    requestAnimationFrame(loop);
  });
  window.qaSample = sample;
  window.qaSetStates = (list) => drivers.forEach((d, i) => d.setState(list[i % list.length]));
  return { sizes, lods: drivers.map((d) => d.lod) };
}

window.addEventListener('error', (e) => { window.qaResult = window.qaResult || { error: 'page: ' + e.message }; });
window.qaReady = (mode === 'perf' ? perf() : mode === 'faces' ? faces() : mode === 'poses' ? poses() : mode === 'dance' ? dance() : strip(q.get('id'))).then((r) => { window.qaResult = r; return r; }, (e) => { window.qaResult = { error: String(e && e.stack || e) }; return window.qaResult; });
</script></body></html>`;

function serve() {
  const css = rigCss();
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const send = (code, type, body) => {
      res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' });
      res.end(body);
    };
    try {
      if (url.pathname === '/') return send(200, 'text/html; charset=utf-8', PAGE.replace('RIG_CSS', css));
      if (url.pathname.startsWith('/svg/')) {
        const file = path.join(SVG_DIR, path.basename(url.pathname));
        return existsSync(file) ? send(200, 'image/svg+xml', readFileSync(file)) : send(404, 'text/plain', 'missing');
      }
      if (url.pathname.startsWith('/src/')) {
        const base = path.join(PKG, path.normalize(url.pathname).replace(/^\/+/, ''));
        if (!base.startsWith(path.join(PKG, 'src'))) return send(403, 'text/plain', 'no');
        const file = [base, `${base}.ts`].find((f) => existsSync(f) && statSync(f).isFile());
        if (!file || !file.endsWith('.ts')) return send(404, 'text/plain', 'missing');
        return send(200, 'text/javascript; charset=utf-8', stripTypeScriptTypes(readFileSync(file, 'utf8')));
      }
      send(404, 'text/plain', 'missing');
    } catch (e) {
      send(500, 'text/plain', String(e));
    }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

// ---------- minimal CDP client ----------

async function launchChrome() {
  const profile = mkdtempSync(path.join(tmpdir(), 'mascot-chrome-'));
  const proc = spawn(
    CHROME,
    ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--force-device-scale-factor=1', 'about:blank'],
    { stdio: 'ignore' }
  );
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 200 && !existsSync(portFile); i += 1) await new Promise((r) => setTimeout(r, 50));
  if (!existsSync(portFile)) throw new Error('Chrome did not open a DevTools port');
  const [port, wsPath] = readFileSync(portFile, 'utf8').trim().split('\n');
  const ws = new WebSocket(`ws://127.0.0.1:${port}${wsPath}`);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let id = 0;
  const pending = new Map();
  const listeners = new Set();
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`${msg.error.message} ${msg.error.data ?? ''}`));
      else resolve(msg.result);
    } else for (const fn of listeners) fn(msg);
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      id += 1;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  const close = () => {
    try {
      ws.close();
    } catch {}
    proc.kill();
    setTimeout(() => rmSync(profile, { recursive: true, force: true }), 300);
  };
  return { send, listeners, close };
}

async function openPage(cdp, url, width, height) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, p) => cdp.send(m, p, sessionId);
  await s('Page.enable');
  await s('Runtime.enable');
  await s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await s('Page.navigate', { url });
  const evaluate = async (expression) => {
    const r = await s('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  for (let i = 0; i < 100; i += 1) {
    if (await evaluate('typeof window.qaReady !== "undefined"').catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 50));
  }
  const result = await evaluate('window.qaReady');
  if (result?.error) throw new Error(result.error);
  return { s, evaluate, result, targetId, close: () => cdp.send('Target.closeTarget', { targetId }) };
}

async function screenshot(page, file) {
  const { w, h } = await page.evaluate('({ w: document.body.scrollWidth, h: document.body.scrollHeight })');
  await page.s('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: SCALE, mobile: false });
  const { data } = await page.s('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
  writeFileSync(file, Buffer.from(data, 'base64'));
}

// ---------- perf gate (spec §7.5) ----------

const pct = (list, p) => {
  if (list.length === 0) return 0;
  const s = [...list].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};

async function perfRun(cdp, base, sizes, label) {
  const page = await openPage(cdp, `${base}/?mode=perf&sizes=${sizes.join(',')}`, 900, 300);
  await page.s('Emulation.setCPUThrottlingRate', { rate: 4 });
  await new Promise((r) => setTimeout(r, 1200));
  const events = [];
  const onMsg = (msg) => {
    if (msg.method === 'Tracing.dataCollected') events.push(...msg.params.value);
  };
  cdp.listeners.add(onMsg);
  const done = new Promise((resolve) => {
    const fin = (msg) => {
      if (msg.method === 'Tracing.tracingComplete') {
        cdp.listeners.delete(fin);
        resolve();
      }
    };
    cdp.listeners.add(fin);
  });
  await page.s('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline', transferMode: 'ReportEvents' });
  // Cycle states mid-run so blends, swaps and the jump are part of the sample.
  const sample = page.evaluate('(async () => { const r = window.qaSample(6000); setTimeout(() => window.qaSetStates(["happy","listening","speaking","retry","idle"]), 2000); setTimeout(() => window.qaSetStates(["listening","happy","encourage","speaking","happy"]), 4000); return r; })()');
  const r = await sample;
  await page.s('Tracing.end');
  await done;
  cdp.listeners.delete(onMsg);
  await page.s('Emulation.setCPUThrottlingRate', { rate: 1 });
  await page.close();

  const main = events.find((e) => e.name === 'thread_name' && e.args?.name === 'CrRendererMain');
  const pid = main?.pid;
  const tid = main?.tid;
  const phases = { script: ['FireAnimationFrame'], style: ['UpdateLayoutTree'], layout: ['Layout'], paint: ['PrePaint', 'Paint', 'Layerize', 'UpdateLayer', 'Commit', 'PaintImage', 'RasterTask'] };
  const totals = {};
  for (const [k, names] of Object.entries(phases)) {
    totals[k] = events.filter((e) => e.pid === pid && e.tid === tid && e.ph === 'X' && names.includes(e.name)).reduce((a, e) => a + (e.dur ?? 0), 0) / 1000 / r.seconds;
  }
  const out = {
    label,
    sizes,
    lods: page.result.lods,
    cpuThrottle: 4,
    seconds: Number(r.seconds.toFixed(2)),
    tickP95ms: Number(pct(r.ticks, 95).toFixed(3)),
    tickMeanMs: Number((r.ticks.reduce((a, b) => a + b, 0) / Math.max(1, r.ticks.length)).toFixed(3)),
    frameP95ms: Number(pct(r.gaps, 95).toFixed(2)),
    frameMeanMs: Number((r.gaps.reduce((a, b) => a + b, 0) / Math.max(1, r.gaps.length)).toFixed(2)),
    updatesPerSecond: r.rates.map((v) => Number(v.toFixed(1))),
    mainThreadMsPerSecond: Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, Number(v.toFixed(2))])),
  };
  return out;
}

// ---------- WebKit (WKWebView snapshot, macOS) ----------

const SWIFT = String.raw`
import Cocoa
import WebKit
let args = CommandLine.arguments
let url = URL(string: args[1])!
let out = args[2]
class Nav: NSObject, WKNavigationDelegate {}
let app = NSApplication.shared
let web = WKWebView(frame: NSRect(x: 0, y: 0, width: 1800, height: 1900))
let win = NSWindow(contentRect: web.frame, styleMask: [.borderless], backing: .buffered, defer: false)
win.contentView = web
web.load(URLRequest(url: url))
var finished = false
func poll() {
  web.evaluateJavaScript("window.qaResult ? JSON.stringify(window.qaResult) : ''") { value, _ in
    guard let s = value as? String, !s.isEmpty else { DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { poll() }; return }
    web.evaluateJavaScript("[document.body.scrollWidth, document.body.scrollHeight]") { dims, _ in
      let d = (dims as? [NSNumber]) ?? [1800, 1900]
      web.frame = NSRect(x: 0, y: 0, width: d[0].doubleValue, height: d[1].doubleValue)
      win.setContentSize(web.frame.size)
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) {
        let cfg = WKSnapshotConfiguration()
        web.takeSnapshot(with: cfg) { image, err in
          if let image = image, let tiff = image.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff), let png = rep.representation(using: .png, properties: [:]) {
            try? png.write(to: URL(fileURLWithPath: out))
          }
          print(s)
          finished = true
          exit(0)
        }
      }
    }
  }
}
DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { poll() }
DispatchQueue.main.asyncAfter(deadline: .now() + 60) {
  web.evaluateJavaScript("JSON.stringify({ error: 'timeout', state: document.readyState, url: location.href, text: (document.body ? document.body.innerText : '').slice(0, 200) })") { v, err in
    print((v as? String) ?? "{\"error\":\"timeout: \(String(describing: err))\"}")
    exit(2)
  }
}
app.run()
`;

async function webkitRun(base, id) {
  const script = path.join(OUT, 'webkit-snapshot.swift');
  writeFileSync(script, SWIFT);
  const png = path.join(OUT, `${id}-light-webkit.png`);
  // WKWebView stalls on http://127.0.0.1 navigations from a plain CLI process; localhost loads.
  const url = `${base.replace('127.0.0.1', 'localhost')}/?id=${id}&theme=light`;
  // Async: the page server lives in this process and must keep answering while Swift runs.
  const r = await new Promise((resolve) => {
    const child = spawn('/usr/bin/swift', [script, url, png]);
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (b) => (stdout += b));
    child.stderr.on('data', (b) => (stderr += b));
    const kill = setTimeout(() => child.kill(), 240000);
    child.on('close', (status) => {
      clearTimeout(kill);
      resolve({ status, stdout, stderr });
    });
  });
  rmSync(script, { force: true });
  const line = (r.stdout ?? '').trim().split('\n').pop() ?? '';
  try {
    return { ...JSON.parse(line), png: existsSync(png) ? png : null };
  } catch {
    return { error: `swift exit ${r.status}: ${(r.stderr ?? '').slice(-400)}` };
  }
}

// ---------- main ----------

mkdirSync(OUT, { recursive: true });
const server = await serve();
const base = `http://127.0.0.1:${server.address().port}`;
const cdp = await launchChrome();
const report = { out: OUT, strips: [], perf: [], webkit: null };
let failed = false;
try {
  for (const id of argv.includes('--sheets-only') ? [] : IDS) {
    for (const theme of THEMES) {
      const page = await openPage(cdp, `${base}/?id=${id}&theme=${theme}`, 2400, 5200);
      const file = path.join(OUT, `${id}-${theme}.png`);
      await screenshot(page, file);
      await page.close();
      const { problems, cells } = page.result;
      report.strips.push({ id, theme, cells, problems, png: file });
      console.log(`${problems.length === 0 ? '✓' : '✗'} ${id} ${theme}: ${cells} frames, ${problems.length} problems → ${file}`);
      for (const p of problems.slice(0, 12)) console.log(`    ${p}`);
      if (problems.length) failed = true;
    }
  }
  for (const sheet of (arg('sheets') ?? 'faces,poses,dance').split(',')) for (const theme of THEMES) {
    const page = await openPage(cdp, `${base}/?mode=${sheet}&ids=${IDS.join(',')}&theme=${theme}`, 3200, 2100);
    const file = path.join(OUT, `${sheet}-${theme}.png`);
    await screenshot(page, file);
    await page.close();
    console.log(`${page.result.problems.length === 0 ? '✓' : '✗'} ${sheet} ${theme}: ${page.result.problems.length} problems → ${file}`);
    for (const p of page.result.problems.slice(0, 12)) console.log(`    ${p}`);
    if (page.result.problems.length) failed = true;
  }
  if (!argv.includes('--skip-perf')) {
    const small = await perfRun(cdp, base, [68, 72, 76, 76, 92], 'gate 7.5: 5 mascots < 96 px');
    const large = await perfRun(cdp, base, [200, 200, 200, 200, 200], 'reference: 5 mascots at 200 px');
    report.perf.push(small, large);
    for (const p of [small, large]) {
      console.log(`${p.label} (LOD ${p.lods.join('')}, CPU ×4): tick p95 ${p.tickP95ms} ms (mean ${p.tickMeanMs}), frame p95 ${p.frameP95ms} ms, updates/s ${p.updatesPerSecond.join(' ')}, main thread ms/s ${JSON.stringify(p.mainThreadMsPerSecond)}`);
    }
    const gate = small.tickP95ms < 4 && small.frameP95ms <= 20 && small.updatesPerSecond.every((v) => v >= 27 && v <= 32);
    report.gate = gate;
    console.log(`${gate ? '✓' : '✗'} gate 7.5: tick p95 < 4 ms, frame p95 ≤ 20 ms, 30 Hz below 96 px`);
    if (!gate) failed = true;
  }
  if (argv.includes('--webkit')) {
    report.webkit = await webkitRun(base, 'nath');
    const ok = report.webkit && !report.webkit.error && report.webkit.problems?.length === 0;
    console.log(`${ok ? '✓' : '✗'} WebKit (WKWebView) nath light: ${report.webkit.error ?? `${report.webkit.cells} frames, ${report.webkit.problems.length} problems`} ${report.webkit.png ?? ''}`);
    for (const p of report.webkit.problems?.slice(0, 12) ?? []) console.log(`    ${p}`);
    if (!ok) failed = true;
  }
} finally {
  cdp.close();
  server.close();
  writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
}
process.exit(failed ? 1 : 0);
