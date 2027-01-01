import type { BuildDiagnostic } from '../build/DiagnosticsParser';
import { formatHex32 } from './MmioBitfields';
import type { HardFaultInfo, SimulationSnapshot } from './SimulationSession';

export type VerificationHaltReason =
  | 'ebreak_pass'
  | 'ebreak_fail'
  | 'hard_fault'
  | 'timeout';

export type ScenarioStatus = 'passed' | 'failed' | 'pending';

export interface VerificationScenarioResult {
  id: number;
  name: string;
  status: ScenarioStatus;
  snapshot?: SimulationSnapshot;
  failureSummary?: string;
}

export interface VerificationResult {
  stageId: string;
  passed: boolean;
  haltReason: VerificationHaltReason;
  failedScenarioId: number | null;
  scenarios: VerificationScenarioResult[];
  failureDiagnostic: BuildDiagnostic | null;
  snapshot: SimulationSnapshot;
}

export interface VerificationScenarioMeta {
  id: number;
  name: string;
}

export interface BuildVerificationScenarioResultsOptions {
  scenarios: readonly VerificationScenarioMeta[];
  passed: boolean;
  failedScenarioId: number | null;
  passedSnapshots: ReadonlyMap<number, SimulationSnapshot>;
  finalSnapshot?: SimulationSnapshot;
  failureSummary?: string;
}

/**
 * Maps scenario metadata and captured checkpoint snapshots into VerificationScenarioResult rows.
 */
export function buildVerificationScenarioResults({
  scenarios,
  passed,
  failedScenarioId,
  passedSnapshots,
  finalSnapshot,
  failureSummary,
}: BuildVerificationScenarioResultsOptions): VerificationScenarioResult[] {
  return scenarios.map((meta) => {
    const capturedSnapshot = passedSnapshots.get(meta.id);
    if (passed) {
      const snapshot = capturedSnapshot ?? finalSnapshot;
      return {
        id: meta.id,
        name: meta.name,
        status: 'passed',
        ...(snapshot ? { snapshot } : {}),
      };
    }
    if (capturedSnapshot || (failedScenarioId !== null && meta.id < failedScenarioId)) {
      return {
        id: meta.id,
        name: meta.name,
        status: 'passed',
        ...(capturedSnapshot ? { snapshot: capturedSnapshot } : {}),
      };
    }
    if (failedScenarioId !== null && meta.id === failedScenarioId) {
      return {
        id: meta.id,
        name: meta.name,
        status: 'failed',
        ...(finalSnapshot ? { snapshot: finalSnapshot } : {}),
        ...(failureSummary ? { failureSummary } : {}),
      };
    }
    return { id: meta.id, name: meta.name, status: 'pending' };
  });
}

export interface BuildFailureVerificationResultOptions {
  stageId: string;
  haltReason: Exclude<VerificationHaltReason, 'ebreak_pass'>;
  scenarios: readonly VerificationScenarioMeta[];
  failedScenarioId: number | null;
  passedSnapshots: ReadonlyMap<number, SimulationSnapshot>;
  snapshot: SimulationSnapshot;
  failureSummary: string;
  diagnostic: BuildDiagnostic;
}

/**
 * Builds a failed VerificationResult with consistent scenario rows and runtime diagnostic.
 */
export function buildFailureVerificationResult({
  stageId,
  haltReason,
  scenarios,
  failedScenarioId,
  passedSnapshots,
  snapshot,
  failureSummary,
  diagnostic,
}: BuildFailureVerificationResultOptions): VerificationResult {
  return {
    stageId,
    passed: false,
    haltReason,
    failedScenarioId,
    scenarios: buildVerificationScenarioResults({
      scenarios,
      passed: false,
      failedScenarioId,
      passedSnapshots,
      finalSnapshot: snapshot,
      failureSummary,
    }),
    failureDiagnostic: diagnostic,
    snapshot,
  };
}

/**
 * Builds the canonical runtime HardFault BuildDiagnostic shared by live runs and both verifier tiers.
 */
export function buildHardFaultDiagnostic(
  fault: HardFaultInfo,
  context: 'verify' | 'live' = 'verify',
): BuildDiagnostic {
  const prefix = context === 'verify' ? '검증 중 ' : '';
  return {
    stage: 'runtime',
    stageLabel: 'HardFault',
    severity: 'error',
    message: fault.reason,
    explanation: `${prefix}PC=${formatHex32(fault.pc)}에서 잘못된 메모리 접근(${formatHex32(fault.faultAddress)})이 발생했습니다.`,
    file: fault.file,
    line: fault.line,
    column: fault.column,
    manualSectionId: 'mcu-memory-map',
  };
}

export interface BuildHardFaultVerificationResultOptions {
  stageId: string;
  scenarios: readonly VerificationScenarioMeta[];
  failedScenarioId: number | null;
  passedSnapshots: ReadonlyMap<number, SimulationSnapshot>;
  snapshot: SimulationSnapshot;
  fault: HardFaultInfo;
}

/**
 * Maps a HardFault trap into a VerificationResult with consistent diagnostic and scenario rows.
 */
export function buildHardFaultVerificationResult({
  stageId,
  scenarios,
  failedScenarioId,
  passedSnapshots,
  snapshot,
  fault,
}: BuildHardFaultVerificationResultOptions): VerificationResult {
  return buildFailureVerificationResult({
    stageId,
    haltReason: 'hard_fault',
    scenarios,
    failedScenarioId,
    passedSnapshots,
    snapshot,
    failureSummary: `HardFault: ${fault.reason}`,
    diagnostic: buildHardFaultDiagnostic(fault),
  });
}
