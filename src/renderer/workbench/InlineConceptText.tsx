import {
  Fragment,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  CurriculumRegistry,
  ManualSection,
  ResolvedConceptEntry,
} from '../../core/curriculum/CurriculumRegistry';
import { tokenizeInlineConcepts } from '../../core/curriculum/inlineConceptMatcher';
import {
  hidePopoverOrCloseFallback,
  showPopoverOrOpenFallback,
  supportsNativePopover,
} from './popoverSupport';

interface AnchorRect {
  left: number;
  top: number;
  bottom: number;
  right: number;
}

interface ActiveConceptOverlay {
  concept: ResolvedConceptEntry;
  anchorEl: HTMLElement;
  rect: AnchorRect;
}

interface InlineConceptContextValue {
  registry: CurriculumRegistry;
  activeStageId?: string;
  tooltipId: string;
  popoverId: string;
  activeTooltipConceptId: string | null;
  activePopoverConceptId: string | null;
  showTooltip: (concept: ResolvedConceptEntry, el: HTMLElement, fromFocus?: boolean) => void;
  hideTooltip: (conceptId: string, relatedTarget?: EventTarget | null) => void;
  openPopover: (concept: ResolvedConceptEntry, el: HTMLElement) => void;
}

const InlineConceptContext = createContext<InlineConceptContextValue | null>(null);

const TOOLTIP_ANCHOR_NAME = '--cc-concept-tooltip-anchor';
const POPOVER_ANCHOR_NAME = '--cc-concept-popover-anchor';

function supportsPositionArea(): boolean {
  return (
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('position-area: block-end')
  );
}

function toAnchorRect(el: HTMLElement): AnchorRect {
  const rect = el.getBoundingClientRect();
  return {
    left: rect.left,
    top: rect.top,
    bottom: rect.bottom,
    right: rect.right,
  };
}

function computeClampedPosition(
  rect: AnchorRect,
  overlayWidth: number,
  overlayHeight: number,
): { left: number; top: number } {
  const margin = 10;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  let left = rect.left;
  if (left + overlayWidth + margin > vw) {
    left = Math.max(margin, vw - overlayWidth - margin);
  }
  left = Math.max(margin, left);

  let top = rect.bottom + 6;
  if (top + overlayHeight + margin > vh) {
    top = Math.max(margin, rect.top - overlayHeight - 6);
  }
  return { left, top };
}

function useAnchorName(el: HTMLElement | null, anchorName: string): void {
  useLayoutEffect(() => {
    if (!el) {
      return;
    }
    const previous = el.style.getPropertyValue('anchor-name');
    el.style.setProperty('anchor-name', anchorName);
    return () => {
      if (previous) {
        el.style.setProperty('anchor-name', previous);
      } else {
        el.style.removeProperty('anchor-name');
      }
    };
  }, [el, anchorName]);
}

function isRelatedTargetInside(
  relatedTarget: EventTarget | null | undefined,
  container: HTMLElement | null,
): boolean {
  return relatedTarget instanceof Node && container !== null && container.contains(relatedTarget);
}

function useNativePopoverLifecycle(
  elRef: React.RefObject<HTMLDivElement | null>,
  isOpen: boolean,
  onNativeClose?: () => void,
): void {
  const hasNative = supportsNativePopover();
  const onNativeCloseRef = useRef(onNativeClose);
  onNativeCloseRef.current = onNativeClose;

  useLayoutEffect(() => {
    if (!isOpen || !hasNative) {
      return;
    }
    const el = elRef.current;
    if (!el) {
      return;
    }
    showPopoverOrOpenFallback(el);

    const handleToggle = (event: Event) => {
      const nextState = (event as Event & { newState?: string }).newState;
      if (nextState === 'closed') {
        onNativeCloseRef.current?.();
      }
    };

    el.addEventListener('toggle', handleToggle);
    return () => {
      el.removeEventListener('toggle', handleToggle);
      hidePopoverOrCloseFallback(el);
    };
  }, [elRef, hasNative, isOpen]);
}

