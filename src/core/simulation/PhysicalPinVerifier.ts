import type { BuildDiagnostic } from '../build/DiagnosticsParser';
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
} from './scenarios';
import { SimulationSession, type SimulationSnapshot } from './SimulationSession';
import {
  buildHardFaultVerificationResult,
  buildVerificationScenarioResults,
  type VerificationResult,
} from './VerificationRunner';

export type {
  PhysicalPinInputState,
  PhysicalPinObservation,
  PhysicalPinScenario,
  PhysicalPinStep,
  PhysicalPinTim0Expectation,
} from './scenarios';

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

const BOOLEAN_PIN_CHECKS: readonly {
  key: 'contactorCoilOn' | 'statusLedOn' | 'faultLedOn';
  label: string;
}[] = [
  { key: 'contactorCoilOn', label: 'S2_SWITCH' },
  { key: 'statusLedOn', label: 'STATUS_LED' },
  { key: 'faultLedOn', label: 'FAULT_LED' },
];

function checkBooleanPin(
  actual: boolean,
  expected: boolean | undefined,
  label: string,
  onText = 'ON',
  offText = 'OFF',
): { ok: boolean; mismatch?: string } | null {
  if (expected === undefined || actual === expected) {
    return null;
  }
  return {
    ok: false,
    mismatch: `${label} 기대값=${expected ? onText : offText}, 실제값=${actual ? onText : offText}`,
  };
}

