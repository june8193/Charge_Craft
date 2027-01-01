import { describe, expect, it, vi } from 'vitest';
import {
  buildHardFaultDiagnostic,
  type VerificationResult,
} from '../../src/core/simulation/verificationResults';
import {
  createInitialSimulationSnapshot,
  type HardFaultInfo,
  type SimulationSnapshot,
} from '../../src/core/simulation/SimulationSession';
import {
  WorkspaceCampaignSession,
  type WorkspaceBuildPort,
  type WorkspaceSimulationPort,
} from '../../src/core/session/WorkspaceCampaignSession';
import {
  FLASH_BASE,
  GPIO_BASE,
  GPIO_BSRR_OFFSET,
  GPIO_DIR_OFFSET,
  UART0_BASE,
  UART0_TXDR_OFFSET,
} from '../../src/core/simulation/MemoryMap';
import {
  packSimulationFrameDelta,
  type SimulationFrameDelta,
} from '../../src/core/simulation/SimulationProtocol';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import {
  InProcessSimulationTransport,
  SimulationClient,
} from '../../src/renderer/simulation/SimulationClient';
import {
  addi,
  bne,
  buildProgramElf,
  emitLoadImm32,
  emitWriteMmio,
  jal,
  sw,
} from './rv32TestElf';
import type { BuildSuccessResult } from '../../src/core/build/BuildEngine';

function createTelemetryAndFaultElf() {
  const words: number[] = [];
  // Write 'O' to UART0 TXDR, then wait past UART0_TX_BUSY_CYCLES (100) before writing 'K'
  emitWriteMmio(words, UART0_BASE + UART0_TXDR_OFFSET, 'O'.charCodeAt(0));
  emitLoadImm32(words, 3, 120);
  words.push(addi(3, 3, -1));
  words.push(bne(3, 0, -4));
  emitWriteMmio(words, UART0_BASE + UART0_TXDR_OFFSET, 'K'.charCodeAt(0));
  // Configure GPIO pin 1 output and turn on Status LED so scope records transitions
  emitWriteMmio(words, GPIO_BASE + GPIO_DIR_OFFSET, 0x2);
  emitWriteMmio(words, GPIO_BASE + GPIO_BSRR_OFFSET, 1 << 1);
  // Trigger HardFault by writing to unmapped address 0x00000100
  const faultAddrIndex = words.length;
  emitLoadImm32(words, 1, 0x00000100);
  emitLoadImm32(words, 2, 42);
  const storeWordIndex = words.length;
  words.push(sw(2, 1, 0));
  words.push(jal(0, 0));

  const elf = buildProgramElf(words);
  const faultPc = FLASH_BASE + storeWordIndex * 4;
  elf.lineTable = [
    {
      address: FLASH_BASE + faultAddrIndex * 4,
      file: 'src/main.c',
      line: 3,
      column: 3,
      isStmt: true,
      endSequence: false,
    },
    {
      address: faultPc,
      file: 'src/main.c',
      line: 4,
      column: 3,
      isStmt: true,
      endSequence: false,
    },
  ];
  return { elf, faultPc };
}

function createLoopElf() {
  const words: number[] = [];
  emitWriteMmio(words, UART0_BASE + UART0_TXDR_OFFSET, 'H'.charCodeAt(0));
  emitWriteMmio(words, GPIO_BASE + GPIO_DIR_OFFSET, 0x2);
  emitWriteMmio(words, GPIO_BASE + GPIO_BSRR_OFFSET, 1 << 1);
  words.push(jal(0, 0));
  const elf = buildProgramElf(words);
  elf.lineTable = [
    { address: FLASH_BASE, file: 'src/main.c', line: 1, column: 1, isStmt: true, endSequence: false },
    { address: FLASH_BASE + 4, file: 'src/main.c', line: 2, column: 1, isStmt: true, endSequence: false },
  ];
  return elf;
}

function makeBuildSuccess(elf: ReturnType<typeof buildProgramElf>, rawLog = 'ok'): BuildSuccessResult {
  return {
    ok: true,
    elf,
    elfBytes: new Uint8Array(),
    diagnostics: [],
    rawLog,
    preprocessedSource: '// preprocessed main.c',
    preprocessedByFile: { 'src/main.c': '// preprocessed main.c' },
    objectSymbolsByPath: {},
    memoryMap: { sections: [], ...elf.memoryUsage },
    makefilePreview: '',
  };
}

