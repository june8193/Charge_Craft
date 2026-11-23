import type { ParsedElf } from '../../core/build/ElfParser';
import { SimulationFrameScheduler } from '../../core/simulation/SimulationLoopController';
import {
  unpackSimulationFrameDelta,
  type SimulationWorkerCommand,
  type SimulationWorkerEvent,
} from '../../core/simulation/SimulationProtocol';
import type { SimulationSnapshot } from '../../core/simulation/SimulationSession';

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
  private readonly listeners = new Set<SimulationFrameListener>();
  private readonly scheduler: SimulationFrameScheduler;

  constructor() {
    this.scheduler = new SimulationFrameScheduler((delta) => {
      const snapshot = unpackSimulationFrameDelta(delta);
      for (const listener of this.listeners) {
        listener(snapshot);
      }
    });
  }

  send(command: SimulationWorkerCommand): void {
    this.scheduler.dispatch(command);
  }

  subscribe(listener: SimulationFrameListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  dispose(): void {
    this.scheduler.dispose();
    this.listeners.clear();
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
