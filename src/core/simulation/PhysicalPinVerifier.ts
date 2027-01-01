import {
  CPU_CLOCK_HZ,
  PLC0_SR_LINK_UP,
  TIM0_CR_DC_LOW,
  TIM0_CR_EN,
  TIM0_CR_PWM_EN,
  WDT_SR_EN,
} from './MemoryMap';
import { formatHex32 } from './MmioBitfields';
import type {
  PhysicalPinInputState,
  PhysicalPinObservation,
  PhysicalPinScenario,
  PhysicalPinTim0Expectation,
} from './scenarios';
import {
  SimulationSession,
  type CanFrameLogEntry,
  type PlcFrameLogEntry,
  type SimulationSnapshot,
} from './SimulationSession';
import {
  buildFailureVerificationResult,
  buildHardFaultVerificationResult,
  buildVerificationScenarioResults,
  type VerificationResult,
} from './verificationResults';

export type {
  PhysicalPinInputState,
  PhysicalPinObservation,
  PhysicalPinScenario,
  PhysicalPinStep,
  PhysicalPinTim0Expectation,
} from './scenarios';

export type ObservationFailureCategory = 'snapshot' | 'can' | 'plc';

export type ObservationEvaluationResult =
  | { ok: true }
  | { ok: false; category: ObservationFailureCategory; mismatch: string };

export interface PhysicalTxLogContext {
  canTxFrames?: readonly CanFrameLogEntry[];
  plcTxFrames?: readonly PlcFrameLogEntry[];
}

type SubsystemMismatch = string | null;

const WINDOW_SAMPLE_CYCLES = 1000;

const FAILURE_TITLES: Readonly<Record<ObservationFailureCategory, string>> = {
  snapshot: '물리 핀 검증 실패',
  can: 'CAN-FD 검증 실패',
  plc: 'PLC0 L2 검증 실패',
};

function getTxFrames<T extends { direction: 'RX' | 'TX' }>(
  frames: readonly T[],
  baseline = 0,
): T[] {
  const tx = frames.filter((f) => f.direction === 'TX');
  return baseline > 0 ? tx.slice(baseline) : tx;
}

function applyPhysicalInputs(session: SimulationSession, inputs?: PhysicalPinInputState): void {
  if (!inputs) {
    return;
  }
  if (inputs.powerReset) {
    session.reset();
  }
  session.applyTestbedStimulus(inputs);
  if (inputs.cpuHang !== undefined) {
    session.setCpuHang(inputs.cpuHang);
  }
  if (inputs.strictAlignment !== undefined) {
    session.setStrictAlignment(inputs.strictAlignment);
  }
  if (inputs.canRxFrames !== undefined) {
    for (const f of inputs.canRxFrames) {
      session.injectCanRxFrame({
        id: f.id,
        dlc: f.dlc,
        fdf: f.fdf ?? true,
        brs: f.brs ?? true,
        data: new Uint8Array(f.data),
      });
    }
  }
  if (inputs.plcRxFrames !== undefined) {
    for (const f of inputs.plcRxFrames) {
      session.injectPlcRxFrame({
        data: new Uint8Array(f.data),
      });
    }
  }
}

function checkBooleanValue(
  actual: boolean,
  expected: boolean | undefined,
  label: string,
  onText = 'ON',
  offText = 'OFF',
  actualFirst = false,
): SubsystemMismatch {
  if (expected === undefined || actual === expected) {
    return null;
  }
  const actualLabel = actual ? onText : offText;
  const expectedLabel = expected ? onText : offText;
  return actualFirst
    ? `${label}=${actualLabel}, 기대값=${expectedLabel}`
    : `${label} 기대값=${expectedLabel}, 실제값=${actualLabel}`;
}

function checkExactValue<T extends string | number | boolean>(
  actual: T,
  expected: T | undefined,
  label: string,
  unit = '',
): SubsystemMismatch {
  if (expected === undefined || actual === expected) {
    return null;
  }
  return `${label} 기대값=${expected}${unit}, 실제값=${actual}${unit}`;
}

