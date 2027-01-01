import type { BuildResult } from '../build/BuildEngine';
import type { ParsedElf } from '../build/ElfParser';
import { normalizeStageId } from '../curriculum/curriculumData';
import {
  getRegressionGroupStageIds,
  getStagePolicy,
  type StageVerifyKind,
} from '../curriculum/CurriculumRegistry';
import type { StageProgressEntry } from '../persistence/SaveSchema';
import { formatHex32 } from './MmioBitfields';
import { runPhysicalPinTimeline } from './PhysicalPinVerifier';
import {
  getDefaultPhysicalScenarios,
  getHarnessScenarios,
  type HarnessScenarioMeta,
  type PhysicalPinScenario,
} from './scenarios';
import {
  SimulationSession,
  type SimulationSnapshot,
} from './SimulationSession';
import {
  buildFailureVerificationResult,
  buildHardFaultVerificationResult,
  buildVerificationScenarioResults,
  type VerificationResult,
  type VerificationScenarioMeta,
} from './verificationResults';

export type {
  PhysicalPinInputState,
  PhysicalPinObservation,
  PhysicalPinScenario,
  PhysicalPinStep,
  PhysicalPinTim0Expectation,
} from './scenarios';

export {
  buildFailureVerificationResult,
  buildHardFaultVerificationResult,
  buildVerificationScenarioResults,
  type BuildFailureVerificationResultOptions,
  type BuildHardFaultVerificationResultOptions,
  type BuildVerificationScenarioResultsOptions,
  type ScenarioStatus,
  type VerificationHaltReason,
  type VerificationResult,
  type VerificationScenarioMeta,
  type VerificationScenarioResult,
} from './verificationResults';

export interface RecheckChapterOptions {
  verifyElf?: (elf: ParsedElf, stageId: string) => Promise<VerificationResult>;
  getScenarioRev?: (stageId: string) => number;
}

export interface RunVerifyOptions {
  maxCycles?: number;
  physicalScenarios?: readonly PhysicalPinScenario[];
}

const VERIFY_SYSCALL_SET_AUX = 1;
const VERIFY_SYSCALL_UART_GET_LEN = 2;
const VERIFY_SYSCALL_UART_GET_BYTE = 3;
const VERIFY_SYSCALL_UART_CLEAR = 4;
const VERIFY_SYSCALL_SET_CP_MV = 5;
const VERIFY_SYSCALL_SET_PP_MV = 6;
const VERIFY_SYSCALL_SCENARIO_PASS = 7;

const DEFAULT_MAX_VERIFY_CYCLES = 500_000;
const VERIFY_STEP_CHUNK_CYCLES = 10_000;

function isPhysicalVerificationStage(verifyKind: StageVerifyKind): boolean {
  return verifyKind === 'makefile';
}

/**
 * Returns the ordered Verification Scenario metadata (id and name) for any stage.
 */
export function getStageVerificationScenarios(stageId: string): VerificationScenarioMeta[] {
  const policy = getStagePolicy(stageId);
  const scenarios: readonly { id: number; name: string }[] = isPhysicalVerificationStage(
    policy.verifyKind,
  )
    ? getDefaultPhysicalScenarios(policy.id)
    : getHarnessScenarios(policy.id);
  return scenarios.map((scenario) => ({
    id: scenario.id,
    name: scenario.name,
  }));
}

/**
 * Re-verifies previously cleared (or needs_reverify) stages in the active stage's
 * chapter regression group (derived dynamically from CurriculumRegistry for Ch 1–8),
 * delegating ELF execution through `options.verifyElf` when provided
 * and preserving `clearedAt` and `verifiedScenarioRev` for stages that pass.
 */
