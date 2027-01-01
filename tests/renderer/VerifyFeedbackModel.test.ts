import { describe, expect, it } from 'vitest';
import type { BuildDiagnostic } from '../../src/core/build/DiagnosticsParser';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import type { StageProgressEntry } from '../../src/core/persistence/SaveSchema';
import type { SimulationSnapshot } from '../../src/core/simulation/SimulationSession';
import type { VerificationResult } from '../../src/core/simulation/VerificationRunner';
import {
  advanceVerifyBuildPhase,
  advanceVerifyScenarioPlayback,
  applyVerificationResult,
  applyVerifyBuildError,
  computeVerifyScenarioStepDelayMs,
  createVerifyBuildingState,
  dismissVerifyFeedbackInline,
  dismissVerifyFeedbackModal,
  extractRegressedStageIds,
  formatVerifyBuildStepLabel,
  markVerifyFeedbackStale,
  mergeVerifyRegressions,
  openVerifyFeedbackModal,
  recommendNextStage,
  startVerifyScenarioTesting,
} from '../../src/renderer/workbench/verifyFeedbackModel';

function makeVerificationResult(
  overrides: Partial<VerificationResult> = {},
): VerificationResult {
  return {
    stageId: '0-1',
    passed: true,
    haltReason: 'ebreak_pass',
    failedScenarioId: null,
    scenarios: [
      { id: 1, name: 'Pin 1 DIR 출력 설정 및 인접 비트 보존', status: 'passed' },
      { id: 2, name: 'Pin 1 STATUS_LED ON', status: 'passed' },
    ],
    failureDiagnostic: null,
    snapshot: {} as SimulationSnapshot,
    ...overrides,
  };
}

describe('verifyFeedbackModel', () => {
  it('transitions to pass state with open modal and cleared stale/dismiss flags', () => {
    const state = applyVerificationResult(makeVerificationResult());

    expect(state).toEqual({
      stageId: '0-1',
      phase: 'done',
      outcome: 'pass',
      scenarios: [
        { id: 1, name: 'Pin 1 DIR 출력 설정 및 인접 비트 보존', status: 'passed' },
        { id: 2, name: 'Pin 1 STATUS_LED ON', status: 'passed' },
      ],
      isStale: false,
      isInlineDismissed: false,
      isModalOpen: true,
      regressedStageIds: [],
    });
  });

  it('transitions to fail state without opening modal and preserves scenario statuses', () => {
    const state = applyVerificationResult(
      makeVerificationResult({
        stageId: '1-1',
        passed: false,
        haltReason: 'ebreak_fail',
        failedScenarioId: 2,
        scenarios: [
          { id: 1, name: 'DIR 출력 설정 및 인접 비트 보존', status: 'passed' },
          { id: 2, name: 'STATUS_LED(Pin 1) ON 및 타 비트 무훼손', status: 'failed' },
          { id: 3, name: 'STATUS_LED(Pin 1) OFF 및 타 비트 무훼손', status: 'pending' },
        ],
      }),
    );

    expect(state.outcome).toBe('fail');
    expect(state.isModalOpen).toBe(false);
    expect(state.isInlineDismissed).toBe(false);
    expect(state.isStale).toBe(false);
    expect(state.scenarios.map((s) => s.status)).toEqual(['passed', 'failed', 'pending']);
  });

  it('transitions to build_error state with representative error summary and no modal', () => {
    const diagnostics: BuildDiagnostic[] = [
      {
        stage: 'compile',
        stageLabel: 'Compile',
        severity: 'warning',
        message: 'unused variable x',
        explanation: 'unused variable',
        file: 'src/main.c',
        line: 3,
        column: 7,
        manualSectionId: 'c-guide',
      },
      {
        stage: 'compile',
        stageLabel: 'Compile',
        severity: 'error',
        message: "expected ';' before '}' token",
        explanation: 'missing semicolon',
        file: 'src/main.c',
        line: 8,
        column: 1,
        manualSectionId: 'c-guide',
      },
    ];

    const state = applyVerifyBuildError('1-1', diagnostics);

    expect(state.stageId).toBe('1-1');
    expect(state.phase).toBe('done');
    expect(state.outcome).toBe('build_error');
    expect(state.buildErrorSummary).toBe("expected ';' before '}' token");
    expect(state.isModalOpen).toBe(false);
    expect(state.scenarios).toHaveLength(5);
    expect(state.scenarios.every((s) => s.status === 'pending')).toBe(true);
    expect(state.buildStep).toEqual({
      status: 'failed',
      hasMakefileStage: false,
      activePhase: null,
      failedStage: 'compile',
    });
  });

  it('marks existing feedback as stale on code edit and handles dismiss/modal/regression updates', () => {
    expect(markVerifyFeedbackStale(null)).toBeNull();
    expect(dismissVerifyFeedbackInline(null)).toBeNull();
    expect(dismissVerifyFeedbackModal(null)).toBeNull();

    const initial = applyVerificationResult(makeVerificationResult({ stageId: '1-1' }));
    const stale = markVerifyFeedbackStale(initial);
    expect(stale?.isStale).toBe(true);
    expect(stale?.scenarios).toHaveLength(2);

    const modalClosed = dismissVerifyFeedbackModal(stale);
    expect(modalClosed?.isModalOpen).toBe(false);
    expect(modalClosed?.isInlineDismissed).toBe(false);

    const inlineDismissed = dismissVerifyFeedbackInline(modalClosed);
    expect(inlineDismissed?.isInlineDismissed).toBe(true);

    const mismatchedRegression = mergeVerifyRegressions(inlineDismissed, '1-2', ['1-1']);
    expect(mismatchedRegression?.regressedStageIds).toEqual([]);

    const mergedRegression = mergeVerifyRegressions(inlineDismissed, '1-1', ['0-1', '1-1', '0-1']);
    expect(mergedRegression?.regressedStageIds).toEqual(['0-1', '1-1']);

    const failFeedback = applyVerificationResult(
      makeVerificationResult({ stageId: '1-2', passed: false, haltReason: 'ebreak_fail' }),
    );
    expect(mergeVerifyRegressions(failFeedback, '1-2', ['1-1'])?.regressedStageIds).toEqual([]);
  });

  it('extracts needs_reverify stage IDs from rechecked progress excluding current stage', () => {
    const progress: Record<string, StageProgressEntry> = {
      '0-1': { status: 'cleared' },
      '1-1': { status: 'needs_reverify' },
      '1-2': { status: 'cleared' },
      '1-3': { status: 'needs_reverify' },
    };

    expect(extractRegressedStageIds(progress, '1-3')).toEqual(['1-1']);
    expect(extractRegressedStageIds(progress)).toEqual(['1-1', '1-3']);
    expect(extractRegressedStageIds({ '0-1': { status: 'cleared' } }, '0-1')).toEqual([]);
  });
});

