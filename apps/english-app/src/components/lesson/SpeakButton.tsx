'use client';

import { MicIcon, SpeakerIcon, StopIcon } from '@/components/icons';
import { stopSpeech } from '@/lib/speech';
import type { SpeakingCheck, SpeakingIssue, SpeakingState } from '@/lib/speaking-check';

const ISSUE: Record<SpeakingIssue, string> = {
  denied: 'Mikrofon belum diizinkan. Izinkan di pengaturan browser, atau lanjut dulu.',
  missing: 'Mikrofon tidak ditemukan di perangkat ini. Lanjut saja dulu.',
  silent: 'Belum terdengar. Dekatkan ponselmu, lalu coba lagi.',
  switched: 'Browser ini belum bisa menilai ucapan. Rekam suaramu, lalu bandingkan sendiri.',
  failed: 'Rekamannya gagal. Coba sekali lagi.',
};

/** Five bars that move while the microphone is open. */
function Wave() {
  return (
    <span aria-hidden="true" data-testid="mic-wave" className="mic-wave flex h-6 items-center gap-1">
      {[0, 1, 2, 3, 4].map((i) => (
        <i key={i} />
      ))}
    </span>
  );
}

function labelOf({ mode, phase, heard, clip }: SpeakingState): string {
  if (phase === 'asking') return 'Menunggu mikrofon…';
  if (phase === 'live') return mode === 'listen' ? 'Selesai bicara' : 'Selesai rekam';
  if (phase === 'checking') return 'Sebentar…';
  if (heard || clip) return mode === 'listen' ? 'Coba lagi' : 'Rekam ulang';
  return mode === 'listen' ? 'Ketuk, lalu bicara' : 'Rekam suaramu';
}

/** The microphone of a sentence: always there, whatever the browser can do with it. */
export function SpeakButton({
  check,
  state,
  text,
  locale,
  disabled = false,
  onExample,
}: {
  check: SpeakingCheck;
  state: SpeakingState;
  text: string;
  locale: string;
  disabled?: boolean;
  /** Reads the example aloud, to compare with the recording. */
  onExample?: () => void;
}) {
  const { phase, heard, clip, playing, issue } = state;
  const live = phase === 'live';
  return (
    <div className="flex w-full flex-col">
      <button
        type="button"
        data-testid="speak-button"
        data-mode={state.mode}
        data-phase={phase}
        data-sound="none"
        aria-pressed={live}
        disabled={disabled}
        onClick={() => {
          stopSpeech();
          check.toggle(text, locale);
        }}
        className={`flex h-16 w-full items-center justify-center gap-3 rounded-2xl text-[17px] font-bold ${live ? 'tactile-danger' : 'tactile-primary'}`}
      >
        {live ? <StopIcon className="h-6 w-6" /> : <MicIcon className="h-6 w-6" />}
        {labelOf(state)}
        {live ? <Wave /> : null}
      </button>
      {clip ? (
        <div className="mt-3 flex gap-2.5">
          <button
            type="button"
            data-testid="play-recording"
            data-sound="none"
            aria-pressed={playing}
            onClick={() => {
              stopSpeech();
              check.playBack();
            }}
            className="tactile-secondary flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl px-3 text-[15px] font-bold"
          >
            {playing ? <StopIcon className="h-5 w-5" /> : <MicIcon className="h-5 w-5" />}
            Suaramu
          </button>
          {onExample ? (
            <button
              type="button"
              data-testid="play-example"
              data-sound="none"
              onClick={() => {
                check.stopClip();
                onExample();
              }}
              className="tactile-secondary flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl px-3 text-[15px] font-bold"
            >
              <SpeakerIcon className="h-5 w-5" />
              Contoh
            </button>
          ) : null}
        </div>
      ) : null}
      <p role="status" data-testid="speak-status" className="mt-3.5 min-h-12 text-center text-[15px] leading-snug text-[var(--ink-muted)]">
        {heard ? (
          <>
            <strong className="text-[var(--ink)] tabular-nums">Cocok {heard.percent}%.</strong> Terdengar: “{heard.text}”.
            {heard.missed.length > 0 ? ` Perjelas: ${heard.missed.join(', ')}.` : ''}
          </>
        ) : clip ? (
          'Sudah mirip? Lanjut. Belum? Rekam ulang.'
        ) : issue ? (
          ISSUE[issue]
        ) : null}
      </p>
    </div>
  );
}
