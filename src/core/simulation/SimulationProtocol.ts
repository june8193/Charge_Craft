import type { ParsedElf, SourceLocation } from '../build/ElfParser';
import type {
  CanFrameLogEntry,
  HardFaultInfo,
  PlcFrameLogEntry,
  SimulationSnapshot,
  SimulationStatus,
  SourceBreakpoint,
  WatchVariableEntry,
} from './SimulationSession';
import type { VerificationResult } from './VerificationRunner';
import type { VehicleCanBusState, VehicleCanE2eFaultConfig } from './VehicleCanBusModel';
import type { SeccSlacFaultConfig, SeccSlacState } from './SeccSlacModel';
import type { SeccV2gFaultConfig } from './SeccV2gModel';

export const SIMULATION_SPEED_OPTIONS = [0.1, 0.5, 1, 2, 5] as const;

const FLAG_CONTACTOR_COIL = 1 << 0;
const FLAG_STATUS_LED = 1 << 1;
const FLAG_FAULT_LED = 1 << 2;
const FLAG_AUX_INPUT = 1 << 3;
const FLAG_DIODE_SHORT = 1 << 4;
const FLAG_CP_GLITCH = 1 << 5;
const FLAG_RCD_TRIPPED = 1 << 6;
const FLAG_RELAY_WELDED = 1 << 7;
const FLAG_CONTACTOR_CLOSED = 1 << 8;
const FLAG_EVCC_INLET_MODE = 1 << 9;
const FLAG_S2_SWITCH = 1 << 10;
const FLAG_INLET_LOCK_CMD = 1 << 11;
const FLAG_INLET_LOCKED = 1 << 12;
const FLAG_INLET_LOCK_STALLED = 1 << 13;

export interface SimulationFrameDelta {
  status: SimulationStatus;
  cycleCount: number;
  elapsedMs: number;
  pc: number;
  location: SourceLocation | null;
  sysRstSr: number;
  sysCycleLo: number;
  sysCycleHi: number;
  uart0Sr: number;
  adc0Cr: number;
  adc0Sr: number;
  adc0Dr: number;
  irqCtrlIer: number;
  irqCtrlIpr: number;
  irqCtrlPrio0: number;
  irqCtrlGie: number;
  tim0Cr: number;
  tim0Psc: number;
  tim0Arr: number;
  tim0Ccr: number;
  tim0Sr: number;
  tim0Ier: number;
  tim0Cnt: number;
  tim0IcPeriod?: number;
  tim0IcHigh?: number;
  tim0IcSr?: number;
  extiCr?: number;
  extiSr?: number;
  extiIer?: number;
  wdtPr?: number;
  wdtRlr?: number;
  wdtSr?: number;
  can0Cr?: number;
  can0Sr?: number;
  can0Ier?: number;
  can0Isr?: number;
  can0Btim?: number;
  can0Filt0Id?: number;
  can0Filt0Mask?: number;
  can0TxId?: number;
  can0TxDlc?: number;
  can0RxId?: number;
  can0RxDlc?: number;
  plc0Cr?: number;
  plc0Sr?: number;
  plc0Ier?: number;
  plc0Isr?: number;
  plc0MacLo?: number;
  plc0MacHi?: number;
  plc0TxLen?: number;
  plc0RxLen?: number;
  plc0Nmk0?: number;
  plc0Nid0?: number;
  cpVoltageMv: number;
  evCpVoltageMv?: number;
  evseCpPwmDutyPermille?: number | null;
  ppVoltageMv: number;
  currentMa?: number;
  tempC?: number;
  uartTxText: string;
  canFrames?: CanFrameLogEntry[];
  plcFrames?: PlcFrameLogEntry[];
  vehicleCanState?: VehicleCanBusState;
  seccSlacState?: SeccSlacState;
  hardFault: HardFaultInfo | null;
  watchVariables: WatchVariableEntry[];
  /**
   * Transferable 16-byte Uint32Array buffer:
   * [0] = gpioDir, [1] = gpioOut, [2] = gpioIn,
   * [3] = bitflags (bit 0: contactorCoil, bit 1: statusLed, bit 2: faultLed, bit 3: auxInput)
   */
  telemetryBuffer: ArrayBuffer;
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
  const telemetryBuffer = new ArrayBuffer(16);
  const view = new Uint32Array(telemetryBuffer);
  view[0] = snapshot.gpioDir >>> 0;
  view[1] = snapshot.gpioOut >>> 0;
  view[2] = snapshot.gpioIn >>> 0;
  view[3] =
    (snapshot.contactorCoilOn ? FLAG_CONTACTOR_COIL : 0) |
    (snapshot.statusLedOn ? FLAG_STATUS_LED : 0) |
    (snapshot.faultLedOn ? FLAG_FAULT_LED : 0) |
    (snapshot.auxInputOn ? FLAG_AUX_INPUT : 0) |
    (snapshot.diodeShort ? FLAG_DIODE_SHORT : 0) |
    (snapshot.cpGlitchActive ? FLAG_CP_GLITCH : 0) |
    (snapshot.rcdTripped ? FLAG_RCD_TRIPPED : 0) |
    (snapshot.relayWelded ? FLAG_RELAY_WELDED : 0) |
    (snapshot.contactorClosed ? FLAG_CONTACTOR_CLOSED : 0) |
    (snapshot.evccInletMode ? FLAG_EVCC_INLET_MODE : 0) |
    (snapshot.s2SwitchOn ? FLAG_S2_SWITCH : 0) |
    (snapshot.inletLockCmdOn ? FLAG_INLET_LOCK_CMD : 0) |
    (snapshot.inletLocked ? FLAG_INLET_LOCKED : 0) |
    (snapshot.inletLockStalled ? FLAG_INLET_LOCK_STALLED : 0);

