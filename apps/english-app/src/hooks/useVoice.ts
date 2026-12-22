'use client';

import { useEffect, useState } from 'react';
import { isSpeechSynthesisSupported, isVoiceMissing } from '@/lib/speech';

/** True once we know this device cannot read the language aloud. Voice lists arrive late in Chrome. */
export function useVoiceMissing(locale: string): boolean {
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    const check = () => setMissing(isVoiceMissing(locale));
    check();
    if (!isSpeechSynthesisSupported()) return;
    window.speechSynthesis.addEventListener('voiceschanged', check);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', check);
  }, [locale]);
  return missing;
}
