import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { defaultMermaidRenderer, type MermaidRenderer } from './mermaidRenderer';

export const MIN_MERMAID_ZOOM = 0.4;
export const MAX_MERMAID_ZOOM = 3.0;
export const MERMAID_ZOOM_STEP = 0.2;
export const MERMAID_WHEEL_ZOOM_STEP = 0.15;

export const MIN_MERMAID_HEIGHT = 140;
export const MAX_MERMAID_HEIGHT = 760;
export const DEFAULT_MERMAID_HEIGHT = 280;
export const MERMAID_RESIZE_KEY_STEP = 20;
export const MERMAID_DEBOUNCE_MS = 250;

export interface DiagramPan {
  x: number;
  y: number;
}

export interface MermaidDiagramViewProps {
  code: string;
  zoom: number;
  pan: DiagramPan;
  onZoomChange: (nextZoom: number) => void;
  onPanChange: (nextPan: DiagramPan) => void;
  renderer?: MermaidRenderer;
}

export const MermaidRendererContext = createContext<MermaidRenderer | undefined>(undefined);

export function clampMermaidZoom(value: number): number {
  const clamped = Math.min(MAX_MERMAID_ZOOM, Math.max(MIN_MERMAID_ZOOM, value));
  return Math.round(clamped * 100) / 100;
}

export function clampMermaidHeight(value: number): number {
  return Math.round(Math.min(MAX_MERMAID_HEIGHT, Math.max(MIN_MERMAID_HEIGHT, value)));
}

export function MermaidZoomControls({
  zoom,
  onZoomChange,
  onReset,
}: {
  zoom: number;
  onZoomChange: (nextZoom: number) => void;
  onReset: () => void;
}) {
  return (
    <div className="cc-mermaid-zoom-group" role="group" aria-label="다이어그램 줌 컨트롤">
      <button
        type="button"
        className="cc-codeblock-btn"
        data-testid="mermaid-zoom-out"
        aria-label="축소"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onZoomChange(clampMermaidZoom(zoom - MERMAID_ZOOM_STEP))}
      >
        -
      </button>
      <button
        type="button"
        className="cc-codeblock-btn cc-mermaid-zoom-reset"
        data-testid="mermaid-zoom-reset"
        aria-label="뷰 리셋 (100%)"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onReset}
      >
        {Math.round(zoom * 100)}%
      </button>
      <button
        type="button"
        className="cc-codeblock-btn"
        data-testid="mermaid-zoom-in"
        aria-label="확대"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onZoomChange(clampMermaidZoom(zoom + MERMAID_ZOOM_STEP))}
      >
        +
      </button>
    </div>
  );
}

