'use client';

import { MicIcon, SpeakerIcon, StopIcon } from '@/components/icons';
import { t, type MessageKey } from '@/lib/i18n';
import { stopSpeech } from '@/lib/speech';
import type { SpeakingCheck, SpeakingIssue, SpeakingState } from '@/lib/speaking-check';

const ISSUE: Record<SpeakingIssue, MessageKey> = {
  denied: 'mic.denied',
  missing: 'mic.missing',
  silent: 'mic.silent',
  switched: 'mic.switched',
  failed: 'mic.failed',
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

function labelOf({ mode, phase, heard, clip }: SpeakingState): MessageKey {
  if (phase === 'asking') return 'mic.waiting';
  if (phase === 'live') return mode === 'listen' ? 'mic.finishTalking' : 'mic.finishRecording';
  if (phase === 'checking') return 'mic.checking';
  if (heard || clip) return mode === 'listen' ? 'common.retry' : 'mic.recordAgain';
  return mode === 'listen' ? 'mic.tapAndTalk' : 'mic.record';
}

/** The microphone of a sentence: always there, whatever the browser can do with it. */
export function SpeakButton({
  check,
  state,
  text,
  words,
  locale,
  disabled = false,
  onExample,
  onCannotSpeak,
}: {
  check: SpeakingCheck;
  state: SpeakingState;
  text: string;
  /** The words as they stand on screen, to light them up one by one. */
  words?: readonly string[];
  locale: string;
  disabled?: boolean;
  /** Reads the example aloud, to compare with the recording. */
  onExample?: () => void;
  /** The way out for a quiet train or a sleeping baby. */
  onCannotSpeak?: () => void;
}) {
  const { phase, live: hearing, heard, clip, playing, issue } = state;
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
          check.toggle(text, locale, words);
        }}
        className={`flex h-16 w-full items-center justify-center gap-3 rounded-2xl text-[17px] font-bold ${live ? 'tactile-danger' : 'tactile-primary'}`}
      >
        {live ? <StopIcon className="h-6 w-6" /> : <MicIcon className="h-6 w-6" />}
        {t(labelOf(state))}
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
            {t('mic.yours')}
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
              {t('mic.example')}
            </button>
          ) : null}
        </div>
      ) : null}
      <p role="status" data-testid="speak-status" className="mt-3.5 min-h-12 text-center text-[15px] leading-snug text-[var(--ink-muted)]">
        {heard ? (
          <>
            <strong className="text-[var(--ink)] tabular-nums">{t('mic.match', { percent: heard.percent })}</strong> {t('mic.heardSoFar', { text: heard.text })}
            {heard.missed.length > 0 ? ` ${t('mic.improve', { words: heard.missed.join(', ') })}` : ''}
          </>
        ) : clip ? (
          t('mic.compare')
        ) : issue ? (
          t(ISSUE[issue])
        ) : hearing && (live || phase === 'checking') ? (
          hearing.text ? t('mic.heardSoFar', { text: hearing.text }) : t('mic.listening')
        ) : null}
      </p>
      {onCannotSpeak ? (
        <button
          type="button"
          data-testid="cannot-speak"
          data-sound="none"
          onClick={onCannotSpeak}
          className="mx-auto min-h-11 rounded-xl px-4 text-[15px] font-bold text-[var(--ink-muted)] underline-offset-4 hover:text-[var(--ink)] hover:underline"
        >
          {t('mic.cannotSpeak')}
        </button>
      ) : null}
    </div>
  );
}
