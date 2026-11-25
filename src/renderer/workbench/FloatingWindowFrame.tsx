import type { ReactNode } from 'react';
import type {
  FloatingWindowState,
  WindowBounds,
} from '../../core/persistence/WorkspacePersistence';
import { ResizeHandles } from './ResizeHandles';
import { useWindowDrag } from './useWindowDrag';
import { useWindowResize } from './useWindowResize';

interface FloatingWindowFrameProps {
  windowState: FloatingWindowState;
  title: ReactNode;
  windowLabel: string;
  testId: string;
  ariaLabel?: string;
  className?: string;
  peekActive?: boolean;
  snappedLeft?: boolean;
  snappedBottom?: boolean;
  extraTitlebarActions?: ReactNode;
  onMoveWindow: (nextX: number, nextY: number) => void;
  onResizeWindow: (nextBounds: WindowBounds) => void;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onClose?: () => void;
  onFocusWindow: () => void;
  children: ReactNode;
}

/**
 * Shared floating workbench window chrome: drag titlebar, double-click maximize,
 * minimize/maximize buttons, and 8-direction resize handles.
 */
export function FloatingWindowFrame({
  windowState,
  title,
  windowLabel,
  testId,
  ariaLabel,
  className = '',
  peekActive = false,
  snappedLeft,
  snappedBottom,
  extraTitlebarActions,
  onMoveWindow,
  onResizeWindow,
  onMinimize,
  onToggleMaximize,
  onClose,
  onFocusWindow,
  children,
}: FloatingWindowFrameProps) {
  const drag = useWindowDrag(windowState.x, windowState.y, onMoveWindow, onFocusWindow);
  const resize = useWindowResize(windowState, onResizeWindow, onFocusWindow);
  const isMaximized = Boolean(windowState.isMaximized);

  if (!windowState.isOpen || windowState.isMinimized) {
    return null;
  }

  return (
    <section
      className={`cc-floating-window ${className} ${peekActive ? 'is-peek' : ''} ${
        isMaximized ? 'is-maximized' : ''
      }`.trim()}
      data-testid={testId}
      data-peek={String(peekActive)}
      data-maximized={String(isMaximized)}
      {...(snappedLeft !== undefined ? { 'data-snapped-left': String(snappedLeft) } : {})}
      {...(snappedBottom !== undefined ? { 'data-snapped-bottom': String(snappedBottom) } : {})}
      style={{
        left: `${windowState.x}px`,
        top: `${windowState.y}px`,
        width: `${windowState.width}px`,
        height: `${windowState.height}px`,
        zIndex: windowState.zIndex,
      }}
      onPointerDown={onFocusWindow}
      aria-label={ariaLabel}
    >
      <header
        className="cc-window-titlebar"
        onPointerDown={drag.handlePointerDown}
        onPointerMove={drag.handlePointerMove}
        onPointerUp={drag.handlePointerUp}
        onDoubleClick={(event) => {
          if (!(event.target as HTMLElement).closest('button, input')) {
            onToggleMaximize();
          }
        }}
      >
        <div className="cc-window-title">{title}</div>
        <div className="cc-window-actions">
          {extraTitlebarActions}
          <button
            type="button"
            className="cc-win-btn"
            aria-label={`Minimize ${windowLabel}`}
            title="최소화"
            onClick={onMinimize}
          >
            _
          </button>
          <button
            type="button"
            className="cc-win-btn"
            aria-label={isMaximized ? `Restore ${windowLabel}` : `Maximize ${windowLabel}`}
            title={isMaximized ? '이전 크기로 복원' : '최대화'}
            onClick={onToggleMaximize}
          >
            {isMaximized ? '❐' : '□'}
          </button>
          {onClose && (
            <button
              type="button"
              className="cc-win-btn"
              aria-label={`Close ${windowLabel}`}
              title="닫기"
              onClick={onClose}
            >
              ×
            </button>
          )}
        </div>
      </header>

      {children}
      {!isMaximized && <ResizeHandles getResizeHandleProps={resize.getResizeHandleProps} />}
    </section>
  );
}
