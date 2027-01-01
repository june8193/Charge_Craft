// @vitest-environment jsdom
import { useEffect, useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  CAN0_BASE,
  CAN0_BTIM_OFFSET,
  CAN0_CR_BRS,
  CAN0_CR_EN,
  CAN0_CR_FDF,
  CAN0_CR_OFFSET,
  CAN0_FILT_EN,
  CAN0_FILT0_ID_OFFSET,
  CAN0_FILT0_MASK_OFFSET,
  CAN0_TX_DLC_OFFSET,
  CAN0_TX_ID_OFFSET,
  CYCLES_PER_MS,
  GPIO_BASE,
  GPIO_DIR_OFFSET,
  GPIO_OUT_OFFSET,
  PIN_INLET_LOCK_CMD,
  PIN_FAULT_LED,
  PIN_S2_SWITCH,
  PIN_STATUS_LED,
  PLC0_BASE,
  PLC0_CR_EN,
  PLC0_CR_OFFSET,
  PLC0_MAC_HI_OFFSET,
  PLC0_MAC_LO_OFFSET,
  PLC0_NID0_OFFSET,
  PLC0_NMK0_OFFSET,
  PLC0_TCP_PEER_IP0_OFFSET,
  PLC0_TCP_PEER_IP1_OFFSET,
  PLC0_TCP_PEER_IP2_OFFSET,
  PLC0_TCP_PEER_IP3_OFFSET,
  PLC0_TCP_PEER_PORT_OFFSET,
  WDT_BASE,
  WDT_KR_ENABLE,
  WDT_KR_OFFSET,
  WDT_KR_UNLOCK,
  WDT_PR_OFFSET,
  WDT_RLR_OFFSET,
} from '../../src/core/simulation/MemoryMap';
import {
  unpackAnalogScopeBuffer,
  unpackScopeBuffer,
  type ScopeWaveformFrame,
} from '../../src/core/simulation/OscilloscopeTrace';
import { SimulationLoopController } from '../../src/core/simulation/SimulationLoopController';
import type {
  SimulationFrameDelta,
  SimulationWorkerCommand,
} from '../../src/core/simulation/SimulationProtocol';
import {
  createInitialSimulationSnapshot,
  type SimulationSnapshot,
} from '../../src/core/simulation/SimulationSession';
import type { VerificationResult } from '../../src/core/simulation/VerificationRunner';
import {
  SimulationClient,
  type SimulationTransport,
} from '../../src/renderer/simulation/SimulationClient';
import { DebugWatchPanel } from '../../src/renderer/workbench/DebugWatchPanel';
import { OscilloscopePanel } from '../../src/renderer/workbench/OscilloscopePanel';
import { TestbedStage } from '../../src/renderer/workbench/TestbedStage';
import { addi, bne, buildProgramElf, emitLoadImm32, emitWriteMmio, jal } from '../core/rv32TestElf';

class ManualClockTransport implements SimulationTransport {
  readonly controller = new SimulationLoopController();
  private frameHandler: ((delta: SimulationFrameDelta) => void) | null = null;
  private verifyHandler: ((result: VerificationResult) => void) | null = null;
  private backgroundVerifyHandler: ((requestId: string, result: VerificationResult) => void) | null =
    null;
  private snapshotCursorHandler: ((snapshot: SimulationSnapshot | null) => void) | null = null;

  send(command: SimulationWorkerCommand): void {
    if (command.type === 'query_snapshot') {
      this.snapshotCursorHandler?.(this.controller.querySnapshotAtCycle(command.cycle));
      return;
    }
    if (command.type === 'verify_elf') {
      const { delta, verifyResult } = this.controller.handleVerifyCommand(command);
      this.frameHandler?.(delta);
      this.verifyHandler?.(verifyResult);
      return;
    }
    if (command.type === 'verify_background') {
      this.backgroundVerifyHandler?.(
        command.requestId,
        this.controller.handleBackgroundVerifyCommand(command),
      );
      return;
    }
    const delta = this.controller.handleCommand(command);
    this.frameHandler?.(delta);
  }

