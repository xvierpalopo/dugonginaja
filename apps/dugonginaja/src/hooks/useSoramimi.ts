'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  SoramimiLineResult,
  SoramimiTargetLang,
  SourceLanguageSelection,
} from '@/lib/types';
import { runSoramimiPipelineViaWorker } from '@/lib/phonetic-worker';
import { useEngineEpoch } from './useEngineState';

export type SoramimiStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface UseSoramimiResult {
  lineResults: SoramimiLineResult[];
  status: SoramimiStatus;
  error: string | null;
  variantIndex: number;
  maxVariants: number;
  cycleVariant: () => void;
  resetVariant: () => void;
}

const CHUNK_LINES = 16;

export function useSoramimi(
  enabled: boolean,
  lines: string[],
  sourceLang: SourceLanguageSelection,
  targetLang: SoramimiTargetLang,
  convertEnglishInMixed = true
): UseSoramimiResult {
  const engineEpoch = useEngineEpoch();
  const [lineResults, setLineResults] = useState<SoramimiLineResult[]>([]);
  const [status, setStatus] = useState<SoramimiStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [variantIndex, setVariantIndex] = useState<number>(0);
  const seqRef = useRef<number>(0);
  const shownForRef = useRef('');

  const linesKey = useMemo(() => lines.join('\n'), [lines]);
  const hasAnyText = useMemo(() => lines.some((l) => l.trim().length > 0), [lines]);

  // Reset variation cursor whenever source text or language pair changes
  useEffect(() => {
    setVariantIndex(0);
  }, [linesKey, sourceLang, targetLang]);

  useEffect(() => {
    const seq = ++seqRef.current;

    if (!enabled) {
      setLineResults([]);
      setStatus('idle');
      setError(null);
      return;
    }

    if (!hasAnyText) {
      setLineResults([]);
      setStatus('ready');
      setError(null);
      return;
    }

    // Plesetan of the previous song would sit under the new lines until the new one is ready.
    if (shownForRef.current !== linesKey) {
      shownForRef.current = linesKey;
      setLineResults([]);
    }
    setStatus('loading');
    setError(null);

    const timer = setTimeout(() => {
      void (async () => {
        try {
          const collected: SoramimiLineResult[] = [];
          for (let start = 0; start < lines.length; start += CHUNK_LINES) {
            if (seq !== seqRef.current) return;
            const slice = lines.slice(start, start + CHUNK_LINES);
            const res = await runSoramimiPipelineViaWorker(slice, sourceLang, targetLang, {
              protectEntities: false,
              convertEnglishInMixed,
              maxCandidates: 5,
            });
            if (seq !== seqRef.current) return;
            collected.push(...res.lines);
          }
          setLineResults(collected);
          setStatus('ready');
        } catch (err) {
          if (seq !== seqRef.current) return;
          setError(
            err instanceof Error
              ? err.message
              : 'Kamus plesetan belum bisa dimuat. Coba ulangi.'
          );
          setStatus('error');
        }
      })();
    }, 120);

    return () => {
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, linesKey, hasAnyText, sourceLang, targetLang, convertEnglishInMixed, engineEpoch]);

  const maxVariants = useMemo(() => {
    let max = 0;
    for (const lr of lineResults) {
      if (lr.candidates.length > max) max = lr.candidates.length;
    }
    return max;
  }, [lineResults]);

  const cycleVariant = useCallback(() => {
    if (maxVariants <= 1) return;
    setVariantIndex((prev) => (prev + 1) % maxVariants);
  }, [maxVariants]);

  const resetVariant = useCallback(() => {
    setVariantIndex(0);
  }, []);

  return {
    lineResults,
    status,
    error,
    variantIndex,
    maxVariants,
    cycleVariant,
    resetVariant,
  };
}
