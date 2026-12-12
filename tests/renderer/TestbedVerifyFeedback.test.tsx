// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { SimulationSnapshot } from '../../src/core/simulation/SimulationSession';
import { TestbedStage } from '../../src/renderer/workbench/TestbedStage';
import { VerifyScenarioList } from '../../src/renderer/workbench/VerifyScenarioList';
import {
  advanceVerifyBuildPhase,
  advanceVerifyScenarioPlayback,
  createVerifyBuildingState,
  startVerifyScenarioTesting,
  type VerifyFeedbackState,
} from '../../src/renderer/workbench/verifyFeedbackModel';

const BASE_SNAPSHOT: SimulationSnapshot = {
  status: 'halted',
  elapsedMs: 1.2,
  cycleCount: 12000,
  pc: 0x08000040,
  location: null,
  sysRstSr: 1,
  sysCycleLo: 0,
  sysCycleHi: 0,
  gpioDir: 0x2,
  gpioOut: 0x2,
  gpioIn: 0,
  uart0Sr: 1,
  adc0Cr: 0,
  adc0Sr: 0,
  adc0Dr: 0,
  irqCtrlIer: 0,
  irqCtrlIpr: 0,
  irqCtrlPrio0: 0,
  irqCtrlGie: 0,
  tim0Cr: 0,
  tim0Psc: 0,
  tim0Arr: 0,
  tim0Ccr: 0,
  tim0Sr: 0,
  tim0Ier: 0,
  tim0Cnt: 0,
  cpVoltageMv: 12000,
  ppVoltageMv: 0,
  contactorCoilOn: false,
  statusLedOn: true,
  faultLedOn: false,
  auxInputOn: false,
  diodeShort: false,
  cpGlitchActive: false,
  hardFault: null,
  watchVariables: [],
};

function renderTestbed(overrides: Partial<React.ComponentProps<typeof TestbedStage>> = {}) {
  return render(
    <TestbedStage
      stageId="0-1"
      snapshot={BASE_SNAPSHOT}
      speed={1}
      isBuilding={false}
      isVerifying={false}
      onRun={vi.fn()}
      onPause={vi.fn()}
      onReset={vi.fn()}
      onVerify={vi.fn()}
      onChangeSpeed={vi.fn()}
      onToggleAux={vi.fn()}
      {...overrides}
    />,
  );
}

