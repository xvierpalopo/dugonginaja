'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { translateBatches } from '@/lib/translate/limits';
import type { TranslateResponse } from '@/lib/translate/provider';
import type { TranslateTargetLang } from '@/lib/types';

export interface TranslationsState {
  translations: string[];
  status: 'idle' | 'loading' | 'ready' | 'fallback';
  error: string | null;
}

const NOTHING_YET: TranslationsState = { translations: [], status: 'loading', error: null };

const CLIENT_CACHE_LIMIT = 500;
/** The meanings are worth a short wait when the server asks for one, not a long one. */
const LONGEST_WAIT_SEC = 60;
const clientCache = new Map<string, string>();

function cacheKey(sourceLang: string, targetLang: TranslateTargetLang, text: string): string {
  const normalized = text.replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
  return `${sourceLang}:${targetLang}:${normalized}`;
}

const INVALID_CLIENT_TRANSLATION_RE =
  /(?:PLEASE SELECT TWO DISTINCT LANGUAGES|MYMEMORY WARNING|QUERY LENGTH LIMIT)/i;

function cacheSet(key: string, value: string): void {
  if (clientCache.has(key)) clientCache.delete(key);
  else if (clientCache.size >= CLIENT_CACHE_LIMIT) {
    const first = clientCache.keys().next().value;
    if (first !== undefined) clientCache.delete(first);
  }
  clientCache.set(key, value);
}

/**
 * Fetches line-by-line translations via `/api/translate` when enabled, with client LRU caching,
 * abort safety, and quiet offline/error fallback so phonetics always stay unobstructed.
 */
export function useTranslations(
  enabled: boolean,
  lines: string[],
  sourceLang: string,
  targetLang: TranslateTargetLang
): TranslationsState {
  const isOnline = useOnlineStatus();
  const [state, setState] = useState<TranslationsState>({
    translations: [],
    status: 'idle',
    error: null,
  });
  const reqSeqRef = useRef(0);
  /** Lines the current state belongs to. */
  const shownFor = useRef('');

  // Content key prevents spurious re-fetches when parent creates new arrays with identical lines
  const contentKey = useMemo(() => lines.join('\u0001'), [lines]);

  useEffect(() => {
    const seq = ++reqSeqRef.current;
    shownFor.current = contentKey;
    if (!enabled) {
      setState({ translations: [], status: 'idle', error: null });
      return;
    }

    const currentLines = contentKey ? contentKey.split('\u0001') : [];
    if (currentLines.length === 0 || currentLines.every((l) => !l.trim())) {
      setState({ translations: [], status: 'idle', error: null });
      return;
    }

    const out = new Array<string>(currentLines.length).fill('');
    const missingIdx: number[] = [];
    const missingTexts: string[] = [];

    for (let i = 0; i < currentLines.length; i++) {
      const trimmed = currentLines[i].trim();
      if (!trimmed) continue;
      const hit = clientCache.get(cacheKey(sourceLang, targetLang, trimmed));
      if (hit !== undefined) {
        out[i] = hit;
      } else {
        missingIdx.push(i);
        missingTexts.push(trimmed);
      }
    }

    if (missingTexts.length === 0) {
      setState({ translations: out, status: 'ready', error: null });
      return;
    }

    if (!isOnline) {
      setState({
        translations: out,
        status: 'fallback',
        error: 'Sedang offline — arti belum dapat dimuat.',
      });
      return;
    }

    const controller = new AbortController();
    setState({ translations: out, status: 'loading', error: null });

    const run = async () => {
      let hadFallback = false;
      let fallbackMessage: string | null = null;
      const updated = [...out];

      let start = 0;
      for (const sliceTexts of translateBatches(missingTexts)) {
        if (controller.signal.aborted || seq !== reqSeqRef.current) return;
        const from = start;
        start += sliceTexts.length;
        const sliceIdx = missingIdx.slice(from, start);
        const ask = () =>
          fetch('/api/translate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ texts: sliceTexts, sourceLang, targetLang }),
            signal: controller.signal,
          });

        try {
          let res = await ask();
          const wait = Number(res.headers.get('Retry-After'));
          if (res.status === 429 && wait > 0 && wait <= LONGEST_WAIT_SEC) {
            await new Promise((resolve) => setTimeout(resolve, wait * 1000));
            if (controller.signal.aborted) return;
            res = await ask();
          }
          if (!res.ok) {
            hadFallback = true;
            fallbackMessage = 'Layanan arti sedang sibuk.';
            // The other lines would meet the same answer.
            if (res.status === 429) break;
            continue;
          }
          const data = (await res.json()) as TranslateResponse;
          if (data.fallback) {
            hadFallback = true;
            fallbackMessage = 'Arti belum tersedia sementara.';
          }
          if (Array.isArray(data.translations)) {
            for (let j = 0; j < sliceIdx.length; j++) {
              const val = typeof data.translations[j] === 'string' ? data.translations[j].trim() : '';
              if (val && !INVALID_CLIENT_TRANSLATION_RE.test(val)) {
                updated[sliceIdx[j]] = val;
                cacheSet(cacheKey(sourceLang, targetLang, missingTexts[from + j]), val);
              }
            }
            // The first lines need their meaning first; the rest follows while the song is playing.
            if (seq === reqSeqRef.current) setState({ translations: [...updated], status: 'loading', error: null });
          }
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') return;
          hadFallback = true;
          fallbackMessage = 'Arti belum tersedia sementara.';
        }
      }

      if (seq !== reqSeqRef.current) return;
      setState({
        translations: updated,
        status: hadFallback ? 'fallback' : 'ready',
        error: fallbackMessage,
      });
    };

    const timer = setTimeout(() => {
      void run();
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [enabled, contentKey, sourceLang, targetLang, isOnline]);

  // One render can still hold the answer for the previous song: never show it under the new lines.
  return shownFor.current === contentKey ? state : NOTHING_YET;
}
