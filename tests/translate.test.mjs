import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  LruCache,
  createGeminiProvider,
  createGoogleGtxProvider,
  createMyMemoryProvider,
  createTranslationService,
  detectLineTranslateSourceLang,
  normalizeLineForTranslate,
  normalizeTranslateSourceLang,
} from '../apps/dugonginaja/src/lib/translate/provider.ts';

test('normalizeTranslateSourceLang covers all 16 supported languages', () => {
  const expected = {
    auto: 'auto',
    'en-us': 'en',
    'en-gb': 'en',
    'fr-fr': 'fr',
    fr: 'fr',
    es: 'es',
    de: 'de',
    it: 'it',
    id: 'id',
    ko: 'ko',
    ja: 'ja',
    zh: 'zh-CN',
    'zh-cn': 'zh-CN',
    th: 'th',
    tl: 'tl',
    fil: 'tl',
    ar: 'ar',
    ru: 'ru',
    pt: 'pt',
    'pt-br': 'pt',
    nl: 'nl',
    vi: 'vi',
  };
  for (const [input, want] of Object.entries(expected)) {
    assert.equal(normalizeTranslateSourceLang(input), want, input);
  }
});

test('detectLineTranslateSourceLang detects all 16 languages and overrides stale sourceLang', () => {
  assert.equal(detectLineTranslateSourceLang('mon amour', 'auto'), 'fr');
  assert.equal(detectLineTranslateSourceLang('Mon Amour', 'auto'), 'fr');
  assert.equal(detectLineTranslateSourceLang('MON AMOUR', 'auto'), 'fr');
  assert.equal(detectLineTranslateSourceLang('Oh mon amour', 'auto'), 'fr');
  // Stale selectedLang from previous demo (ja, en, id) must not poison French "mon amour"
  assert.equal(detectLineTranslateSourceLang('mon amour', 'ja'), 'fr');
  assert.equal(detectLineTranslateSourceLang('mon amour', 'en'), 'fr');
  assert.equal(detectLineTranslateSourceLang('mon amour', 'id'), 'fr');

  assert.equal(detectLineTranslateSourceLang('Sin ti', 'auto'), 'es');
  assert.equal(detectLineTranslateSourceLang('guten tag', 'auto'), 'de');
  assert.equal(detectLineTranslateSourceLang('Ti amo', 'auto'), 'it');
  assert.equal(detectLineTranslateSourceLang('好きだよ', 'auto'), 'ja');
  assert.equal(detectLineTranslateSourceLang('사랑해', 'auto'), 'ko');
  assert.equal(detectLineTranslateSourceLang('我爱你', 'auto'), 'zh-CN');
  assert.equal(detectLineTranslateSourceLang('ฉันรักเธอ', 'auto'), 'th');
  assert.equal(detectLineTranslateSourceLang('Mahal kita', 'auto'), 'tl');
  assert.equal(detectLineTranslateSourceLang('أحبك', 'auto'), 'ar');
  assert.equal(detectLineTranslateSourceLang('Я тебя люблю', 'auto'), 'ru');
  assert.equal(detectLineTranslateSourceLang('Eu te amo', 'auto'), 'pt');
  assert.equal(detectLineTranslateSourceLang('Ik hou van jou', 'auto'), 'nl');
  assert.equal(detectLineTranslateSourceLang('Anh yêu em', 'auto'), 'vi');
  assert.equal(detectLineTranslateSourceLang('Aku rindu kamu', 'auto'), 'id');
  assert.equal(detectLineTranslateSourceLang('Stay with me', 'auto'), 'en');
});

test('normalizeLineForTranslate normalizes ALL-CAPS, quotes, musical notes, and vocative interjections', () => {
  assert.equal(normalizeLineForTranslate('MON AMOUR', 'fr'), 'mon amour');
  assert.equal(normalizeLineForTranslate('♪ Je t’aime ♫', 'fr'), "Je t'aime");
  assert.equal(normalizeLineForTranslate('Oh mon amour', 'fr'), 'Oh, mon amour');
  assert.equal(normalizeLineForTranslate('Oh, mon amour', 'fr'), 'Oh, mon amour');
});

test('mixed-language batch routes each language with its own explicit sl to Google GTX', async () => {
  const seenCalls = [];
  const gtx = createGoogleGtxProvider(async (url) => {
    const u = new URL(String(url));
    const sl = u.searchParams.get('sl');
    const q = u.searchParams.get('q') ?? '';
    seenCalls.push({ sl, q });
    const lines = q.split('\n').map((line) => {
      if (line.toLowerCase() === 'mon amour') {
        return sl === 'fr' ? 'Cintaku' : 'mon asmara';
      }
      if (line === 'Hello darkness') return 'Halo kegelapan';
      if (line === 'Good night') return 'Selamat malam';
      if (line === '사랑해') return 'Aku mencintaimu';
      if (line === "Don't let go") return 'Jangan lepaskan';
      return `${sl}:${line}`;
    });
    return {
      ok: true,
      status: 200,
      async json() {
        return [[...lines.map((t, i) => [i < lines.length - 1 ? `${t}\n` : t, ''])], null, sl];
      },
    };
  });

  const svc = createTranslationService({
    cache: new LruCache(100),
    providers: [gtx],
  });

  const res = await svc.translate({
    texts: ['Hello darkness', 'mon amour', 'Good night'],
    sourceLang: 'auto',
    targetLang: 'id',
  });
  assert.deepEqual(res.translations, ['Halo kegelapan', 'Cintaku', 'Selamat malam']);
  assert.ok(seenCalls.some((c) => c.sl === 'fr' && c.q.toLowerCase() === 'mon amour'));
  assert.ok(seenCalls.some((c) => c.sl === 'en' && c.q.includes('Hello darkness')));

  // Korean + French + English mix
  const res2 = await svc.translate({
    texts: ['사랑해', 'MON AMOUR', "Don't let go"],
    sourceLang: 'auto',
    targetLang: 'id',
  });
  assert.deepEqual(res2.translations, ['Aku mencintaimu', 'Cintaku', 'Jangan lepaskan']);
});

