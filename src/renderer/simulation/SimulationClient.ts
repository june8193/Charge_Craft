import type { ParsedElf } from '../../core/build/ElfParser';
import { SimulationLoopController } from '../../core/simulation/SimulationLoopController';
import {
  unpackSimulationFrameDelta,
  type SimulationWorkerCommand,
  type SimulationWorkerEvent,
} from '../../core/simulation/SimulationProtocol';
import type { SimulationSnapshot } from '../../core/simulation/SimulationSession';

const FRAME_INTERVAL_MS = 16;

export type SimulationFrameListener = (snapshot: SimulationSnapshot) => void;

export interface SimulationTransport {
  send(command: SimulationWorkerCommand): void;
  subscribe(listener: SimulationFrameListener): () => void;
  dispose(): void;
}

class WorkerSimulationTransport implements SimulationTransport {
  private readonly worker: Worker;
  private readonly listeners = new Set<SimulationFrameListener>();

  constructor(worker: Worker) {
    this.worker = worker;
    this.worker.onmessage = (event: MessageEvent<SimulationWorkerEvent>) => {
      if (event.data?.type === 'frame') {
        const snapshot = unpackSimulationFrameDelta(event.data.delta);
        for (const listener of this.listeners) {
          listener(snapshot);
        }
      }
    };
  }

  send(command: SimulationWorkerCommand): void {
    this.worker.postMessage(command);
  }

  subscribe(listener: SimulationFrameListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  dispose(): void {
    this.listeners.clear();
    this.worker.terminate();
  }
}

class InProcessSimulationTransport implements SimulationTransport {
  private readonly controller = new SimulationLoopController();
  private readonly listeners = new Set<SimulationFrameListener>();
  private timerId: ReturnType<typeof setInterval> | null = null;

  send(command: SimulationWorkerCommand): void {
    const delta = this.controller.handleCommand(command);
    this.emit(unpackSimulationFrameDelta(delta));
    this.syncLoop();
  }

  subscribe(listener: SimulationFrameListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  dispose(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    this.listeners.clear();
  }

  private emit(snapshot: SimulationSnapshot): void {
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  private syncLoop(): void {
    if (this.controller.isRunning() && this.timerId === null) {
      this.timerId = setInterval(() => {
        const delta = this.controller.tickFrame(FRAME_INTERVAL_MS);
        this.emit(unpackSimulationFrameDelta(delta));
        if (!this.controller.isRunning() && this.timerId !== null) {
          clearInterval(this.timerId);
          this.timerId = null;
        }
      }, FRAME_INTERVAL_MS);
    } else if (!this.controller.isRunning() && this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }
}

export class SimulationClient {
  private readonly transport: SimulationTransport;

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

  subscribe(listener: SimulationFrameListener): () => void {
    return this.transport.subscribe(listener);
  }

  dispose(): void {
    this.transport.dispose();
  }
}
