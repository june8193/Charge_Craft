import { CYCLES_PER_MS } from './MemoryMap';
import type { CanFdFrame } from './Peripherals';

export const VEHICLE_CAN_ID_VCU_STATUS = 0x110;
export const VEHICLE_CAN_ID_BMS_STATUS = 0x120;
export const VEHICLE_CAN_ID_OBC_STATUS = 0x130;
export const VEHICLE_CAN_ID_EVCC_OBC_CMD = 0x210;
export const VEHICLE_CAN_ID_EVCC_BMS_CMD = 0x220;

export const VEHICLE_CAN_PERIOD_20MS_CYCLES = 20 * CYCLES_PER_MS;
export const VEHICLE_CAN_PERIOD_50MS_CYCLES = 50 * CYCLES_PER_MS;

export const BMS_CURRENT_OFFSET_01A = 4000; // -400.0 A
export const OBC_TEMP_OFFSET_C = 40; // -40 C

export type VcuGearPos = 0 | 1 | 2 | 3; // 0=P, 1=R, 2=N, 3=D
export type BmsDcRelayState = 0 | 1 | 2; // 0=OPEN, 1=CLOSED, 2=WELDED
export type ObcOpState = 0 | 1 | 2 | 3; // 0=OFF, 1=READY, 2=CHARGING, 3=FAULT
export type EvccChargeMode = 0 | 1 | 2; // 0=NONE, 1=AC, 2=DC

export interface VcuStatusSignals {
  gearPos: VcuGearPos;
  chargePermission: boolean;
  vehicleSpeed01Kph: number;
}

export interface BmsStatusSignals {
  packVoltage01V: number;
  packCurrent01A: number;
  targetVoltage01V: number;
  maxChargeCurrent01A: number;
  dcRelayState: BmsDcRelayState;
  bmsFault: boolean;
}

export interface ObcStatusSignals {
  obcState: ObcOpState;
  acPresentCurrent01A: number;
  obcTempC: number;
}

export interface EvccObcCmdSignals {
  obcEnable: boolean;
  maxAcCurrent01A: number;
}

export interface EvccBmsCmdSignals {
  chargeMode: EvccChargeMode;
  dcRelayReq: boolean;
  evseMaxVoltage01V: number;
  evseMaxCurrent01A: number;
  evsePresentV01V: number;
}

export interface VehicleCanBusState {
  vcu: VcuStatusSignals;
  bms: BmsStatusSignals;
  obc: ObcStatusSignals;
  evccObcCmd: EvccObcCmdSignals | null;
  evccBmsCmd: EvccBmsCmdSignals | null;
}

function clampInt(value: number, min: number, max: number): number {
  const rounded = Math.round(value);
  if (rounded < min) return min;
  if (rounded > max) return max;
  return rounded;
}

function writeU16Le(buf: Uint8Array, offset: number, value: number): void {
  const u = clampInt(value, 0, 0xffff);
  buf[offset] = u & 0xff;
  buf[offset + 1] = (u >>> 8) & 0xff;
}

function writeU16Be(buf: Uint8Array, offset: number, value: number): void {
  const u = clampInt(value, 0, 0xffff);
  buf[offset] = (u >>> 8) & 0xff;
  buf[offset + 1] = u & 0xff;
}

function readU16Le(buf: Uint8Array, offset: number): number {
  return ((buf[offset] ?? 0) | ((buf[offset + 1] ?? 0) << 8)) >>> 0;
}

function readU16Be(buf: Uint8Array, offset: number): number {
  return (((buf[offset] ?? 0) << 8) | (buf[offset + 1] ?? 0)) >>> 0;
}

/**
 * Encodes 0x110 VCU_Status (DLC 9 / 12B).
 * Byte[0..2] reserved for E2E Profile 5 header.
 */
export function encodeVcuStatusFrame(signals: VcuStatusSignals): CanFdFrame {
  const data = new Uint8Array(12);
  data[3] = (signals.gearPos & 0x03) | (signals.chargePermission ? 0x04 : 0);
  writeU16Be(data, 4, signals.vehicleSpeed01Kph);
  return {
    id: VEHICLE_CAN_ID_VCU_STATUS,
    dlc: 9,
    fdf: true,
    brs: true,
    data,
  };
}

/**
 * Encodes 0x120 BMS_Status (DLC 10 / 16B).
 * Byte[0..2] reserved for E2E Profile 5 header.
 */
export function encodeBmsStatusFrame(signals: BmsStatusSignals): CanFdFrame {
  const data = new Uint8Array(16);
  writeU16Le(data, 3, signals.packVoltage01V);
  writeU16Le(data, 5, signals.packCurrent01A + BMS_CURRENT_OFFSET_01A);
  writeU16Be(data, 7, signals.targetVoltage01V);
  writeU16Le(data, 9, signals.maxChargeCurrent01A);
  data[11] = (signals.dcRelayState & 0x03) | (signals.bmsFault ? 0x04 : 0);
  return {
    id: VEHICLE_CAN_ID_BMS_STATUS,
    dlc: 10,
    fdf: true,
    brs: true,
    data,
  };
}

/**
 * Encodes 0x130 OBC_Status (DLC 9 / 12B).
 * Byte[0..2] reserved for E2E Profile 5 header.
 */