  tick(frameIntervalMs = 1): SimulationFrameDelta {
    const delta = this.controller.tickFrame(frameIntervalMs);
    this.frameHandler?.(delta);
    return delta;
  }

  setFrameHandler(handler: (delta: SimulationFrameDelta) => void): void {
    this.frameHandler = handler;
  }

  setVerifyHandler(handler: (result: VerificationResult) => void): void {
    this.verifyHandler = handler;
  }

  setBackgroundVerifyHandler(handler: (requestId: string, result: VerificationResult) => void): void {
    this.backgroundVerifyHandler = handler;
  }

  setSnapshotCursorHandler(handler: (snapshot: SimulationSnapshot | null) => void): void {
    this.snapshotCursorHandler = handler;
  }

  dispose(): void {
    this.frameHandler = null;
    this.verifyHandler = null;
    this.backgroundVerifyHandler = null;
    this.snapshotCursorHandler = null;
  }
}

interface HarnessState {
  frames: ScopeWaveformFrame[];
  liveSnapshot: SimulationSnapshot;
  cursorSnapshot: SimulationSnapshot | null;
}

function SnapshotCursorHarness({
  client,
  stageId,
  onStateChange,
}: {
  client: SimulationClient;
  stageId: string;
  onStateChange?: (state: HarnessState) => void;
}) {
  const [liveSnapshot, setLiveSnapshot] = useState<SimulationSnapshot>(() =>
    createInitialSimulationSnapshot(),
  );
  const [cursorSnapshot, setCursorSnapshot] = useState<SimulationSnapshot | null>(null);
  const [scopeFrames, setScopeFrames] = useState<ScopeWaveformFrame[]>([]);

  useEffect(() => {
    let curFrames: ScopeWaveformFrame[] = [];
    let curLive = createInitialSimulationSnapshot();
    let curCursor: SimulationSnapshot | null = null;

    const emit = () => {
      onStateChange?.({ frames: curFrames, liveSnapshot: curLive, cursorSnapshot: curCursor });
    };

    const unsubFrame = client.subscribe((snapshot, delta) => {
      curLive = snapshot;
      setLiveSnapshot(snapshot);
      if (delta.scopeBuffer.byteLength > 0) {
        const unpacked = unpackScopeBuffer(delta.scopeBuffer);
        const analog =
          delta.analogScopeBuffer.byteLength > 0
            ? unpackAnalogScopeBuffer(delta.analogScopeBuffer)
            : null;
        if (unpacked.bucketCount > 0) {
          curFrames = [
            ...curFrames,
            {
              startCycle: delta.scopeFrameStartCycle,
              endCycle: delta.scopeFrameEndCycle,
              bucketCount: unpacked.bucketCount,
              minMasks: unpacked.minMasks,
              maxMasks: unpacked.maxMasks,
              cpMinMv: analog?.cpMinMv,
              cpMaxMv: analog?.cpMaxMv,
              ppMinMv: analog?.ppMinMv,
              ppMaxMv: analog?.ppMaxMv,
            },
          ];
          setScopeFrames(curFrames);
        }
      }
      emit();
    });

    const unsubCursor = client.subscribeSnapshotCursor((snapshot) => {
      curCursor = snapshot;
      setCursorSnapshot(snapshot);
      emit();
    });

    return () => {
      unsubFrame();
      unsubCursor();
    };
  }, [client, onStateChange]);

  const displayedSnapshot = cursorSnapshot ?? liveSnapshot;

  return (
    <div>
      <OscilloscopePanel
        stageId={stageId}
        simStatus={liveSnapshot.status}
        frames={scopeFrames}
        cursorSnapshot={cursorSnapshot}
        onSelectSnapshotCycle={(cycle) => client.querySnapshotAtCycle(cycle)}
      />
      <DebugWatchPanel snapshot={displayedSnapshot} />
      <TestbedStage
        stageId={stageId}
        snapshot={displayedSnapshot}
        isSnapshotCursorActive={cursorSnapshot !== null}
        speed={1}
        isBuilding={false}
        isVerifying={false}
        onRun={() => client.run()}
        onPause={() => client.pause()}
        onReset={() => client.reset()}
        onVerify={() => {}}
        onChangeSpeed={(speed) => client.setSpeed(speed)}
        onApplyStimulus={(patch) => client.applyTestbedStimulus(patch)}
      />
    </div>
  );
}