function checkMinCount(
  actual: number,
  expectedMin: number | undefined,
  label: string,
): SubsystemMismatch {
  if (expectedMin === undefined || actual >= expectedMin) {
    return null;
  }
  return `${label} 기대값>=${expectedMin}, 실제값=${actual}`;
}

function matchesDataSlice(
  dataBytes: readonly number[],
  slice?: { offset: number; bytes: readonly number[] },
): boolean {
  if (!slice) return true;
  for (let i = 0; i < slice.bytes.length; i++) {
    if (dataBytes[slice.offset + i] !== slice.bytes[i]) {
      return false;
    }
  }
  return true;
}

// ---------------------------------------------------------------------------
// Subsystem 1: GPIO / CP / PP / Inlet / TIM0
// ---------------------------------------------------------------------------

const BOOLEAN_PIN_CHECKS: readonly {
  key: 'contactorCoilOn' | 'statusLedOn' | 'faultLedOn';
  label: string;
}[] = [
  { key: 'contactorCoilOn', label: 'S2_SWITCH' },
  { key: 'statusLedOn', label: 'STATUS_LED' },
  { key: 'faultLedOn', label: 'FAULT_LED' },
];

function matchTim0Observation(
  snap: SimulationSnapshot,
  tim0: PhysicalPinTim0Expectation | undefined,
): SubsystemMismatch {
  if (!tim0) {
    return null;
  }
  const pwmActive = (snap.tim0Cr & TIM0_CR_PWM_EN) !== 0;
  const tim0Enabled = (snap.tim0Cr & TIM0_CR_EN) !== 0;
  if (tim0.allowInputCapture && !pwmActive && tim0Enabled) {
    return null;
  }
  const pwmErr = checkBooleanValue(pwmActive, tim0.pwmEnabled, 'TIM0 PWM_EN', '1', '0');
  if (pwmErr) return pwmErr;

  const dcLowActive = (snap.tim0Cr & TIM0_CR_DC_LOW) !== 0;
  const dcLowErr = checkBooleanValue(dcLowActive, tim0.dcLow, 'TIM0 DC_LOW', '1', '0');
  if (dcLowErr) return dcLowErr;

  if (tim0.frequencyHz) {
    const arr = Math.max(1, snap.tim0Arr);
    const actualHz = tim0Enabled ? CPU_CLOCK_HZ / ((snap.tim0Psc + 1) * arr) : 0;
    if (Math.abs(actualHz - tim0.frequencyHz.target) > tim0.frequencyHz.toleranceHz) {
      return `TIM0 주파수 기대값=${tim0.frequencyHz.target} Hz (±${tim0.frequencyHz.toleranceHz}), 실제값=${actualHz.toFixed(1)} Hz`;
    }
  }
  if (tim0.dutyPercent) {
    const arr = Math.max(1, snap.tim0Arr);
    const actualDuty = (snap.tim0Ccr / arr) * 100;
    if (Math.abs(actualDuty - tim0.dutyPercent.target) > tim0.dutyPercent.tolerancePercent) {
      return `TIM0 듀티 기대값=${tim0.dutyPercent.target}% (±${tim0.dutyPercent.tolerancePercent}%), 실제값=${actualDuty.toFixed(1)}%`;
    }
  }
  return null;
}

function matchGpioInletPins(
  snap: SimulationSnapshot,
  observe: PhysicalPinObservation,
): SubsystemMismatch {
  for (const pin of BOOLEAN_PIN_CHECKS) {
    const err = checkBooleanValue(snap[pin.key], observe[pin.key], pin.label);
    if (err) return err;
  }
  return (
    checkBooleanValue(snap.contactorClosed ?? false, observe.contactorClosed, '주 접점(CONTACTOR_CLOSED)', 'CLOSED', 'OPEN') ??
    checkBooleanValue(snap.s2SwitchOn ?? snap.contactorCoilOn, observe.s2SwitchOn, 'S2_SWITCH') ??
    checkBooleanValue(snap.inletLockCmdOn ?? false, observe.inletLockCmdOn, 'INLET_LOCK_CMD') ??
    checkBooleanValue(snap.inletLocked ?? false, observe.inletLocked, 'INLET_LOCK_FB', 'LOCKED', 'UNLOCKED')
  );
}

