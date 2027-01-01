// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import {
  InlineConceptProvider,
  InlineConceptText,
} from '../../src/renderer/workbench/InlineConceptText';

function renderConcepts(
  text = 'GPIO 레지스터를 설정합니다.',
  callbacks?: {
    onOpenConceptHelp?: (id: string) => void;
    onOpenManualSection?: (id: string) => void;
  },
) {
  const registry = new CurriculumRegistry();
  return render(
    <InlineConceptProvider
      registry={registry}
      activeStageId="1-1"
      onOpenConceptHelp={callbacks?.onOpenConceptHelp ?? vi.fn()}
      onOpenManualSection={callbacks?.onOpenManualSection ?? vi.fn()}
    >
      <p>
        <InlineConceptText text={text} />
      </p>
      <button type="button" data-testid="outside-btn">
        Outside
      </button>
    </InlineConceptProvider>,
  );
}

describe('InlineConceptText Popover API & WCAG 1.4.13 tooltip', () => {
  const originalShowPopover = HTMLElement.prototype.showPopover;
  const originalHidePopover = HTMLElement.prototype.hidePopover;
  const originalMatches = HTMLElement.prototype.matches;

  afterEach(() => {
    if (originalShowPopover) {
      HTMLElement.prototype.showPopover = originalShowPopover;
    } else {
      delete (HTMLElement.prototype as { showPopover?: unknown }).showPopover;
    }
    if (originalHidePopover) {
      HTMLElement.prototype.hidePopover = originalHidePopover;
    } else {
      delete (HTMLElement.prototype as { hidePopover?: unknown }).hidePopover;
    }
    HTMLElement.prototype.matches = originalMatches;
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('uses popover="auto" with aria-labelledby and native toggle close without global keydown/pointerdown listeners when Popover API is supported', async () => {
    const showPopover = vi.fn();
    const hidePopover = vi.fn();
    HTMLElement.prototype.showPopover = showPopover;
    HTMLElement.prototype.hidePopover = hidePopover;

    const addDocListenerSpy = vi.spyOn(document, 'addEventListener');
    renderConcepts();

    const trigger = screen.getByRole('button', { name: 'GPIO' });
    expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(trigger);

    const popover = screen.getByTestId('inline-concept-popover');
    expect(popover).toHaveAttribute('popover', 'auto');
    expect(popover).toHaveAttribute('role', 'dialog');
    const labelledBy = popover.getAttribute('aria-labelledby');
    expect(labelledBy).toBeTruthy();
    expect(document.getElementById(labelledBy!)).toHaveTextContent(/GPIO/i);

    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(trigger).toHaveAttribute('aria-controls', popover.id);
    expect(showPopover).toHaveBeenCalledTimes(1);

    // No global document keydown/pointerdown listeners should be registered for popover="auto"
    const registeredEvents = addDocListenerSpy.mock.calls.map(([eventName]) => eventName);
    expect(registeredEvents).not.toContain('pointerdown');
    expect(registeredEvents).not.toContain('keydown');

    // Native popover toggle(closed) syncs React state and suppresses immediate focus-restore tooltip
    act(() => {
      const toggleEvent = new Event('toggle');
      Object.defineProperty(toggleEvent, 'newState', { value: 'closed' });
      popover.dispatchEvent(toggleEvent);
      trigger.focus();
    });

    expect(screen.queryByTestId('inline-concept-popover')).not.toBeInTheDocument();
    expect(screen.queryByTestId('inline-concept-tooltip')).not.toBeInTheDocument();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    // Subsequent genuine focus after microtask shows tooltip normally
    await Promise.resolve();
    act(() => {
      trigger.blur();
      trigger.focus();
    });
    expect(screen.getByTestId('inline-concept-tooltip')).toBeInTheDocument();
  });

  it('falls back to Esc and outside pointerdown in jsdom and restores focus only on explicit keyboard/button dismiss', async () => {
    renderConcepts();

    const trigger = screen.getByRole('button', { name: 'GPIO' });
    const otherTrigger = screen.getByRole('button', { name: '레지스터' });
    const outsideBtn = screen.getByTestId('outside-btn');

    // Esc dismiss when trigger is already focused does NOT leave focus-tooltip suppression stuck
    act(() => {
      trigger.focus();
    });
    fireEvent.click(trigger);
    expect(screen.getByTestId('inline-concept-popover')).toHaveAttribute('popover', 'auto');
    expect(screen.getByTestId('inline-concept-popover')).toHaveClass('is-popover-fallback-open');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('inline-concept-popover')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);
    expect(screen.queryByTestId('inline-concept-tooltip')).not.toBeInTheDocument();

    // Next genuine focus on another concept trigger still shows its tooltip
    act(() => {
      otherTrigger.focus();
    });
    expect(screen.getByTestId('inline-concept-tooltip')).toHaveTextContent(/레지스터/i);
    act(() => {
      otherTrigger.blur();
    });

    // × button dismiss restores focus to trigger without immediately re-opening tooltip
    fireEvent.click(trigger);
    fireEvent.click(screen.getByTestId('inline-concept-popover-close'));
    expect(screen.queryByTestId('inline-concept-popover')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);
    expect(screen.queryByTestId('inline-concept-tooltip')).not.toBeInTheDocument();
    await Promise.resolve();

    // Outside click dismiss does NOT steal focus away from outside element
    fireEvent.click(trigger);
    act(() => {
      outsideBtn.focus();
    });
    fireEvent.pointerDown(outsideBtn);
    expect(screen.queryByTestId('inline-concept-popover')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(outsideBtn);
  });

  it('satisfies WCAG 1.4.13 on tooltip: hoverable, dismissible via Esc keeping focus on trigger, persistent, and uses popover="manual"', () => {
    vi.useFakeTimers();
    renderConcepts();

    const trigger = screen.getByRole('button', { name: 'GPIO' });
    act(() => {
      trigger.focus();
    });

    const tooltip = screen.getByTestId('inline-concept-tooltip');
    expect(tooltip).toHaveAttribute('role', 'tooltip');
    expect(tooltip).toHaveAttribute('popover', 'manual');
    expect(tooltip.getAttribute('popover')).not.toBe('hint');
    expect(trigger).not.toHaveAttribute('interestfor');
    expect(trigger).toHaveAttribute('aria-describedby', tooltip.id);

    // Persistent: stays open even after long idle while focused/hovered
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(screen.getByTestId('inline-concept-tooltip')).toBeInTheDocument();

    // Hoverable: moving pointer from trigger onto tooltip keeps it open
    fireEvent.mouseEnter(trigger);
    fireEvent.mouseLeave(trigger, { relatedTarget: tooltip });
    expect(screen.getByTestId('inline-concept-tooltip')).toBeInTheDocument();

    // Leaving tooltip hides it
    fireEvent.mouseLeave(tooltip, { relatedTarget: document.body });
    expect(screen.queryByTestId('inline-concept-tooltip')).not.toBeInTheDocument();

    // Dismissible: Esc closes tooltip without moving focus off trigger
    fireEvent.mouseEnter(trigger);
    expect(screen.getByTestId('inline-concept-tooltip')).toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('inline-concept-tooltip')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);
  });

  it('does not leak forbidden Chromium 143+ attributes on concept triggers or overlays', () => {
    renderConcepts();
    const trigger = screen.getByRole('button', { name: 'GPIO' });
    fireEvent.mouseEnter(trigger);
    const tooltip = screen.getByTestId('inline-concept-tooltip');
    expect(trigger).not.toHaveAttribute('interestfor');
    expect(tooltip).not.toHaveAttribute('popover', 'hint');

    fireEvent.click(trigger);
    const popover = screen.getByTestId('inline-concept-popover');
    expect(popover).not.toHaveAttribute('popover', 'hint');
  });
});
