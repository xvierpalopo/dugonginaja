'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { ArrowRight, ChevronDown, SlidersHorizontal } from 'lucide-react';
import type { HistoryItem } from '@/lib/history';
import {
  ACTIVE_TARGET_PROFILE,
  SOURCE_LANGUAGE_CHOICES,
  TARGET_SCRIPT_CHOICES,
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
import type { AppMode, SourceLanguageSelection } from '@/lib/types';
import { warmPipelineViaWorker } from '@/lib/worker-client';
import GlobalBottomPlayer from './GlobalBottomPlayer';
import { HistoryDrawer } from './HistoryDrawer';
import { InteractiveParticleField } from './InteractiveParticleField';
import KaraokeView from './KaraokeView';
import { TriggerPopover } from './MotionPrimitives';
import OutputPane from './OutputPane';
import { useDocument } from './providers/DocumentProvider';
import { useKaraokePlayer } from './providers/KaraokePlayerProvider';
import { usePreferences } from './providers/PreferencesProvider';
import { useSpotify } from './providers/SpotifyProvider';
import SourcePane from './SourcePane';
import TeleprompterView from './TeleprompterView';
import TopBar, { MobileBottomNav } from './TopBar';
import { WelcomeView } from './WelcomeView';

/**
 * Phase 2A: temporary navigation shell. Shared state now lives in the providers
 * (preferences / spotify / document / karaoke player); only navigation (`mode`, `showWelcome`)
 * and view-local UI state stay here until Phase 2B splits them into real routes.
 *
 * NOTE: do not call useKaraokeTime() here. It ticks ~10x/s and would re-render the whole shell.
 */
export default function Workspace() {
  const [showWelcome, setShowWelcome] = useState<boolean>(true);
  const [mode, setMode] = useState<AppMode>('karaoke');
  const [teksSettingsOpen, setTeksSettingsOpen] = useState<boolean>(false);
  const teksSettingsRef = useRef<HTMLDivElement | null>(null);
  const teksSettingsTriggerRef = useRef<HTMLButtonElement | null>(null);

  const [focusMode, setFocusMode] = useState<boolean>(false);
  const [hoveredWordIdx, setHoveredWordIdx] = useState<number | null>(null);

  const {
    theme,
    selectedLang,
    setSelectedLang,
    readingStyle,
    setReadingStyle,
    targetScript,
    changeTargetScript,
    protectEntities,
    setProtectEntities,
    toggleProtectEntities,
    convertEnglishInMixed,
    toggleConvertEnglishInMixed,
    customDict,
    saveCustomWord,
    resetCustomWord,
    clearAllCustomDict,
    exportCustomDict,
    particlesEnabled,
    toggleParticles,
    historyItems,
    historyOpen,
    setHistoryOpen,
    recordHistory,
    deleteHistory,
    clearHistory,
  } = usePreferences();
  const spotify = useSpotify();
  const { text, setText, result, displayParagraphs, isProcessing } = useDocument();
  const player = useKaraokePlayer();
  const {
    registerStageRequestHandler,
    setYtPipAllowed,
    setYtVisible,
    setViewState,
    viewState,
    restoreHistory,
    followCurrentlyPlaying,
  } = player;

  const [speechState, setSpeechState] = useState<SpeechState>('idle');
  const [speed, setSpeed] = useState<PlaybackSpeed>(1.0);
  const [speechSupported, setSpeechSupported] = useState<boolean>(true);

  // Deep links (?mode=..., Spotify OAuth return) + service worker. Browser-only, so effect-only.
  useEffect(() => {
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

  // Player asks for the Karaoke stage (song picked, link resolved, ...) -> temporary mode switch.
  useEffect(
    () => registerStageRequestHandler(() => setMode('karaoke')),
    [registerStageRequestHandler]
  );

  // The floating YouTube PiP may only show while the Karaoke screen is on display.
  useEffect(() => {
    setYtPipAllowed(!showWelcome && mode === 'karaoke');
    return () => setYtPipAllowed(false);
  }, [showWelcome, mode, setYtPipAllowed]);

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

  // Auto-save Teks / Teleprompter text to Riwayat (Karaoke records itself from the player provider).
  useEffect(() => {
    if (mode === 'karaoke') return;
    const trimmed = text.trim();
    if (!trimmed) return;

    const timer = setTimeout(() => {
      recordHistory({
        mode,
        sourceText: text,
        sourceLang: selectedLang,
        readingStyle,
        protectEntities,
      });
    }, 1400);
    return () => clearTimeout(timer);
  }, [mode, text, selectedLang, readingStyle, protectEntities, recordHistory]);

  const handleSelectHistory = useCallback(
    (item: HistoryItem) => {
      setSelectedLang(item.sourceLang);
      setReadingStyle(item.readingStyle ?? 'santai');
      setProtectEntities(item.protectEntities ?? true);
      if (item.mode === 'karaoke') {
        setMode('karaoke');
        restoreHistory(item);
      } else {
        setText(item.sourceText);
        setMode(item.mode);
      }
    },
    [setSelectedLang, setReadingStyle, setProtectEntities, restoreHistory, setText]
  );

  const handleChangeMode = useCallback(
    (nextMode: AppMode) => {
      stopSpeech();
      setSpeechState('idle');
      if (nextMode !== 'karaoke') {
        // Auto-hide visual YouTube PiP when navigating to Teks or Teleprompter; audio keeps playing
        setYtVisible(false);
      }
      if (nextMode === 'karaoke' && mode === 'karaoke' && viewState === 'stage') {
        setViewState('home');
      }
      setMode(nextMode);
    },
    [mode, viewState, setYtVisible, setViewState]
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

  const hideGlobalNav = mode === 'karaoke' && viewState === 'stage';
  const showBottomDock = !showWelcome;

  return (
    <LayoutGroup id="dugongin-app">
      <div className="relative flex min-h-dvh flex-col bg-[var(--bg)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] text-[var(--ink)]">
        {/* Always mounted (keeps its WebGL context); `visible` fades it out and pauses the rAF loop
            on Stage 3 (which renders its own ambient halo) and on teleprompter with particles off. */}
        <InteractiveParticleField
          theme={theme}
          visible={!hideGlobalNav && (showWelcome || mode !== 'teleprompter' || particlesEnabled)}
          className="z-0"
        />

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
                  onFollowCurrentlyPlaying={() => {
                    setMode('karaoke');
                    followCurrentlyPlaying();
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
                                changeTargetScript(val);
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
                                    onClick={() => changeTargetScript(opt.id)}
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
                              onClick={toggleProtectEntities}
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
                              onClick={toggleConvertEnglishInMixed}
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
                        onSaveCustomWord={saveCustomWord}
                        onResetCustomWord={resetCustomWord}
                        onClearAllCustomDict={clearAllCustomDict}
                        onExportCustomDict={exportCustomDict}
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
                          onSaveCustomWord={saveCustomWord}
                          onResetCustomWord={resetCustomWord}
                          onClearAllCustomDict={clearAllCustomDict}
                          onExportCustomDict={exportCustomDict}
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
                      bottomDockVisible={showBottomDock}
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
                      onSpeakWord={handleSpeakWord}
                      onSwitchToTeleprompter={() => handleChangeMode('teleprompter')}
                    />
                  </motion.main>
                )}
              </AnimatePresence>

              {/* Single Persistent Bottom Audio Player Bar across Home, Results, Teks, Teleprompter, and Stage 3 */}
              <GlobalBottomPlayer
                visible={showBottomDock}
                isStage={hideGlobalNav}
                onOpenStage={() => {
                  setMode('karaoke');
                  setViewState('stage');
                }}
                onCloseStage={() => {
                  setYtVisible(false);
                  setViewState('home');
                }}
              />

              {!hideGlobalNav ? (
                <MobileBottomNav mode={mode} onChangeMode={handleChangeMode} />
              ) : null}
            </motion.div>
          )}
        </AnimatePresence>

        <HistoryDrawer
          open={historyOpen}
          onClose={() => setHistoryOpen(false)}
          items={historyItems}
          onSelect={handleSelectHistory}
          onDelete={deleteHistory}
          onClearAll={clearHistory}
        />
      </div>
    </LayoutGroup>
  );
}
