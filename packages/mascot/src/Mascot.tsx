'use client';

import {
  Component,
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from 'react';
import styles from './Mascot.module.css';
import { RigSvg } from './rig/RigSvg';
import { useRigSvg } from './rig/useRigSvg';
import {
  MASCOT_EXPRESSION_INDEX,
  MASCOT_RIGS,
  type MascotExpression,
  type MascotProps,
} from './types';

const LazyRiveMascotCanvas = lazy(() => import('./RiveMascotCanvas'));

const EXPRESSION_LABELS: Record<MascotExpression, string> = {
  idle: 'diam',
  listening: 'mendengarkan',
  speaking: 'berbicara',
  happy: 'senang',
  encourage: 'menyemangati',
  retry: 'mengajak mencoba lagi',
  thinking: 'berpikir',
  oops: 'kaget',
  streak: 'merayakan',
  'victory-dance': 'berjoget',
  'victory-sway': 'berjoget pelan',
};

const EXPRESSION_ANIMATION_CLASS: Record<MascotExpression, string> = {
  idle: styles.stateIdle,
  listening: styles.stateListening,
  speaking: styles.stateSpeaking,
  happy: styles.stateHappy,
  encourage: styles.stateEncourage,
  retry: styles.stateRetry,
  thinking: styles.stateListening,
  oops: styles.stateRetry,
  streak: styles.stateHappy,
  'victory-dance': styles.stateHappy,
  'victory-sway': styles.stateSpeaking,
};

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(onChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  const mq = window.matchMedia(REDUCED_MOTION_QUERY);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function getServerReducedMotionSnapshot(): boolean {
  return false;
}

function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getServerReducedMotionSnapshot
  );
}

interface RiveErrorBoundaryProps {
  resetKey: string;
  onError: () => void;
  children: ReactNode;
}

interface RiveErrorBoundaryState {
  hasError: boolean;
  lastResetKey: string;
}

class RiveErrorBoundary extends Component<
  RiveErrorBoundaryProps,
  RiveErrorBoundaryState