export async function recheckChapterRegression(
  activeStageId: string,
  progress: Record<string, StageProgressEntry>,
  buildStageVerify: (stageId: string) => Promise<BuildResult>,
  options?: RecheckChapterOptions,
): Promise<Record<string, StageProgressEntry> | null> {
  const group = getStagePolicy(activeStageId).regressionGroup;
  if (!group) {
    return null;
  }
  const chapterStageIds = getRegressionGroupStageIds(group);
  if (!chapterStageIds.includes(activeStageId)) {
    return null;
  }
  const stagesToRecheck = chapterStageIds.filter(
    (id) =>
      id !== activeStageId &&
      (progress[id]?.status === 'cleared' || progress[id]?.status === 'needs_reverify'),
  );
  if (stagesToRecheck.length === 0) {
    return null;
  }

  const runner = options?.verifyElf ? null : new VerificationRunner();
  const nextProgress: Record<string, StageProgressEntry> = { ...progress };
  for (const prevStageId of stagesToRecheck) {
    const prevEntry = nextProgress[prevStageId];
    const buildRes = await buildStageVerify(prevStageId);
    let passed = false;
    if (buildRes.ok) {
      if (options?.verifyElf) {
        passed = (await options.verifyElf(buildRes.elf, prevStageId)).passed;
      } else {
        passed = runner!.runStage(new SimulationSession(), buildRes.elf, prevStageId).passed;
      }
    }
    const preservedRev = options?.getScenarioRev
      ? options.getScenarioRev(prevStageId)
      : prevEntry?.verifiedScenarioRev;
    nextProgress[prevStageId] = passed
      ? {
          status: 'cleared',
          clearedAt: prevEntry?.clearedAt ?? new Date().toISOString(),
          ...(preservedRev !== undefined ? { verifiedScenarioRev: preservedRev } : {}),
        }
      : { ...prevEntry, status: 'needs_reverify' };
  }
  return nextProgress;
}

function findInterruptedScenarioId(
  stageScenarios: readonly HarnessScenarioMeta[],
  passedSnapshots: ReadonlyMap<number, SimulationSnapshot>,
  lastPassedScenarioId: number,
): number | null {
  if (stageScenarios.length === 0) {
    return null;
  }
  const nextPending =
    stageScenarios.find(
      (meta) => meta.id > lastPassedScenarioId && !passedSnapshots.has(meta.id),
    ) ?? stageScenarios.find((meta) => !passedSnapshots.has(meta.id));
  return nextPending?.id ?? stageScenarios[stageScenarios.length - 1]!.id;
}

function handleHarnessEcall(
  session: SimulationSession,
  ecall: { syscallId: number; arg0: number },
  passedSnapshots: Map<number, SimulationSnapshot>,
): number | null {
  switch (ecall.syscallId) {
    case VERIFY_SYSCALL_SET_AUX:
      session.applyTestbedStimulus({ auxOn: ecall.arg0 !== 0 });
      return null;
    case VERIFY_SYSCALL_UART_GET_LEN:
      session.setEcallReturn(session.getUartByteLength());
      return null;
    case VERIFY_SYSCALL_UART_GET_BYTE:
      session.setEcallReturn(session.getUartByteAt(ecall.arg0));
      return null;
    case VERIFY_SYSCALL_UART_CLEAR:
      session.clearUartOutput();
      return null;
    case VERIFY_SYSCALL_SET_CP_MV:
      session.applyTestbedStimulus({ cpMv: ecall.arg0 | 0 });
      return null;
    case VERIFY_SYSCALL_SET_PP_MV:
      session.applyTestbedStimulus({ ppMv: ecall.arg0 | 0 });
      return null;
    case VERIFY_SYSCALL_SCENARIO_PASS: {
      const scenarioId = ecall.arg0 >>> 0;
      passedSnapshots.set(scenarioId, session.getSnapshot());
      return scenarioId;
    }
    default:
      return null;
  }
}

/**
 * Executes a Ch 0~2 (and b3) `-e __verify_main` contract harness ELF via ecall/ebreak.
 */
