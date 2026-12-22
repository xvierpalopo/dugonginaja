'use client';

import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_STAGE_PREFS, parseStagePrefs, showSoramimi, type StagePrefs } from '@/lib/karaoke-layers';
import type { OutputDisplayMode } from '@/lib/types';

const STAGE_PREFS_KEY = 'dugongin-karaoke-stage-v1';

/** Layers, text size and background of the stage, remembered on this device. */
export function useStagePrefs(displayMode: OutputDisplayMode) {
  const [prefs, setPrefs] = useState<StagePrefs>(DEFAULT_STAGE_PREFS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (loaded) return;
    let saved: StagePrefs | null = null;
    try {
      saved = parseStagePrefs(window.localStorage.getItem(STAGE_PREFS_KEY));
    } catch {
      // Storage blocked: defaults.
    }
    if (saved) setPrefs(saved);
    // Nothing saved yet: follow the mode chosen on the text page.
    else if (displayMode === 'soramimi') setPrefs((p) => ({ ...p, layers: showSoramimi(p.layers) }));
    setLoaded(true);
  }, [displayMode, loaded]);

  const updatePrefs = useCallback((change: (prev: StagePrefs) => StagePrefs) => {
    setPrefs((prev) => {
      const next = change(prev);
      try {
        window.localStorage.setItem(STAGE_PREFS_KEY, JSON.stringify(next));
      } catch {
        // Not saved, still applied.
      }
      return next;
    });
  }, []);

  return { prefs, updatePrefs };
}
