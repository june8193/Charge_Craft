import { useRef, type PointerEvent as ReactPointerEvent } from 'react';

interface DragOrigin {
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startWinX: number;
  startWinY: number;
}

/**
 * Shared pointer-capture drag handlers for floating workbench windows.
 */
export function useWindowDrag(
  winX: number,
  winY: number,
  onMoveWindow: (nextX: number, nextY: number) => void,
  onFocusWindow: () => void,
) {
  const dragOriginRef = useRef<DragOrigin | null>(null);

  const handlePointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest('button, input')) {
      return;
    }
    onFocusWindow();
    dragOriginRef.current = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startWinX: winX,
      startWinY: winY,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const origin = dragOriginRef.current;
    if (!origin || origin.pointerId !== event.pointerId) {
      return;
    }
    onMoveWindow(
      origin.startWinX + (event.clientX - origin.startClientX),
      origin.startWinY + (event.clientY - origin.startClientY),
    );
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLElement>) => {
    if (dragOriginRef.current?.pointerId === event.pointerId) {
      dragOriginRef.current = null;
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    }
  };

  return {
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
  };
}