  const effectiveStatus = statusOverride ?? snapshot.status;
  return {
    status: effectiveStatus,
    cycleCount: snapshot.cycleCount,
    elapsedMs: snapshot.elapsedMs,
    pc: snapshot.pc >>> 0,
    location: snapshot.location,
    sysRstSr: snapshot.sysRstSr >>> 0,
    sysCycleLo: snapshot.sysCycleLo >>> 0,
    sysCycleHi: snapshot.sysCycleHi >>> 0,
    uart0Sr: snapshot.uart0Sr >>> 0,
    adc0Cr: snapshot.adc0Cr >>> 0,
    adc0Sr: snapshot.adc0Sr >>> 0,
    adc0Dr: snapshot.adc0Dr >>> 0,
    irqCtrlIer: snapshot.irqCtrlIer >>> 0,
    irqCtrlIpr: snapshot.irqCtrlIpr >>> 0,
    irqCtrlPrio0: snapshot.irqCtrlPrio0 >>> 0,
    irqCtrlGie: snapshot.irqCtrlGie >>> 0,
    tim0Cr: snapshot.tim0Cr >>> 0,
    tim0Psc: snapshot.tim0Psc >>> 0,
    tim0Arr: snapshot.tim0Arr >>> 0,
    tim0Ccr: snapshot.tim0Ccr >>> 0,
    tim0Sr: snapshot.tim0Sr >>> 0,
    tim0Ier: snapshot.tim0Ier >>> 0,
    tim0Cnt: snapshot.tim0Cnt >>> 0,
    tim0IcPeriod: (snapshot.tim0IcPeriod ?? 0) >>> 0,
    tim0IcHigh: (snapshot.tim0IcHigh ?? 0) >>> 0,
    tim0IcSr: (snapshot.tim0IcSr ?? 0) >>> 0,
    extiCr: (snapshot.extiCr ?? 0) >>> 0,
    extiSr: (snapshot.extiSr ?? 0) >>> 0,
    extiIer: (snapshot.extiIer ?? 0) >>> 0,
    wdtPr: (snapshot.wdtPr ?? 0) >>> 0,
    wdtRlr: (snapshot.wdtRlr ?? 0) >>> 0,
    wdtSr: (snapshot.wdtSr ?? 0) >>> 0,
    can0Cr: (snapshot.can0Cr ?? 0) >>> 0,
    can0Sr: (snapshot.can0Sr ?? 0) >>> 0,
    can0Ier: (snapshot.can0Ier ?? 0) >>> 0,
    can0Isr: (snapshot.can0Isr ?? 0) >>> 0,
    can0Btim: (snapshot.can0Btim ?? 0) >>> 0,
    can0Filt0Id: (snapshot.can0Filt0Id ?? 0) >>> 0,
    can0Filt0Mask: (snapshot.can0Filt0Mask ?? 0) >>> 0,
    can0TxId: (snapshot.can0TxId ?? 0) >>> 0,
    can0TxDlc: (snapshot.can0TxDlc ?? 0) >>> 0,
    can0RxId: (snapshot.can0RxId ?? 0) >>> 0,
    can0RxDlc: (snapshot.can0RxDlc ?? 0) >>> 0,
    plc0Cr: (snapshot.plc0Cr ?? 0) >>> 0,
    plc0Sr: (snapshot.plc0Sr ?? 0) >>> 0,
    plc0Ier: (snapshot.plc0Ier ?? 0) >>> 0,
    plc0Isr: (snapshot.plc0Isr ?? 0) >>> 0,
    plc0MacLo: (snapshot.plc0MacLo ?? 0) >>> 0,
    plc0MacHi: (snapshot.plc0MacHi ?? 0) >>> 0,
    plc0TxLen: (snapshot.plc0TxLen ?? 0) >>> 0,
    plc0RxLen: (snapshot.plc0RxLen ?? 0) >>> 0,
    plc0Nmk0: (snapshot.plc0Nmk0 ?? 0) >>> 0,
    plc0Nid0: (snapshot.plc0Nid0 ?? 0) >>> 0,
    cpVoltageMv: snapshot.cpVoltageMv,
    evCpVoltageMv: snapshot.evCpVoltageMv ?? snapshot.cpVoltageMv,
    evseCpPwmDutyPermille: snapshot.evseCpPwmDutyPermille ?? null,
    ppVoltageMv: snapshot.ppVoltageMv,
    currentMa: snapshot.currentMa ?? 0,
    tempC: snapshot.tempC ?? 25,
    uartTxText,
    canFrames,
    plcFrames,
    vehicleCanState: snapshot.vehicleCanState,
    seccSlacState: snapshot.seccSlacState,
    hardFault: snapshot.hardFault,
    watchVariables: effectiveStatus === 'running' ? [] : snapshot.watchVariables,
    telemetryBuffer,
    scopeFrameStartCycle: scopeSlice?.frameStartCycle ?? snapshot.cycleCount,
    scopeFrameEndCycle: scopeSlice?.frameEndCycle ?? snapshot.cycleCount,
    scopeBuffer: scopeSlice?.scopeBuffer ?? new ArrayBuffer(0),
    analogScopeBuffer: scopeSlice?.analogScopeBuffer ?? new ArrayBuffer(0),
  };
}

