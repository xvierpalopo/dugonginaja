'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, ChevronDown, SlidersHorizontal } from 'lucide-react';
import {
  SOURCE_LANGUAGE_CHOICES,
  TARGET_SCRIPT_CHOICES,
  isValidTargetScript,
} from '@/lib/languages';
import {
  SORAMIMI_TARGET_CHOICES,
  isValidSoramimiLang,
} from '@dugongin/phonetic-engine/phonetics/soramimi';
import { PRESS_SCALE } from '@/lib/motion';
import type { SoramimiTargetLang, SourceLanguageSelection } from '@/lib/types';
import { useSoramimi } from '@/hooks/useSoramimi';
import { useSpeechControls } from '@/hooks/useSpeechControls';
import { useTranslations } from '@/hooks/useTranslations';
import { TriggerPopover } from './MotionPrimitives';
import OutputPane from './OutputPane';
import { useDocument } from './providers/DocumentProvider';
import { usePreferences } from './providers/PreferencesProvider';
import SourcePane from './SourcePane';

const SORAMIMI_QUICK_EXAMPLES: Array<{
  id: string;
  label: string;
  sourceLang: SourceLanguageSelection;
  targetLang: SoramimiTargetLang;
  text: string;
}> = [
  {
    id: 'sm-ayam-en',
    label: '“ayam sayur” → Inggris',
    sourceLang: 'id',
    targetLang: 'en',
    text: 'ayam sayur',
  },
  {
    id: 'sm-aku-ko',
    label: '“aku sayang kamu” → Korea',
    sourceLang: 'id',
    targetLang: 'ko',
    text: 'aku sayang kamu',
  },
  {
    id: 'sm-aku-ja',
    label: '“aku sayang kamu” → Jepang',
    sourceLang: 'id',
    targetLang: 'ja',
    text: 'aku sayang kamu',
  },
];