export function InlineConceptProvider({
  registry,
  activeStageId,
  onOpenConceptHelp,
  onOpenManualSection,
  children,
}: {
  registry: CurriculumRegistry;
  activeStageId?: string;
  onOpenConceptHelp: (conceptId: string) => void;
  onOpenManualSection: (sectionId: string) => void;
  children: ReactNode;
}) {
  const idPrefix = useId();
  const tooltipId = `${idPrefix}-concept-tooltip`;
  const popoverId = `${idPrefix}-concept-popover`;
  const popoverTitleId = `${idPrefix}-concept-popover-title`;

  const [tooltip, setTooltip] = useState<ActiveConceptOverlay | null>(null);
  const [popover, setPopover] = useState<ActiveConceptOverlay | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const activePopoverRef = useRef<ActiveConceptOverlay | null>(null);
  const suppressNextFocusTooltipRef = useRef(false);

  activePopoverRef.current = popover;

  const hasNativePopover = supportsNativePopover();
  const hasPositionArea = supportsPositionArea();

  const clearTooltipIfMatches = useCallback((conceptId: string) => {
    setTooltip((prev) => (prev?.concept.id === conceptId ? null : prev));
  }, []);

  const suppressImmediateFocusTooltip = useCallback(() => {
    suppressNextFocusTooltipRef.current = true;
    queueMicrotask(() => {
      suppressNextFocusTooltipRef.current = false;
    });
  }, []);

  const closePopover = useCallback(
    (options?: { restoreFocus?: boolean }) => {
      const current = activePopoverRef.current;
      setPopover(null);
      if (options?.restoreFocus && current?.anchorEl?.isConnected) {
        if (document.activeElement !== current.anchorEl) {
          suppressImmediateFocusTooltip();
        }
        current.anchorEl.focus();
      }
    },
    [suppressImmediateFocusTooltip],
  );

  const handleNativePopoverClose = useCallback(() => {
    // Native popover="auto" Esc restores focus to the trigger after toggle(closed);
    // suppress only that immediate focus-triggered tooltip, then clear on the next microtask
    // so outside-click dismissal won't swallow a later genuine Tab focus.
    suppressImmediateFocusTooltip();
    setPopover(null);
  }, [suppressImmediateFocusTooltip]);

  const showTooltip = useCallback(
    (concept: ResolvedConceptEntry, el: HTMLElement, fromFocus = false) => {
      if (fromFocus && suppressNextFocusTooltipRef.current) {
        suppressNextFocusTooltipRef.current = false;
        return;
      }
      setTooltip({ concept, anchorEl: el, rect: toAnchorRect(el) });
    },
    [],
  );

  const hideTooltip = useCallback(
    (conceptId: string, relatedTarget?: EventTarget | null) => {
      if (isRelatedTargetInside(relatedTarget, tooltipRef.current)) {
        return;
      }
      clearTooltipIfMatches(conceptId);
    },
    [clearTooltipIfMatches],
  );

  const openPopover = useCallback((concept: ResolvedConceptEntry, el: HTMLElement) => {
    setTooltip(null);
    setPopover({ concept, anchorEl: el, rect: toAnchorRect(el) });
  }, []);

  const isTooltipVisible = tooltip !== null && popover === null;
  const isPopoverVisible = popover !== null;

  useAnchorName(isTooltipVisible ? tooltip.anchorEl : null, TOOLTIP_ANCHOR_NAME);
  useAnchorName(isPopoverVisible ? popover.anchorEl : null, POPOVER_ANCHOR_NAME);

  useNativePopoverLifecycle(tooltipRef, isTooltipVisible);
  useNativePopoverLifecycle(popoverRef, isPopoverVisible, handleNativePopoverClose);

  // WCAG 1.4.13 Dismissible: Esc dismisses tooltip without moving focus off trigger.
  useEffect(() => {
    if (!isTooltipVisible) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setTooltip(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isTooltipVisible]);

  // Minimal fallback for environments without native Popover API (e.g. jsdom).
  useEffect(() => {
    if (!isPopoverVisible || hasNativePopover) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closePopover({ restoreFocus: true });
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) {
        return;
      }
      if (popoverRef.current?.contains(target)) {
        return;
      }
      if (target.closest('[data-inline-concept-trigger="true"]')) {
        return;
      }
      closePopover({ restoreFocus: false });
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [closePopover, hasNativePopover, isPopoverVisible]);

  const relatedSection: ManualSection | undefined = popover?.concept.relatedManualSectionId
    ? registry.resolveManualSection(popover.concept.relatedManualSectionId, activeStageId)
    : undefined;

  const tooltipStyle =
    !hasPositionArea && isTooltipVisible
      ? computeClampedPosition(tooltip.rect, 280, 76)
      : undefined;
  const popoverStyle =
    !hasPositionArea && isPopoverVisible
      ? computeClampedPosition(popover.rect, 340, 230)
      : undefined;

  return (
    <InlineConceptContext.Provider
      value={{
        registry,
        activeStageId,
        tooltipId,
        popoverId,
        activeTooltipConceptId: isTooltipVisible ? tooltip.concept.id : null,
        activePopoverConceptId: isPopoverVisible ? popover.concept.id : null,
        showTooltip,
        hideTooltip,
        openPopover,
      }}
    >
      {children}

      {isTooltipVisible && (
        <div
          ref={tooltipRef}
          id={tooltipId}
          popover="manual"
          className={`cc-concept-tooltip${hasNativePopover ? '' : ' is-popover-fallback-open'}`}
          data-testid="inline-concept-tooltip"
          role="tooltip"
          style={tooltipStyle}
          onMouseLeave={(e) => {
            if (isRelatedTargetInside(e.relatedTarget, tooltip.anchorEl)) {
              return;
            }
            clearTooltipIfMatches(tooltip.concept.id);
          }}
        >
          <div className="cc-concept-tooltip-title">{tooltip.concept.title}</div>
          <div className="cc-concept-tooltip-summary">{tooltip.concept.shortSummary}</div>
        </div>
      )}

      {isPopoverVisible && (
        <div
          ref={popoverRef}
          id={popoverId}
          popover="auto"
          className={`cc-concept-popover${hasNativePopover ? '' : ' is-popover-fallback-open'}`}
          data-testid="inline-concept-popover"
          role="dialog"
          aria-labelledby={popoverTitleId}
          style={popoverStyle}
        >
          <div className="cc-concept-popover-head">
            <div>
              <div id={popoverTitleId} className="cc-concept-popover-title">
                {popover.concept.title}
              </div>
              <span className="cc-concept-category">{popover.concept.category}</span>
            </div>
            <button
              type="button"
              className="cc-win-btn"
              data-testid="inline-concept-popover-close"
              aria-label="닫기"
              onClick={() => closePopover({ restoreFocus: true })}
            >
              ×
            </button>
          </div>

          <div className="cc-concept-popover-section">
            <div className="cc-concept-popover-label">한 줄 요약</div>
            <p className="cc-concept-popover-text">{popover.concept.shortSummary}</p>
          </div>

          <div className="cc-concept-popover-section">
            <div className="cc-concept-popover-label">쉬운 비유</div>
            <p className="cc-concept-popover-text">{popover.concept.analogy}</p>
          </div>

          <div className="cc-concept-popover-actions">
            <button
              type="button"
              className="cc-concept-deeplink-btn"
              onClick={() => {
                const conceptId = popover.concept.id;
                closePopover({ restoreFocus: false });
                onOpenConceptHelp(conceptId);
              }}
            >
              Concepts &amp; Help에서 자세히 보기
            </button>
            {relatedSection && relatedSection.unlocked && (
              <button
                type="button"
                className="cc-concept-deeplink-btn"
                onClick={() => {
                  const sectionId = relatedSection.id;
                  closePopover({ restoreFocus: false });
                  onOpenManualSection(sectionId);
                }}
              >
                관련 기술 문서 →
              </button>
            )}
          </div>
        </div>
      )}
    </InlineConceptContext.Provider>
  );
}

export function InlineConceptText({ text }: { text: string }) {
  const ctx = useContext(InlineConceptContext);
  const segments = ctx
    ? ctx.registry.tokenizeInlineConcepts(text, ctx.activeStageId)
    : tokenizeInlineConcepts(text, []);

  return (
    <>
      {segments.map((seg, index) => {
        if (seg.type === 'text') {
          return <Fragment key={index}>{seg.text}</Fragment>;
        }
        const concept = seg.concept;
        const isCode = seg.type === 'code';
        if (!concept || !ctx) {
          return (
            <code key={index} className="cc-code-chip">
              {seg.text}
            </code>
          );
        }
        const isPopoverOpenForTerm = ctx.activePopoverConceptId === concept.id;
        const isTooltipOpenForTerm = ctx.activeTooltipConceptId === concept.id;
        return (
          <button
            key={index}
            type="button"
            className={isCode ? 'cc-code-chip is-concept-term' : 'cc-inline-term'}
            data-concept-id={concept.id}
            data-inline-concept-trigger="true"
            aria-haspopup="dialog"
            aria-expanded={isPopoverOpenForTerm}
            aria-controls={isPopoverOpenForTerm ? ctx.popoverId : undefined}
            aria-describedby={isTooltipOpenForTerm ? ctx.tooltipId : undefined}
            onMouseEnter={(e) => ctx.showTooltip(concept, e.currentTarget, false)}
            onMouseLeave={(e) => ctx.hideTooltip(concept.id, e.relatedTarget)}
            onFocus={(e) => ctx.showTooltip(concept, e.currentTarget, true)}
            onBlur={(e) => ctx.hideTooltip(concept.id, e.relatedTarget)}
            onClick={(e) => {
              e.stopPropagation();
              ctx.openPopover(concept, e.currentTarget);
            }}
          >
            {seg.text}
          </button>
        );
      })}
    </>
  );
}
