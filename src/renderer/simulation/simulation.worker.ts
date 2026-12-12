import { SimulationFrameScheduler } from '../../core/simulation/SimulationLoopController';
import type {
  SimulationFrameDelta,
  SimulationWorkerCommand,
  SimulationWorkerEvent,
} from '../../core/simulation/SimulationProtocol';

import type { SimulationSnapshot } from '../../core/simulation/SimulationSession';
import type { VerificationResult } from '../../core/simulation/VerificationRunner';

function emitDelta(delta: SimulationFrameDelta): void {
  const event: SimulationWorkerEvent = { type: 'frame', delta };
  (self as unknown as { postMessage: (msg: unknown, transfer?: Transferable[]) => void }).postMessage(
    event,
    [delta.telemetryBuffer, delta.scopeBuffer, delta.analogScopeBuffer],
  );
}

function emitVerifyResult(result: VerificationResult): void {
  const event: SimulationWorkerEvent = { type: 'verify_result', result };
  (self as unknown as { postMessage: (msg: unknown) => void }).postMessage(event);
}

function emitSnapshotCursor(snapshot: SimulationSnapshot | null): void {
  const event: SimulationWorkerEvent = { type: 'snapshot_cursor', snapshot };
  (self as unknown as { postMessage: (msg: unknown) => void }).postMessage(event);
}

function emitBackgroundVerifyResult(requestId: string, result: VerificationResult): void {
  const event: SimulationWorkerEvent = {
    type: 'verify_background_result',
    requestId,
    result,
  };
  (self as unknown as { postMessage: (msg: unknown) => void }).postMessage(event);
}

const scheduler = new SimulationFrameScheduler(
  emitDelta,
  16,
  emitVerifyResult,
  emitSnapshotCursor,
  emitBackgroundVerifyResult,
);

self.onmessage = (event: MessageEvent<SimulationWorkerCommand>) => {
  scheduler.dispatch(event.data);
};