function checkObservation(
  snap: SimulationSnapshot,
  observe: PhysicalPinObservation,
): { ok: boolean; mismatch?: string } {
  for (const pin of BOOLEAN_PIN_CHECKS) {
    const err = checkBooleanPin(snap[pin.key], observe[pin.key], pin.label);
    if (err) {
      return err;
    }
  }
  const extraChecks = [
    checkBooleanPin(snap.contactorClosed ?? false, observe.contactorClosed, '주 접점(CONTACTOR_CLOSED)', 'CLOSED', 'OPEN'),
    checkBooleanPin(snap.s2SwitchOn ?? snap.contactorCoilOn, observe.s2SwitchOn, 'S2_SWITCH'),
    checkBooleanPin(snap.inletLockCmdOn ?? false, observe.inletLockCmdOn, 'INLET_LOCK_CMD'),
    checkBooleanPin(snap.inletLocked ?? false, observe.inletLocked, 'INLET_LOCK_FB', 'LOCKED', 'UNLOCKED'),
  ];
  for (const err of extraChecks) {
    if (err) {
      return err;
    }
  }
  if (observe.wdtEnabled !== undefined) {
    const actualWdtEnabled = ((snap.wdtSr ?? 0) & WDT_SR_EN) !== 0;
    if (actualWdtEnabled !== observe.wdtEnabled) {
      return {
        ok: false,
        mismatch: `WDT_SR.EN 기대값=${observe.wdtEnabled ? '1' : '0'}, 실제값=${actualWdtEnabled ? '1' : '0'}`,
      };
    }
  }
  if (observe.tim0) {
    const pwmActive = (snap.tim0Cr & TIM0_CR_PWM_EN) !== 0;
    const tim0Enabled = (snap.tim0Cr & TIM0_CR_EN) !== 0;
    if (!(observe.tim0.allowInputCapture && !pwmActive && tim0Enabled)) {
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
        const arr = Math.max(1, snap.tim0Arr);
        const actualHz = tim0Enabled ? CPU_CLOCK_HZ / ((snap.tim0Psc + 1) * arr) : 0;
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
  }
  if (observe.plcLinkUp !== undefined) {
    const actualLinkUp = ((snap.plc0Sr ?? 0) & PLC0_SR_LINK_UP) !== 0;
    if (actualLinkUp !== observe.plcLinkUp) {
      return {
        ok: false,
        mismatch: `PLC0->SR.LINK_UP 기대값=${observe.plcLinkUp ? '1' : '0'}, 실제값=${actualLinkUp ? '1' : '0'}`,
      };
    }
  }
  if (observe.seccSlacMinMatchCount !== undefined) {
    const actualMatches = snap.seccSlacState?.matchCount ?? 0;
    if (actualMatches < observe.seccSlacMinMatchCount) {
      return {
        ok: false,
        mismatch: `SLAC 매칭 횟수 기대값>=${observe.seccSlacMinMatchCount}, 실제값=${actualMatches}`,
      };
    }
  }
  if (observe.seccSlacMinUniqueRunIdCount !== undefined) {
    const actualRunIds = snap.seccSlacState?.uniqueRunIdCount ?? 0;
    if (actualRunIds < observe.seccSlacMinUniqueRunIdCount) {
      return {
        ok: false,
        mismatch: `SLAC 고유 RunID 매칭 수 기대값>=${observe.seccSlacMinUniqueRunIdCount}, 실제값=${actualRunIds}`,
      };
    }
  }
  if (observe.seccSdpMinResponseCount !== undefined) {
    const actualSdpRes = snap.seccSdpState?.sdpResponseCount ?? 0;
    if (actualSdpRes < observe.seccSdpMinResponseCount) {
      return {
        ok: false,
        mismatch: `SECC SDP 0x9001 응답 수 기대값>=${observe.seccSdpMinResponseCount}, 실제값=${actualSdpRes}`,
      };
    }
  }
  if (observe.seccV2gChargeParamsReady !== undefined) {
    const actualReady = snap.seccV2gState?.chargeParamsReady ?? false;
    if (actualReady !== observe.seccV2gChargeParamsReady) {
      return {
        ok: false,
        mismatch: `SECC V2G ChargeParameterDiscovery 완료 기대값=${observe.seccV2gChargeParamsReady}, 실제값=${actualReady} (phase=${snap.seccV2gState?.phase ?? 'NONE'})`,
      };
    }
  }
  if (observe.seccV2gCableCheckFinished !== undefined) {
    const actualFinished = snap.seccV2gState?.cableCheckFinished ?? false;
    if (actualFinished !== observe.seccV2gCableCheckFinished) {
      return {
        ok: false,
        mismatch: `SECC V2G CableCheck 완료 기대값=${observe.seccV2gCableCheckFinished}, 실제값=${actualFinished} (phase=${snap.seccV2gState?.phase ?? 'NONE'})`,
      };
    }
  }
  if (observe.seccV2gDcBusVoltageV !== undefined) {
    const actualVolt = snap.seccV2gState?.dcBusVoltageV ?? 0;
    if (actualVolt !== observe.seccV2gDcBusVoltageV) {
      return {
        ok: false,
        mismatch: `SECC DC HV 버스 전압 기대값=${observe.seccV2gDcBusVoltageV}V, 실제값=${actualVolt}V`,
      };
    }
  }
  if (observe.seccV2gDcBusCurrentA !== undefined) {
    const actualCurr = snap.seccV2gState?.dcBusCurrentA ?? 0;
    if (actualCurr !== observe.seccV2gDcBusCurrentA) {
      return {
        ok: false,
        mismatch: `SECC DC HV 버스 전류 기대값=${observe.seccV2gDcBusCurrentA}A, 실제값=${actualCurr}A`,
      };
    }
  }
  if (observe.seccV2gPrematureDcRelayClose !== undefined) {
    const actualPremature = snap.seccV2gState?.prematureDcRelayClose ?? false;
    if (actualPremature !== observe.seccV2gPrematureDcRelayClose) {
      return {
        ok: false,
        mismatch: `±20V 매칭 전 BMS DC 릴레이 조기 투입(돌입 아크) 감지=${actualPremature}, 기대값=${observe.seccV2gPrematureDcRelayClose}`,
      };
    }
  }
  if (observe.seccV2gHotRelayOpen !== undefined) {
    const actualHotOpen = snap.seccV2gState?.hotRelayOpen ?? false;
    if (actualHotOpen !== observe.seccV2gHotRelayOpen) {
      return {
        ok: false,
        mismatch: `I≥5A 활선 개방(S2/DC 릴레이 조기 개방) 감지=${actualHotOpen}, 기대값=${observe.seccV2gHotRelayOpen}`,
      };
    }
  }
  if (observe.seccV2gPrematureInletUnlock !== undefined) {
    const actualUnlock = snap.seccV2gState?.prematureInletUnlock ?? false;
    if (actualUnlock !== observe.seccV2gPrematureInletUnlock) {
      return {
        ok: false,
        mismatch: `V_bus≥60V 조기 인렛 언락 감지=${actualUnlock}, 기대값=${observe.seccV2gPrematureInletUnlock}`,
      };
    }
  }
  if (observe.bmsDcRelayState !== undefined) {
    const actualRelay = snap.vehicleCanState?.bms.dcRelayState ?? 0;
    if (actualRelay !== observe.bmsDcRelayState) {
      return {
        ok: false,
        mismatch: `BMS DcRelayState 기대값=${observe.bmsDcRelayState}, 실제값=${actualRelay}`,
      };
    }
  }
  if (observe.seccV2gIsolationStatus !== undefined) {
    const actualIso = snap.seccV2gState?.isolationStatus ?? 'INVALID';
    if (actualIso !== observe.seccV2gIsolationStatus) {
      return {
        ok: false,
        mismatch: `SECC 절연 감시 상태 기대값=${observe.seccV2gIsolationStatus}, 실제값=${actualIso}`,
      };
    }
  }
  if (observe.seccV2gPhase !== undefined) {
    const actualPhase = snap.seccV2gState?.phase ?? 'DISCONNECTED';
    if (actualPhase !== observe.seccV2gPhase) {
      return {
        ok: false,
        mismatch: `SECC V2G 상태 기대값=${observe.seccV2gPhase}, 실제값=${actualPhase}`,
      };
    }
  }
  if (observe.seccV2gTcpClosedCleanly !== undefined) {
    const actualClosed = snap.seccV2gState?.tcpClosedCleanly ?? false;
    if (actualClosed !== observe.seccV2gTcpClosedCleanly) {
      return {
        ok: false,
        mismatch: `SECC V2G TCP 안전 종료 기대값=${observe.seccV2gTcpClosedCleanly}, 실제값=${actualClosed}`,
      };
    }
  }
  if (observe.seccV2gMinRequestCount !== undefined) {
    const actualReqs = snap.seccV2gState?.requestCount ?? 0;
    if (actualReqs < observe.seccV2gMinRequestCount) {
      return {
        ok: false,
        mismatch: `SECC V2G 요청 수 기대값>=${observe.seccV2gMinRequestCount}, 실제값=${actualReqs}`,
      };
    }
  }
  if (observe.plcTcpPeerIp !== undefined) {
    const actualIp = snap.plc0TcpPeerIp ?? [0, 0, 0, 0];
    const match = observe.plcTcpPeerIp.every((word, idx) => (actualIp[idx] ?? 0) === (word >>> 0));
    if (!match) {
      return {
        ok: false,
        mismatch: `PLC0->TCP_PEER_IP 불일치 (기대값=${observe.plcTcpPeerIp.map(formatHex32).join(':')}, 실제값=${actualIp.map(formatHex32).join(':')})`,
      };
    }
  }
  if (observe.plcTcpPeerPort !== undefined) {
    const actualPort = snap.plc0TcpPeerPort ?? 0;
    if (actualPort !== observe.plcTcpPeerPort) {
      return {
        ok: false,
        mismatch: `PLC0->TCP_PEER_PORT 기대값=${observe.plcTcpPeerPort}, 실제값=${actualPort}`,
      };
    }
  }
  return { ok: true };
}

interface PhysicalVerifyContext {
  stageId: string;
  scenarios: readonly PhysicalPinScenario[];
  scenario: PhysicalPinScenario;
  passedSnapshots: ReadonlyMap<number, SimulationSnapshot>;
}

function buildScenarioFailureResult(
  ctx: PhysicalVerifyContext,
  message: string,
  explanation: string,
  snapshot: SimulationSnapshot,
  failureSummary: string,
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
    scenarios: buildVerificationScenarioResults({
      scenarios: ctx.scenarios,
      passed: false,
      failedScenarioId: ctx.scenario.id,
      passedSnapshots: ctx.passedSnapshots,
      finalSnapshot: snapshot,
      failureSummary,
    }),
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
      return buildScenarioFailureResult(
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

const WINDOW_SAMPLE_CYCLES = 1000;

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

function checkCanTxObservation(
  session: SimulationSession,
  observe: PhysicalPinObservation,
  txBaseline: number,
): { ok: boolean; mismatch?: string } {
  if (observe.canTxExactCount === undefined && observe.canTxContains === undefined) {
    return { ok: true };
  }
  const txFrames = session
    .getCanFrameLog()
    .filter((f) => f.direction === 'TX')
    .slice(txBaseline);
  if (observe.canTxExactCount !== undefined && txFrames.length !== observe.canTxExactCount) {
    return {
      ok: false,
      mismatch: `CAN0 TX 프레임 수 기대값=${observe.canTxExactCount}, 실제값=${txFrames.length}`,
    };
  }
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
        if (expected.dataPrefix) {
          for (let i = 0; i < expected.dataPrefix.length; i++) {
            if (f.dataBytes[i] !== expected.dataPrefix[i]) {
              return false;
            }
          }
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
        return {
          ok: false,
          mismatch: `CAN0 TX 기대 프레임 미수신 (ID=0x${expected.id.toString(16).toUpperCase()}, DLC=${expected.dlc})`,
        };
      }
    }
  }
  return { ok: true };
}

function checkPlcTxObservation(
  session: SimulationSession,
  observe: PhysicalPinObservation,
  plcTxBaseline: number,
): { ok: boolean; mismatch?: string } {
  if (observe.plcTxExactCount === undefined && observe.plcTxContains === undefined) {
    return { ok: true };
  }
  const txFrames = session
    .getPlcFrameLog()
    .filter((f) => f.direction === 'TX')
    .slice(plcTxBaseline);
  if (observe.plcTxExactCount !== undefined && txFrames.length !== observe.plcTxExactCount) {
    return {
      ok: false,
      mismatch: `PLC0 TX 프레임 수 기대값=${observe.plcTxExactCount}, 실제값=${txFrames.length}`,
    };
  }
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
        return {
          ok: false,
          mismatch: `PLC0 TX 기대 프레임 미수신 (len=${expected.length ?? '*'}, etherType=0x${(expected.etherType ?? 0).toString(16).toUpperCase()})`,
        };
      }
    }
  }
  return { ok: true };
}