export function MermaidDiagramView({
  code,
  zoom,
  pan,
  onZoomChange,
  onPanChange,
  renderer: rendererProp,
}: MermaidDiagramViewProps) {
  const contextRenderer = useContext(MermaidRendererContext);
  const renderer = rendererProp ?? contextRenderer ?? defaultMermaidRenderer;

  const [lastValidSvg, setLastValidSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState<boolean>(false);
  const [height, setHeight] = useState<number>(DEFAULT_MERMAID_HEIGHT);
  const [isPanning, setIsPanning] = useState<boolean>(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const onZoomChangeRef = useRef(onZoomChange);
  onZoomChangeRef.current = onZoomChange;
  const onPanChangeRef = useRef(onPanChange);
  onPanChangeRef.current = onPanChange;

  useEffect(() => {
    let cancelled = false;
    setIsRendering(true);

    const timer = window.setTimeout(() => {
      renderer
        .render(code)
        .then((svg) => {
          if (cancelled) {
            return;
          }
          setLastValidSvg(svg);
          setError(null);
          setIsRendering(false);
        })
        .catch((err: unknown) => {
          if (cancelled) {
            return;
          }
          const message = err instanceof Error ? err.message : String(err);
          setError(message || 'Mermaid 다이어그램을 렌더링할 수 없습니다.');
          setIsRendering(false);
        });
    }, MERMAID_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [code, renderer]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) {
      return;
    }

    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) {
        return;
      }
      event.preventDefault();
      const delta = event.deltaY < 0 ? MERMAID_WHEEL_ZOOM_STEP : -MERMAID_WHEEL_ZOOM_STEP;
      onZoomChangeRef.current(clampMermaidZoom(zoomRef.current + delta));
    };

    viewport.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      viewport.removeEventListener('wheel', handleWheel);
    };
  }, []);

  const handleViewportMouseDown = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.button !== 0) {
      return;
    }
    if (event.target instanceof Element && event.target.closest('.cc-mermaid-error-banner')) {
      return;
    }
    event.preventDefault();
    const startX = event.clientX;
    const startY = event.clientY;
    const originX = pan.x;
    const originY = pan.y;
    setIsPanning(true);

    const handleMouseMove = (moveEvent: MouseEvent) => {
      onPanChangeRef.current({
        x: originX + (moveEvent.clientX - startX),
        y: originY + (moveEvent.clientY - startY),
      });
    };

    const handleMouseUp = () => {
      setIsPanning(false);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  const handleResizeMouseDown = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const startY = event.clientY;
    const startHeight = height;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      setHeight(clampMermaidHeight(startHeight + (moveEvent.clientY - startY)));
    };

    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  const handleResizeKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHeight((prev) => clampMermaidHeight(prev - MERMAID_RESIZE_KEY_STEP));
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHeight((prev) => clampMermaidHeight(prev + MERMAID_RESIZE_KEY_STEP));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setHeight(MIN_MERMAID_HEIGHT);
    } else if (event.key === 'End') {
      event.preventDefault();
      setHeight(MAX_MERMAID_HEIGHT);
    }
  };

  return (
    <div className="cc-mermaid-diagram-container" contentEditable={false}>
      <div
        ref={viewportRef}
        className={`cc-mermaid-viewport ${isPanning ? 'is-panning' : ''}`}
        data-testid="mermaid-viewport"
        style={{ height: `${height}px` }}
        onMouseDown={handleViewportMouseDown}
      >
        {lastValidSvg && error && (
          <div
            className="cc-mermaid-error-banner"
            data-testid="mermaid-error-banner"
            role="alert"
          >
            <span className="cc-mermaid-error-badge">문법 오류 · 직전 다이어그램 유지</span>
            <span className="cc-mermaid-error-message">{error}</span>
          </div>
        )}

        {lastValidSvg ? (
          <div
            className="cc-mermaid-canvas"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            }}
            // SVG is sanitized with DOMPurify + securityLevel: 'strict' inside createMermaidRenderer
            dangerouslySetInnerHTML={{ __html: lastValidSvg }}
          />
        ) : error ? (
          <div
            className="cc-mermaid-error-fallback"
            data-testid="mermaid-error-fallback"
            role="alert"
          >
            <div className="cc-mermaid-error-title">Mermaid 문법 오류</div>
            <pre className="cc-mermaid-error-detail">{error}</pre>
          </div>
        ) : (
          <div className="cc-mermaid-placeholder" data-testid="mermaid-placeholder">
            {isRendering ? '다이어그램 렌더링 중…' : 'Mermaid 다이어그램'}
          </div>
        )}
      </div>

      <div
        className="cc-mermaid-resize-handle"
        data-testid="mermaid-resize-handle"
        role="separator"
        aria-orientation="horizontal"
        aria-label="다이어그램 높이 조절"
        aria-valuemin={MIN_MERMAID_HEIGHT}
        aria-valuemax={MAX_MERMAID_HEIGHT}
        aria-valuenow={height}
        tabIndex={0}
        onMouseDown={handleResizeMouseDown}
        onKeyDown={handleResizeKeyDown}
        onDoubleClick={() => setHeight(DEFAULT_MERMAID_HEIGHT)}
        title="드래그 또는 ↑/↓ 키로 높이 조절 · 더블클릭 시 기본 높이로 복원"
      >
        <span className="cc-mermaid-resize-grip" aria-hidden="true" />
      </div>
    </div>
  );
}