> {
  state: RiveErrorBoundaryState = {
    hasError: false,
    lastResetKey: this.props.resetKey,
  };

  static getDerivedStateFromError(): Partial<RiveErrorBoundaryState> {
    return { hasError: true };
  }

  static getDerivedStateFromProps(
    props: RiveErrorBoundaryProps,
    state: RiveErrorBoundaryState
  ): Partial<RiveErrorBoundaryState> | null {
    if (props.resetKey !== state.lastResetKey) {
      return { hasError: false, lastResetKey: props.resetKey };
    }
    return null;
  }

  componentDidCatch(): void {
    this.props.onError();
  }

  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

function renderMouth(state: MascotExpression, ink: string) {
  switch (state) {
    case 'listening':
      return <circle cx="48" cy="60" r="3.5" fill={ink} opacity="0.85" />;
    case 'speaking':
      return <ellipse cx="48" cy="60" rx="6" ry="5" fill={ink} opacity="0.9" />;
    case 'happy':
      return (
        <path
          d="M39 57 Q48 67 57 57"
          stroke={ink}
          strokeWidth="3.2"
          strokeLinecap="round"
          fill="none"
        />
      );
    case 'encourage':
      return (
        <path
          d="M40 58 Q48 64 56 56"
          stroke={ink}
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
        />
      );
    case 'retry':
      return (
        <path
          d="M41 61 Q48 56 55 61"
          stroke={ink}
          strokeWidth="2.8"
          strokeLinecap="round"
          fill="none"
        />
      );
    case 'idle':
    default:
      return (
        <path
          d="M42 59 Q48 62 54 59"
          stroke={ink}
          strokeWidth="2.8"
          strokeLinecap="round"
          fill="none"
        />
      );
  }
}

function renderEyes(state: MascotExpression, ink: string) {
  if (state === 'happy') {
    return (
      <>
        <path
          d="M31 44 Q35 39 39 44"
          stroke={ink}
          strokeWidth="3.2"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M57 44 Q61 39 65 44"
          stroke={ink}
          strokeWidth="3.2"
          strokeLinecap="round"
          fill="none"
        />
      </>
    );
  }

  const eyeRadiusY = state === 'listening' ? 5 : 4.2;
  const eyeShiftY = state === 'retry' ? 1 : 0;

  return (
    <>
      <ellipse cx="35" cy={43 + eyeShiftY} rx="4" ry={eyeRadiusY} fill={ink} />
      <ellipse cx="61" cy={43 + eyeShiftY} rx="4" ry={eyeRadiusY} fill={ink} />
      <circle cx="36.3" cy={41.4 + eyeShiftY} r="1.4" fill="#FFFFFF" />
      <circle cx="62.3" cy={41.4 + eyeShiftY} r="1.4" fill="#FFFFFF" />
    </>
  );
}

/**
 * Mascot component: FigCraft SVG animated inline by the v1.2 rig engine (an `<img>` with wrapper
 * CSS motion until the markup loads or when it fails), with a lazy upgrade path to Rive `.riv`
 * state machines (`MascotSM`, off while `rivAvailable` is false).
 */
export function Mascot({
  character,
  state = 'idle',
  size = 96,
  sizeLg = size,
  className = '',
  ariaLabel,
  reducedMotion,
  lookX,
  lookY,
  quirks = true,
  activity = false,
  poke = 0,
  beatAt = null,
  lipSync,
  rigConfig,
}: MascotProps) {
  const systemReduced = usePrefersReducedMotion();
  const isReduced = reducedMotion ?? systemReduced;

  const baseRig = MASCOT_RIGS[character];
  const mergedRig = {
    ...baseRig,
    ...rigConfig,
    palette: {
      ...baseRig.palette,
      ...rigConfig?.palette,
    },
  };

  const stateMachine = mergedRig.stateMachine ?? 'MascotSM';
  const expressionIndex = MASCOT_EXPRESSION_INDEX[state];

  const [isClient, setIsClient] = useState(false);
  const [riveLoaded, setRiveLoaded] = useState(false);
  const [riveFailed, setRiveFailed] = useState(false);
  const [svgFailed, setSvgFailed] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    setRiveLoaded(false);
    setRiveFailed(false);
  }, [mergedRig.rivSrc, mergedRig.rivAvailable, stateMachine]);

  useEffect(() => {
    setSvgFailed(false);
  }, [mergedRig.svgSrc]);

  const handleRiveLoad = useCallback(() => {
    setRiveLoaded(true);
    setRiveFailed(false);
  }, []);

  const handleRiveError = useCallback(() => {
    setRiveLoaded(false);
    setRiveFailed(true);
  }, []);

  const shouldUseRive =
    isClient &&
    Boolean(mergedRig.rivAvailable && mergedRig.rivSrc) &&
    !isReduced &&
    !riveFailed;

  const showSvgAsset = Boolean(mergedRig.svgSrc) && !svgFailed;
  // Inline articulated rig once the SVG is fetched (client-only); <img> until then / on failure.
  const rigSvg = useRigSvg(showSvgAsset ? mergedRig.svgSrc : undefined, character);
  const inlineRig = rigSvg !== null && rigSvg !== 'error' ? rigSvg : null;
  const riveActive = shouldUseRive && riveLoaded;
  const label =
    ariaLabel ?? `${mergedRig.displayName} sedang ${EXPRESSION_LABELS[state]}`;
  const renderer = riveActive
    ? 'rive'
    : inlineRig
      ? 'svg-rig'
      : showSvgAsset
        ? 'svg'
        : 'placeholder';

  const rootClassName = [styles.root, className].filter(Boolean).join(' ');
  const stageClassName = [
    styles.stage,
    // Whole-figure wrapper motion only for <img>/placeholder; the inline rig animates per layer.
    isReduced ? styles.reduced : inlineRig ? '' : EXPRESSION_ANIMATION_CLASS[state],
    riveActive ? styles.hiddenBehindRive : '',
  ]
    .filter(Boolean)
    .join(' ');

  const { primary, secondary, accent, ink } = mergedRig.palette;
  const riveResetKey = `${mergedRig.rivSrc ?? ''}:${stateMachine}`;

  return (
    <div
      data-mascot-id={character}
      data-mascot-state={state}
      data-mascot-renderer={renderer}
      data-mascot-riv={mergedRig.rivSrc ?? undefined}
      className={rootClassName}
      style={{ '--mascot-size': `${size}px`, '--mascot-size-lg': `${sizeLg}px` } as CSSProperties}
    >
      <span className={stageClassName} aria-hidden={riveActive ? true : undefined}>
        {inlineRig ? (
          <RigSvg
            character={character}
            svg={inlineRig}
            state={state}
            label={label}
            reduced={isReduced}
            suspended={riveActive}
            size={Math.max(size, sizeLg)}
            lookX={lookX}
            lookY={lookY}
            quirks={quirks}
            activity={activity}
            poke={poke}
            beatAt={beatAt}
            lipSync={lipSync}
          />
        ) : showSvgAsset ? (
          <img
            src={mergedRig.svgSrc}
            width={size}
            height={size}
            alt={riveActive ? '' : label}
            draggable={false}
            decoding="async"
            onError={() => setSvgFailed(true)}
            className={[styles.artwork, styles.artworkHeadroom].join(' ')}
          />
        ) : (
          <svg
            role="img"
            aria-label={label}
            width={size}
            height={size}
            viewBox="0 0 96 96"
            fill="none"
            className={styles.artwork}
          >
            <circle cx="48" cy="50" r="34" fill={primary} />
            <path
              d="M18 52 C18 70 31 84 48 84 C65 84 78 70 78 52 C70 62 60 67 48 67 C36 67 26 62 18 52 Z"
              fill={secondary}
              opacity="0.24"
            />
            <ellipse cx="48" cy="24" rx="14" ry="8" fill={accent} opacity="0.9" />
            <circle cx="24" cy="54" r="6" fill={accent} opacity="0.7" />
            <circle cx="72" cy="54" r="6" fill={accent} opacity="0.7" />
            {renderEyes(state, ink)}
            {renderMouth(state, ink)}
          </svg>
        )}
      </span>

      {shouldUseRive && mergedRig.rivSrc ? (
        <div
          className={[styles.riveLayer, riveLoaded ? styles.riveLayerReady : '']
            .filter(Boolean)
            .join(' ')}
        >
          <RiveErrorBoundary resetKey={riveResetKey} onError={handleRiveError}>
            <Suspense fallback={null}>
              <LazyRiveMascotCanvas
                key={riveResetKey}
                src={mergedRig.rivSrc}
                stateMachine={stateMachine}
                expressionIndex={expressionIndex}
                lookX={lookX}
                lookY={lookY}
                size={size}
                label={label}
                onLoad={handleRiveLoad}
                onError={handleRiveError}
              />
            </Suspense>
          </RiveErrorBoundary>
        </div>
      ) : null}
    </div>
  );
}