function makeScopeBuffer(bucketCount: number): ArrayBuffer {
  const buf = new Uint8Array(bucketCount * 2);
  for (let i = 0; i < bucketCount; i++) {
    buf[i * 2] = 0;
    buf[i * 2 + 1] = 2;
  }
  return buf.buffer;
}

describe('buildHardFaultDiagnostic', () => {
  it('formats verify and live HardFault diagnostics canonically with 8-digit hex addresses', () => {
    const fault: HardFaultInfo = {
      kind: 'unmapped_access',
      pc: 0x08000010,
      faultAddress: 0x00000100,
      reason: 'HardFault: 유효하지 않은 주소 접근',
      file: 'src/main.c',
      line: 4,
      column: 3,
    };

    expect(buildHardFaultDiagnostic(fault)).toEqual({
      stage: 'runtime',
      stageLabel: 'HardFault',
      severity: 'error',
      message: 'HardFault: 유효하지 않은 주소 접근',
      explanation: '검증 중 PC=0x08000010에서 잘못된 메모리 접근(0x00000100)이 발생했습니다.',
      file: 'src/main.c',
      line: 4,
      column: 3,
      manualSectionId: 'mcu-memory-map',
    });

    expect(buildHardFaultDiagnostic(fault, 'live')).toEqual({
      stage: 'runtime',
      stageLabel: 'HardFault',
      severity: 'error',
      message: 'HardFault: 유효하지 않은 주소 접근',
      explanation: 'PC=0x08000010에서 잘못된 메모리 접근(0x00000100)이 발생했습니다.',
      file: 'src/main.c',
      line: 4,
      column: 3,
      manualSectionId: 'mcu-memory-map',
    });
  });
});

