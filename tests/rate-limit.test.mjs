// The key behind /api/translate stays safe when many people open the demo at once.
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { SlidingWindowLimiter, visitorOf } from '../apps/dugonginaja/src/lib/server/rate-limit.ts';
import { MAX_LINES, MAX_LINE_CHARS, MAX_TOTAL_CHARS, translateBatches } from '../apps/dugonginaja/src/lib/translate/limits.ts';

// No key and no network: the free services answer from here.
delete process.env.GEMINI_API_KEY;
const realFetch = globalThis.fetch;
let upstream = 0;
globalThis.fetch = async () => {
  upstream += 1;
  throw new Error('offline');
};
after(() => (globalThis.fetch = realFetch));
beforeEach(() => (upstream = 0));

const { POST } = await import('../apps/dugonginaja/src/app/api/translate/route.ts');
const ask = (body, ip = '203.0.113.1', headers = {}) =>
  POST(new Request('http://localhost/api/translate', { method: 'POST', headers: { 'x-forwarded-for': ip, ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }));

test('a window that slides: room comes back one request at a time, not all at once', () => {
  let now = 0;
  const limiter = new SlidingWindowLimiter([{ max: 3, windowMs: 60_000 }], 10, () => now);
  for (const at of [0, 10_000, 20_000]) {
    now = at;
    assert.equal(limiter.take('a'), 0);
  }
  now = 30_000;
  assert.equal(limiter.take('a'), 30, 'the first request leaves the window after 30 more seconds');
  assert.equal(limiter.take('b'), 0, 'somebody else is not held up');
  now = 60_001;
  assert.equal(limiter.take('a'), 0);
  assert.equal(limiter.take('a'), 10, 'only one place was free');
});

test('the strictest rule decides, refused requests are not counted, and a refund gives the place back', () => {
  let now = 0;
  const limiter = new SlidingWindowLimiter([{ max: 2, windowMs: 1000 }, { max: 3, windowMs: 10_000 }], 10, () => now);
  assert.deepEqual([limiter.take('a'), limiter.take('a'), limiter.take('a'), limiter.take('a')], [0, 0, 1, 1]);
  now = 1001;
  assert.equal(limiter.take('a'), 0);
  assert.equal(limiter.take('a'), 9, 'the long window is full now');
  limiter.refund('a');
  assert.equal(limiter.take('a'), 0);
  limiter.refund('nobody');
});

test('memory stays small: the visitor that was quiet the longest is forgotten', () => {
  const limiter = new SlidingWindowLimiter([{ max: 1, windowMs: 60_000 }], 2, () => 0);
  assert.deepEqual(['a', 'b', 'a', 'c'].map((key) => limiter.take(key)), [0, 0, 60, 0]);
  assert.equal(limiter.take('a'), 60, 'a came back in between, so b had to go');
  assert.equal(limiter.take('b'), 0);
});

test('visitors: the first address counts, and IPv6 counts per network', () => {
  const of = (headers) => visitorOf(new Headers(headers));
  assert.equal(of({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' }), '203.0.113.7');
  assert.equal(of({ 'x-real-ip': '203.0.113.8' }), '203.0.113.8');
  assert.equal(of({ 'x-forwarded-for': '2001:db8:1:2:aaaa:bbbb:cccc:dddd' }), of({ 'x-forwarded-for': '2001:db8:1:2:1:2:3:4' }));
  assert.equal(of({}), 'local');
});

test('the page packs its requests the way the server accepts them, and loses no line', () => {
  const lines = [...Array(95).fill('baris pendek'), 'x'.repeat(MAX_LINE_CHARS + 50), ...Array(6).fill('y'.repeat(3000))];
  const batches = translateBatches(lines);
  assert.equal(batches.flat().length, lines.length);
  for (const batch of batches) {
    assert.ok(batch.length <= MAX_LINES);
    assert.ok(batch.join('').length <= MAX_TOTAL_CHARS);
  }
  assert.deepEqual(translateBatches([]), []);
});

test('the route: too many lines, too much text and broken bodies never reach a translator', async () => {
  const full = 'z'.repeat(MAX_LINE_CHARS);
  assert.equal((await ask('{')).status, 400);
  assert.equal((await ask('null')).status, 400);
  assert.equal((await ask({ texts: 'satu' })).status, 400);
  assert.equal((await ask({ texts: Array(MAX_LINES + 1).fill('a') })).status, 400);
  assert.equal((await ask({ texts: [full, full, full, 'z'] })).status, 413);
  assert.equal((await ask('x'.repeat(100_001))).status, 413);
  assert.equal((await ask({ texts: ['a'] }, '203.0.113.2', { 'content-length': '9000000' })).status, 413);
  assert.equal(upstream, 0);
});

test('the route: the 31st new song text in a minute waits, other visitors and known lines do not', async () => {
  const ip = '203.0.113.30';
  // Indonesian to Indonesian needs no translator, so it is free.
  for (let i = 0; i < 40; i += 1) assert.equal((await ask({ texts: ['aku rindu kamu'], sourceLang: 'id', targetLang: 'id' }, ip)).status, 200);
  const answers = [];
  for (let i = 0; i < 31; i += 1) answers.push(await ask({ texts: [`I miss you ${i}`], sourceLang: 'en-us' }, ip));
  assert.deepEqual(answers.map(({ status }) => status), [...Array(30).fill(200), 429]);
  const wait = Number(answers[30].headers.get('Retry-After'));
  assert.ok(wait > 0 && wait <= 60, String(wait));
  assert.equal((await ask({ texts: ['I miss you'], sourceLang: 'en-us' }, '203.0.113.31')).status, 200);
});
