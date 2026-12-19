import { NextResponse } from 'next/server';
import {
  normalizeTranslateSourceLang,
  translateWithDefaultService,
  type TranslateResponse,
} from '@/lib/translate/provider';
import type { TranslateTargetLang } from '@/lib/types';

const MAX_LINES = 80;
const MAX_LINE_CHARS = 4000;

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Payload JSON tidak valid.' },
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
      { error: 'Field texts wajib berupa array string.' },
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

  const result = await translateWithDefaultService({
    texts,
    sourceLang,
    targetLang,
  });

  // Always return 200 with `fallback: true` on upstream outage so UI degrades softly without console error spam
  return NextResponse.json(result, { status: 200 });
}
