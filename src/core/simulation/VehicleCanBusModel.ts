import { CYCLES_PER_MS } from './MemoryMap';
import type { CanFdFrame } from './Peripherals';

export const VEHICLE_CAN_ID_VCU_STATUS = 0x110;
export const VEHICLE_CAN_ID_BMS_STATUS = 0x120;
export const VEHICLE_CAN_ID_OBC_STATUS = 0x130;
export const VEHICLE_CAN_ID_EVCC_OBC_CMD = 0x210;
export const VEHICLE_CAN_ID_EVCC_BMS_CMD = 0x220;

export const VEHICLE_CAN_PERIOD_20MS_CYCLES = 20 * CYCLES_PER_MS;
export const VEHICLE_CAN_PERIOD_50MS_CYCLES = 50 * CYCLES_PER_MS;
export const VEHICLE_CAN_E2E_TIMEOUT_CYCLES = 100 * CYCLES_PER_MS;

export const VEHICLE_CAN_DATA_ID_VCU_STATUS = 0x1101;
export const VEHICLE_CAN_DATA_ID_BMS_STATUS = 0x1201;
export const VEHICLE_CAN_DATA_ID_OBC_STATUS = 0x1301;
export const VEHICLE_CAN_DATA_ID_EVCC_OBC_CMD = 0x2101;
export const VEHICLE_CAN_DATA_ID_EVCC_BMS_CMD = 0x2201;

const VEHICLE_CAN_DATA_ID_MAP = new Map<number, number>([
  [VEHICLE_CAN_ID_VCU_STATUS, VEHICLE_CAN_DATA_ID_VCU_STATUS],
  [VEHICLE_CAN_ID_BMS_STATUS, VEHICLE_CAN_DATA_ID_BMS_STATUS],
  [VEHICLE_CAN_ID_OBC_STATUS, VEHICLE_CAN_DATA_ID_OBC_STATUS],
  [VEHICLE_CAN_ID_EVCC_OBC_CMD, VEHICLE_CAN_DATA_ID_EVCC_OBC_CMD],
  [VEHICLE_CAN_ID_EVCC_BMS_CMD, VEHICLE_CAN_DATA_ID_EVCC_BMS_CMD],
]);

export function getVehicleCanDataId(canId: number): number | null {
  return VEHICLE_CAN_DATA_ID_MAP.get(canId & 0x7ff) ?? null;
}

/**
 * Computes AUTOSAR E2E Profile 5 CRC-16/CCITT-FALSE (Poly 0x1021, Init 0xFFFF, XorOut 0x0000).
 * Covers Byte[2..N-1] followed by implicit 16-bit Data ID in Little-Endian (Lo, Hi).
 */
export function computeE2eProfile5Crc16(data: Uint8Array, dataId: number): number {
  let crc = 0xffff;
  const feedByte = (byte: number) => {
    crc ^= (byte & 0xff) << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  };
  for (let i = 2; i < data.length; i++) {
    feedByte(data[i] ?? 0);
  }
  feedByte(dataId & 0xff);
  feedByte((dataId >>> 8) & 0xff);
  return crc & 0xffff;
}

export function stampE2eProfile5Frame(
  frame: CanFdFrame,
  aliveCounter: number,
  dataId: number,
): CanFdFrame {
  const data = new Uint8Array(frame.data);
  if (data.length >= 3) {
    data[2] = aliveCounter & 0xff;
    const crc = computeE2eProfile5Crc16(data, dataId);
    data[0] = crc & 0xff;
    data[1] = (crc >>> 8) & 0xff;
  }
  return { ...frame, data };
}

export interface E2eVerificationResult {
  crcOk: boolean;
  crcExpected: number;
  crcActual: number;
  aliveCounter: number;
  dataId: number;
}

export function corruptOneBitE2eFrame(frame: CanFdFrame): CanFdFrame {
  if (frame.data.length <= 3) {
    return frame;
  }
  const corrupted = new Uint8Array(frame.data);
  corrupted[corrupted.length - 1] = (corrupted[corrupted.length - 1] ?? 0) ^ 0x01;
  return { ...frame, data: corrupted };
}

export function verifyE2eProfile5Frame(frame: CanFdFrame): E2eVerificationResult | null {
  const dataId = getVehicleCanDataId(frame.id);
  if (dataId === null || frame.data.length < 3) {
    return null;
  }
  const crcActual = ((frame.data[0] ?? 0) | ((frame.data[1] ?? 0) << 8)) >>> 0;
  const crcExpected = computeE2eProfile5Crc16(frame.data, dataId);
  return {
    crcOk: crcActual === crcExpected,
    crcExpected,
    crcActual,
    aliveCounter: (frame.data[2] ?? 0) & 0xff,
    dataId,
  };
}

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

export interface VehicleCanE2eFaultConfig {
  corruptCrc?: boolean;
  freezeAc?: boolean;
  skipAcDelta?: number;
  dropFrames?: boolean;
  targetCanId?: number;
}

export interface VehicleCanBusState {
  vcu: VcuStatusSignals;
  bms: BmsStatusSignals;
  obc: ObcStatusSignals;
  evccObcCmd: EvccObcCmdSignals | null;
  evccBmsCmd: EvccBmsCmdSignals | null;
  e2eFaults?: VehicleCanE2eFaultConfig;
  e2eTimedOutIds?: number[];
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
    e2eFaults: {},
    e2eTimedOutIds: [],
  };
}

/**
 * Deterministic virtual vehicle CAN-FD bus model for VCU, BMS, and OBC nodes.
 * Emits 0x110/0x120 every 20 ms and 0x130 every 50 ms with AUTOSAR E2E Profile 5 headers,
 * and decodes EVCC TX commands.
 */
