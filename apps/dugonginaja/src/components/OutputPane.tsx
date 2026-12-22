'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Copy,
  Maximize2,
  Minimize2,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Square,
} from 'lucide-react';
import { formatParagraphsForCopy } from '@dugongin/phonetic-engine/ml/syllabifier';
import { getSoramimiTargetOption } from '@dugongin/phonetic-engine/phonetics/soramimi';
import { PRESS_SCALE, SUCCESS_PULSE_ANIMATE } from '@/lib/motion';
import type {
  AlignedWord,
  OutputDisplayMode,
  ParagraphResult,
  SoramimiLineResult,
  SoramimiTargetLang,
} from '@/lib/types';
import type { PlaybackSpeed, SpeechState } from '@/lib/speech';
import type { SoramimiStatus } from '@/hooks/useSoramimi';
import { BlurSwapIcon } from './MotionPrimitives';
import { practiceHrefFor } from '@/lib/cross-app';
import { WordOverridePopover } from './WordOverridePopover';

interface OutputPaneProps {
  paragraphs: ParagraphResult[];
  focusMode: boolean;
  onToggleFocusMode: () => void;
  hoveredWordIdx: number | null;
  onHoverWord: (wordIdx: number | null) => void;
  onSpeakWord: (word: string) => void;
  speechState: SpeechState;
  speed: PlaybackSpeed;
  onChangeSpeed: (speed: PlaybackSpeed) => void;
  onTogglePlay: () => void;
  onStopSpeech: () => void;
  speechSupported: boolean;
  isProcessing: boolean;
  customDictCount: number;
  onSaveCustomWord: (sourceText: string, customReading: string) => void;
  onResetCustomWord: (sourceText: string) => void;
  onClearAllCustomDict: () => void;
  onExportCustomDict: () => void;
  showTranslation?: boolean;
  translations?: string[];
  translationStatus?: 'idle' | 'loading' | 'ready' | 'fallback';
  translationError?: string | null;
  displayMode?: OutputDisplayMode;
  soramimiTargetLang?: SoramimiTargetLang;
  soramimiLines?: SoramimiLineResult[];
  soramimiStatus?: SoramimiStatus;
  soramimiError?: string | null;
  soramimiVariantIndex?: number;
  soramimiMaxVariants?: number;
  onCycleSoramimiVariant?: () => void;
}

