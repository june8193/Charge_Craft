import { describe, expect, it } from 'vitest';
import type { BuildResult } from '../../src/core/build/BuildEngine';
import {
  CurriculumRegistry,
  getAllRegressionStageIds,
  getRegressionGroupStageIds,
  type RegressionGroupId,
} from '../../src/core/curriculum/CurriculumRegistry';
import type { StageProgressEntry } from '../../src/core/persistence/SaveSchema';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import {
  VerificationRunner,
  buildHardFaultVerificationResult,
  recheckChapterRegression,
} from '../../src/core/simulation/VerificationRunner';
import { buildProgramElf, emitWriteMmio } from './rv32TestElf';

function makeOkBuildResult(): BuildResult {
  return {
    ok: true,
    stage: 'link',
    diagnostics: [],
    rawLog: '',
    elf: buildProgramElf([]),
    artifacts: [],
  } as unknown as BuildResult;
}

describe('Dynamic chapter regression targets (Ch 1–8)', () => {
  const registry = new CurriculumRegistry();

  it('derives regression target lists from CurriculumRegistry for all Ch 1–8 chapters while excluding all bonuses', () => {
    const chapters: readonly RegressionGroupId[] = [
      'ch1',
      'ch2',
      'ch3',
      'ch4',
      'ch5',
      'ch6',
      'ch7',
      'ch8',
    ];
    for (const group of chapters) {
      const groupIds = getRegressionGroupStageIds(group);
      expect(groupIds.length).toBeGreaterThan(0);
      for (const stageId of groupIds) {
        const policy = registry.getStagePolicy(stageId);
        expect(policy.regressionGroup).toBe(group);
        expect(policy.category).toBe('normal');
      }
    }

    const allRegressionIds = getAllRegressionStageIds();
    for (const bonusId of ['b1', 'b2', 'b3', 'b4', 'b5']) {
      expect(allRegressionIds).not.toContain(bonusId);
      expect(registry.getStagePolicy(bonusId).regressionGroup).toBeNull();
    }
    expect(allRegressionIds).not.toContain('0-1');

    const catalogRegressionIds = registry
      .getStageCatalog()
      .filter((stage) => stage.regressionGroup !== null)
      .map((stage) => stage.id);
    expect(new Set(allRegressionIds)).toEqual(new Set(catalogRegressionIds));
  });

  it('recheckChapterRegression dynamically re-verifies cleared Ch 6–8 peers while skipping bonus and active stages', async () => {
    const cases: Array<{
      activeStageId: string;
      progress: Record<string, StageProgressEntry>;
      expectedChecked: string[];
      failingStageId: string;
    }> = [
      {
        activeStageId: '6-3',
        progress: {
          '6-1': { status: 'cleared', clearedAt: '2027-01-01T00:00:00Z', verifiedScenarioRev: 2 },
          '6-2': { status: 'needs_reverify', clearedAt: '2027-01-01T00:01:00Z', verifiedScenarioRev: 1 },
          '6-3': { status: 'cleared', clearedAt: '2027-01-01T00:02:00Z' },
          'ch6-cert': { status: 'cleared', clearedAt: '2027-01-01T00:03:00Z' },
        },
        expectedChecked: ['6-1', '6-2'],
        failingStageId: '6-2',
      },
      {
        activeStageId: '7-2',
        progress: {
          '7-1': { status: 'cleared', clearedAt: '2027-01-01T00:00:00Z', verifiedScenarioRev: 3 },
          b5: { status: 'cleared', clearedAt: '2027-01-01T00:00:30Z' },
          '7-2': { status: 'cleared', clearedAt: '2027-01-01T00:01:00Z' },
          'ch7-cert': { status: 'cleared', clearedAt: '2027-01-01T00:02:00Z' },
        },
        expectedChecked: ['7-1'],
        failingStageId: '7-1',
      },
      {
        activeStageId: '8-2',
        progress: {
          '8-1': { status: 'cleared', clearedAt: '2027-01-01T00:00:00Z', verifiedScenarioRev: 1 },
          '8-2': { status: 'cleared', clearedAt: '2027-01-01T00:01:00Z' },
          '8-3': { status: 'cleared', clearedAt: '2027-01-01T00:02:00Z' },
          'ch8-cert': { status: 'cleared', clearedAt: '2027-01-01T00:03:00Z' },
        },
        expectedChecked: ['8-1', '8-3'],
        failingStageId: '8-3',
      },
    ];

    for (const testCase of cases) {
      const checked: string[] = [];
      const updated = await recheckChapterRegression(
        testCase.activeStageId,
        testCase.progress,
        async (stageId) => {
          checked.push(stageId);
          return makeOkBuildResult();
        },
        {
          verifyElf: async (_elf, stageId) => ({
            stageId,
            passed: stageId !== testCase.failingStageId,
            haltReason: stageId !== testCase.failingStageId ? 'ebreak_pass' : 'ebreak_fail',
            failedScenarioId: stageId !== testCase.failingStageId ? null : 1,
            scenarios: [],
            failureDiagnostic: null,
            snapshot: {} as never,
          }),
        },
      );

      expect(checked).toEqual(testCase.expectedChecked);
      expect(updated).not.toBeNull();
      expect(updated![testCase.failingStageId]?.status).toBe('needs_reverify');
      for (const stageId of testCase.expectedChecked) {
        if (stageId !== testCase.failingStageId) {
          expect(updated![stageId]?.status).toBe('cleared');
          expect(updated![stageId]?.clearedAt).toBe(testCase.progress[stageId]?.clearedAt);
          if (testCase.progress[stageId]?.verifiedScenarioRev !== undefined) {
            expect(updated![stageId]?.verifiedScenarioRev).toBe(
              testCase.progress[stageId]?.verifiedScenarioRev,
            );
          }
        }
      }
      if (testCase.progress.b5) {
        expect(updated!.b5?.status).toBe('cleared');
      }
      for (const certId of ['ch6-cert', 'ch7-cert', 'ch8-cert']) {
        if (testCase.progress[certId]) {
          expect(updated![certId]?.status).toBe('cleared');
        }
      }
    }

    // Bonus stages, Ch 0, and chapter cert stages return null (no regression group)
    for (const nonRegressionStage of [
      '0-1',
      'b1',
      'b2',
      'b3',
      'b4',
      'b5',
      'ch1-cert',
      'ch2-cert',
      'ch3-cert',
      'ch4-cert',
      'ch5-cert',
      'ch6-cert',
      'ch7-cert',
      'ch8-cert',
    ]) {
      const res = await recheckChapterRegression(
        nonRegressionStage,
        { '1-1': { status: 'cleared' }, '2-1': { status: 'cleared' } },
        async () => makeOkBuildResult(),
      );
      expect(res).toBeNull();
    }
  });
});

