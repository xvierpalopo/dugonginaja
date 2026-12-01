'use client';

import { Pause, Play, Square, Volume2 } from 'lucide-react';
import type { PlaybackSpeed, SpeechState, VoiceAvailability } from '@/lib/speech';

interface AudioControlsProps {
  speechState: SpeechState;
  speed: PlaybackSpeed;
  onChangeSpeed: (speed: PlaybackSpeed) => void;
  onPlay: () => void;
  onPause: () => void;
  onStop: () => void;
  disabled: boolean;
  voiceAvailability: VoiceAvailability;
  languageLabel: string;
}

const SPEEDS: { value: PlaybackSpeed; label: string }[] = [
  { value: 0.6, label: '0.6x' },
  { value: 0.8, label: '0.8x' },
  { value: 1.0, label: '1.0x' },
];

export default function AudioControls({
  speechState,
  speed,
  onChangeSpeed,
  onPlay,
  onPause,
  onStop,
  disabled,
  voiceAvailability,
  languageLabel,
}: AudioControlsProps) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <div className="inline-flex items-center rounded-[4px] border border-[var(--border)] bg-[var(--bg)] p-0.5 gap-0.5">
        {speechState === 'playing' ? (
          <button
            type="button"
            onClick={onPause}
            title="Jeda audio"
            aria-label="Jeda audio"
            className="h-6 px-2 inline-flex items-center gap-1 rounded-[3px] text-[12px] font-medium bg-[var(--accent-tint)] text-[var(--accent)] cursor-pointer transition-colors"
          >
            <Pause size={13} strokeWidth={1.5} />
            <span className="hidden sm:inline">Jeda</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onPlay}
            disabled={disabled || !voiceAvailability.supported}
            title={
              speechState === 'paused' ? 'Lanjutkan audio' : 'Putar audio teks asli'
            }
            aria-label="Putar audio"
            className="h-6 px-2 inline-flex items-center gap-1 rounded-[3px] text-[12px] font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)] disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-colors"
          >
            <Play size={13} strokeWidth={1.5} />
            <span className="hidden sm:inline">
              {speechState === 'paused' ? 'Lanjut' : 'Putar'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onStop}
          disabled={speechState === 'idle'}
          title="Hentikan audio"
          aria-label="Hentikan audio"
          className="h-6 w-6 inline-flex items-center justify-center rounded-[3px] text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)] disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors"
        >
          <Square size={11} strokeWidth={1.5} />
        </button>
      </div>

      {/* Speed Selector */}
      <div
        role="group"
        aria-label="Kecepatan suara"
        className="inline-flex items-center rounded-[4px] border border-[var(--border)] bg-[var(--bg)] p-0.5"
      >
        {SPEEDS.map((s) => (
          <button
            key={s.value}
            type="button"
            onClick={() => onChangeSpeed(s.value)}
            className={`h-6 px-1.5 rounded-[3px] text-[11px] font-medium tabular-nums cursor-pointer transition-colors ${
              speed === s.value
                ? 'bg-[var(--surface)] text-[var(--accent)] border border-[var(--border)]'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Graceful fallback if OS lacks voice for selected language */}
      {!voiceAvailability.supported ? (
        <span className="text-[11px] text-[var(--ink-muted)] inline-flex items-center gap-1">
          <Volume2 size={12} strokeWidth={1.5} />
          Audio tidak didukung peramban ini
        </span>
      ) : !voiceAvailability.hasMatchingVoice ? (
        <span
          className="text-[11px] text-[var(--ink-muted)] hidden xl:inline-flex items-center gap-1"
          title={`Suara OS untuk ${languageLabel} tidak terpasang; peramban akan memakai suara bawaan.`}
        >
          Suara {languageLabel} OS tidak tersedia
        </span>
      ) : null}
    </div>
  );
}
