import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import {
  SPOTLIGHT_STEPS,
  clampTooltipPosition,
  computeClippedSpotlightRect,
  type ClippedSpotlightRect,
  type RectBox,
  type SpotlightWalkthroughState,
} from './spotlightWalkthroughModel';
import {
  hidePopoverOrCloseFallback,
  showPopoverOrOpenFallback,
} from './popoverSupport';
import { getViewportSize } from './viewport';

interface SpotlightOverlayProps {
  state: SpotlightWalkthroughState;
  isEditorSplit?: boolean;
  onToggleEditorSplit?: () => void;
  onStart: () => void;
  onPrev: () => void;
  onNext: () => void;
  onHide: () => void;
}

const DEFAULT_TOOLTIP_SIZE = { width: 316, height: 220 };
const CUTOUT_PADDING = 6;
const SCROLL_IDLE_MS = 120;
const SCROLL_CONTAINER_CLASSES = [
  'cc-briefing-body',
  'cc-editor-doc-view',
  'cc-testbed-stage',
  'cm-scroller',
  'cc-ds-toc',
  'cc-explorer-tree',
] as const;

function findTargetElement(selectors: readonly string[]): HTMLElement | null {
  for (const selector of selectors) {
    const el = document.querySelector(selector);
    if (el instanceof HTMLElement) {
      return el;
    }
  }
  return null;
}

function isScrollableAncestor(node: HTMLElement): boolean {
  if (SCROLL_CONTAINER_CLASSES.some((cls) => node.classList.contains(cls))) {
    return true;
  }
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    const style = window.getComputedStyle(node);
    if (
      /(auto|scroll|overlay)/.test(style.overflowY) ||
      /(auto|scroll|overlay)/.test(style.overflowX)
    ) {
      return true;
    }
  }
  if (
    (node.clientHeight > 0 && node.scrollHeight > node.clientHeight + 1) ||
    (node.clientWidth > 0 && node.scrollWidth > node.clientWidth + 1)
  ) {
    return true;
  }
  return false;
}

function findScrollContainerRect(el: HTMLElement | null): RectBox | null {
  if (!el) return null;
  let intersected: RectBox | null = null;
  let cursor = el.parentElement;

  while (cursor && cursor !== document.body && cursor !== document.documentElement) {
    if (isScrollableAncestor(cursor)) {
      const rect = cursor.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        if (!intersected) {
          intersected = {
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
          };
        } else {
          const left = Math.max(intersected.left, rect.left);
          const top = Math.max(intersected.top, rect.top);
          const right = Math.min(intersected.left + intersected.width, rect.left + rect.width);
          const bottom = Math.min(intersected.top + intersected.height, rect.top + rect.height);
          intersected = {
            top,
            left,
            width: Math.max(0, right - left),
            height: Math.max(0, bottom - top),
          };
        }
      }
    }
    cursor = cursor.parentElement;
  }

  return intersected;
}

function measureClippedTarget(el: HTMLElement | null): ClippedSpotlightRect {
  if (!el) {
    const { width: vw, height: vh } = getViewportSize();
    const fallback: RectBox = {
      top: Math.max(40, Math.round(vh / 2 - 40)),
      left: Math.max(40, Math.round(vw / 2 - 120)),
      width: 240,
      height: 80,
    };
    return {
      visibility: 'visible',
      cutoutRect: fallback,
      anchorRect: fallback,
    };
  }
  const rect = el.getBoundingClientRect();
  const containerRect = findScrollContainerRect(el);
  return computeClippedSpotlightRect(
    { top: rect.top, left: rect.left, width: rect.width, height: rect.height },
    containerRect,
    CUTOUT_PADDING,
  );
}

function rectsEqual(a: RectBox | null, b: RectBox | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.top === b.top &&
    a.left === b.left &&
    a.width === b.width &&
    a.height === b.height
  );
}

function clippedEqual(a: ClippedSpotlightRect, b: ClippedSpotlightRect): boolean {
  return (
    a.visibility === b.visibility &&
    rectsEqual(a.cutoutRect, b.cutoutRect) &&
    rectsEqual(a.anchorRect, b.anchorRect)
  );
}

