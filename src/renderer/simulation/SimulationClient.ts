import type { ParsedElf } from '../../core/build/ElfParser';
import { SimulationFrameScheduler } from '../../core/simulation/SimulationLoopController';
import {
  unpackSimulationFrameDelta,
  type SimulationFrameDelta,
  type SimulationWorkerCommand,
  type SimulationWorkerEvent,
} from '../../core/simulation/SimulationProtocol';
import type {
  SimulationSnapshot,
  SourceBreakpoint,
} from '../../core/simulation/SimulationSession';
import type {
  StageProgressMap,
  TestbedStimulusPatch,
} from '../../core/simulation/TestbedStimulus';
import type { VerificationResult } from '../../core/simulation/VerificationRunner';

export type SimulationFrameListener = (
  snapshot: SimulationSnapshot,
  delta: SimulationFrameDelta,
) => void;
export type SimulationVerifyListener = (result: VerificationResult) => void;
export type SimulationSnapshotCursorListener = (snapshot: SimulationSnapshot | null) => void;

export interface SimulationTransport {
  send(command: SimulationWorkerCommand): void;
  setFrameHandler(handler: (delta: SimulationFrameDelta) => void): void;
  setVerifyHandler(handler: (result: VerificationResult) => void): void;
  setBackgroundVerifyHandler(handler: (requestId: string, result: VerificationResult) => void): void;
  setSnapshotCursorHandler(handler: (snapshot: SimulationSnapshot | null) => void): void;
  dispose(): void;
}

export class WorkerSimulationTransport implements SimulationTransport {
  private readonly worker: Worker;
  private frameHandler: ((delta: SimulationFrameDelta) => void) | null = null;
  private verifyHandler: ((result: VerificationResult) => void) | null = null;
  private backgroundVerifyHandler:
    | ((requestId: string, result: VerificationResult) => void)
    | null = null;
  private snapshotCursorHandler: ((snapshot: SimulationSnapshot | null) => void) | null = null;

  constructor(worker: Worker) {
    this.worker = worker;
    this.worker.onmessage = (event: MessageEvent<SimulationWorkerEvent>) => {
      if (event.data?.type === 'frame' && this.frameHandler) {
        this.frameHandler(event.data.delta);
      } else if (event.data?.type === 'verify_result' && this.verifyHandler) {
        this.verifyHandler(event.data.result);
      } else if (
        event.data?.type === 'verify_background_result' &&
        this.backgroundVerifyHandler
      ) {
        this.backgroundVerifyHandler(event.data.requestId, event.data.result);
      } else if (event.data?.type === 'snapshot_cursor' && this.snapshotCursorHandler) {
        this.snapshotCursorHandler(event.data.snapshot);
      }
    };
  }

  send(command: SimulationWorkerCommand): void {
    this.worker.postMessage(command);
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
    this.worker.terminate();
  }
}

export class InProcessSimulationTransport implements SimulationTransport {
  private readonly scheduler: SimulationFrameScheduler;
  private frameHandler: ((delta: SimulationFrameDelta) => void) | null = null;
  private verifyHandler: ((result: VerificationResult) => void) | null = null;
  private backgroundVerifyHandler:
    | ((requestId: string, result: VerificationResult) => void)
    | null = null;
  private snapshotCursorHandler: ((snapshot: SimulationSnapshot | null) => void) | null = null;
  private disposed = false;

  constructor() {
    this.scheduler = new SimulationFrameScheduler(
      (delta) => {
        this.frameHandler?.(delta);
      },
      16,
      (result) => {
        this.verifyHandler?.(result);
      },
      (snapshot) => {
        this.snapshotCursorHandler?.(snapshot);
      },
      (requestId, result) => {
        this.backgroundVerifyHandler?.(requestId, result);
      },
    );
  }