export class VehicleCanBusModel {
  private state: VehicleCanBusState = createDefaultVehicleCanBusState();
  private next20MsCycle = 0;
  private next50MsCycle = 0;
  private e2eFaults: VehicleCanE2eFaultConfig = {};
  private readonly txAliveCounters = new Map<number, number>();
  private readonly rxAliveCounters = new Map<number, number>();
  private readonly lastTxCycleById = new Map<number, number>();
  private lastEvaluatedCycle = 0;
  private enforceEvccRxE2e = false;

  reset(): void {
    this.state = createDefaultVehicleCanBusState();
    this.next20MsCycle = 0;
    this.next50MsCycle = 0;
    this.e2eFaults = {};
    this.txAliveCounters.clear();
    this.rxAliveCounters.clear();
    this.lastTxCycleById.clear();
    this.lastEvaluatedCycle = 0;
    this.enforceEvccRxE2e = false;
  }

  setEnforceEvccRxE2e(enabled: boolean): void {
    this.enforceEvccRxE2e = enabled;
  }

  getState(): VehicleCanBusState {
    return {
      vcu: { ...this.state.vcu },
      bms: { ...this.state.bms },
      obc: { ...this.state.obc },
      evccObcCmd: this.state.evccObcCmd ? { ...this.state.evccObcCmd } : null,
      evccBmsCmd: this.state.evccBmsCmd ? { ...this.state.evccBmsCmd } : null,
      e2eFaults: { ...this.e2eFaults },
      e2eTimedOutIds: this.getTimedOutIds(this.lastEvaluatedCycle),
    };
  }

  setE2eFaults(config: VehicleCanE2eFaultConfig): void {
    this.e2eFaults = { ...config };
  }

  patchE2eFaults(patch: Partial<VehicleCanE2eFaultConfig>): void {
    this.e2eFaults = { ...this.e2eFaults, ...patch };
  }

  getE2eFaults(): VehicleCanE2eFaultConfig {
    return { ...this.e2eFaults };
  }

  getTimedOutIds(currentCycle: number): number[] {
    const timedOut: number[] = [];
    for (const canId of [
      VEHICLE_CAN_ID_VCU_STATUS,
      VEHICLE_CAN_ID_BMS_STATUS,
      VEHICLE_CAN_ID_OBC_STATUS,
    ]) {
      const last = this.lastTxCycleById.get(canId);
      if (last !== undefined && currentCycle - last > VEHICLE_CAN_E2E_TIMEOUT_CYCLES) {
        timedOut.push(canId);
      }
    }
    return timedOut;
  }

  private faultAppliesTo(canId: number): boolean {
    return (
      this.e2eFaults.targetCanId === undefined ||
      (this.e2eFaults.targetCanId & 0x7ff) === (canId & 0x7ff)
    );
  }

  private prepareTxFrame(baseFrame: CanFdFrame, currentCycle: number): CanFdFrame | null {
    const canId = baseFrame.id & 0x7ff;
    const applies = this.faultAppliesTo(canId);
    if (applies && this.e2eFaults.dropFrames) {
      return null;
    }

    const prevAc = this.txAliveCounters.get(canId);
    let nextAc: number;
    if (prevAc === undefined) {
      nextAc = 0;
    } else if (applies && this.e2eFaults.freezeAc) {
      nextAc = prevAc;
    } else {
      const skip = applies && this.e2eFaults.skipAcDelta ? this.e2eFaults.skipAcDelta : 0;
      nextAc = (prevAc + 1 + skip) & 0xff;
    }
    this.txAliveCounters.set(canId, nextAc);
    this.lastTxCycleById.set(canId, currentCycle);

    const dataId = getVehicleCanDataId(canId);
    let framed = dataId !== null ? stampE2eProfile5Frame(baseFrame, nextAc, dataId) : baseFrame;
    if (applies && this.e2eFaults.corruptCrc) {
      framed = corruptOneBitE2eFrame(framed);
    }
    return framed;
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
    this.lastEvaluatedCycle = currentCycle;
    const frames: CanFdFrame[] = [];
    if (currentCycle >= this.next20MsCycle) {
      const vcu = this.prepareTxFrame(encodeVcuStatusFrame(this.state.vcu), currentCycle);
      if (vcu) frames.push(vcu);
      const bms = this.prepareTxFrame(encodeBmsStatusFrame(this.state.bms), currentCycle);
      if (bms) frames.push(bms);
      this.next20MsCycle = this.advanceDueSchedule(
        this.next20MsCycle,
        VEHICLE_CAN_PERIOD_20MS_CYCLES,
        currentCycle,
      );
    }
    if (currentCycle >= this.next50MsCycle) {
      const obc = this.prepareTxFrame(encodeObcStatusFrame(this.state.obc), currentCycle);
      if (obc) frames.push(obc);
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
    if (this.enforceEvccRxE2e) {
      const verified = verifyE2eProfile5Frame(frame);
      if (!verified || !verified.crcOk) {
        return;
      }
      const prevAc = this.rxAliveCounters.get(id);
      if (prevAc !== undefined && ((verified.aliveCounter - prevAc) & 0xff) !== 1) {
        return;
      }
      this.rxAliveCounters.set(id, verified.aliveCounter);
    }
    if (id === VEHICLE_CAN_ID_EVCC_OBC_CMD) {
      this.state.evccObcCmd = decodeEvccObcCmdFrame(frame);
    } else if (id === VEHICLE_CAN_ID_EVCC_BMS_CMD) {
      this.state.evccBmsCmd = decodeEvccBmsCmdFrame(frame);
    }
  }
}
