import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import {
  SPOTLIGHT_STEPS,
  clampTooltipPosition,
  type RectBox,
  type SpotlightWalkthroughState,
} from './spotlightWalkthroughModel';
import { getViewportSize } from './viewport';

interface SpotlightOverlayProps {
  state: SpotlightWalkthroughState;
  onPrev: () => void;
  onNext: () => void;
  onHide: () => void;
}

const DEFAULT_TOOLTIP_SIZE = { width: 340, height: 180 };
const CUTOUT_PADDING = 6;

function findTargetElement(selectors: readonly string[]): HTMLElement | null {
  for (const selector of selectors) {
    const el = document.querySelector(selector);
    if (el instanceof HTMLElement) {
      return el;
    }
  }
  return null;
}

function measureTargetRect(el: HTMLElement | null): RectBox {
  if (!el) {
    const { width: vw, height: vh } = getViewportSize();
    return {
      top: Math.max(40, Math.round(vh / 2 - 40)),
      left: Math.max(40, Math.round(vw / 2 - 120)),
      width: 240,
      height: 80,
    };
  }
  const rect = el.getBoundingClientRect();
  return {
    top: Math.max(0, rect.top - CUTOUT_PADDING),
    left: Math.max(0, rect.left - CUTOUT_PADDING),
    width: Math.max(24, rect.width + CUTOUT_PADDING * 2),
    height: Math.max(24, rect.height + CUTOUT_PADDING * 2),
  };
}

function rectsEqual(a: RectBox, b: RectBox): boolean {
  return (
    a.top === b.top &&
    a.left === b.left &&
    a.width === b.width &&
    a.height === b.height
  );
}

export function SpotlightOverlay({
  state,
  onPrev,
  onNext,
  onHide,
}: SpotlightOverlayProps) {
  const step = SPOTLIGHT_STEPS[state.currentStepIndex];
  const [targetRect, setTargetRect] = useState<RectBox>(() =>
    measureTargetRect(step ? findTargetElement(step.targetSelectors) : null),
  );
  const [viewport, setViewport] = useState(getViewportSize);

  const recalculate = useCallback(() => {
    if (!step) return;
    const el = findTargetElement(step.targetSelectors);
    const nextRect = measureTargetRect(el);
    setTargetRect((prev) => (rectsEqual(prev, nextRect) ? prev : nextRect));
    const nextViewport = getViewportSize();
    setViewport((prev) =>
      prev.width === nextViewport.width && prev.height === nextViewport.height
        ? prev
        : nextViewport,
    );
  }, [step]);

  useLayoutEffect(() => {
    recalculate();
  }, [recalculate, state.currentStepIndex, state.isVisible]);

  useEffect(() => {
    if (!step || !state.isVisible) {
      return;
    }
    window.addEventListener('resize', recalculate);
    const observer =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(recalculate)
        : null;
    observer?.observe(document.body, { childList: true, subtree: true });

    const el = findTargetElement(step.targetSelectors);
    const resizeObserver =
      el && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(recalculate)
        : null;
    if (el) {
      resizeObserver?.observe(el);
    }

    return () => {
      window.removeEventListener('resize', recalculate);
      observer?.disconnect();
      resizeObserver?.disconnect();
    };
  }, [recalculate, state.isVisible, step]);

  if (!step || !state.isVisible) {
    return null;
  }

  const tooltipPos = clampTooltipPosition(targetRect, DEFAULT_TOOLTIP_SIZE, viewport);
  const rightEdge = targetRect.left + targetRect.width;
  const bottomEdge = targetRect.top + targetRect.height;

  return (
    <div
      className="cc-spotlight-overlay"
      data-testid="spotlight-overlay"
      data-step-id={step.id}
      data-step-index={state.currentStepIndex}
    >
      {/* Non-blocking 4-quadrant dim backdrop around the bright cutout */}
      <div className="cc-spotlight-backdrop" data-testid="spotlight-backdrop" aria-hidden="true">
        <div
          className="cc-spotlight-dim"
          style={{ top: 0, left: 0, right: 0, height: `${targetRect.top}px` }}
        />
        <div
          className="cc-spotlight-dim"
          style={{
            top: `${targetRect.top}px`,
            left: 0,
            width: `${targetRect.left}px`,
            height: `${targetRect.height}px`,
          }}
        />
        <div
          className="cc-spotlight-dim"
          style={{
            top: `${targetRect.top}px`,
            left: `${rightEdge}px`,
            right: 0,
            height: `${targetRect.height}px`,
          }}
        />
        <div
          className="cc-spotlight-dim"
          style={{ top: `${bottomEdge}px`, left: 0, right: 0, bottom: 0 }}
        />
      </div>

      {/* Bright highlight cutout ring */}
      <div
        className="cc-spotlight-cutout"
        data-testid="spotlight-cutout"
        aria-hidden="true"
        style={{
          top: `${targetRect.top}px`,
          left: `${targetRect.left}px`,
          width: `${targetRect.width}px`,
          height: `${targetRect.height}px`,
        }}
      />

      {/* Interactive walkthrough tooltip bubble */}
      <div
        className={`cc-spotlight-tooltip is-${tooltipPos.placement}`}
        data-testid="spotlight-tooltip"
        role="dialog"
        aria-label={step.title}
        style={{
          top: `${tooltipPos.top}px`,
          left: `${tooltipPos.left}px`,
        }}
      >
        <div className="cc-spotlight-tooltip-head">
          <span className="cc-spotlight-step-badge">
            Stage 0-1 가이드 · {state.currentStepIndex + 1} / {SPOTLIGHT_STEPS.length}
          </span>
          <button
            type="button"
            className="cc-spotlight-hide-btn"
            data-testid="spotlight-hide-btn"
            onClick={onHide}
          >
            투어 숨기기
          </button>
        </div>

        <h4 className="cc-spotlight-title">{step.title}</h4>
        <p className="cc-spotlight-desc">{step.description}</p>

        <div className="cc-spotlight-actions">
          {state.currentStepIndex > 0 && (
            <button
              type="button"
              className="cc-spotlight-btn"
              data-testid="spotlight-prev-btn"
              onClick={onPrev}
            >
              ← 이전
            </button>
          )}
          {step.requiresNextButton && (
            <button
              type="button"
              className="cc-spotlight-btn is-primary"
              data-testid="spotlight-next-btn"
              onClick={onNext}
            >
              다음 →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
