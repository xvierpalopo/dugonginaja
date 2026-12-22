'use client';

import { useEffect, useState } from 'react';
import { FileText } from 'lucide-react';
import { Mascot } from '@dugongin/mascot';
import { tokensToReadingLine } from '@/lib/export/subtitles';
import { useEngineEpoch } from '@/hooks/useEngineState';
import { runPhoneticPipelineViaWorker } from '@/lib/phonetic-worker';
import type { ReadingStyle, TargetScript } from '@/lib/types';

interface LyricsFallbackCardProps {
  title: string;
  artist: string;
  isLight: boolean;
  readingStyle: ReadingStyle;
  protectEntities: boolean;
  convertEnglishInMixed: boolean;
  targetScript: TargetScript;
  onPaste: () => void;
}

/**
 * Shown when every lyric tier came back empty: the song's own title/artist (with an
 * Easy Lyrics reading of the title) plus a one-click manual paste, never a spinner.
 */
export function LyricsFallbackCard({
  title,
  artist,
  isLight,
  readingStyle,
  protectEntities,
  convertEnglishInMixed,
  targetScript,
  onPaste,
}: LyricsFallbackCardProps) {
  const [reading, setReading] = useState('');
  const engineEpoch = useEngineEpoch();

  useEffect(() => {
    let cancelled = false;
    setReading('');
    if (!title.trim()) return;
    runPhoneticPipelineViaWorker(title, 'auto', {
      protectEntities,
      readingStyle,
      convertEnglishInMixed,
      targetScript,
    })
      .then((res) => {
        if (cancelled) return;
        const line = res.paragraphs.map((p) => tokensToReadingLine(p.tokens)).join(' ');
        setReading(line.trim());
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [title, readingStyle, protectEntities, convertEnglishInMixed, targetScript, engineEpoch]);

  return (
    <div
      data-testid="lyrics-fallback-card"
      className={`mx-auto flex w-full max-w-md flex-col items-center gap-3 rounded-3xl border px-6 py-8 text-center backdrop-blur-md ${
        isLight
          ? 'border-[#0E6370]/20 bg-white/70 text-[#071B2B]'
          : 'border-white/[0.08] bg-white/[0.04] text-[#F8FAFC]'
      }`}
    >
      <Mascot character="dugong" state="retry" size={104} />
      <p className="font-display text-xl font-bold">{title || 'Lagu'}</p>
      {artist ? (
        <p className={`text-sm ${isLight ? 'text-[#071B2B]/65' : 'text-[#94A3B8]'}`}>{artist}</p>
      ) : null}
      {reading && reading.toLowerCase() !== title.trim().toLowerCase() ? (
        <p
          className={`rounded-full px-3 py-1 text-sm font-semibold ${
            isLight ? 'bg-[#0E6370]/10 text-[#0E6370]' : 'bg-[#38BDF8]/10 text-[#38BDF8]'
          }`}
        >
          {reading}
        </p>
      ) : null}
      <p className={`text-xs ${isLight ? 'text-[#071B2B]/65' : 'text-[#94A3B8]'}`}>
        Lirik tersinkron belum ditemukan. Audio tetap bisa diputar.
      </p>
      <button
        type="button"
        onClick={onPaste}
        className={`ocean-pill-btn inline-flex h-11 cursor-pointer items-center gap-2 border whitespace-nowrap px-4 text-xs font-semibold ${
          isLight
            ? 'border-[#0E6370]/30 bg-[#0E6370]/10 text-[#0E6370] hover:bg-[#0E6370]/20'
            : 'border-[#38BDF8]/30 bg-[#38BDF8]/10 text-[#38BDF8] hover:bg-[#38BDF8]/20'
        }`}
      >
        <FileText size={14} />
        <span>Tempel Lirik Sendiri</span>
      </button>
    </div>
  );
}
