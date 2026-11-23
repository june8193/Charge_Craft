import { SimulationLoopController } from '../../core/simulation/SimulationLoopController';
import type {
  SimulationFrameDelta,
  SimulationWorkerCommand,
  SimulationWorkerEvent,
} from '../../core/simulation/SimulationProtocol';

const FRAME_INTERVAL_MS = 16;

const controller = new SimulationLoopController();
let timerId: ReturnType<typeof setInterval> | null = null;

function emitDelta(delta: SimulationFrameDelta): void {
  const event: SimulationWorkerEvent = { type: 'frame', delta };
  (self as unknown as { postMessage: (msg: unknown, transfer?: Transferable[]) => void }).postMessage(
    event,
    [delta.telemetryBuffer],
  );
}

function syncLoop(): void {
  if (controller.isRunning() && timerId === null) {
    timerId = setInterval(() => {
      const delta = controller.tickFrame(FRAME_INTERVAL_MS);
      emitDelta(delta);
      if (!controller.isRunning() && timerId !== null) {
        clearInterval(timerId);
        timerId = null;
      }
    }, FRAME_INTERVAL_MS);
  } else if (!controller.isRunning() && timerId !== null) {
    clearInterval(timerId);
    timerId = null;
  }
}

self.onmessage = (event: MessageEvent<SimulationWorkerCommand>) => {
  const delta = controller.handleCommand(event.data);
  emitDelta(delta);
  syncLoop();
};
