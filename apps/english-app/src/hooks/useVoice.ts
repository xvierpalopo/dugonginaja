'use client';

import { useEffect, useState } from 'react';
import { isSpeechSynthesisSupported, isVoiceMissing } from '@/lib/speech';
import { hasClips } from '@/lib/voice-clips';

/**
 * True once we know the language cannot be read aloud here. Voice lists arrive late in Chrome.
 * `free`: the text can be anything, so the recordings do not help.
 */
export function useVoiceMissing(locale: string, free = false): boolean {
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    const check = () => setMissing(isVoiceMissing(locale));
    check();
    if (!isSpeechSynthesisSupported()) return;
    window.speechSynthesis.addEventListener('voiceschanged', check);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', check);
  }, [locale]);
  return missing && (free || !hasClips(locale));
}
