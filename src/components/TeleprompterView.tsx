'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Edit3,
  FlipHorizontal2,
  Maximize2,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
} from 'lucide-react';
import type { OutputToken, ParagraphResult } from '@/lib/types';

interface TeleprompterViewProps {
  paragraphs: ParagraphResult[];
  theme?: 'light' | 'dark';
  onSwitchToDokumen: () => void;
}

interface TeleprompterSegment {
  id: string;
  paragraphIndex: number;
  originalText: string;
  tokens: OutputToken[];
}

const SPEED_PX_PER_SEC: Record<number, number> = {
  1: 22,
  2: 34,
  3: 48,
  4: 64,
  5: 82,
  6: 100,
  7: 120,
  8: 142,
  9: 164,
  10: 188,
};

const SPEED_KPM: Record<number, number> = {
  1: 80,
  2: 100,
  3: 120,
  4: 140,
  5: 160,
  6: 180,
  7: 195,
  8: 210,
  9: 225,
  10: 240,
};

const SENTENCE_END_RE = /[.!?。！？]/;
const COMMA_RE = /[,、，]/;

function buildSegments(paragraphs: ParagraphResult[]): TeleprompterSegment[] {
  const segments: TeleprompterSegment[] = [];

  for (const para of paragraphs) {
    let currentTokens: OutputToken[] = [];
    let currentOrig: string[] = [];

    const flushSegment = () => {
      const orig = currentOrig.join('').trim();
      const hasWord = currentTokens.some((t) => t.kind === 'word');
      if (hasWord || orig.length > 0) {
        segments.push({
          id: `seg-${para.paragraphIndex}-${segments.length}`,
          paragraphIndex: para.paragraphIndex,
          originalText: orig,
          tokens: currentTokens,
        });
      }
      currentTokens = [];
      currentOrig = [];
    };

    for (const tok of para.tokens) {
      currentTokens.push(tok);
      if (tok.kind === 'word') {
        currentOrig.push(tok.word.sourceText);
      } else {
        currentOrig.push(tok.text);
        if (tok.kind === 'punct' && SENTENCE_END_RE.test(tok.text)) {
          flushSegment();
        }
      }
    }
    flushSegment();
  }

  return segments;
}

function renderCuePunctuation(text: string, breathCues: boolean, isLight: boolean) {
  if (!breathCues) return <span>{text}</span>;

  const cueColor = isLight ? 'text-[#0E6370]' : 'text-[#67E8F9]';

  if (SENTENCE_END_RE.test(text)) {
    return (
      <span>
        {text}
        <span
          aria-hidden="true"
          className={`font-mono text-[0.7em] font-bold ${cueColor} mx-1.5 select-none`}
        >
          //
        </span>
      </span>
    );
  }

  if (COMMA_RE.test(text)) {
    return (
      <span>
        {text}
        <span
          aria-hidden="true"
          className={`font-mono text-[0.7em] font-bold ${cueColor} mx-1.5 select-none`}
        >
          /
        </span>
      </span>
    );
  }

  return <span>{text}</span>;
}