export function unpackSimulationFrameDelta(delta: SimulationFrameDelta): SimulationSnapshot {
  const view = new Uint32Array(delta.telemetryBuffer);
  const flags = view[3] ?? 0;
  return {
    status: delta.status,
    cycleCount: delta.cycleCount,
    elapsedMs: delta.elapsedMs,
    pc: delta.pc >>> 0,
    location: delta.location,
    sysRstSr: delta.sysRstSr >>> 0,
    sysCycleLo: delta.sysCycleLo >>> 0,
    sysCycleHi: delta.sysCycleHi >>> 0,
    gpioDir: view[0] ?? 0,
    gpioOut: view[1] ?? 0,
    gpioIn: view[2] ?? 0,
    uart0Sr: delta.uart0Sr >>> 0,
    adc0Cr: delta.adc0Cr >>> 0,
    adc0Sr: delta.adc0Sr >>> 0,
    adc0Dr: delta.adc0Dr >>> 0,
    irqCtrlIer: delta.irqCtrlIer >>> 0,
    irqCtrlIpr: delta.irqCtrlIpr >>> 0,
    irqCtrlPrio0: delta.irqCtrlPrio0 >>> 0,
    irqCtrlGie: delta.irqCtrlGie >>> 0,
    tim0Cr: delta.tim0Cr >>> 0,
    tim0Psc: delta.tim0Psc >>> 0,
    tim0Arr: delta.tim0Arr >>> 0,
    tim0Ccr: delta.tim0Ccr >>> 0,
    tim0Sr: delta.tim0Sr >>> 0,
    tim0Ier: delta.tim0Ier >>> 0,
    tim0Cnt: delta.tim0Cnt >>> 0,
    tim0IcPeriod: (delta.tim0IcPeriod ?? 0) >>> 0,
    tim0IcHigh: (delta.tim0IcHigh ?? 0) >>> 0,
    tim0IcSr: (delta.tim0IcSr ?? 0) >>> 0,
    extiCr: (delta.extiCr ?? 0) >>> 0,
    extiSr: (delta.extiSr ?? 0) >>> 0,
    extiIer: (delta.extiIer ?? 0) >>> 0,
    wdtPr: (delta.wdtPr ?? 0) >>> 0,
    wdtRlr: (delta.wdtRlr ?? 0) >>> 0,
    wdtSr: (delta.wdtSr ?? 0) >>> 0,
    can0Cr: (delta.can0Cr ?? 0) >>> 0,
    can0Sr: (delta.can0Sr ?? 0) >>> 0,
    can0Ier: (delta.can0Ier ?? 0) >>> 0,
    can0Isr: (delta.can0Isr ?? 0) >>> 0,
    can0Btim: (delta.can0Btim ?? 0) >>> 0,
    can0Filt0Id: (delta.can0Filt0Id ?? 0) >>> 0,
    can0Filt0Mask: (delta.can0Filt0Mask ?? 0) >>> 0,
    can0TxId: (delta.can0TxId ?? 0) >>> 0,
    can0TxDlc: (delta.can0TxDlc ?? 0) >>> 0,
    can0RxId: (delta.can0RxId ?? 0) >>> 0,
    can0RxDlc: (delta.can0RxDlc ?? 0) >>> 0,
    plc0Cr: (delta.plc0Cr ?? 0) >>> 0,
    plc0Sr: (delta.plc0Sr ?? 0) >>> 0,
    plc0Ier: (delta.plc0Ier ?? 0) >>> 0,
    plc0Isr: (delta.plc0Isr ?? 0) >>> 0,
    plc0MacLo: (delta.plc0MacLo ?? 0) >>> 0,
    plc0MacHi: (delta.plc0MacHi ?? 0) >>> 0,
    plc0TxLen: (delta.plc0TxLen ?? 0) >>> 0,
    plc0RxLen: (delta.plc0RxLen ?? 0) >>> 0,
    plc0Nmk0: (delta.plc0Nmk0 ?? 0) >>> 0,
    plc0Nid0: (delta.plc0Nid0 ?? 0) >>> 0,
    cpVoltageMv: delta.cpVoltageMv,
    evCpVoltageMv: delta.evCpVoltageMv ?? delta.cpVoltageMv,
    evseCpPwmDutyPermille: delta.evseCpPwmDutyPermille ?? null,
    ppVoltageMv: delta.ppVoltageMv,
    currentMa: delta.currentMa ?? 0,
    tempC: delta.tempC ?? 25,
    contactorCoilOn: (flags & FLAG_CONTACTOR_COIL) !== 0,
    contactorClosed: (flags & FLAG_CONTACTOR_CLOSED) !== 0,
    statusLedOn: (flags & FLAG_STATUS_LED) !== 0,
    faultLedOn: (flags & FLAG_FAULT_LED) !== 0,
    auxInputOn: (flags & FLAG_AUX_INPUT) !== 0,
    diodeShort: (flags & FLAG_DIODE_SHORT) !== 0,
    cpGlitchActive: (flags & FLAG_CP_GLITCH) !== 0,
    rcdTripped: (flags & FLAG_RCD_TRIPPED) !== 0,
    relayWelded: (flags & FLAG_RELAY_WELDED) !== 0,
    evccInletMode: (flags & FLAG_EVCC_INLET_MODE) !== 0,
    s2SwitchOn: (flags & FLAG_S2_SWITCH) !== 0,
    inletLockCmdOn: (flags & FLAG_INLET_LOCK_CMD) !== 0,
    inletLocked: (flags & FLAG_INLET_LOCKED) !== 0,
    inletLockStalled: (flags & FLAG_INLET_LOCK_STALLED) !== 0,
    vehicleCanState: delta.vehicleCanState,
    seccSlacState: delta.seccSlacState,
    hardFault: delta.hardFault,
    watchVariables: delta.watchVariables,
  };
}
