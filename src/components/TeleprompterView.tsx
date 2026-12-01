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

function renderCuePunctuation(text: string, breathCues: boolean) {
  if (!breathCues) return <span>{text}</span>;

  if (SENTENCE_END_RE.test(text)) {
    return (
      <span>
        {text}
        <span
          aria-hidden="true"
          className="font-mono text-[0.7em] font-bold text-[var(--accent)] mx-1.5 select-none"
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
          className="font-mono text-[0.7em] font-bold text-[var(--accent)] mx-1.5 select-none"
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
  onSwitchToDokumen,
}: TeleprompterViewProps) {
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
      className="relative flex h-[calc(100dvh-72px)] min-h-[540px] w-full flex-col overflow-hidden bg-[#071B2B] text-[#FFFDF9] select-none"
    >
      {/* Top Meta Information Strip */}
      <div className="z-20 shrink-0 px-3 pt-3 sm:px-6">
        <div className="ocean-glass-dark mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 rounded-full px-4 py-2">
          <div className="flex min-w-0 flex-col">
            <div className="flex items-center gap-2">
              <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-[#B9E4E8] shadow-[0_0_8px_#B9E4E8]" />
              <h1 className="truncate font-display text-sm font-bold text-[#FFFDF9]">
                Panggung Teleprompter
              </h1>
            </div>
            <div className="flex items-center gap-2 pl-4 font-mono text-[11px] text-[#B9E4E8]/75">
              <span>{wordCount} KATA</span>
              <span>·</span>
              <span>{segments.length} SEGMEN</span>
              <span>·</span>
              <span className="font-semibold text-[#B9E4E8]">PANDUAN BACA AKTIF</span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              aria-pressed={showOriginalRef}
              onClick={() => setShowOriginalRef((v) => !v)}
              className={`ocean-pill-btn cursor-pointer border px-3 py-1 text-xs font-semibold transition-colors ${
                showOriginalRef
                  ? 'border-[#B9E4E8]/40 bg-[#167D8D] text-[#FFFDF9]'
                  : 'border-[#B9E4E8]/20 bg-transparent text-[#B9E4E8]/80 hover:text-[#FFFDF9]'
              }`}
            >
              Teks Asli
            </button>
            <button
              type="button"
              onClick={onSwitchToDokumen}
              className="ocean-pill-btn flex cursor-pointer items-center gap-1.5 border border-[#B9E4E8]/20 bg-[#071B2B]/70 px-3 py-1 text-xs font-semibold text-[#FFFDF9] transition-colors hover:border-[#B9E4E8]/45"
              title="Sunting naskah di mode Teks"
            >
              <Edit3 size={13} strokeWidth={1.75} className="text-[#B9E4E8]" />
              <span>Sunting</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Viewport Area */}
      <div className="relative flex w-full flex-1 justify-center overflow-hidden">
        {/* Precision Left Timeline Track Indicator */}
        <div className="pointer-events-none absolute top-10 bottom-28 left-[max(24px,calc(50%-470px))] z-20 hidden w-6 flex-col items-center lg:flex">
          <span className="mb-6 -rotate-90 origin-center font-mono text-[10px] tracking-widest text-[#B9E4E8]/60 uppercase">
            PROGRES
          </span>
          <div className="relative w-1 flex-1 overflow-hidden rounded-full bg-[#B9E4E8]/15">
            <div
              className="w-full rounded-full bg-[#B9E4E8] transition-all duration-150"
              style={{ height: `${scrollPct}%` }}
            />
          </div>
          <span className="mt-3 font-mono text-[11px] font-semibold text-[#B9E4E8] tabular-nums">
            {scrollPct}%
          </span>
        </div>

        {/* Centered Optical Reading Band */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 z-10 flex h-[176px] w-[min(840px,94vw)] -translate-x-1/2 -translate-y-1/2 items-center justify-between rounded-3xl border border-[#B9E4E8]/20 bg-[#167D8D]/10 px-3 shadow-lg backdrop-blur-[2px]"
        >
          <div className="absolute top-0 bottom-0 left-0 w-1.5 rounded-l-3xl bg-[#B9E4E8]" />
          <Play size={14} className="ml-1 shrink-0 fill-current text-[#B9E4E8]" />
          <Play size={14} className="mr-1 shrink-0 rotate-180 fill-current text-[#B9E4E8]" />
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
              'linear-gradient(to bottom, rgba(0,0,0,0.28) 0%, rgba(0,0,0,0.28) 34%, rgba(0,0,0,1) 43%, rgba(0,0,0,1) 57%, rgba(0,0,0,0.28) 66%, rgba(0,0,0,0.28) 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, rgba(0,0,0,0.28) 0%, rgba(0,0,0,0.28) 34%, rgba(0,0,0,1) 43%, rgba(0,0,0,1) 57%, rgba(0,0,0,0.28) 66%, rgba(0,0,0,0.28) 100%)',
          }}
          className="z-10 h-full w-full cursor-pointer overflow-y-auto px-6 sm:px-14"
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
                <p className="mb-4 text-base text-[#B9E4E8]/80">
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
                        <p className="mb-1.5 text-xs leading-[1.45] italic text-[#B9E4E8]/75 sm:text-sm">
                          {seg.originalText}
                        </p>
                      ) : null}

                      <p
                        style={{ fontSize: `${fontSize}px`, lineHeight: 1.42 }}
                        className="break-words font-semibold tracking-[-0.02em] text-[#FFFDF9]"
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
                                {renderCuePunctuation(tok.text, breathCues)}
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
        className={`ocean-glass-dark fixed bottom-20 left-1/2 z-30 flex max-w-[96vw] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-full px-3.5 py-2 text-[#FFFDF9] transition-opacity duration-200 sm:gap-3 sm:px-4 md:bottom-6 ${
          isPlaying ? 'opacity-35 hover:opacity-100 focus-within:opacity-100' : 'opacity-100'
        }`}
      >
        <button
          type="button"
          disabled={!hasContent}
          onClick={() => setIsPlaying((p) => !p)}
          title="Mulai atau jeda teleprompter (Spasi)"
          aria-label={isPlaying ? 'Jeda teleprompter' : 'Mulai teleprompter'}
          className="ocean-pill-btn ocean-active-pill flex shrink-0 cursor-pointer items-center gap-2 px-4 py-1.5 text-xs font-semibold disabled:opacity-40"
        >
          {isPlaying ? (
            <>
              <Pause size={15} strokeWidth={1.75} className="fill-current" />
              <span>Jeda</span>
            </>
          ) : (
            <>
              <Play size={15} strokeWidth={1.75} className="fill-current" />
              <span>Putar</span>
            </>
          )}
          <kbd className="hidden rounded bg-[#B9E4E8]/20 px-1.5 py-0.5 font-mono text-[10px] tracking-wider text-[#FFFDF9] uppercase sm:inline-block">
            Spasi
          </kbd>
        </button>

        <button
          type="button"
          disabled={!hasContent}
          onClick={handleReset}
          title="Kembali ke awal bait (R)"
          aria-label="Reset teleprompter ke atas"
          className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium text-[#B9E4E8]/80 transition-colors hover:bg-[#167D8D]/25 hover:text-[#FFFDF9] disabled:opacity-40"
        >
          <RotateCcw size={15} strokeWidth={1.75} />
          <span className="hidden sm:inline">Ulang</span>
        </button>

        <span className="hidden h-6 w-px bg-[#B9E4E8]/20 sm:inline-block" aria-hidden="true" />

        {/* Speed Gauge */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSpeedLevel((s) => Math.max(1, s - 1))}
            aria-label="Kurangi kecepatan"
            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[#B9E4E8]/80 hover:bg-[#167D8D]/25 hover:text-[#FFFDF9]"
          >
            <Minus size={12} strokeWidth={1.75} />
          </button>
          <div className="flex flex-col items-center">
            <div className="flex items-center gap-1.5 text-[10px] text-[#B9E4E8]/75">
              <span>Kecepatan</span>
              <span className="font-mono font-semibold text-[#FFFDF9]">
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
              className="mt-0.5 h-1.5 w-20 cursor-pointer accent-[#B9E4E8] sm:w-24"
            />
          </div>
          <button
            type="button"
            onClick={() => setSpeedLevel((s) => Math.min(10, s + 1))}
            aria-label="Tambah kecepatan"
            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[#B9E4E8]/80 hover:bg-[#167D8D]/25 hover:text-[#FFFDF9]"
          >
            <Plus size={12} strokeWidth={1.75} />
          </button>
        </div>

        <span className="hidden h-6 w-px bg-[#B9E4E8]/20 sm:inline-block" aria-hidden="true" />

        {/* Font Size Scaler */}
        <div className="flex shrink-0 items-center rounded-full bg-[#071B2B]/70 p-0.5 ring-1 ring-[#B9E4E8]/20">
          <button
            type="button"
            onClick={() => setFontSize((sz) => Math.max(24, sz - 2))}
            aria-label="Perkecil ukuran huruf"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full font-mono text-[11px] font-semibold text-[#B9E4E8]/80 hover:bg-[#167D8D]/25 hover:text-[#FFFDF9]"
          >
            A−
          </button>
          <span className="px-1.5 font-mono text-[11px] font-medium text-[#FFFDF9] tabular-nums">
            {fontSize}px
          </span>
          <button
            type="button"
            onClick={() => setFontSize((sz) => Math.min(56, sz + 2))}
            aria-label="Perbesar ukuran huruf"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full font-mono text-[11px] font-semibold text-[#B9E4E8]/80 hover:bg-[#167D8D]/25 hover:text-[#FFFDF9]"
          >
            A+
          </button>
        </div>

        <span className="hidden h-6 w-px bg-[#B9E4E8]/20 md:inline-block" aria-hidden="true" />

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-pressed={breathCues}
            onClick={() => setBreathCues((b) => !b)}
            title="Aktifkan/nonaktifkan penanda jeda napas"
            className={`flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors ${
              breathCues
                ? 'bg-[#167D8D]/25 text-[#FFFDF9]'
                : 'text-[#B9E4E8]/75 hover:text-[#FFFDF9]'
            }`}
          >
            <span className="font-mono text-xs font-bold text-[#B9E4E8]">//</span>
            <span className="hidden md:inline">Jeda Napas</span>
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                breathCues ? 'bg-[#B9E4E8]' : 'bg-[#B9E4E8]/25'
              }`}
            />
          </button>

          <button
            type="button"
            aria-pressed={mirrorMode}
            onClick={() => setMirrorMode((m) => !m)}
            title="Mode Cermin untuk kaca teleprompter (M)"
            className={`flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors ${
              mirrorMode
                ? 'bg-[#167D8D] text-[#FFFDF9]'
                : 'text-[#B9E4E8]/75 hover:bg-[#167D8D]/25 hover:text-[#FFFDF9]'
            }`}
          >
            <FlipHorizontal2 size={15} strokeWidth={1.75} />
            <span className="hidden md:inline">Cermin</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            title="Mode Layar Penuh"
            aria-label="Mode Layar Penuh"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#B9E4E8]/80 transition-colors hover:bg-[#167D8D]/25 hover:text-[#FFFDF9]"
          >
            {isFullscreen ? (
              <Minimize2 size={15} strokeWidth={1.75} />
            ) : (
              <Maximize2 size={15} strokeWidth={1.75} />
            )}
          </button>
        </div>
      </aside>
    </section>
  );
}
