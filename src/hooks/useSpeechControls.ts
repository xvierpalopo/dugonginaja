'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { useDocument } from '@/components/providers/DocumentProvider';
import {
  checkVoiceAvailability,
  speakText,
  stopSpeech,
  type PlaybackSpeed,
  type SpeechState,
} from '@/lib/speech';

/**
 * Text-to-speech controls shared by the Teks page and the Karaoke page.
 * Speech stops when the source language changes and when the host page unmounts
 * (AppShell additionally stops it on every pathname change).
 */
export function useSpeechControls() {
  const { selectedLang } = usePreferences();
  const { text, result } = useDocument();
  const locale = result.primarySpeechLocale;

  const [speechState, setSpeechState] = useState<SpeechState>('idle');
  const [speed, setSpeed] = useState<PlaybackSpeed>(1.0);
  const [speechSupported, setSpeechSupported] = useState<boolean>(true);

  useEffect(() => {
    setSpeechSupported(checkVoiceAvailability(locale).supported);
  }, [locale]);

  useEffect(() => {
    stopSpeech();
    setSpeechState('idle');
    return () => stopSpeech();
  }, [selectedLang]);

  const callbacks = {
    onStart: () => setSpeechState('playing'),
    onEnd: () => setSpeechState('idle'),
    onError: () => setSpeechState('idle'),
  };

  const togglePlay = useCallback(() => {
    speakText(text, locale, speed, callbacks);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, locale, speed]);

  const stop = useCallback(() => {
    stopSpeech();
    setSpeechState('idle');
  }, []);

  const speakWord = useCallback(
    (word: string) => {
      speakText(word, locale, speed, callbacks);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, speed]
  );

  return { speechState, speed, setSpeed, speechSupported, togglePlay, stop, speakWord };
}
