'use client';

import type { CSSProperties } from 'react';

interface SoundwaveRibbonProps {
  isPlaying: boolean;
  theme?: 'light' | 'dark';
}

const WAVE_BARS = Array.from({ length: 42 }, (_, idx) => {
  const normalized = Math.sin((idx / 41) * Math.PI);
  const edgeWave = 0.72 + 0.28 * Math.sin(idx * 0.65);
  const heightPct = Math.round((26 + normalized * 66) * edgeWave);
  const duration = 0.85 + ((idx * 13) % 11) * 0.1;
  const delay = -((idx * 0.14) % 1.4);
  return {
    id: idx,
    heightPct: Math.min(96, Math.max(22, heightPct)),
    duration: `${duration.toFixed(2)}s`,
    delay: `${delay.toFixed(2)}s`,
  };
});

export function SoundwaveRibbon({ isPlaying, theme = 'dark' }: SoundwaveRibbonProps) {
  const isLight = theme === 'light';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-[1] flex items-end justify-center overflow-hidden transition-opacity duration-500 ${
        isPlaying ? 'visualizer-active opacity-100' : 'visualizer-paused opacity-55'
      }`}
    >
      <div className="flex h-[74%] w-full items-end justify-between gap-1.5 px-2 pb-16 blur-xl sm:gap-2.5 sm:px-6 sm:blur-2xl">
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
            className={`wave-bar flex-1 rounded-full ${
              isLight
                ? bar.id % 3 === 0
                  ? 'bg-[#0E6370]/25'
                  : bar.id % 2 === 0
                    ? 'bg-[#38BDF8]/28'
                    : 'bg-[#167D8D]/20'
                : bar.id % 3 === 0
                  ? 'bg-[#67E8F9]/26'
                  : bar.id % 2 === 0
                    ? 'bg-[#38BDF8]/26'
                    : 'bg-[#0EA5E9]/24'
            }`}
          />
        ))}
      </div>
    </div>
  );
}
