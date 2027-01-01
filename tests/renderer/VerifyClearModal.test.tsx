// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { VerifyClearModal } from '../../src/renderer/workbench/VerifyClearModal';
import type { VerifyFeedbackState } from '../../src/core/session/verifyFeedbackModel';

const PASS_FEEDBACK: VerifyFeedbackState = {
  stageId: '0-1',
  outcome: 'pass',
  scenarios: [
    { id: 1, name: 'Pin 1 DIR 출력 설정 및 인접 비트 보존', status: 'passed' },
    { id: 2, name: 'Pin 1 STATUS_LED ON', status: 'passed' },
  ],
  isStale: false,
  isInlineDismissed: false,
  isModalOpen: true,
  regressedStageIds: [],
};

describe('VerifyClearModal', () => {
  it('renders clear modal with pass badge, stage title, scenarios, and next stage CTA when PASS modal is open', () => {
    render(
      <VerifyClearModal
        feedback={PASS_FEEDBACK}
        stageTitle="0-1. 첫 번째 LED 켜기"
        recommendedNextStage={{ id: '1-1', title: '1-1. 비트와 LED' }}
        onClose={vi.fn()}
        onNavigateToStage={vi.fn()}
        onOpenTechTree={vi.fn()}
      />,
    );

    const modal = screen.getByTestId('verify-clear-modal');
    expect(modal.tagName).toBe('DIALOG');
    expect(modal).toHaveAttribute('closedby', 'any');
    expect(modal).not.toHaveAttribute('role');
    expect(modal).not.toHaveAttribute('aria-modal');
    expect(modal).toHaveAccessibleName('0-1. 첫 번째 LED 켜기');
    expect(modal).toBeInTheDocument();
    expect(modal).toHaveTextContent('PASS');
    expect(modal).toHaveTextContent('2/2 통과');
    expect(modal).toHaveTextContent('0-1. 첫 번째 LED 켜기');
    expect(screen.getByTestId('verify-clear-modal-scenario-1')).toHaveTextContent('✓');
    expect(screen.getByTestId('verify-clear-modal-scenario-1')).toHaveTextContent(
      'Pin 1 DIR 출력 설정 및 인접 비트 보존',
    );
    expect(screen.getByTestId('verify-clear-modal-scenario-2')).toHaveTextContent('✓');
    expect(modal).toHaveTextContent('1-1. 비트와 LED');
    expect(screen.getByTestId('verify-clear-modal-next-stage-btn')).toHaveTextContent(
      '다음 스테이지로 이동 →',
    );
    expect(screen.getByTestId('verify-clear-modal-tech-tree-btn')).toHaveTextContent(
      '테크 트리 보기',
    );
    expect(screen.getByTestId('verify-clear-modal-keep-coding-btn')).toHaveTextContent(
      '계속 코드 보기',
    );
  });

  it('omits next stage button and highlights Tech Tree CTA when no next stage exists (e.g. ch5-cert)', () => {
    render(
      <VerifyClearModal
        feedback={{
          ...PASS_FEEDBACK,
          stageId: 'ch5-cert',
          scenarios: [{ id: 1, name: '최종 EVSE 인증 시나리오', status: 'passed' }],
        }}
        stageTitle="Ch 5 Final EVSE Certification"
        recommendedNextStage={null}
        onClose={vi.fn()}
        onNavigateToStage={vi.fn()}
        onOpenTechTree={vi.fn()}
      />,
    );

    const modal = screen.getByTestId('verify-clear-modal');
    expect(modal).toHaveTextContent('1/1 통과');
    expect(screen.queryByTestId('verify-clear-modal-next-stage-btn')).not.toBeInTheDocument();
    const techTreeBtn = screen.getByTestId('verify-clear-modal-tech-tree-btn');
    expect(techTreeBtn).toBeInTheDocument();
    expect(techTreeBtn).toHaveClass('is-primary');
  });

  it('does not render when modal is closed or outcome is not pass', () => {
    const { rerender } = render(
      <VerifyClearModal
        feedback={{ ...PASS_FEEDBACK, isModalOpen: false }}
        stageTitle="0-1. 첫 번째 LED 켜기"
        recommendedNextStage={{ id: '1-1', title: '1-1. 비트와 LED' }}
        onClose={vi.fn()}
        onNavigateToStage={vi.fn()}
        onOpenTechTree={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('verify-clear-modal')).not.toBeInTheDocument();

    rerender(
      <VerifyClearModal
        feedback={{ ...PASS_FEEDBACK, outcome: 'fail', isModalOpen: true }}
        stageTitle="0-1. 첫 번째 LED 켜기"
        recommendedNextStage={{ id: '1-1', title: '1-1. 비트와 LED' }}
        onClose={vi.fn()}
        onNavigateToStage={vi.fn()}
        onOpenTechTree={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('verify-clear-modal')).not.toBeInTheDocument();

    rerender(
      <VerifyClearModal
        feedback={null}
        stageTitle="0-1. 첫 번째 LED 켜기"
        recommendedNextStage={null}
        onClose={vi.fn()}
        onNavigateToStage={vi.fn()}
        onOpenTechTree={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('verify-clear-modal')).not.toBeInTheDocument();
  });

  it('calls onClose on keep coding button, close button, backdrop click, and Escape key (but not inner click)', () => {
    const onClose = vi.fn();
    render(
      <VerifyClearModal
        feedback={PASS_FEEDBACK}
        stageTitle="0-1. 첫 번째 LED 켜기"
        recommendedNextStage={{ id: '1-1', title: '1-1. 비트와 LED' }}
        onClose={onClose}
        onNavigateToStage={vi.fn()}
        onOpenTechTree={vi.fn()}
      />,
    );

    const modal = screen.getByTestId('verify-clear-modal');
    modal.getBoundingClientRect = () => new DOMRect(100, 100, 460, 380);

    fireEvent.click(modal, { clientX: 200, clientY: 200 });
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('verify-clear-modal-keep-coding-btn'));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('verify-clear-modal-close-btn'));
    expect(onClose).toHaveBeenCalledTimes(2);

    // Light-dismiss click outside dialog bounds (fallback when closedBy is unavailable in jsdom)
    fireEvent.click(modal, { clientX: 20, clientY: 20 });
    expect(onClose).toHaveBeenCalledTimes(3);

    // Native <dialog> cancel event (Esc)
    fireEvent(modal, new Event('cancel', { cancelable: true }));
    expect(onClose).toHaveBeenCalledTimes(4);
  });

  it('invokes navigation and tech tree callbacks from CTA buttons', () => {
    const onNavigateToStage = vi.fn();
    const onOpenTechTree = vi.fn();

    render(
      <VerifyClearModal
        feedback={PASS_FEEDBACK}
        stageTitle="0-1. 첫 번째 LED 켜기"
        recommendedNextStage={{ id: '1-1', title: '1-1. 비트와 LED' }}
        onClose={vi.fn()}
        onNavigateToStage={onNavigateToStage}
        onOpenTechTree={onOpenTechTree}
      />,
    );

    fireEvent.click(screen.getByTestId('verify-clear-modal-next-stage-btn'));
    expect(onNavigateToStage).toHaveBeenCalledWith('1-1');

    fireEvent.click(screen.getByTestId('verify-clear-modal-tech-tree-btn'));
    expect(onOpenTechTree).toHaveBeenCalledTimes(1);
  });

  it('renders regression warning banner only when regressedStageIds is non-empty and wires quick actions', () => {
    const onNavigateToStage = vi.fn();
    const onOpenTechTree = vi.fn();

    const { rerender } = render(
      <VerifyClearModal
        feedback={PASS_FEEDBACK}
        stageTitle="1-3. 보조 스위치 입력"
        recommendedNextStage={{ id: '1-4', title: '1-4. ADC' }}
        onClose={vi.fn()}
        onNavigateToStage={onNavigateToStage}
        onOpenTechTree={onOpenTechTree}
      />,
    );
    expect(screen.queryByTestId('verify-clear-modal-regression-banner')).not.toBeInTheDocument();

    rerender(
      <VerifyClearModal
        feedback={{
          ...PASS_FEEDBACK,
          stageId: '1-3',
          regressedStageIds: ['1-1', '1-2'],
        }}
        stageTitle="1-3. 보조 스위치 입력"
        recommendedNextStage={{ id: '1-4', title: '1-4. ADC' }}
        onClose={vi.fn()}
        onNavigateToStage={onNavigateToStage}
        onOpenTechTree={onOpenTechTree}
      />,
    );

    const banner = screen.getByTestId('verify-clear-modal-regression-banner');
    expect(banner).toBeInTheDocument();
    expect(banner).toHaveTextContent('1-1');
    expect(banner).toHaveTextContent('1-2');

    fireEvent.click(screen.getByTestId('verify-clear-modal-regression-stage-1-1'));
    expect(onNavigateToStage).toHaveBeenCalledWith('1-1');

    fireEvent.click(screen.getByTestId('verify-clear-modal-regression-tech-tree-btn'));
    expect(onOpenTechTree).toHaveBeenCalledTimes(1);
  });
});
