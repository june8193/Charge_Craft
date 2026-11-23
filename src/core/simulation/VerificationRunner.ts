import type { BuildDiagnostic } from '../build/DiagnosticsParser';
import type { ParsedElf } from '../build/ElfParser';
import type { SimulationSession, SimulationSnapshot } from './SimulationSession';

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

interface ScenarioMeta {
  id: number;
  name: string;
  summary: string;
  manualSectionId: string;
}

const STAGE_1_1_SCENARIOS: readonly ScenarioMeta[] = [
  {
    id: 1,
    name: 'DIR 출력 설정 및 인접 비트 보존',
    summary: 'gpio_init_outputs()는 Pin 0, 1, 2의 DIR 비트를 1로 설정하면서 기존 인접 비트를 보존해야 합니다.',
    manualSectionId: 'mcu-gpio',
  },
  {
    id: 2,
    name: 'STATUS_LED(Pin 1) ON 및 타 비트 무훼손',
    summary: 'gpio_set_status_led(true)는 Pin 1만 1로 설정하고 인접 비트를 훼손하지 않아야 합니다.',
    manualSectionId: 'c-bitwise',
  },
  {
    id: 3,
    name: 'STATUS_LED(Pin 1) OFF 및 타 비트 무훼손',
    summary: 'gpio_set_status_led(false)는 Pin 1만 0으로 지우고 인접 비트를 보존해야 합니다.',
    manualSectionId: 'c-bitwise',
  },
  {
    id: 4,
    name: 'FAULT_LED(Pin 2) ON 및 타 비트 무훼손',
    summary: 'gpio_set_fault_led(true)는 Pin 2만 1로 설정하고 인접 비트를 보존해야 합니다.',
    manualSectionId: 'c-bitwise',
  },
  {
    id: 5,
    name: 'FAULT_LED(Pin 2) OFF 및 타 비트 무훼손',
    summary: 'gpio_set_fault_led(false)는 Pin 2만 0으로 지우고 인접 비트를 보존해야 합니다.',
    manualSectionId: 'c-bitwise',
  },
  {
    id: 6,
    name: 'CONTACTOR_COIL(Pin 0) ON 및 타 비트 무훼손',
    summary: 'gpio_set_contactor_coil(true)는 Pin 0만 1로 설정하고 인접 비트를 보존해야 합니다.',
    manualSectionId: 'c-bitwise',
  },
  {
    id: 7,
    name: 'CONTACTOR_COIL(Pin 0) OFF 및 타 비트 무훼손',
    summary: 'gpio_set_contactor_coil(false)는 Pin 0만 0으로 지우고 인접 비트를 보존해야 합니다.',
    manualSectionId: 'c-bitwise',
  },
  {
    id: 8,
    name: 'BSRR / 비트 마스킹 연속 토글',
    summary: '연속 ON/OFF 토글 시 모든 출력 핀이 독립적으로 제어되고 상위/인접 비트가 유지되어야 합니다.',
    manualSectionId: 'c-bitwise',
  },
];

const DEFAULT_MAX_VERIFY_CYCLES = 500_000;
const VERIFY_STEP_CHUNK_CYCLES = 10_000;

function formatHex32(value: number): string {
  return `0x${(value >>> 0).toString(16).padStart(8, '0')}`;
}

function buildScenarioResults(
  passed: boolean,
  failedScenarioId: number | null,
): VerificationScenarioResult[] {
  return STAGE_1_1_SCENARIOS.map((meta) => {
    if (passed) {
      return { id: meta.id, name: meta.name, status: 'passed' };
    }
    if (failedScenarioId === null) {
      return { id: meta.id, name: meta.name, status: 'pending' };
    }
    if (meta.id < failedScenarioId) {
      return { id: meta.id, name: meta.name, status: 'passed' };
    }
    if (meta.id === failedScenarioId) {
      return { id: meta.id, name: meta.name, status: 'failed' };
    }
    return { id: meta.id, name: meta.name, status: 'pending' };
  });
}

