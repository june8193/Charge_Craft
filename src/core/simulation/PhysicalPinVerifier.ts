import { normalizeStageId } from '../curriculum/curriculumData';
import type { BuildDiagnostic } from '../build/DiagnosticsParser';
import type { EvCpState, PpCableState } from './EvseTestbedModel';
import {
  CPU_CLOCK_HZ,
  TIM0_CR_DC_LOW,
  TIM0_CR_EN,
  TIM0_CR_PWM_EN,
} from './MemoryMap';
import { SimulationSession, type SimulationSnapshot } from './SimulationSession';
import type { VerificationResult, VerificationScenarioResult } from './VerificationRunner';

export interface PhysicalPinInputState {
  evState?: EvCpState;
  cpMv?: number;
  ppState?: PpCableState;
  ppMv?: number;
  auxOn?: boolean;
  diodeShort?: boolean;
  glitch?: {
    mv: number;
    durationCycles: number;
  };
}

export interface PhysicalPinTim0Expectation {
  pwmEnabled?: boolean;
  dcLow?: boolean;
  frequencyHz?: { target: number; toleranceHz: number };
  dutyPercent?: { target: number; tolerancePercent: number };
}

export interface PhysicalPinObservation {
  contactorCoilOn?: boolean;
  statusLedOn?: boolean;
  faultLedOn?: boolean;
  tim0?: PhysicalPinTim0Expectation;
}

export interface PhysicalPinStep {
  inputs?: PhysicalPinInputState;
  runCycles: number;
  /** Optional trailing window (in cycles) over which `observe` must hold continuously. */
  observeWindowCycles?: number;
  observe?: PhysicalPinObservation;
}

export interface PhysicalPinScenario {
  id: number;
  name: string;
  summary: string;
  manualSectionId: string;
  initialInputs?: PhysicalPinInputState;
  steps: readonly PhysicalPinStep[];
}

const DEFAULT_CH3_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: 'TIM0 1 kHz CP PWM 및 State C 충전 허가',
    summary: '정식 ELF가 TIM0 1 kHz PWM을 출력하고 State C (+6V) 및 유효 PP에서 CONTACTOR_COIL을 켜야 합니다.',
    manualSectionId: 'mcu-tim0',
    steps: [
      {
        inputs: { evState: 'C', ppState: '32A' },
        runCycles: 20_000,
        observe: {
          contactorCoilOn: true,
          faultLedOn: false,
          tim0: {
            pwmEnabled: true,
            frequencyHz: { target: 1000, toleranceHz: 25 },
          },
        },
      },
    ],
  },
  {
    id: 2,
    name: 'State E / 비규격 +3V 결함 차단',
    summary: '비규격 +3V 또는 State E(0V) 입력 시 CONTACTOR_COIL을 차단하고 FAULT_LED를 점등해야 합니다.',
    manualSectionId: 'iec-cp-pp',
    steps: [
      {
        inputs: { evState: 'E', ppState: '32A' },
        runCycles: 20_000,
        observe: {
          contactorCoilOn: false,
          faultLedOn: true,
        },
      },
    ],
  },
];

const STAGE_3_1_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: 'TIM0 1 kHz 50% CP PWM 및 STATUS_LED 점등',
    summary: '정식 ELF가 make_lab.h 설정(500‰)에 따라 TIM0 1 kHz 50% PWM과 STATUS_LED를 출력해야 합니다.',
    manualSectionId: 'c-make-ssot',
    steps: [
      {
        inputs: { evState: 'B', ppState: '32A' },
        runCycles: 20_000,
        observe: {
          statusLedOn: true,
          faultLedOn: false,
          tim0: {
            pwmEnabled: true,
            frequencyHz: { target: 1000, toleranceHz: 25 },
            dutyPercent: { target: 50, tolerancePercent: 2 },
          },
        },
      },
    ],
  },
  {
    id: 2,
    name: 'State C (+6V) & 유효 PP 시 CONTACTOR_COIL 여자',
    summary: 'State C (+6V) 및 유효 PP 입력 시 CONTACTOR_COIL을 켜고 FAULT_LED는 꺼야 합니다.',
    manualSectionId: 'mcu-tim0',
    steps: [
      {
        inputs: { evState: 'C', ppState: '32A' },
        runCycles: 20_000,
        observe: {
          contactorCoilOn: true,
          statusLedOn: true,
          faultLedOn: false,
        },
      },
    ],
  },
];