test('same-language lines pass through without calling upstream providers', async () => {
  let calls = 0;
  const gtx = createGoogleGtxProvider(async (url) => {
    calls += 1;
    const u = new URL(String(url));
    const sl = u.searchParams.get('sl');
    const q = u.searchParams.get('q') ?? '';
    return {
      ok: true,
      status: 200,
      async json() {
        return [[[sl === 'fr' && q.toLowerCase() === 'mon amour' ? 'Cintaku' : q, q]], null, sl];
      },
    };
  });
  const svc = createTranslationService({ cache: new LruCache(100), providers: [gtx] });
  const res = await svc.translate({
    texts: ['Aku rindu kamu', 'mon amour'],
    sourceLang: 'auto',
    targetLang: 'id',
  });
  assert.deepEqual(res.translations, ['Aku rindu kamu', 'Cintaku']);
  assert.equal(calls, 1, 'Indonesian line should pass through without hitting upstream');
});

test('MyMemory rejects error strings, crowd punctuation junk, and never sends Autodetect when lang is known', async () => {
  const urls = [];
  const mm = createMyMemoryProvider(async (url) => {
    urls.push(String(url));
    const u = new URL(String(url));
    const q = u.searchParams.get('q') ?? '';
    if (q === 'bad-error') {
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            responseStatus: 200,
            responseData: { translatedText: 'PLEASE SELECT TWO DISTINCT LANGUAGES' },
          };
        },
      };
    }
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          responseStatus: 200,
          responseData: { translatedText: 'Cintaku..,..' },
          matches: [
            { segment: 'mon amour...', translation: 'Sophia, cintaku!', quality: 0, 'created-by': 'user' },
            { segment: 'mon amour', translation: 'Cintaku', quality: 74, 'created-by': 'MT!' },
          ],
        };
      },
    };
  });

  const clean = await mm.translateBatch({ texts: ['Mon amour'], sourceLang: 'fr', targetLang: 'id' });
  assert.equal(clean[0], 'Cintaku');
  assert.ok(urls[0].includes('langpair=fr%7Cid'));

  await assert.rejects(
    () => mm.translateBatch({ texts: ['bad-error'], sourceLang: 'en', targetLang: 'id' }),
    /MyMemory/
  );
});

test('non-Gemini short-phrase disambiguation fixes known upstream MT failures while keeping Gemini contextual', async () => {
  // Without Gemini, known pro-drop / broken-pivot phrases resolve accurately even if GTX mangles them
  const brokenGtx = createGoogleGtxProvider(async (url) => {
    const u = new URL(String(url));
    const q = u.searchParams.get('q') ?? '';
    const map = {
      'guten tag': 'Selamat tinggal',
      '好きだよ': 'Saya menyukainya',
      '괜찮아': 'apakah kamu baik-baik saja',
    };
    return {
      ok: true,
      status: 200,
      async json() {
        return [[[map[q] ?? q, q]], null, u.searchParams.get('sl')];
      },
    };
  });
  const freeSvc = createTranslationService({ cache: new LruCache(100), providers: [brokenGtx] });
  const rDe = await freeSvc.translate({ texts: ['guten tag'], sourceLang: 'auto', targetLang: 'id' });
  assert.doesNotMatch(rDe.translations[0], /selamat tinggal/i);
  assert.match(rDe.translations[0], /selamat siang|halo/i);

  const rJa = await freeSvc.translate({ texts: ['好きだよ'], sourceLang: 'auto', targetLang: 'id' });
  assert.doesNotMatch(rJa.translations[0], /menyukainya/i);
  assert.match(rJa.translations[0], /suka kamu|menyukaimu/i);

  const rKo = await freeSvc.translate({ texts: ['괜찮아'], sourceLang: 'auto', targetLang: 'id' });
  assert.doesNotMatch(rKo.translations[0], /apakah kamu/i);
  assert.match(rKo.translations[0], /tidak apa|baik-baik saja/i);

  // With Gemini active, full batch is still sent to Gemini contextually
  let geminiBatchLen = 0;
  const gemini = createGeminiProvider('TEST_KEY', {
    fetchImpl: async (_url, init) => {
      const parsed = JSON.parse(init.body);
      const items = JSON.parse(parsed.contents[0].parts[0].text);
      geminiBatchLen = items.length;
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify(
                        items.map((it) => ({ index: it.index, text: `GEM:${it.text}` }))
                      ),
                    },
                  ],
                },
              },
            ],
          };
        },
      };
    },
  });
  const gemSvc = createTranslationService({ cache: new LruCache(100), providers: [gemini, brokenGtx] });
  const gemRes = await gemSvc.translate({
    texts: ['Hello darkness', 'mon amour', '好きだよ'],
    sourceLang: 'auto',
    targetLang: 'id',
  });
  assert.equal(gemRes.provider, 'gemini');
  assert.equal(geminiBatchLen, 3);
  assert.deepEqual(gemRes.translations, ['GEM:Hello darkness', 'GEM:mon amour', 'GEM:好きだよ']);
});
