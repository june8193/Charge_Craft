import { SimulationFrameScheduler } from '../../core/simulation/SimulationLoopController';
import type {
  SimulationFrameDelta,
  SimulationWorkerCommand,
  SimulationWorkerEvent,
} from '../../core/simulation/SimulationProtocol';

function emitDelta(delta: SimulationFrameDelta): void {
  const event: SimulationWorkerEvent = { type: 'frame', delta };
  (self as unknown as { postMessage: (msg: unknown, transfer?: Transferable[]) => void }).postMessage(
    event,
    [delta.telemetryBuffer],
  );
}

const scheduler = new SimulationFrameScheduler(emitDelta);

self.onmessage = (event: MessageEvent<SimulationWorkerCommand>) => {
  scheduler.dispatch(event.data);
};
