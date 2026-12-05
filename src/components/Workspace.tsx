'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { ArrowRight, ChevronDown, SlidersHorizontal } from 'lucide-react';
import { usePersistentKaraokePlayer } from '@/hooks/usePersistentKaraokePlayer';
import { useSpotifySession } from '@/hooks/useSpotifySession';
import {
  applyCustomDictToParagraphs,
  clearCustomDict,
  exportCustomDictJson,
  loadCustomDict,
  removeCustomDictEntry,
  saveCustomDictEntry,
  type CustomDictMap,
} from '@/lib/custom-dict';
import { triggerTextDownload } from '@/lib/export/subtitles';
import {
  clearHistoryEntries,
  loadHistory,
  removeHistoryEntry,
  saveHistoryEntry,
  type HistoryItem,
} from '@/lib/history';
import {
  ACTIVE_TARGET_PROFILE,
  DEFAULT_TARGET_SCRIPT,
  SOURCE_LANGUAGE_CHOICES,
  TARGET_SCRIPT_CHOICES,
  TARGET_SCRIPT_STORAGE_KEY,
  isValidTargetScript,
} from '@/lib/languages';
import { PRESS_SCALE, VIEW_ENTER, VIEW_EXIT } from '@/lib/motion';
import {
  checkVoiceAvailability,
  speakText,
  stopSpeech,
  type PlaybackSpeed,
  type SpeechState,
} from '@/lib/speech';
import type {
  AppMode,
  PipelineResult,
  ReadingStyle,
  SourceLanguageSelection,
  TargetScript,
} from '@/lib/types';
import {
  runPhoneticPipelineViaWorker,
  warmPipelineViaWorker,
} from '@/lib/worker-client';
import GlobalBottomPlayer from './GlobalBottomPlayer';
import { HistoryDrawer } from './HistoryDrawer';
import { InteractiveParticleField } from './InteractiveParticleField';
import KaraokeView from './KaraokeView';
import { TriggerPopover } from './MotionPrimitives';
import OutputPane from './OutputPane';
import SourcePane from './SourcePane';
import TeleprompterView from './TeleprompterView';
import TopBar, { MobileBottomNav } from './TopBar';

const PARTICLES_STORAGE_KEY = 'dugongin-particles-enabled';
import { WelcomeView } from './WelcomeView';
import YouTubeMiniPlayer from './YouTubeMiniPlayer';