describe('recommendNextStage', () => {
  const registry = new CurriculumRegistry();

  it('recommends 1-1 after 0-1 is cleared', () => {
    const progress: Record<string, StageProgressEntry> = {
      '0-1': { status: 'cleared' },
    };
    expect(recommendNextStage('0-1', progress, registry)?.id).toBe('1-1');
  });

  it('prefers main stage 2-3 over bonus stage b1 when 2-2 is cleared', () => {
    const progress: Record<string, StageProgressEntry> = {
      '0-1': { status: 'cleared' },
      '1-1': { status: 'cleared' },
      '1-2': { status: 'cleared' },
      '1-3': { status: 'cleared' },
      '1-4': { status: 'cleared' },
      '1-5': { status: 'cleared' },
      'ch1-cert': { status: 'cleared' },
      '2-1': { status: 'cleared' },
      '2-2': { status: 'cleared' },
    };
    expect(recommendNextStage('2-2', progress, registry)?.id).toBe('2-3');
  });

  it('recommends sibling main stage 3-3 when 3-2 is cleared and ch3-cert is still locked', () => {
    const progress: Record<string, StageProgressEntry> = {
      '0-1': { status: 'cleared' },
      '1-1': { status: 'cleared' },
      '1-2': { status: 'cleared' },
      '1-3': { status: 'cleared' },
      '1-4': { status: 'cleared' },
      '1-5': { status: 'cleared' },
      'ch1-cert': { status: 'cleared' },
      '2-1': { status: 'cleared' },
      '2-2': { status: 'cleared' },
      '2-3': { status: 'cleared' },
      '2-4': { status: 'cleared' },
      'ch2-cert': { status: 'cleared' },
      '3-1': { status: 'cleared' },
      '3-2': { status: 'cleared' },
    };
    expect(recommendNextStage('3-2', progress, registry)?.id).toBe('3-3');
  });

  it('returns null on ch5-cert or when no next uncleared stage exists', () => {
    const progress: Record<string, StageProgressEntry> = {
      '0-1': { status: 'cleared' },
      '1-1': { status: 'cleared' },
      '1-2': { status: 'cleared' },
      '1-3': { status: 'cleared' },
      '1-4': { status: 'cleared' },
      '1-5': { status: 'cleared' },
      'ch1-cert': { status: 'cleared' },
      '2-1': { status: 'cleared' },
      '2-2': { status: 'cleared' },
      '2-3': { status: 'cleared' },
      '2-4': { status: 'cleared' },
      'ch2-cert': { status: 'cleared' },
      '3-1': { status: 'cleared' },
      '3-2': { status: 'cleared' },
      '3-3': { status: 'cleared' },
      'ch3-cert': { status: 'cleared' },
      '4-1': { status: 'cleared' },
      '4-2': { status: 'cleared' },
      '4-3': { status: 'cleared' },
      'ch4-cert': { status: 'cleared' },
      '5-1': { status: 'cleared' },
      '5-2': { status: 'cleared' },
      '5-3': { status: 'cleared' },
      'ch5-cert': { status: 'cleared' },
      'ch8-cert': { status: 'cleared' },
    };
    expect(recommendNextStage('ch5-cert', progress, registry)).toBeNull();
    expect(recommendNextStage('ch8-cert', progress, registry)).toBeNull();
  });

  it('derives terminal stages from CurriculumRegistry policy.isTerminal instead of hardcoded IDs', () => {
    const progress: Record<string, StageProgressEntry> = {
      '0-1': { status: 'cleared' },
      '1-1': { status: 'cleared' },
    };
    const customTerminalRegistry = new CurriculumRegistry();
    const origGetPolicy = customTerminalRegistry.getStagePolicy.bind(customTerminalRegistry);
    customTerminalRegistry.getStagePolicy = (stageId?: string) => ({
      ...origGetPolicy(stageId),
      isTerminal: stageId === '1-1',
    });

    expect(recommendNextStage('1-1', progress, customTerminalRegistry)).toBeNull();
  });

  it('falls back to unlocked bonus stage when all main stages are cleared and current is not ch5-cert', () => {
    const progress: Record<string, StageProgressEntry> = {
      '0-1': { status: 'cleared' },
      '1-1': { status: 'cleared' },
      '1-2': { status: 'cleared' },
      '1-3': { status: 'cleared' },
      '1-4': { status: 'cleared' },
      '1-5': { status: 'cleared' },
      'ch1-cert': { status: 'cleared' },
      '2-1': { status: 'cleared' },
      '2-2': { status: 'cleared' },
      '2-3': { status: 'cleared' },
      '2-4': { status: 'cleared' },
      'ch2-cert': { status: 'cleared' },
      '3-1': { status: 'cleared' },
      '3-2': { status: 'cleared' },
      '3-3': { status: 'cleared' },
      'ch3-cert': { status: 'cleared' },
      '4-1': { status: 'cleared' },
      '4-2': { status: 'cleared' },
      '4-3': { status: 'cleared' },
      'ch4-cert': { status: 'cleared' },
      '5-1': { status: 'cleared' },
      '5-2': { status: 'cleared' },
      '5-3': { status: 'cleared' },
      'ch5-cert': { status: 'cleared' },
      '6-1': { status: 'cleared' },
      '6-2': { status: 'cleared' },
      '6-3': { status: 'cleared' },
      'ch6-cert': { status: 'cleared' },
      '7-1': { status: 'cleared' },
      '7-2': { status: 'cleared' },
      'ch7-cert': { status: 'cleared' },
      '8-1': { status: 'cleared' },
      '8-2': { status: 'cleared' },
      '8-3': { status: 'cleared' },
      'ch8-cert': { status: 'cleared' },
    };
    expect(recommendNextStage('2-2', progress, registry)?.id).toBe('b1');

    // After 3-1 is cleared while 3-2 is still active, main stage 3-2 is preferred over bonus b2
    const ch3Progress: Record<string, StageProgressEntry> = {
      ...progress,
      '3-1': { status: 'cleared' },
      '3-2': { status: 'not_started' },
    };
    delete ch3Progress['ch3-cert'];
    expect(recommendNextStage('3-1', ch3Progress, registry)?.id).toBe('3-2');

    // After 4-2 is cleared while 4-3 is still active, main stage 4-3 is preferred over bonus b3
    const ch4Progress: Record<string, StageProgressEntry> = {
      ...progress,
      '4-2': { status: 'cleared' },
      '4-3': { status: 'not_started' },
    };
    delete ch4Progress['ch4-cert'];
    expect(recommendNextStage('4-2', ch4Progress, registry)?.id).toBe('4-3');
  });
});

