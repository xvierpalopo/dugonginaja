import { NextResponse } from 'next/server';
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

const MAX_LINES = 80;
const MAX_LINE_CHARS = 4000;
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
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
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
    return NextResponse.json(
      { error: 'Lirik yang dikirim kosong atau rusak.' },
      { status: 400 }
    );
  }

  if (record.texts.length > MAX_LINES) {
    return NextResponse.json(
      { error: `Maksimal ${MAX_LINES} baris per permintaan.` },
      { status: 400 }
    );
  }

  const texts = record.texts.map((item) =>
    typeof item === 'string' ? item.slice(0, MAX_LINE_CHARS) : ''
  );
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
    return NextResponse.json(empty, { status: 200 });
  }

  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  const model = (process.env.GEMINI_TRANSLATE_MODEL ?? '').trim() || DEFAULT_GEMINI_MODEL;
  const service = getServerTranslationService(apiKey, model);

  const result = await service.translate({
    texts,
    sourceLang,
    targetLang,
  });

  if (apiKey && result.error && result.error.includes(apiKey)) {
    result.error = result.error.split(apiKey).join('[REDACTED]');
  }

  // Always return 200 with `fallback: true` on upstream outage so UI degrades softly without console error spam
  return NextResponse.json(result, { status: 200 });
}
