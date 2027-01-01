import { CYCLES_PER_MS } from './MemoryMap';
import {
  packSimulationFrameDelta,
  type ScopeFrameSlice,
  type SimulationFrameDelta,
  type SimulationWorkerCommand,
} from './SimulationProtocol';
import {
  SimulationSession,
  type SimulationSnapshot,
  type SimulationStatus,
} from './SimulationSession';
import { VerificationRunner, type VerificationResult } from './VerificationRunner';

export class SimulationLoopController {
  private readonly session = new SimulationSession();
  private readonly verifier = new VerificationRunner();
  private running = false;
  private speedMultiplier = 1;

  isRunning(): boolean {
    return this.running;
  }

  getSpeedMultiplier(): number {
    return this.speedMultiplier;
  }

  handleCommand(command: SimulationWorkerCommand): SimulationFrameDelta {
    switch (command.type) {
      case 'load_elf':
        this.running = false;
        this.session.loadElf(command.elf);
        break;
      case 'run':
        if (this.session.hasLoadedElf()) {
          const snap = this.session.getSnapshot();
          if (snap.status !== 'fault' && snap.status !== 'halted') {
            this.running = true;
          }
        }
        break;
      case 'pause':
        this.running = false;
        break;
      case 'reset':
        this.running = false;
        this.session.reset();
        break;
      case 'set_speed':
        if (Number.isFinite(command.speed) && command.speed > 0) {
          this.speedMultiplier = command.speed;
        }
        break;
      case 'apply_testbed_stimulus':
        this.session.applyTestbedStimulus(command.patch);
        break;
      case 'apply_stage_preset':
        this.session.applyStagePreset(command.stageId, command.stageProgress);
        break;
      case 'set_aux_input':
        this.session.setAuxInput(command.on);
        break;
      case 'set_cp_voltage':
        this.session.setCpVoltageMv(command.mv);
        break;
      case 'set_pp_voltage':
        this.session.setPpVoltageMv(command.mv);
        break;
      case 'set_diode_short':
        this.session.setDiodeShort(command.shorted);
        break;
      case 'inject_cp_glitch':
        this.session.injectCpGlitch(command.mv, command.durationCycles);
        break;
      case 'set_rcd_trip':
        this.session.setRcdTrip(command.tripped);
        break;
      case 'set_relay_welded':
        this.session.setRelayWelded(command.welded);
        break;
      case 'set_evcc_inlet_mode':
        this.session.setEvccInletMode(command.enabled);
        break;
      case 'set_vehicle_can_bus_enabled':
        this.session.setVehicleCanBusEnabled(command.enabled);
        break;
      case 'set_vehicle_can_e2e_faults':
        this.session.setVehicleCanE2eFaults(command.faults);
        break;
      case 'set_secc_slac_enabled':
        this.session.setSeccSlacEnabled(command.enabled);
        break;
      case 'set_secc_slac_faults':
        this.session.setSeccSlacFaults(command.faults);
        break;
      case 'set_secc_sdp_enabled':
        this.session.setSeccSdpEnabled(command.enabled);
        break;
      case 'set_secc_v2g_enabled':
        this.session.setSeccV2gEnabled(command.enabled);
        break;
      case 'set_secc_v2g_faults':
        this.session.setSeccV2gFaults(command.faults);
        break;
      case 'set_evse_cp_pwm_duty':
        this.session.setEvseCpPwmDutyPermille(command.dutyPermille, command.periodCycles);
        break;
      case 'set_inlet_lock_stall':
        this.session.setInletLockStall(command.stalled);
        break;
      case 'set_current_ma':
        this.session.setCurrentMa(command.ma);
        break;
      case 'set_temp_c':
        this.session.setTempC(command.tempC);
        break;
      case 'set_breakpoints':
        this.session.setBreakpoints(command.breakpoints);
        break;
      case 'step_instruction':
        return this.executeScopedStep(() => this.session.stepInstruction());
      case 'step_into':
        return this.executeScopedStep(() => this.session.stepInto());
      case 'step_over':
        return this.executeScopedStep(() => this.session.stepOver());
      case 'query_snapshot':
        break;
      case 'verify_elf':
        return this.handleVerifyCommand(command).delta;
      case 'verify_background':
        break;
    }

    return this.createDelta();
  }

  private executeScopedStep(stepFn: () => void): SimulationFrameDelta {
    this.running = false;
    this.session.beginScopeFrame();
    stepFn();
    return this.createDelta(this.session.finishScopeFrame());
  }