describe('Headless workbench runtime (WorkspaceCampaignSession)', () => {
  it('runs build -> run -> UART/scope telemetry -> canonical HardFault diagnostic synthesis -> jump request -> Verify -> save-switch reset with zero DOM', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const simClient = new SimulationClient(new InProcessSimulationTransport());
    const { elf: faultElf, faultPc } = createTelemetryAndFaultElf();
    const loopElf = createLoopElf();

    let nextBuildElf = faultElf;
    const buildPort: WorkspaceBuildPort = {
      buildProject: async () => makeBuildSuccess(nextBuildElf, 'clang build ok'),
      buildVerify: async () => makeBuildSuccess(loopElf, 'clang verify ok'),
    };

    const session = new WorkspaceCampaignSession({
      persistence: bridge,
      build: buildPort,
      simulation: simClient,
    });

    await session.loadWorkspace();
    const firstSaveId = session.getSnapshot().activeSaveId!;
    const secondSave = await bridge.createSave({ name: 'Clean Save' });

    // Build & run faulting ELF in-process
    const built = await session.runSandbox();
    expect(built).toBe(true);

    // Wait for scheduler tick to execute the faulting ELF
    await vi.waitFor(() => {
      expect(session.getSnapshot().simSnapshot.status).toBe('fault');
    });

    let snap = session.getSnapshot();
    expect(snap.isBuilding).toBe(false);
    expect(snap.rawLog).toBe('clang build ok');
    expect(snap.preprocessedSource).toBe('// preprocessed main.c');
    expect(snap.lastBuildSuccess?.ok).toBe(true);
    expect(snap.memoryUsage).toEqual(faultElf.memoryUsage);
    expect(snap.uartLog).toContain('OK');
    expect(snap.scopeFrames.length).toBeGreaterThan(0);

    // Canonical live HardFault diagnostic + auto-open diag tab + editor jump request
    expect(snap.diagnostics).toHaveLength(1);
    const faultDiag = snap.diagnostics[0]!;
    expect(faultDiag.stage).toBe('runtime');
    expect(faultDiag.stageLabel).toBe('HardFault');
    expect(faultDiag.file).toBe('src/main.c');
    expect(faultDiag.line).toBe(4);
    expect(faultDiag.column).toBe(3);
    expect(faultDiag.manualSectionId).toBe('mcu-memory-map');
    const hexPc = `0x${faultPc.toString(16).padStart(8, '0')}`;
    expect(faultDiag.explanation).toBe(`PC=${hexPc}에서 잘못된 메모리 접근(0x00000100)이 발생했습니다.`);
    expect(snap.layout?.bottomPanel.isOpen).toBe(true);
    expect(snap.layout?.bottomPanel.activeTab).toBe('diag');
    expect(snap.editorJumpRequest).toMatchObject({
      file: 'src/main.c',
      line: 4,
      column: 3,
    });

    // Consuming jump request clears it
    session.consumeEditorJumpRequest(snap.editorJumpRequest!.seq);
    expect(session.getSnapshot().editorJumpRequest).toBeNull();

    // Verify runs through the same single simSnapshot owner and records verify rawLog
    nextBuildElf = loopElf;
    session.setSimulationSpeed(2);
    expect(session.getSnapshot().simSpeed).toBe(2);
    session.toggleBreakpoint('src/main.c', 1);
    expect(session.getSnapshot().breakpoints).toEqual([{ file: 'src/main.c', line: 1 }]);

    const verifyOutcome = await session.verifyActiveStage();
    expect(verifyOutcome).not.toBeNull();
    snap = session.getSnapshot();
    expect(snap.rawLog).toBe('clang verify ok');
    expect(snap.verifyFeedback).not.toBeNull();

    // Save switch triggers single authoritative reset transition clearing every runtime field
    await session.loadSave(secondSave.activeSaveId!);
    snap = session.getSnapshot();
    expect(snap.activeSaveId).toBe(secondSave.activeSaveId);
    expect(snap.activeSaveId).not.toBe(firstSaveId);
    expect(snap.simSnapshot.status).toBe('idle');
    expect(snap.simSnapshot.cycleCount).toBe(0);
    expect(snap.simSnapshot.hardFault).toBeNull();
    expect(snap.cursorSnapshot).toBeNull();
    expect(snap.scopeFrames).toEqual([]);
    expect(snap.uartLog).toBe('');
    expect(snap.canFrames).toEqual([]);
    expect(snap.plcFrames).toEqual([]);
    expect(snap.simSpeed).toBe(1);
    expect(snap.diagnostics).toEqual([]);
    expect(snap.isBuilding).toBe(false);
    expect(snap.memoryUsage).toBeNull();
    expect(snap.rawLog).toBe('');
    expect(snap.preprocessedSource).toBeNull();
    expect(snap.lastBuildSuccess).toBeNull();
    expect(snap.elfDirty).toBe(true);
    expect(snap.cachedElf).toBeNull();
    expect(snap.verifyFeedback).toBeNull();
    expect(snap.isVerifying).toBe(false);
    expect(snap.breakpoints).toEqual([]);
    expect(snap.editorJumpRequest).toBeNull();

    session.dispose();
    simClient.dispose();
  });

  it('keeps simSnapshot single-owned, deduplicates live HardFault per cycle, caps telemetry buffers, and prevents verify HardFault overwrite', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    let frameListener:
      | ((snapshot: ReturnType<typeof createInitialSimulationSnapshot>, delta: ReturnType<typeof packSimulationFrameDelta>) => void)
      | null = null;
    let cursorListener:
      | ((snapshot: ReturnType<typeof createInitialSimulationSnapshot> | null) => void)
      | null = null;

    const fault: HardFaultInfo = {
      kind: 'unmapped_access',
      pc: 0x08000014,
      faultAddress: 0x00000200,
      reason: 'HardFault: 잘못된 주소',
      file: 'src/main.c',
      line: 7,
      column: 5,
    };
    const faultSnapshot = {
      ...createInitialSimulationSnapshot(),
      status: 'fault' as const,
      cycleCount: 120,
      hardFault: fault,
    };
    const scenarioSnap1 = {
      ...createInitialSimulationSnapshot(),
      status: 'paused' as const,
      cycleCount: 55,
    };
    const scenarioSnap2 = {
      ...createInitialSimulationSnapshot(),
      status: 'fault' as const,
      cycleCount: 120,
      hardFault: fault,
    };
    const verifyDiag = buildHardFaultDiagnostic(fault, 'verify');

    const simPort: WorkspaceSimulationPort = {
      subscribe: (listener) => {
        frameListener = listener;
        return () => {
          frameListener = null;
        };
      },
      subscribeSnapshotCursor: (listener) => {
        cursorListener = listener;
        return () => {
          cursorListener = null;
        };
      },
      loadElf: vi.fn(),
      run: vi.fn(),
      pause: vi.fn(),
      reset: vi.fn(),
      setSpeed: vi.fn(),
      setBreakpoints: vi.fn(),
      applyStagePreset: vi.fn(),
      applyTestbedStimulus: vi.fn(),
      stepInstruction: vi.fn(),
      stepInto: vi.fn(),
      stepOver: vi.fn(),
      querySnapshotAtCycle: vi.fn(),
      verifyElf: async (): Promise<VerificationResult> => {
        // Simulate SimulationFrameScheduler emitting frame delta BEFORE verify_result resolves
        frameListener?.(faultSnapshot, packSimulationFrameDelta(faultSnapshot, 'fault'));
        return {
          stageId: '0-1',
          passed: false,
          haltReason: 'hard_fault',
          failedScenarioId: 1,
          scenarios: [
            { id: 1, name: 'S1', status: 'passed', snapshot: scenarioSnap1 },
            { id: 2, name: 'S2', status: 'failed', snapshot: scenarioSnap2, failureSummary: fault.reason },
          ],
          failureDiagnostic: verifyDiag,
          snapshot: scenarioSnap2,
        };
      },
      verifyElfBackground: async () => {
        throw new Error('unexpected background verify');
      },
    };

    const session = new WorkspaceCampaignSession({
      persistence: bridge,
      build: {
        buildProject: async () => makeBuildSuccess(createLoopElf()),
        buildVerify: async () => makeBuildSuccess(createLoopElf()),
      },
      simulation: simPort,
    });
    await session.loadWorkspace();

    // Telemetry buffer caps: scopeFrames <= 240, canFrames <= 512, plcFrames <= 512
    const baseSnap = { ...createInitialSimulationSnapshot(), status: 'running' as const, cycleCount: 10 };
    const manyCan = Array.from({ length: 520 }, (_, i) => ({
      seq: i,
      cycle: i,
      timestampMs: i,
      direction: 'RX' as const,
      id: 0x100,
      dlc: 8,
      byteLength: 8,
      fdf: true,
      brs: false,
      payloadHex: '00',
      dataBytes: [0],
    }));
    const manyPlc = Array.from({ length: 520 }, (_, i) => ({
      seq: i,
      cycle: i,
      timestampMs: i,
      direction: 'RX' as const,
      length: 4,
      etherType: 0x88e1,
      payloadHex: '00',
      dataBytes: [0],
    }));
    frameListener!(
      baseSnap,
      packSimulationFrameDelta(baseSnap, 'running', undefined, 'TX:', manyCan, manyPlc),
    );
    for (let i = 0; i < 245; i++) {
      frameListener!(
        baseSnap,
        packSimulationFrameDelta(baseSnap, 'running', {
          frameStartCycle: i,
          frameEndCycle: i + 1,
          scopeBuffer: makeScopeBuffer(2),
        }),
      );
    }
    let snap = session.getSnapshot();
    expect(snap.canFrames).toHaveLength(512);
    expect(snap.canFrames[0]?.seq).toBe(8);
    expect(snap.plcFrames).toHaveLength(512);
    expect(snap.plcFrames[0]?.seq).toBe(8);
    expect(snap.scopeFrames).toHaveLength(240);
    expect(snap.scopeFrames[0]?.startCycle).toBe(5);
    expect(snap.uartLog).toBe('TX:');

    // Clear log commands
    session.clearUartLog();
    session.clearCanFrames();
    session.clearPlcFrames();
    snap = session.getSnapshot();
    expect(snap.uartLog).toBe('');
    expect(snap.canFrames).toEqual([]);
    expect(snap.plcFrames).toEqual([]);

    // Cursor snapshot & debug step commands clear cursorSnapshot
    cursorListener!(scenarioSnap1);
    expect(session.getSnapshot().cursorSnapshot).toBe(scenarioSnap1);
    session.debugStepOver();
    expect(session.getSnapshot().cursorSnapshot).toBeNull();
    expect(simPort.stepOver).toHaveBeenCalledTimes(1);

    cursorListener!(scenarioSnap1);
    session.debugStepInto();
    expect(session.getSnapshot().cursorSnapshot).toBeNull();
    expect(simPort.stepInto).toHaveBeenCalledTimes(1);

    cursorListener!(scenarioSnap1);
    session.debugStepInstruction();
    expect(session.getSnapshot().cursorSnapshot).toBeNull();
    expect(simPort.stepInstruction).toHaveBeenCalledTimes(1);

    cursorListener!(scenarioSnap1);
    session.debugContinue();
    expect(session.getSnapshot().cursorSnapshot).toBeNull();
    expect(simPort.run).toHaveBeenCalledTimes(1);

    session.pauseSandbox();
    expect(simPort.pause).toHaveBeenCalledTimes(1);
    session.querySnapshotAtCycle(42);
    expect(simPort.querySnapshotAtCycle).toHaveBeenCalledWith(42);
    session.applyTestbedStimulus({ auxOn: true });
    expect(simPort.applyTestbedStimulus).toHaveBeenCalledWith({ auxOn: true });

    // Live HardFault deduplicated on repeated frames at the same cycleCount
    frameListener!(faultSnapshot, packSimulationFrameDelta(faultSnapshot, 'fault'));
    const firstSeq = session.getSnapshot().editorJumpRequest!.seq;
    expect(session.getSnapshot().diagnostics).toHaveLength(1);
    frameListener!(faultSnapshot, packSimulationFrameDelta(faultSnapshot, 'fault'));
    expect(session.getSnapshot().editorJumpRequest!.seq).toBe(firstSeq);

    // Verify HardFault uses canonical 'verify' diagnostic (never overwritten by live frame)
    const outcome = await session.verifyActiveStage();
    expect(outcome?.status).toBe('failed');
    snap = session.getSnapshot();
    expect(snap.diagnostics).toEqual([verifyDiag]);
    expect(snap.simSnapshot).toBe(scenarioSnap2);
    expect(snap.editorJumpRequest?.line).toBe(7);

    // Return-to-home single authoritative reset clears EVERYTHING including diagnostics, logs, build artifacts, speed, breakpoints
    session.setSimulationSpeed(5);
    session.toggleBreakpoint('src/main.c', 2);
    const notifications: number[] = [];
    const unsub = session.subscribe(() => notifications.push(1));
    session.resetSessionRuntime();
    unsub();
    expect(notifications).toHaveLength(1);

    snap = session.getSnapshot();
    expect(snap.simSnapshot.status).toBe('idle');
    expect(snap.cursorSnapshot).toBeNull();
    expect(snap.scopeFrames).toEqual([]);
    expect(snap.uartLog).toBe('');
    expect(snap.canFrames).toEqual([]);
    expect(snap.plcFrames).toEqual([]);
    expect(snap.simSpeed).toBe(1);
    expect(snap.diagnostics).toEqual([]);
    expect(snap.verifyFeedback).toBeNull();
    expect(snap.rawLog).toBe('');
    expect(snap.preprocessedSource).toBeNull();
    expect(snap.lastBuildSuccess).toBeNull();
    expect(snap.memoryUsage).toBeNull();
    expect(snap.elfDirty).toBe(true);
    expect(snap.cachedElf).toBeNull();
    expect(snap.breakpoints).toEqual([]);
    expect(snap.editorJumpRequest).toBeNull();
    expect(simPort.setSpeed).toHaveBeenLastCalledWith(1);
    expect(simPort.setBreakpoints).toHaveBeenLastCalledWith([]);
    expect(simPort.reset).toHaveBeenCalled();

    session.dispose();
  });

  it('auto-opens watch tab on pause after cycle > 0 and preserves inline verify feedback on resetSandbox', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const simClient = new SimulationClient(new InProcessSimulationTransport());
    const loopElf = createLoopElf();
    const session = new WorkspaceCampaignSession({
      persistence: bridge,
      build: {
        buildProject: async () => makeBuildSuccess(loopElf),
        buildVerify: async () => makeBuildSuccess(loopElf),
      },
      simulation: {
        verifyElf: (elf, stageId) => simClient.verifyElf(elf, stageId),
        verifyElfBackground: (elf, stageId) => simClient.verifyElfBackground(elf, stageId),
        loadElf: (elf) => simClient.loadElf(elf),
        run: () => simClient.run(),
        pause: () => simClient.pause(),
        reset: () => simClient.reset(),
        setSpeed: (s) => simClient.setSpeed(s),
        setBreakpoints: (bps) => simClient.setBreakpoints(bps),
        applyStagePreset: (id, prog) => simClient.applyStagePreset(id, prog),
        stepInstruction: () => simClient.stepInstruction(),
        subscribe: (l) => simClient.subscribe(l),
        subscribeSnapshotCursor: (l) => simClient.subscribeSnapshotCursor(l),
      },
    });
    await session.loadWorkspace();
    expect(await session.buildActiveStage()).toMatchObject({ ok: true });

    // Stepping 1 instruction pauses at cycle > 0 and switches diag -> watch
    session.updateLayout((prev) => ({
      ...prev,
      bottomPanel: { ...prev.bottomPanel, isOpen: false, activeTab: 'diag' },
    }));
    session.debugStepInstruction();
    expect(session.getSnapshot().simSnapshot.cycleCount).toBeGreaterThan(0);
    expect(session.getSnapshot().layout?.bottomPanel.isOpen).toBe(true);
    expect(session.getSnapshot().layout?.bottomPanel.activeTab).toBe('watch');

    // Run verify and then resetSandbox during playback/afterward
    await session.verifyActiveStage();
    expect(session.getSnapshot().verifyFeedback).not.toBeNull();
    session.resetSandbox();
    const snap = session.getSnapshot();
    expect(snap.simSnapshot.cycleCount).toBe(0);
    expect(snap.uartLog).toBe('');
    expect(snap.scopeFrames).toEqual([]);
    // resetSandbox keeps inline verify feedback visible while cancelling modal delay timer
    expect(snap.verifyFeedback).not.toBeNull();
    expect(snap.verifyFeedback?.isModalOpen).toBe(false);

    session.dispose();
    simClient.dispose();
  });

  it('clears all runtime state on active save deletion (clearActiveSaveMeta) and unblocks live HardFault after resetSandbox during in-flight verify', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    let frameListener:
      | ((snapshot: ReturnType<typeof createInitialSimulationSnapshot>, delta: ReturnType<typeof packSimulationFrameDelta>) => void)
      | null = null;
    let resolveVerify!: (res: VerificationResult) => void;
    let verifyCall = 0;

    const fault: HardFaultInfo = {
      kind: 'unmapped_access',
      pc: 0x08000020,
      faultAddress: 0x00000300,
      reason: 'HardFault: 잘못된 주소',
      file: 'src/main.c',
      line: 9,
      column: 2,
    };
    const faultSnapshot = {
      ...createInitialSimulationSnapshot(),
      status: 'fault' as const,
      cycleCount: 200,
      hardFault: fault,
    };

    const simPort: WorkspaceSimulationPort = {
      subscribe: (listener) => {
        frameListener = listener;
        return () => {
          frameListener = null;
        };
      },
      reset: vi.fn(),
      setSpeed: vi.fn(),
      setBreakpoints: vi.fn(),
      verifyElf: () => {
        verifyCall += 1;
        return new Promise<VerificationResult>((resolve) => {
          resolveVerify = resolve;
        });
      },
      verifyElfBackground: async () => {
        throw new Error('unexpected background verify');
      },
    };

    const session = new WorkspaceCampaignSession({
      persistence: bridge,
      build: {
        buildProject: async () => makeBuildSuccess(createLoopElf(), 'build log'),
        buildVerify: async () => makeBuildSuccess(createLoopElf(), 'verify log'),
      },
      simulation: simPort,
    });
    await session.loadWorkspace();
    await session.buildActiveStage();
    session.setSimulationSpeed(3);
    session.toggleBreakpoint('src/main.c', 1);

    // Start in-flight verify and verify frames arriving during verifyElf do NOT mutate simSnapshot or telemetry
    const pendingVerify = session.verifyActiveStage();
    await vi.waitFor(() => expect(verifyCall).toBe(1));
    frameListener!(
      faultSnapshot,
      packSimulationFrameDelta(faultSnapshot, 'fault', {
        frameStartCycle: 1,
        frameEndCycle: 2,
        scopeBuffer: makeScopeBuffer(2),
      }, 'LEAK'),
    );
    expect(session.getSnapshot().simSnapshot.status).toBe('idle');
    expect(session.getSnapshot().uartLog).toBe('');
    expect(session.getSnapshot().scopeFrames).toEqual([]);
    expect(session.getSnapshot().diagnostics).toEqual([]);

    // resetSandbox cancels in-flight verify and clears awaitingVerifyRunSeq so live HardFault works immediately
    session.resetSandbox();
    frameListener!(faultSnapshot, packSimulationFrameDelta(faultSnapshot, 'fault'));
    expect(session.getSnapshot().simSnapshot.status).toBe('fault');
    expect(session.getSnapshot().diagnostics).toEqual([buildHardFaultDiagnostic(fault, 'live')]);
    expect(session.getSnapshot().editorJumpRequest?.line).toBe(9);

    // Stale verifyElf resolution is discarded
    resolveVerify({
      stageId: '0-1',
      passed: true,
      haltReason: 'ebreak_pass',
      failedScenarioId: null,
      scenarios: [],
      failureDiagnostic: null,
      snapshot: createInitialSimulationSnapshot(),
    });
    expect(await pendingVerify).toBeNull();

    // Deleting active save runs single authoritative reset transition
    session.clearActiveSaveMeta(false);
    const snap = session.getSnapshot();
    expect(snap.activeSaveId).toBeNull();
    expect(snap.hasSavedWorkspace).toBe(false);
    expect(snap.simSnapshot.status).toBe('idle');
    expect(snap.simSnapshot.cycleCount).toBe(0);
    expect(snap.uartLog).toBe('');
    expect(snap.canFrames).toEqual([]);
    expect(snap.plcFrames).toEqual([]);
    expect(snap.scopeFrames).toEqual([]);
    expect(snap.diagnostics).toEqual([]);
    expect(snap.rawLog).toBe('');
    expect(snap.preprocessedSource).toBeNull();
    expect(snap.lastBuildSuccess).toBeNull();
    expect(snap.memoryUsage).toBeNull();
    expect(snap.elfDirty).toBe(true);
    expect(snap.cachedElf).toBeNull();
    expect(snap.simSpeed).toBe(1);
    expect(snap.breakpoints).toEqual([]);
    expect(snap.editorJumpRequest).toBeNull();
    expect(snap.verifyFeedback).toBeNull();

    session.dispose();
  });

  it('openBottomTab() enforces oscilloscope unlock fallback and skips redundant commits when unchanged', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const saveSpy = vi.spyOn(bridge, 'saveWorkspace');

    const session = new WorkspaceCampaignSession({
      persistence: bridge,
      build: {
        buildProject: async () => makeBuildSuccess(createLoopElf(), 'build log'),
        buildVerify: async () => makeBuildSuccess(createLoopElf(), 'verify log'),
      },
    });

    await session.loadWorkspace();
    const callsAfterLoad = saveSpy.mock.calls.length;

    // Stage 0-1 has scope locked -> requesting 'scope' falls back to 'diag'
    session.openBottomTab('scope');
    expect(session.getSnapshot().layout?.bottomPanel.isOpen).toBe(true);
    expect(session.getSnapshot().layout?.bottomPanel.activeTab).toBe('diag');
    expect(saveSpy.mock.calls.length).toBe(callsAfterLoad + 1);

    // Repeating an equivalent request skips redundant persist/notify
    let notifyCount = 0;
    const unsub = session.subscribe(() => {
      notifyCount += 1;
    });
    session.openBottomTab('diag');
    expect(notifyCount).toBe(0);
    expect(saveSpy.mock.calls.length).toBe(callsAfterLoad + 1);
    unsub();

    session.dispose();
  });

  it('returnToHome() closes auxiliary windows restoring popped-out tabs, resets runtime, and flushes saves', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const auxCloseAll = vi.fn(async () => 1);
    const auxOpen = vi.fn(async (target: { kind: string; path?: string }) => ({
      windowId: `aux-${target.kind}-${target.path ?? ''}`,
      reused: false,
      resourceKey: target.kind === 'file' ? `file:${target.path}` : target.kind,
    }));
    const auxSync = vi.fn();
    const simReset = vi.fn();
    const saveSpy = vi.spyOn(bridge, 'saveWorkspace');

    const session = new WorkspaceCampaignSession({
      persistence: bridge,
      build: {
        buildProject: async () => makeBuildSuccess(createLoopElf(), 'build log'),
        buildVerify: async () => makeBuildSuccess(createLoopElf(), 'verify log'),
      },
      simulation: {
        reset: simReset,
        setSpeed: vi.fn(),
        setBreakpoints: vi.fn(),
        verifyElf: async () => {
          throw new Error('unexpected');
        },
        verifyElfBackground: async () => {
          throw new Error('unexpected');
        },
      },
      auxiliary: {
        openAuxiliaryWindow: auxOpen as never,
        closeAllAuxiliaryWindows: auxCloseAll,
        syncAuxiliaryState: auxSync,
      },
    });

    await session.loadWorkspace();
    await session.buildActiveStage();
    session.toggleBreakpoint('src/main.c', 1);
    session.setSimulationSpeed(2);

    // Pop out main.c, edit a dirty file, and return to home in a single call
    session.popOutTab('primary', 0);
    await vi.waitFor(() => expect(auxOpen).toHaveBeenCalledTimes(1));
    session.updateFileContent('src/main.c', 'int main(void) { return 42; }\n');
    expect(session.getSnapshot().dirtyPaths.has('src/main.c')).toBe(true);
    expect(session.isFilePoppedOut('src/main.c')).toBe(true);

    const callsBeforeHome = saveSpy.mock.calls.length;
    await session.returnToHome();

    expect(auxCloseAll).toHaveBeenCalledTimes(1);
    expect(session.isFilePoppedOut('src/main.c')).toBe(false);
    expect(
      session.getSnapshot().layout?.editor.primaryPane.tabs.some(
        (tab) => tab.kind === 'file' && tab.path === 'src/main.c',
      ),
    ).toBe(true);
    expect(session.getSnapshot().dirtyPaths.size).toBe(0);
    expect(saveSpy.mock.calls.length).toBeGreaterThan(callsBeforeHome);
    expect(session.getSnapshot().breakpoints).toEqual([]);
    expect(session.getSnapshot().simSpeed).toBe(1);
    expect(session.getSnapshot().elfDirty).toBe(true);
    expect(session.getSnapshot().rawLog).toBe('');
    expect(session.getSnapshot().diagnostics).toEqual([]);
    expect(simReset).toHaveBeenCalled();

    session.dispose();
  });

  it('normalizes DWARF temp build paths in live HardFault diagnostics and editor jump requests', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    let frameListener:
      | ((snapshot: SimulationSnapshot, delta: SimulationFrameDelta) => void)
      | null = null;

    const session = new WorkspaceCampaignSession({
      persistence: bridge,
      build: {
        buildProject: async () => makeBuildSuccess(createLoopElf(), 'build ok'),
        buildVerify: async () => makeBuildSuccess(createLoopElf(), 'verify ok'),
      },
      simulation: {
        subscribe(listener) {
          frameListener = listener;
          return () => {
            if (frameListener === listener) {
              frameListener = null;
            }
          };
        },
        reset: vi.fn(),
        setSpeed: vi.fn(),
        setBreakpoints: vi.fn(),
        verifyElf: async () => {
          throw new Error('unexpected');
        },
        verifyElfBackground: async () => {
          throw new Error('unexpected');
        },
      },
    });

    await session.loadWorkspace();
    expect(frameListener).not.toBeNull();

    const makeDelta = (): SimulationFrameDelta => ({
      snapshot: createInitialSimulationSnapshot(),
      uartTxText: '',
      canFrames: [],
      plcFrames: [],
      scopeFrameStartCycle: 0,
      scopeFrameEndCycle: 0,
      scopeBuffer: new ArrayBuffer(0),
      analogScopeBuffer: new ArrayBuffer(0),
    });

    const tempMainPath = '/var/folders/xx/chargecraft-build-123/src/main.c';
    const matchedFaultSnapshot: SimulationSnapshot = {
      ...createInitialSimulationSnapshot(),
      status: 'fault',
      cycleCount: 100,
      hardFault: {
        kind: 'unmapped_access',
        pc: 0x08000010,
        faultAddress: 0x00000100,
        reason: 'HardFault: 미매핑 또는 NULL 영역(0x00000100) 접근',
        file: tempMainPath,
        line: 4,
        column: 3,
      },
    };
    frameListener!(matchedFaultSnapshot, makeDelta());

    expect(session.getSnapshot().diagnostics[0]?.file).toBe('src/main.c');
    expect(session.getSnapshot().editorJumpRequest).toMatchObject({
      file: 'src/main.c',
      line: 4,
      column: 3,
    });

    const unknownPath = '/var/folders/xx/chargecraft-build-123/src/unknown_file.c';
    const unmatchedFaultSnapshot: SimulationSnapshot = {
      ...createInitialSimulationSnapshot(),
      status: 'fault',
      cycleCount: 200,
      hardFault: {
        kind: 'unmapped_access',
        pc: 0x08000020,
        faultAddress: 0x00000200,
        reason: 'HardFault: 미매핑 또는 NULL 영역(0x00000200) 접근',
        file: unknownPath,
        line: 9,
        column: 1,
      },
    };
    frameListener!(unmatchedFaultSnapshot, makeDelta());

    expect(session.getSnapshot().diagnostics[0]?.file).toBe(unknownPath);
    expect(session.getSnapshot().editorJumpRequest).toMatchObject({
      file: unknownPath,
      line: 9,
      column: 1,
    });

    session.dispose();
  });
});
