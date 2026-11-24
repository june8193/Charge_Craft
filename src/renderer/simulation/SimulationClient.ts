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
import type { VerificationResult } from '../../core/simulation/VerificationRunner';

export type SimulationFrameListener = (snapshot: SimulationSnapshot) => void;
export type SimulationVerifyListener = (result: VerificationResult) => void;

export interface SimulationTransport {
  send(command: SimulationWorkerCommand): void;
  setFrameHandler(handler: (delta: SimulationFrameDelta) => void): void;
  setVerifyHandler(handler: (result: VerificationResult) => void): void;
  dispose(): void;
}

class WorkerSimulationTransport implements SimulationTransport {
  private readonly worker: Worker;
  private frameHandler: ((delta: SimulationFrameDelta) => void) | null = null;
  private verifyHandler: ((result: VerificationResult) => void) | null = null;

  constructor(worker: Worker) {
    this.worker = worker;
    this.worker.onmessage = (event: MessageEvent<SimulationWorkerEvent>) => {
      if (event.data?.type === 'frame' && this.frameHandler) {
        this.frameHandler(event.data.delta);
      } else if (event.data?.type === 'verify_result' && this.verifyHandler) {
        this.verifyHandler(event.data.result);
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

  dispose(): void {
    this.frameHandler = null;
    this.verifyHandler = null;
    this.worker.terminate();
  }
}

class InProcessSimulationTransport implements SimulationTransport {
  private readonly scheduler: SimulationFrameScheduler;
  private frameHandler: ((delta: SimulationFrameDelta) => void) | null = null;
  private verifyHandler: ((result: VerificationResult) => void) | null = null;

  constructor() {
    this.scheduler = new SimulationFrameScheduler(
      (delta) => {
        this.frameHandler?.(delta);
      },
      16,
      (result) => {
        this.verifyHandler?.(result);
      },
    );
  }

  send(command: SimulationWorkerCommand): void {
    this.scheduler.dispatch(command);
  }

  setFrameHandler(handler: (delta: SimulationFrameDelta) => void): void {
    this.frameHandler = handler;
  }

  setVerifyHandler(handler: (result: VerificationResult) => void): void {
    this.verifyHandler = handler;
  }

  dispose(): void {
    this.frameHandler = null;
    this.verifyHandler = null;
    this.scheduler.dispose();
  }
}

export class SimulationClient {
  private readonly transport: SimulationTransport;
  private readonly listeners = new Set<SimulationFrameListener>();
  private readonly verifyListeners = new Set<SimulationVerifyListener>();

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
        listener(snapshot);
      }
    });

    this.transport.setVerifyHandler((result) => {
      for (const listener of this.verifyListeners) {
        listener(result);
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

  setAuxInput(on: boolean): void {
    this.transport.send({ type: 'set_aux_input', on });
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

  verifyElf(elf: ParsedElf, stageId: string): void {
    this.transport.send({ type: 'verify_elf', elf, stageId });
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

  dispose(): void {
    this.listeners.clear();
    this.verifyListeners.clear();
    this.transport.dispose();
  }
}
