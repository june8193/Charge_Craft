import { describe, expect, it } from 'vitest';
import {
  CAN0_BASE,
  CAN0_CR_BRS,
  CAN0_CR_EN,
  CAN0_CR_FDF,
  CAN0_CR_OFFSET,
  CAN0_DLC_BRS,
  CAN0_DLC_FDF,
  CAN0_TX_DATA_OFFSET,
  CAN0_TX_DLC_OFFSET,
  CAN0_TX_ID_OFFSET,
  GPIO_BASE,
  GPIO_BSRR_OFFSET,
  GPIO_DIR_OFFSET,
  PLC0_BASE,
  PLC0_CR_EN,
  PLC0_CR_OFFSET,
  PLC0_SR_LINK_UP,
  PLC0_TX_FIFO_OFFSET,
  PLC0_TX_LEN_OFFSET,
  TIM0_ARR_OFFSET,
  TIM0_BASE,
  TIM0_CCR_OFFSET,
  TIM0_CR_DC_LOW,
  TIM0_CR_EN,
  TIM0_CR_OFFSET,
  TIM0_CR_PWM_EN,
  TIM0_PSC_OFFSET,
  UART0_BASE,
  UART0_TXDR_OFFSET,
  WDT_BASE,
  WDT_KR_ENABLE,
  WDT_KR_OFFSET,
  WDT_SR_EN,
} from '../../src/core/simulation/MemoryMap';
import {
  evaluatePhysicalObservation,
  type PhysicalPinScenario,
} from '../../src/core/simulation/PhysicalPinVerifier';
import {
  SimulationSession,
  type CanFrameLogEntry,
  type PlcFrameLogEntry,
  type SimulationSnapshot,
} from '../../src/core/simulation/SimulationSession';
import { VerificationRunner } from '../../src/core/simulation/VerificationRunner';
import { addi, bne, buildProgramElf, emitLoadImm32, emitWriteMmio, jal } from './rv32TestElf';

const ECALL = 0x00000073;
const EBREAK = 0x00100073;

function emitEcall(out: number[], syscallId: number, arg0 = 0): void {
  emitLoadImm32(out, 17, syscallId);
  emitLoadImm32(out, 10, arg0);
  out.push(ECALL);
}

function emitEbreakReport(
  out: number[],
  status: number,
  scenarioId: number,
  expected = 0,
  actual = 0,
): void {
  emitLoadImm32(out, 10, status);
  emitLoadImm32(out, 11, scenarioId);
  emitLoadImm32(out, 12, expected);
  emitLoadImm32(out, 13, actual);
  out.push(EBREAK);
}

function makeBaseSnapshot(overrides: Partial<SimulationSnapshot> = {}): SimulationSnapshot {
  const session = new SimulationSession();
  session.applyTestbedStimulus({
    vehicleCanBusEnabled: true,
    seccSlacEnabled: true,
    seccSdpEnabled: true,
    seccV2gEnabled: true,
  });
  return { ...session.getSnapshot(), ...overrides };
}

function makeCanTxEntry(overrides: Partial<CanFrameLogEntry> = {}): CanFrameLogEntry {
  return {
    seq: 1,
    cycle: 1000,
    timestampMs: 0.1,
    direction: 'TX',
    id: 0x210,
    dlc: 9,
    byteLength: 12,
    fdf: true,
    brs: true,
    payloadHex: '',
    dataBytes: [0x11, 0x22, 0x01, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0, 0, 0, 0],
    e2e: { crcOk: true, crcExpected: 0x2211, crcActual: 0x2211, aliveCounter: 1, deltaAc: 1 },
    ...overrides,
  };
}

function makePlcTxEntry(overrides: Partial<PlcFrameLogEntry> = {}): PlcFrameLogEntry {
  return {
    seq: 1,
    cycle: 1000,
    timestampMs: 0.1,
    direction: 'TX',
    length: 60,
    etherType: 0x88e1,
    payloadHex: '',
    dataBytes: [0xff, 0xff, 0xaa, 0xbb, 0x01, 0x02],
    ...overrides,
  };
}