/** `/teks`: source / output panes (Mode Dokumen), extracted from the old Workspace. */
export default function TeksView() {
  const [teksSettingsOpen, setTeksSettingsOpen] = useState<boolean>(false);
  const teksSettingsRef = useRef<HTMLDivElement | null>(null);
  const teksSettingsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [focusMode, setFocusMode] = useState<boolean>(false);
  const [hoveredWordIdx, setHoveredWordIdx] = useState<number | null>(null);

  const {
    selectedLang,
    setSelectedLang,
    readingStyle,
    setReadingStyle,
    targetScript,
    changeTargetScript,
    displayMode,
    setDisplayMode,
    soramimiTargetLang,
    setSoramimiTargetLang,
    protectEntities,
    toggleProtectEntities,
    convertEnglishInMixed,
    toggleConvertEnglishInMixed,
    showTranslation,
    toggleShowTranslation,
    translationTargetLang,
    setTranslationTargetLang,
    customDict,
    saveCustomWord,
    resetCustomWord,
    clearAllCustomDict,
    exportCustomDict,
  } = usePreferences();
  const { text, setText, result, displayParagraphs, isProcessing } = useDocument();

  const rawTextLines = useMemo(() => text.replace(/\r\n/g, '\n').split('\n'), [text]);
  const isSoramimi = displayMode === 'soramimi';
  const soramimi = useSoramimi(
    isSoramimi,
    rawTextLines,
    selectedLang,
    soramimiTargetLang,
    convertEnglishInMixed
  );

  const sourceBlockLines = useMemo(
    () =>
      isSoramimi
        ? rawTextLines
        : result.sourceParagraphs.map((tokens) =>
            tokens.map((tok) => tok.text).join('').trim()
          ),
    [isSoramimi, rawTextLines, result.sourceParagraphs]
  );
  const {
    translations,
    status: translationStatus,
    error: translationError,
  } = useTranslations(
    showTranslation,
    sourceBlockLines,
    selectedLang,
    translationTargetLang
  );
  const {
    speechState,
    speed,
    setSpeed,
    speechSupported,
    togglePlay: handleTogglePlaySpeech,
    stop: handleStopSpeech,
    speakWord: handleSpeakWord,
  } = useSpeechControls();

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
      if (e.key === 'Escape') setFocusMode(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusMode]);

  return (
    <main className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 pt-6 pb-[calc(10rem+env(safe-area-inset-bottom,0px))] sm:px-6 md:pb-28">
          {/* Compact Ocean Glass Control Strip */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex max-w-full flex-wrap items-center gap-2">
              {/* Output mode switcher: Cara Baca vs Plesetan (Soramimi) */}
              <div
                role="group"
                aria-label="Mode tampilan hasil"
                className="ocean-glass inline-flex shrink-0 items-center rounded-full p-1"
              >
                <motion.button
                  type="button"
                  data-testid="teks-mode-reading"
                  whileTap={{ scale: PRESS_SCALE }}
                  aria-pressed={!isSoramimi}
                  onClick={() => setDisplayMode('reading')}
                  className={`ocean-pill-btn cursor-pointer px-3 py-1 text-xs font-semibold transition-[transform,color,background-color] duration-150 ease-[cubic-bezier(0,0,0.2,1)] motion-reduce:transition-none ${
                    !isSoramimi
                      ? 'ocean-active-pill'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  Cara Baca
                </motion.button>
                <motion.button
                  type="button"
                  data-testid="teks-mode-soramimi"
                  whileTap={{ scale: PRESS_SCALE }}
                  aria-pressed={isSoramimi}
                  onClick={() => setDisplayMode('soramimi')}
                  className={`ocean-pill-btn cursor-pointer px-3 py-1 text-xs font-semibold transition-[transform,color,background-color] duration-150 ease-[cubic-bezier(0,0,0.2,1)] motion-reduce:transition-none ${
                    isSoramimi
                      ? 'ocean-active-pill'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  Plesetan
                </motion.button>
              </div>

              <div className="ocean-glass flex w-full items-center gap-1.5 rounded-full px-2.5 py-1.5 sm:w-auto">
                <label className="relative inline-flex min-w-0 flex-1 items-center sm:flex-none">
                  <span className="sr-only">Bahasa sumber</span>
                  <select
                    aria-label="Bahasa sumber"
                    value={selectedLang}
                    onChange={(e) => {
                      setSelectedLang(e.target.value as SourceLanguageSelection);
                      setHoveredWordIdx(null);
                    }}
                    className="w-full cursor-pointer appearance-none truncate rounded-full bg-[var(--surface-low)] py-1.5 pr-7 pl-3.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--surface-high)] focus:outline-none"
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

                {isSoramimi ? (
                  <label className="relative inline-flex min-w-0 flex-1 items-center sm:flex-none">
                    <span className="sr-only">Bahasa target plesetan</span>
                    <select
                      aria-label="Bahasa target plesetan"
                      data-testid="teks-soramimi-target-select"
                      value={soramimiTargetLang}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (isValidSoramimiLang(val)) {
                          setSoramimiTargetLang(val);
                        }
                      }}
                      className="w-full cursor-pointer appearance-none truncate rounded-full bg-[var(--surface-low)] py-1.5 pr-7 pl-3.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--surface-high)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E6370] dark:focus-visible:outline-[#38BDF8]"
                    >
                      {SORAMIMI_TARGET_CHOICES.map((opt) => (
                        <option key={opt.id} value={opt.id}>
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
                ) : (
                  <label className="relative inline-flex min-w-0 flex-1 items-center sm:flex-none">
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
                      className="w-full cursor-pointer appearance-none truncate rounded-full bg-[var(--surface-low)] py-1.5 pr-7 pl-3.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--surface-high)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E6370] dark:focus-visible:outline-[#38BDF8]"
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
                )}
              </div>
            </div>

            <div ref={teksSettingsRef} className="relative">
              <motion.button
                ref={teksSettingsTriggerRef}
                type="button"
                whileTap={{ scale: PRESS_SCALE }}
                onClick={() => setTeksSettingsOpen((v) => !v)}
                aria-expanded={teksSettingsOpen}
                aria-haspopup="dialog"
                className={`ocean-glass ocean-pill-btn inline-flex h-10 cursor-pointer items-center gap-2 px-4 text-xs font-semibold transition-[transform,opacity,color,background-color,border-color] duration-150 ease-[cubic-bezier(0,0,0.2,1)] motion-reduce:transition-none ${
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
                className="fixed inset-x-3 top-auto z-40 mt-2 max-h-[min(70dvh,520px)] max-w-[calc(100vw-24px)] space-y-3 overflow-y-auto rounded-3xl border border-[var(--border)] bg-[#FFFDF9]/98 p-4 shadow-2xl backdrop-blur-2xl sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:w-[304px] dark:border-white/15 dark:bg-[#0B0D13]/96"
              >
                <fieldset className="space-y-1.5">
                  <legend className="mb-1.5 text-[11px] font-bold tracking-wide text-[#0E6370] uppercase dark:text-[#F8FAFC]">
                    Ditulis dengan huruf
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
                    <span>Biarkan nama &amp; merek apa adanya</span>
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
                    <span>Ubah juga kata Inggris di teks campuran</span>
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                        convertEnglishInMixed
                          ? 'bg-[#0D9488] dark:bg-[#38BDF8]'
                          : 'bg-[var(--border-strong)]'
                      }`}
                    />
                  </motion.button>

                  <motion.button
                    type="button"
                    whileTap={{ scale: PRESS_SCALE }}
                    aria-pressed={showTranslation}
                    onClick={toggleShowTranslation}
                    data-testid="teks-toggle-translation"
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-2xl bg-[var(--surface-low)] px-3 py-2 text-left text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
                  >
                    <span>Tampilkan Arti</span>
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                        showTranslation
                          ? 'bg-[#0D9488] dark:bg-[#38BDF8]'
                          : 'bg-[var(--border-strong)]'
                      }`}
                    />
                  </motion.button>

                  {showTranslation ? (
                    <div className="rounded-2xl bg-[var(--surface-low)] px-3 py-2">
                      <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                        Bahasa Arti
                      </p>
                      <div className="grid grid-cols-2 gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] p-0.5">
                        <button
                          type="button"
                          aria-pressed={translationTargetLang === 'id'}
                          onClick={() => setTranslationTargetLang('id')}
                          className={`cursor-pointer rounded-full py-1 text-[11px] font-semibold transition-colors ${
                            translationTargetLang === 'id'
                              ? 'ocean-active-pill'
                              : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                          }`}
                        >
                          Indonesia
                        </button>
                        <button
                          type="button"
                          aria-pressed={translationTargetLang === 'en'}
                          onClick={() => setTranslationTargetLang('en')}
                          className={`cursor-pointer rounded-full py-1 text-[11px] font-semibold transition-colors ${
                            translationTargetLang === 'en'
                              ? 'ocean-active-pill'
                              : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                          }`}
                        >
                          English
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </TriggerPopover>
            </div>
          </div>

          {isSoramimi ? (
            <div
              data-testid="soramimi-quick-examples"
              className="mb-3 flex flex-wrap items-center gap-1.5"
            >
              <span className="mr-1 text-[11px] font-medium text-[var(--ink-muted)]">
                Coba cepat:
              </span>
              {SORAMIMI_QUICK_EXAMPLES.map((ex) => (
                <motion.button
                  key={ex.id}
                  type="button"
                  data-testid={ex.id}
                  whileTap={{ scale: PRESS_SCALE }}
                  onClick={() => {
                    setSelectedLang(ex.sourceLang);
                    setSoramimiTargetLang(ex.targetLang);
                    setText(ex.text);
                    setHoveredWordIdx(null);
                  }}
                  className="cursor-pointer rounded-full border border-[var(--border)] bg-[var(--surface-low)] px-3 py-1 text-[11px] font-medium text-[var(--ink)] transition-[transform,color,background-color,border-color] duration-150 ease-[cubic-bezier(0,0,0.2,1)] motion-reduce:transition-none hover:border-[#0E6370]/45 hover:bg-[var(--surface-high)] dark:hover:border-[#38BDF8]/50"
                >
                  {ex.label}
                </motion.button>
              ))}
            </div>
          ) : null}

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
              showTranslation={showTranslation}
              translations={translations}
              translationStatus={translationStatus}
              translationError={translationError}
              displayMode={displayMode}
              soramimiTargetLang={soramimiTargetLang}
              soramimiLines={soramimi.lineResults}
              soramimiStatus={soramimi.status}
              soramimiError={soramimi.error}
              soramimiVariantIndex={soramimi.variantIndex}
              soramimiMaxVariants={soramimi.maxVariants}
              onCycleSoramimiVariant={soramimi.cycleVariant}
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
                showTranslation={showTranslation}
                translations={translations}
                translationStatus={translationStatus}
                translationError={translationError}
                displayMode={displayMode}
                soramimiTargetLang={soramimiTargetLang}
                soramimiLines={soramimi.lineResults}
                soramimiStatus={soramimi.status}
                soramimiError={soramimi.error}
                soramimiVariantIndex={soramimi.variantIndex}
                soramimiMaxVariants={soramimi.maxVariants}
                onCycleSoramimiVariant={soramimi.cycleVariant}
              />
            </div>
          )}

          <div className="mt-4 hidden flex-wrap items-center justify-center gap-4 text-[11px] font-medium text-[var(--ink-muted)] select-none md:flex">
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
    </main>
  );
}
