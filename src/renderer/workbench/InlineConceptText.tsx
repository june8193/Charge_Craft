import {
  Fragment,
  createContext,
  useCallback,
  useContext,
  useEffect,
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

interface AnchorRect {
  left: number;
  top: number;
  bottom: number;
  right: number;
}

interface ActiveConceptOverlay {
  concept: ResolvedConceptEntry;
  rect: AnchorRect;
}

interface InlineConceptContextValue {
  registry: CurriculumRegistry;
  activeStageId?: string;
  showTooltip: (concept: ResolvedConceptEntry, el: HTMLElement) => void;
  hideTooltip: (conceptId: string) => void;
  openPopover: (concept: ResolvedConceptEntry, el: HTMLElement) => void;
}

const InlineConceptContext = createContext<InlineConceptContextValue | null>(null);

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
  const [tooltip, setTooltip] = useState<ActiveConceptOverlay | null>(null);
  const [popover, setPopover] = useState<ActiveConceptOverlay | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const closePopover = useCallback(() => {
    setPopover(null);
  }, []);

  const showTooltip = useCallback((concept: ResolvedConceptEntry, el: HTMLElement) => {
    setTooltip({ concept, rect: toAnchorRect(el) });
  }, []);

  const hideTooltip = useCallback((conceptId: string) => {
    setTooltip((prev) => (prev?.concept.id === conceptId ? null : prev));
  }, []);

  const openPopover = useCallback((concept: ResolvedConceptEntry, el: HTMLElement) => {
    setTooltip(null);
    setPopover({ concept, rect: toAnchorRect(el) });
  }, []);

  useEffect(() => {
    if (!popover) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closePopover();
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
      closePopover();
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [closePopover, popover]);

  const relatedSection: ManualSection | undefined = popover?.concept.relatedManualSectionId
    ? registry.resolveManualSection(popover.concept.relatedManualSectionId, activeStageId)
    : undefined;

  const tooltipPos = tooltip ? computeClampedPosition(tooltip.rect, 280, 76) : null;
  const popoverPos = popover ? computeClampedPosition(popover.rect, 340, 230) : null;

  return (
    <InlineConceptContext.Provider
      value={{ registry, activeStageId, showTooltip, hideTooltip, openPopover }}
    >
      {children}

      {tooltip && !popover && tooltipPos && (
        <div
          className="cc-concept-tooltip"
          data-testid="inline-concept-tooltip"
          role="tooltip"
          style={{ left: tooltipPos.left, top: tooltipPos.top }}
        >
          <div className="cc-concept-tooltip-title">{tooltip.concept.title}</div>
          <div className="cc-concept-tooltip-summary">{tooltip.concept.shortSummary}</div>
        </div>
      )}

      {popover && popoverPos && (
        <div
          ref={popoverRef}
          className="cc-concept-popover"
          data-testid="inline-concept-popover"
          role="dialog"
          aria-label={popover.concept.title}
          style={{ left: popoverPos.left, top: popoverPos.top }}
        >
          <div className="cc-concept-popover-head">
            <div>
              <div className="cc-concept-popover-title">{popover.concept.title}</div>
              <span className="cc-concept-category">{popover.concept.category}</span>
            </div>
            <button
              type="button"
              className="cc-win-btn"
              data-testid="inline-concept-popover-close"
              aria-label="닫기"
              onClick={closePopover}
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
                closePopover();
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
                  closePopover();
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
        return (
          <button
            key={index}
            type="button"
            className={isCode ? 'cc-code-chip is-concept-term' : 'cc-inline-term'}
            data-concept-id={concept.id}
            data-inline-concept-trigger="true"
            onMouseEnter={(e) => ctx.showTooltip(concept, e.currentTarget)}
            onMouseLeave={() => ctx.hideTooltip(concept.id)}
            onFocus={(e) => ctx.showTooltip(concept, e.currentTarget)}
            onBlur={() => ctx.hideTooltip(concept.id)}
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