  send(command: SimulationWorkerCommand): void {
    if (command.type === 'verify_background') {
      queueMicrotask(() => {
        if (!this.disposed) {
          this.scheduler.dispatch(command);
        }
      });
      return;
    }
    this.scheduler.dispatch(command);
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
    this.disposed = true;
    this.frameHandler = null;
    this.verifyHandler = null;
    this.backgroundVerifyHandler = null;
    this.snapshotCursorHandler = null;
    this.scheduler.dispose();
  }
}

export class SimulationClient {
  private readonly transport: SimulationTransport;
  private readonly listeners = new Set<SimulationFrameListener>();
  private readonly verifyListeners = new Set<SimulationVerifyListener>();
  private readonly snapshotCursorListeners = new Set<SimulationSnapshotCursorListener>();
  private readonly pendingPrimaryVerifies: Array<{
    resolve: (result: VerificationResult) => void;
    reject: (err: Error) => void;
  }> = [];
  private readonly pendingBackgroundVerifies = new Map<
    string,
    { resolve: (result: VerificationResult) => void; reject: (err: Error) => void }
  >();
  private nextRequestId = 0;

  constructor(transport?: SimulationTransport) {
    if (transport) {
      this.transport = transport;
    } else if (typeof Worker !== 'undefined') {
      const worker = new Worker(new URL('./simulation.worker.ts', import.meta.url), {
        type: 'module',
      });
      this.transport = new WorkerSimulationTransport(worker);
    } else {
      this.transport = new InProcessSimulationTransport();
    }

    this.transport.setFrameHandler((delta) => {
      const snapshot = unpackSimulationFrameDelta(delta);
      for (const listener of this.listeners) {
        listener(snapshot, delta);
      }
    });

    this.transport.setVerifyHandler((result) => {
      for (const listener of this.verifyListeners) {
        listener(result);
      }
      const pending = this.pendingPrimaryVerifies.shift();
      if (pending) {
        pending.resolve(result);
      }
    });

    this.transport.setBackgroundVerifyHandler((requestId, result) => {
      const pending = this.pendingBackgroundVerifies.get(requestId);
      if (pending) {
        this.pendingBackgroundVerifies.delete(requestId);
        pending.resolve(result);
      }
    });

    this.transport.setSnapshotCursorHandler((snapshot) => {
      for (const listener of this.snapshotCursorListeners) {
        listener(snapshot);
      }
    });
  }

  loadElf(elf: ParsedElf): void {
    this.transport.send({ type: 'load_elf', elf });
  }

  run(): void {
    this.transport.send({ type: 'run' });
  }

  pause(): void {
    this.transport.send({ type: 'pause' });
  }

  reset(): void {
    this.transport.send({ type: 'reset' });
  }

  setSpeed(speed: number): void {
    this.transport.send({ type: 'set_speed', speed });
  }

  applyTestbedStimulus(patch: TestbedStimulusPatch): void {
    this.transport.send({ type: 'apply_testbed_stimulus', patch });
  }

  applyStagePreset(stageId: string, stageProgress?: StageProgressMap): void {
    this.transport.send({ type: 'apply_stage_preset', stageId, stageProgress });
  }

  setAuxInput(on: boolean): void {
    this.transport.send({ type: 'set_aux_input', on });
  }

  setCpVoltageMv(mv: number): void {
    this.transport.send({ type: 'set_cp_voltage', mv });
  }

  setPpVoltageMv(mv: number): void {
    this.transport.send({ type: 'set_pp_voltage', mv });
  }

  setDiodeShort(shorted: boolean): void {
    this.transport.send({ type: 'set_diode_short', shorted });
  }

  injectCpGlitch(mv: number, durationCycles: number): void {
    this.transport.send({ type: 'inject_cp_glitch', mv, durationCycles });
  }

  setRcdTrip(tripped: boolean): void {
    this.transport.send({ type: 'set_rcd_trip', tripped });
  }

  setRelayWelded(welded: boolean): void {
    this.transport.send({ type: 'set_relay_welded', welded });
  }

  setEvccInletMode(enabled: boolean): void {
    this.transport.send({ type: 'set_evcc_inlet_mode', enabled });
  }