export interface RunVerifyOptions {
  maxCycles?: number;
}

/**
 * Pure TypeScript stage verification runner.
 * Executes a compiled `-e __verify_main` ELF on SimulationSession,
 * halts immediately on first ebreak failure, HardFault, or cycle timeout,
 * and produces a structured diagnostic card with Datasheet deep-link.
 */
export class VerificationRunner {
  runStage(
    session: SimulationSession,
    elf: ParsedElf,
    stageId: string,
    options: RunVerifyOptions = {},
  ): VerificationResult {
    const maxCycles = options.maxCycles ?? DEFAULT_MAX_VERIFY_CYCLES;
    session.loadElf(elf);

    let totalCycles = 0;
    while (totalCycles < maxCycles) {
      const chunk = Math.min(VERIFY_STEP_CHUNK_CYCLES, maxCycles - totalCycles);
      const step = session.step(chunk);
      totalCycles += step.cyclesExecuted;
      if (step.status === 'halted' || step.status === 'fault') {
        break;
      }
      if (step.cyclesExecuted === 0) {
        break;
      }
    }

    const snapshot = session.getSnapshot();

    if (snapshot.status === 'fault' && snapshot.hardFault) {
      const fault = snapshot.hardFault;
      return {
        stageId,
        passed: false,
        haltReason: 'hard_fault',
        failedScenarioId: null,
        scenarios: buildScenarioResults(false, null),
        failureDiagnostic: {
          stage: 'runtime',
          stageLabel: 'HardFault',
          severity: 'error',
          message: fault.reason,
          explanation: `검증 중 PC=0x${fault.pc.toString(16).padStart(8, '0')}에서 잘못된 메모리 접근(${formatHex32(fault.faultAddress)})이 발생했습니다.`,
          file: fault.file,
          line: fault.line,
          column: fault.column,
          manualSectionId: 'mcu-memory-map',
        },
        snapshot,
      };
    }

    const report = session.getVerifyReportRegisters();
    if (snapshot.status === 'halted' && report) {
      if (report.status === 0) {
        return {
          stageId,
          passed: true,
          haltReason: 'ebreak_pass',
          failedScenarioId: null,
          scenarios: buildScenarioResults(true, null),
          failureDiagnostic: null,
          snapshot,
        };
      }

      const meta =
        STAGE_1_1_SCENARIOS.find((s) => s.id === report.scenarioId) ?? STAGE_1_1_SCENARIOS[0];
      return {
        stageId,
        passed: false,
        haltReason: 'ebreak_fail',
        failedScenarioId: report.scenarioId,
        scenarios: buildScenarioResults(false, report.scenarioId),
        failureDiagnostic: {
          stage: 'runtime',
          stageLabel: `Verify 실패 #${report.scenarioId}`,
          severity: 'error',
          message: `${meta.name} 검증 실패`,
          explanation: `${meta.summary} (기대값: ${formatHex32(report.expected)}, 실제값: ${formatHex32(report.actual)})`,
          file: 'src/main.c',
          line: null,
          column: null,
          manualSectionId: meta.manualSectionId,
        },
        snapshot,
      };
    }

    return {
      stageId,
      passed: false,
      haltReason: 'timeout',
      failedScenarioId: null,
      scenarios: buildScenarioResults(false, null),
      failureDiagnostic: {
        stage: 'runtime',
        stageLabel: 'Verify 타임아웃',
        severity: 'error',
        message: `검증 제한 사이클(${maxCycles.toLocaleString()} cyc)을 초과해 정지했습니다.`,
        explanation: 'gpio_init_outputs() 또는 GPIO 제어 함수 내부에 무한 루프(while(1))가 없는지 확인하세요.',
        file: 'src/main.c',
        line: null,
        column: null,
        manualSectionId: 'mcu-gpio',
      },
      snapshot,
    };
  }
}
