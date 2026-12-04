import type { SimulationSnapshot } from '../../core/simulation/SimulationSession';

export type PinSignalState = 'low' | 'driven' | 'hiz';
export type PinDirection = 'out' | 'in';
export type McuVisualState = 'idle' | 'running' | 'paused' | 'fault';
export type TestbedBoardModule = 'gpio' | 'analog_cp_pp' | 'evse_vehicle';

export type TestbedPinNumber = 0 | 1 | 2 | 8;

export interface PinVisualModel {
  pin: TestbedPinNumber;
  direction: PinDirection;
  signalState: PinSignalState;
  dirConfigured: boolean;
  outBit: boolean;
  inBit: boolean;
}

export interface TestbedBoardViewModel {
  stageId: string;
  mcuState: McuVisualState;
  flowPaused: boolean;
  flowDurationMs: number;
  modules: readonly TestbedBoardModule[];
  pins: Record<TestbedPinNumber, PinVisualModel>;
}

export interface TestbedBoardViewModelOptions {
  speed?: number;
  isSnapshotCursorActive?: boolean;
}

const MIN_FLOW_DURATION_MS = 350;
const MAX_FLOW_DURATION_MS = 1400;
const BASE_FLOW_DURATION_MS = 850;
const MIN_SPEED = 0.1;
const MAX_SPEED = 5;

function computeFlowDurationMs(speed: number | undefined): number {
  const safeSpeed = typeof speed === 'number' && Number.isFinite(speed) ? speed : 1;
  const clampedSpeed = Math.min(MAX_SPEED, Math.max(MIN_SPEED, safeSpeed));
  const scaled = Math.round(BASE_FLOW_DURATION_MS / Math.pow(clampedSpeed, 0.55));
  return Math.min(MAX_FLOW_DURATION_MS, Math.max(MIN_FLOW_DURATION_MS, scaled));
}

function readBit(word: number, bit: number): boolean {
  return ((word >>> bit) & 1) !== 0;
}

function resolveMcuState(snapshot: SimulationSnapshot): McuVisualState {
  if (snapshot.hardFault !== null || snapshot.status === 'fault') {
    return 'fault';
  }
  if (snapshot.status === 'running') {
    return 'running';
  }
  if (snapshot.status === 'paused') {
    return 'paused';
  }
  return 'idle';
}

function buildOutputPinModel(
  pin: 0 | 1 | 2,
  snapshot: SimulationSnapshot,
): PinVisualModel {
  const dirConfigured = readBit(snapshot.gpioDir, pin);
  const outBit = readBit(snapshot.gpioOut, pin);
  const inBit = readBit(snapshot.gpioIn, pin);

  let signalState: PinSignalState = 'low';
  if (outBit) {
    signalState = dirConfigured ? 'driven' : 'hiz';
  }

  return {
    pin,
    direction: 'out',
    signalState,
    dirConfigured,
    outBit,
    inBit,
  };
}

function buildAuxInputPinModel(snapshot: SimulationSnapshot): PinVisualModel {
  const dirBit = readBit(snapshot.gpioDir, 8);
  const outBit = readBit(snapshot.gpioOut, 8);
  const inBit = readBit(snapshot.gpioIn, 8) || snapshot.auxInputOn;

  return {
    pin: 8,
    direction: 'in',
    signalState: inBit ? 'driven' : 'low',
    dirConfigured: !dirBit,
    outBit,
    inBit,
  };
}

export function buildTestbedBoardViewModel(
  snapshot: SimulationSnapshot,
  stageId: string,
  options?: TestbedBoardViewModelOptions,
): TestbedBoardViewModel {
  const flowPaused = snapshot.status === 'paused' || Boolean(options?.isSnapshotCursorActive);
  return {
    stageId,
    mcuState: resolveMcuState(snapshot),
    flowPaused,
    flowDurationMs: computeFlowDurationMs(options?.speed),
    modules: ['gpio'],
    pins: {
      0: buildOutputPinModel(0, snapshot),
      1: buildOutputPinModel(1, snapshot),
      2: buildOutputPinModel(2, snapshot),
      8: buildAuxInputPinModel(snapshot),
    },
  };
}
