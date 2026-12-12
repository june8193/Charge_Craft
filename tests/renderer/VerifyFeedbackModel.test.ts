import { describe, expect, it } from 'vitest';
import type { BuildDiagnostic } from '../../src/core/build/DiagnosticsParser';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import type { StageProgressEntry } from '../../src/core/persistence/WorkspacePersistence';
import type { SimulationSnapshot } from '../../src/core/simulation/SimulationSession';
import type { VerificationResult } from '../../src/core/simulation/VerificationRunner';
import {
  applyVerificationResult,
  applyVerifyBuildError,
  dismissVerifyFeedbackInline,
  dismissVerifyFeedbackModal,
  extractRegressedStageIds,
  markVerifyFeedbackStale,
  mergeVerifyRegressions,
  recommendNextStage,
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

    expect(state).toEqual({
      stageId: '1-1',
      outcome: 'build_error',
      scenarios: [],
      buildErrorSummary: "expected ';' before '}' token",
      isStale: false,
      isInlineDismissed: false,
      isModalOpen: false,
      regressedStageIds: [],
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
      'ch5-cert': { status: 'cleared' },
    };
    expect(recommendNextStage('ch5-cert', progress, registry)).toBeNull();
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
      'ch5-cert': { status: 'cleared' },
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
