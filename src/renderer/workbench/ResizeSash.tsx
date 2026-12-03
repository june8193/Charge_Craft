import { useRef, type PointerEvent as ReactPointerEvent } from 'react';

export interface SashDragDelta {
  x: number;
  y: number;
}

interface ResizeSashProps {
  orientation: 'vertical' | 'horizontal';
  ariaLabel: string;
  testId: string;
  onDragStart?: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onDrag: (
    event: ReactPointerEvent<HTMLDivElement>,
    commit: boolean,
    delta: SashDragDelta,
  ) => void;
  onDoubleClick: () => void;
}

export function ResizeSash({
  orientation,
  ariaLabel,
  testId,
  onDragStart,
  onDrag,
  onDoubleClick,
}: ResizeSashProps) {
  const dragOriginRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);

  const handlePointerMoveOrUp = (
    event: ReactPointerEvent<HTMLDivElement>,
    commit: boolean,
  ) => {
    const origin = dragOriginRef.current;
    if (!origin || origin.pointerId !== event.pointerId) {
      return;
    }
    const delta: SashDragDelta = {
      x: event.clientX - origin.x,
      y: event.clientY - origin.y,
    };
    if (commit) {
      dragOriginRef.current = null;
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    }
    onDrag(event, commit, delta);
  };

  return (
    <div
      role="separator"
      aria-orientation={orientation}
      aria-label={ariaLabel}
      className={`cc-sash ${orientation === 'vertical' ? 'cc-sash-vertical' : 'cc-sash-horizontal'}`}
      data-testid={testId}
      onPointerDown={(event) => {
        event.stopPropagation();
        dragOriginRef.current = {
          pointerId: event.pointerId,
          x: event.clientX,
          y: event.clientY,
        };
        event.currentTarget.setPointerCapture?.(event.pointerId);
        onDragStart?.(event);
      }}
      onPointerMove={(event) => handlePointerMoveOrUp(event, false)}
      onPointerUp={(event) => handlePointerMoveOrUp(event, true)}
      onPointerCancel={() => {
        dragOriginRef.current = null;
      }}
      onDoubleClick={onDoubleClick}
    />
  );
}