describe('Physical observation subsystem matchers (evaluatePhysicalObservation)', () => {
  it('validates GPIO, S2_SWITCH, contactor, inlet lock, and TIM0 branches with exact diagnostics', () => {
    const base = makeBaseSnapshot({
      contactorCoilOn: true,
      statusLedOn: true,
      faultLedOn: false,
      contactorClosed: true,
      s2SwitchOn: true,
      inletLockCmdOn: true,
      inletLocked: true,
      tim0Cr: TIM0_CR_EN | TIM0_CR_PWM_EN,
      tim0Psc: 9,
      tim0Arr: 1000,
      tim0Ccr: 500,
    });

    expect(
      evaluatePhysicalObservation(base, {
        contactorCoilOn: true,
        statusLedOn: true,
        faultLedOn: false,
        contactorClosed: true,
        s2SwitchOn: true,
        inletLockCmdOn: true,
        inletLocked: true,
        tim0: {
          pwmEnabled: true,
          dcLow: false,
          frequencyHz: { target: 1000, toleranceHz: 10 },
          dutyPercent: { target: 50, tolerancePercent: 1 },
        },
      }),
    ).toEqual({ ok: true });

    // s2SwitchOn falls back to contactorCoilOn when undefined
    const fallbackSnap = makeBaseSnapshot({ contactorCoilOn: true, s2SwitchOn: undefined });
    expect(evaluatePhysicalObservation(fallbackSnap, { s2SwitchOn: true })).toEqual({ ok: true });
    expect(evaluatePhysicalObservation(fallbackSnap, { s2SwitchOn: false })).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'S2_SWITCH 기대값=OFF, 실제값=ON',
    });

    // Pin failures preserve exact Korean labels and text
    expect(evaluatePhysicalObservation(base, { contactorCoilOn: false })).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'S2_SWITCH 기대값=OFF, 실제값=ON',
    });
    expect(evaluatePhysicalObservation(base, { statusLedOn: false })).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'STATUS_LED 기대값=OFF, 실제값=ON',
    });
    expect(evaluatePhysicalObservation(base, { faultLedOn: true })).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'FAULT_LED 기대값=ON, 실제값=OFF',
    });
    expect(evaluatePhysicalObservation(base, { contactorClosed: false })).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: '주 접점(CONTACTOR_CLOSED) 기대값=OPEN, 실제값=CLOSED',
    });
    expect(evaluatePhysicalObservation(base, { inletLockCmdOn: false })).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'INLET_LOCK_CMD 기대값=OFF, 실제값=ON',
    });
    expect(evaluatePhysicalObservation(base, { inletLocked: false })).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'INLET_LOCK_FB 기대값=UNLOCKED, 실제값=LOCKED',
    });

    // TIM0 allowInputCapture skips PWM checks when TIM0 is enabled without PWM_EN
    const icSnap = makeBaseSnapshot({ tim0Cr: TIM0_CR_EN });
    expect(
      evaluatePhysicalObservation(icSnap, {
        tim0: {
          allowInputCapture: true,
          pwmEnabled: true,
          frequencyHz: { target: 1000, toleranceHz: 1 },
        },
      }),
    ).toEqual({ ok: true });

    // TIM0 mismatch cases
    expect(evaluatePhysicalObservation(base, { tim0: { pwmEnabled: false } })).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'TIM0 PWM_EN 기대값=0, 실제값=1',
    });
    expect(
      evaluatePhysicalObservation(
        makeBaseSnapshot({ tim0Cr: TIM0_CR_EN | TIM0_CR_DC_LOW }),
        { tim0: { dcLow: false } },
      ),
    ).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'TIM0 DC_LOW 기대값=0, 실제값=1',
    });
    expect(
      evaluatePhysicalObservation(base, {
        tim0: { frequencyHz: { target: 2000, toleranceHz: 20 } },
      }),
    ).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'TIM0 주파수 기대값=2000 Hz (±20), 실제값=1000.0 Hz',
    });
    expect(
      evaluatePhysicalObservation(
        makeBaseSnapshot({ tim0Cr: 0, tim0Psc: 9, tim0Arr: 0 }),
        { tim0: { frequencyHz: { target: 1000, toleranceHz: 10 } } },
      ),
    ).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'TIM0 주파수 기대값=1000 Hz (±10), 실제값=0.0 Hz',
    });
    expect(
      evaluatePhysicalObservation(base, {
        tim0: { dutyPercent: { target: 25, tolerancePercent: 1 } },
      }),
    ).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'TIM0 듀티 기대값=25% (±1%), 실제값=50.0%',
    });
  });

  it('validates safety and fault latch branches (WDT, premature relay, hot open, premature unlock, isolation)', () => {
    const base = makeBaseSnapshot();
    const safeSnap: SimulationSnapshot = {
      ...base,
      wdtSr: WDT_SR_EN,
      seccV2gState: {
        ...base.seccV2gState!,
        prematureDcRelayClose: false,
        hotRelayOpen: false,
        prematureInletUnlock: false,
        isolationStatus: 'VALID',
      },
    };

    expect(
      evaluatePhysicalObservation(safeSnap, {
        wdtEnabled: true,
        seccV2gPrematureDcRelayClose: false,
        seccV2gHotRelayOpen: false,
        seccV2gPrematureInletUnlock: false,
        seccV2gIsolationStatus: 'VALID',
      }),
    ).toEqual({ ok: true });

    expect(evaluatePhysicalObservation(safeSnap, { wdtEnabled: false })).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'WDT_SR.EN 기대값=0, 실제값=1',
    });
    expect(
      evaluatePhysicalObservation(safeSnap, { seccV2gPrematureDcRelayClose: true }),
    ).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: '±20V 매칭 전 BMS DC 릴레이 조기 투입(돌입 아크) 감지=false, 기대값=true',
    });
    expect(evaluatePhysicalObservation(safeSnap, { seccV2gHotRelayOpen: true })).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'I≥5A 활선 개방(S2/DC 릴레이 조기 개방) 감지=false, 기대값=true',
    });
    expect(
      evaluatePhysicalObservation(safeSnap, { seccV2gPrematureInletUnlock: true }),
    ).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'V_bus≥60V 조기 인렛 언락 감지=false, 기대값=true',
    });
    expect(
      evaluatePhysicalObservation(
        makeBaseSnapshot({ seccV2gState: undefined }),
        { seccV2gIsolationStatus: 'VALID' },
      ),
    ).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'SECC 절연 감시 상태 기대값=VALID, 실제값=INVALID',
    });
  });

  it('validates DC HV bus voltage and current branches', () => {
    const base = makeBaseSnapshot();
    const busSnap: SimulationSnapshot = {
      ...base,
      seccV2gState: {
        ...base.seccV2gState!,
        dcBusVoltageV: 420,
        dcBusCurrentA: 100,
      },
    };
    expect(
      evaluatePhysicalObservation(busSnap, {
        seccV2gDcBusVoltageV: 420,
        seccV2gDcBusCurrentA: 100,
      }),
    ).toEqual({ ok: true });
    expect(evaluatePhysicalObservation(busSnap, { seccV2gDcBusVoltageV: 400 })).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'SECC DC HV 버스 전압 기대값=400V, 실제값=420V',
    });
    expect(evaluatePhysicalObservation(busSnap, { seccV2gDcBusCurrentA: 80 })).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'SECC DC HV 버스 전류 기대값=80A, 실제값=100A',
    });
  });

  it('validates CAN-FD BMS relay state and TX frame matching branches', () => {
    const base = makeBaseSnapshot();
    const snap: SimulationSnapshot = {
      ...base,
      vehicleCanState: {
        ...base.vehicleCanState!,
        bms: { ...base.vehicleCanState!.bms, dcRelayState: 1 },
      },
    };

    expect(evaluatePhysicalObservation(snap, { bmsDcRelayState: 1 })).toEqual({ ok: true });
    expect(evaluatePhysicalObservation(snap, { bmsDcRelayState: 0 })).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'BMS DcRelayState 기대값=0, 실제값=1',
    });

    const tx = [makeCanTxEntry()];
    expect(
      evaluatePhysicalObservation(
        snap,
        {
          canTxExactCount: 1,
          canTxContains: [
            {
              id: 0x210,
              dlc: 9,
              fdf: true,
              brs: true,
              dataPrefix: [0x11, 0x22],
              dataSlice: { offset: 3, bytes: [0xaa, 0xbb] },
              e2eOk: true,
            },
          ],
        },
        { canTxFrames: tx },
      ),
    ).toEqual({ ok: true });

    expect(
      evaluatePhysicalObservation(snap, { canTxExactCount: 2 }, { canTxFrames: tx }),
    ).toEqual({
      ok: false,
      category: 'can',
      mismatch: 'CAN0 TX 프레임 수 기대값=2, 실제값=1',
    });

    expect(
      evaluatePhysicalObservation(
        snap,
        {
          canTxContains: [{ id: 0x210, dlc: 9, dataPrefix: [0x99] }],
        },
        { canTxFrames: tx },
      ),
    ).toEqual({
      ok: false,
      category: 'can',
      mismatch: 'CAN0 TX 기대 프레임 미수신 (ID=0x210, DLC=9)',
    });

    expect(
      evaluatePhysicalObservation(
        snap,
        {
          canTxContains: [{ id: 0x210, dlc: 9, e2eOk: true }],
        },
        {
          canTxFrames: [
            makeCanTxEntry({
              e2e: { crcOk: true, crcExpected: 0, crcActual: 0, aliveCounter: 3, deltaAc: 2 },
            }),
          ],
        },
      ),
    ).toEqual({
      ok: false,
      category: 'can',
      mismatch: 'CAN0 TX 기대 프레임 미수신 (ID=0x210, DLC=9)',
    });
  });

  it('validates PLC0, SLAC, SDP, V2G state, TCP endpoint, and PLC TX frame branches', () => {
    const base = makeBaseSnapshot();
    const snap: SimulationSnapshot = {
      ...base,
      plc0Sr: PLC0_SR_LINK_UP,
      plc0TcpPeerIp: [0xfe800000, 0x00000000, 0x00000000, 0x00000001],
      plc0TcpPeerPort: 15118,
      seccSlacState: {
        ...base.seccSlacState!,
        matchCount: 2,
        uniqueRunIdCount: 2,
      },
      seccSdpState: {
        ...base.seccSdpState!,
        sdpResponseCount: 1,
      },
      seccV2gState: {
        ...base.seccV2gState!,
        chargeParamsReady: true,
        cableCheckFinished: true,
        phase: 'CABLE_CHECK_FINISHED',
        tcpClosedCleanly: true,
        requestCount: 5,
      },
    };
    const plcTx = [makePlcTxEntry()];

    expect(
      evaluatePhysicalObservation(
        snap,
        {
          plcLinkUp: true,
          seccSlacMinMatchCount: 2,
          seccSlacMinUniqueRunIdCount: 2,
          seccSdpMinResponseCount: 1,
          seccV2gChargeParamsReady: true,
          seccV2gCableCheckFinished: true,
          seccV2gPhase: 'CABLE_CHECK_FINISHED',
          seccV2gTcpClosedCleanly: true,
          seccV2gMinRequestCount: 5,
          plcTcpPeerIp: [0xfe800000, 0, 0, 1],
          plcTcpPeerPort: 15118,
          plcTxExactCount: 1,
          plcTxContains: [
            {
              length: 60,
              minLength: 60,
              maxLength: 64,
              etherType: 0x88e1,
              dataSlice: { offset: 0, bytes: [0xff, 0xff] },
              dataSlices: [{ offset: 4, bytes: [0x01, 0x02] }],
            },
          ],
        },
        { plcTxFrames: plcTx },
      ),
    ).toEqual({ ok: true });

    expect(evaluatePhysicalObservation(snap, { plcLinkUp: false })).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'PLC0->SR.LINK_UP 기대값=0, 실제값=1',
    });
    expect(evaluatePhysicalObservation(snap, { seccSlacMinMatchCount: 3 })).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'SLAC 매칭 횟수 기대값>=3, 실제값=2',
    });
    expect(evaluatePhysicalObservation(snap, { seccSlacMinUniqueRunIdCount: 3 })).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'SLAC 고유 RunID 매칭 수 기대값>=3, 실제값=2',
    });
    expect(evaluatePhysicalObservation(snap, { seccSdpMinResponseCount: 2 })).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'SECC SDP 0x9001 응답 수 기대값>=2, 실제값=1',
    });
    expect(evaluatePhysicalObservation(snap, { seccV2gChargeParamsReady: false })).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'SECC V2G ChargeParameterDiscovery 완료 기대값=false, 실제값=true (phase=CABLE_CHECK_FINISHED)',
    });
    expect(evaluatePhysicalObservation(snap, { seccV2gCableCheckFinished: false })).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'SECC V2G CableCheck 완료 기대값=false, 실제값=true (phase=CABLE_CHECK_FINISHED)',
    });
    expect(evaluatePhysicalObservation(snap, { seccV2gPhase: 'CURRENT_DEMAND' })).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'SECC V2G 상태 기대값=CURRENT_DEMAND, 실제값=CABLE_CHECK_FINISHED',
    });
    expect(evaluatePhysicalObservation(snap, { seccV2gTcpClosedCleanly: false })).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'SECC V2G TCP 안전 종료 기대값=false, 실제값=true',
    });
    expect(evaluatePhysicalObservation(snap, { seccV2gMinRequestCount: 6 })).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'SECC V2G 요청 수 기대값>=6, 실제값=5',
    });
    expect(evaluatePhysicalObservation(snap, { plcTcpPeerIp: [1, 2, 3, 4] })).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch:
        'PLC0->TCP_PEER_IP 불일치 (기대값=0x00000001:0x00000002:0x00000003:0x00000004, 실제값=0xfe800000:0x00000000:0x00000000:0x00000001)',
    });
    expect(evaluatePhysicalObservation(snap, { plcTcpPeerPort: 8080 })).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'PLC0->TCP_PEER_PORT 기대값=8080, 실제값=15118',
    });
    expect(
      evaluatePhysicalObservation(snap, { plcTxExactCount: 2 }, { plcTxFrames: plcTx }),
    ).toEqual({
      ok: false,
      category: 'plc',
      mismatch: 'PLC0 TX 프레임 수 기대값=2, 실제값=1',
    });
    expect(
      evaluatePhysicalObservation(
        snap,
        { plcTxContains: [{ length: 64, etherType: 0x86dd }] },
        { plcTxFrames: plcTx },
      ),
    ).toEqual({
      ok: false,
      category: 'plc',
      mismatch: 'PLC0 TX 기대 프레임 미수신 (len=64, etherType=0x86DD)',
    });
  });

  it('preserves exact original precedence when multiple checks fail simultaneously', () => {
    const base = makeBaseSnapshot();
    const failingSnap: SimulationSnapshot = {
      ...base,
      wdtSr: 0,
      tim0Cr: 0,
      plc0Sr: 0,
      seccV2gState: {
        ...base.seccV2gState!,
        cableCheckFinished: false,
        dcBusVoltageV: 0,
        prematureDcRelayClose: true,
        isolationStatus: 'FAULT',
      },
      vehicleCanState: {
        ...base.vehicleCanState!,
        bms: { ...base.vehicleCanState!.bms, dcRelayState: 0 },
      },
    };

    // WDT precedes TIM0
    expect(
      evaluatePhysicalObservation(failingSnap, {
        wdtEnabled: true,
        tim0: { pwmEnabled: true },
      }),
    ).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'WDT_SR.EN 기대값=1, 실제값=0',
    });

    // Ch 8-1 #1: plcLinkUp / cableCheckFinished precede dcBusVoltageV
    expect(
      evaluatePhysicalObservation(failingSnap, {
        plcLinkUp: true,
        seccV2gCableCheckFinished: true,
        seccV2gDcBusVoltageV: 500,
      }),
    ).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'PLC0->SR.LINK_UP 기대값=1, 실제값=0',
    });

    // Ch 8-1 #3: cableCheckFinished precedes isolationStatus
    expect(
      evaluatePhysicalObservation(failingSnap, {
        seccV2gCableCheckFinished: true,
        seccV2gIsolationStatus: 'VALID',
      }),
    ).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'SECC V2G CableCheck 완료 기대값=true, 실제값=false (phase=DISCONNECTED)',
    });

    // Ch 8-2 #1 / ch8-cert #3: plcLinkUp precedes prematureDcRelayClose and bmsDcRelayState
    expect(
      evaluatePhysicalObservation(failingSnap, {
        plcLinkUp: true,
        seccV2gPrematureDcRelayClose: false,
        bmsDcRelayState: 1,
      }),
    ).toEqual({
      ok: false,
      category: 'snapshot',
      mismatch: 'PLC0->SR.LINK_UP 기대값=1, 실제값=0',
    });
  });
});

