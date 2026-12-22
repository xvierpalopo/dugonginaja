'use client';

import { useEffect, useState } from 'react';
import type { PipelineResult } from '@dugongin/phonetic-engine/types';
import { useEngineEpoch } from './useEngineState';
import { runEnglishPhoneticPipeline } from '@/lib/phonetic-worker';
import { readingIn } from '@/lib/reading-script';
import type { LearningAccent } from '@/lib/types';
import { t, uiLocale } from '@/lib/i18n';

export interface PhoneticWordSummary {
  source: string;
  reading: string;
  ipa: string;
  hasHint: boolean;
}

export interface PhoneticPreviewState {
  readingLine: string;
  ipaLine: string;
  words: PhoneticWordSummary[];
  loading: boolean;
  error: string | null;
}

const inOwnSpelling = (reading: string) => readingIn(uiLocale(), 'en', reading);

function summarizePipeline(result: PipelineResult): {
  readingLine: string;
  ipaLine: string;
  words: PhoneticWordSummary[];
} {
  const readingParts: string[] = [];
  const ipaParts: string[] = [];
  const words: PhoneticWordSummary[] = [];

  for (const para of result.paragraphs) {
    const lineTokens: string[] = [];
    for (const tok of para.tokens) {
      if (tok.kind === 'word') {
        lineTokens.push(inOwnSpelling(tok.word.readingText));
        if (tok.word.ipa) ipaParts.push(tok.word.ipa);
        words.push({
          source: tok.word.sourceText,
          reading: inOwnSpelling(tok.word.readingText),
          ipa: tok.word.ipa,
          hasHint: tok.word.hasForeignSound,
        });
      } else {
        lineTokens.push(tok.text);
      }
    }
    readingParts.push(lineTokens.join('').replace(/\s+/g, ' ').trim());
  }

  return {
    readingLine: readingParts.filter(Boolean).join(' '),
    ipaLine: ipaParts.join(' '),
    words,
  };
}

export function usePhoneticPreview(
  text: string,
  accent: LearningAccent,
  debounceMs = 160
): PhoneticPreviewState {
  const epoch = useEngineEpoch();
  const [state, setState] = useState<PhoneticPreviewState>({
    readingLine: '',
    ipaLine: '',
    words: [],
    loading: false,
    error: null,
  });

  useEffect(() => {
    const trimmed = text.trim();
    if (!trimmed) {
      setState({
        readingLine: '',
        ipaLine: '',
        words: [],
        loading: false,
        error: null,
      });
      return;
    }

    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true, error: null }));

    const timer = setTimeout(() => {
      runEnglishPhoneticPipeline(trimmed, accent, {
        readingStyle: 'santai',
        targetScript: 'id',
        protectEntities: true,
      })
        .then((res) => {
          if (cancelled) return;
          const summary = summarizePipeline(res);
          setState({
            readingLine: summary.readingLine,
            ipaLine: summary.ipaLine,
            words: summary.words,
            loading: false,
            error: null,
          });
        })
        .catch((err) => {
          if (cancelled) return;
          setState({
            readingLine: '',
            ipaLine: '',
            words: [],
            loading: false,
            error:
              err instanceof Error && uiLocale() === 'id' ? err.message : t('practice.readingFailed'),
          });
        });
    }, debounceMs);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [text, accent, debounceMs, epoch]);

  return state;
}