// ---------------------------------------------------------------------------
// Subsystem 2: Faults / Safety Interlocks
// ---------------------------------------------------------------------------

function matchWdtEnabled(
  snap: SimulationSnapshot,
  observe: PhysicalPinObservation,
): SubsystemMismatch {
  return checkBooleanValue(((snap.wdtSr ?? 0) & WDT_SR_EN) !== 0, observe.wdtEnabled, 'WDT_SR.EN', '1', '0');
}

function matchDcSafetyInterlocks(
  snap: SimulationSnapshot,
  observe: PhysicalPinObservation,
): SubsystemMismatch {
  return (
    checkBooleanValue(
      snap.seccV2gState?.prematureDcRelayClose ?? false,
      observe.seccV2gPrematureDcRelayClose,
      '±20V 매칭 전 BMS DC 릴레이 조기 투입(돌입 아크) 감지',
      'true',
      'false',
      true,
    ) ??
    checkBooleanValue(
      snap.seccV2gState?.hotRelayOpen ?? false,
      observe.seccV2gHotRelayOpen,
      'I≥5A 활선 개방(S2/DC 릴레이 조기 개방) 감지',
      'true',
      'false',
      true,
    ) ??
    checkBooleanValue(
      snap.seccV2gState?.prematureInletUnlock ?? false,
      observe.seccV2gPrematureInletUnlock,
      'V_bus≥60V 조기 인렛 언락 감지',
      'true',
      'false',
      true,
    )
  );
}

function matchIsolationStatus(
  snap: SimulationSnapshot,
  observe: PhysicalPinObservation,
): SubsystemMismatch {
  return checkExactValue(
    snap.seccV2gState?.isolationStatus ?? 'INVALID',
    observe.seccV2gIsolationStatus,
    'SECC 절연 감시 상태',
  );
}

// ---------------------------------------------------------------------------
// Subsystem 3: DC HV Bus
// ---------------------------------------------------------------------------

function matchDcHvBusObservation(
  snap: SimulationSnapshot,
  observe: PhysicalPinObservation,
): SubsystemMismatch {
  return (
    checkExactValue(
      snap.seccV2gState?.dcBusVoltageV ?? 0,
      observe.seccV2gDcBusVoltageV,
      'SECC DC HV 버스 전압',
      'V',
    ) ??
    checkExactValue(
      snap.seccV2gState?.dcBusCurrentA ?? 0,
      observe.seccV2gDcBusCurrentA,
      'SECC DC HV 버스 전류',
      'A',
    )
  );
}

// ---------------------------------------------------------------------------
// Subsystem 4: CAN-FD / BMS
// ---------------------------------------------------------------------------

function matchCanBmsObservation(
  snap: SimulationSnapshot,
  observe: PhysicalPinObservation,
): SubsystemMismatch {
  return checkExactValue(
    snap.vehicleCanState?.bms.dcRelayState ?? 0,
    observe.bmsDcRelayState,
    'BMS DcRelayState',
  );
}

