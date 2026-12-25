import { SlidingWindowLimiter, visitorOf } from '@/lib/server/rate-limit';
import { MAX_LINES, MAX_LINE_CHARS, MAX_TOTAL_CHARS } from '@/lib/translate/limits';
import {
  DEFAULT_GEMINI_MODEL,
  LruCache,
  createGeminiProvider,
  createGoogleGtxProvider,
  createMyMemoryProvider,
  createTranslationService,
  normalizeTranslateSourceLang,
  type TranslateResponse,
} from '@/lib/translate/provider';
import type { TranslateTargetLang } from '@/lib/types';

/** Room for letters written as \uXXXX; anything longer is not a song. */
const MAX_BODY_CHARS = 100_000;
/** A song takes two or three requests. Songs that are already translated do not count. */
const limiter = new SlidingWindowLimiter([
  { max: 30, windowMs: 60_000 },
  { max: 300, windowMs: 3_600_000 },
]);
const SERVER_CACHE_MAX_ENTRIES = 500;

const serverCache = new LruCache<string>(SERVER_CACHE_MAX_ENTRIES);
let cachedServiceKey = '';
let cachedService: ReturnType<typeof createTranslationService> | null = null;

function getServerTranslationService(apiKey: string, model: string) {
  const key = `${apiKey}\0${model}`;
  if (!cachedService || cachedServiceKey !== key) {
    cachedServiceKey = key;
    cachedService = createTranslationService({
      cache: serverCache,
      providers: [
        createGeminiProvider(apiKey || undefined, { model }),
        createGoogleGtxProvider(),
        createMyMemoryProvider(),
      ],
    });
  }
  return cachedService;
}

export async function POST(request: Request) {
  const tooLong = () => Response.json({ error: 'Teksnya terlalu panjang untuk sekali kirim.' }, { status: 413 });
  if (Number(request.headers.get('content-length')) > MAX_BODY_CHARS * 3) return tooLong();
  let body: unknown;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY_CHARS) return tooLong();
    body = JSON.parse(raw);
  } catch {
    return Response.json(
      { error: 'Permintaan tidak bisa dibaca.' },
      { status: 400 }
    );
  }

  const record = body as {
    texts?: unknown;
    sourceLang?: unknown;
    targetLang?: unknown;
  };

  if (!Array.isArray(record?.texts)) {
    return Response.json(
      { error: 'Lirik yang dikirim kosong atau rusak.' },
      { status: 400 }
    );
  }

  if (record.texts.length > MAX_LINES) {
    return Response.json(
      { error: `Maksimal ${MAX_LINES} baris per permintaan.` },
      { status: 400 }
    );
  }

  const texts = record.texts.map((item) =>
    typeof item === 'string' ? item.slice(0, MAX_LINE_CHARS) : ''
  );
  if (texts.reduce((sum, text) => sum + text.length, 0) > MAX_TOTAL_CHARS) return tooLong();
  const rawTarget = typeof record.targetLang === 'string' ? record.targetLang.toLowerCase() : 'id';
  const targetLang: TranslateTargetLang = rawTarget === 'en' ? 'en' : 'id';
  const sourceLang = normalizeTranslateSourceLang(
    typeof record.sourceLang === 'string' ? record.sourceLang : 'auto'
  );

  if (texts.every((t) => !t.trim())) {
    const empty: TranslateResponse = {
      translations: texts.map(() => ''),
      provider: 'cache',
      cachedCount: texts.length,
    };
    return Response.json(empty, { status: 200 });
  }

  const visitor = visitorOf(request.headers);
  const wait = limiter.take(visitor);
  if (wait > 0) {
    return Response.json(
      { error: 'Permintaan arti sedang ramai. Coba sebentar lagi.' },
      { status: 429, headers: { 'Retry-After': String(wait) } }
    );
  }

  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  const model = (process.env.GEMINI_TRANSLATE_MODEL ?? '').trim() || DEFAULT_GEMINI_MODEL;
  const service = getServerTranslationService(apiKey, model);

  const result = await service.translate({
    texts,
    sourceLang,
    targetLang,
  });

  if (result.provider === 'cache') limiter.refund(visitor);

  if (apiKey && result.error && result.error.includes(apiKey)) {
    result.error = result.error.split(apiKey).join('[REDACTED]');
  }

  // Always return 200 with `fallback: true` on upstream outage so UI degrades softly without console error spam
  return Response.json(result, { status: 200 });
}