function renderCursorHarness(stageId: string) {
  const transport = new ManualClockTransport();
  const client = new SimulationClient(transport);
  let state: HarnessState = {
    frames: [],
    liveSnapshot: createInitialSimulationSnapshot(),
    cursorSnapshot: null,
  };
  render(
    <SnapshotCursorHarness
      client={client}
      stageId={stageId}
      onStateChange={(next) => {
        state = next;
      }}
    />,
  );
  return {
    transport,
    client,
    getState: () => state,
  };
}

function expectFaultControls(expected: {
  overcurrent: string;
  overtemp: string;
  faultsActive: boolean;
  glitchActive?: boolean;
}): void {
  const pressed = String(expected.faultsActive);
  expect(screen.getByTestId('testbed-overcurrent-toggle')).toHaveTextContent(expected.overcurrent);
  expect(screen.getByTestId('testbed-overtemp-toggle')).toHaveTextContent(expected.overtemp);
  expect(screen.getByTestId('testbed-diode-short-toggle')).toHaveAttribute('aria-pressed', pressed);
  expect(screen.getByTestId('testbed-rcd-trip-toggle')).toHaveAttribute('aria-pressed', pressed);
  expect(screen.getByTestId('testbed-relay-weld-toggle')).toHaveAttribute('aria-pressed', pressed);
  expect(screen.getByTestId('testbed-inlet-stall-toggle')).toHaveAttribute('aria-pressed', pressed);
  if (expected.glitchActive !== undefined) {
    const glitchBtn = screen.getByTestId('testbed-cp-glitch-btn');
    if (expected.glitchActive) {
      expect(glitchBtn).toHaveClass('is-active');
    } else {
      expect(glitchBtn).not.toHaveClass('is-active');
    }
  }
}

function clickCanvasAtCycle(frames: readonly ScopeWaveformFrame[], targetCycle: number): void {
  const minCycle = frames[0]!.startCycle;
  const maxCycle = frames[frames.length - 1]!.endCycle;
  const span = maxCycle - minCycle;
  expect(span).toBeGreaterThan(0);

  const width = 1000;
  const ratio = Math.max(0, Math.min(1, (targetCycle - minCycle) / span));
  const canvas = screen.getByTestId('oscilloscope-canvas');
  Object.defineProperty(canvas, 'getBoundingClientRect', {
    configurable: true,
    value: () => ({ left: 0, top: 0, width, height: 140, right: width, bottom: 140 }),
  });
  fireEvent.click(canvas, { clientX: Math.round(ratio * width), clientY: 40 });
}

function emitDelayLoop(out: number[], iterations: number): void {
  emitLoadImm32(out, 3, iterations);
  out.push(addi(3, 3, -1));
  out.push(bne(3, 0, -4));
}

