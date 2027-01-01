// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { STAGE_DEFINITIONS } from '../../src/core/curriculum/curriculumData';
import { StageGoalDialog } from '../../src/renderer/workbench/StageGoalDialog';

describe('StageGoalDialog', () => {
  it('renders intro headline, oneLiner, bullets, goal, category badge, and single primary CTA when open', () => {
    render(
      <StageGoalDialog
        isOpen={true}
        stage={STAGE_DEFINITIONS['1-1']}
        isCleared={false}
        onClose={vi.fn()}
      />,
    );

    const dialog = screen.getByTestId('stage-goal-dialog');
    expect(dialog.tagName).toBe('DIALOG');
    expect(dialog).toHaveAttribute('closedby', 'any');
    expect(dialog).not.toHaveAttribute('role');
    expect(dialog).not.toHaveAttribute('aria-modal');
    expect(dialog).toHaveAccessibleName(STAGE_DEFINITIONS['1-1'].intro!.headline);
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveTextContent('Stage 1-1 · CH 1');
    expect(screen.queryByTestId('stage-goal-dialog-cleared-badge')).not.toBeInTheDocument();
    expect(dialog).toHaveTextContent(STAGE_DEFINITIONS['1-1'].intro!.headline);
    expect(dialog).toHaveTextContent(STAGE_DEFINITIONS['1-1'].intro!.oneLiner);
    for (const bullet of STAGE_DEFINITIONS['1-1'].intro!.bullets) {
      expect(dialog).toHaveTextContent(bullet);
    }
    expect(dialog).toHaveTextContent(STAGE_DEFINITIONS['1-1'].intro!.goal);

    const ctaBtn = screen.getByTestId('stage-goal-dialog-cta-btn');
    expect(ctaBtn).toHaveTextContent('미션 시작하기 →');
    // Only one footer action button
    const actionButtons = dialog.querySelectorAll('.cc-stage-goal-dialog-actions button');
    expect(actionButtons).toHaveLength(1);
  });

  it('renders CLEARED badge and 확인 CTA when revisiting a cleared stage', () => {
    render(
      <StageGoalDialog
        isOpen={true}
        stage={STAGE_DEFINITIONS['ch1-cert']}
        isCleared={true}
        onClose={vi.fn()}
      />,
    );

    const dialog = screen.getByTestId('stage-goal-dialog');
    expect(dialog).toHaveTextContent('Stage ch1-cert · CERT');
    expect(screen.getByTestId('stage-goal-dialog-cleared-badge')).toHaveTextContent('CLEARED');
    expect(screen.getByTestId('stage-goal-dialog-cta-btn')).toHaveTextContent('확인');
  });

  it('does not render when closed, stage is null, or stage is 0-1', () => {
    const { rerender } = render(
      <StageGoalDialog
        isOpen={false}
        stage={STAGE_DEFINITIONS['1-1']}
        isCleared={false}
        onClose={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('stage-goal-dialog')).not.toBeInTheDocument();

    rerender(
      <StageGoalDialog
        isOpen={true}
        stage={null}
        isCleared={false}
        onClose={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('stage-goal-dialog')).not.toBeInTheDocument();

    rerender(
      <StageGoalDialog
        isOpen={true}
        stage={STAGE_DEFINITIONS['0-1']}
        isCleared={false}
        onClose={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('stage-goal-dialog')).not.toBeInTheDocument();
  });

  it('calls onClose on primary CTA click, close button click, backdrop click, and Escape key (but not inner click)', () => {
    const onClose = vi.fn();
    render(
      <StageGoalDialog
        isOpen={true}
        stage={STAGE_DEFINITIONS['1-1']}
        isCleared={false}
        onClose={onClose}
      />,
    );

    const dialog = screen.getByTestId('stage-goal-dialog');
    dialog.getBoundingClientRect = () => new DOMRect(100, 100, 480, 320);

    fireEvent.click(dialog, { clientX: 200, clientY: 200 });
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('stage-goal-dialog-cta-btn'));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('stage-goal-dialog-close-btn'));
    expect(onClose).toHaveBeenCalledTimes(2);

    // Light-dismiss click outside dialog bounds (fallback when closedBy is unavailable in jsdom)
    fireEvent.click(dialog, { clientX: 20, clientY: 20 });
    expect(onClose).toHaveBeenCalledTimes(3);

    // Native <dialog> cancel event (Esc)
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    expect(onClose).toHaveBeenCalledTimes(4);
  });
});
