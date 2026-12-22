'use client';

import { useEffect, useRef, useState } from 'react';
import { MASCOT_RIGS, Mascot, useFocusGaze, useLipSync, type DialogueContext, type MascotExpression, type MascotId } from '@dugongin/mascot';
import { showMascotBubble, suggestMascotBubble, useBubbleVoice } from '@/components/MascotSpeechBubble';
import { useLearning } from '@/components/providers/LearningProvider';
import { speakText, voiceLips } from '@/lib/speech';
import { nextMascotLine, type MascotLine } from '@/lib/mascot-lines';
import { intlLocale, t, tr } from '@/lib/i18n';

const REACTION_MS = 1900;
const THEME_REPLY_MS = 260;
const GREET_DELAY_MS = 1100;
const GREET_GAP_MS = 25_000;
const greeted = new Set<string>();

interface CompanionMascotProps {
  character: MascotId;
  size: number;
  /** Size from 1024 px viewport width up; default `size`. */
  sizeLg?: number;
  /** State while nobody is interacting with the mascot. */
  state?: MascotExpression;
  /** Greets once per session for this key, with `greeting` or a line from the rotation. */
  greetKey?: string;
  greeting?: MascotLine;
  /** Says a line for this moment as soon as it is set. */
  moment?: DialogueContext | null;
  lookX?: number;
  lookY?: number;
  /** While idle, be busy with the character's own thing. */
  activity?: boolean;
  quirks?: boolean;
  /** Speaks the sentences read aloud on this page. */
  voice?: boolean;
  /** Somebody is talking into the microphone: a tap gets a bubble, but no voice. */
  hush?: boolean;
  className?: string;
}

/** Tappable mascot that talks: tap, page entry, special moments and theme change. */
export function CompanionMascot({
  character,
  size,
  sizeLg,
  state = 'idle',
  greetKey,
  greeting,
  moment = null,
  lookX,
  lookY,
  activity,
  quirks,
  voice = false,
  hush = false,
  className = '',
}: CompanionMascotProps) {
  const { theme, hydrated, course, prefs } = useLearning();
  const courseId = course.id;
  const ref = useRef<HTMLButtonElement>(null);
  const gaze = useFocusGaze(ref);
  const ownLips = useLipSync();
  const lips = voice ? voiceLips : ownLips;
  useBubbleVoice(ref, lips);
  const [taps, setTaps] = useState(0);
  const lastTheme = useRef<string | null>(null);
  const [reaction, setReaction] = useState<MascotExpression | null>(null);

  useEffect(() => {
    if (!reaction) return;
    const timer = window.setTimeout(() => setReaction(null), REACTION_MS);
    return () => window.clearTimeout(timer);
  }, [reaction]);

  useEffect(() => {
    if (!greetKey || !hydrated || greeted.has(greetKey)) return;
    const timer = window.setTimeout(() => {
      if (!ref.current) return;
      const said = suggestMascotBubble(
        ref.current,
        character,
        () => (greeting ? { ...greeting, text: tr(greeting.text) } : null) ?? nextMascotLine(character, 'greeting', courseId),
        GREET_GAP_MS
      );
      if (said) greeted.add(greetKey);
    }, GREET_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [greetKey, greeting, hydrated, character, courseId]);

  useEffect(() => {
    if (!moment) return;
    const timer = window.setTimeout(() => {
      if (ref.current) suggestMascotBubble(ref.current, character, () => nextMascotLine(character, moment, courseId), 0);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [moment, character, courseId]);

  // The first value after hydration is the saved theme, not a toggle.
  useEffect(() => {
    if (!hydrated) return;
    const changed = lastTheme.current !== null && lastTheme.current !== theme;
    lastTheme.current = theme;
    if (!changed) return;
    const timer = window.setTimeout(() => {
      if (!ref.current) return;
      const said = suggestMascotBubble(ref.current, character, () => nextMascotLine(character, theme, courseId), 0);
      if (said) setReaction(theme === 'light' ? 'oops' : 'encourage');
    }, THEME_REPLY_MS);
    return () => window.clearTimeout(timer);
  }, [theme, hydrated, character, courseId]);

  const handleTap = () => {
    if (!ref.current) return;
    setTaps((n) => n + 1);
    const line = nextMascotLine(character, 'tap', courseId);
    showMascotBubble(ref.current, character, line);
    // Only an answer to a tap is spoken; remarks that come by themselves stay quiet.
    if (!hush && prefs.soundLevel !== 'off') speakText(character, line.text, intlLocale(), 1, {}, undefined, lips);
  };

  return (
    <button
      ref={ref}
      type="button"
      data-mascot-slot={character}
      onClick={handleTap}
      aria-label={t('mascot.greet', { name: MASCOT_RIGS[character].displayName })}
      className={`flex shrink-0 items-center justify-center rounded-3xl ${className}`}
    >
      <Mascot
        character={character}
        state={reaction ?? state}
        size={size}
        sizeLg={sizeLg}
        lookX={gaze?.lookX ?? lookX}
        lookY={gaze?.lookY ?? lookY}
        activity={activity}
        quirks={quirks}
        poke={taps}
        lipSync={lips}
      />
    </button>
  );
}
