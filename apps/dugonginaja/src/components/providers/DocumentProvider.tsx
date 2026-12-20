'use client';

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useEngineEpoch } from '@/hooks/useEngineState';
import { applyCustomDictToParagraphs } from '@/lib/custom-dict';
import { ACTIVE_TARGET_PROFILE } from '@/lib/languages';
import type { ParagraphResult, PipelineResult } from '@/lib/types';
import { runPhoneticPipelineViaWorker } from '@/lib/phonetic-worker';
import { usePreferences } from './PreferencesProvider';

export interface DocumentContextValue {
  text: string;
  setText: (next: string) => void;
  result: PipelineResult;
  displayParagraphs: ParagraphResult[];
  isProcessing: boolean;
}

const EMPTY_RESULT: PipelineResult = {
  paragraphs: [],
  sourceParagraphs: [],
  wordCount: 0,
  durationMs: 0,
  g2pEngineUsed: '',
  detectedLanguages: [],
  detectedLabel: '',
  primarySpeechLocale: 'en-US',
};

const DocumentContext = createContext<DocumentContextValue | null>(null);

/** Text mode + Teleprompter source of truth: raw text, phonetic pipeline result, display paragraphs. */
export function DocumentProvider({ children }: { children: ReactNode }) {
  const { selectedLang, protectEntities, readingStyle, convertEnglishInMixed, targetScript, customDict } =
    usePreferences();

  // Bumps when the user resets a failed engine, so text typed while it was down is processed again.
  const engineEpoch = useEngineEpoch();

  const [text, setText] = useState<string>('');
  const [result, setResult] = useState<PipelineResult>(EMPTY_RESULT);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    const seq = ++requestSeqRef.current;
    if (!text.trim()) {
      setResult(EMPTY_RESULT);
      setIsProcessing(false);
      return;
    }

    setIsProcessing(true);

    const timer = setTimeout(() => {
      runPhoneticPipelineViaWorker(text, selectedLang, {
        profile: ACTIVE_TARGET_PROFILE,
        protectEntities,
        readingStyle,
        convertEnglishInMixed,
        targetScript,
      })
        .then((res) => {
          if (seq !== requestSeqRef.current) return;
          setResult(res);
          setIsProcessing(false);
        })
        .catch(() => {
          if (seq !== requestSeqRef.current) return;
          setIsProcessing(false);
        });
    }, 100);

    return () => clearTimeout(timer);
  }, [text, selectedLang, protectEntities, readingStyle, convertEnglishInMixed, targetScript, engineEpoch]);

  const displayParagraphs = useMemo(
    () => applyCustomDictToParagraphs(result.paragraphs, customDict),
    [result.paragraphs, customDict]
  );

  const value = useMemo<DocumentContextValue>(
    () => ({ text, setText, result, displayParagraphs, isProcessing }),
    [text, result, displayParagraphs, isProcessing]
  );

  return <DocumentContext.Provider value={value}>{children}</DocumentContext.Provider>;
}

export function useDocument(): DocumentContextValue {
  const ctx = useContext(DocumentContext);
  if (!ctx) throw new Error('useDocument must be used inside <DocumentProvider>');
  return ctx;
}