  querySnapshotAtCycle(cycle: number | null): SimulationSnapshot | null {
    if (cycle === null) {
      return null;
    }
    return this.session.getSnapshotAtCycle(cycle);
  }

  handleVerifyCommand(command: Extract<SimulationWorkerCommand, { type: 'verify_elf' }>): {
    delta: SimulationFrameDelta;
    verifyResult: VerificationResult;
  } {
    this.running = false;
    this.session.beginScopeFrame();
    const verifyResult = this.verifier.runStage(this.session, command.elf, command.stageId);
    return {
      delta: this.createDelta(this.session.finishScopeFrame()),
      verifyResult,
    };
  }

  handleBackgroundVerifyCommand(
    command: Extract<SimulationWorkerCommand, { type: 'verify_background' }>,
  ): VerificationResult {
    return this.verifier.runStage(new SimulationSession(), command.elf, command.stageId);
  }

  tickFrame(frameIntervalMs = 16): SimulationFrameDelta {
    let scopeSlice: ScopeFrameSlice | undefined;
    if (this.running) {
      const cyclesToRun = Math.max(
        1,
        Math.round(CYCLES_PER_MS * frameIntervalMs * this.speedMultiplier),
      );
      this.session.beginScopeFrame();
      const outcome = this.session.step(cyclesToRun);
      scopeSlice = this.session.finishScopeFrame();
      if (
        outcome.status === 'halted' ||
        outcome.status === 'fault' ||
        outcome.status === 'paused'
      ) {
        this.running = false;
      }
    }
    return this.createDelta(scopeSlice);
  }

  private createDelta(scopeSlice?: ScopeFrameSlice): SimulationFrameDelta {
    const snap = this.session.getSnapshot();
    const uartTxText = this.session.drainUartTxText();
    const canFrames = this.session.drainCanFrameLog();
    const plcFrames = this.session.drainPlcFrameLog();
    let status: SimulationStatus = snap.status;
    if (this.running && snap.status !== 'fault' && snap.status !== 'halted') {
      status = 'running';
    } else if (!this.running && snap.status === 'running') {
      status = 'paused';
    }
    return packSimulationFrameDelta(snap, status, scopeSlice, uartTxText, canFrames, plcFrames);
  }
}

export class SimulationFrameScheduler {
  private readonly controller = new SimulationLoopController();
  private readonly onFrame: (delta: SimulationFrameDelta) => void;
  private readonly onVerifyResult?: (result: VerificationResult) => void;
  private readonly onSnapshotCursor?: (snapshot: SimulationSnapshot | null) => void;
  private readonly onBackgroundVerifyResult?: (
    requestId: string,
    result: VerificationResult,
  ) => void;
  private readonly frameIntervalMs: number;
  private timerId: ReturnType<typeof setInterval> | null = null;

  constructor(
    onFrame: (delta: SimulationFrameDelta) => void,
    frameIntervalMs = 16,
    onVerifyResult?: (result: VerificationResult) => void,
    onSnapshotCursor?: (snapshot: SimulationSnapshot | null) => void,
    onBackgroundVerifyResult?: (requestId: string, result: VerificationResult) => void,
  ) {
    this.onFrame = onFrame;
    this.frameIntervalMs = frameIntervalMs;
    this.onVerifyResult = onVerifyResult;
    this.onSnapshotCursor = onSnapshotCursor;
    this.onBackgroundVerifyResult = onBackgroundVerifyResult;
  }

  dispatch(command: SimulationWorkerCommand): void {
    if (command.type === 'query_snapshot') {
      this.onSnapshotCursor?.(this.controller.querySnapshotAtCycle(command.cycle));
      return;
    }
    if (command.type === 'verify_background') {
      const result = this.controller.handleBackgroundVerifyCommand(command);
      this.onBackgroundVerifyResult?.(command.requestId, result);
      return;
    }
    if (command.type === 'verify_elf') {
      const { delta, verifyResult } = this.controller.handleVerifyCommand(command);
      this.onFrame(delta);
      this.onVerifyResult?.(verifyResult);
      this.syncLoop();
      return;
    }
    const delta = this.controller.handleCommand(command);
    this.onFrame(delta);
    this.syncLoop();
  }

  dispose(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private syncLoop(): void {
    if (this.controller.isRunning() && this.timerId === null) {
      this.timerId = setInterval(() => {
        const delta = this.controller.tickFrame(this.frameIntervalMs);
        this.onFrame(delta);
        if (!this.controller.isRunning() && this.timerId !== null) {
          clearInterval(this.timerId);
          this.timerId = null;
        }
      }, this.frameIntervalMs);
    } else if (!this.controller.isRunning() && this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }
}