export function SpotlightOverlay({
  state,
  isEditorSplit = false,
  onToggleEditorSplit,
  onStart,
  onPrev,
  onNext,
  onHide,
}: SpotlightOverlayProps) {
  const idPrefix = useId();
  const welcomeTitleId = `${idPrefix}-spotlight-welcome-title`;
  const stepTitleId = `${idPrefix}-spotlight-step-title`;

  const step = state.phase === 'steps' ? SPOTLIGHT_STEPS[state.currentStepIndex] : undefined;
  const [clipped, setClipped] = useState<ClippedSpotlightRect>(() =>
    measureClippedTarget(step ? findTargetElement(step.targetSelectors) : null),
  );
  const [viewport, setViewport] = useState(getViewportSize);
  const [tooltipSize, setTooltipSize] = useState(DEFAULT_TOOLTIP_SIZE);
  const [isScrolling, setIsScrolling] = useState(false);
  const welcomeDialogRef = useRef<HTMLDialogElement | null>(null);
  const tooltipRef = useRef<HTMLDialogElement | null>(null);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoScrolledStepKeyRef = useRef<string | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const closedByHideRef = useRef(false);
  const prevPhaseRef = useRef<SpotlightWalkthroughState['phase'] | null>(null);
  const isTourOpen = state.isVisible && state.phase !== 'completed';

  const restoreFocusOnClose = useCallback(() => {
    const prev = previousFocusRef.current;
    const wasHidden = closedByHideRef.current;
    previousFocusRef.current = null;
    closedByHideRef.current = false;

    if (prev && prev.isConnected && prev !== document.body) {
      prev.focus();
      return;
    }
    if (wasHidden) {
      const resumeBtn = document.querySelector<HTMLElement>('[data-testid="spotlight-resume-btn"]');
      resumeBtn?.focus();
    }
  }, []);

  const handleHideClick = useCallback(() => {
    closedByHideRef.current = true;
    onHide();
  }, [onHide]);

  // Capture trigger focus when tour becomes visible and restore it on close/unmount.
  useLayoutEffect(() => {
    if (!isTourOpen) {
      prevPhaseRef.current = null;
      return;
    }
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closedByHideRef.current = false;

    return () => {
      restoreFocusOnClose();
    };
  }, [isTourOpen, restoreFocusOnClose]);

  // Manage native popover="manual" Top Layer (with jsdom open fallback) and explicit focus entry.
  useLayoutEffect(() => {
    if (!isTourOpen) {
      return;
    }
    const dialogEl =
      state.phase === 'welcome' ? welcomeDialogRef.current : tooltipRef.current;
    if (!dialogEl) {
      return;
    }
    const wasInitialEntry = prevPhaseRef.current !== state.phase;
    prevPhaseRef.current = state.phase;

    showPopoverOrOpenFallback(dialogEl);

    const activeEl = document.activeElement;
    const focusIsAbandonedOrInDialog =
      !activeEl ||
      activeEl === document.body ||
      dialogEl.contains(activeEl);
    const shouldMoveFocus =
      state.phase === 'welcome' ||
      wasInitialEntry ||
      Boolean(step?.requiresNextButton) ||
      focusIsAbandonedOrInDialog;

    if (shouldMoveFocus) {
      const preferredFocusTarget =
        state.phase === 'welcome'
          ? dialogEl.querySelector<HTMLElement>('[data-testid="spotlight-start-btn"]')
          : dialogEl.querySelector<HTMLElement>('[data-testid="spotlight-next-btn"]') ??
            dialogEl.querySelector<HTMLElement>('[data-testid="spotlight-prev-btn"]') ??
            dialogEl.querySelector<HTMLElement>('button');
      preferredFocusTarget?.focus();
    }

    return () => {
      hidePopoverOrCloseFallback(dialogEl);
    };
  }, [isTourOpen, state.currentStepIndex, state.phase, step?.requiresNextButton]);

  const recalculate = useCallback(() => {
    if (!step) return;
    const el = findTargetElement(step.targetSelectors);
    const nextClipped = measureClippedTarget(el);
    setClipped((prev) => (clippedEqual(prev, nextClipped) ? prev : nextClipped));
    const nextViewport = getViewportSize();
    setViewport((prev) =>
      prev.width === nextViewport.width && prev.height === nextViewport.height
        ? prev
        : nextViewport,
    );
    const tooltipEl = tooltipRef.current;
    if (tooltipEl) {
      const tooltipRect = tooltipEl.getBoundingClientRect();
      if (tooltipRect.width > 0 && tooltipRect.height > 0) {
        const nextSize = {
          width: Math.ceil(tooltipRect.width),
          height: Math.ceil(tooltipRect.height),
        };
        setTooltipSize((prev) =>
          prev.width === nextSize.width && prev.height === nextSize.height ? prev : nextSize,
        );
      }
    }
  }, [step]);

  const tryAutoScrollForStep = useCallback(() => {
    if (!step || !state.isVisible || state.phase !== 'steps') {
      autoScrolledStepKeyRef.current = null;
      return;
    }
    const stepKey = `${state.phase}:${state.currentStepIndex}:${state.isVisible}`;
    if (autoScrolledStepKeyRef.current === stepKey) {
      return;
    }
    const el = findTargetElement(step.targetSelectors);
    if (!el) {
      return;
    }
    autoScrolledStepKeyRef.current = stepKey;
    const currentClipped = measureClippedTarget(el);
    if (currentClipped.visibility !== 'visible' && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      recalculate();
    }
  }, [recalculate, state.currentStepIndex, state.isVisible, state.phase, step]);

  useLayoutEffect(() => {
    recalculate();
  }, [recalculate, state.currentStepIndex, state.isVisible, isEditorSplit]);

  useEffect(() => {
    if (state.phase !== 'steps' || !step || !state.isVisible) {
      autoScrolledStepKeyRef.current = null;
      return;
    }

    const handleScroll = () => {
      setIsScrolling(true);
      if (scrollTimerRef.current !== null) {
        clearTimeout(scrollTimerRef.current);
      }
      scrollTimerRef.current = setTimeout(() => {
        setIsScrolling(false);
        scrollTimerRef.current = null;
      }, SCROLL_IDLE_MS);
      recalculate();
    };

    window.addEventListener('resize', recalculate);
    document.addEventListener('scroll', handleScroll, { capture: true, passive: true });
    tryAutoScrollForStep();

    const observer =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => {
            recalculate();
            tryAutoScrollForStep();
          })
        : null;
    observer?.observe(document.body, { childList: true, subtree: true });

    const el = findTargetElement(step.targetSelectors);
    const tooltipEl = tooltipRef.current;
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(recalculate) : null;
    if (el) {
      resizeObserver?.observe(el);
    }
    if (tooltipEl) {
      resizeObserver?.observe(tooltipEl);
    }

    return () => {
      window.removeEventListener('resize', recalculate);
      document.removeEventListener('scroll', handleScroll, { capture: true });
      if (scrollTimerRef.current !== null) {
        clearTimeout(scrollTimerRef.current);
        scrollTimerRef.current = null;
      }
      setIsScrolling(false);
      observer?.disconnect();
      resizeObserver?.disconnect();
    };
  }, [recalculate, state.isVisible, state.phase, step, tryAutoScrollForStep]);

  if (!state.isVisible || state.phase === 'completed') {
    return null;
  }

  if (state.phase === 'welcome') {
    return (
      <div
        className="cc-spotlight-overlay is-welcome"
        data-testid="spotlight-overlay"
        data-phase="welcome"
      >
        <div
          className="cc-spotlight-dim cc-spotlight-welcome-backdrop"
          data-testid="spotlight-backdrop"
          aria-hidden="true"
        />
        <dialog
          ref={welcomeDialogRef}
          popover="manual"
          className="cc-spotlight-welcome-card"
          data-testid="spotlight-welcome-card"
          aria-labelledby={welcomeTitleId}
        >
          <div className="cc-spotlight-tooltip-head">
            <span className="cc-spotlight-step-badge">Stage 0-1 오리엔테이션</span>
            <button
              type="button"
              className="cc-spotlight-hide-btn"
              data-testid="spotlight-hide-btn"
              onClick={handleHideClick}
            >
              투어 숨기기
            </button>
          </div>

          <h3 id={welcomeTitleId} className="cc-spotlight-welcome-title">
            Charge Craft 실습실에 오신 것을 환영합니다
          </h3>
          <p className="cc-spotlight-desc">
            가상 MCU(RV32IM)용 C 펌웨어를 작성해 AC 완속 충전기(EVSE) 테스트베드를 제어하고 검증하는 실습실입니다.
          </p>

          <ul className="cc-spotlight-welcome-areas">
            <li>
              <strong>왼쪽 (Briefing / Explorer / Docs)</strong>: 미션 목표, 파일 탐색기, 기술 매뉴얼
            </li>
            <li>
              <strong>중앙 (Code Editor)</strong>: C 펌웨어 코드 작성 및 데이터시트 열람
            </li>
            <li>
              <strong>오른쪽 (Testbed)</strong>: 가상 MCU 실행(Sandbox Run), LED·파형 관찰, 자동 채점(Verify)
            </li>
          </ul>

          <div className="cc-spotlight-welcome-goal">
            <strong>첫 번째 목표</strong>: 오른쪽 Testbed의 <strong>STATUS LED (Pin 1)</strong>를 켜보세요.
          </div>

          <div className="cc-spotlight-actions">
            <button
              type="button"
              className="cc-spotlight-btn is-primary"
              data-testid="spotlight-start-btn"
              onClick={onStart}
            >
              가이드 시작하기 →
            </button>
          </div>
        </dialog>
      </div>
    );
  }

  if (!step) {
    return null;
  }

  const tooltipPos = clampTooltipPosition(clipped.anchorRect, tooltipSize, viewport);
  const cutoutRect = clipped.cutoutRect;
  const rightEdge = cutoutRect ? cutoutRect.left + cutoutRect.width : 0;
  const bottomEdge = cutoutRect ? cutoutRect.top + cutoutRect.height : 0;

  return (
    <div
      className={`cc-spotlight-overlay${isScrolling ? ' is-scrolling' : ''}`}
      data-testid="spotlight-overlay"
      data-phase="steps"
      data-step-id={step.id}
      data-step-index={state.currentStepIndex}
      data-target-visibility={clipped.visibility}
    >
      {/* Non-blocking 4-quadrant dim backdrop around the bright cutout */}
      <div className="cc-spotlight-backdrop" data-testid="spotlight-backdrop" aria-hidden="true">
        {cutoutRect ? (
          <>
            <div
              className="cc-spotlight-dim"
              style={{ top: 0, left: 0, right: 0, height: `${cutoutRect.top}px` }}
            />
            <div
              className="cc-spotlight-dim"
              style={{
                top: `${cutoutRect.top}px`,
                left: 0,
                width: `${cutoutRect.left}px`,
                height: `${cutoutRect.height}px`,
              }}
            />
            <div
              className="cc-spotlight-dim"
              style={{
                top: `${cutoutRect.top}px`,
                left: `${rightEdge}px`,
                right: 0,
                height: `${cutoutRect.height}px`,
              }}
            />
            <div
              className="cc-spotlight-dim"
              style={{ top: `${bottomEdge}px`, left: 0, right: 0, bottom: 0 }}
            />
          </>
        ) : (
          <div className="cc-spotlight-dim" style={{ inset: 0 }} />
        )}
      </div>

      {/* Bright highlight cutout ring */}
      {cutoutRect && (
        <div
          className="cc-spotlight-cutout"
          data-testid="spotlight-cutout"
          data-spotlight-targets={step.targetSelectors.join(',')}
          aria-hidden="true"
          style={{
            top: `${cutoutRect.top}px`,
            left: `${cutoutRect.left}px`,
            width: `${cutoutRect.width}px`,
            height: `${cutoutRect.height}px`,
          }}
        />
      )}

      {/* Interactive walkthrough tooltip bubble */}
      <dialog
        ref={tooltipRef}
        popover="manual"
        className={`cc-spotlight-tooltip is-${tooltipPos.placement}`}
        data-testid="spotlight-tooltip"
        aria-labelledby={stepTitleId}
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
            onClick={handleHideClick}
          >
            투어 숨기기
          </button>
        </div>

        <h4 id={stepTitleId} className="cc-spotlight-title">{step.title}</h4>
        <p className="cc-spotlight-desc">{step.description}</p>

        {clipped.visibility === 'out-of-bounds' && (
          <div className="cc-spotlight-out-of-bounds-actions">
            <button
              type="button"
              className="cc-spotlight-btn cc-spotlight-scroll-back-btn"
              data-testid="spotlight-scroll-to-target-btn"
              onClick={() => {
                const el = findTargetElement(step.targetSelectors);
                if (el && typeof el.scrollIntoView === 'function') {
                  el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
                recalculate();
              }}
            >
              ↓ 하이라이트된 위치로 이동
            </button>
          </div>
        )}

        {step.supportsSplitToggle && onToggleEditorSplit && (
          <div className="cc-spotlight-split-actions">
            <button
              type="button"
              className="cc-spotlight-btn cc-spotlight-split-toggle-btn"
              data-testid="spotlight-split-toggle-btn"
              onClick={onToggleEditorSplit}
            >
              {isEditorSplit ? '◫ 단일 탭으로 합치기' : '◫ 코드와 나란히 보기'}
            </button>
          </div>
        )}

        <div className="cc-spotlight-actions">
          <button
            type="button"
            className="cc-spotlight-btn"
            data-testid="spotlight-prev-btn"
            onClick={onPrev}
          >
            ← 이전
          </button>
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
      </dialog>
    </div>
  );
}