export default function TeleprompterView({
  paragraphs,
  theme = 'light',
  onSwitchToDokumen,
}: TeleprompterViewProps) {
  const isLight = theme === 'light';
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedLevel, setSpeedLevel] = useState(4);
  const [fontSize, setFontSize] = useState(34);
  const [mirrorMode, setMirrorMode] = useState(false);
  const [breathCues, setBreathCues] = useState(true);
  const [showOriginalRef, setShowOriginalRef] = useState(true);
  const [scrollPct, setScrollPct] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const scrollPosRef = useRef(0);
  const lastFrameRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const segments = useMemo(() => buildSegments(paragraphs), [paragraphs]);
  const hasContent = segments.length > 0;
  const wordCount = useMemo(
    () =>
      paragraphs.reduce(
        (acc, p) => acc + p.tokens.filter((t) => t.kind === 'word').length,
        0
      ),
    [paragraphs]
  );

  const updateScrollPercentage = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
    const pct = Math.min(100, Math.max(0, Math.round((el.scrollTop / maxScroll) * 100)));
    setScrollPct(pct);
  }, []);

  const handleReset = useCallback(() => {
    setIsPlaying(false);
    scrollPosRef.current = 0;
    if (stageRef.current) {
      stageRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      setScrollPct(0);
    }
  }, []);

  const handleScrollSync = useCallback(() => {
    if (stageRef.current) {
      if (!isPlaying) {
        scrollPosRef.current = stageRef.current.scrollTop;
      }
      updateScrollPercentage();
    }
  }, [isPlaying, updateScrollPercentage]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      lastFrameRef.current = null;
      return;
    }

    const stage = stageRef.current;
    if (!stage) return;

    scrollPosRef.current = stage.scrollTop;
    lastFrameRef.current = null;

    const tick = (now: number) => {
      const el = stageRef.current;
      if (!el) return;

      if (lastFrameRef.current === null) {
        lastFrameRef.current = now;
      }
      const dt = Math.min(0.05, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;

      const pxPerSec = SPEED_PX_PER_SEC[speedLevel] ?? 64;
      const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
      const nextTop = scrollPosRef.current + pxPerSec * dt;

      if (nextTop >= maxScroll) {
        scrollPosRef.current = maxScroll;
        el.scrollTop = maxScroll;
        setScrollPct(100);
        setIsPlaying(false);
        return;
      }

      scrollPosRef.current = nextTop;
      el.scrollTop = nextTop;
      updateScrollPercentage();
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      lastFrameRef.current = null;
    };
  }, [isPlaying, speedLevel, updateScrollPercentage]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (hasContent) setIsPlaying((p) => !p);
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleReset();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSpeedLevel((s) => Math.min(10, s + 1));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSpeedLevel((s) => Math.max(1, s - 1));
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        setMirrorMode((m) => !m);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleReset, hasContent]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  return (
    <section
      aria-label="Mode Teleprompter"
      className={`relative flex h-[calc(100dvh-76px)] min-h-[540px] w-full flex-col overflow-hidden transition-colors duration-300 select-none ${
        isLight ? 'bg-[#FFFDF9] text-[#071B2B]' : 'bg-[#071B2B] text-[#FFFDF9]'
      }`}
    >
      {/* Subtle Ocean Ambient Glow */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
          isLight
            ? 'bg-[radial-gradient(circle_at_50%_42%,rgba(185,228,232,0.34)_0%,rgba(255,253,249,0)_66%)]'
            : 'bg-[radial-gradient(circle_at_50%_42%,rgba(22,125,141,0.20)_0%,rgba(7,27,43,0)_68%)]'
        }`}
      />

      {/* Minimal Top Meta & Quick Actions Strip */}
      <div className="relative z-20 shrink-0 px-4 pt-3 sm:px-6">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          <div
            className={`flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              isLight
                ? 'ocean-glass text-[#355365]'
                : 'ocean-glass-dark text-[#B9E4E8]/85'
            }`}
          >
            <span className="font-semibold text-[#167D8D] dark:text-[#67E8F9]">Naskah</span>
            <span aria-hidden="true" className="opacity-45">·</span>
            <span className="tabular-nums">{wordCount} kata</span>
            <span aria-hidden="true" className="hidden opacity-45 sm:inline">·</span>
            <span className="hidden tabular-nums sm:inline">{segments.length} segmen</span>
          </div>

          <div
            className={`flex shrink-0 items-center gap-1.5 rounded-full p-1 transition-colors ${
              isLight ? 'ocean-glass' : 'ocean-glass-dark'
            }`}
          >
            <button
              type="button"
              aria-pressed={showOriginalRef}
              onClick={() => setShowOriginalRef((v) => !v)}
              className={`cursor-pointer rounded-full px-3.5 py-1 text-xs font-semibold transition-all ${
                showOriginalRef
                  ? 'bg-[#167D8D] text-[#FFFDF9] shadow-sm'
                  : isLight
                    ? 'text-[#355365] hover:bg-[#167D8D]/10 hover:text-[#071B2B]'
                    : 'text-[#B9E4E8]/80 hover:bg-[#167D8D]/25 hover:text-[#FFFDF9]'
              }`}
            >
              Teks Asli
            </button>
            <button
              type="button"
              onClick={onSwitchToDokumen}
              className={`flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold transition-colors ${
                isLight
                  ? 'text-[#071B2B] hover:bg-[#167D8D]/10'
                  : 'text-[#FFFDF9] hover:bg-[#167D8D]/25'
              }`}
              title="Sunting naskah di mode Teks"
            >
              <Edit3
                size={13}
                strokeWidth={1.75}
                className={isLight ? 'text-[#0E6370]' : 'text-[#B9E4E8]'}
              />
              <span>Sunting</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Viewport Area */}
      <div className="relative flex w-full flex-1 justify-center overflow-hidden">
        {/* Precision Left Timeline Track Indicator */}
        <div className="pointer-events-none absolute top-10 bottom-28 left-[max(24px,calc(50%-470px))] z-20 hidden w-6 flex-col items-center lg:flex">
          <span
            className={`mb-6 -rotate-90 origin-center font-mono text-[10px] tracking-widest uppercase ${
              isLight ? 'text-[#0E6370]/65' : 'text-[#B9E4E8]/60'
            }`}
          >
            PROGRES
          </span>
          <div
            className={`relative w-1 flex-1 overflow-hidden rounded-full ${
              isLight ? 'bg-[#167D8D]/15' : 'bg-[#B9E4E8]/15'
            }`}
          >
            <div
              className={`w-full rounded-full transition-all duration-150 ${
                isLight ? 'bg-[#167D8D]' : 'bg-[#B9E4E8]'
              }`}
              style={{ height: `${scrollPct}%` }}
            />
          </div>
          <span
            className={`mt-3 font-mono text-[11px] font-semibold tabular-nums ${
              isLight ? 'text-[#0E6370]' : 'text-[#B9E4E8]'
            }`}
          >
            {scrollPct}%
          </span>
        </div>

        {/* Sleek Ocean Liquid Glass Focal Reading Guide */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute top-1/2 left-1/2 z-10 flex h-[170px] w-[min(830px,93vw)] -translate-x-1/2 -translate-y-1/2 items-center justify-between rounded-3xl px-2.5 backdrop-blur-[3px] transition-colors duration-300 ${
            isLight
              ? 'bg-white/60 ring-1 ring-[#167D8D]/18 shadow-[0_14px_40px_rgba(7,27,43,0.06)]'
              : 'bg-[#0C273D]/55 ring-1 ring-[#B9E4E8]/18 shadow-[0_14px_40px_rgba(0,0,0,0.28)]'
          }`}
        >
          <span
            className={`h-10 w-1 rounded-full ${
              isLight ? 'bg-[#167D8D]/70' : 'bg-[#67E8F9]/75'
            }`}
          />
          <span
            className={`h-10 w-1 rounded-full ${
              isLight ? 'bg-[#167D8D]/70' : 'bg-[#67E8F9]/75'
            }`}
          />
        </div>

        {/* Scrollable Stage (tap anywhere on touch screen to play/pause) */}
        <div
          ref={stageRef}
          onScroll={handleScrollSync}
          onClick={() => {
            if (hasContent) setIsPlaying((p) => !p);
          }}
          style={{
            maskImage:
              'linear-gradient(to bottom, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.28) 33%, rgba(0,0,0,1) 43%, rgba(0,0,0,1) 57%, rgba(0,0,0,0.28) 67%, rgba(0,0,0,0.22) 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.28) 33%, rgba(0,0,0,1) 43%, rgba(0,0,0,1) 57%, rgba(0,0,0,0.28) 67%, rgba(0,0,0,0.22) 100%)',
          }}
          className="relative z-10 h-full w-full cursor-pointer overflow-y-auto px-6 sm:px-14"
        >
          <div
            data-teleprompter-mirror={mirrorMode ? 'true' : 'false'}
            style={{
              transform: mirrorMode ? 'scaleX(-1)' : undefined,
            }}
            className="mx-auto max-w-[780px] py-[41vh] transition-transform duration-300"
          >
            {!hasContent ? (
              <div className="py-12 text-center">
                <p
                  className={`mb-4 text-base ${
                    isLight ? 'text-[#355365]' : 'text-[#B9E4E8]/80'
                  }`}
                >
                  Belum ada teks untuk ditampilkan di Teleprompter.
                </p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSwitchToDokumen();
                  }}
                  className="ocean-pill-btn ocean-active-pill h-9 cursor-pointer px-5 text-xs font-semibold"
                >
                  Kembali ke Teks
                </button>
              </div>
            ) : (
              <div className="flex flex-col">
                {segments.map((seg, idx) => {
                  const prevPara =
                    idx > 0 ? segments[idx - 1].paragraphIndex : seg.paragraphIndex;
                  const isNewParagraph = idx > 0 && seg.paragraphIndex !== prevPara;

                  return (
                    <div
                      key={seg.id}
                      className={`px-4 ${
                        isNewParagraph
                          ? 'mt-12'
                          : breathCues && idx > 0
                            ? 'mt-8'
                            : idx > 0
                              ? 'mt-5'
                              : ''
                      }`}
                    >
                      {showOriginalRef && seg.originalText ? (
                        <p
                          className={`mb-1.5 text-xs leading-[1.45] italic sm:text-sm ${
                            isLight ? 'text-[#4A6577]' : 'text-[#B9E4E8]/75'
                          }`}
                        >
                          {seg.originalText}
                        </p>
                      ) : null}

                      <p
                        style={{ fontSize: `${fontSize}px`, lineHeight: 1.42 }}
                        className={`break-words font-semibold tracking-[-0.02em] ${
                          isLight ? 'text-[#071B2B]' : 'text-[#FFFDF9]'
                        }`}
                      >
                        {seg.tokens.map((tok, tIdx) => {
                          if (tok.kind === 'word') {
                            const nextTok = seg.tokens[tIdx + 1];
                            const needsVisualGap = nextTok?.kind === 'word';
                            return (
                              <span
                                key={`tp-w-${seg.id}-${tok.word.wordIndex}-${tIdx}`}
                                className={needsVisualGap ? 'mr-2' : undefined}
                              >
                                {tok.word.readingText}
                              </span>
                            );
                          }
                          if (tok.kind === 'punct') {
                            return (
                              <span key={`tp-p-${seg.id}-${tIdx}`}>
                                {renderCuePunctuation(tok.text, breathCues, isLight)}
                              </span>
                            );
                          }
                          return <span key={`tp-s-${seg.id}-${tIdx}`}>{tok.text}</span>;
                        })}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Floating Bottom Presenter Control Dock */}
      <aside
        aria-label="Kontrol Teleprompter"
        className={`fixed bottom-20 left-1/2 z-30 flex w-max max-w-[96vw] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 rounded-3xl px-3 py-2 transition-all duration-200 md:bottom-5 md:flex-nowrap md:gap-2 md:rounded-full md:px-4 ${
          isLight
            ? 'ocean-glass text-[#071B2B] shadow-[0_14px_38px_rgba(7,27,43,0.12)]'
            : 'ocean-glass-dark text-[#FFFDF9] shadow-[0_14px_38px_rgba(0,0,0,0.38)]'
        } ${isPlaying ? 'opacity-40 hover:opacity-100 focus-within:opacity-100' : 'opacity-100'}`}
      >
        <button
          type="button"
          disabled={!hasContent}
          onClick={() => setIsPlaying((p) => !p)}
          title="Mulai atau jeda teleprompter (Spasi)"
          aria-label={isPlaying ? 'Jeda teleprompter' : 'Mulai teleprompter'}
          className="ocean-pill-btn ocean-active-pill flex shrink-0 cursor-pointer items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold disabled:opacity-40"
        >
          {isPlaying ? (
            <>
              <Pause size={14} strokeWidth={1.75} className="fill-current" />
              <span>Jeda</span>
            </>
          ) : (
            <>
              <Play size={14} strokeWidth={1.75} className="fill-current" />
              <span>Putar</span>
            </>
          )}
          <kbd className="hidden rounded bg-white/20 px-1.5 py-0.5 font-mono text-[10px] tracking-wider text-[#FFFDF9] uppercase lg:inline-block">
            Spasi
          </kbd>
        </button>

        <button
          type="button"
          disabled={!hasContent}
          onClick={handleReset}
          title="Kembali ke awal bait (R)"
          aria-label="Reset teleprompter ke atas"
          className={`flex shrink-0 cursor-pointer items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-40 ${
            isLight
              ? 'text-[#355365] hover:bg-[#167D8D]/12 hover:text-[#071B2B]'
              : 'text-[#B9E4E8]/80 hover:bg-[#167D8D]/25 hover:text-[#FFFDF9]'
          }`}
        >
          <RotateCcw size={14} strokeWidth={1.75} />
          <span className="hidden sm:inline">Ulang</span>
        </button>

        <span
          className={`hidden h-5 w-px md:inline-block ${
            isLight ? 'bg-[#167D8D]/20' : 'bg-[#B9E4E8]/20'
          }`}
          aria-hidden="true"
        />

        {/* Speed Gauge */}
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setSpeedLevel((s) => Math.max(1, s - 1))}
            aria-label="Kurangi kecepatan"
            className={`inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full transition-colors ${
              isLight
                ? 'text-[#355365] hover:bg-[#167D8D]/12 hover:text-[#071B2B]'
                : 'text-[#B9E4E8]/80 hover:bg-[#167D8D]/25 hover:text-[#FFFDF9]'
            }`}
          >
            <Minus size={12} strokeWidth={1.75} />
          </button>
          <div className="flex flex-col items-center">
            <div
              className={`flex items-center gap-1 text-[10px] ${
                isLight ? 'text-[#4A6577]' : 'text-[#B9E4E8]/75'
              }`}
            >
              <span className="hidden lg:inline">Kecepatan</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  isLight ? 'text-[#071B2B]' : 'text-[#FFFDF9]'
                }`}
              >
                {SPEED_KPM[speedLevel] ?? 140} KPM
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              step={1}
              value={speedLevel}
              onChange={(e) => setSpeedLevel(Number(e.target.value))}
              aria-label="Kecepatan gulir teleprompter"
              className={`mt-0.5 h-1.5 w-16 cursor-pointer sm:w-20 ${
                isLight ? 'accent-[#167D8D]' : 'accent-[#B9E4E8]'
              }`}
            />
          </div>
          <button
            type="button"
            onClick={() => setSpeedLevel((s) => Math.min(10, s + 1))}
            aria-label="Tambah kecepatan"
            className={`inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full transition-colors ${
              isLight
                ? 'text-[#355365] hover:bg-[#167D8D]/12 hover:text-[#071B2B]'
                : 'text-[#B9E4E8]/80 hover:bg-[#167D8D]/25 hover:text-[#FFFDF9]'
            }`}
          >
            <Plus size={12} strokeWidth={1.75} />
          </button>
        </div>

        <span
          className={`hidden h-5 w-px md:inline-block ${
            isLight ? 'bg-[#167D8D]/20' : 'bg-[#B9E4E8]/20'
          }`}
          aria-hidden="true"
        />

        {/* Font Size Scaler */}
        <div
          className={`flex shrink-0 items-center rounded-full p-0.5 ring-1 ${
            isLight
              ? 'bg-white/75 ring-[#167D8D]/20'
              : 'bg-[#071B2B]/65 ring-[#B9E4E8]/20'
          }`}
        >
          <button
            type="button"
            onClick={() => setFontSize((sz) => Math.max(24, sz - 2))}
            aria-label="Perkecil ukuran huruf"
            className={`flex h-6 w-6 cursor-pointer items-center justify-center rounded-full font-mono text-[11px] font-semibold transition-colors ${
              isLight
                ? 'text-[#355365] hover:bg-[#167D8D]/12 hover:text-[#071B2B]'
                : 'text-[#B9E4E8]/80 hover:bg-[#167D8D]/25 hover:text-[#FFFDF9]'
            }`}
          >
            A−
          </button>
          <span
            className={`px-1.5 font-mono text-[11px] font-medium tabular-nums ${
              isLight ? 'text-[#071B2B]' : 'text-[#FFFDF9]'
            }`}
          >
            {fontSize}px
          </span>
          <button
            type="button"
            onClick={() => setFontSize((sz) => Math.min(56, sz + 2))}
            aria-label="Perbesar ukuran huruf"
            className={`flex h-6 w-6 cursor-pointer items-center justify-center rounded-full font-mono text-[11px] font-semibold transition-colors ${
              isLight
                ? 'text-[#355365] hover:bg-[#167D8D]/12 hover:text-[#071B2B]'
                : 'text-[#B9E4E8]/80 hover:bg-[#167D8D]/25 hover:text-[#FFFDF9]'
            }`}
          >
            A+
          </button>
        </div>

        <span
          className={`hidden h-5 w-px md:inline-block ${
            isLight ? 'bg-[#167D8D]/20' : 'bg-[#B9E4E8]/20'
          }`}
          aria-hidden="true"
        />

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-pressed={breathCues}
            onClick={() => setBreathCues((b) => !b)}
            title="Aktifkan atau nonaktifkan penanda jeda napas"
            className={`flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors ${
              breathCues
                ? 'bg-[#167D8D] text-[#FFFDF9]'
                : isLight
                  ? 'text-[#355365] hover:bg-[#167D8D]/12 hover:text-[#071B2B]'
                  : 'text-[#B9E4E8]/75 hover:bg-[#167D8D]/25 hover:text-[#FFFDF9]'
            }`}
          >
            <span
              className={`font-mono text-xs font-bold ${
                breathCues
                  ? 'text-[#FFFDF9]'
                  : isLight
                    ? 'text-[#0E6370]'
                    : 'text-[#B9E4E8]'
              }`}
            >
              //
            </span>
            <span className="hidden md:inline">Jeda Napas</span>
          </button>

          <button
            type="button"
            aria-pressed={mirrorMode}
            onClick={() => setMirrorMode((m) => !m)}
            title="Mode Cermin untuk kaca teleprompter (M)"
            className={`flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors ${
              mirrorMode
                ? 'bg-[#167D8D] text-[#FFFDF9]'
                : isLight
                  ? 'text-[#355365] hover:bg-[#167D8D]/12 hover:text-[#071B2B]'
                  : 'text-[#B9E4E8]/75 hover:bg-[#167D8D]/25 hover:text-[#FFFDF9]'
            }`}
          >
            <FlipHorizontal2 size={14} strokeWidth={1.75} />
            <span className="hidden md:inline">Cermin</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            title="Mode Layar Penuh"
            aria-label="Mode Layar Penuh"
            className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-colors ${
              isLight
                ? 'text-[#355365] hover:bg-[#167D8D]/12 hover:text-[#071B2B]'
                : 'text-[#B9E4E8]/80 hover:bg-[#167D8D]/25 hover:text-[#FFFDF9]'
            }`}
          >
            {isFullscreen ? (
              <Minimize2 size={14} strokeWidth={1.75} />
            ) : (
              <Maximize2 size={14} strokeWidth={1.75} />
            )}
          </button>
        </div>
      </aside>
    </section>
  );
}