describe('Ch 4 / Ch 7 / Ch 8 Snapshot Cursor E2E (Oscilloscope -> Watch & MMIO -> Testbed)', () => {
  afterEach(() => {
    cleanup();
  });

  it('restores Ch 4 CAN0 and WDT registers and bitfields in DebugWatchPanel when scrubbing Snapshot Cursor', () => {
    const insns: number[] = [];
    emitWriteMmio(insns, GPIO_BASE + GPIO_DIR_OFFSET, (1 << PIN_STATUS_LED) | (1 << PIN_FAULT_LED));

    // Phase 1: WDT + CAN0 initial configuration
    emitWriteMmio(insns, WDT_BASE + WDT_KR_OFFSET, WDT_KR_UNLOCK);
    emitWriteMmio(insns, WDT_BASE + WDT_PR_OFFSET, 500);
    emitWriteMmio(insns, WDT_BASE + WDT_RLR_OFFSET, 0x0400);
    emitWriteMmio(insns, WDT_BASE + WDT_KR_OFFSET, WDT_KR_ENABLE);
    emitWriteMmio(insns, CAN0_BASE + CAN0_CR_OFFSET, CAN0_CR_EN | CAN0_CR_FDF | CAN0_CR_BRS);
    emitWriteMmio(insns, CAN0_BASE + CAN0_BTIM_OFFSET, 0x0011_2233);
    emitWriteMmio(insns, CAN0_BASE + CAN0_FILT0_ID_OFFSET, 0x111);
    emitWriteMmio(insns, CAN0_BASE + CAN0_FILT0_MASK_OFFSET, (CAN0_FILT_EN | 0x7ff) >>> 0);
    emitWriteMmio(insns, CAN0_BASE + CAN0_TX_ID_OFFSET, 0x201);
    emitWriteMmio(insns, CAN0_BASE + CAN0_TX_DLC_OFFSET, 8);
    emitWriteMmio(insns, GPIO_BASE + GPIO_OUT_OFFSET, 1 << PIN_STATUS_LED);

    emitDelayLoop(insns, 1000);

    // Phase 2: overwrite WDT + CAN0 registers with distinct values
    emitWriteMmio(insns, WDT_BASE + WDT_KR_OFFSET, WDT_KR_UNLOCK);
    emitWriteMmio(insns, WDT_BASE + WDT_PR_OFFSET, 900);
    emitWriteMmio(insns, WDT_BASE + WDT_RLR_OFFSET, 0x0999);
    emitWriteMmio(insns, CAN0_BASE + CAN0_CR_OFFSET, CAN0_CR_EN);
    emitWriteMmio(insns, CAN0_BASE + CAN0_BTIM_OFFSET, 0x0077_8899);
    emitWriteMmio(insns, CAN0_BASE + CAN0_FILT0_ID_OFFSET, 0x333);
    emitWriteMmio(insns, CAN0_BASE + CAN0_TX_ID_OFFSET, 0x402);
    emitWriteMmio(insns, CAN0_BASE + CAN0_TX_DLC_OFFSET, 12);
    emitWriteMmio(insns, GPIO_BASE + GPIO_OUT_OFFSET, 1 << PIN_FAULT_LED);
    insns.push(jal(0, 0));

    const { transport, client, getState } = renderCursorHarness('4-1');

    act(() => {
      client.loadElf(buildProgramElf(insns));
      client.run();
      for (let i = 0; i < 6; i++) {
        transport.tick(0.1);
      }
      client.pause();
    });

    // Live head is in Phase 2
    expect(screen.getByTestId('mmio-reg-CAN0_TX_ID')).toHaveTextContent('0x00000402');
    expect(screen.getByTestId('mmio-reg-WDT_RLR')).toHaveTextContent('0x00000999');
    expect(screen.getByTestId('mmio-reg-CAN0_BTIM')).toHaveTextContent('0x00778899');
    expect(screen.getByTestId('mmio-reg-GPIO_OUT')).toHaveTextContent('0x00000004');

    // Phase 1 writes STATUS_LED right after setup and holds for 2000 cycles (1000 is mid-Phase 1).
    act(() => {
      clickCanvasAtCycle(getState().frames, 1000);
    });

    expect(screen.getByTestId('snapshot-cursor-banner')).toBeInTheDocument();
    expect(screen.getByTestId('mmio-reg-GPIO_OUT')).toHaveTextContent('0x00000002');
    expect(screen.getByTestId('mmio-reg-GPIO_OUT')).toHaveTextContent('P1[1]=1');
    expect(screen.getByTestId('mmio-reg-CAN0_CR')).toHaveTextContent('0x00000007');
    expect(screen.getByTestId('mmio-reg-CAN0_CR')).toHaveTextContent('BRS[2]=1');
    expect(screen.getByTestId('mmio-reg-CAN0_CR')).toHaveTextContent('FDF[1]=1');
    expect(screen.getByTestId('mmio-reg-CAN0_CR')).toHaveTextContent('EN[0]=1');
    expect(screen.getByTestId('mmio-reg-CAN0_BTIM')).toHaveTextContent('0x00112233');
    expect(screen.getByTestId('mmio-reg-CAN0_FILT0_ID')).toHaveTextContent('0x00000111');
    expect(screen.getByTestId('mmio-reg-CAN0_FILT0_MASK')).toHaveTextContent('0x800007ff');
    expect(screen.getByTestId('mmio-reg-CAN0_TX_ID')).toHaveTextContent('0x00000201');
    expect(screen.getByTestId('mmio-reg-CAN0_TX_ID')).toHaveTextContent('ID[10:0]=513');
    expect(screen.getByTestId('mmio-reg-CAN0_TX_DLC')).toHaveTextContent('0x00000008');
    expect(screen.getByTestId('mmio-reg-CAN0_TX_DLC')).toHaveTextContent('DLC[3:0]=8');
    expect(screen.getByTestId('mmio-reg-WDT_PR')).toHaveTextContent('0x000001f4');
    expect(screen.getByTestId('mmio-reg-WDT_RLR')).toHaveTextContent('0x00000400');
    expect(screen.getByTestId('mmio-reg-WDT_SR')).toHaveTextContent('EN[0]=1');

    // Return to live head and verify Phase 2 live state is unmutated
    act(() => {
      fireEvent.click(screen.getByTestId('snapshot-cursor-clear-btn'));
    });
    expect(screen.queryByTestId('snapshot-cursor-banner')).not.toBeInTheDocument();
    expect(screen.getByTestId('mmio-reg-CAN0_TX_ID')).toHaveTextContent('0x00000402');
    expect(screen.getByTestId('mmio-reg-WDT_RLR')).toHaveTextContent('0x00000999');
    expect(screen.getByTestId('mmio-reg-GPIO_OUT')).toHaveTextContent('0x00000004');
  });

  it('restores Ch 7 PLC0 L2 and TCP peer registers and Testbed endpoint when scrubbing Snapshot Cursor', () => {
    const insns: number[] = [];
    emitWriteMmio(insns, GPIO_BASE + GPIO_DIR_OFFSET, (1 << PIN_STATUS_LED) | (1 << PIN_FAULT_LED));

    // Phase 1: PLC0 L2 + TCP peer configuration
    emitWriteMmio(insns, PLC0_BASE + PLC0_CR_OFFSET, PLC0_CR_EN);
    emitWriteMmio(insns, PLC0_BASE + PLC0_MAC_LO_OFFSET, 0x0102_0304);
    emitWriteMmio(insns, PLC0_BASE + PLC0_MAC_HI_OFFSET, 0x0506);
    emitWriteMmio(insns, PLC0_BASE + PLC0_NMK0_OFFSET, 0xaaaa_bbbb);
    emitWriteMmio(insns, PLC0_BASE + PLC0_NID0_OFFSET, 0xcccc_dddd);
    emitWriteMmio(insns, PLC0_BASE + PLC0_TCP_PEER_IP0_OFFSET, 0xfe80_0000);
    emitWriteMmio(insns, PLC0_BASE + PLC0_TCP_PEER_IP1_OFFSET, 0x0000_0000);
    emitWriteMmio(insns, PLC0_BASE + PLC0_TCP_PEER_IP2_OFFSET, 0x0250_56ff);
    emitWriteMmio(insns, PLC0_BASE + PLC0_TCP_PEER_IP3_OFFSET, 0xfe15_1182);
    emitWriteMmio(insns, PLC0_BASE + PLC0_TCP_PEER_PORT_OFFSET, 15118);
    emitWriteMmio(insns, GPIO_BASE + GPIO_OUT_OFFSET, 1 << PIN_STATUS_LED);

    emitDelayLoop(insns, 1000);

    // Phase 2: overwrite PLC0 L2 + TCP peer endpoint
    emitWriteMmio(insns, PLC0_BASE + PLC0_MAC_LO_OFFSET, 0xdead_beef);
    emitWriteMmio(insns, PLC0_BASE + PLC0_MAC_HI_OFFSET, 0x00ff);
    emitWriteMmio(insns, PLC0_BASE + PLC0_NMK0_OFFSET, 0x1122_3344);
    emitWriteMmio(insns, PLC0_BASE + PLC0_NID0_OFFSET, 0x5566_7788);
    emitWriteMmio(insns, PLC0_BASE + PLC0_TCP_PEER_IP0_OFFSET, 0x2001_0db8);
    emitWriteMmio(insns, PLC0_BASE + PLC0_TCP_PEER_PORT_OFFSET, 443);
    emitWriteMmio(insns, GPIO_BASE + GPIO_OUT_OFFSET, 1 << PIN_FAULT_LED);
    insns.push(jal(0, 0));

    const { transport, client, getState } = renderCursorHarness('7-2');

    act(() => {
      client.loadElf(buildProgramElf(insns));
      client.run();
      for (let i = 0; i < 6; i++) {
        transport.tick(0.1);
      }
      client.pause();
    });

    // Live head shows Phase 2 PLC0 values
    expect(screen.getByTestId('mmio-reg-PLC0_MAC_LO')).toHaveTextContent('0xdeadbeef');
    expect(screen.getByTestId('mmio-reg-PLC0_TCP_PEER_PORT')).toHaveTextContent('0x000001bb');
    expect(screen.getByTestId('testbed-tcp-peer')).toHaveTextContent(
      '2001:db8:0:0:250:56ff:fe15:1182:443',
    );

    // Click Phase 1 region on Oscilloscope canvas
    act(() => {
      clickCanvasAtCycle(getState().frames, 1000);
    });

    expect(screen.getByTestId('snapshot-cursor-banner')).toBeInTheDocument();
    expect(screen.getByTestId('mmio-reg-PLC0_CR')).toHaveTextContent('EN[0]=1');
    expect(screen.getByTestId('mmio-reg-PLC0_MAC_LO')).toHaveTextContent('0x01020304');
    expect(screen.getByTestId('mmio-reg-PLC0_MAC_HI')).toHaveTextContent('0x00000506');
    expect(screen.getByTestId('mmio-reg-PLC0_NMK0')).toHaveTextContent('0xaaaabbbb');
    expect(screen.getByTestId('mmio-reg-PLC0_NID0')).toHaveTextContent('0xccccdddd');
    expect(screen.getByTestId('mmio-reg-PLC0_TCP_PEER_IP0')).toHaveTextContent('0xfe800000');
    expect(screen.getByTestId('mmio-reg-PLC0_TCP_PEER_IP3')).toHaveTextContent('0xfe151182');
    expect(screen.getByTestId('mmio-reg-PLC0_TCP_PEER_PORT')).toHaveTextContent('0x00003b0e');
    expect(screen.getByTestId('mmio-reg-PLC0_TCP_PEER_PORT')).toHaveTextContent('PORT[15:0]=15118');
    expect(screen.getByTestId('testbed-tcp-peer')).toHaveTextContent(
      'fe80:0:0:0:250:56ff:fe15:1182:15118',
    );

    // Clear cursor -> live Phase 2 state untouched
    act(() => {
      fireEvent.click(screen.getByTestId('snapshot-cursor-clear-btn'));
    });
    expect(screen.getByTestId('mmio-reg-PLC0_MAC_LO')).toHaveTextContent('0xdeadbeef');
    expect(screen.getByTestId('testbed-tcp-peer')).toHaveTextContent(
      '2001:db8:0:0:250:56ff:fe15:1182:443',
    );
  });

  it('restores Ch 8 S2 Switch, Inlet Lock, sensors, and fault flags in TestbedStage and Watch & MMIO without live leakage', () => {
    const insns: number[] = [];
    emitWriteMmio(
      insns,
      GPIO_BASE + GPIO_DIR_OFFSET,
      (1 << PIN_S2_SWITCH) | (1 << PIN_STATUS_LED) | (1 << PIN_FAULT_LED) | (1 << PIN_INLET_LOCK_CMD),
    );
    // Phase 1: engage S2 Switch + Inlet Lock Command
    emitWriteMmio(
      insns,
      GPIO_BASE + GPIO_OUT_OFFSET,
      (1 << PIN_S2_SWITCH) | (1 << PIN_INLET_LOCK_CMD),
    );
    // Wait ~25 ms so the 20 ms inlet lock actuator completes
    emitDelayLoop(insns, 125_000);
    // Pulse STATUS_LED ON to record a clean Phase 1 snapshot while S2 is CLOSED and INLET is LOCKED
    emitWriteMmio(
      insns,
      GPIO_BASE + GPIO_OUT_OFFSET,
      (1 << PIN_S2_SWITCH) | (1 << PIN_INLET_LOCK_CMD) | (1 << PIN_STATUS_LED),
    );
    // Hold Phase 1 for 5 ms
    emitDelayLoop(insns, 25_000);
    // Drop S2 Switch + Inlet Lock and assert FAULT_LED
    emitWriteMmio(insns, GPIO_BASE + GPIO_OUT_OFFSET, 1 << PIN_FAULT_LED);
    insns.push(jal(0, 0));

    const { transport, client, getState } = renderCursorHarness('8-1');

    act(() => {
      client.loadElf(buildProgramElf(insns));
      client.applyTestbedStimulus({
        evccInletMode: true,
        cpMv: 9000,
        evseCpDutyPermille: 500,
        ppMv: 1500,
        currentMa: 16_000,
        tempC: 32,
        diodeShort: false,
        rcdTrip: false,
        relayWelded: false,
        inletLockStall: false,
      });
      client.run();
      // Advance 26 ms -> past 20 ms inlet lock + STATUS_LED ON (Phase 1)
      for (let i = 0; i < 26; i++) {
        transport.tick(1);
      }
      client.pause();
    });

    const phase1Cycle = getState().liveSnapshot.cycleCount;
    expect(phase1Cycle).toBe(26 * CYCLES_PER_MS);
    expect(screen.getByTestId('testbed-s2-state-badge')).toHaveTextContent('S2: CLOSED (C)');
    expect(screen.getByTestId('testbed-inlet-lock-badge')).toHaveTextContent('INLET: LOCKED');

    // Phase 2: advance past Phase 1 drop, inject all hardware fault flags and extreme sensors
    act(() => {
      client.run();
      for (let i = 0; i < 6; i++) {
        transport.tick(1);
      }
      client.pause();
      client.applyTestbedStimulus({
        cpMv: 12_000,
        ppMv: 3000,
        currentMa: 42_000,
        tempC: 95,
        diodeShort: true,
        rcdTrip: true,
        relayWelded: true,
        inletLockStall: true,
        glitch: { mv: 0, durationCycles: 5000 },
      });
      client.stepInstruction();
    });

    const phase2Cycle = getState().liveSnapshot.cycleCount;
    expect(screen.getByTestId('testbed-inlet-lock-badge')).toHaveTextContent('INLET: STALL');
    expect(screen.getByTestId('testbed-s2-state-badge')).toHaveTextContent('S2: OPEN (B)');
    expectFaultControls({
      overcurrent: 'Overcurrent: 42A',
      overtemp: 'Over-Temp: 95°C',
      faultsActive: true,
      glitchActive: true,
    });

    // Hold Phase 2 for 0.2 ms (2000 cyc) so the 5000-cyc glitch and all fault flags form a clickable plateau
    act(() => {
      client.run();
      transport.tick(0.2);
      client.pause();
    });

    // Phase 3: advance 0.5 ms (5000 cyc) so glitch expires, then clear all faults and sensors
    act(() => {
      client.run();
      transport.tick(0.5);
      client.pause();
      client.applyTestbedStimulus({
        currentMa: 0,
        tempC: 25,
        diodeShort: false,
        rcdTrip: false,
        relayWelded: false,
        inletLockStall: false,
      });
      client.run();
      for (let i = 0; i < 4; i++) {
        transport.tick(1);
      }
      client.pause();
      client.stepInstruction();
    });

    expectFaultControls({
      overcurrent: 'Overcurrent: OFF',
      overtemp: 'Over-Temp: 25°C',
      faultsActive: false,
      glitchActive: false,
    });

    // Scrub to Phase 1 -> S2 CLOSED, INLET LOCKED, exact non-fault sensors, clean faults, STATUS_LED=1, P8=1
    act(() => {
      clickCanvasAtCycle(getState().frames, phase1Cycle);
    });

    expect(screen.getByTestId('snapshot-cursor-banner')).toBeInTheDocument();
    expect(screen.getByTestId('testbed-s2-state-badge')).toHaveTextContent('S2: CLOSED (C)');
    expect(screen.getByTestId('testbed-inlet-lock-badge')).toHaveTextContent('INLET: LOCKED');
    expect(screen.getByTestId('testbed-pp-readout')).toHaveTextContent('1500 mV');
    expect(getState().cursorSnapshot?.currentMa).toBe(16_000);
    expect(getState().cursorSnapshot?.tempC).toBe(32);
    expect(getState().cursorSnapshot?.evCpVoltageMv).toBe(9000);
    expect(getState().cursorSnapshot?.evseCpPwmDutyPermille).toBe(500);
    expectFaultControls({
      overcurrent: 'Overcurrent: OFF',
      overtemp: 'Over-Temp: 25°C',
      faultsActive: false,
      glitchActive: false,
    });
    expect(screen.getByTestId('mmio-reg-GPIO_OUT')).toHaveTextContent('P1[1]=1');
    expect(screen.getByTestId('mmio-reg-GPIO_OUT')).toHaveTextContent('P0[0]=1');
    expect(screen.getByTestId('mmio-reg-GPIO_IN')).toHaveTextContent('P8[8]=1');

    // Scrub to Phase 2 plateau -> all TRUE fault flags & 42A / 95°C sensors restored verbatim after Phase 3 cleared them
    act(() => {
      clickCanvasAtCycle(getState().frames, phase2Cycle + 1000);
    });

    expect(screen.getByTestId('testbed-s2-state-badge')).toHaveTextContent('S2: OPEN (B)');
    expect(screen.getByTestId('testbed-inlet-lock-badge')).toHaveTextContent('INLET: STALL');
    expect(screen.getByTestId('testbed-pp-readout')).toHaveTextContent('3000 mV');
    expectFaultControls({
      overcurrent: 'Overcurrent: 42A',
      overtemp: 'Over-Temp: 95°C',
      faultsActive: true,
      glitchActive: true,
    });
    expect(screen.getByTestId('mmio-reg-GPIO_OUT')).toHaveTextContent('P2[2]=1');
    expect(screen.getByTestId('mmio-reg-GPIO_OUT')).toHaveTextContent('P0[0]=0');

    // Return to live head -> Phase 3 cleared state remains unmutated
    act(() => {
      fireEvent.click(screen.getByTestId('snapshot-cursor-clear-btn'));
    });
    expect(screen.queryByTestId('snapshot-cursor-banner')).not.toBeInTheDocument();
    expectFaultControls({
      overcurrent: 'Overcurrent: OFF',
      overtemp: 'Over-Temp: 25°C',
      faultsActive: false,
    });
  });
});