const STAGE_B2_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: '64KB SRAM 이내 링크 및 TIM0 1 kHz PWM · STATUS_LED 정상 동작',
    summary: '최적화된 정식 ELF가 64KB SRAM 이내로 링크되고 TIM0 1 kHz PWM 및 STATUS_LED를 정상 구동해야 합니다.',
    manualSectionId: 'c-sram-overflow',
    steps: [
      {
        inputs: { evState: 'B', ppState: '32A' },
        runCycles: 20_000,
        observe: {
          statusLedOn: true,
          faultLedOn: false,
          tim0: {
            pwmEnabled: true,
            frequencyHz: { target: 1000, toleranceHz: 25 },
          },
        },
      },
    ],
  },
];

export function getDefaultPhysicalScenarios(stageId: string): readonly PhysicalPinScenario[] {
  const normalized = normalizeStageId(stageId);
  if (normalized === '3-1') {
    return STAGE_3_1_PHYSICAL_SCENARIOS;
  }
  if (normalized === 'b2') {
    return STAGE_B2_PHYSICAL_SCENARIOS;
  }
  return DEFAULT_CH3_PHYSICAL_SCENARIOS;
}

function applyPhysicalInputs(session: SimulationSession, inputs?: PhysicalPinInputState): void {
  if (!inputs) {
    return;
  }
  if (inputs.evState !== undefined) {
    session.setEvState(inputs.evState);
  } else if (inputs.cpMv !== undefined) {
    session.setCpVoltageMv(inputs.cpMv);
  }
  if (inputs.ppState !== undefined) {
    session.setPpCableState(inputs.ppState);
  } else if (inputs.ppMv !== undefined) {
    session.setPpVoltageMv(inputs.ppMv);
  }
  if (inputs.auxOn !== undefined) {
    session.setAuxInput(inputs.auxOn);
  }
  if (inputs.diodeShort !== undefined) {
    session.setDiodeShort(inputs.diodeShort);
  }
  if (inputs.glitch !== undefined) {
    session.injectCpGlitch(inputs.glitch.mv, inputs.glitch.durationCycles);
  }
}

const BOOLEAN_PIN_CHECKS: readonly {
  key: 'contactorCoilOn' | 'statusLedOn' | 'faultLedOn';
  label: string;
}[] = [
  { key: 'contactorCoilOn', label: 'CONTACTOR_COIL' },
  { key: 'statusLedOn', label: 'STATUS_LED' },
  { key: 'faultLedOn', label: 'FAULT_LED' },
];

