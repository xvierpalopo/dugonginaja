'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import { ChevronDown, Delete, SpellCheck } from 'lucide-react';
import { QUICK_EXAMPLES } from '@/lib/languages';
import { tokenizeParagraphs } from '@/lib/g2p/tokenizer';
import type { SourceLanguageSelection, SourceToken } from '@/lib/types';

interface SourcePaneProps {
  text: string;
  onChangeText: (value: string) => void;
  selectedLang: SourceLanguageSelection;
  onSelectExample: (lang: SourceLanguageSelection, text: string) => void;
  detectedLabel: string;
  sourceParagraphs: SourceToken[][];
  hoveredWordIdx: number | null;
  onHoverWord: (wordIdx: number | null) => void;
  wordCount: number;
  isProcessing: boolean;
}

export default function SourcePane({
  text,
  onChangeText,
  selectedLang,
  onSelectExample,
  detectedLabel,
  sourceParagraphs,
  hoveredWordIdx,
  onHoverWord,
  wordCount,
  isProcessing,
}: SourcePaneProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const mirrorRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const fallbackTokens = useMemo(() => tokenizeParagraphs(text), [text]);
  const paragraphs = sourceParagraphs.length > 0 ? sourceParagraphs : fallbackTokens.paragraphs;
  const charCount = text.length;
  const fallbackWords = text.trim() ? text.trim().split(/\s+/).length : 0;
  const displayWords = wordCount > 0 ? wordCount : fallbackWords;

  const syncScroll = useCallback(() => {
    if (textareaRef.current && mirrorRef.current) {
      mirrorRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  }, []);

  useEffect(() => {
    syncScroll();
  }, [text, syncScroll]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handleTextareaMouseMove = (e: React.MouseEvent<HTMLTextAreaElement>) => {
    const clientX = e.clientX;
    const clientY = e.clientY;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);

    rafRef.current = requestAnimationFrame(() => {
      const mirror = mirrorRef.current;
      if (!mirror) return;
      const spans = mirror.querySelectorAll<HTMLElement>('[data-word-idx]');
      let found: number | null = null;
      for (let i = 0; i < spans.length; i++) {
        const rect = spans[i].getBoundingClientRect();
        if (
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          const val = spans[i].dataset.wordIdx;
          if (val !== undefined) {
            found = Number(val);
            break;
          }
        }
      }
      onHoverWord(found);
    });
  };

  return (
    <section
      aria-label="Panel Teks Asli"
      className="flex min-h-[240px] flex-col bg-transparent lg:min-h-[540px]"
    >
      {/* Top meta bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-low)] px-5 py-3.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 text-[11px] font-bold tracking-[0.06em] text-[#0E6370] uppercase dark:text-[#F8FAFC]">
            Teks Asli
          </span>
          {selectedLang === 'auto' && detectedLabel && text.trim() ? (
            <span className="bg-[var(--border)] text-[var(--ink-muted)] font-mono text-[11px] px-2 py-0.5 rounded truncate">
              Terdeteksi: {detectedLabel}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label className="relative inline-flex items-center">
            <select
              aria-label="Coba contoh teks"
              value=""
              onChange={(e) => {
                const picked = QUICK_EXAMPLES.find((ex) => ex.id === e.target.value);
                if (picked) onSelectExample(picked.lang, picked.text);
              }}
              className="appearance-none h-7 pl-2.5 pr-6 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[11.5px] text-[var(--ink-muted)] hover:text-[var(--ink)] focus:outline-none cursor-pointer transition-colors"
            >
              <option value="" disabled>
                Coba contoh teks
              </option>
              {QUICK_EXAMPLES.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.label}
                </option>
              ))}
            </select>
            <ChevronDown
              size={12}
              strokeWidth={1.75}
              className="pointer-events-none absolute right-1.5 text-[var(--ink-muted)]"
            />
          </label>

          {text ? (
            <button
              type="button"
              onClick={() => onChangeText('')}
              title="Hapus teks"
              className="text-[12px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] transition-colors inline-flex items-center gap-1 cursor-pointer"
            >
              <Delete size={14} strokeWidth={1.75} />
              <span>Hapus</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Editorial Input Canvas + Bottom Metadata */}
      <div className="p-4 sm:p-6 flex-1 flex flex-col justify-between">
        <div className="relative flex-1 min-h-[190px] sm:min-h-[240px]">
          <div
            ref={mirrorRef}
            aria-hidden="true"
            className="absolute inset-0 text-[16px] leading-[1.7] tracking-[-0.005em] font-sans whitespace-pre-wrap break-words overflow-y-auto pointer-events-none select-none text-transparent"
          >
            {paragraphs.map((tokens, pIdx) => (
              <span key={`mp-${pIdx}`}>
                {tokens.map((tok, tIdx) => {
                  if (tok.kind === 'word' && tok.wordIndex !== null) {
                    const isHighlighted = hoveredWordIdx === tok.wordIndex;
                    return (
                      <span
                        key={`mw-${pIdx}-${tok.wordIndex}`}
                        data-word-idx={tok.wordIndex}
                        className={`rounded transition-colors ${
                          isHighlighted
                            ? 'bg-[var(--accent-tint)]'
                            : ''
                        }`}
                      >
                        {tok.text}
                      </span>
                    );
                  }
                  return <span key={`mnw-${pIdx}-${tIdx}`}>{tok.text}</span>;
                })}
                {pIdx < paragraphs.length - 1 ? '\n' : null}
              </span>
            ))}
          </div>

          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => onChangeText(e.target.value)}
            onScroll={syncScroll}
            onMouseMove={handleTextareaMouseMove}
            onMouseLeave={() => onHoverWord(null)}
            spellCheck={false}
            placeholder="Ketik atau tempel teks bahasa asing di sini..."
            aria-label="Masukkan teks bahasa asing"
            className="dugong-textarea relative z-10 w-full h-full min-h-[190px] sm:min-h-[240px] resize-none text-[16px] leading-[1.7] tracking-[-0.005em] font-sans bg-transparent text-[var(--ink)] caret-[var(--accent)] focus:outline-none overflow-y-auto selection:bg-[var(--accent-tint)]"
          />
        </div>

        {/* Left pane counter metadata */}
        <div className="pt-5 flex items-center justify-between text-[var(--ink-muted)] font-mono text-[12px] select-none border-t border-[var(--border)]/50 mt-4">
          <div className="flex items-center gap-2">
            <span>{displayWords} kata</span>
            <span>·</span>
            <span>{charCount} karakter</span>
          </div>
          <div className="flex items-center gap-1.5 font-sans text-[11px] font-medium">
            <SpellCheck size={14} strokeWidth={1.75} />
            <span>{isProcessing ? 'Memproses...' : 'Sinkronisasi instan'}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