  setVehicleCanBusEnabled(enabled: boolean): void {
    this.transport.send({ type: 'set_vehicle_can_bus_enabled', enabled });
  }

  setVehicleCanE2eFaults(faults: Partial<import('../../core/simulation/VehicleCanBusModel').VehicleCanE2eFaultConfig>): void {
    this.transport.send({ type: 'set_vehicle_can_e2e_faults', faults });
  }

  setSeccSlacEnabled(enabled: boolean): void {
    this.transport.send({ type: 'set_secc_slac_enabled', enabled });
  }

  setSeccSlacFaults(faults: Partial<import('../../core/simulation/SeccSlacModel').SeccSlacFaultConfig>): void {
    this.transport.send({ type: 'set_secc_slac_faults', faults });
  }

  setSeccSdpEnabled(enabled: boolean): void {
    this.transport.send({ type: 'set_secc_sdp_enabled', enabled });
  }

  setSeccV2gEnabled(enabled: boolean): void {
    this.transport.send({ type: 'set_secc_v2g_enabled', enabled });
  }

  setSeccV2gFaults(faults: Partial<import('../../core/simulation/SeccV2gModel').SeccV2gFaultConfig>): void {
    this.transport.send({ type: 'set_secc_v2g_faults', faults });
  }

  setEvseCpPwmDutyPermille(dutyPermille: number | null, periodCycles?: number): void {
    this.transport.send({ type: 'set_evse_cp_pwm_duty', dutyPermille, periodCycles });
  }

  setInletLockStall(stalled: boolean): void {
    this.transport.send({ type: 'set_inlet_lock_stall', stalled });
  }

  setCurrentMa(ma: number): void {
    this.transport.send({ type: 'set_current_ma', ma });
  }

  setTempC(tempC: number): void {
    this.transport.send({ type: 'set_temp_c', tempC });
  }

  setBreakpoints(breakpoints: SourceBreakpoint[]): void {
    this.transport.send({ type: 'set_breakpoints', breakpoints });
  }

  stepInstruction(): void {
    this.transport.send({ type: 'step_instruction' });
  }

  stepInto(): void {
    this.transport.send({ type: 'step_into' });
  }

  stepOver(): void {
    this.transport.send({ type: 'step_over' });
  }

  verifyElf(elf: ParsedElf, stageId: string): Promise<VerificationResult> {
    return new Promise<VerificationResult>((resolve, reject) => {
      this.pendingPrimaryVerifies.push({ resolve, reject });
      this.transport.send({ type: 'verify_elf', elf, stageId });
    });
  }

  verifyElfBackground(elf: ParsedElf, stageId: string): Promise<VerificationResult> {
    const requestId = `bg-${++this.nextRequestId}`;
    return new Promise<VerificationResult>((resolve, reject) => {
      this.pendingBackgroundVerifies.set(requestId, { resolve, reject });
      this.transport.send({ type: 'verify_background', requestId, elf, stageId });
    });
  }

  querySnapshotAtCycle(cycle: number | null): void {
    this.transport.send({ type: 'query_snapshot', cycle });
  }

  subscribe(listener: SimulationFrameListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  subscribeVerify(listener: SimulationVerifyListener): () => void {
    this.verifyListeners.add(listener);
    return () => {
      this.verifyListeners.delete(listener);
    };
  }

  subscribeSnapshotCursor(listener: SimulationSnapshotCursorListener): () => void {
    this.snapshotCursorListeners.add(listener);
    return () => {
      this.snapshotCursorListeners.delete(listener);
    };
  }

  dispose(): void {
    this.listeners.clear();
    this.verifyListeners.clear();
    this.snapshotCursorListeners.clear();
    for (const pending of this.pendingPrimaryVerifies.splice(0)) {
      pending.reject(new Error('SimulationClient disposed'));
    }
    for (const pending of this.pendingBackgroundVerifies.values()) {
      pending.reject(new Error('SimulationClient disposed'));
    }
    this.pendingBackgroundVerifies.clear();
    this.transport.dispose();
  }
}
