// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SpotlightOverlay } from '../../src/renderer/workbench/SpotlightOverlay';
import type { SpotlightWalkthroughState } from '../../src/renderer/workbench/spotlightWalkthroughModel';

function makeState(overrides: Partial<SpotlightWalkthroughState> = {}): SpotlightWalkthroughState {
  return {
    stageId: '0-1',
    phase: 'welcome',
    currentStepIndex: 0,
    isVisible: true,
    ...overrides,
  };
}

describe('SpotlightOverlay <dialog popover="manual"> modernization', () => {
  const originalShowPopover = HTMLElement.prototype.showPopover;
  const originalHidePopover = HTMLElement.prototype.hidePopover;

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
    vi.restoreAllMocks();
  });

  it('renders welcome phase as <dialog popover="manual"> with aria-labelledby and calls showPopover without setting open when native Popover API exists', () => {
    const showPopover = vi.fn();
    const hidePopover = vi.fn();
    HTMLElement.prototype.showPopover = showPopover;
    HTMLElement.prototype.hidePopover = hidePopover;

    const { unmount } = render(
      <SpotlightOverlay
        state={makeState({ phase: 'welcome' })}
        onStart={vi.fn()}
        onPrev={vi.fn()}
        onNext={vi.fn()}
        onHide={vi.fn()}
      />,
    );

    const welcomeCard = screen.getByTestId('spotlight-welcome-card');
    expect(welcomeCard.tagName).toBe('DIALOG');
    expect(welcomeCard).toHaveAttribute('popover', 'manual');
    expect(welcomeCard).not.toHaveAttribute('open');

    const labelledBy = welcomeCard.getAttribute('aria-labelledby');
    expect(labelledBy).toBeTruthy();
    expect(document.getElementById(labelledBy!)).toHaveTextContent(
      'Charge Craft 실습실에 오신 것을 환영합니다',
    );
    expect(showPopover).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(screen.getByTestId('spotlight-start-btn'));

    unmount();
  });

  it('renders steps phase as <dialog popover="manual"> with aria-labelledby, moves focus on step entry/change, and falls back to open attribute in jsdom', () => {
    const { rerender } = render(
      <SpotlightOverlay
        state={makeState({ phase: 'welcome' })}
        onStart={vi.fn()}
        onPrev={vi.fn()}
        onNext={vi.fn()}
        onHide={vi.fn()}
      />,
    );

    const welcomeDialog = screen.getByRole('dialog');
    expect(welcomeDialog).toBe(screen.getByTestId('spotlight-welcome-card'));
    expect(welcomeDialog).toHaveAttribute('open');
    expect(document.activeElement).toBe(screen.getByTestId('spotlight-start-btn'));

    // Enter Step 0 (requiresNextButton: true) -> focus enters Next button
    rerender(
      <SpotlightOverlay
        state={makeState({ phase: 'steps', currentStepIndex: 0 })}
        onStart={vi.fn()}
        onPrev={vi.fn()}
        onNext={vi.fn()}
        onHide={vi.fn()}
      />,
    );

    const step0Dialog = screen.getByRole('dialog');
    expect(step0Dialog.tagName).toBe('DIALOG');
    expect(step0Dialog).toBe(screen.getByTestId('spotlight-tooltip'));
    expect(step0Dialog).toHaveAttribute('popover', 'manual');
    expect(step0Dialog).toHaveAttribute('open');

    const step0LabelId = step0Dialog.getAttribute('aria-labelledby');
    expect(step0LabelId).toBeTruthy();
    expect(document.getElementById(step0LabelId!)).toHaveTextContent(
      /1\.\s*목표 부품 STATUS LED 확인/,
    );
    expect(document.activeElement).toBe(screen.getByTestId('spotlight-next-btn'));

    // Advance to Step 2 (open-gpio-doc, requiresNextButton: false) -> focus lands inside step dialog
    rerender(
      <SpotlightOverlay
        state={makeState({ phase: 'steps', currentStepIndex: 2 })}
        onStart={vi.fn()}
        onPrev={vi.fn()}
        onNext={vi.fn()}
        onHide={vi.fn()}
      />,
    );

    const step2Dialog = screen.getByRole('dialog');
    const step2LabelId = step2Dialog.getAttribute('aria-labelledby');
    expect(step2LabelId).toBeTruthy();
    expect(document.getElementById(step2LabelId!)).toHaveTextContent(
      /3\.\s*GPIO 데이터시트 바로가기 클릭/,
    );
    expect(step2Dialog.contains(document.activeElement)).toBe(true);
  });

  it('restores focus to the original trigger on close/hide when connected', () => {
    const triggerBtn = document.createElement('button');
    triggerBtn.textContent = 'Prev Trigger';
    document.body.appendChild(triggerBtn);
    triggerBtn.focus();

    const { unmount } = render(
      <SpotlightOverlay
        state={makeState({ phase: 'steps', currentStepIndex: 0 })}
        onStart={vi.fn()}
        onPrev={vi.fn()}
        onNext={vi.fn()}
        onHide={vi.fn()}
      />,
    );
    expect(document.activeElement).toBe(screen.getByTestId('spotlight-next-btn'));

    fireEvent.click(screen.getByTestId('spotlight-hide-btn'));
    unmount();

    expect(document.activeElement).toBe(triggerBtn);
    triggerBtn.remove();
  });

  it('falls back to focusing spotlight-resume-btn when hidden and the original trigger is detached', () => {
    const detachedTrigger = document.createElement('button');
    document.body.appendChild(detachedTrigger);
    detachedTrigger.focus();

    const { unmount } = render(
      <SpotlightOverlay
        state={makeState({ phase: 'welcome' })}
        onStart={vi.fn()}
        onPrev={vi.fn()}
        onNext={vi.fn()}
        onHide={vi.fn()}
      />,
    );

    // Simulate stage navigation detaching the original trigger and mounting resume button on hide
    detachedTrigger.remove();
    const resumeBtn = document.createElement('button');
    resumeBtn.setAttribute('data-testid', 'spotlight-resume-btn');
    document.body.appendChild(resumeBtn);

    fireEvent.click(screen.getByTestId('spotlight-hide-btn'));
    unmount();

    // Fallback focus to resume button
    expect(document.activeElement).toBe(resumeBtn);
    resumeBtn.remove();
  });

  it('does not steal focus from external editor controls when auto-advancing into an interactive step', () => {
    const externalEditor = document.createElement('textarea');
    document.body.appendChild(externalEditor);

    const { rerender } = render(
      <SpotlightOverlay
        state={makeState({ phase: 'steps', currentStepIndex: 4 })}
        onStart={vi.fn()}
        onPrev={vi.fn()}
        onNext={vi.fn()}
        onHide={vi.fn()}
      />,
    );

    // User focuses external editor and types solution, triggering auto-advance to Step 5 (run-sandbox)
    externalEditor.focus();
    expect(document.activeElement).toBe(externalEditor);

    rerender(
      <SpotlightOverlay
        state={makeState({ phase: 'steps', currentStepIndex: 5 })}
        onStart={vi.fn()}
        onPrev={vi.fn()}
        onNext={vi.fn()}
        onHide={vi.fn()}
      />,
    );

    expect(document.activeElement).toBe(externalEditor);
    externalEditor.remove();
  });
});
