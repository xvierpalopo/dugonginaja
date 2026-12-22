import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { beforeEach, test } from 'node:test';
import { readSource, sourceFiles, visibleStrings } from './helpers.mjs';

process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID = 'test-client';
const PROD = 'https://dugonginaja.vercel.app';

function storage() {
  const map = new Map();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    dump: () => JSON.stringify([...map]),
  };
}

const visits = [];
function openPage(href) {
  const url = new URL(href);
  globalThis.window = Object.assign(new EventTarget(), {
    localStorage: storage(),
    sessionStorage: storage(),
    history: { state: null, replaceState() {} },
    location: { href, origin: url.origin, hostname: url.hostname, assign: (to) => visits.push(to) },
  });
}

const requests = [];
let answer;
globalThis.fetch = async (url, init = {}) => {
  requests.push({ url: String(url), body: new URLSearchParams(init.body ?? '') });
  return answer(String(url));
};
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const goodSpotify = (url) =>
  url.includes('/api/token')
    ? json({ access_token: 'access-1', refresh_token: 'refresh-1', expires_in: 3600 })
    : json({ id: 'u1', display_name: 'Sari', product: 'premium', images: [] });

const auth = await import('../apps/dugonginaja/src/lib/spotify-auth.ts');

beforeEach(() => {
  visits.length = 0;
  requests.length = 0;
  answer = goodSpotify;
  openPage(`${PROD}/karaoke`);
});

async function login() {
  await auth.startSpotifyLogin();
  const asked = new URL(visits.at(-1)).searchParams;
  return { asked, profile: await auth.completeSpotifyCallback('the-code', asked.get('state')) };
}

test('login sends PKCE (S256), a state, and this site as return address', async () => {
  const { asked, profile } = await login();
  assert.equal(asked.get('redirect_uri'), `${PROD}/auth/spotify/callback`);
  assert.equal(asked.get('code_challenge_method'), 'S256');
  assert.equal(asked.get('response_type'), 'code');
  assert.ok(asked.get('state').length >= 24);

  const { body } = requests.find((r) => r.url.includes('/api/token'));
  assert.equal(createHash('sha256').update(body.get('code_verifier')).digest('base64url'), asked.get('code_challenge'));
  assert.equal(body.get('redirect_uri'), asked.get('redirect_uri'));
  assert.equal(body.has('client_secret'), false);
  assert.equal(profile.displayName, 'Sari');
  assert.equal(await auth.getValidSpotifyToken(), 'access-1');
});

test('a wrong, missing or reused state never reaches Spotify', async () => {
  await auth.startSpotifyLogin();
  const state = new URL(visits[0]).searchParams.get('state');
  for (const bad of ['forged', '', null]) {
    await assert.rejects(auth.completeSpotifyCallback('code', bad), { code: 'invalid-state' });
  }
  assert.equal(requests.length, 0);
  await auth.completeSpotifyCallback('code', state);
  const sent = requests.length;
  await assert.rejects(auth.completeSpotifyCallback('code', state), { code: 'invalid-state' });
  assert.equal(requests.length, sent);
});

test('localhost moves to 127.0.0.1, because Spotify refuses the name localhost', async () => {
  openPage('http://localhost:3000/karaoke');
  await auth.startSpotifyLogin();
  assert.equal(new URL(visits[0]).origin, 'http://127.0.0.1:3000');
  openPage('http://127.0.0.1:3000/karaoke');
  await auth.startSpotifyLogin();
  assert.equal(new URL(visits[1]).searchParams.get('redirect_uri'), 'http://127.0.0.1:3000/auth/spotify/callback');
});

test('an old token is renewed once, even when many parts ask at the same time', async () => {
  await login();
  requests.length = 0;
  answer = () => json({ access_token: 'access-2', expires_in: 3600 });
  const tokens = await Promise.all([1, 2, 3].map(() => auth.getValidSpotifyToken(true)));
  assert.deepEqual(tokens, ['access-2', 'access-2', 'access-2']);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].body.get('refresh_token'), 'refresh-1');
});

test('losing the connection keeps the login; a revoked login ends it', async () => {
  await login();
  answer = () => {
    throw new TypeError('fetch failed');
  };
  assert.equal(await auth.getValidSpotifyToken(true), null);
  assert.equal(auth.hasStoredSpotifySession(), true);
  answer = () => json({ error: 'server_error' }, 503);
  assert.equal(await auth.getValidSpotifyToken(true), null);
  assert.equal(auth.hasStoredSpotifySession(), true);
  answer = () => json({ error: 'invalid_grant' }, 400);
  assert.equal(await auth.getValidSpotifyToken(true), null);
  assert.equal(auth.hasStoredSpotifySession(), false);
});

test('logout leaves nothing behind', async () => {
  await login();
  auth.disconnectSpotify();
  assert.equal(auth.hasStoredSpotifySession(), false);
  assert.equal(auth.getStoredSpotifyProfile(), null);
  assert.doesNotMatch(window.localStorage.dump() + window.sessionStorage.dump(), /access-|refresh-|verifier|Sari/);
});

test('an account that is not on the allowed list is not kept, and the message is in Indonesian', async () => {
  answer = (url) =>
    url.includes('/api/token')
      ? goodSpotify(url)
      : new Response('User not registered in the Developer Dashboard', { status: 403 });
  await auth.startSpotifyLogin();
  const state = new URL(visits[0]).searchParams.get('state');
  await assert.rejects(auth.completeSpotifyCallback('code', state), (err) => {
    assert.equal(err.code, 'dev-mode-forbidden');
    assert.doesNotMatch(err.message, /registered|Dashboard/);
    return true;
  });
  assert.equal(auth.hasStoredSpotifySession(), false);
});

test('no pretend login: only Spotify is offered, and the lesson app offers none', () => {
  const LOGIN = /\b(login|log in|sign in|masuk dengan|masuk ke|daftar akun|buat akun|hubungkan akun|kata sandi|password)\b/i;
  const inApp = (dir) =>
    sourceFiles(dir).flatMap((file) =>
      visibleStrings(file)
        .filter(({ text }) => LOGIN.test(text))
        .map(({ text, line }) => `${file}:${line} ${text}`)
    );
  assert.deepEqual(inApp('apps/english-app/src'), []);
  assert.deepEqual(inApp('apps/dugonginaja/src').filter((hit) => !/spotify/i.test(hit)), []);
});
