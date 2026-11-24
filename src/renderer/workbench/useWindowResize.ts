import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import {
  computeResizedBounds,
  type ResizeDirection,
  type ViewportSize,
  type WindowBounds,
} from '../../core/persistence/WorkspacePersistence';

interface ResizeOrigin {
  pointerId: number;
  dir: ResizeDirection;
  startClientX: number;
  startClientY: number;
  startBounds: WindowBounds;
}

export function getViewportSize(): ViewportSize {
  return {
    width: window.innerWidth || 1440,
    height: window.innerHeight || 900,
  };
}

/**
 * Shared 8-direction pointer-capture resize handlers for floating workbench windows.
 */
export function useWindowResize(
  windowBounds: WindowBounds,
  onResizeWindow: (nextBounds: WindowBounds) => void,
  onFocusWindow: () => void,
) {
  const originRef = useRef<ResizeOrigin | null>(null);

  const getResizeHandleProps = (dir: ResizeDirection) => ({
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
      event.stopPropagation();
      onFocusWindow();
      originRef.current = {
        pointerId: event.pointerId,
        dir,
        startClientX: event.clientX,
        startClientY: event.clientY,
        startBounds: {
          x: windowBounds.x,
          y: windowBounds.y,
          width: windowBounds.width,
          height: windowBounds.height,
        },
      };
      event.currentTarget.setPointerCapture?.(event.pointerId);
    },
    onPointerMove: (event: ReactPointerEvent<HTMLElement>) => {
      const origin = originRef.current;
      if (!origin || origin.pointerId !== event.pointerId) {
        return;
      }
      event.stopPropagation();
      const nextBounds = computeResizedBounds(
        origin.startBounds,
        origin.dir,
        event.clientX - origin.startClientX,
        event.clientY - origin.startClientY,
        getViewportSize(),
      );
      onResizeWindow(nextBounds);
    },
    onPointerUp: (event: ReactPointerEvent<HTMLElement>) => {
      if (originRef.current?.pointerId === event.pointerId) {
        event.stopPropagation();
        originRef.current = null;
        event.currentTarget.releasePointerCapture?.(event.pointerId);
      }
    },
  });

  return { getResizeHandleProps };
}