function matchCanTxObservation(
  observe: PhysicalPinObservation,
  txFrames: readonly CanFrameLogEntry[],
): SubsystemMismatch {
  if (observe.canTxExactCount === undefined && observe.canTxContains === undefined) {
    return null;
  }
  const countErr = checkExactValue(txFrames.length, observe.canTxExactCount, 'CAN0 TX 프레임 수');
  if (countErr) return countErr;

  if (observe.canTxContains) {
    for (const expected of observe.canTxContains) {
      const matched = txFrames.some((f) => {
        if (f.id !== expected.id || f.dlc !== expected.dlc) {
          return false;
        }
        if (expected.fdf !== undefined && f.fdf !== expected.fdf) {
          return false;
        }
        if (expected.brs !== undefined && f.brs !== expected.brs) {
          return false;
        }
        if (
          expected.dataPrefix &&
          !matchesDataSlice(f.dataBytes, { offset: 0, bytes: expected.dataPrefix })
        ) {
          return false;
        }
        if (!matchesDataSlice(f.dataBytes, expected.dataSlice)) {
          return false;
        }
        if (expected.e2eOk && (!f.e2e?.crcOk || (f.e2e.deltaAc !== null && f.e2e.deltaAc !== 1))) {
          return false;
        }
        return true;
      });
      if (!matched) {
        return `CAN0 TX 기대 프레임 미수신 (ID=0x${expected.id.toString(16).toUpperCase()}, DLC=${expected.dlc})`;
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Subsystem 5: PLC0 / SLAC / SDP / V2G
// ---------------------------------------------------------------------------

function checkV2gPhaseFlag(
  actual: boolean,
  expected: boolean | undefined,
  label: string,
  phase: string | undefined,
): SubsystemMismatch {
  if (expected === undefined || actual === expected) {
    return null;
  }
  return `${label} 기대값=${expected}, 실제값=${actual} (phase=${phase ?? 'NONE'})`;
}

function matchPlcLinkAndV2gProgress(
  snap: SimulationSnapshot,
  observe: PhysicalPinObservation,
): SubsystemMismatch {
  const v2gPhase = snap.seccV2gState?.phase;
  return (
    checkBooleanValue(
      ((snap.plc0Sr ?? 0) & PLC0_SR_LINK_UP) !== 0,
      observe.plcLinkUp,
      'PLC0->SR.LINK_UP',
      '1',
      '0',
    ) ??
    checkMinCount(snap.seccSlacState?.matchCount ?? 0, observe.seccSlacMinMatchCount, 'SLAC 매칭 횟수') ??
    checkMinCount(
      snap.seccSlacState?.uniqueRunIdCount ?? 0,
      observe.seccSlacMinUniqueRunIdCount,
      'SLAC 고유 RunID 매칭 수',
    ) ??
    checkMinCount(
      snap.seccSdpState?.sdpResponseCount ?? 0,
      observe.seccSdpMinResponseCount,
      'SECC SDP 0x9001 응답 수',
    ) ??
    checkV2gPhaseFlag(
      snap.seccV2gState?.chargeParamsReady ?? false,
      observe.seccV2gChargeParamsReady,
      'SECC V2G ChargeParameterDiscovery 완료',
      v2gPhase,
    ) ??
    checkV2gPhaseFlag(
      snap.seccV2gState?.cableCheckFinished ?? false,
      observe.seccV2gCableCheckFinished,
      'SECC V2G CableCheck 완료',
      v2gPhase,
    )
  );
}

function matchV2gSessionAndTcp(
  snap: SimulationSnapshot,
  observe: PhysicalPinObservation,
): SubsystemMismatch {
  const v2gStateErr =
    checkExactValue(snap.seccV2gState?.phase ?? 'DISCONNECTED', observe.seccV2gPhase, 'SECC V2G 상태') ??
    checkExactValue(
      snap.seccV2gState?.tcpClosedCleanly ?? false,
      observe.seccV2gTcpClosedCleanly,
      'SECC V2G TCP 안전 종료',
    ) ??
    checkMinCount(snap.seccV2gState?.requestCount ?? 0, observe.seccV2gMinRequestCount, 'SECC V2G 요청 수');
  if (v2gStateErr) return v2gStateErr;

  if (observe.plcTcpPeerIp !== undefined) {
    const actualIp = snap.plc0TcpPeerIp ?? [0, 0, 0, 0];
    const match = observe.plcTcpPeerIp.every((word, idx) => (actualIp[idx] ?? 0) === (word >>> 0));
    if (!match) {
      return `PLC0->TCP_PEER_IP 불일치 (기대값=${observe.plcTcpPeerIp.map(formatHex32).join(':')}, 실제값=${actualIp.map(formatHex32).join(':')})`;
    }
  }
  return checkExactValue(snap.plc0TcpPeerPort ?? 0, observe.plcTcpPeerPort, 'PLC0->TCP_PEER_PORT');
}

function matchPlcTxObservation(
  observe: PhysicalPinObservation,
  txFrames: readonly PlcFrameLogEntry[],
): SubsystemMismatch {
  if (observe.plcTxExactCount === undefined && observe.plcTxContains === undefined) {
    return null;
  }
  const countErr = checkExactValue(txFrames.length, observe.plcTxExactCount, 'PLC0 TX 프레임 수');
  if (countErr) return countErr;

  if (observe.plcTxContains) {
    for (const expected of observe.plcTxContains) {
      const matched = txFrames.some((f) => {
        if (expected.length !== undefined && f.length !== expected.length) return false;
        if (expected.minLength !== undefined && f.length < expected.minLength) return false;
        if (expected.maxLength !== undefined && f.length > expected.maxLength) return false;
        if (expected.etherType !== undefined && f.etherType !== expected.etherType) return false;
        if (!matchesDataSlice(f.dataBytes, expected.dataSlice)) return false;
        if (expected.dataSlices) {
          for (const slice of expected.dataSlices) {
            if (!matchesDataSlice(f.dataBytes, slice)) return false;
          }
        }
        return true;
      });
      if (!matched) {
        return `PLC0 TX 기대 프레임 미수신 (len=${expected.length ?? '*'}, etherType=0x${(expected.etherType ?? 0).toString(16).toUpperCase()})`;
      }
    }
  }
  return null;
}

// Preserves the exact original observation precedence across all 40 stages.
const SNAPSHOT_SUBSYSTEM_MATCHERS: readonly ((
  snap: SimulationSnapshot,
  observe: PhysicalPinObservation,
) => SubsystemMismatch)[] = [
  matchGpioInletPins,
  matchWdtEnabled,
  (snap, observe) => matchTim0Observation(snap, observe.tim0),
  matchPlcLinkAndV2gProgress,
  matchDcHvBusObservation,
  matchDcSafetyInterlocks,
  matchCanBmsObservation,
  matchIsolationStatus,
  matchV2gSessionAndTcp,
];

/**
 * Evaluates a physical verification observation across all cohesive subsystem matchers:
 * GPIO/CP/PP/inlet/TIM0, safety/faults, DC HV bus, CAN-FD/BMS, and PLC/SLAC/SDP/V2G.
 */
export function evaluatePhysicalObservation(
  snap: SimulationSnapshot,
  observe: PhysicalPinObservation,
  txContext: PhysicalTxLogContext = {},
): ObservationEvaluationResult {
  for (const matcher of SNAPSHOT_SUBSYSTEM_MATCHERS) {
    const mismatch = matcher(snap, observe);
    if (mismatch !== null) {
      return { ok: false, category: 'snapshot', mismatch };
    }
  }
  const canMismatch = matchCanTxObservation(observe, txContext.canTxFrames ?? []);
  if (canMismatch !== null) {
    return { ok: false, category: 'can', mismatch: canMismatch };
  }
  const plcMismatch = matchPlcTxObservation(observe, txContext.plcTxFrames ?? []);
  if (plcMismatch !== null) {
    return { ok: false, category: 'plc', mismatch: plcMismatch };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Physical Timeline Execution Engine (Tier 2: Ch 3+)
// ---------------------------------------------------------------------------

interface PhysicalVerifyContext {
  stageId: string;
  scenarios: readonly PhysicalPinScenario[];
  scenario: PhysicalPinScenario;
  passedSnapshots: ReadonlyMap<number, SimulationSnapshot>;
}

function buildPhysicalFailureResult(
  ctx: PhysicalVerifyContext,
  message: string,
  explanation: string,
  snapshot: SimulationSnapshot,
  failureSummary: string,
): VerificationResult {
  return buildFailureVerificationResult({
    stageId: ctx.stageId,
    haltReason: 'ebreak_fail',
    scenarios: ctx.scenarios,
    failedScenarioId: ctx.scenario.id,
    passedSnapshots: ctx.passedSnapshots,
    snapshot,
    failureSummary,
    diagnostic: {
      stage: 'runtime',
      stageLabel: `Verify 실패 #${ctx.scenario.id}`,
      severity: 'error',
      message,
      explanation,
      file: 'src/main.c',
      line: null,
      column: null,
      manualSectionId: ctx.scenario.manualSectionId,
    },
  });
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
      return buildHardFaultVerificationResult({
        stageId: ctx.stageId,
        scenarios: ctx.scenarios,
        failedScenarioId: ctx.scenario.id,
        passedSnapshots: ctx.passedSnapshots,
        snapshot: snap,
        fault: snap.hardFault!,
      });
    }
    if (res.status === 'halted') {
      return buildPhysicalFailureResult(
        ctx,
        `${ctx.scenario.name} 조기 종료`,
        '정식 ELF의 main()이 while (1) 루프 없이 종료되었습니다. 제어 루프를 유지하세요.',
        session.getSnapshot(),
        'main() 조기 종료 (while (1) 루프 필요)',
      );
    }
    if (res.cyclesExecuted === 0) {
      break;
    }
  }
  return null;
}

function verifyObservationOrFail(
  session: SimulationSession,
  ctx: PhysicalVerifyContext,
  observe: PhysicalPinObservation,
  txBaseline = 0,
  plcTxBaseline = 0,
): VerificationResult | null {
  const snap = session.getSnapshot();
  const hasCanTxCheck = observe.canTxExactCount !== undefined || observe.canTxContains !== undefined;
  const hasPlcTxCheck = observe.plcTxExactCount !== undefined || observe.plcTxContains !== undefined;
  const evaluation = evaluatePhysicalObservation(snap, observe, {
    canTxFrames: hasCanTxCheck ? getTxFrames(session.getCanFrameLog(), txBaseline) : undefined,
    plcTxFrames: hasPlcTxCheck ? getTxFrames(session.getPlcFrameLog(), plcTxBaseline) : undefined,
  });
  if (evaluation.ok) {
    return null;
  }
  return buildPhysicalFailureResult(
    ctx,
    `${ctx.scenario.name} ${FAILURE_TITLES[evaluation.category]}`,
    `${ctx.scenario.summary} (${evaluation.mismatch})`,
    snap,
    evaluation.mismatch,
  );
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
  const passedSnapshots = new Map<number, SimulationSnapshot>();

  for (const scenario of scenarios) {
    const ctx: PhysicalVerifyContext = {
      stageId,
      scenarios,
      scenario,
      passedSnapshots,
    };
    applyPhysicalInputs(session, scenario.initialInputs);

    for (const step of scenario.steps) {
      applyPhysicalInputs(session, step.inputs);
      const txBaseline = getTxFrames(session.getCanFrameLog()).length;
      const plcTxBaseline = getTxFrames(session.getPlcFrameLog()).length;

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
          const failure = verifyObservationOrFail(session, ctx, step.observe, txBaseline, plcTxBaseline);
          if (failure) {
            return failure;
          }
        }
      } else if (step.observe) {
        const failure = verifyObservationOrFail(session, ctx, step.observe, txBaseline, plcTxBaseline);
        if (failure) {
          return failure;
        }
      }
    }

    passedSnapshots.set(scenario.id, session.getSnapshot());
  }

  return {
    stageId,
    passed: true,
    haltReason: 'ebreak_pass',
    failedScenarioId: null,
    scenarios: buildVerificationScenarioResults({
      scenarios,
      passed: true,
      failedScenarioId: null,
      passedSnapshots,
    }),
    failureDiagnostic: null,
    snapshot: session.getSnapshot(),
  };
}