export default function Workspace() {
  const [showWelcome, setShowWelcome] = useState<boolean>(true);
  const [mode, setMode] = useState<AppMode>('karaoke');
  const [teksSettingsOpen, setTeksSettingsOpen] = useState<boolean>(false);
  const teksSettingsRef = useRef<HTMLDivElement | null>(null);
  const teksSettingsTriggerRef = useRef<HTMLButtonElement | null>(null);

  const [selectedLang, setSelectedLang] = useState<SourceLanguageSelection>('auto');
  const [readingStyle, setReadingStyle] = useState<ReadingStyle>('santai');
  const [targetScript, setTargetScript] = useState<TargetScript>(DEFAULT_TARGET_SCRIPT);
  const [particlesEnabled, setParticlesEnabled] = useState(true);
  const [protectEntities, setProtectEntities] = useState<boolean>(true);
  const [convertEnglishInMixed, setConvertEnglishInMixed] = useState<boolean>(true);
  const [text, setText] = useState<string>('');

  const [focusMode, setFocusMode] = useState<boolean>(false);
  const [followSpotifyNonce, setFollowSpotifyNonce] = useState<number>(0);
  const [hoveredWordIdx, setHoveredWordIdx] = useState<number | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const spotify = useSpotifySession();

  const [customDict, setCustomDict] = useState<CustomDictMap>({});
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([]);
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);
  const [restoredHistory, setRestoredHistory] = useState<HistoryItem | null>(null);

  const [result, setResult] = useState<PipelineResult>({
    paragraphs: [],
    sourceParagraphs: [],
    wordCount: 0,
    durationMs: 0,
    g2pEngineUsed: '',
    detectedLanguages: [],
    detectedLabel: '',
    primarySpeechLocale: 'en-US',
  });
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  const [speechState, setSpeechState] = useState<SpeechState>('idle');
  const [speed, setSpeed] = useState<PlaybackSpeed>(1.0);
  const [speechSupported, setSpeechSupported] = useState<boolean>(true);

  const requestSeqRef = useRef(0);

  useEffect(() => {
    const current = document.documentElement.dataset.theme;
    if (current === 'dark' || current === 'light') {
      setTheme(current);
    }
    setCustomDict(loadCustomDict());
    setHistoryItems(loadHistory());

    try {
      if (localStorage.getItem(PARTICLES_STORAGE_KEY) === '0') setParticlesEnabled(false);
    } catch {
      // Ignore storage errors
    }

    try {
      const savedScript =
        localStorage.getItem(TARGET_SCRIPT_STORAGE_KEY) ??
        localStorage.getItem('dugongin-target-script');
      if (isValidTargetScript(savedScript)) {
        setTargetScript(savedScript);
      }
    } catch {
      // Ignore storage errors
    }

    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('mode') === 'karaoke' || params.has('code')) {
        setShowWelcome(false);
        setMode('karaoke');
        params.delete('mode');
        const nextQs = params.toString();
        const nextUrl = `${window.location.pathname}${nextQs ? `?${nextQs}` : ''}`;
        window.history.replaceState({}, '', nextUrl);
      } else if (params.get('mode') === 'dokumen' || params.get('mode') === 'teleprompter') {
        setShowWelcome(false);
        setMode(params.get('mode') as AppMode);
      }
    } catch {
      // Ignore URL errors
    }

    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (teksSettingsRef.current && !teksSettingsRef.current.contains(event.target as Node)) {
        setTeksSettingsOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setTeksSettingsOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      document.documentElement.dataset.theme = next;
      document.documentElement.style.colorScheme = next;
      try {
        localStorage.setItem('dugongin-theme', next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const handleToggleParticles = useCallback(() => {
    setParticlesEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(PARTICLES_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const handleChangeTargetScript = useCallback((nextScript: TargetScript) => {
    setTargetScript(nextScript);
    try {
      localStorage.setItem(TARGET_SCRIPT_STORAGE_KEY, nextScript);
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (!focusMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFocusMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusMode]);

  useEffect(() => {
    setSpeechSupported(checkVoiceAvailability(result.primarySpeechLocale).supported);
  }, [result.primarySpeechLocale]);

  useEffect(() => {
    stopSpeech();
    setSpeechState('idle');
    return () => stopSpeech();
  }, [selectedLang, mode]);

  useEffect(() => {
    if (showWelcome) return;
    warmPipelineViaWorker(selectedLang, () => {}, ACTIVE_TARGET_PROFILE).catch(() => {});
  }, [selectedLang, showWelcome]);

  useEffect(() => {
    const seq = ++requestSeqRef.current;
    if (!text.trim()) {
      setResult({
        paragraphs: [],
        sourceParagraphs: [],
        wordCount: 0,
        durationMs: 0,
        g2pEngineUsed: '',
        detectedLanguages: [],
        detectedLabel: '',
        primarySpeechLocale: 'en-US',
      });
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
  }, [text, selectedLang, protectEntities, readingStyle, convertEnglishInMixed, targetScript]);

  const displayParagraphs = useMemo(
    () => applyCustomDictToParagraphs(result.paragraphs, customDict),
    [result.paragraphs, customDict]
  );

  useEffect(() => {
    if (mode === 'karaoke') return;
    const trimmed = text.trim();
    if (!trimmed) return;

    const timer = setTimeout(() => {
      const updated = saveHistoryEntry({
        mode,
        sourceText: text,
        sourceLang: selectedLang,
        readingStyle,
        protectEntities,
      });
      setHistoryItems(updated);
    }, 1400);
    return () => clearTimeout(timer);
  }, [mode, text, selectedLang, readingStyle, protectEntities]);

  const handleRecordKaraokeHistory = useCallback(
    (entry: {
      title: string;
      sourceText: string;
      youtubeUrl?: string;
      syncOffsetSec: number;
    }) => {
      const updated = saveHistoryEntry({
        mode: 'karaoke',
        title: entry.title,
        sourceText: entry.sourceText,
        sourceLang: selectedLang,
        readingStyle,
        protectEntities,
        youtubeUrl: entry.youtubeUrl,
        syncOffsetSec: entry.syncOffsetSec,
      });
      setHistoryItems(updated);
    },
    [selectedLang, readingStyle, protectEntities]
  );

  const player = usePersistentKaraokePlayer({
    selectedLang,
    onSelectLang: setSelectedLang,
    readingStyle,
    targetScript,
    protectEntities,
    convertEnglishInMixed,
    customDict,
    isSpotifyConnected: spotify.isConnected,
    isSpotifyPremium: spotify.isPremium,
    spotifyCurrentlyPlaying: spotify.currentlyPlaying,
    onRefreshSpotifyPlaying: spotify.refreshCurrentlyPlaying,
    followSpotifyNonce,
    restoredHistory,
    onRecordHistory: handleRecordKaraokeHistory,
    onRequestKaraokeStage: () => setMode('karaoke'),
  });

  const handleSelectHistory = useCallback((item: HistoryItem) => {
    setSelectedLang(item.sourceLang);
    setReadingStyle(item.readingStyle ?? 'santai');
    setProtectEntities(item.protectEntities ?? true);
    if (item.mode === 'karaoke') {
      setMode('karaoke');
      setRestoredHistory(item);
    } else {
      setText(item.sourceText);
      setMode(item.mode);
    }
  }, []);

  const handleDeleteHistory = useCallback((id: string) => {
    setHistoryItems(removeHistoryEntry(id));
  }, []);

  const handleClearHistory = useCallback(() => {
    setHistoryItems(clearHistoryEntries());
  }, []);

  const handleSaveCustomWord = useCallback((sourceText: string, customReading: string) => {
    setCustomDict(saveCustomDictEntry(sourceText, customReading));
  }, []);

  const handleResetCustomWord = useCallback((sourceText: string) => {
    setCustomDict(removeCustomDictEntry(sourceText));
  }, []);

  const handleClearAllCustomDict = useCallback(() => {
    setCustomDict(clearCustomDict());
  }, []);

  const handleExportCustomDict = useCallback(() => {
    const json = exportCustomDictJson(customDict);
    triggerTextDownload('dugonginaja-kamus.json', json, 'application/json;charset=utf-8');
  }, [customDict]);

  const handleChangeMode = useCallback(
    (nextMode: AppMode) => {
      stopSpeech();
      setSpeechState('idle');
      if (nextMode !== 'karaoke') {
        // Auto-hide visual YouTube PiP when navigating to Teks or Teleprompter; audio keeps playing
        player.setYtVisible(false);
      }
      if (nextMode === 'karaoke' && mode === 'karaoke' && player.viewState === 'stage') {
        player.setViewState('home');
      }
      setMode(nextMode);
    },
    [mode, player]
  );

  const handleTogglePlaySpeech = useCallback(() => {
    speakText(text, result.primarySpeechLocale, speed, {
      onStart: () => setSpeechState('playing'),
      onEnd: () => setSpeechState('idle'),
      onError: () => setSpeechState('idle'),
    });
  }, [text, result.primarySpeechLocale, speed]);

  const handleStopSpeech = useCallback(() => {
    stopSpeech();
    setSpeechState('idle');
  }, []);

  const handleSpeakWord = useCallback(
    (word: string) => {
      speakText(word, result.primarySpeechLocale, speed, {
        onStart: () => setSpeechState('playing'),
        onEnd: () => setSpeechState('idle'),
        onError: () => setSpeechState('idle'),
      });
    },
    [result.primarySpeechLocale, speed]
  );

  const hideGlobalNav = mode === 'karaoke' && player.viewState === 'stage';
  const showBottomDock = !showWelcome;

  return (
    <LayoutGroup id="dugongin-app">
      <div className="relative flex min-h-dvh flex-col bg-[var(--bg)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] text-[var(--ink)]">
        {/* Part 1 #6: Active point cloud on landing/home/results/teks (paused on teleprompter; Stage 3 renders its own ambient static halo) */}
        {!hideGlobalNav ? (
          <InteractiveParticleField
            theme={theme}
            visible={showWelcome || mode !== 'teleprompter' || particlesEnabled}
            className="z-0"
          />
        ) : null}

        <AnimatePresence mode="popLayout" initial={false}>
          {showWelcome ? (
            <motion.div
              key="welcome-screen"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: VIEW_ENTER }}
              exit={{ opacity: 0, transition: VIEW_EXIT }}
              className="flex flex-1 flex-col"
            >
              <WelcomeView
                onEnterWorkspace={(targetMode) => {
                  if (targetMode) setMode(targetMode);
                  setShowWelcome(false);
                }}
                spotifyProfile={spotify.profile}
                isSpotifyConfigured={spotify.isConfigured}
                onConnectSpotify={spotify.connectSpotify}
              />
            </motion.div>
          ) : (
            <motion.div
              key="workspace-shell"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: VIEW_ENTER }}
              exit={{ opacity: 0, transition: VIEW_EXIT }}
              className="flex flex-1 flex-col"
            >
              {!hideGlobalNav ? (
                <TopBar
                  mode={mode}
                  onChangeMode={handleChangeMode}
                  theme={theme}
                  onToggleTheme={handleToggleTheme}
                  historyCount={historyItems.length}
                  onOpenHistory={() => setHistoryOpen(true)}
                  spotifyProfile={spotify.profile}
                  isSpotifyConfigured={spotify.isConfigured}
                  currentlyPlaying={spotify.currentlyPlaying}
                  onConnectSpotify={spotify.connectSpotify}
                  onDisconnectSpotify={spotify.disconnect}
                  onFollowCurrentlyPlaying={() => {
                    setMode('karaoke');
                    setFollowSpotifyNonce((n) => n + 1);
                  }}
                  onReturnWelcome={() => setShowWelcome(true)}
                />
              ) : null}

              {/* Rules 1, 15, 16: Overlapping view crossfades without audio interruption */}
              <AnimatePresence mode="popLayout" initial={false}>
                {mode === 'dokumen' ? (
                  <motion.main
                    key="view-dokumen"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0, transition: VIEW_ENTER }}
                    exit={{ opacity: 0, y: -4, transition: VIEW_EXIT }}
                    className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 pt-6 pb-40 sm:px-6 md:pb-28"
                  >
                    {/* Compact Ocean Glass Control Strip */}
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="ocean-glass flex max-w-full items-center gap-1.5 overflow-x-auto rounded-full px-2.5 py-1.5">
                        <label className="relative inline-flex shrink-0 items-center">
                          <span className="sr-only">Bahasa sumber</span>
                          <select
                            aria-label="Bahasa sumber"
                            value={selectedLang}
                            onChange={(e) => {
                              setSelectedLang(e.target.value as SourceLanguageSelection);
                              setHoveredWordIdx(null);
                            }}
                            className="cursor-pointer appearance-none rounded-full bg-[var(--surface-low)] py-1.5 pr-7 pl-3.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--surface-high)] focus:outline-none"
                          >
                            {SOURCE_LANGUAGE_CHOICES.map((opt) => (
                              <option key={opt.code} value={opt.code}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          <ChevronDown
                            size={14}
                            strokeWidth={1.75}
                            className="pointer-events-none absolute right-2 text-[var(--ink-muted)]"
                          />
                        </label>

                        <ArrowRight
                          size={13}
                          strokeWidth={1.75}
                          className="mx-0.5 shrink-0 text-[#0E6370] dark:text-[#94A3B8]"
                          aria-hidden="true"
                        />

                        <label className="relative inline-flex shrink-0 items-center">
                          <span className="sr-only">Target bahasa pembaca</span>
                          <select
                            aria-label="Target bahasa pembaca"
                            value={targetScript}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (isValidTargetScript(val)) {
                                handleChangeTargetScript(val);
                              }
                            }}
                            className="cursor-pointer appearance-none rounded-full bg-[var(--surface-low)] py-1.5 pr-7 pl-3.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--surface-high)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E6370] dark:focus-visible:outline-[#38BDF8]"
                          >
                            {TARGET_SCRIPT_CHOICES.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.shortBadge}
                              </option>
                            ))}
                          </select>
                          <ChevronDown
                            size={14}
                            strokeWidth={1.75}
                            className="pointer-events-none absolute right-2 text-[var(--ink-muted)]"
                          />
                        </label>
                      </div>

                      <div ref={teksSettingsRef} className="relative">
                        <motion.button
                          ref={teksSettingsTriggerRef}
                          type="button"
                          whileTap={{ scale: PRESS_SCALE }}
                          onClick={() => setTeksSettingsOpen((v) => !v)}
                          aria-expanded={teksSettingsOpen}
                          aria-haspopup="dialog"
                          className={`ocean-glass ocean-pill-btn inline-flex h-10 cursor-pointer items-center gap-2 px-4 text-xs font-semibold transition-all ${
                            teksSettingsOpen
                              ? 'border-[#0E6370] text-[#0E6370] dark:border-[#38BDF8] dark:text-[#38BDF8]'
                              : 'text-[var(--ink)] hover:border-[#0E6370]/45 dark:hover:border-[#38BDF8]/50'
                          }`}
                        >
                          <SlidersHorizontal
                            size={14}
                            className="text-[#0E6370] dark:text-[#38BDF8]"
                          />
                          <span>Pengaturan</span>
                          <span className="rounded-full bg-[#F59E0B]/15 px-2 py-0.5 text-[10.5px] font-semibold text-[#D97706] dark:bg-[#F59E0B]/15 dark:text-[#F59E0B]">
                            {readingStyle === 'santai' ? 'Santai' : 'Rapi'}
                          </span>
                        </motion.button>

                        <TriggerPopover
                          open={teksSettingsOpen}
                          triggerRef={teksSettingsTriggerRef}
                          fallbackOrigin="top right"
                          ariaLabel="Pengaturan Mode Teks"
                          className="absolute top-full right-0 z-30 mt-2 w-[304px] space-y-3 rounded-3xl border border-[var(--border)] bg-[#FFFDF9]/98 p-4 shadow-2xl backdrop-blur-2xl dark:border-white/15 dark:bg-[#0B0D13]/96"
                        >
                          <fieldset className="space-y-1.5">
                            <legend className="mb-1.5 text-[11px] font-bold tracking-wide text-[#0E6370] uppercase dark:text-[#F8FAFC]">
                              Target Cara Baca
                            </legend>
                            <div className="space-y-1">
                              {TARGET_SCRIPT_CHOICES.map((opt) => {
                                const active = targetScript === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => handleChangeTargetScript(opt.id)}
                                    className={`flex w-full cursor-pointer items-center justify-between rounded-2xl px-3 py-1.5 text-left text-xs font-semibold transition-colors ${
                                      active
                                        ? 'bg-[#0E6370] text-white dark:bg-[#38BDF8] dark:text-[#04101B]'
                                        : 'bg-[var(--surface-low)] text-[var(--ink)] hover:bg-[var(--surface-subtle)]'
                                    }`}
                                  >
                                    <span>{opt.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </fieldset>

                          <div className="border-t border-[var(--border)] pt-2.5">
                            <p className="mb-1.5 text-[11px] font-bold tracking-wide text-[#0E6370] uppercase dark:text-[#F8FAFC]">
                              Gaya Baca
                            </p>
                            <div className="grid grid-cols-2 gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-low)] p-1">
                              <motion.button
                                type="button"
                                whileTap={{ scale: PRESS_SCALE }}
                                onClick={() => setReadingStyle('santai')}
                                className={`ocean-pill-btn cursor-pointer py-1.5 text-xs font-semibold ${
                                  readingStyle === 'santai'
                                    ? 'ocean-active-pill'
                                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                                }`}
                              >
                                Santai
                              </motion.button>
                              <motion.button
                                type="button"
                                whileTap={{ scale: PRESS_SCALE }}
                                onClick={() => setReadingStyle('rapi')}
                                className={`ocean-pill-btn cursor-pointer py-1.5 text-xs font-semibold ${
                                  readingStyle === 'rapi'
                                    ? 'ocean-active-pill'
                                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                                }`}
                              >
                                Rapi
                              </motion.button>
                            </div>
                          </div>

                          <div className="space-y-2 border-t border-[var(--border)] pt-2.5">
                            <motion.button
                              type="button"
                              whileTap={{ scale: PRESS_SCALE }}
                              aria-pressed={protectEntities}
                              onClick={() => setProtectEntities((v) => !v)}
                              className="flex w-full cursor-pointer items-center justify-between rounded-2xl bg-[var(--surface-low)] px-3 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
                            >
                              <span>Pertahankan Nama &amp; Merek</span>
                              <span
                                className={`h-2.5 w-2.5 rounded-full ${
                                  protectEntities
                                    ? 'bg-[#0D9488] dark:bg-[#38BDF8]'
                                    : 'bg-[var(--border-strong)]'
                                }`}
                              />
                            </motion.button>

                            <motion.button
                              type="button"
                              whileTap={{ scale: PRESS_SCALE }}
                              aria-pressed={convertEnglishInMixed}
                              onClick={() => setConvertEnglishInMixed((v) => !v)}
                              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-2xl bg-[var(--surface-low)] px-3 py-2 text-left text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
                            >
                              <span>Ubah Teks Inggris di Campuran</span>
                              <span
                                className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                                  convertEnglishInMixed
                                    ? 'bg-[#0D9488] dark:bg-[#38BDF8]'
                                    : 'bg-[var(--border-strong)]'
                                }`}
                              />
                            </motion.button>
                          </div>
                        </TriggerPopover>
                      </div>
                    </div>

                    {focusMode ? (
                      <OutputPane
                        paragraphs={displayParagraphs}
                        focusMode={focusMode}
                        onToggleFocusMode={() => setFocusMode((v) => !v)}
                        hoveredWordIdx={hoveredWordIdx}
                        onHoverWord={setHoveredWordIdx}
                        onSpeakWord={handleSpeakWord}
                        speechState={speechState}
                        speed={speed}
                        onChangeSpeed={setSpeed}
                        onTogglePlay={handleTogglePlaySpeech}
                        onStopSpeech={handleStopSpeech}
                        speechSupported={speechSupported}
                        isProcessing={isProcessing}
                        customDictCount={Object.keys(customDict).length}
                        onSaveCustomWord={handleSaveCustomWord}
                        onResetCustomWord={handleResetCustomWord}
                        onClearAllCustomDict={handleClearAllCustomDict}
                        onExportCustomDict={handleExportCustomDict}
                      />
                    ) : (
                      <div className="editor-card grid grid-cols-1 divide-y divide-[var(--border)] overflow-hidden rounded-3xl md:min-h-[540px] md:grid-cols-2 md:divide-x md:divide-y-0">
                        <SourcePane
                          text={text}
                          onChangeText={setText}
                          selectedLang={selectedLang}
                          detectedLabel={result.detectedLabel}
                          sourceParagraphs={result.sourceParagraphs}
                          hoveredWordIdx={hoveredWordIdx}
                          onHoverWord={setHoveredWordIdx}
                          wordCount={result.wordCount}
                        />

                        <OutputPane
                          paragraphs={displayParagraphs}
                          focusMode={focusMode}
                          onToggleFocusMode={() => setFocusMode((v) => !v)}
                          hoveredWordIdx={hoveredWordIdx}
                          onHoverWord={setHoveredWordIdx}
                          onSpeakWord={handleSpeakWord}
                          speechState={speechState}
                          speed={speed}
                          onChangeSpeed={setSpeed}
                          onTogglePlay={handleTogglePlaySpeech}
                          onStopSpeech={handleStopSpeech}
                          speechSupported={speechSupported}
                          isProcessing={isProcessing}
                          customDictCount={Object.keys(customDict).length}
                          onSaveCustomWord={handleSaveCustomWord}
                          onResetCustomWord={handleResetCustomWord}
                          onClearAllCustomDict={handleClearAllCustomDict}
                          onExportCustomDict={handleExportCustomDict}
                        />
                      </div>
                    )}

                    <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-[11px] font-medium text-[var(--ink-muted)] select-none">
                      <div className="flex items-center gap-1.5">
                        <kbd className="rounded-md bg-[var(--surface-high)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--ink)]">
                          Spasi
                        </kbd>
                        <span>Putar audio</span>
                      </div>
                      <span>·</span>
                      <div className="flex items-center gap-1.5">
                        <kbd className="rounded-md bg-[var(--surface-high)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--ink)]">
                          Klik Kata
                        </kbd>
                        <span>Ubah ejaan</span>
                      </div>
                      <span>·</span>
                      <div className="flex items-center gap-1.5">
                        <kbd className="rounded-md bg-[var(--surface-high)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--ink)]">
                          Esc
                        </kbd>
                        <span>Tutup layar penuh</span>
                      </div>
                    </div>
                  </motion.main>
                ) : mode === 'teleprompter' ? (
                  <motion.main
                    key="view-teleprompter"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0, transition: VIEW_ENTER }}
                    exit={{ opacity: 0, y: -4, transition: VIEW_EXIT }}
                    className="relative z-10 w-full flex-1"
                  >
                    <TeleprompterView
                      paragraphs={displayParagraphs}
                      theme={theme}
                      bottomDockVisible={showBottomDock}
                      particlesEnabled={particlesEnabled}
                      onToggleParticles={handleToggleParticles}
                      onSwitchToDokumen={() => handleChangeMode('dokumen')}
                    />
                  </motion.main>
                ) : (
                  <motion.main
                    key="view-karaoke"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1, transition: VIEW_ENTER }}
                    exit={{ opacity: 0, transition: VIEW_EXIT }}
                    className="w-full flex-1"
                  >
                    <KaraokeView
                      player={player}
                      theme={theme}
                      onToggleTheme={handleToggleTheme}
                      readingStyle={readingStyle}
                      onToggleReadingStyle={() =>
                        setReadingStyle((prev) =>
                          prev === 'santai' ? 'rapi' : 'santai'
                        )
                      }
                      targetScript={targetScript}
                      onChangeTargetScript={handleChangeTargetScript}
                      protectEntities={protectEntities}
                      onToggleProtectEntities={() => setProtectEntities((v) => !v)}
                      convertEnglishInMixed={convertEnglishInMixed}
                      onToggleConvertEnglishInMixed={() =>
                        setConvertEnglishInMixed((v) => !v)
                      }
                      customDict={customDict}
                      onSaveCustomWord={handleSaveCustomWord}
                      onResetCustomWord={handleResetCustomWord}
                      onClearAllCustomDict={handleClearAllCustomDict}
                      onExportCustomDict={handleExportCustomDict}
                      onSpeakWord={handleSpeakWord}
                      isSpotifyConnected={spotify.isConnected}
                      spotifyCurrentlyPlaying={spotify.currentlyPlaying}
                      onSwitchToTeleprompter={() => handleChangeMode('teleprompter')}
                    />
                  </motion.main>
                )}
              </AnimatePresence>

              {/* Single Persistent Bottom Audio Player Bar across Home, Results, Teks, Teleprompter, and Stage 3 */}
              <GlobalBottomPlayer
                visible={showBottomDock}
                isStage={hideGlobalNav}
                theme={theme}
                trackKey={player.currentTrackKey}
                artworkUrl={
                  player.trackMeta.artworkUrl ||
                  (player.ytVideoId
                    ? `https://i.ytimg.com/vi/${player.ytVideoId}/hqdefault.jpg`
                    : null)
                }
                title={player.trackMeta.title}
                artist={
                  player.syncSource === 'audio' && player.audioFileName
                    ? player.audioFileName
                    : player.trackMeta.artist
                }
                isPlaying={player.isPlaying}
                canPlayPause={player.canPlayPause}
                onTogglePlay={player.handleTogglePlay}
                canPrev={player.canPrevTrack}
                canNext={player.canNextTrack}
                onPrevTrack={() => player.handlePrevTrack(!hideGlobalNav)}
                onNextTrack={() => player.handleNextTrack(!hideGlobalNav)}
                onSeekRelative={(delta) =>
                  player.handleSeekToTime(player.playbackTime + delta)
                }
                playbackTime={player.playbackTime}
                durationSec={player.durationSec}
                seekDisabled={player.syncSource === 'spotify_companion'}
                onSeek={player.handleSeekToTime}
                volume={player.volume}
                muted={player.muted}
                onToggleMute={player.handleToggleMute}
                onVolumeChange={player.handleVolumeSlider}
                isFavorited={player.isCurrentFavorited}
                onToggleFavorite={player.handleToggleFavorite}
                sourceBadge={player.dockSourceBadge}
                hasYouTubeAudio={
                  player.syncSource === 'youtube' && Boolean(player.ytVideoId)
                }
                ytVisible={player.ytVisible}
                onToggleYtVisible={() => player.setYtVisible((v) => !v)}
                onOpenStage={() => {
                  setMode('karaoke');
                  player.setViewState('stage');
                }}
                onCloseStage={() => {
                  player.setYtVisible(false);
                  player.setViewState('home');
                }}
              />

              {!hideGlobalNav ? (
                <MobileBottomNav mode={mode} onChangeMode={handleChangeMode} />
              ) : null}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Persistent Hidden HTML5 Audio Element */}
        {player.audioUrl ? (
          <audio
            ref={player.audioRef}
            src={player.audioUrl}
            onLoadedMetadata={(e) => {
              const dur = e.currentTarget.duration;
              if (Number.isFinite(dur) && dur > 0) player.setDurationSec(dur);
            }}
            onTimeUpdate={(e) => player.setPlaybackTime(e.currentTarget.currentTime)}
            onEnded={() => player.setIsPlaying(false)}
            onPause={() => player.setIsPlaying(false)}
            onPlay={() => player.setIsPlaying(true)}
          />
        ) : null}

        {/* Persistent YouTube Audio/Video Iframe Host */}
        <YouTubeMiniPlayer
          ref={player.ytPlayerRef}
          videoId={player.ytVideoId}
          title={player.trackMeta.title}
          volume={player.volume}
          muted={player.muted}
          theme={theme}
          visible={
            !showWelcome &&
            mode === 'karaoke' &&
            player.viewState === 'stage' &&
            player.syncSource === 'youtube' &&
            Boolean(player.ytVideoId) &&
            player.ytVisible &&
            !player.stageOverlayOpen
          }
          onToggleVisible={() => player.setYtVisible((v) => !v)}
          onTimeUpdate={(sec) => player.setPlaybackTime(sec)}
          onPlayingChange={(playing) => player.setIsPlaying(playing)}
          onDurationChange={(dur) => {
            player.ytDurationRef.current = dur;
            player.setDurationSec(dur);
          }}
          onErrorMessage={(msg) => player.setYtError(msg)}
          onPlayerError={player.handleYtPlayerError}
        />

        <HistoryDrawer
          open={historyOpen}
          onClose={() => setHistoryOpen(false)}
          items={historyItems}
          onSelect={handleSelectHistory}
          onDelete={handleDeleteHistory}
          onClearAll={handleClearHistory}
        />
      </div>
    </LayoutGroup>
  );
}