export default function OutputPane({
  paragraphs,
  focusMode,
  onToggleFocusMode,
  hoveredWordIdx,
  onHoverWord,
  onSpeakWord,
  speechState,
  speed,
  onChangeSpeed,
  onTogglePlay,
  onStopSpeech,
  speechSupported,
  isProcessing,
  customDictCount,
  onSaveCustomWord,
  onResetCustomWord,
  onClearAllCustomDict,
  onExportCustomDict,
  showTranslation = false,
  translations = [],
  translationStatus = 'idle',
  translationError = null,
  displayMode = 'reading',
  soramimiTargetLang = 'en',
  soramimiLines = [],
  soramimiStatus = 'idle',
  soramimiError = null,
  soramimiVariantIndex = 0,
  soramimiMaxVariants = 0,
  onCycleSoramimiVariant,
}: OutputPaneProps) {
  const [copied, setCopied] = useState(false);
  const [editingWord, setEditingWord] = useState<{
    word: AlignedWord;
    rect: { top: number; left: number; width: number };
  } | null>(null);

  const isSoramimi = displayMode === 'soramimi';
  const soramimiOpt = getSoramimiTargetOption(soramimiTargetLang);
  const hasReadingContent = paragraphs.some((p) => p.tokens.some((t) => t.kind === 'word'));
  const hasSoramimiContent = soramimiLines.some((l) => l.candidates.length > 0);
  const hasContent = isSoramimi ? hasSoramimiContent : hasReadingContent;

  const pickSoramimiCandidate = (line: SoramimiLineResult | undefined) => {
    if (!line || line.candidates.length === 0) return null;
    return line.candidates[soramimiVariantIndex % line.candidates.length];
  };

  const inspectedWord = (() => {
    if (isSoramimi) return null;
    if (editingWord) return editingWord.word;
    if (hoveredWordIdx === null) return null;
    for (const para of paragraphs) {
      for (const tok of para.tokens) {
        if (tok.kind === 'word' && tok.word.wordIndex === hoveredWordIdx) {
          return tok.word;
        }
      }
    }
    return null;
  })();

  const handleCopy = async () => {
    const out = isSoramimi
      ? soramimiLines
          .map((line) => pickSoramimiCandidate(line)?.text ?? '')
          .join('\n')
      : formatParagraphsForCopy(paragraphs);
    if (!out.trim()) return;
    try {
      await navigator.clipboard.writeText(out);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <section
      aria-label={
        isSoramimi
          ? `Panel Plesetan (${soramimiOpt.label})`
          : 'Panel Cara Baca Bahasa Indonesia'
      }
      className={`flex flex-col overflow-hidden bg-transparent ${
        focusMode
          ? 'editor-card min-h-[calc(100dvh-160px)] rounded-3xl'
          : 'min-h-[240px] lg:min-h-[540px]'
      }`}
    >
      {/* Top meta bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-low)] px-5 py-3.5">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold tracking-[0.06em] text-[#0E6370] uppercase dark:text-[#F8FAFC]">
            {isSoramimi ? `Plesetan · ${soramimiOpt.shortLabel}` : 'Cara Baca'}
          </span>
          <span
            className="h-2 w-2 rounded-full bg-[#0D9488] dark:bg-[#38BDF8]"
            aria-hidden="true"
          />
        </div>
        {isSoramimi ? (
          <div className="flex items-center gap-2">
            {soramimiStatus === 'loading' ? (
              <span className="text-xs italic text-[var(--ink-muted)]">Mencari plesetan...</span>
            ) : soramimiMaxVariants > 1 && onCycleSoramimiVariant ? (
              <motion.button
                type="button"
                data-testid="soramimi-cycle-btn"
                whileTap={{ scale: PRESS_SCALE }}
                onClick={onCycleSoramimiVariant}
                className="ocean-pill-btn inline-flex cursor-pointer items-center gap-1.5 border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1 text-[11px] font-semibold text-[#0E6370] transition-[transform,color,background-color,border-color] duration-150 ease-[cubic-bezier(0,0,0.2,1)] motion-reduce:transition-none hover:border-[#0E6370]/50 dark:text-[#38BDF8] dark:hover:border-[#38BDF8]/50"
              >
                <RefreshCw size={11} strokeWidth={2} />
                <span>
                  Variasi Lain ({(soramimiVariantIndex % soramimiMaxVariants) + 1}/{soramimiMaxVariants})
                </span>
              </motion.button>
            ) : (
              <span className="text-xs italic text-[var(--ink-muted)]">
                Bisa tanpa internet
              </span>
            )}
          </div>
        ) : (
          <span className="text-xs italic text-[var(--ink-muted)]">
            {isProcessing ? 'Memproses...' : 'Ketuk kata untuk ubah ejaan'}
          </span>
        )}
      </div>

      {/* Body / Phonetic or Soramimi Output Display */}
      <div className="p-6 flex-1 flex flex-col justify-between overflow-y-auto">
        <div
          className={
            focusMode
              ? 'max-w-[740px] mx-auto w-full py-4 text-[21px] leading-[2.0]'
              : 'text-[18px] sm:text-[19px] leading-[2.05] tracking-normal select-text'
          }
        >
          {isSoramimi ? (
            soramimiStatus === 'error' ? (
              <p
                data-testid="soramimi-error"
                className="text-[14px] leading-[1.7] text-[var(--ink-muted)]"
              >
                {soramimiError || 'Kamus plesetan belum bisa dimuat.'} Coba ulangi atau pilih bahasa lain.
              </p>
            ) : !hasSoramimiContent ? (
              <p className="text-[15px] leading-[1.7] text-[var(--ink-muted)]">
                {soramimiStatus === 'loading'
                  ? `Menyiapkan kamus plesetan ${soramimiOpt.label}...`
                  : 'Ketik kata atau pilih contoh di atas untuk melihat plesetan bunyi ke bahasa pilihan.'}
              </p>
            ) : (
              soramimiLines.map((line, lIdx) => {
                const cand = pickSoramimiCandidate(line);
                if (!cand) {
                  return <div key={`sm-empty-${lIdx}`} className="mb-3 h-4" aria-hidden="true" />;
                }
                const translatedLine = showTranslation ? (translations[lIdx] ?? '') : '';
                return (
                  <div key={`sm-line-${lIdx}`} className="mb-4 last:mb-0">
                    <p
                      data-testid="soramimi-output-line"
                      className="break-words font-medium text-[var(--ink)]"
                    >
                      {cand.text}
                    </p>
                    {cand.reading ? (
                      <p
                        data-testid="soramimi-reading-line"
                        className="mt-0.5 text-[13.5px] leading-[1.5] text-[#0E6370] dark:text-[#38BDF8] break-words"
                      >
                        {cand.reading}
                      </p>
                    ) : null}
                    {showTranslation ? (
                      <p
                        data-testid="teks-translation-line"
                        className="mt-0.5 min-h-[1.5em] text-[13px] leading-[1.5] text-[var(--ink-muted)] opacity-85 break-words"
                      >
                        {translatedLine ||
                          (translationStatus === 'loading' ? 'Menerjemahkan...' : '')}
                      </p>
                    ) : null}
                  </div>
                );
              })
            )
          ) : !hasReadingContent ? (
            <p className="text-[15px] leading-[1.7] text-[var(--ink-muted)]">
              Cara baca bahasa Indonesia yang santai dan mudah diucapkan akan muncul di sini.
            </p>
          ) : (
            paragraphs.map((para, pIdx) => {
              const hasParaWords = para.tokens.some((t) => t.kind === 'word');
              const translatedLine = showTranslation ? (translations[pIdx] ?? '') : '';
              return (
                <div key={`p-${para.paragraphIndex}`} className="mb-4 last:mb-0">
                  <p className="break-words">
                    {para.tokens.map((tok, tIdx) => {
                      if (tok.kind !== 'word') {
                        return (
                          <span key={`nw-${para.paragraphIndex}-${tIdx}`}>
                            {tok.text}
                          </span>
                        );
                      }

                      const { word } = tok;
                      const nextTok = para.tokens[tIdx + 1];
                      const needsVisualGap = nextTok?.kind === 'word';
                      const isHighlighted = hoveredWordIdx === word.wordIndex;
                      const isBeingEdited = editingWord?.word.wordIndex === word.wordIndex;

                      return (
                        <span key={`wwrap-${para.paragraphIndex}-${word.wordIndex}-${tIdx}`}>
                          <span
                            data-output-word-idx={word.wordIndex}
                            onMouseEnter={() => onHoverWord(word.wordIndex)}
                            onMouseLeave={() => onHoverWord(null)}
                            onClick={(e) => {
                              const r = e.currentTarget.getBoundingClientRect();
                              setEditingWord({
                                word,
                                rect: {
                                  top: r.bottom,
                                  left: r.left,
                                  width: r.width,
                                },
                              });
                            }}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                const r = e.currentTarget.getBoundingClientRect();
                                setEditingWord({
                                  word,
                                  rect: {
                                    top: r.bottom,
                                    left: r.left,
                                    width: r.width,
                                  },
                                });
                              }
                            }}
                            title={`Asal: ${word.sourceText}`}
                            className={`inline rounded px-0.5 -mx-0.5 py-0.5 cursor-pointer transition-[color,background-color,box-shadow] duration-150 ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none ${
                              word.isCustomOverride
                                ? 'underline decoration-dotted decoration-[var(--accent)] underline-offset-4'
                                : ''
                            } ${
                              isBeingEdited || isHighlighted
                                ? 'bg-[var(--accent-tint)] text-[var(--accent-ink)] font-medium shadow-xs'
                                : 'hover:bg-[var(--border)]/70'
                            }`}
                          >
                            {word.readingText}
                          </span>
                          {needsVisualGap ? ' ' : null}
                        </span>
                      );
                    })}
                  </p>
                  {showTranslation && hasParaWords ? (
                    <p
                      data-testid="teks-translation-line"
                      className="mt-1 min-h-[1.5em] text-[13px] leading-[1.5] text-[var(--ink-muted)] opacity-85 break-words"
                    >
                      {translatedLine ||
                        (translationStatus === 'loading' ? 'Menerjemahkan...' : '')}
                    </p>
                  ) : null}
                </div>
              );
            })
          )}
          {showTranslation && hasContent && translationStatus === 'fallback' ? (
            <p
              data-testid="teks-translation-fallback"
              className="mt-3 text-[11.5px] italic text-[var(--ink-muted)] opacity-80"
            >
              {translationError || 'Arti belum tersedia sementara.'} Cara baca tetap berjalan normal.
            </p>
          ) : null}
        </div>

        {/* Quiet Inline Word Telemetry Tip */}
        {inspectedWord ? (
          <div className="mt-6 p-3 bg-[var(--surface)] rounded-lg border border-[var(--border)] flex items-center justify-between gap-3 text-[12.5px]">
            <div className="flex items-center gap-2 min-w-0">
              <SlidersHorizontal size={14} strokeWidth={1.75} className="text-[var(--accent)] shrink-0" />
              <span className="text-[var(--ink)] truncate">
                Kata terpilih: <strong className="font-semibold">{inspectedWord.readingText}</strong>
              </span>
              <span className="text-[11.5px] text-[var(--ink-muted)] truncate">
                Asal: {inspectedWord.sourceText}
              </span>
            </div>
            <span className="text-[11px] font-medium text-[var(--accent)] shrink-0">
              Ketuk untuk ubah
            </span>
          </div>
        ) : null}
      </div>

      <AnimatePresence>
        {editingWord ? (
          <WordOverridePopover
            key={`wov-${editingWord.word.wordIndex}-${editingWord.word.sourceText}`}
            sourceText={editingWord.word.sourceText}
            currentReading={editingWord.word.readingText}
            isCustomOverride={Boolean(editingWord.word.isCustomOverride)}
            practiceHref={practiceHrefFor(editingWord.word)}
            anchorRect={editingWord.rect}
            customDictCount={customDictCount}
            onSave={onSaveCustomWord}
            onResetWord={onResetCustomWord}
            onClearAllDict={onClearAllCustomDict}
            onExportDict={onExportCustomDict}
            onSpeakWord={onSpeakWord}
            onClose={() => setEditingWord(null)}
          />
        ) : null}
      </AnimatePresence>

      {/* Bottom Action Bar */}
      <div className="flex flex-nowrap items-center justify-between gap-2 overflow-x-auto border-t border-[var(--border)] bg-[var(--surface-low)] px-4 py-3 md:flex-wrap md:overflow-visible">
        {/* Audio Playback Controls (one horizontal chip bar with the utilities on phones) */}
        <div className="flex shrink-0 items-center gap-1.5">
          <motion.button
            type="button"
            disabled={!hasContent || !speechSupported}
            whileTap={{ scale: PRESS_SCALE }}
            onClick={speechState === 'playing' ? onStopSpeech : onTogglePlay}
            className={`ocean-pill-btn flex cursor-pointer items-center gap-2 px-4 py-1.5 text-xs font-semibold transition-[transform,opacity,color,background-color,border-color] duration-150 ease-[cubic-bezier(0,0,0.2,1)] motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-40 ${
              speechState === 'playing'
                ? 'ocean-active-pill'
                : 'border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink)] hover:border-[#0E6370]/45 dark:hover:border-[#38BDF8]/50'
            }`}
          >
            <BlurSwapIcon iconKey={speechState === 'playing' ? 'stop' : 'play'}>
              {speechState === 'playing' ? (
                <Square size={13} strokeWidth={1.75} className="fill-current" />
              ) : (
                <Play size={14} strokeWidth={1.75} className="fill-current text-[#0E6370] dark:text-[#38BDF8]" />
              )}
            </BlurSwapIcon>
            <span>{speechState === 'playing' ? 'Berhenti' : 'Dengarkan'}</span>
            <span className="rounded-full bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px] tabular-nums text-[var(--ink-muted)]">
              {speed.toFixed(1)}x
            </span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: PRESS_SCALE }}
            onClick={() => onChangeSpeed(speed === 1.0 ? 0.7 : 1.0)}
            title="Ubah kecepatan bicara (1.0x / 0.7x)"
            className="ocean-pill-btn flex h-8 cursor-pointer items-center justify-center border border-[var(--border)] bg-[var(--surface)] px-3 text-[11px] font-semibold tabular-nums text-[var(--ink-muted)] transition-colors hover:border-[#0E6370]/45 dark:hover:border-[#38BDF8]/50 hover:text-[var(--ink)]"
          >
            {speed === 1.0 ? '0.7x' : '1.0x'}
          </motion.button>
        </div>

        {/* Utilities: Salin, Layar Penuh */}
        <div className="flex shrink-0 items-center gap-1.5">
          <motion.button
            type="button"
            onClick={handleCopy}
            disabled={!hasContent}
            whileTap={{ scale: PRESS_SCALE }}
            animate={copied ? SUCCESS_PULSE_ANIMATE : { scale: 1, opacity: 1 }}
            className="ocean-pill-btn flex cursor-pointer items-center gap-1.5 border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[#0E6370]/45 dark:hover:border-[#38BDF8]/50 disabled:pointer-events-none disabled:opacity-40"
          >
            <BlurSwapIcon iconKey={copied ? 'check' : 'copy'}>
              {copied ? (
                <Check size={14} strokeWidth={1.75} className="text-[#0E6370] dark:text-[#38BDF8]" />
              ) : (
                <Copy size={14} strokeWidth={1.75} className="text-[var(--ink-muted)]" />
              )}
            </BlurSwapIcon>
            <span className={copied ? 'text-[#0E6370] dark:text-[#38BDF8]' : ''}>
              {copied ? 'Tersalin' : 'Salin'}
            </span>
          </motion.button>

          <motion.button
            type="button"
            aria-pressed={focusMode}
            whileTap={{ scale: PRESS_SCALE }}
            onClick={onToggleFocusMode}
            title={focusMode ? 'Keluar Layar Penuh (Esc)' : 'Layar Penuh'}
            className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border transition-colors ${
              focusMode
                ? 'ocean-active-pill border-transparent'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[#0E6370]/45 dark:hover:border-[#38BDF8]/50 hover:text-[var(--ink)]'
            }`}
          >
            <BlurSwapIcon iconKey={focusMode ? 'min' : 'max'}>
              {focusMode ? (
                <Minimize2 size={15} strokeWidth={1.75} />
              ) : (
                <Maximize2 size={15} strokeWidth={1.75} />
              )}
            </BlurSwapIcon>
          </motion.button>
        </div>
      </div>
    </section>
  );
}