function checkObservation(
  snap: SimulationSnapshot,
  observe: PhysicalPinObservation,
): { ok: boolean; mismatch?: string } {
  for (const pin of BOOLEAN_PIN_CHECKS) {
    const expected = observe[pin.key];
    if (expected !== undefined && snap[pin.key] !== expected) {
      return {
        ok: false,
        mismatch: `${pin.label} 기대값=${expected ? 'ON' : 'OFF'}, 실제값=${snap[pin.key] ? 'ON' : 'OFF'}`,
      };
    }
  }
  if (observe.tim0) {
    const pwmActive = (snap.tim0Cr & TIM0_CR_PWM_EN) !== 0;
    if (observe.tim0.pwmEnabled !== undefined && pwmActive !== observe.tim0.pwmEnabled) {
      return {
        ok: false,
        mismatch: `TIM0 PWM_EN 기대값=${observe.tim0.pwmEnabled ? '1' : '0'}, 실제값=${pwmActive ? '1' : '0'}`,
      };
    }
    const dcLowActive = (snap.tim0Cr & TIM0_CR_DC_LOW) !== 0;
    if (observe.tim0.dcLow !== undefined && dcLowActive !== observe.tim0.dcLow) {
      return {
        ok: false,
        mismatch: `TIM0 DC_LOW 기대값=${observe.tim0.dcLow ? '1' : '0'}, 실제값=${dcLowActive ? '1' : '0'}`,
      };
    }
    if (observe.tim0.frequencyHz) {
      const enabled = (snap.tim0Cr & TIM0_CR_EN) !== 0;
      const arr = Math.max(1, snap.tim0Arr);
      const actualHz = enabled ? CPU_CLOCK_HZ / ((snap.tim0Psc + 1) * arr) : 0;
      if (Math.abs(actualHz - observe.tim0.frequencyHz.target) > observe.tim0.frequencyHz.toleranceHz) {
        return {
          ok: false,
          mismatch: `TIM0 주파수 기대값=${observe.tim0.frequencyHz.target} Hz (±${observe.tim0.frequencyHz.toleranceHz}), 실제값=${actualHz.toFixed(1)} Hz`,
        };
      }
    }
    if (observe.tim0.dutyPercent) {
      const arr = Math.max(1, snap.tim0Arr);
      const actualDuty = (snap.tim0Ccr / arr) * 100;
      if (Math.abs(actualDuty - observe.tim0.dutyPercent.target) > observe.tim0.dutyPercent.tolerancePercent) {
        return {
          ok: false,
          mismatch: `TIM0 듀티 기대값=${observe.tim0.dutyPercent.target}% (±${observe.tim0.dutyPercent.tolerancePercent}%), 실제값=${actualDuty.toFixed(1)}%`,
        };
      }
    }
  }
  return { ok: true };
}

function buildPhysicalScenarioResults(
  scenarios: readonly PhysicalPinScenario[],
  passed: boolean,
  failedScenarioId: number | null,
): VerificationScenarioResult[] {
  return scenarios.map((meta) => {
    if (passed) {
      return { id: meta.id, name: meta.name, status: 'passed' };
    }
    if (failedScenarioId === null || meta.id > failedScenarioId) {
      return { id: meta.id, name: meta.name, status: 'pending' };
    }
    if (meta.id < failedScenarioId) {
      return { id: meta.id, name: meta.name, status: 'passed' };
    }
    return { id: meta.id, name: meta.name, status: 'failed' };
  });
}

function formatHex32(value: number): string {
  return `0x${(value >>> 0).toString(16).padStart(8, '0')}`;
}

interface PhysicalVerifyContext {
  stageId: string;
  scenarios: readonly PhysicalPinScenario[];
  scenario: PhysicalPinScenario;
}

function buildScenarioFailureResult(
  ctx: PhysicalVerifyContext,
  message: string,
  explanation: string,
  snapshot: SimulationSnapshot,
): VerificationResult {
  const diagnostic: BuildDiagnostic = {
    stage: 'runtime',
    stageLabel: `Verify 실패 #${ctx.scenario.id}`,
    severity: 'error',
    message,
    explanation,
    file: 'src/main.c',
    line: null,
    column: null,
    manualSectionId: ctx.scenario.manualSectionId,
  };
  return {
    stageId: ctx.stageId,
    passed: false,
    haltReason: 'ebreak_fail',
    failedScenarioId: ctx.scenario.id,
    scenarios: buildPhysicalScenarioResults(ctx.scenarios, false, ctx.scenario.id),
    failureDiagnostic: diagnostic,
    snapshot,
  };
}

