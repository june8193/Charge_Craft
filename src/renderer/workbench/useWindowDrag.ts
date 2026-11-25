import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import {
  detectSnapTarget,
  isWindowSnappedOrMaximized,
  unsnapWindowForDrag,
  type FloatingWindowState,
  type SnapTarget,
  type WindowBounds,
} from '../../core/persistence/WorkspacePersistence';
import { getViewportSize } from './useWindowResize';

interface DragOrigin {
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startWinX: number;
  startWinY: number;
  startWinWidth: number;
  startWindowState: FloatingWindowState;
  wasSnappedOrMaximized: boolean;
  hasUnsnapped: boolean;
  hasMoved: boolean;
}

interface UseWindowDragOptions {
  onMoveWindow: (nextX: number, nextY: number) => void;
  onResizeWindow: (nextBounds: WindowBounds) => void;
  onSnapWindow?: (target: Exclude<SnapTarget, null>) => void;
  onSnapPreviewChange?: (target: SnapTarget) => void;
  onFocusWindow: () => void;
}

/**
 * Shared pointer-capture drag handlers for floating workbench windows,
 * including 3-way edge snap detection and drag-to-unsnap restoration.
 */
export function useWindowDrag(
  windowState: FloatingWindowState,
  {
    onMoveWindow,
    onResizeWindow,
    onSnapWindow,
    onSnapPreviewChange,
    onFocusWindow,
  }: UseWindowDragOptions,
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
      startWinX: windowState.x,
      startWinY: windowState.y,
      startWinWidth: windowState.width,
      startWindowState: windowState,
      wasSnappedOrMaximized: isWindowSnappedOrMaximized(windowState),
      hasUnsnapped: false,
      hasMoved: false,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const origin = dragOriginRef.current;
    if (!origin || origin.pointerId !== event.pointerId) {
      return;
    }
    const dx = event.clientX - origin.startClientX;
    const dy = event.clientY - origin.startClientY;
    if (dx !== 0 || dy !== 0) {
      origin.hasMoved = true;
    }

    const viewport = getViewportSize();
    if (origin.wasSnappedOrMaximized && !origin.hasUnsnapped) {
      if (!origin.hasMoved) {
        return;
      }
      origin.hasUnsnapped = true;
      const grabRatioX =
        origin.startWinWidth > 0 ? (origin.startClientX - origin.startWinX) / origin.startWinWidth : 0.5;
      const grabOffsetY = origin.startClientY - origin.startWinY;
      const nextWin = unsnapWindowForDrag(
        origin.startWindowState,
        event.clientX,
        event.clientY,
        grabRatioX,
        grabOffsetY,
        viewport,
      );
      origin.startWinX = nextWin.x;
      origin.startWinY = nextWin.y;
      origin.startClientX = event.clientX;
      origin.startClientY = event.clientY;
      onResizeWindow({
        x: nextWin.x,
        y: nextWin.y,
        width: nextWin.width,
        height: nextWin.height,
      });
    } else if (origin.hasMoved) {
      onMoveWindow(origin.startWinX + dx, origin.startWinY + dy);
    }

    if (origin.hasMoved) {
      onSnapPreviewChange?.(detectSnapTarget(event.clientX, event.clientY, viewport));
    }
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLElement>) => {
    const origin = dragOriginRef.current;
    if (origin?.pointerId === event.pointerId) {
      dragOriginRef.current = null;
      event.currentTarget.releasePointerCapture?.(event.pointerId);
      onSnapPreviewChange?.(null);
      if (origin.hasMoved) {
        const snapTarget = detectSnapTarget(event.clientX, event.clientY, getViewportSize());
        if (snapTarget) {
          onSnapWindow?.(snapTarget);
        }
      }
    }
  };

  return {
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
  };
}
