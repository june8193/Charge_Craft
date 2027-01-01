import type { ParsedElf } from '../build/ElfParser';
import type {
  CanFrameLogEntry,
  PlcFrameLogEntry,
  SimulationSnapshot,
  SimulationStatus,
  SourceBreakpoint,
} from './SimulationSession';
import type { VerificationResult } from './VerificationRunner';
import type { VehicleCanE2eFaultConfig } from './VehicleCanBusModel';
import type { SeccSlacFaultConfig } from './SeccSlacModel';
import type { SeccV2gFaultConfig } from './SeccV2gModel';
import type {
  StageProgressMap,
  TestbedStimulusPatch,
} from './TestbedStimulus';

export const SIMULATION_SPEED_OPTIONS = [0.1, 0.5, 1, 2, 5] as const;

export interface SimulationFrameDelta {
  snapshot: SimulationSnapshot;
  uartTxText: string;
  canFrames?: CanFrameLogEntry[];
  plcFrames?: PlcFrameLogEntry[];
  scopeFrameStartCycle: number;
  scopeFrameEndCycle: number;
  /**
   * Transferable Uint8Array buffer of interleaved [minMask, maxMask] pairs
   * for 60Hz Min-Max peak-preserving oscilloscope rendering.
   */
  scopeBuffer: ArrayBuffer;
  /**
   * Transferable Int16Array buffer of interleaved [cpMinMv, cpMaxMv, ppMinMv, ppMaxMv]
   * for 60Hz Min-Max peak-preserving analog oscilloscope rendering.
   */
  analogScopeBuffer: ArrayBuffer;
}

export type SimulationWorkerCommand =
  | { type: 'load_elf'; elf: ParsedElf }
  | { type: 'run' }
  | { type: 'pause' }
  | { type: 'reset' }
  | { type: 'set_speed'; speed: number }
  | { type: 'apply_testbed_stimulus'; patch: TestbedStimulusPatch }
  | {
      type: 'apply_stage_preset';
      stageId: string;
      stageProgress?: StageProgressMap;
    }
  | { type: 'set_aux_input'; on: boolean }
  | { type: 'set_cp_voltage'; mv: number }
  | { type: 'set_pp_voltage'; mv: number }
  | { type: 'set_diode_short'; shorted: boolean }
  | { type: 'inject_cp_glitch'; mv: number; durationCycles: number }
  | { type: 'set_rcd_trip'; tripped: boolean }
  | { type: 'set_relay_welded'; welded: boolean }
  | { type: 'set_evcc_inlet_mode'; enabled: boolean }
  | { type: 'set_vehicle_can_bus_enabled'; enabled: boolean }
  | { type: 'set_vehicle_can_e2e_faults'; faults: Partial<VehicleCanE2eFaultConfig> }
  | { type: 'set_secc_slac_enabled'; enabled: boolean }
  | { type: 'set_secc_slac_faults'; faults: Partial<SeccSlacFaultConfig> }
  | { type: 'set_secc_sdp_enabled'; enabled: boolean }
  | { type: 'set_secc_v2g_enabled'; enabled: boolean }
  | { type: 'set_secc_v2g_faults'; faults: Partial<SeccV2gFaultConfig> }
  | { type: 'set_evse_cp_pwm_duty'; dutyPermille: number | null; periodCycles?: number }
  | { type: 'set_inlet_lock_stall'; stalled: boolean }
  | { type: 'set_current_ma'; ma: number }
  | { type: 'set_temp_c'; tempC: number }
  | { type: 'set_breakpoints'; breakpoints: SourceBreakpoint[] }
  | { type: 'step_instruction' }
  | { type: 'step_into' }
  | { type: 'step_over' }
  | { type: 'query_snapshot'; cycle: number | null }
  | { type: 'verify_elf'; elf: ParsedElf; stageId: string }
  | { type: 'verify_background'; requestId: string; elf: ParsedElf; stageId: string };

export type SimulationWorkerEvent =
  | {
      type: 'frame';
      delta: SimulationFrameDelta;
    }
  | {
      type: 'snapshot_cursor';
      snapshot: SimulationSnapshot | null;
    }
  | {
      type: 'verify_result';
      result: VerificationResult;
    }
  | {
      type: 'verify_background_result';
      requestId: string;
      result: VerificationResult;
    };

export interface ScopeFrameSlice {
  frameStartCycle: number;
  frameEndCycle: number;
  scopeBuffer: ArrayBuffer;
  analogScopeBuffer?: ArrayBuffer;
}

export function packSimulationFrameDelta(
  snapshot: SimulationSnapshot,
  statusOverride?: SimulationStatus,
  scopeSlice?: ScopeFrameSlice,
  uartTxText = '',
  canFrames?: CanFrameLogEntry[],
  plcFrames?: PlcFrameLogEntry[],
): SimulationFrameDelta {
  const effectiveStatus = statusOverride ?? snapshot.status;
  return {
    snapshot: {
      ...snapshot,
      status: effectiveStatus,
      watchVariables: effectiveStatus === 'running' ? [] : snapshot.watchVariables,
    },
    uartTxText,
    canFrames,
    plcFrames,
    scopeFrameStartCycle: scopeSlice?.frameStartCycle ?? snapshot.cycleCount,
    scopeFrameEndCycle: scopeSlice?.frameEndCycle ?? snapshot.cycleCount,
    scopeBuffer: scopeSlice?.scopeBuffer ?? new ArrayBuffer(0),
    analogScopeBuffer: scopeSlice?.analogScopeBuffer ?? new ArrayBuffer(0),
  };
}

export function unpackSimulationFrameDelta(delta: SimulationFrameDelta): SimulationSnapshot {
  return delta.snapshot;
}