export function encodeObcStatusFrame(signals: ObcStatusSignals): CanFdFrame {
  const data = new Uint8Array(12);
  data[3] = signals.obcState & 0x03;
  writeU16Le(data, 4, signals.acPresentCurrent01A);
  data[6] = clampInt(signals.obcTempC + OBC_TEMP_OFFSET_C, 0, 0xff);
  return {
    id: VEHICLE_CAN_ID_OBC_STATUS,
    dlc: 9,
    fdf: true,
    brs: true,
    data,
  };
}

/**
 * Decodes 0x210 EVCC_OBC_Cmd (DLC 9 / 12B).
 */
export function decodeEvccObcCmdFrame(frame: CanFdFrame): EvccObcCmdSignals {
  return {
    obcEnable: ((frame.data[3] ?? 0) & 0x01) !== 0,
    maxAcCurrent01A: readU16Le(frame.data, 4),
  };
}

/**
 * Decodes 0x220 EVCC_BMS_Cmd (DLC 9 / 12B).
 */
export function decodeEvccBmsCmdFrame(frame: CanFdFrame): EvccBmsCmdSignals {
  const flags = frame.data[3] ?? 0;
  const rawMode = flags & 0x03;
  const chargeMode: EvccChargeMode = rawMode === 1 || rawMode === 2 ? rawMode : 0;
  return {
    chargeMode,
    dcRelayReq: (flags & 0x04) !== 0,
    evseMaxVoltage01V: readU16Be(frame.data, 4),
    evseMaxCurrent01A: readU16Le(frame.data, 6),
    evsePresentV01V: readU16Le(frame.data, 8),
  };
}

export function createDefaultVehicleCanBusState(): VehicleCanBusState {
  return {
    vcu: {
      gearPos: 0, // P
      chargePermission: true,
      vehicleSpeed01Kph: 0,
    },
    bms: {
      packVoltage01V: 3600, // 360.0 V
      packCurrent01A: 0, // 0.0 A
      targetVoltage01V: 4000, // 400.0 V
      maxChargeCurrent01A: 320, // 32.0 A
      dcRelayState: 0, // OPEN
      bmsFault: false,
    },
    obc: {
      obcState: 1, // READY
      acPresentCurrent01A: 0,
      obcTempC: 25,
    },
    evccObcCmd: null,
    evccBmsCmd: null,
  };
}

/**
 * Deterministic virtual vehicle CAN-FD bus model for VCU, BMS, and OBC nodes.
 * Emits 0x110/0x120 every 20 ms and 0x130 every 50 ms, and decodes EVCC TX commands.
 */
export class VehicleCanBusModel {
  private state: VehicleCanBusState = createDefaultVehicleCanBusState();
  private next20MsCycle = 0;
  private next50MsCycle = 0;

  reset(): void {
    this.state = createDefaultVehicleCanBusState();
    this.next20MsCycle = 0;
    this.next50MsCycle = 0;
  }

  getState(): VehicleCanBusState {
    return {
      vcu: { ...this.state.vcu },
      bms: { ...this.state.bms },
      obc: { ...this.state.obc },
      evccObcCmd: this.state.evccObcCmd ? { ...this.state.evccObcCmd } : null,
      evccBmsCmd: this.state.evccBmsCmd ? { ...this.state.evccBmsCmd } : null,
    };
  }

  setVcuStatus(patch: Partial<VcuStatusSignals>): void {
    this.state.vcu = { ...this.state.vcu, ...patch };
  }

  setBmsStatus(patch: Partial<BmsStatusSignals>): void {
    this.state.bms = { ...this.state.bms, ...patch };
  }

  setObcStatus(patch: Partial<ObcStatusSignals>): void {
    this.state.obc = { ...this.state.obc, ...patch };
  }

  getNextDueCycle(): number {
    return Math.min(this.next20MsCycle, this.next50MsCycle);
  }

  private advanceDueSchedule(nextCycle: number, periodCycles: number, currentCycle: number): number {
    let updated = nextCycle;
    while (updated <= currentCycle) {
      updated += periodCycles;
    }
    return updated;
  }

  collectDueTxFrames(currentCycle: number): CanFdFrame[] {
    const frames: CanFdFrame[] = [];
    if (currentCycle >= this.next20MsCycle) {
      frames.push(encodeVcuStatusFrame(this.state.vcu));
      frames.push(encodeBmsStatusFrame(this.state.bms));
      this.next20MsCycle = this.advanceDueSchedule(
        this.next20MsCycle,
        VEHICLE_CAN_PERIOD_20MS_CYCLES,
        currentCycle,
      );
    }
    if (currentCycle >= this.next50MsCycle) {
      frames.push(encodeObcStatusFrame(this.state.obc));
      this.next50MsCycle = this.advanceDueSchedule(
        this.next50MsCycle,
        VEHICLE_CAN_PERIOD_50MS_CYCLES,
        currentCycle,
      );
    }
    return frames;
  }

  handleEvccTxFrame(frame: CanFdFrame): void {
    const id = frame.id & 0x7ff;
    if (id === VEHICLE_CAN_ID_EVCC_OBC_CMD) {
      this.state.evccObcCmd = decodeEvccObcCmdFrame(frame);
    } else if (id === VEHICLE_CAN_ID_EVCC_BMS_CMD) {
      this.state.evccBmsCmd = decodeEvccBmsCmdFrame(frame);
    }
  }
}