describe('Unified HardFault diagnostic builder parity across verifier tiers', () => {
  it('produces identical HardFault BuildDiagnostic, hex32 format, and failure mapping in harness and physical verifiers', () => {
    const words: number[] = [];
    emitWriteMmio(words, 0x30000000, 0xdeadbeef);
    const faultElf = buildProgramElf(words);
    const runner = new VerificationRunner();

    const harnessResult = runner.runStage(new SimulationSession(), faultElf, '1-2');
    const physicalResult = runner.runStage(new SimulationSession(), faultElf, '3-2');

    expect(harnessResult.passed).toBe(false);
    expect(physicalResult.passed).toBe(false);
    expect(harnessResult.haltReason).toBe('hard_fault');
    expect(physicalResult.haltReason).toBe('hard_fault');

    expect(harnessResult.failureDiagnostic).not.toBeNull();
    expect(physicalResult.failureDiagnostic).not.toBeNull();
    expect(physicalResult.failureDiagnostic).toEqual(harnessResult.failureDiagnostic);

    expect(harnessResult.failureDiagnostic).toMatchObject({
      stage: 'runtime',
      stageLabel: 'HardFault',
      severity: 'error',
      manualSectionId: 'mcu-memory-map',
    });
    expect(harnessResult.failureDiagnostic!.explanation).toMatch(/PC=0x[0-9a-f]{8}/);
    expect(harnessResult.failureDiagnostic!.explanation).toContain('(0x30000000)');

    const harnessFailed = harnessResult.scenarios.find((s) => s.id === harnessResult.failedScenarioId);
    const physicalFailed = physicalResult.scenarios.find((s) => s.id === physicalResult.failedScenarioId);
    expect(harnessFailed?.status).toBe('failed');
    expect(physicalFailed?.status).toBe('failed');
    expect(physicalFailed?.failureSummary).toBe(harnessFailed?.failureSummary);
    expect(harnessFailed?.failureSummary).toBe(`HardFault: ${harnessResult.snapshot.hardFault!.reason}`);
  });

  it('builds consistent HardFault diagnostics with unsigned 8-digit hex32 addresses and scenario statuses', () => {
    const fault = {
      kind: 'unmapped_access' as const,
      pc: 0x0800012c,
      faultAddress: -1, // 0xffffffff unsigned
      reason: 'HardFault: 미매핑 또는 NULL 영역(0xffffffff) 접근',
      file: 'src/fault.c',
      line: 42,
      column: 7,
    };

    const passedSnap = { pc: 0x08000010 } as never;
    const faultSnap = { pc: fault.pc, hardFault: fault } as never;
    const result = buildHardFaultVerificationResult({
      stageId: '7-2',
      scenarios: [
        { id: 1, name: 'S1' },
        { id: 2, name: 'S2' },
        { id: 3, name: 'S3' },
      ],
      failedScenarioId: 2,
      passedSnapshots: new Map([[1, passedSnap]]),
      snapshot: faultSnap,
      fault,
    });

    expect(result).toEqual({
      stageId: '7-2',
      passed: false,
      haltReason: 'hard_fault',
      failedScenarioId: 2,
      scenarios: [
        { id: 1, name: 'S1', status: 'passed', snapshot: passedSnap },
        {
          id: 2,
          name: 'S2',
          status: 'failed',
          snapshot: faultSnap,
          failureSummary: `HardFault: ${fault.reason}`,
        },
        { id: 3, name: 'S3', status: 'pending' },
      ],
      failureDiagnostic: {
        stage: 'runtime',
        stageLabel: 'HardFault',
        severity: 'error',
        message: fault.reason,
        explanation:
          '검증 중 PC=0x0800012c에서 잘못된 메모리 접근(0xffffffff)이 발생했습니다.',
        file: 'src/fault.c',
        line: 42,
        column: 7,
        manualSectionId: 'mcu-memory-map',
      },
      snapshot: faultSnap,
    });
  });
});