describe('TestbedStage inline verify feedback card', () => {
  it('renders PASS inline card with scenario checklist, next stage CTA, tech tree CTA, and dismiss button', () => {
    const onNavigateToStage = vi.fn();
    const onOpenTechTree = vi.fn();
    const onDismissVerifyFeedback = vi.fn();

    const feedback: VerifyFeedbackState = {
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

    renderTestbed({
      verifyFeedback: feedback,
      recommendedNextStage: { id: '1-1', title: '1-1. 비트와 LED' },
      onNavigateToStage,
      onOpenTechTree,
      onDismissVerifyFeedback,
    });

    const card = screen.getByTestId('testbed-verify-feedback-card');
    expect(card).toHaveTextContent('PASS');
    expect(card).toHaveTextContent('2/2 통과');
    expect(screen.getByTestId('verify-feedback-scenario-1')).toHaveTextContent('✓');
    expect(screen.getByTestId('verify-feedback-scenario-1')).toHaveTextContent(
      'Pin 1 DIR 출력 설정 및 인접 비트 보존',
    );
    expect(screen.getByTestId('verify-feedback-scenario-2')).toHaveTextContent('✓');
    expect(screen.queryByTestId('verify-feedback-stale-badge')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('verify-feedback-next-stage-btn'));
    expect(onNavigateToStage).toHaveBeenCalledWith('1-1');

    fireEvent.click(screen.getByTestId('verify-feedback-tech-tree-btn'));
    expect(onOpenTechTree).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('verify-feedback-dismiss-btn'));
    expect(onDismissVerifyFeedback).toHaveBeenCalledTimes(1);
  });

  it('omits next stage CTA when recommendedNextStage is null (e.g. ch5-cert)', () => {
    const feedback: VerifyFeedbackState = {
      stageId: 'ch5-cert',
      outcome: 'pass',
      scenarios: [{ id: 1, name: '전체 통합 인증', status: 'passed' }],
      isStale: false,
      isInlineDismissed: false,
      isModalOpen: true,
      regressedStageIds: [],
    };

    renderTestbed({
      stageId: 'ch5-cert',
      verifyFeedback: feedback,
      recommendedNextStage: null,
      onOpenTechTree: vi.fn(),
    });

    expect(screen.queryByTestId('verify-feedback-next-stage-btn')).not.toBeInTheDocument();
    expect(screen.getByTestId('verify-feedback-tech-tree-btn')).toBeInTheDocument();
  });

  it('renders FAIL inline card with N/M passed count, ✓/✕/○ icons, and diagnostics CTA', () => {
    const onOpenDiagnostics = vi.fn();
    const feedback: VerifyFeedbackState = {
      stageId: '1-1',
      outcome: 'fail',
      scenarios: [
        { id: 1, name: 'DIR 출력 설정', status: 'passed' },
        { id: 2, name: 'STATUS_LED ON', status: 'failed' },
        { id: 3, name: 'STATUS_LED OFF', status: 'pending' },
      ],
      isStale: false,
      isInlineDismissed: false,
      isModalOpen: false,
      regressedStageIds: [],
    };

    renderTestbed({
      stageId: '1-1',
      verifyFeedback: feedback,
      onOpenDiagnostics,
    });

    const card = screen.getByTestId('testbed-verify-feedback-card');
    expect(card).toHaveTextContent('FAIL');
    expect(card).toHaveTextContent('1/3 통과');
    expect(screen.getByTestId('verify-feedback-scenario-1')).toHaveTextContent('✓');
    expect(screen.getByTestId('verify-feedback-scenario-2')).toHaveTextContent('✕');
    expect(screen.getByTestId('verify-feedback-scenario-3')).toHaveTextContent('○');

    fireEvent.click(screen.getByTestId('verify-feedback-diag-btn'));
    expect(onOpenDiagnostics).toHaveBeenCalledTimes(1);
  });

  it('renders BUILD ERROR inline card with summary, diagnostics CTA, and stale badge when edited', () => {
    const onOpenDiagnostics = vi.fn();
    const feedback: VerifyFeedbackState = {
      stageId: '1-1',
      outcome: 'build_error',
      scenarios: [],
      buildErrorSummary: "expected ';' before '}' token",
      isStale: true,
      isInlineDismissed: false,
      isModalOpen: false,
      regressedStageIds: [],
    };

    renderTestbed({
      stageId: '1-1',
      verifyFeedback: feedback,
      onOpenDiagnostics,
    });

    const card = screen.getByTestId('testbed-verify-feedback-card');
    expect(card).toHaveTextContent('BUILD ERROR');
    expect(screen.getByTestId('verify-feedback-stale-badge')).toHaveTextContent(
      '코드 수정됨 · 재검증 필요',
    );
    expect(screen.getByTestId('verify-feedback-build-error-summary')).toHaveTextContent(
      "expected ';' before '}' token",
    );

    const diagBtn = screen.getByTestId('verify-feedback-diag-btn');
    expect(diagBtn).toHaveTextContent('진단 패널 보기');
    fireEvent.click(diagBtn);
    expect(onOpenDiagnostics).toHaveBeenCalledTimes(1);
  });

  it('hides inline card when isInlineDismissed is true', () => {
    const feedback: VerifyFeedbackState = {
      stageId: '0-1',
      outcome: 'pass',
      scenarios: [{ id: 1, name: 'Pin 1 DIR', status: 'passed' }],
      isStale: false,
      isInlineDismissed: true,
      isModalOpen: false,
      regressedStageIds: [],
    };

    renderTestbed({ verifyFeedback: feedback });
    expect(screen.queryByTestId('testbed-verify-feedback-card')).not.toBeInTheDocument();
  });

  it('renders regression warning banner in inline PASS card only when regressedStageIds is non-empty', () => {
    const onNavigateToStage = vi.fn();
    const onOpenTechTree = vi.fn();
    const baseFeedback: VerifyFeedbackState = {
      stageId: '1-2',
      outcome: 'pass',
      scenarios: [{ id: 1, name: '시나리오 1', status: 'passed' }],
      isStale: false,
      isInlineDismissed: false,
      isModalOpen: false,
      regressedStageIds: [],
    };

    const { rerender } = renderTestbed({
      stageId: '1-2',
      verifyFeedback: baseFeedback,
      onNavigateToStage,
      onOpenTechTree,
    });
    expect(screen.queryByTestId('verify-feedback-regression-banner')).not.toBeInTheDocument();

    rerender(
      <TestbedStage
        stageId="1-2"
        snapshot={BASE_SNAPSHOT}
        speed={1}
        isBuilding={false}
        isVerifying={false}
        onRun={vi.fn()}
        onPause={vi.fn()}
        onReset={vi.fn()}
        onVerify={vi.fn()}
        onChangeSpeed={vi.fn()}
        onToggleAux={vi.fn()}
        verifyFeedback={{ ...baseFeedback, regressedStageIds: ['1-1'] }}
        onNavigateToStage={onNavigateToStage}
        onOpenTechTree={onOpenTechTree}
      />,
    );

    const banner = screen.getByTestId('verify-feedback-regression-banner');
    expect(banner).toBeInTheDocument();
    expect(banner).toHaveTextContent('1-1');

    fireEvent.click(screen.getByTestId('verify-feedback-regression-stage-1-1'));
    expect(onNavigateToStage).toHaveBeenCalledWith('1-1');

    fireEvent.click(screen.getByTestId('verify-feedback-regression-tech-tree-btn'));
    expect(onOpenTechTree).toHaveBeenCalledTimes(1);
  });

  it('keeps card hidden before Verify, opens in BUILDING -> TESTING, shows tick bar previews, build row, auto-scroll, and disables Sandbox Run', () => {
    const scrollIntoViewSpy = vi.fn();
    const origScrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollIntoViewSpy;

    try {
      const { rerender } = renderTestbed({
        stageId: '3-1',
        verifyFeedback: null,
        isVerifying: false,
      });

      expect(screen.queryByTestId('testbed-verify-feedback-card')).not.toBeInTheDocument();
      expect(screen.getByTestId('sandbox-run-btn')).not.toBeDisabled();

      const building = createVerifyBuildingState('3-1');
      rerender(
        <TestbedStage
          stageId="3-1"
          snapshot={BASE_SNAPSHOT}
          speed={1}
          isBuilding={false}
          isVerifying={true}
          onRun={vi.fn()}
          onPause={vi.fn()}
          onReset={vi.fn()}
          onVerify={vi.fn()}
          onChangeSpeed={vi.fn()}
          onToggleAux={vi.fn()}
          verifyFeedback={building}
        />,
      );

      expect(screen.getByTestId('sandbox-run-btn')).toBeDisabled();
      const card = screen.getByTestId('testbed-verify-feedback-card');
      expect(card.querySelector('.cc-verify-status')).toHaveTextContent('BUILDING');
      expect(screen.getByTestId('verify-feedback-build-row')).toHaveTextContent('펌웨어 빌드');
      expect(screen.getByTestId('verify-feedback-build-row')).toHaveTextContent(
        '1/3 Makefile 확인…',
      );
      expect(screen.getByTestId('verify-tick-build')).toHaveClass('is-running');
      expect(screen.getByTestId('verify-tick-scenario-1')).toHaveClass('is-pending');

      // Hover & focus tick cells to verify 1-line item name preview
      fireEvent.mouseEnter(screen.getByTestId('verify-tick-scenario-1'));
      expect(screen.getByTestId('verify-tick-preview')).toHaveTextContent(
        building.scenarios[0]!.name,
      );
      fireEvent.focus(screen.getByTestId('verify-tick-build'));
      expect(screen.getByTestId('verify-tick-preview')).toHaveTextContent('펌웨어 빌드');

      const compilePhase = advanceVerifyBuildPhase(building, 'compile');
      const testing = startVerifyScenarioTesting(
        compilePhase,
        [
          { id: 1, name: building.scenarios[0]!.name, status: 'passed' },
          {
            id: 2,
            name: building.scenarios[1]?.name ?? 'Scenario 2',
            status: 'failed',
            failureSummary: 'CP 9V 응답 불일치',
          },
        ],
        125,
      );
      const step2 = advanceVerifyScenarioPlayback(testing, 2, [
        { id: 1, name: building.scenarios[0]!.name, status: 'passed' },
        {
          id: 2,
          name: building.scenarios[1]?.name ?? 'Scenario 2',
          status: 'failed',
          failureSummary: 'CP 9V 응답 불일치',
        },
      ]);

      rerender(
        <TestbedStage
          stageId="3-1"
          snapshot={BASE_SNAPSHOT}
          speed={1}
          isBuilding={false}
          isVerifying={true}
          onRun={vi.fn()}
          onPause={vi.fn()}
          onReset={vi.fn()}
          onVerify={vi.fn()}
          onChangeSpeed={vi.fn()}
          onToggleAux={vi.fn()}
          verifyFeedback={step2}
        />,
      );

      expect(card.querySelector('.cc-verify-status')).toHaveTextContent('TESTING');
      expect(screen.getByTestId('verify-feedback-build-row')).toHaveTextContent('완료 (125 ms)');
      expect(screen.getByTestId('verify-tick-build')).toHaveClass('is-passed');
      expect(screen.getByTestId('verify-tick-scenario-1')).toHaveClass('is-passed');
      expect(screen.getByTestId('verify-tick-scenario-2')).toHaveClass('is-failed');
      expect(screen.getByTestId('verify-feedback-scenario-2-failure')).toHaveTextContent(
        'CP 9V 응답 불일치',
      );
      expect(scrollIntoViewSpy).toHaveBeenCalled();
    } finally {
      Element.prototype.scrollIntoView = origScrollIntoView;
    }
  });

  it('updates Verify button label across Checking Makefile…, Compiling…, Linking ELF…, and Verifying…', () => {
    const buildProps = (feedback: VerifyFeedbackState | null) => (
      <TestbedStage
        stageId="3-1"
        snapshot={BASE_SNAPSHOT}
        speed={1}
        isBuilding={false}
        isVerifying={true}
        onRun={vi.fn()}
        onPause={vi.fn()}
        onReset={vi.fn()}
        onVerify={vi.fn()}
        onChangeSpeed={vi.fn()}
        onToggleAux={vi.fn()}
        verifyFeedback={feedback}
      />
    );

    const buildingMakefile = createVerifyBuildingState('3-1');
    const { rerender } = renderTestbed({
      stageId: '3-1',
      isVerifying: true,
      verifyFeedback: buildingMakefile,
    });
    expect(screen.getByTestId('verify-btn')).toHaveTextContent('Checking Makefile…');

    const buildingCompile = advanceVerifyBuildPhase(buildingMakefile, 'compile');
    rerender(buildProps(buildingCompile));
    expect(screen.getByTestId('verify-btn')).toHaveTextContent('Compiling…');

    const buildingLink = advanceVerifyBuildPhase(buildingCompile, 'link');
    rerender(buildProps(buildingLink));
    expect(screen.getByTestId('verify-btn')).toHaveTextContent('Linking ELF…');

    const testing = startVerifyScenarioTesting(
      buildingLink,
      [{ id: 1, name: buildingMakefile.scenarios[0]!.name, status: 'passed' }],
      42,
    );
    rerender(buildProps(testing));
    expect(screen.getByTestId('verify-btn')).toHaveTextContent('Verifying…');
  });

  it('renders inline failureSummary in VerifyScenarioList only when showFailureSummary is true', () => {
    const scenarios = [
      { id: 1, name: 'S1', status: 'passed' as const },
      {
        id: 2,
        name: 'S2',
        status: 'failed' as const,
        failureSummary: 'Pin 1 기대값=1, 실제값=0',
      },
    ];

    const { rerender } = render(
      <VerifyScenarioList
        scenarios={scenarios}
        className="cc-verify-clear-modal-scenarios"
        testIdPrefix="modal-scenario"
      />,
    );
    expect(screen.queryByTestId('modal-scenario-2-failure')).toBeNull();

    rerender(
      <VerifyScenarioList
        scenarios={scenarios}
        className="cc-verify-feedback-scenarios"
        testIdPrefix="inline-scenario"
        showFailureSummary
      />,
    );
    expect(screen.getByTestId('inline-scenario-2-failure')).toHaveTextContent(
      'Pin 1 기대값=1, 실제값=0',
    );
  });
});
