'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ChevronDown, SlidersHorizontal } from 'lucide-react';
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
  QUICK_EXAMPLES,
  SOURCE_LANGUAGE_CHOICES,
  TARGET_READER_PROFILES,
} from '@/lib/languages';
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
} from '@/lib/types';
import {
  runPhoneticPipelineViaWorker,
  warmPipelineViaWorker,
} from '@/lib/worker-client';
import { useSpotifySession } from '@/hooks/useSpotifySession';
import { HistoryDrawer } from './HistoryDrawer';
import { InteractiveParticleField } from './InteractiveParticleField';
import KaraokeView from './KaraokeView';
import OutputPane from './OutputPane';
import SourcePane from './SourcePane';
import TeleprompterView from './TeleprompterView';
import TopBar, { MobileBottomNav } from './TopBar';
import { WelcomeView } from './WelcomeView';

export default function Workspace() {
  const [showWelcome, setShowWelcome] = useState<boolean>(true);
  const [mode, setMode] = useState<AppMode>('karaoke');
  const [karaokeStageFullscreen, setKaraokeStageFullscreen] = useState<boolean>(false);
  const [teksSettingsOpen, setTeksSettingsOpen] = useState<boolean>(false);
  const teksSettingsRef = useRef<HTMLDivElement | null>(null);
  const [selectedLang, setSelectedLang] = useState<SourceLanguageSelection>('auto');
  const [readingStyle, setReadingStyle] = useState<ReadingStyle>('santai');
  const [protectEntities, setProtectEntities] = useState<boolean>(true);
  const [convertEnglishInMixed, setConvertEnglishInMixed] = useState<boolean>(false);
  const [text, setText] = useState<string>(QUICK_EXAMPLES[0].text);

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
  const [isProcessing, setIsProcessing] = useState<boolean>(true);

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
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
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
    warmPipelineViaWorker(selectedLang, () => {}, ACTIVE_TARGET_PROFILE).catch(() => {});
  }, [selectedLang]);

  // Debounced local inference in Web Worker with strict request sequence guard
  useEffect(() => {
    const seq = ++requestSeqRef.current;
    setIsProcessing(true);

    const timer = setTimeout(() => {
      runPhoneticPipelineViaWorker(text, selectedLang, {
        profile: ACTIVE_TARGET_PROFILE,
        protectEntities,
        readingStyle,
        convertEnglishInMixed,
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
  }, [text, selectedLang, protectEntities, readingStyle, convertEnglishInMixed]);

  // Apply persistent custom word overrides across Teks & Teleprompter
  const displayParagraphs = useMemo(
    () => applyCustomDictToParagraphs(result.paragraphs, customDict),
    [result.paragraphs, customDict]
  );

  // Auto-save Teks / Teleprompter text to Riwayat (last 8 entries)
  useEffect(() => {
    if (mode === 'karaoke') return;
    const trimmed = text.trim();
    if (!trimmed || trimmed === QUICK_EXAMPLES[0].text.trim()) return;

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

  const handleChangeMode = useCallback((nextMode: AppMode) => {
    stopSpeech();
    setSpeechState('idle');
    setMode(nextMode);
  }, []);

  const handleSelectExample = useCallback(
    (exLang: SourceLanguageSelection, exText: string) => {
      setSelectedLang(exLang);
      setText(exText);
      setHoveredWordIdx(null);
    },
    []
  );

  const handleTogglePlay = useCallback(() => {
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

  const hideGlobalNav = mode === 'karaoke' && karaokeStageFullscreen;

  return (
    <div className="relative flex min-h-dvh flex-col bg-[var(--bg)] text-[var(--ink)]">
      <InteractiveParticleField
        theme={theme}
        paused={!showWelcome && (mode === 'teleprompter' || hideGlobalNav)}
      />

      {showWelcome ? (
        <WelcomeView
          onEnterWorkspace={(targetMode) => {
            if (targetMode) setMode(targetMode);
            setShowWelcome(false);
          }}
          spotifyProfile={spotify.profile}
          isSpotifyConfigured={spotify.isConfigured}
          onConnectSpotify={spotify.connectSpotify}
        />
      ) : (
        <>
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

          {mode === 'dokumen' ? (
            <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pt-6 pb-28 sm:px-6 md:pb-12">
              {/* Compact Ocean Glass Control Strip directly above dual-pane card */}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                {/* Left side: Language selection flow */}
                <div className="ocean-glass flex items-center gap-1.5 rounded-full px-2.5 py-1.5">
                  <label className="relative inline-flex items-center">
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
                    className="mx-0.5 shrink-0 text-[#167D8D] dark:text-[#B9E4E8]"
                    aria-hidden="true"
                  />

                  <label className="relative inline-flex items-center">
                    <span className="sr-only">Target bahasa pembaca</span>
                    <select
                      aria-label="Target bahasa pembaca"
                      value={ACTIVE_TARGET_PROFILE.id}
                      onChange={() => {}}
                      className="cursor-pointer appearance-none rounded-full bg-[var(--surface-low)] py-1.5 pr-7 pl-3.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--surface-high)] focus:outline-none"
                    >
                      {TARGET_READER_PROFILES.map((profile) => (
                        <option
                          key={profile.id}
                          value={profile.id}
                          disabled={profile.status === 'planned'}
                        >
                          {profile.status === 'active'
                            ? profile.shortBadge
                            : profile.label}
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

                {/* Right side: Consolidated Pengaturan Popover */}
                <div ref={teksSettingsRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setTeksSettingsOpen((v) => !v)}
                    aria-expanded={teksSettingsOpen}
                    aria-haspopup="dialog"
                    className={`ocean-glass ocean-pill-btn inline-flex h-10 cursor-pointer items-center gap-2 px-4 text-xs font-semibold transition-all ${
                      teksSettingsOpen
                        ? 'border-[#167D8D] text-[#167D8D] dark:text-[#B9E4E8]'
                        : 'text-[var(--ink)] hover:border-[#167D8D]/45'
                    }`}
                  >
                    <SlidersHorizontal size={14} className="text-[#167D8D] dark:text-[#B9E4E8]" />
                    <span>Pengaturan</span>
                    <span className="rounded-full bg-[#167D8D]/15 px-2 py-0.5 text-[10.5px] font-semibold text-[#167D8D] dark:bg-[#B9E4E8]/15 dark:text-[#B9E4E8]">
                      {readingStyle === 'santai' ? 'Santai' : 'Rapi'}
                    </span>
                  </button>

                  {teksSettingsOpen ? (
                    <div
                      role="dialog"
                      aria-label="Pengaturan Mode Teks"
                      className="ocean-glass animate-dugong-in absolute top-full right-0 z-30 mt-2 w-72 space-y-3 rounded-3xl p-4"
                    >
                      <div>
                        <p className="mb-1.5 text-[11px] font-bold tracking-wide text-[#167D8D] uppercase dark:text-[#B9E4E8]">
                          Gaya Baca
                        </p>
                        <div className="grid grid-cols-2 gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-low)] p-1">
                          <button
                            type="button"
                            onClick={() => setReadingStyle('santai')}
                            className={`ocean-pill-btn cursor-pointer py-1.5 text-xs font-semibold ${
                              readingStyle === 'santai'
                                ? 'ocean-active-pill'
                                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                            }`}
                          >
                            Santai
                          </button>
                          <button
                            type="button"
                            onClick={() => setReadingStyle('rapi')}
                            className={`ocean-pill-btn cursor-pointer py-1.5 text-xs font-semibold ${
                              readingStyle === 'rapi'
                                ? 'ocean-active-pill'
                                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                            }`}
                          >
                            Rapi
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2 border-t border-[var(--border)] pt-2.5">
                        <button
                          type="button"
                          aria-pressed={protectEntities}
                          onClick={() => setProtectEntities((v) => !v)}
                          className="flex w-full cursor-pointer items-center justify-between rounded-2xl bg-[var(--surface-low)] px-3 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
                        >
                          <span>Pertahankan Nama &amp; Merek</span>
                          <span
                            className={`h-2.5 w-2.5 rounded-full ${
                              protectEntities ? 'bg-[#167D8D] dark:bg-[#B9E4E8]' : 'bg-[var(--border-strong)]'
                            }`}
                          />
                        </button>

                        <button
                          type="button"
                          aria-pressed={convertEnglishInMixed}
                          onClick={() => setConvertEnglishInMixed((v) => !v)}
                          className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-2xl bg-[var(--surface-low)] px-3 py-2 text-left text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
                        >
                          <span>Ubah Teks Inggris di Campuran</span>
                          <span
                            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                              convertEnglishInMixed ? 'bg-[#167D8D] dark:bg-[#B9E4E8]' : 'bg-[var(--border-strong)]'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Main Dual-Pane Workspace Card */}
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
                  onTogglePlay={handleTogglePlay}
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
                <div className="ocean-glass grid min-h-[540px] grid-cols-1 divide-y divide-[var(--border)] overflow-hidden rounded-3xl md:grid-cols-2 md:divide-x md:divide-y-0">
                  <SourcePane
                    text={text}
                    onChangeText={setText}
                    selectedLang={selectedLang}
                    onSelectExample={handleSelectExample}
                    detectedLabel={result.detectedLabel}
                    sourceParagraphs={result.sourceParagraphs}
                    hoveredWordIdx={hoveredWordIdx}
                    onHoverWord={setHoveredWordIdx}
                    wordCount={result.wordCount}
                    isProcessing={isProcessing}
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
                    onTogglePlay={handleTogglePlay}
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

              {/* Quiet Keyboard Shortcuts Strip */}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-[11px] font-medium text-[var(--ink-muted)] select-none">
                <div className="flex items-center gap-1.5">
                  <kbd className="rounded-md bg-[var(--surface-high)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--ink)]">
                    Spasi
                  </kbd>
                  <span>Putar audio</span>
                </div>
                <span>·</span>
                <div className="flex items-center gap-1.5">
                  <kbd className="rounded-md bg-[var(--surface-high)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--ink)]">
                    Klik Kata
                  </kbd>
                  <span>Ubah ejaan</span>
                </div>
                <span>·</span>
                <div className="flex items-center gap-1.5">
                  <kbd className="rounded-md bg-[var(--surface-high)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--ink)]">
                    Esc
                  </kbd>
                  <span>Tutup layar penuh</span>
                </div>
              </div>
            </main>
          ) : mode === 'teleprompter' ? (
            <main className="relative z-10 w-full flex-1">
              <TeleprompterView
                paragraphs={displayParagraphs}
                theme={theme}
                onSwitchToDokumen={() => handleChangeMode('dokumen')}
              />
            </main>
          ) : (
            <main className="relative z-10 w-full flex-1">
              <KaraokeView
                theme={theme}
                onToggleTheme={handleToggleTheme}
                selectedLang={selectedLang}
                onSelectLang={setSelectedLang}
                readingStyle={readingStyle}
                onToggleReadingStyle={() =>
                  setReadingStyle((prev) => (prev === 'santai' ? 'rapi' : 'santai'))
                }
                protectEntities={protectEntities}
                onToggleProtectEntities={() => setProtectEntities((v) => !v)}
                convertEnglishInMixed={convertEnglishInMixed}
                onToggleConvertEnglishInMixed={() => setConvertEnglishInMixed((v) => !v)}
                customDict={customDict}
                onSaveCustomWord={handleSaveCustomWord}
                onResetCustomWord={handleResetCustomWord}
                onClearAllCustomDict={handleClearAllCustomDict}
                onExportCustomDict={handleExportCustomDict}
                onSpeakWord={handleSpeakWord}
                restoredHistory={restoredHistory}
                onRecordHistory={handleRecordKaraokeHistory}
                spotifyProfile={spotify.profile}
                isSpotifyConfigured={spotify.isConfigured}
                isSpotifyConnected={spotify.isConnected}
                isSpotifyPremium={spotify.isPremium}
                spotifyCurrentlyPlaying={spotify.currentlyPlaying}
                onConnectSpotify={spotify.connectSpotify}
                onRefreshSpotifyPlaying={spotify.refreshCurrentlyPlaying}
                followSpotifyNonce={followSpotifyNonce}
                onStageFullscreenChange={setKaraokeStageFullscreen}
                onSwitchToTeleprompter={() => handleChangeMode('teleprompter')}
              />
            </main>
          )}

          {!hideGlobalNav ? (
            <MobileBottomNav
              mode={mode}
              onChangeMode={handleChangeMode}
              historyCount={historyItems.length}
              onOpenHistory={() => setHistoryOpen(true)}
            />
          ) : null}
        </>
      )}

      <HistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        items={historyItems}
        onSelect={handleSelectHistory}
        onDelete={handleDeleteHistory}
        onClearAll={handleClearHistory}
      />
    </div>
  );
}