describe('verifyFeedbackModel progressive state machine & pacing', () => {
  it('creates building state with stage pending scenarios and advances build phases', () => {
    const ch1 = createVerifyBuildingState('0-1');
    expect(ch1.phase).toBe('building');
    expect(ch1.outcome).toBe('in_progress');
    expect(ch1.isModalOpen).toBe(false);
    expect(ch1.scenarios).toEqual([
      { id: 1, name: 'Pin 1 DIR 출력 설정 및 인접 비트 보존', status: 'pending' },
      { id: 2, name: 'Pin 1 STATUS_LED ON', status: 'pending' },
    ]);
    expect(ch1.buildStep).toEqual({
      status: 'running',
      hasMakefileStage: false,
      activePhase: 'compile',
    });
    expect(formatVerifyBuildStepLabel(ch1.buildStep!)).toBe('1/2 컴파일 (.c → .o)…');

    const ch1Link = advanceVerifyBuildPhase(ch1, 'link');
    expect(ch1Link?.buildStep?.activePhase).toBe('link');
    expect(formatVerifyBuildStepLabel(ch1Link!.buildStep!)).toBe('2/2 링크 (ld.lld)…');

    const ch3 = createVerifyBuildingState('3-1');
    expect(ch3.buildStep).toEqual({
      status: 'running',
      hasMakefileStage: true,
      activePhase: 'makefile',
    });
    expect(formatVerifyBuildStepLabel(ch3.buildStep!)).toBe('1/3 Makefile 확인…');
    expect(formatVerifyBuildStepLabel(advanceVerifyBuildPhase(ch3, 'compile')!.buildStep!)).toBe(
      '2/3 컴파일 (.c → .o)…',
    );
    expect(formatVerifyBuildStepLabel(advanceVerifyBuildPhase(ch3, 'link')!.buildStep!)).toBe(
      '3/3 링크 (ld.lld)…',
    );
    expect(
      formatVerifyBuildStepLabel({
        status: 'passed',
        hasMakefileStage: true,
        activePhase: null,
        elapsedMs: 142.4,
      }),
    ).toBe('완료 (142 ms)');
    expect(
      formatVerifyBuildStepLabel({
        status: 'failed',
        hasMakefileStage: true,
        activePhase: null,
        failedStage: 'makefile',
      }),
    ).toBe('Makefile 규칙 실패');
    expect(
      formatVerifyBuildStepLabel({
        status: 'failed',
        hasMakefileStage: false,
        activePhase: null,
        failedStage: 'link',
      }),
    ).toBe('ld.lld 링크 실패');
  });

  it('transitions building -> testing -> playback -> done and opens modal on demand', () => {
    const targetScenarios = [
      { id: 1, name: 'S1', status: 'passed' as const },
      { id: 2, name: 'S2', status: 'failed' as const, failureSummary: 'Pin 1 expected 1, got 0' },
      { id: 3, name: 'S3', status: 'pending' as const },
    ];

    const building = createVerifyBuildingState('0-1');
    const testing = startVerifyScenarioTesting(building, targetScenarios, 88);
    expect(testing?.phase).toBe('testing');
    expect(testing?.outcome).toBe('in_progress');
    expect(testing?.buildStep?.status).toBe('passed');
    expect(testing?.buildStep?.elapsedMs).toBe(88);
    expect(testing?.scenarios.map((s) => s.status)).toEqual(['running', 'pending', 'pending']);

    const step1 = advanceVerifyScenarioPlayback(testing, 1, targetScenarios);
    expect(step1?.scenarios.map((s) => s.status)).toEqual(['passed', 'running', 'pending']);

    const step2 = advanceVerifyScenarioPlayback(step1, 2, targetScenarios);
    expect(step2?.scenarios[0]?.status).toBe('passed');
    expect(step2?.scenarios[1]).toEqual({
      id: 2,
      name: 'S2',
      status: 'failed',
      failureSummary: 'Pin 1 expected 1, got 0',
    });
    expect(step2?.scenarios[2]?.status).toBe('pending');

    const doneDeferred = applyVerificationResult(
      makeVerificationResult({ stageId: '0-1', passed: true }),
      { openModal: false, buildStep: testing?.buildStep },
    );
    expect(doneDeferred.phase).toBe('done');
    expect(doneDeferred.isModalOpen).toBe(false);
    expect(doneDeferred.buildStep?.elapsedMs).toBe(88);

    const modalOpened = openVerifyFeedbackModal(doneDeferred);
    expect(modalOpened?.isModalOpen).toBe(true);
  });

  it('clamps adaptive scenario step delay between 80ms and 200ms', () => {
    expect(computeVerifyScenarioStepDelayMs(0)).toBe(200);
    expect(computeVerifyScenarioStepDelayMs(2)).toBe(200);
    expect(computeVerifyScenarioStepDelayMs(8)).toBe(131);
    expect(computeVerifyScenarioStepDelayMs(14)).toBe(80);
    expect(computeVerifyScenarioStepDelayMs(30)).toBe(80);
  });

  it('preserves scenario failureSummary when applying VerificationResult', () => {
    const baseResult = makeVerificationResult({ stageId: '0-1', passed: false });
    const result = {
      ...baseResult,
      scenarios: [
        { id: 1, name: 'S1', status: 'passed' as const },
        {
          id: 2,
          name: 'S2',
          status: 'failed' as const,
          failureSummary: '기대값: 0x00005a0a, 실제값: 0x00005a08',
        },
      ],
    };
    const feedback = applyVerificationResult(result);
    expect(feedback.scenarios[1]?.failureSummary).toBe(
      '기대값: 0x00005a0a, 실제값: 0x00005a08',
    );
  });
});