function stepAndCheckExecutionStatus(
  session: SimulationSession,
  ctx: PhysicalVerifyContext,
  cycles: number,
  stepChunkCycles: number,
): VerificationResult | null {
  let remaining = Math.max(1, cycles);
  while (remaining > 0) {
    const chunk = Math.min(stepChunkCycles, remaining);
    const res = session.step(chunk);
    remaining -= res.cyclesExecuted;
    if (res.status === 'fault') {
      const snap = session.getSnapshot();
      const fault = snap.hardFault!;
      return {
        stageId: ctx.stageId,
        passed: false,
        haltReason: 'hard_fault',
        failedScenarioId: ctx.scenario.id,
        scenarios: buildPhysicalScenarioResults(ctx.scenarios, false, ctx.scenario.id),
        failureDiagnostic: {
          stage: 'runtime',
          stageLabel: 'HardFault',
          severity: 'error',
          message: fault.reason,
          explanation: `검증 중 PC=${formatHex32(fault.pc)}에서 잘못된 메모리 접근(${formatHex32(fault.faultAddress)})이 발생했습니다.`,
          file: fault.file,
          line: fault.line,
          column: fault.column,
          manualSectionId: 'mcu-memory-map',
        },
        snapshot: snap,
      };
    }
    if (res.status === 'halted') {
      return buildScenarioFailureResult(
        ctx,
        `${ctx.scenario.name} 조기 종료`,
        '정식 ELF의 main()이 while (1) 루프 없이 종료되었습니다. 제어 루프를 유지하세요.',
        session.getSnapshot(),
      );
    }
    if (res.cyclesExecuted === 0) {
      break;
    }
  }
  return null;
}

const WINDOW_SAMPLE_CYCLES = 1000;

function verifyObservationOrFail(
  session: SimulationSession,
  ctx: PhysicalVerifyContext,
  observe: PhysicalPinObservation,
): VerificationResult | null {
  const snap = session.getSnapshot();
  const check = checkObservation(snap, observe);
  if (!check.ok) {
    return buildScenarioFailureResult(
      ctx,
      `${ctx.scenario.name} 물리 핀 검증 실패`,
      `${ctx.scenario.summary} (${check.mismatch})`,
      snap,
    );
  }
  return null;
}

/**
 * Executes a Ch 3+ physical pin & waveform verification timeline on a normal `_start -> main` ELF.
 */
export function runPhysicalPinTimeline(
  session: SimulationSession,
  stageId: string,
  scenarios: readonly PhysicalPinScenario[],
  stepChunkCycles: number,
): VerificationResult {
  for (const scenario of scenarios) {
    const ctx: PhysicalVerifyContext = { stageId, scenarios, scenario };
    applyPhysicalInputs(session, scenario.initialInputs);

    for (const step of scenario.steps) {
      applyPhysicalInputs(session, step.inputs);

      const totalCycles = Math.max(1, step.runCycles);
      const windowCycles =
        step.observe && step.observeWindowCycles
          ? Math.min(totalCycles, Math.max(0, step.observeWindowCycles))
          : 0;
      const settleCycles = totalCycles - windowCycles;

      if (settleCycles > 0) {
        const earlyFailure = stepAndCheckExecutionStatus(
          session,
          ctx,
          settleCycles,
          stepChunkCycles,
        );
        if (earlyFailure) {
          return earlyFailure;
        }
      }

      if (step.observe && windowCycles > 0) {
        let remainingWindow = windowCycles;
        while (remainingWindow > 0) {
          const sample = Math.min(WINDOW_SAMPLE_CYCLES, remainingWindow);
          const earlyFailure = stepAndCheckExecutionStatus(
            session,
            ctx,
            sample,
            stepChunkCycles,
          );
          if (earlyFailure) {
            return earlyFailure;
          }
          remainingWindow -= sample;
          const failure = verifyObservationOrFail(session, ctx, step.observe);
          if (failure) {
            return failure;
          }
        }
      } else if (step.observe) {
        const failure = verifyObservationOrFail(session, ctx, step.observe);
        if (failure) {
          return failure;
        }
      }
    }
  }

  return {
    stageId,
    passed: true,
    haltReason: 'ebreak_pass',
    failedScenarioId: null,
    scenarios: buildPhysicalScenarioResults(scenarios, true, null),
    failureDiagnostic: null,
    snapshot: session.getSnapshot(),
  };
}