function runHarnessTimeline(
  session: SimulationSession,
  elf: ParsedElf,
  stageId: string,
  maxCycles: number,
): VerificationResult {
  const normalizedStage = normalizeStageId(stageId);
  const stageScenarios = getHarnessScenarios(normalizedStage);
  session.loadElf(elf);
  const passedSnapshots = new Map<number, SimulationSnapshot>();
  let lastPassedScenarioId = 0;

  let totalCycles = 0;
  while (totalCycles < maxCycles) {
    const chunk = Math.min(VERIFY_STEP_CHUNK_CYCLES, maxCycles - totalCycles);
    const step = session.step(chunk);
    totalCycles += step.cyclesExecuted;
    if (step.status === 'fault') {
      break;
    }
    if (step.status === 'halted') {
      const ecall = session.consumeEcall();
      if (ecall) {
        const passedId = handleHarnessEcall(session, ecall, passedSnapshots);
        if (passedId !== null && passedId > lastPassedScenarioId) {
          lastPassedScenarioId = passedId;
        }
        continue;
      }
      break;
    }
    if (step.cyclesExecuted === 0) {
      break;
    }
  }

  const snapshot = session.getSnapshot();

  if (snapshot.status === 'fault' && snapshot.hardFault) {
    return buildHardFaultVerificationResult({
      stageId,
      scenarios: stageScenarios,
      failedScenarioId: findInterruptedScenarioId(
        stageScenarios,
        passedSnapshots,
        lastPassedScenarioId,
      ),
      passedSnapshots,
      snapshot,
      fault: snapshot.hardFault,
    });
  }

  const report = session.getVerifyReportRegisters();
  if (snapshot.status === 'halted' && report) {
    if (report.status === 0) {
      return {
        stageId,
        passed: true,
        haltReason: 'ebreak_pass',
        failedScenarioId: null,
        scenarios: buildVerificationScenarioResults({
          scenarios: stageScenarios,
          passed: true,
          failedScenarioId: null,
          passedSnapshots,
          finalSnapshot: snapshot,
        }),
        failureDiagnostic: null,
        snapshot,
      };
    }

    const meta = stageScenarios.find((s) => s.id === report.scenarioId) ?? stageScenarios[0];
    const failureSummary = `기대값: ${formatHex32(report.expected)}, 실제값: ${formatHex32(report.actual)}`;
    return buildFailureVerificationResult({
      stageId,
      haltReason: 'ebreak_fail',
      scenarios: stageScenarios,
      failedScenarioId: report.scenarioId,
      passedSnapshots,
      snapshot,
      failureSummary,
      diagnostic: {
        stage: 'runtime',
        stageLabel: `Verify 실패 #${report.scenarioId}`,
        severity: 'error',
        message: `${meta.name} 검증 실패`,
        explanation: `${meta.summary} (${failureSummary})`,
        file: 'src/main.c',
        line: null,
        column: null,
        manualSectionId: meta.manualSectionId,
      },
    });
  }

  const isB1Timeout = normalizedStage === 'b1';
  const timeoutSummary = isB1Timeout
    ? '타임아웃: -O2 volatile 누락 의심 (제한 사이클 초과)'
    : `타임아웃: 제한 사이클(${maxCycles.toLocaleString()} cyc) 초과`;
  return buildFailureVerificationResult({
    stageId,
    haltReason: 'timeout',
    scenarios: stageScenarios,
    failedScenarioId: findInterruptedScenarioId(
      stageScenarios,
      passedSnapshots,
      lastPassedScenarioId,
    ),
    passedSnapshots,
    snapshot,
    failureSummary: timeoutSummary,
    diagnostic: {
      stage: 'runtime',
      stageLabel: 'Verify 타임아웃',
      severity: 'error',
      message: `검증 제한 사이클(${maxCycles.toLocaleString()} cyc)을 초과해 정지했습니다.`,
      explanation: isB1Timeout
        ? '-O2 최적화에서 volatile이 누락된 MMIO 포인터 폴링이 무한 루프로 최적화되었습니다. 포인터에 volatile 키워드를 추가하세요.'
        : '작성한 스테이지 함수 내부에 무한 루프(while(1))가 없는지 확인하세요.',
      file: isB1Timeout ? 'src/b1_volatile.c' : 'src/main.c',
      line: null,
      column: null,
      manualSectionId: isB1Timeout ? 'c-volatile-o2' : 'mcu-gpio',
    },
  });
}

/**
 * Single deep stage verification runner.
 * Dispatches internally across the two ADR-0002 grading tiers:
 * - Ch 0~2 (and b3): `-e __verify_main` ELFs via ecall/ebreak harness.
 * - Ch 3+: normal `_start -> main` ELFs via Virtual MCU physical pin & waveform timelines.
 */
export class VerificationRunner {
  runStage(
    session: SimulationSession,
    elf: ParsedElf,
    stageId: string,
    options: RunVerifyOptions = {},
  ): VerificationResult {
    const normalizedStage = normalizeStageId(stageId);
    const policy = getStagePolicy(normalizedStage);

    if (options.physicalScenarios || isPhysicalVerificationStage(policy.verifyKind)) {
      const scenarios =
        options.physicalScenarios ?? getDefaultPhysicalScenarios(normalizedStage);
      session.loadElf(elf);
      return runPhysicalPinTimeline(session, stageId, scenarios, VERIFY_STEP_CHUNK_CYCLES);
    }

    return runHarnessTimeline(
      session,
      elf,
      stageId,
      options.maxCycles ?? DEFAULT_MAX_VERIFY_CYCLES,
    );
  }
}