function verifyObservationOrFail(
  session: SimulationSession,
  ctx: PhysicalVerifyContext,
  observe: PhysicalPinObservation,
  txBaseline = 0,
  plcTxBaseline = 0,
): VerificationResult | null {
  const snap = session.getSnapshot();
  const check = checkObservation(snap, observe);
  if (!check.ok) {
    return buildScenarioFailureResult(
      ctx,
      `${ctx.scenario.name} 물리 핀 검증 실패`,
      `${ctx.scenario.summary} (${check.mismatch})`,
      snap,
      check.mismatch ?? `${ctx.scenario.name} 물리 핀 검증 실패`,
    );
  }
  const canCheck = checkCanTxObservation(session, observe, txBaseline);
  if (!canCheck.ok) {
    return buildScenarioFailureResult(
      ctx,
      `${ctx.scenario.name} CAN-FD 검증 실패`,
      `${ctx.scenario.summary} (${canCheck.mismatch})`,
      snap,
      canCheck.mismatch ?? `${ctx.scenario.name} CAN-FD 검증 실패`,
    );
  }
  const plcCheck = checkPlcTxObservation(session, observe, plcTxBaseline);
  if (!plcCheck.ok) {
    return buildScenarioFailureResult(
      ctx,
      `${ctx.scenario.name} PLC0 L2 검증 실패`,
      `${ctx.scenario.summary} (${plcCheck.mismatch})`,
      snap,
      plcCheck.mismatch ?? `${ctx.scenario.name} PLC0 L2 검증 실패`,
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
      const txBaseline = session
        .getCanFrameLog()
        .filter((f) => f.direction === 'TX').length;
      const plcTxBaseline = session
        .getPlcFrameLog()
        .filter((f) => f.direction === 'TX').length;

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
