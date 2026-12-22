'use client';

import { useRef } from 'react';
import { LipSync } from './lipSync';

/** One mouth of its own for a mascot that talks in speech bubbles. */
export function useLipSync(): LipSync {
  const ref = useRef<LipSync | null>(null);
  ref.current ??= new LipSync();
  return ref.current;
}
