'use client';

import type { CSSProperties } from 'react';

interface SoundwaveRibbonProps {
  isPlaying: boolean;
  sourceLabel?: string;
}

const WAVE_BARS = Array.from({ length: 26 }, (_, idx) => {
  const normalized = Math.sin((idx / 25) * Math.PI);
  const heightPct = 36 + Math.round(normalized * 62);
  const duration = 0.78 + ((idx * 17) % 9) * 0.09;
  const delay = -((idx * 0.11) % 1.2);
  return {
    id: idx,
    heightPct,
    duration: `${duration.toFixed(2)}s`,
    delay: `${delay.toFixed(2)}s`,
  };
});

export function SoundwaveRibbon({ isPlaying, sourceLabel = 'Musik' }: SoundwaveRibbonProps) {
  return (
    <div
      className={`ocean-glass-dark mx-auto flex w-full max-w-2xl items-center justify-between gap-4 rounded-full px-4 py-2 text-[#FFFDF9] ${
        isPlaying ? 'visualizer-active' : 'visualizer-paused'
      }`}
      aria-label={isPlaying ? 'Visualizer audio aktif' : 'Visualizer audio dijeda'}
    >
      <div className="flex shrink-0 items-center gap-2">
        <span
          className={`h-2 w-2 rounded-full transition-colors duration-300 ${
            isPlaying ? 'bg-[#B9E4E8] shadow-[0_0_10px_#B9E4E8]' : 'bg-[#B9E4E8]/35'
          }`}
        />
        <span className="text-[11px] font-semibold tracking-wide text-[#B9E4E8]">
          {isPlaying ? 'Audio Aktif' : 'Audio Dijeda'}
        </span>
      </div>

      <div className="flex h-6 flex-1 items-end justify-center gap-1 overflow-hidden">
        {WAVE_BARS.map((bar) => (
          <span
            key={bar.id}
            style={
              {
                height: `${bar.heightPct}%`,
                '--wave-duration': bar.duration,
                '--wave-delay': bar.delay,
              } as CSSProperties
            }
            className={`wave-bar w-1 rounded-full ${
              bar.id % 3 === 0 ? 'bg-[#B9E4E8]' : 'bg-[#167D8D]'
            }`}
          />
        ))}
      </div>

      <span className="shrink-0 rounded-full border border-[#B9E4E8]/20 bg-[#167D8D]/25 px-2.5 py-0.5 text-[11px] font-medium text-[#FFFDF9]/90">
        {sourceLabel}
      </span>
    </div>
  );
}
