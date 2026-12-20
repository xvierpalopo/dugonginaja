'use client';

import { useEffect, useMemo } from 'react';
import {
  Alignment,
  Fit,
  Layout,
  useRive,
  useStateMachineInput,
} from '@rive-app/react-canvas';

export interface RiveMascotCanvasProps {
  src: string;
  stateMachine: string;
  expressionIndex: number;
  lookX?: number;
  lookY?: number;
  size: number;
  label: string;
  onLoad: () => void;
  onError: () => void;
}

function clampLook(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.max(0, Math.min(100, value));
}

export default function RiveMascotCanvas({
  src,
  stateMachine,
  expressionIndex,
  lookX,
  lookY,
  size,
  label,
  onLoad,
  onError,
}: RiveMascotCanvasProps) {
  const layout = useMemo(
    () =>
      new Layout({
        fit: Fit.Contain,
        alignment: Alignment.BottomCenter,
      }),
    []
  );

  const { rive, RiveComponent } = useRive({
    src,
    stateMachines: stateMachine,
    autoplay: true,
    layout,
    onLoad,
    onLoadError: onError,
  });

  const expressionInput = useStateMachineInput(
    rive,
    stateMachine,
    'expression',
    expressionIndex
  );
  const lookXInput = useStateMachineInput(
    rive,
    stateMachine,
    'lookX',
    lookX !== undefined ? clampLook(lookX) : undefined
  );
  const lookYInput = useStateMachineInput(
    rive,
    stateMachine,
    'lookY',
    lookY !== undefined ? clampLook(lookY) : undefined
  );

  useEffect(() => {
    if (expressionInput) {
      expressionInput.value = expressionIndex;
    }
  }, [expressionInput, expressionIndex]);

  useEffect(() => {
    if (lookXInput && lookX !== undefined) {
      lookXInput.value = clampLook(lookX);
    }
  }, [lookXInput, lookX]);

  useEffect(() => {
    if (lookYInput && lookY !== undefined) {
      lookYInput.value = clampLook(lookY);
    }
  }, [lookYInput, lookY]);

  return (
    <RiveComponent
      role="img"
      aria-label={label}
      style={{
        width: size,
        height: size,
        display: 'block',
      }}
    />
  );
}
