'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LyricsResult, SyncState } from '@/lib/karaoke-contracts';
import { KaraokeSyncEngine, startFrameLoop, type PlayerReport } from '@/lib/karaoke-sync-engine';

/** How far tap-to-sync has come: one tap moves the lyrics, two also settle the speed. */
export type TapProgress = 'none' | 'moved' | 'locked';

/** The seek bar and the clock text do not need 60 updates per second. */
const UI_TICK_MS = 100;

/**
 * The sync engine as React sees it. While a song plays, one frame loop reads the engine and hands out:
 * - `activeLineIdx` as state, which only changes when another line starts;
 * - the position in seconds to `subscribeTime` (about 10x per second);
 * - every frame to `subscribeFrame`, for the word highlight.
 */
export function useKaraokeSync(isPlaying: boolean) {
  const [engine] = useState(() => new KaraokeSyncEngine());
  const [activeLineIdx, setActiveLineIdx] = useState(-1);
  const [offsetSec, setOffsetState] = useState(0);
  const [tempoScale, setTempoScale] = useState(1);
  const [tapProgress, setTapProgress] = useState<TapProgress>('none');
  /** Bumps on every `load`, which empties the engine: whoever owns the lyrics hands them over again. */
  const [loadCount, setLoadCount] = useState(0);

  const activeRef = useRef(-1);
  const secondsRef = useRef(0);
  const lastTickRef = useRef(0);
  const timeListeners = useRef(new Set<() => void>());
  const frameListeners = useRef(new Set<(state: SyncState) => void>());
  /** Called with every frame; returns nothing. Used to stop the lyric timer at the end of the song. */
  const onFrameRef = useRef<((state: SyncState) => void) | null>(null);

  const publish = useCallback(
    (now: number | null = null) => {
      const state = engine.state();
      if (state.activeLineIndex !== activeRef.current) {
        activeRef.current = state.activeLineIndex;
        setActiveLineIdx(state.activeLineIndex);
      }
      frameListeners.current.forEach((listener) => listener(state));
      if (now !== null && now - lastTickRef.current < UI_TICK_MS) return state;
      lastTickRef.current = now ?? 0;
      const seconds = state.mediaMs / 1000;
      if (seconds !== secondsRef.current) {
        secondsRef.current = seconds;
        timeListeners.current.forEach((listener) => listener());
      }
      return state;
    },
    [engine]
  );

  useEffect(() => {
    if (!isPlaying) {
      publish();
      return;
    }
    return startFrameLoop(() => {
      const state = publish(performance.now());
      onFrameRef.current?.(state);
    });
  }, [isPlaying, publish]);

  /** Shows what the engine has now, after anything that may have moved the lyrics. */
  const publishSync = useCallback(
    (progress?: TapProgress) => {
      const { offsetMs, tempoScale: scale } = publish();
      setOffsetState(offsetMs / 1000);
      setTempoScale(scale);
      if (progress) setTapProgress(progress);
    },
    [publish]
  );

  const load = useCallback(
    (songKey: string, durationSec = 0) => {
      engine.load(songKey, durationSec * 1000);
      setLoadCount((n) => n + 1);
      publishSync('none');
    },
    [engine, publishSync]
  );

  const setLyrics = useCallback(
    (lyrics: LyricsResult | null) => {
      engine.setLyrics(lyrics);
      // A speed can only come from two taps, so a saved one means this song was locked before.
      publishSync(engine.state().tempoScale === 1 ? 'none' : 'locked');
    },
    [engine, publishSync]
  );

  const report = useCallback(
    (next: PlayerReport) => {
      engine.clock.report(next);
      // While playing the frame loop publishes; standing still, a seek inside the video would go unnoticed.
      if (!next.playing) publish();
    },
    [engine, publish]
  );

  const seek = useCallback(
    (seconds: number) => {
      engine.clock.seek(seconds * 1000);
      publish();
    },
    [engine, publish]
  );

  const setOffsetSec = useCallback(
    (seconds: number) => {
      engine.setOffset(seconds * 1000);
      publishSync();
    },
    [engine, publishSync]
  );
  const shiftOffsetSec = useCallback(
    (delta: number) => setOffsetSec(engine.state().offsetMs / 1000 + delta),
    [engine, setOffsetSec]
  );

  const tapLine = useCallback(
    (index: number) => {
      const fit = engine.tapLine(index);
      if (fit) publishSync(fit.locked ? 'locked' : 'moved');
      return fit;
    },
    [engine, publishSync]
  );
  const resetSync = useCallback(() => {
    engine.resetSync();
    publishSync('none');
  }, [engine, publishSync]);

  const subscribeTime = useCallback((listener: () => void) => {
    timeListeners.current.add(listener);
    return () => void timeListeners.current.delete(listener);
  }, []);
  const subscribeFrame = useCallback(
    (listener: (state: SyncState) => void) => {
      frameListeners.current.add(listener);
      listener(engine.state());
      return () => void frameListeners.current.delete(listener);
    },
    [engine]
  );
  const getTime = useCallback(() => secondsRef.current, []);

  return useMemo(
    () => ({
      engine,
      activeLineIdx,
      offsetSec,
      tempoScale,
      tapProgress,
      loadCount,
      onFrameRef,
      load,
      setLyrics,
      report,
      seek,
      publish,
      setOffsetSec,
      shiftOffsetSec,
      tapLine,
      resetSync,
      subscribeTime,
      subscribeFrame,
      getTime,
    }),
    [
      engine,
      activeLineIdx,
      offsetSec,
      tempoScale,
      tapProgress,
      loadCount,
      load,
      setLyrics,
      report,
      seek,
      publish,
      setOffsetSec,
      shiftOffsetSec,
      tapLine,
      resetSync,
      subscribeTime,
      subscribeFrame,
      getTime,
    ]
  );
}
