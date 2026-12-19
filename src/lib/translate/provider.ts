import type { TranslateTargetLang } from '../types';

export type TranslateProviderId = 'google-gtx' | 'mymemory' | 'gemini';

export interface TranslateRequest {
  texts: string[];
  sourceLang?: string;
  targetLang: TranslateTargetLang;
}

export interface TranslateResponse {
  translations: string[];
  provider: TranslateProviderId | 'cache' | 'none';
  cachedCount: number;
  fallback?: boolean;
  error?: string;
}

export interface TranslationProvider {
  id: TranslateProviderId;
  isAvailable(): boolean;
  translateBatch(req: TranslateRequest): Promise<string[]>;
}

const DEFAULT_TIMEOUT_MS = 3500;
const LRU_MAX_ENTRIES = 500;
const GTX_BATCH_MAX_LINES = 16;
const GTX_BATCH_MAX_CHARS = 1800;

export function normalizeTranslateSourceLang(raw?: string): string {
  const lower = (raw ?? 'auto').trim().toLowerCase();
  if (!lower || lower === 'auto') return 'auto';
  if (lower.startsWith('en')) return 'en';
  if (lower.startsWith('fr')) return 'fr';
  if (lower.startsWith('zh')) return 'zh-CN';
  if (lower.startsWith('ja')) return 'ja';
  if (lower.startsWith('ko')) return 'ko';
  if (lower.startsWith('th')) return 'th';
  if (lower.startsWith('tl') || lower.startsWith('fil')) return 'tl';
  if (lower.startsWith('id')) return 'id';
  if (lower.startsWith('es')) return 'es';
  if (lower.startsWith('de')) return 'de';
  if (lower.startsWith('it')) return 'it';
  return 'auto';
}

export class LruCache<V> {
  private readonly maxEntries: number;
  private readonly map = new Map<string, V>();

  constructor(maxEntries = LRU_MAX_ENTRIES) {
    this.maxEntries = maxEntries;
  }

  get(key: string): V | undefined {
    const val = this.map.get(key);
    if (val === undefined) return undefined;
    // Refresh recency
    this.map.delete(key);
    this.map.set(key, val);
    return val;
  }

  set(key: string, value: V): void {
    if (this.map.has(key)) {
      this.map.delete(key);
    } else if (this.map.size >= this.maxEntries) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) {
        this.map.delete(oldestKey);
      }
    }
    this.map.set(key, value);
  }

  get size(): number {
    return this.map.size;
  }
}

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  fetchImpl: typeof fetch = fetch
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export function extractGoogleGtxText(payload: unknown): string {
  if (!Array.isArray(payload) || !Array.isArray(payload[0])) {
    throw new Error('Format respons Google Translate tidak valid.');
  }
  return payload[0]
    .map((segment) => (Array.isArray(segment) && typeof segment[0] === 'string' ? segment[0] : ''))
    .join('');
}

export function createGoogleGtxProvider(
  fetchImpl: typeof fetch = fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS
): TranslationProvider {
  const translateOne = async (
    text: string,
    sl: string,
    tl: TranslateTargetLang
  ): Promise<string> => {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
      sl
    )}&tl=${encodeURIComponent(tl)}&dt=t&q=${encodeURIComponent(text)}`;
    const json = await fetchJsonWithTimeout(url, timeoutMs, fetchImpl);
    return extractGoogleGtxText(json).trim();
  };

  return {
    id: 'google-gtx',
    isAvailable: () => true,
    async translateBatch(req: TranslateRequest): Promise<string[]> {
      const sl = normalizeTranslateSourceLang(req.sourceLang);
      const out: string[] = [];

      // Group lines into bounded newline-joined batches to stay fast and respect URL limits
      let cursor = 0;
      while (cursor < req.texts.length) {
        const chunk: string[] = [];
        let chars = 0;
        while (cursor < req.texts.length && chunk.length < GTX_BATCH_MAX_LINES) {
          const line = req.texts[cursor];
          if (chunk.length > 0 && chars + line.length + 1 > GTX_BATCH_MAX_CHARS) break;
          chunk.push(line);
          chars += line.length + 1;
          cursor += 1;
        }

        if (chunk.length === 1) {
          out.push(await translateOne(chunk[0], sl, req.targetLang));
          continue;
        }

        const joined = chunk.join('\n');
        const combined = await translateOne(joined, sl, req.targetLang);
        const split = combined.split(/\r?\n/);
        if (split.length === chunk.length) {
          out.push(...split.map((s) => s.trim()));
        } else {
          // If upstream merged/split a newline, retry individual lines sequentially inside the batch
          for (const line of chunk) {
            out.push(await translateOne(line, sl, req.targetLang));
          }
        }
      }

      return out;
    },
  };
}

export function createMyMemoryProvider(
  fetchImpl: typeof fetch = fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS
): TranslationProvider {
  const translateOne = async (
    text: string,
    sl: string,
    tl: TranslateTargetLang
  ): Promise<string> => {
    const trimmed = text.trim();
    if (!trimmed) return '';
    if (trimmed.length > 480) {
      throw new Error('Teks melebihi batas MyMemory.');
    }
    const pairSource = sl === 'auto' ? 'Autodetect' : sl;
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      trimmed
    )}&langpair=${encodeURIComponent(`${pairSource}|${tl}`)}`;
    const json = (await fetchJsonWithTimeout(url, timeoutMs, fetchImpl)) as {
      responseData?: { translatedText?: string };
      responseStatus?: number;
    };
    const translated = json?.responseData?.translatedText;
    if (typeof translated !== 'string' || !translated.trim()) {
      throw new Error('Respons MyMemory kosong.');
    }
    if (json.responseStatus && json.responseStatus >= 400) {
      throw new Error(`MyMemory status ${json.responseStatus}`);
    }
    return translated.trim();
  };

  return {
    id: 'mymemory',
    isAvailable: () => true,
    async translateBatch(req: TranslateRequest): Promise<string[]> {
      const sl = normalizeTranslateSourceLang(req.sourceLang);
      const out: string[] = new Array<string>(req.texts.length);
      const concurrency = 4;

      for (let i = 0; i < req.texts.length; i += concurrency) {
        const slice = req.texts.slice(i, i + concurrency);
        const batch = await Promise.all(
          slice.map((line) => translateOne(line, sl, req.targetLang))
        );
        for (let j = 0; j < batch.length; j++) {
          out[i + j] = batch[j];
        }
      }
      return out;
    },
  };
}