describe('VerificationRunner unified public seam (no compiler toolchain required)', () => {
  const runner = new VerificationRunner();

  it('executes Ch 0-2 harness tier: ecall syscalls, scenario checkpoints, ebreak pass/fail, and timeout (incl. b1)', () => {
    // Pass after exercising SET_AUX, UART_GET_LEN, UART_GET_BYTE, UART_CLEAR, SET_CP_MV, SET_PP_MV, SCENARIO_PASS
    const passWords: number[] = [];
    emitWriteMmio(passWords, UART0_BASE + UART0_TXDR_OFFSET, 0x41); // 'A'
    emitEcall(passWords, 1, 1); // SET_AUX = true
    emitEcall(passWords, 2, 0); // UART_GET_LEN -> a0 = 1
    emitEcall(passWords, 3, 0); // UART_GET_BYTE(0) -> a0 = 0x41
    emitEcall(passWords, 4, 0); // UART_CLEAR
    emitEcall(passWords, 5, 6000); // SET_CP_MV
    emitEcall(passWords, 6, 1320); // SET_PP_MV
    emitEcall(passWords, 7, 1); // SCENARIO_PASS(1)
    emitEbreakReport(passWords, 0, 0);

    const passRes = runner.runStage(new SimulationSession(), buildProgramElf(passWords), '0-1');
    expect(passRes.passed).toBe(true);
    expect(passRes.haltReason).toBe('ebreak_pass');
    expect(passRes.failedScenarioId).toBeNull();
    expect(passRes.failureDiagnostic).toBeNull();
    expect(passRes.scenarios.every((s) => s.status === 'passed')).toBe(true);
    expect(passRes.scenarios[0]?.snapshot?.auxInputOn).toBe(true);
    expect(passRes.scenarios[0]?.snapshot?.cpVoltageMv).toBe(6000);
    expect(passRes.scenarios[0]?.snapshot?.ppVoltageMv).toBe(1320);

    // Fail via ebreak report
    const failWords: number[] = [];
    emitEcall(failWords, 7, 1);
    emitEbreakReport(failWords, 1, 2, 0x00005a0a, 0x00005a08);

    const failRes = runner.runStage(new SimulationSession(), buildProgramElf(failWords), '0-1');
    expect(failRes.passed).toBe(false);
    expect(failRes.haltReason).toBe('ebreak_fail');
    expect(failRes.failedScenarioId).toBe(2);
    expect(failRes.scenarios[0]?.status).toBe('passed');
    expect(failRes.scenarios[1]?.status).toBe('failed');
    expect(failRes.scenarios[1]?.failureSummary).toBe('기대값: 0x00005a0a, 실제값: 0x00005a08');
    expect(failRes.failureDiagnostic?.stageLabel).toBe('Verify 실패 #2');

    // Timeout including b1 volatile hint
    const loopWords: number[] = [];
    emitEcall(loopWords, 7, 1);
    loopWords.push(jal(0, 0)); // while (1) {}

    const stdTimeout = runner.runStage(new SimulationSession(), buildProgramElf(loopWords), '1-2', {
      maxCycles: 200,
    });
    expect(stdTimeout.passed).toBe(false);
    expect(stdTimeout.haltReason).toBe('timeout');
    expect(stdTimeout.failedScenarioId).toBe(2);
    expect(stdTimeout.failureDiagnostic?.stageLabel).toBe('Verify 타임아웃');
    expect(stdTimeout.failureDiagnostic?.file).toBe('src/main.c');

    const b1Timeout = runner.runStage(new SimulationSession(), buildProgramElf(loopWords), 'b1', {
      maxCycles: 200,
    });
    expect(b1Timeout.passed).toBe(false);
    expect(b1Timeout.haltReason).toBe('timeout');
    expect(b1Timeout.failureDiagnostic?.file).toBe('src/b1_volatile.c');
    expect(b1Timeout.failureDiagnostic?.manualSectionId).toBe('c-volatile-o2');
    expect(b1Timeout.scenarios[1]?.failureSummary).toContain('volatile');
  });

  it('executes Ch 3+ physical timeline tier: pass, pin/CAN/PLC failure diagnostics, early main() halt, and observeWindowCycles', () => {
    // Minimal firmware: enable GPIO, TIM0 1kHz 50%, WDT, CAN0 TX once, PLC0 L2 TX once, then loop
    const fwWords: number[] = [];
    emitWriteMmio(fwWords, GPIO_BASE + GPIO_DIR_OFFSET, 0x07);
    emitWriteMmio(fwWords, GPIO_BASE + GPIO_BSRR_OFFSET, (1 << 0) | (1 << 1)); // S2 + STATUS_LED
    emitWriteMmio(fwWords, TIM0_BASE + TIM0_PSC_OFFSET, 9);
    emitWriteMmio(fwWords, TIM0_BASE + TIM0_ARR_OFFSET, 1000);
    emitWriteMmio(fwWords, TIM0_BASE + TIM0_CCR_OFFSET, 500);
    emitWriteMmio(fwWords, TIM0_BASE + TIM0_CR_OFFSET, TIM0_CR_EN | TIM0_CR_PWM_EN);
    emitWriteMmio(fwWords, WDT_BASE + WDT_KR_OFFSET, WDT_KR_ENABLE);
    emitWriteMmio(fwWords, CAN0_BASE + CAN0_CR_OFFSET, CAN0_CR_EN | CAN0_CR_FDF | CAN0_CR_BRS);
    emitWriteMmio(fwWords, CAN0_BASE + CAN0_TX_ID_OFFSET, 0x210);
    emitWriteMmio(fwWords, CAN0_BASE + CAN0_TX_DATA_OFFSET, 0x04030201);
    emitWriteMmio(fwWords, CAN0_BASE + CAN0_TX_DLC_OFFSET, 4 | CAN0_DLC_FDF | CAN0_DLC_BRS);
    emitWriteMmio(fwWords, PLC0_BASE + PLC0_CR_OFFSET, PLC0_CR_EN);
    emitWriteMmio(fwWords, PLC0_BASE + PLC0_TX_LEN_OFFSET, 60);
    emitWriteMmio(fwWords, PLC0_BASE + PLC0_TX_FIFO_OFFSET, 0xffffffff);
    // Write 14 more words to trigger 60-byte TX frame (60 / 4 = 15 words total)
    emitLoadImm32(fwWords, 3, 14);
    const loopTop = fwWords.length;
    emitWriteMmio(fwWords, PLC0_BASE + PLC0_TX_FIFO_OFFSET, 0x0000e188);
    fwWords.push(addi(3, 3, -1));
    fwWords.push(bne(3, 0, (loopTop - fwWords.length) * 4));
    fwWords.push(jal(0, 0));

    const fwElf = buildProgramElf(fwWords);
    const passScenarios: PhysicalPinScenario[] = [
      {
        id: 1,
        name: '통합 물리 검증',
        summary: 'GPIO/TIM0/WDT/CAN0/PLC0 통과 확인',
        manualSectionId: 'mcu-tim0',
        steps: [
          {
            inputs: { evState: 'C', ppState: '32A' },
            runCycles: 2000,
            observeWindowCycles: 1000,
            observe: {
              s2SwitchOn: true,
              statusLedOn: true,
              faultLedOn: false,
              wdtEnabled: true,
              tim0: {
                pwmEnabled: true,
                frequencyHz: { target: 1000, toleranceHz: 10 },
                dutyPercent: { target: 50, tolerancePercent: 1 },
              },
              canTxExactCount: 1,
              canTxContains: [{ id: 0x210, dlc: 4, fdf: true, brs: true, dataPrefix: [1, 2, 3, 4] }],
              plcTxExactCount: 1,
              plcTxContains: [{ length: 60 }],
            },
          },
        ],
      },
    ];

    const passRes = runner.runStage(new SimulationSession(), fwElf, '3-2', {
      physicalScenarios: passScenarios,
    });
    expect(passRes.passed).toBe(true);
    expect(passRes.haltReason).toBe('ebreak_pass');
    expect(passRes.scenarios[0]?.snapshot?.s2SwitchOn).toBe(true);

    // CAN failure diagnostic label
    const canFail = runner.runStage(new SimulationSession(), fwElf, '4-1', {
      physicalScenarios: [
        {
          ...passScenarios[0]!,
          steps: [{ runCycles: 2000, observe: { canTxExactCount: 9 } }],
        },
      ],
    });
    expect(canFail.passed).toBe(false);
    expect(canFail.failureDiagnostic?.stageLabel).toBe('Verify 실패 #1');
    expect(canFail.failureDiagnostic?.message).toBe('통합 물리 검증 CAN-FD 검증 실패');

    // PLC failure diagnostic label
    const plcFail = runner.runStage(new SimulationSession(), fwElf, '6-1', {
      physicalScenarios: [
        {
          ...passScenarios[0]!,
          steps: [{ runCycles: 2000, observe: { plcTxExactCount: 9 } }],
        },
      ],
    });
    expect(plcFail.passed).toBe(false);
    expect(plcFail.failureDiagnostic?.message).toBe('통합 물리 검증 PLC0 L2 검증 실패');

    // Early main() halt
    const earlyHaltElf = buildProgramElf([EBREAK]);
    const earlyHalt = runner.runStage(new SimulationSession(), earlyHaltElf, '3-2', {
      physicalScenarios: [
        {
          id: 1,
          name: '조기 종료 시험',
          summary: 'main() 루프 확인',
          manualSectionId: 'mcu-gpio',
          steps: [{ runCycles: 500, observe: { s2SwitchOn: true } }],
        },
      ],
    });
    expect(earlyHalt.passed).toBe(false);
    expect(earlyHalt.haltReason).toBe('ebreak_fail');
    expect(earlyHalt.failureDiagnostic?.message).toBe('조기 종료 시험 조기 종료');
    expect(earlyHalt.scenarios[0]?.failureSummary).toBe('main() 조기 종료 (while (1) 루프 필요)');
  });
});
