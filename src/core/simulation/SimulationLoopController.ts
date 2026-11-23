import { CYCLES_PER_MS } from './MemoryMap';
import {
  packSimulationFrameDelta,
  type SimulationFrameDelta,
  type SimulationWorkerCommand,
} from './SimulationProtocol';
import { SimulationSession, type SimulationStatus } from './SimulationSession';

export class SimulationLoopController {
  private readonly session = new SimulationSession();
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
      case 'set_aux_input':
        this.session.setAuxInput(command.on);
        break;
    }

    return this.createDelta();
  }

  tickFrame(frameIntervalMs = 16): SimulationFrameDelta {
    if (this.running) {
      const cyclesToRun = Math.max(
        1,
        Math.round(CYCLES_PER_MS * frameIntervalMs * this.speedMultiplier),
      );
      const outcome = this.session.step(cyclesToRun);
      if (outcome.status === 'halted' || outcome.status === 'fault') {
        this.running = false;
      }
    }
    return this.createDelta();
  }

  private createDelta(): SimulationFrameDelta {
    const snap = this.session.getSnapshot();
    let status: SimulationStatus = snap.status;
    if (this.running && snap.status !== 'fault' && snap.status !== 'halted') {
      status = 'running';
    } else if (!this.running && snap.status === 'running') {
      status = 'paused';
    }
    return packSimulationFrameDelta(snap, status);
  }
}

export class SimulationFrameScheduler {
  private readonly controller = new SimulationLoopController();
  private readonly onFrame: (delta: SimulationFrameDelta) => void;
  private readonly frameIntervalMs: number;
  private timerId: ReturnType<typeof setInterval> | null = null;

  constructor(
    onFrame: (delta: SimulationFrameDelta) => void,
    frameIntervalMs = 16,
  ) {
    this.onFrame = onFrame;
    this.frameIntervalMs = frameIntervalMs;
  }

  dispatch(command: SimulationWorkerCommand): void {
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
