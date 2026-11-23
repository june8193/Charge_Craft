import type { ParsedElf } from '../build/ElfParser';
import type {
  HardFaultInfo,
  SimulationSnapshot,
  SimulationStatus,
} from './SimulationSession';
import type { VerificationResult } from './VerificationRunner';

export const SIMULATION_SPEED_OPTIONS = [0.1, 0.5, 1, 2, 5] as const;

const FLAG_CONTACTOR_COIL = 1 << 0;
const FLAG_STATUS_LED = 1 << 1;
const FLAG_FAULT_LED = 1 << 2;
const FLAG_AUX_INPUT = 1 << 3;

export interface SimulationFrameDelta {
  status: SimulationStatus;
  cycleCount: number;
  elapsedMs: number;
  hardFault: HardFaultInfo | null;
  /**
   * Transferable 16-byte Uint32Array buffer:
   * [0] = gpioDir, [1] = gpioOut, [2] = gpioIn,
   * [3] = bitflags (bit 0: contactorCoil, bit 1: statusLed, bit 2: faultLed, bit 3: auxInput)
   */
  telemetryBuffer: ArrayBuffer;
}

export type SimulationWorkerCommand =
  | { type: 'load_elf'; elf: ParsedElf }
  | { type: 'run' }
  | { type: 'pause' }
  | { type: 'reset' }
  | { type: 'set_speed'; speed: number }
  | { type: 'set_aux_input'; on: boolean }
  | { type: 'verify_elf'; elf: ParsedElf; stageId: string };

export type SimulationWorkerEvent =
  | {
      type: 'frame';
      delta: SimulationFrameDelta;
    }
  | {
      type: 'verify_result';
      result: VerificationResult;
    };

export function packSimulationFrameDelta(
  snapshot: SimulationSnapshot,
  statusOverride?: SimulationStatus,
): SimulationFrameDelta {
  const telemetryBuffer = new ArrayBuffer(16);
  const view = new Uint32Array(telemetryBuffer);
  view[0] = snapshot.gpioDir >>> 0;
  view[1] = snapshot.gpioOut >>> 0;
  view[2] = snapshot.gpioIn >>> 0;
  view[3] =
    (snapshot.contactorCoilOn ? FLAG_CONTACTOR_COIL : 0) |
    (snapshot.statusLedOn ? FLAG_STATUS_LED : 0) |
    (snapshot.faultLedOn ? FLAG_FAULT_LED : 0) |
    (snapshot.auxInputOn ? FLAG_AUX_INPUT : 0);

  return {
    status: statusOverride ?? snapshot.status,
    cycleCount: snapshot.cycleCount,
    elapsedMs: snapshot.elapsedMs,
    hardFault: snapshot.hardFault,
    telemetryBuffer,
  };
}

export function unpackSimulationFrameDelta(delta: SimulationFrameDelta): SimulationSnapshot {
  const view = new Uint32Array(delta.telemetryBuffer);
  const flags = view[3] ?? 0;
  return {
    status: delta.status,
    cycleCount: delta.cycleCount,
    elapsedMs: delta.elapsedMs,
    gpioDir: view[0] ?? 0,
    gpioOut: view[1] ?? 0,
    gpioIn: view[2] ?? 0,
    contactorCoilOn: (flags & FLAG_CONTACTOR_COIL) !== 0,
    statusLedOn: (flags & FLAG_STATUS_LED) !== 0,
    faultLedOn: (flags & FLAG_FAULT_LED) !== 0,
    auxInputOn: (flags & FLAG_AUX_INPUT) !== 0,
    hardFault: delta.hardFault,
  };
}