/**
 * Reserved adapter slot for contextual lyric translation via Gemini API (`GEMINI_API_KEY`).
 * Intentionally inactive in Wave 2; future wave will plug the live call here without
 * altering API route signatures or UI components.
 */
export function createGeminiProvider(apiKey: string | undefined): TranslationProvider {
  const hasKey = Boolean(apiKey && apiKey.trim().length > 0);
  return {
    id: 'gemini',
    isAvailable: () => false && hasKey,
    async translateBatch(): Promise<string[]> {
      throw new Error('Adapter Gemini API diparkir untuk gelombang berikutnya.');
    },
  };
}

export interface TranslationServiceOptions {
  providers?: TranslationProvider[];
  cache?: LruCache<string>;
}

export function createTranslationService(options: TranslationServiceOptions = {}) {
  const cache = options.cache ?? new LruCache<string>(LRU_MAX_ENTRIES);
  const providers: TranslationProvider[] =
    options.providers ?? [
      createGeminiProvider(undefined),
      createGoogleGtxProvider(),
      createMyMemoryProvider(),
    ];

  return {
    cache,
    async translate(req: TranslateRequest): Promise<TranslateResponse> {
      const sl = normalizeTranslateSourceLang(req.sourceLang);
      const tl = req.targetLang;
      const results = new Array<string>(req.texts.length).fill('');
      const missingIndices: number[] = [];
      const missingTexts: string[] = [];
      let cachedCount = 0;

      for (let i = 0; i < req.texts.length; i++) {
        const raw = req.texts[i] ?? '';
        const trimmed = raw.trim();
        if (!trimmed) {
          results[i] = '';
          cachedCount += 1;
          continue;
        }
        const key = `${sl}:${tl}:${trimmed}`;
        const hit = cache.get(key);
        if (hit !== undefined) {
          results[i] = hit;
          cachedCount += 1;
        } else {
          missingIndices.push(i);
          missingTexts.push(trimmed);
        }
      }

      if (missingTexts.length === 0) {
        return {
          translations: results,
          provider: 'cache',
          cachedCount,
        };
      }

      let lastErr = '';
      for (const provider of providers) {
        if (!provider.isAvailable()) continue;
        try {
          const translated = await provider.translateBatch({
            texts: missingTexts,
            sourceLang: sl,
            targetLang: tl,
          });
          if (translated.length !== missingTexts.length) {
            throw new Error(`Jumlah hasil ${provider.id} tidak cocok.`);
          }
          for (let j = 0; j < missingIndices.length; j++) {
            const val = translated[j] ?? '';
            results[missingIndices[j]] = val;
            if (val) {
              cache.set(`${sl}:${tl}:${missingTexts[j]}`, val);
            }
          }
          return {
            translations: results,
            provider: provider.id,
            cachedCount,
          };
        } catch (err) {
          lastErr = err instanceof Error ? err.message : String(err);
        }
      }

      return {
        translations: results,
        provider: 'none',
        cachedCount,
        fallback: true,
        error: lastErr || 'Layanan terjemahan sedang tidak tersedia.',
      };
    },
  };
}

const defaultService = createTranslationService();

export function translateWithDefaultService(req: TranslateRequest): Promise<TranslateResponse> {
  return defaultService.translate(req);
}
