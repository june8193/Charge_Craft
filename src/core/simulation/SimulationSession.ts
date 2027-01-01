import {
  resolveAddressToLocation,
  resolveLocationToAddresses,
  type ElfSymbol,
  type LineTableEntry,
  type ParsedElf,
  type SourceLocation,
} from '../build/ElfParser';
import {
  CYCLES_PER_MS,
  DEFAULT_CP_VOLTAGE_MV,
  DEFAULT_PP_VOLTAGE_MV,
  FLASH_BASE,
  FLASH_END,
  SRAM_BASE,
  SRAM_END,
} from './MemoryMap';
import {
  OscilloscopeDecimator,
  packPinMask,
  SCOPE_CH_AUX,
  SCOPE_CH_COIL,
  SCOPE_CH_FAULT,
  SCOPE_CH_STATUS,
  SCOPE_CH_UART_TX,
  SNAPSHOT_REASON_ADC_EOC,
  SNAPSHOT_REASON_AUX,
  SNAPSHOT_REASON_BREAKPOINT,
  SNAPSHOT_REASON_FAULT,
  SNAPSHOT_REASON_GPIO,
  SNAPSHOT_REASON_HALTED,
  SNAPSHOT_REASON_STEP,
  SNAPSHOT_REASON_UART_TX,
  SnapshotRingBuffer,
  type SnapshotReason,
  type SnapshotRecordInput,
  type SnapshotRingSummary,
} from './OscilloscopeTrace';
import {
  getEvCpVoltageMv,
  getPpCableVoltageMv,
  type EvCpState,
  type PpCableState,
} from './EvseTestbedModel';
import {
  canDlcToBytes,
  PeripheralBus,
  type CanFdFrame,
  type Plc0Frame,
} from './Peripherals';
import {
  computeE2eDeltaAc,
  isE2eTimedOut,
  VEHICLE_CAN_ID_EVCC_BMS_CMD,
  VehicleCanBusModel,
  verifyE2eProfile5Frame,
  type BmsStatusSignals,
  type ObcStatusSignals,
  type VehicleCanBusState,
  type VehicleCanE2eFaultConfig,
  type VcuStatusSignals,
} from './VehicleCanBusModel';
import {
  SeccSlacModel,
  type SeccSlacFaultConfig,
  type SeccSlacState,
} from './SeccSlacModel';
import {
  SECC_PRIMARY_IPV6_WORDS,
  SECC_PRIMARY_TCP_PORT,
  SeccSdpModel,
  type SeccSdpFaultConfig,
  type SeccSdpState,
} from './SeccSdpModel';
import {
  SeccV2gModel,
  decodeV2gtpSummary,
  type SeccV2gFaultConfig,
  type SeccV2gState,
} from './SeccV2gModel';
import {
  resolveStageTestbedPreset,
  type StageProgressMap,
  type TestbedStimulusPatch,
} from './TestbedStimulus';
import { Rv32imCore, type HardFaultKind } from './Rv32imCore';

export type SimulationStatus = 'idle' | 'running' | 'paused' | 'halted' | 'fault';

export type StopReason = 'none' | 'breakpoint' | 'step' | 'halted' | 'fault';

export interface SourceBreakpoint {
  file: string;
  line: number;
}

export interface HardFaultInfo {
  kind: HardFaultKind;
  pc: number;
  faultAddress: number;
  reason: string;
  file: string | null;
  line: number | null;
  column: number | null;
}

export type WatchVariableFormat = 'uint' | 'int' | 'hex' | 'float' | 'double';

export interface WatchVariableEntry {
  name: string;
  address: number;
  size: number;
  rawBytes: number[];
  isScalar: boolean;
}

export interface CanFrameE2eInfo {
  crcOk: boolean;
  crcExpected: number;
  crcActual: number;
  aliveCounter: number;
  deltaAc: number | null;
  timedOut?: boolean;
}

export interface CanFrameLogEntry {
  seq: number;
  cycle: number;
  timestampMs: number;
  direction: 'RX' | 'TX';
  id: number;
  dlc: number;
  byteLength: number;
  fdf: boolean;
  brs: boolean;
  payloadHex: string;
  dataBytes: number[];
  e2e?: CanFrameE2eInfo;
}

export interface PlcFrameLogEntry {
  seq: number;
  cycle: number;
  timestampMs: number;
  direction: 'RX' | 'TX';
  length: number;
  etherType: number;
  payloadHex: string;
  dataBytes: number[];
  transport?: 'L2' | 'TCP';
  summary?: string;
}

function formatIeee754Value(val: number, precisionDigits?: number): string {
  if (Number.isNaN(val)) return 'NaN';
  if (!Number.isFinite(val)) return val > 0 ? 'Inf' : '-Inf';
  if (Object.is(val, -0)) return '-0.0';
  if (val === 0) return '0.0';
  if (precisionDigits !== undefined) {
    return Number(val.toPrecision(precisionDigits)).toString();
  }
  return String(val);
}

function toLittleEndianDataView(bytes: readonly number[], size: number): DataView {
  const buf = new ArrayBuffer(size);
  const view = new Uint8Array(buf);
  for (let i = 0; i < size; i++) {
    view[i] = (bytes[i] ?? 0) & 0xff;
  }
  return new DataView(buf);
}

export function formatWatchValue(
  entry: WatchVariableEntry,
  format: WatchVariableFormat,
): string {
  const bytes = entry.rawBytes;
  if (
    !entry.isScalar ||
    (entry.size !== 1 && entry.size !== 2 && entry.size !== 4 && entry.size !== 8)
  ) {
    return bytes.map((b) => (b & 0xff).toString(16).padStart(2, '0')).join(' ');
  }

  if (entry.size === 4 && format === 'float') {
    const val = toLittleEndianDataView(bytes, 4).getFloat32(0, true);
    return formatIeee754Value(val, 7);
  }

  if (entry.size === 8) {
    const dv = toLittleEndianDataView(bytes, 8);
    if (format === 'double') {
      return formatIeee754Value(dv.getFloat64(0, true));
    }
    if (format === 'uint') {
      return dv.getBigUint64(0, true).toString();
    }
    if (format === 'int') {
      return dv.getBigInt64(0, true).toString();
    }
    return `0x${dv.getBigUint64(0, true).toString(16).padStart(16, '0')}`;
  }

  let u = 0;
  for (let i = 0; i < entry.size; i++) {
    u |= ((bytes[i] ?? 0) & 0xff) << (i * 8);
  }
  u = u >>> 0;

  if (format === 'uint') {
    return String(u);
  }
  if (format === 'int') {
    const shift = 32 - entry.size * 8;
    const signed = (u << shift) >> shift;
    return String(signed);
  }
  return `0x${u.toString(16).padStart(entry.size * 2, '0')}`;
}

export interface SimulationSnapshot {
  status: SimulationStatus;
  cycleCount: number;
  elapsedMs: number;
  pc: number;
  location: SourceLocation | null;
  sysRstSr: number;
  sysCycleLo: number;
  sysCycleHi: number;
  gpioDir: number;
  gpioOut: number;
  gpioIn: number;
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
  plc0TcpPeerIp?: readonly number[];
  plc0TcpPeerPort?: number;
  cpVoltageMv: number;
  evCpVoltageMv?: number;
  ppVoltageMv: number;
  currentMa?: number;
  tempC?: number;
  contactorCoilOn: boolean;
  contactorClosed?: boolean;
  statusLedOn: boolean;
  faultLedOn: boolean;
  auxInputOn: boolean;
  diodeShort: boolean;
  cpGlitchActive: boolean;
  rcdTripped?: boolean;
  relayWelded?: boolean;
  evccInletMode?: boolean;
  evseCpPwmDutyPermille?: number | null;
  s2SwitchOn?: boolean;
  inletLockCmdOn?: boolean;
  inletLocked?: boolean;
  inletLockStalled?: boolean;
  vehicleCanState?: VehicleCanBusState;
  seccSlacState?: SeccSlacState;
  seccSdpState?: SeccSdpState;
  seccV2gState?: SeccV2gState;
  hardFault: HardFaultInfo | null;
  watchVariables: WatchVariableEntry[];
}

export interface VerifyReportRegisters {
  status: number;
  scenarioId: number;
  expected: number;
  actual: number;
}

export interface StepResult {
  status: SimulationStatus;
  cyclesExecuted: number;
  hardFault: HardFaultInfo | null;
  stopReason?: StopReason;
}

function formatFaultReason(kind: HardFaultKind, faultAddress: number): string {
  const hexAddr = `0x${(faultAddress >>> 0).toString(16).padStart(8, '0')}`;
  switch (kind) {
    case 'unmapped_access':
      return `HardFault: 미매핑 또는 NULL 영역(${hexAddr}) 접근`;
    case 'unaligned_access':
      return `HardFault: 정렬되지 않은 SRAM/Flash 메모리(${hexAddr}) 접근`;
    case 'flash_write':
      return `HardFault: 읽기 전용 Flash 영역(${hexAddr}) 쓰기 금지 위반`;
    case 'sram_exec':
      return `HardFault: 실행 불가(NX) SRAM 영역(${hexAddr}) 명령어 페치`;
    case 'unmapped_fetch':
      return `HardFault: 유효하지 않은 명령어 주소(${hexAddr}) 페치`;
    case 'misaligned_fetch':
      return `HardFault: 정렬되지 않은 명령어 주소(${hexAddr}) 페치`;
    case 'mmio_unmapped':
      return `HardFault: 미할당 MMIO 오프셋(${hexAddr}) 접근`;
    case 'mmio_unaligned':
      return `HardFault: 32비트 워드 정렬되지 않은 MMIO(${hexAddr}) 접근`;
    case 'illegal_instruction':
      return `HardFault: 잘못된 RISC-V 명령어(PC=${hexAddr})`;
  }
}

const STT_OBJECT = 1;
const MAX_WATCH_DUMP_BYTES = 64;

export class SimulationSession {
  private readonly peripherals = new PeripheralBus();
  private readonly core = new Rv32imCore(this.peripherals);
  private readonly decimator = new OscilloscopeDecimator();
  private readonly snapshotRing = new SnapshotRingBuffer();
  private loadedElf: ParsedElf | null = null;
  private lineTable: readonly LineTableEntry[] = [];
  private watchSymbols: ElfSymbol[] = [];
  private status: SimulationStatus = 'idle';
  private sourceBreakpoints: SourceBreakpoint[] = [];
  private breakpointAddresses = new Set<number>();
  private frameInitialMask = 0;
  private lastObservedMask = 0;
  private frameInitialCpMv = DEFAULT_CP_VOLTAGE_MV;
  private frameInitialPpMv = DEFAULT_PP_VOLTAGE_MV;
  private cpuHung = false;
  private uartTxBytes: number[] = [];
  private uartTxPendingCursor = 0;
  private canFrameLog: CanFrameLogEntry[] = [];
  private canFramePendingCursor = 0;
  private canFrameSeq = 1;
  private plcFrameLog: PlcFrameLogEntry[] = [];
  private plcFramePendingCursor = 0;
  private plcFrameSeq = 1;
  private readonly lastCanE2eState = new Map<number, { ac: number; cycle: number }>();
  private readonly vehicleCanBus = new VehicleCanBusModel();
  private vehicleCanBusEnabled = false;
  private readonly seccSlac = new SeccSlacModel();
  private seccSlacEnabled = false;
  private readonly seccSdp = new SeccSdpModel();
  private seccSdpEnabled = false;
  private readonly seccV2g = new SeccV2gModel();
  private seccV2gEnabled = false;
  private lastS2SwitchOn = false;
  private lastInletLockCmdOn = false;
  private readonly ringRecordInput: SnapshotRecordInput = {
    cycleCount: 0,
    pc: 0,
    sysRstSr: 0,
    sysCycleLo: 0,
    sysCycleHi: 0,
    gpioDir: 0,
    gpioOut: 0,
    gpioIn: 0,
    uart0Sr: 1,
    adc0Cr: 0,
    adc0Sr: 0,
    adc0Dr: 0,
    irqCtrlIer: 0,
    irqCtrlIpr: 0,
    irqCtrlPrio0: 0,
    irqCtrlGie: 0,
    tim0Cr: 0,
    tim0Psc: 0,
    tim0Arr: 1000,
    tim0Ccr: 500,
    tim0Sr: 0,
    tim0Ier: 0,
    tim0Cnt: 0,
    cpVoltageMv: DEFAULT_CP_VOLTAGE_MV,
    ppVoltageMv: DEFAULT_PP_VOLTAGE_MV,
    pinMask: 0,
    reason: SNAPSHOT_REASON_GPIO,
  };

  constructor() {
    this.peripherals.setOnGpioWrite(() => {
      const pins = this.peripherals.getTestbedPins();
      const s2On = Boolean(pins.s2SwitchOn);
      const lockCmdOn = Boolean(pins.inletLockCmdOn);
      if (this.seccV2gEnabled) {
        if (this.lastS2SwitchOn && !s2On) {
          this.seccV2g.evaluatePowerTeardown();
        }
        if (this.lastInletLockCmdOn && !lockCmdOn) {
          this.seccV2g.evaluateInletUnlock();
        }
      }
      this.lastS2SwitchOn = s2On;
      this.lastInletLockCmdOn = lockCmdOn;
      this.handleSignalChange(SNAPSHOT_REASON_GPIO);
    });
    this.peripherals.setOnCpVoltageChange((cycle, cpMv, ppMv) => {
      this.decimator.recordAnalogChange(cycle, cpMv, ppMv);
    });
    this.peripherals.setOnUartTx((byte, cycle) => {
      this.handleUartTx(byte, cycle);
    });
    this.peripherals.setOnAdc0Eoc((cycle) => {
      this.recordRingSnapshot(cycle, this.readCurrentPinMask(), SNAPSHOT_REASON_ADC_EOC);
    });
    this.peripherals.setOnWatchdogTimeout(() => {
      this.handleWatchdogReset();
    });
    this.peripherals.setOnContactorStateChange(() => {
      this.handleSignalChange(SNAPSHOT_REASON_AUX);
    });
    this.peripherals.setOnCanTxFrame((frame, cycle) => {
      this.recordCanFrame('TX', frame, cycle);
      if (this.vehicleCanBusEnabled) {
        const wasRelayOpen = this.vehicleCanBus.getState().bms.dcRelayState === 0;
        this.vehicleCanBus.handleEvccTxFrame(frame);
        if (this.seccV2gEnabled && (frame.id & 0x7ff) === VEHICLE_CAN_ID_EVCC_BMS_CMD) {
          const canState = this.vehicleCanBus.getState();
          if (wasRelayOpen && canState.evccBmsCmd?.dcRelayReq) {
            this.seccV2g.evaluateDcRelayClose(canState.bms.packVoltage01V / 10);
          }
          if (!wasRelayOpen && canState.evccBmsCmd && !canState.evccBmsCmd.dcRelayReq) {
            this.seccV2g.evaluatePowerTeardown();
          }
        }
      }
    });
    this.peripherals.setOnCanRxFrame((frame, cycle) => {
      this.recordCanFrame('RX', frame, cycle);
    });
    this.peripherals.setOnPlcTxFrame((frame, cycle) => {
      this.recordPlcFrame('TX', frame, cycle);
      if (this.seccSlacEnabled) {
        const out = this.seccSlac.handleEvccTxFrame(frame, cycle);
        for (const rx of out.rxFrames) {
          this.peripherals.injectPlcRxFrame(rx);
        }
        this.peripherals.setPlcLinkUp(out.linkUp);
      }
      if (this.seccSdpEnabled) {
        const sdpOut = this.seccSdp.handleEvccTxFrame(frame);
        for (const rx of sdpOut) {
          this.peripherals.injectPlcRxFrame(rx);
        }
      }
    });
    this.peripherals.setOnPlcRxFrame((frame, cycle) => {
      this.recordPlcFrame('RX', frame, cycle);
    });
    this.peripherals.setOnPlcTcpConnect((ip, port, cycle) => {
      if (this.seccV2gEnabled) {
        const ipMatches = SECC_PRIMARY_IPV6_WORDS.every((word, idx) => (ip[idx] ?? 0) === (word >>> 0));
        if (!ipMatches || port !== SECC_PRIMARY_TCP_PORT) {
          return false;
        }
        this.seccV2g.onTcpConnect(cycle);
      }
      return true;
    });
    this.peripherals.setOnPlcTcpTxPayload((payload, cycle) => {
      this.recordPlcTcpPayload('TX', payload, cycle);
      if (this.seccV2gEnabled) {
        const resPayloads = this.seccV2g.handleEvccTcpPayload(payload, cycle);
        for (const rx of resPayloads) {
          this.deliverV2gTcpRx(rx, cycle);
        }
      }
    });
    this.peripherals.setOnPlcTcpClose((cycle) => {
      if (this.seccV2gEnabled) {
        this.seccV2g.onTcpClose(cycle);
      }
    });
  }

  private deliverV2gTcpRx(payload: Uint8Array, cycle: number): void {
    if (this.peripherals.injectPlcTcpRxPayload(payload)) {
      this.recordPlcTcpPayload('RX', payload, cycle);
    }
  }

  private summarizePlcL2Frame(etherType: number, bytes: readonly number[]): string | undefined {
    if (etherType === 0x88e1 && bytes.length >= 17) {
      const mmtype = ((bytes[15]! & 0xff) | ((bytes[16]! & 0xff) << 8)) >>> 0;
      const names: Record<number, string> = {
        0x6064: 'SLAC CM_SLAC_PARM.REQ',
        0x6065: 'SLAC CM_SLAC_PARM.CNF',
        0x606a: 'SLAC CM_START_ATTEN_CHAR.IND',
        0x606e: 'SLAC CM_ATTEN_CHAR.IND',
        0x606f: 'SLAC CM_ATTEN_CHAR.RSP',
        0x6076: 'SLAC CM_MNBC_SOUND.IND',
        0x607c: 'SLAC CM_SLAC_MATCH.REQ',
        0x607d: 'SLAC CM_SLAC_MATCH.CNF',
      };
      return names[mmtype] ?? `MME (0x${mmtype.toString(16).toUpperCase().padStart(4, '0')})`;
    }
    if (etherType === 0x86dd && bytes.length >= 62) {
      const nextHdr = bytes[20]!;
      if (nextHdr === 17) {
        const v2gtpSummary = decodeV2gtpSummary(bytes.slice(62));
        if (v2gtpSummary) return v2gtpSummary;
      }
    }
    return undefined;
  }

  private appendPlcLogEntry(
    direction: 'RX' | 'TX',
    bytes: number[],
    etherType: number,
    cycle: number,
    transport: 'L2' | 'TCP',
    summary?: string,
  ): void {
    const payloadHex = bytes.map((b) => (b & 0xff).toString(16).padStart(2, '0').toUpperCase()).join(' ');
    this.plcFrameLog.push({
      seq: this.plcFrameSeq++,
      cycle,
      timestampMs: cycle / CYCLES_PER_MS,
      direction,
      length: bytes.length,
      etherType,
      payloadHex,
      dataBytes: bytes,
      transport,
      ...(summary ? { summary } : {}),
    });
    if (this.plcFrameLog.length > 512) {
      this.plcFrameLog.shift();
      this.plcFramePendingCursor = Math.max(0, this.plcFramePendingCursor - 1);
    }
  }

  private recordPlcTcpPayload(direction: 'RX' | 'TX', payload: Uint8Array, cycle: number): void {
    const bytes = Array.from(payload);
    const summary = decodeV2gtpSummary(bytes) ?? 'TCP V2G';
    this.appendPlcLogEntry(direction, bytes, 0x8001, cycle, 'TCP', summary);
  }

  private recordPlcFrame(direction: 'RX' | 'TX', frame: Plc0Frame, cycle: number): void {
    const bytes = Array.from(frame.data);
    const etherType = bytes.length >= 14 ? ((bytes[12]! << 8) | bytes[13]!) >>> 0 : 0;
    const summary = this.summarizePlcL2Frame(etherType, bytes);
    this.appendPlcLogEntry(direction, bytes, etherType, cycle, 'L2', summary);
  }

  private recordCanFrame(direction: 'RX' | 'TX', frame: CanFdFrame, cycle: number): void {
    const byteLength = canDlcToBytes(frame.dlc, frame.fdf);
    const bytes = Array.from(frame.data.subarray(0, byteLength));
    const payloadHex = bytes.map((b) => (b & 0xff).toString(16).padStart(2, '0').toUpperCase()).join(' ');
    const canId = frame.id & 0x7ff;
    const verified = verifyE2eProfile5Frame({
      ...frame,
      data: frame.data.subarray(0, byteLength),
    });
    let e2e: CanFrameE2eInfo | undefined;
    if (verified) {
      const key = (canId & 0x7ff) | (direction === 'TX' ? 0x800 : 0);
      const prev = this.lastCanE2eState.get(key);
      const deltaAc = prev ? computeE2eDeltaAc(verified.aliveCounter, prev.ac) : null;
      const timedOut = prev ? isE2eTimedOut(cycle, prev.cycle) : false;
      if (verified.crcOk) {
        this.lastCanE2eState.set(key, { ac: verified.aliveCounter, cycle });
      }
      e2e = {
        crcOk: verified.crcOk,
        crcExpected: verified.crcExpected,
        crcActual: verified.crcActual,
        aliveCounter: verified.aliveCounter,
        deltaAc,
        timedOut,
      };
    }
    this.canFrameLog.push({
      seq: this.canFrameSeq++,
      cycle,
      timestampMs: cycle / CYCLES_PER_MS,
      direction,
      id: canId,
      dlc: frame.dlc & 0x0f,
      byteLength,
      fdf: frame.fdf,
      brs: frame.brs,
      payloadHex,
      dataBytes: bytes,
      e2e,
    });
    if (this.canFrameLog.length > 512) {
      this.canFrameLog.shift();
      this.canFramePendingCursor = Math.max(0, this.canFramePendingCursor - 1);
    }
  }

  private handleWatchdogReset(): void {
    this.cpuHung = false;
    const cycle = this.core.cycleCount;
    this.peripherals.watchdogReset(cycle);
    this.core.hardwareReset(this.loadedElf ? this.loadedElf.entryPoint : FLASH_BASE);
    this.handleSignalChange(SNAPSHOT_REASON_GPIO);
  }

  loadElf(elf: ParsedElf): void {
    this.loadedElf = elf;
    this.lineTable = elf.lineTable;
    this.watchSymbols = this.extractWatchSymbols(elf.symbols);
    this.core.clearMemory();

    for (const seg of elf.segments) {
      this.core.loadSegment(seg.paddr, seg.data);
    }

    this.resolveBreakpoints();
    this.reset();
  }

  setBreakpoints(breakpoints: readonly SourceBreakpoint[]): void {
    this.sourceBreakpoints = breakpoints.map((bp) => ({ file: bp.file, line: bp.line }));
    this.resolveBreakpoints();
  }

  getBreakpoints(): readonly SourceBreakpoint[] {
    return this.sourceBreakpoints;
  }

  private resolveBreakpoints(): void {
    this.breakpointAddresses.clear();
    for (const bp of this.sourceBreakpoints) {
      const addrs = resolveLocationToAddresses(this.lineTable, bp.file, bp.line);
      for (const addr of addrs) {
        this.breakpointAddresses.add(addr >>> 0);
      }
    }
  }

  reset(): void {
    this.cpuHung = false;
    this.peripherals.reset();
    this.snapshotRing.clear();
    this.uartTxBytes = [];
    this.uartTxPendingCursor = 0;
    this.canFrameLog = [];
    this.canFramePendingCursor = 0;
    this.canFrameSeq = 1;
    this.plcFrameLog = [];
    this.plcFramePendingCursor = 0;
    this.plcFrameSeq = 1;
    this.lastCanE2eState.clear();
    this.vehicleCanBus.reset();
    this.seccSlac.reset();
    this.seccSdp.reset();
    this.resetSeccV2gState();
    if (this.seccSlacEnabled) {
      this.peripherals.setPlcLinkUp(false);
    }
    if (!this.loadedElf) {
      this.core.reset(FLASH_BASE);
      this.status = 'idle';
    } else {
      this.core.reset(this.loadedElf.entryPoint);
      this.status = 'paused';
    }
    this.lastObservedMask = this.readCurrentPinMask();
    this.frameInitialMask = this.lastObservedMask;
    this.frameInitialCpMv = this.peripherals.getCpVoltageMv();
    this.frameInitialPpMv = this.peripherals.getPpVoltageMv();
    this.decimator.reset(
      this.lastObservedMask,
      this.core.cycleCount,
      this.frameInitialCpMv,
      this.frameInitialPpMv,
    );
  }

  setAuxInput(on: boolean): void {
    this.peripherals.setAuxInput(on);
    this.handleSignalChange(SNAPSHOT_REASON_AUX);
  }

  /**
   * Applies a unified physical/fault/protocol Testbed stimulus patch in
   * deterministic dependency order (mode/enable flags before dependent values and faults).
   */
  applyTestbedStimulus(patch: TestbedStimulusPatch): void {
    // 1. Mode & protocol enable flags first so subsequent updates see target modes
    //    and model resets do not wipe faults/patches in the same patch.
    if (patch.evccInletMode !== undefined) {
      this.setEvccInletMode(patch.evccInletMode);
    }
    if (patch.vehicleCanBusEnabled !== undefined) {
      this.setVehicleCanBusEnabled(patch.vehicleCanBusEnabled);
    }
    if (patch.seccSlacEnabled !== undefined) {
      this.setSeccSlacEnabled(patch.seccSlacEnabled);
    }
    if (patch.seccSdpEnabled !== undefined) {
      this.setSeccSdpEnabled(patch.seccSdpEnabled);
    }
    if (patch.seccV2gEnabled !== undefined) {
      this.setSeccV2gEnabled(patch.seccV2gEnabled);
    }

    // 2. Physical electrical/mechanical stimuli and fault toggles.
    if (patch.evState !== undefined) {
      this.setEvState(patch.evState);
    } else if (patch.cpMv !== undefined) {
      this.setCpVoltageMv(patch.cpMv);
    }
    if (patch.ppState !== undefined) {
      this.setPpCableState(patch.ppState);
    } else if (patch.ppMv !== undefined) {
      this.setPpVoltageMv(patch.ppMv);
    }
    if (patch.auxOn !== undefined) {
      this.setAuxInput(patch.auxOn);
    }
    if (patch.diodeShort !== undefined) {
      this.setDiodeShort(patch.diodeShort);
    }
    if (patch.rcdTrip !== undefined) {
      this.setRcdTrip(patch.rcdTrip);
    }
    if (patch.relayWelded !== undefined) {
      this.setRelayWelded(patch.relayWelded);
    }
    if (patch.evseCpDutyPermille !== undefined) {
      this.setEvseCpPwmDutyPermille(patch.evseCpDutyPermille);
    }
    if (patch.inletLockStall !== undefined) {
      this.setInletLockStall(patch.inletLockStall);
    }
    if (patch.currentMa !== undefined) {
      this.setCurrentMa(patch.currentMa);
    }
    if (patch.tempC !== undefined) {
      this.setTempC(patch.tempC);
    }
    if (patch.glitch !== undefined) {
      this.injectCpGlitch(patch.glitch.mv, patch.glitch.durationCycles);
    }
    if (patch.canBusOff !== undefined) {
      this.setCanBusOff(patch.canBusOff);
    }

    // 3. Protocol peer status patches & fault configurations.
    if (patch.bmsStatusPatch !== undefined) {
      this.setVehicleBmsStatus(patch.bmsStatusPatch);
    }
    if (patch.vcuStatusPatch !== undefined) {
      this.setVehicleVcuStatus(patch.vcuStatusPatch);
    }
    if (patch.vehicleCanE2eFaults !== undefined) {
      this.setVehicleCanE2eFaults(patch.vehicleCanE2eFaults);
    }
    if (patch.seccSlacFaults !== undefined) {
      this.setSeccSlacFaults(patch.seccSlacFaults);
    }
    if (patch.seccSdpFaults !== undefined) {
      this.setSeccSdpFaults(patch.seccSdpFaults);
    }
    if (patch.seccV2gFaults !== undefined) {
      this.setSeccV2gFaults(patch.seccV2gFaults);
    }
  }

  /**
   * Resolves and applies the curriculum stage's initial Testbed preset.
   */
  applyStagePreset(stageId: string, stageProgress?: StageProgressMap): void {
    this.applyTestbedStimulus(resolveStageTestbedPreset(stageId, stageProgress));
  }

  setCpVoltageMv(mv: number): void {
    this.peripherals.setCpVoltageMv(mv);
    if (this.seccSlacEnabled && mv >= 10_500) {
      this.seccSlac.handleUnplug();
      this.peripherals.setPlcLinkUp(false);
    }
    this.recordAnalogPresetChange();
  }

  setPpVoltageMv(mv: number): void {
    this.peripherals.setPpVoltageMv(mv);
    this.recordAnalogPresetChange();
  }

  setEvState(state: EvCpState): void {
    this.setCpVoltageMv(getEvCpVoltageMv(state));
  }

  setPpCableState(state: PpCableState): void {
    this.setPpVoltageMv(getPpCableVoltageMv(state));
  }

  setDiodeShort(shorted: boolean): void {
    this.peripherals.setDiodeShort(shorted);
    this.recordAnalogPresetChange();
  }

  isDiodeShort(): boolean {
    return this.peripherals.isDiodeShort();
  }

  injectCpGlitch(glitchMv: number, durationCycles: number, startCycle?: number): void {
    this.peripherals.injectCpGlitch(glitchMv, durationCycles, startCycle);
    this.recordAnalogPresetChange();
  }

  isCpGlitchActive(): boolean {
    return this.peripherals.isCpGlitchActive();
  }

  setRcdTrip(tripped: boolean): void {
    this.peripherals.setRcdTrip(tripped);
    this.recordAnalogPresetChange();
  }

  injectCanRxFrame(frame: CanFdFrame): boolean {
    return this.peripherals.injectCanRxFrame(frame);
  }

  setCanBusOff(busOff: boolean, errCnt?: number): void {
    this.peripherals.setCanBusOff(busOff, errCnt);
  }

  setStrictAlignment(enabled: boolean): void {
    this.core.setStrictAlignment(enabled);
  }

  setVehicleCanBusEnabled(enabled: boolean): void {
    this.vehicleCanBusEnabled = enabled;
    if (enabled) {
      this.vehicleCanBus.reset();
    }
  }

  isVehicleCanBusEnabled(): boolean {
    return this.vehicleCanBusEnabled;
  }

  setVehicleVcuStatus(patch: Partial<VcuStatusSignals>): void {
    this.vehicleCanBus.setVcuStatus(patch);
  }

  setVehicleBmsStatus(patch: Partial<BmsStatusSignals>): void {
    this.vehicleCanBus.setBmsStatus(patch);
  }

  setVehicleObcStatus(patch: Partial<ObcStatusSignals>): void {
    this.vehicleCanBus.setObcStatus(patch);
  }

  setVehicleCanE2eFaults(patch: Partial<VehicleCanE2eFaultConfig>): void {
    this.vehicleCanBus.patchE2eFaults(patch);
  }

  getVehicleCanState(): VehicleCanBusState {
    return this.vehicleCanBus.getState();
  }

  getCanFrameLog(): readonly CanFrameLogEntry[] {
    return this.canFrameLog;
  }

  clearCanFrameLog(): void {
    this.canFrameLog = [];
    this.canFramePendingCursor = 0;
  }

  drainCanFrameLog(): CanFrameLogEntry[] {
    if (this.canFramePendingCursor >= this.canFrameLog.length) {
      return [];
    }
    const drained = this.canFrameLog.slice(this.canFramePendingCursor);
    this.canFramePendingCursor = this.canFrameLog.length;
    return drained;
  }

  injectPlcRxFrame(frame: Plc0Frame): boolean {
    return this.peripherals.injectPlcRxFrame(frame);
  }

  setPlcLinkUp(up: boolean): void {
    this.peripherals.setPlcLinkUp(up);
  }

  setSeccSlacEnabled(enabled: boolean): void {
    this.seccSlacEnabled = enabled;
    this.seccSlac.reset();
    this.seccSdp.reset();
    this.resetSeccV2gState();
    this.peripherals.setPlcLinkUp(!enabled);
  }

  isSeccSlacEnabled(): boolean {
    return this.seccSlacEnabled;
  }

  setSeccSlacFaults(patch: Partial<SeccSlacFaultConfig>): void {
    this.seccSlac.patchFaults(patch);
  }

  getSeccSlacState(): SeccSlacState {
    return this.seccSlac.getState();
  }

  setSeccSdpEnabled(enabled: boolean): void {
    this.seccSdpEnabled = enabled;
    this.seccSdp.reset();
    this.resetSeccV2gState();
  }

  setSeccSdpFaults(patch: Partial<SeccSdpFaultConfig>): void {
    this.seccSdp.patchFaults(patch);
  }

  getSeccSdpState(): SeccSdpState {
    return this.seccSdp.getState();
  }

  setSeccV2gEnabled(enabled: boolean): void {
    this.seccV2gEnabled = enabled;
    this.resetSeccV2gState();
  }

  setSeccV2gFaults(patch: Partial<SeccV2gFaultConfig>): void {
    this.seccV2g.patchFaults(patch);
  }

  getSeccV2gState(): SeccV2gState {
    return this.seccV2g.getState();
  }

  getPlcFrameLog(): readonly PlcFrameLogEntry[] {
    return this.plcFrameLog;
  }

  clearPlcFrameLog(): void {
    this.plcFrameLog = [];
    this.plcFramePendingCursor = 0;
  }

  drainPlcFrameLog(): PlcFrameLogEntry[] {
    if (this.plcFramePendingCursor >= this.plcFrameLog.length) {
      return [];
    }
    const drained = this.plcFrameLog.slice(this.plcFramePendingCursor);
    this.plcFramePendingCursor = this.plcFrameLog.length;
    return drained;
  }

  isRcdTripped(): boolean {
    return this.peripherals.isRcdTripped();
  }

  setCurrentMa(ma: number): void {
    this.peripherals.setCurrentMa(ma);
  }

  setTempC(tempC: number): void {
    this.peripherals.setTempC(tempC);
  }

  setRelayWelded(welded: boolean): void {
    this.peripherals.setRelayWelded(welded);
    this.handleSignalChange(SNAPSHOT_REASON_AUX);
  }

  isRelayWelded(): boolean {
    return this.peripherals.isRelayWelded();
  }

  setEvccInletMode(enabled: boolean): void {
    this.peripherals.setEvccInletMode(enabled);
    this.recordAnalogPresetChange();
  }

  isEvccInletMode(): boolean {
    return this.peripherals.isEvccInletMode();
  }

  setEvseCpPwmDutyPermille(dutyPermille: number | null, periodCycles = 10_000): void {
    this.peripherals.setEvseCpPwmDutyPermille(dutyPermille, periodCycles);
    if (this.seccSlacEnabled && dutyPermille !== 50) {
      this.seccSlac.handleUnplug();
      this.peripherals.setPlcLinkUp(false);
    }
    this.recordAnalogPresetChange();
  }

  setInletLockStall(stalled: boolean): void {
    this.peripherals.setInletLockStall(stalled);
    this.handleSignalChange(SNAPSHOT_REASON_AUX);
  }

  isInletLockStalled(): boolean {
    return this.peripherals.isInletLockStalled();
  }

  isInletLocked(): boolean {
    return this.peripherals.isInletLocked();
  }

  raiseIrq(irqNum: number): void {
    this.peripherals.raiseIrq(irqNum);
  }

  setCpuHang(hung: boolean): void {
    this.cpuHung = hung;
  }

  private recordAnalogPresetChange(): void {
    this.decimator.recordAnalogChange(
      this.core.cycleCount,
      this.peripherals.getCpVoltageMv(),
      this.peripherals.getPpVoltageMv(),
    );
    this.recordRingSnapshot(this.core.cycleCount, this.readCurrentPinMask(), SNAPSHOT_REASON_AUX);
  }

  beginScopeFrame(): void {
    this.frameInitialMask = this.readCurrentPinMask();
    this.lastObservedMask = this.frameInitialMask;
    this.frameInitialCpMv = this.peripherals.getCpVoltageMv();
    this.frameInitialPpMv = this.peripherals.getPpVoltageMv();
    this.decimator.beginFrame(
      this.core.cycleCount,
      this.frameInitialMask,
      this.frameInitialCpMv,
      this.frameInitialPpMv,
    );
  }

  finishScopeFrame(): {
    frameStartCycle: number;
    frameEndCycle: number;
    scopeBuffer: ArrayBuffer;
    analogScopeBuffer: ArrayBuffer;
  } {
    return this.decimator.finishFrame(
      this.core.cycleCount,
      this.frameInitialMask,
      this.frameInitialCpMv,
      this.frameInitialPpMv,
    );
  }

  getSnapshotHistoryMeta(): { minCycle: number; maxCycle: number; count: number } {
    return this.snapshotRing.getMeta();
  }

  listSnapshotSummaries(): SnapshotRingSummary[] {
    return this.snapshotRing.listSummaries();
  }

  getSnapshotAtCycle(targetCycle: number): SimulationSnapshot | null {
    const entry = this.snapshotRing.findAtOrBeforeCycle(targetCycle);
    if (!entry) {
      return null;
    }
    const watchVariables = this.decodeWatchSlice(entry.watchSliceData);
    return {
      status: 'paused',
      cycleCount: entry.cycleCount,
      elapsedMs: entry.cycleCount / CYCLES_PER_MS,
      pc: entry.pc,
      location: this.loadedElf ? resolveAddressToLocation(this.lineTable, entry.pc) : null,
      sysRstSr: entry.sysRstSr,
      sysCycleLo: entry.sysCycleLo,
      sysCycleHi: entry.sysCycleHi,
      gpioDir: entry.gpioDir,
      gpioOut: entry.gpioOut,
      gpioIn: entry.gpioIn,
      uart0Sr: entry.uart0Sr,
      adc0Cr: entry.adc0Cr,
      adc0Sr: entry.adc0Sr,
      adc0Dr: entry.adc0Dr,
      irqCtrlIer: entry.irqCtrlIer,
      irqCtrlIpr: entry.irqCtrlIpr,
      irqCtrlPrio0: entry.irqCtrlPrio0,
      irqCtrlGie: entry.irqCtrlGie,
      tim0Cr: entry.tim0Cr,
      tim0Psc: entry.tim0Psc,
      tim0Arr: entry.tim0Arr,
      tim0Ccr: entry.tim0Ccr,
      tim0Sr: entry.tim0Sr,
      tim0Ier: entry.tim0Ier,
      tim0Cnt: entry.tim0Cnt,
      cpVoltageMv: entry.cpVoltageMv,
      ppVoltageMv: entry.ppVoltageMv,
      currentMa: this.peripherals.getCurrentMa(),
      tempC: this.peripherals.getTempC(),
      contactorCoilOn: (entry.pinMask & SCOPE_CH_COIL) !== 0,
      statusLedOn: (entry.pinMask & SCOPE_CH_STATUS) !== 0,
      faultLedOn: (entry.pinMask & SCOPE_CH_FAULT) !== 0,
      auxInputOn: (entry.pinMask & SCOPE_CH_AUX) !== 0,
      diodeShort: this.peripherals.isDiodeShort(),
      cpGlitchActive: false,
      rcdTripped: this.peripherals.isRcdTripped(),
      hardFault: null,
      watchVariables,
    };
  }

  hasLoadedElf(): boolean {
    return this.loadedElf !== null;
  }

  getVerifyReportRegisters(): VerifyReportRegisters | null {
    if (!this.core.ebreakHit) {
      return null;
    }
    return {
      status: this.core.regs[10] >>> 0,
      scenarioId: this.core.regs[11] >>> 0,
      expected: this.core.regs[12] >>> 0,
      actual: this.core.regs[13] >>> 0,
    };
  }

  consumeEcall(): { syscallId: number; arg0: number; arg1: number } | null {
    if (!this.core.ecallHit) {
      return null;
    }
    const syscallId = this.core.regs[17] >>> 0;
    const arg0 = this.core.regs[10] >>> 0;
    const arg1 = this.core.regs[11] >>> 0;
    this.core.ecallHit = false;
    this.core.halted = false;
    this.status = 'paused';
    return { syscallId, arg0, arg1 };
  }

  setEcallReturn(value: number): void {
    this.core.regs[10] = value >>> 0;
  }

  private guardSteppable(): StepResult | null {
    if (!this.loadedElf) {
      return { status: 'idle', cyclesExecuted: 0, hardFault: null, stopReason: 'none' };
    }
    if (this.status === 'halted' || this.status === 'fault') {
      return {
        status: this.status,
        cyclesExecuted: 0,
        hardFault: this.buildHardFaultInfo(),
        stopReason: this.status,
      };
    }
    return null;
  }

  private finishStep(
    nextStatus: SimulationStatus,
    cyclesExecuted: number,
    stopReason: StopReason,
  ): StepResult {
    this.pumpSeccV2gResponses();
    if (this.seccSlacEnabled && this.seccSlac.getState().phase === 'MATCH_CNF_SENT') {
      const plc0 = this.peripherals.getPlc0Registers();
      if (
        this.seccSlac.confirmMatchCnfApplied(
          [plc0.nid0, plc0.nid1],
          [plc0.nmk0, plc0.nmk1, plc0.nmk2, plc0.nmk3],
        )
      ) {
        this.peripherals.setPlcLinkUp(true);
      }
    }
    this.status = nextStatus;
    if (nextStatus === 'paused' || nextStatus === 'halted' || nextStatus === 'fault') {
      const reasonCode =
        stopReason === 'breakpoint'
          ? SNAPSHOT_REASON_BREAKPOINT
          : stopReason === 'halted'
            ? SNAPSHOT_REASON_HALTED
            : stopReason === 'fault'
              ? SNAPSHOT_REASON_FAULT
              : SNAPSHOT_REASON_STEP;
      this.recordRingSnapshot(this.core.cycleCount, this.readCurrentPinMask(), reasonCode);
    }
    return {
      status: nextStatus,
      cyclesExecuted,
      hardFault: nextStatus === 'fault' ? this.buildHardFaultInfo() : null,
      stopReason,
    };
  }

  private readCurrentPinMask(): number {
    const pins = this.peripherals.getTestbedPins();
    return packPinMask(
      pins.contactorCoilOn,
      pins.statusLedOn,
      pins.faultLedOn,
      pins.auxInputOn,
    );
  }

  getUartOutput(): string {
    return new TextDecoder().decode(new Uint8Array(this.uartTxBytes));
  }

  getUartByteLength(): number {
    return this.uartTxBytes.length;
  }

  getUartByteAt(index: number): number {
    return this.uartTxBytes[index] ?? 0;
  }

  clearUartOutput(): void {
    this.uartTxBytes = [];
    this.uartTxPendingCursor = 0;
  }

  drainUartTxText(): string {
    if (this.uartTxPendingCursor >= this.uartTxBytes.length) {
      return '';
    }
    const slice = this.uartTxBytes.slice(this.uartTxPendingCursor);
    this.uartTxPendingCursor = this.uartTxBytes.length;
    return new TextDecoder().decode(new Uint8Array(slice));
  }

  private handleUartTx(byte: number, cycle: number): void {
    this.uartTxBytes.push(byte & 0xff);
    const baseMask = this.lastObservedMask & ~SCOPE_CH_UART_TX;
    this.decimator.recordTransition(cycle, baseMask | SCOPE_CH_UART_TX);
    this.decimator.recordTransition(cycle + 1, baseMask);
    this.recordRingSnapshot(cycle, baseMask | SCOPE_CH_UART_TX, SNAPSHOT_REASON_UART_TX);
  }

  private handleSignalChange(reason: SnapshotReason): void {
    const nextMask = this.readCurrentPinMask();
    if (nextMask === this.lastObservedMask) {
      return;
    }
    const cycle = this.core.cycleCount;
    this.decimator.recordTransition(cycle, nextMask);
    this.lastObservedMask = nextMask;
    this.recordRingSnapshot(cycle, nextMask, reason);
  }

  private recordRingSnapshot(cycle: number, pinMask: number, reason: SnapshotReason): void {
    this.peripherals.setCycleCount(cycle);
    const gpio = this.peripherals.getGpioRegisters();
    const sys = this.peripherals.getSysRegisters();
    const uart0 = this.peripherals.getUart0Registers();
    const adc0 = this.peripherals.getAdc0Registers();
    const irqCtrl = this.peripherals.getIrqCtrlRegisters();
    const tim0 = this.peripherals.getTim0Registers();
    const input = this.ringRecordInput;
    input.cycleCount = cycle;
    input.pc = this.core.pc >>> 0;
    input.sysRstSr = sys.rstSr;
    input.sysCycleLo = sys.cycleLo;
    input.sysCycleHi = sys.cycleHi;
    input.gpioDir = gpio.dir;
    input.gpioOut = gpio.out;
    input.gpioIn = gpio.in;
    input.uart0Sr = uart0.sr;
    input.adc0Cr = adc0.cr;
    input.adc0Sr = adc0.sr;
    input.adc0Dr = adc0.dr;
    input.irqCtrlIer = irqCtrl.ier;
    input.irqCtrlIpr = irqCtrl.ipr;
    input.irqCtrlPrio0 = irqCtrl.prio0;
    input.irqCtrlGie = irqCtrl.gie;
    input.tim0Cr = tim0.cr;
    input.tim0Psc = tim0.psc;
    input.tim0Arr = tim0.arr;
    input.tim0Ccr = tim0.ccr;
    input.tim0Sr = tim0.sr;
    input.tim0Ier = tim0.ier;
    input.tim0Cnt = tim0.cnt;
    input.cpVoltageMv = this.peripherals.getCpVoltageMv();
    input.ppVoltageMv = this.peripherals.getPpVoltageMv();
    input.pinMask = pinMask;
    input.reason = reason;
    this.snapshotRing.record(input, (dest, destOffset, maxBytes) => {
      let cursor = 0;
      for (const sym of this.watchSymbols) {
        const len = Math.min(sym.size, MAX_WATCH_DUMP_BYTES);
        if (cursor + len > maxBytes) {
          break;
        }
        this.core.copyMemoryBytes(sym.address, dest, destOffset + cursor, len);
        cursor += len;
      }
    });
  }

  private buildWatchVariableEntry(sym: ElfSymbol, rawBytes: number[]): WatchVariableEntry {
    return {
      name: sym.name,
      address: sym.address >>> 0,
      size: sym.size,
      rawBytes,
      isScalar: sym.size === 1 || sym.size === 2 || sym.size === 4 || sym.size === 8,
    };
  }

  private decodeWatchSlice(slice: Uint8Array): WatchVariableEntry[] {
    if (!this.loadedElf) {
      return [];
    }
    const result: WatchVariableEntry[] = [];
    let cursor = 0;
    for (const sym of this.watchSymbols) {
      const len = Math.min(sym.size, MAX_WATCH_DUMP_BYTES);
      if (cursor + len > slice.length) {
        break;
      }
      result.push(this.buildWatchVariableEntry(sym, Array.from(slice.subarray(cursor, cursor + len))));
      cursor += len;
    }
    return result;
  }

  private stepSingleCycleAndCheckStop(cyclesExecuted: number): {
    cyclesExecuted: number;
    stopResult: StepResult | null;
  } {
    const outcome = this.core.step(1);
    const nextCycles = cyclesExecuted + outcome.cyclesExecuted;
    if (outcome.status === 'fault' || outcome.status === 'halted') {
      return {
        cyclesExecuted: nextCycles,
        stopResult: this.finishStep(outcome.status, nextCycles, outcome.status),
      };
    }
    if (this.breakpointAddresses.has(this.core.pc >>> 0)) {
      return {
        cyclesExecuted: nextCycles,
        stopResult: this.finishStep('paused', nextCycles, 'breakpoint'),
      };
    }
    return { cyclesExecuted: nextCycles, stopResult: null };
  }

  step(maxCycles: number): StepResult {
    const guard = this.guardSteppable();
    if (guard) {
      return guard;
    }

    if (this.cpuHung) {
      let cyclesExecuted = 0;
      while (cyclesExecuted < maxCycles && this.cpuHung) {
        this.core.cycleCount++;
        this.peripherals.setCycleCount(this.core.cycleCount);
        cyclesExecuted++;
      }
      if (cyclesExecuted < maxCycles && !this.cpuHung) {
        const rest = this.step(maxCycles - cyclesExecuted);
        return {
          ...rest,
          cyclesExecuted: cyclesExecuted + rest.cyclesExecuted,
        };
      }
      return this.finishStep('running', cyclesExecuted, 'none');
    }

    if (this.breakpointAddresses.size === 0) {
      const v2gDelayActive =
        this.seccV2gEnabled && this.seccV2g.getState().faults.responseDelayMs > 0;
      if (!this.vehicleCanBusEnabled && !v2gDelayActive) {
        const outcome = this.core.step(maxCycles);
        const stopReason: StopReason =
          outcome.status === 'halted' || outcome.status === 'fault' ? outcome.status : 'none';
        return this.finishStep(outcome.status, outcome.cyclesExecuted, stopReason);
      }
      let totalExecuted = 0;
      let remaining = maxCycles;
      while (remaining > 0) {
        if (this.vehicleCanBusEnabled) {
          const dueFrames = this.vehicleCanBus.collectDueTxFrames(this.core.cycleCount);
          for (const frame of dueFrames) {
            this.peripherals.injectCanRxFrame(frame);
          }
        }
        this.pumpSeccV2gResponses();
        const canDue = this.vehicleCanBusEnabled
          ? this.vehicleCanBus.getNextDueCycle()
          : Number.MAX_SAFE_INTEGER;
        const v2gDue =
          this.seccV2gEnabled && this.seccV2g.hasPendingResponses()
            ? this.seccV2g.getNextDueCycle()
            : v2gDelayActive
              ? this.core.cycleCount + CYCLES_PER_MS
              : Number.MAX_SAFE_INTEGER;
        const nextDue = Math.min(canDue, v2gDue);
        const untilNextDue =
          nextDue === Number.MAX_SAFE_INTEGER
            ? remaining
            : Math.max(1, nextDue - this.core.cycleCount);
        const chunk = Math.min(remaining, untilNextDue);
        const outcome = this.core.step(chunk);
        totalExecuted += outcome.cyclesExecuted;
        remaining -= outcome.cyclesExecuted;
        if (outcome.status === 'halted' || outcome.status === 'fault') {
          return this.finishStep(outcome.status, totalExecuted, outcome.status);
        }
        if (outcome.cyclesExecuted === 0) {
          break;
        }
      }
      return this.finishStep('running', totalExecuted, 'none');
    }

    let cyclesExecuted = 0;
    while (cyclesExecuted < maxCycles) {
      const res = this.stepSingleCycleAndCheckStop(cyclesExecuted);
      cyclesExecuted = res.cyclesExecuted;
      if (res.stopResult) {
        return res.stopResult;
      }
    }

    return this.finishStep('running', cyclesExecuted, 'none');
  }

  stepInstruction(): StepResult {
    const guard = this.guardSteppable();
    if (guard) {
      return guard;
    }

    const outcome = this.core.step(1);
    if (outcome.status === 'fault' || outcome.status === 'halted') {
      return this.finishStep(outcome.status, outcome.cyclesExecuted, outcome.status);
    }

    return this.finishStep('paused', outcome.cyclesExecuted, 'step');
  }

  stepInto(maxCycles = 100_000): StepResult {
    return this.runSourceStep(false, maxCycles);
  }

  stepOver(maxCycles = 100_000): StepResult {
    return this.runSourceStep(true, maxCycles);
  }

  private runSourceStep(trackCallDepth: boolean, maxCycles: number): StepResult {
    const guard = this.guardSteppable();
    if (guard) {
      return guard;
    }

    const startLoc = resolveAddressToLocation(this.lineTable, this.core.pc >>> 0);
    let callDepth = 0;
    let cyclesExecuted = 0;

    while (cyclesExecuted < maxCycles) {
      if (trackCallDepth) {
        const insn = this.core.peekInstruction(this.core.pc);
        if (insn !== null) {
          const opcode = insn & 0x7f;
          const rd = (insn >>> 7) & 0x1f;
          const rs1 = (insn >>> 15) & 0x1f;
          if ((opcode === 0x6f || opcode === 0x67) && (rd === 1 || rd === 5)) {
            callDepth++;
          } else if (opcode === 0x67 && rd === 0 && (rs1 === 1 || rs1 === 5)) {
            callDepth--;
          }
        }
      }

      const res = this.stepSingleCycleAndCheckStop(cyclesExecuted);
      cyclesExecuted = res.cyclesExecuted;
      if (res.stopResult) {
        return res.stopResult;
      }

      if (!trackCallDepth || callDepth <= 0) {
        const nextLoc = resolveAddressToLocation(this.lineTable, this.core.pc >>> 0);
        if (
          nextLoc !== null &&
          (!startLoc || nextLoc.file !== startLoc.file || nextLoc.line !== startLoc.line)
        ) {
          return this.finishStep('paused', cyclesExecuted, 'step');
        }
      }
    }

    return this.finishStep('paused', cyclesExecuted, 'step');
  }

  private extractWatchSymbols(symbols: readonly ElfSymbol[]): ElfSymbol[] {
    const seen = new Set<string>();
    const out: ElfSymbol[] = [];
    for (const sym of symbols) {
      if (sym.type !== STT_OBJECT || sym.size <= 0 || sym.name.startsWith('__')) {
        continue;
      }
      const addr = sym.address >>> 0;
      const inSram = addr >= SRAM_BASE && addr < SRAM_END;
      const inFlash = addr >= FLASH_BASE && addr < FLASH_END;
      if (!inSram && !inFlash) {
        continue;
      }
      if (seen.has(sym.name)) {
        continue;
      }
      seen.add(sym.name);
      out.push(sym);
    }
    out.sort((a, b) => a.address - b.address);
    return out;
  }

  getWatchVariables(): WatchVariableEntry[] {
    if (!this.loadedElf) {
      return [];
    }
    const result: WatchVariableEntry[] = [];
    for (const sym of this.watchSymbols) {
      const readLen = Math.min(sym.size, MAX_WATCH_DUMP_BYTES);
      const bytes = this.core.readMemoryBytes(sym.address, readLen);
      if (!bytes) {
        continue;
      }
      result.push(this.buildWatchVariableEntry(sym, Array.from(bytes)));
    }
    return result;
  }

  private resetSeccV2gState(): void {
    this.seccV2g.reset();
    this.lastS2SwitchOn = false;
    this.lastInletLockCmdOn = false;
  }

  private pumpSeccV2gResponses(): void {
    if (!this.seccV2gEnabled) return;
    this.seccV2g.tick(this.core.cycleCount);
    const seccState = this.seccV2g.getState();
    if (
      this.vehicleCanBusEnabled &&
      (seccState.phase === 'CURRENT_DEMAND' ||
        seccState.phase === 'POWER_DELIVERY_STOPPED' ||
        seccState.phase === 'WELDING_DETECTION')
    ) {
      this.vehicleCanBus.setBmsStatus({
        packCurrent01A: Math.round(seccState.dcBusCurrentA * 10),
      });
    }
    const due = this.seccV2g.popReadyResponses(this.core.cycleCount);
    for (const rx of due) {
      this.deliverV2gTcpRx(rx, this.core.cycleCount);
    }
  }

  getSnapshot(): SimulationSnapshot {
    this.peripherals.setCycleCount(this.core.cycleCount);
    this.pumpSeccV2gResponses();
    const pins = this.peripherals.getTestbedPins();
    const gpio = this.peripherals.getGpioRegisters();
    const sys = this.peripherals.getSysRegisters();
    const uart0 = this.peripherals.getUart0Registers();
    const adc0 = this.peripherals.getAdc0Registers();
    const irqCtrl = this.peripherals.getIrqCtrlRegisters();
    const can0 = this.peripherals.getCan0Registers();
    const plc0 = this.peripherals.getPlc0Registers();
    const tim0 = this.peripherals.getTim0Registers();
    const exti = this.peripherals.getExtiRegisters();
    const wdt = this.peripherals.getWdtRegisters();
    const pc = this.core.pc >>> 0;
    const location = this.loadedElf ? resolveAddressToLocation(this.lineTable, pc) : null;
    const watchVariables =
      this.status !== 'running' ? this.getWatchVariables() : [];
    return {
      status: this.status,
      cycleCount: this.core.cycleCount,
      elapsedMs: this.core.cycleCount / CYCLES_PER_MS,
      pc,
      location,
      sysRstSr: sys.rstSr,
      sysCycleLo: sys.cycleLo,
      sysCycleHi: sys.cycleHi,
      gpioDir: gpio.dir,
      gpioOut: gpio.out,
      gpioIn: gpio.in,
      uart0Sr: uart0.sr,
      adc0Cr: adc0.cr,
      adc0Sr: adc0.sr,
      adc0Dr: adc0.dr,
      irqCtrlIer: irqCtrl.ier,
      irqCtrlIpr: irqCtrl.ipr,
      irqCtrlPrio0: irqCtrl.prio0,
      irqCtrlGie: irqCtrl.gie,
      tim0Cr: tim0.cr,
      tim0Psc: tim0.psc,
      tim0Arr: tim0.arr,
      tim0Ccr: tim0.ccr,
      tim0Sr: tim0.sr,
      tim0Ier: tim0.ier,
      tim0Cnt: tim0.cnt,
      tim0IcPeriod: tim0.icPeriod,
      tim0IcHigh: tim0.icHigh,
      tim0IcSr: tim0.icSr,
      extiCr: exti.cr,
      extiSr: exti.sr,
      extiIer: exti.ier,
      wdtPr: wdt.pr,
      wdtRlr: wdt.rlr,
      wdtSr: wdt.sr,
      can0Cr: can0.cr,
      can0Sr: can0.sr,
      can0Ier: can0.ier,
      can0Isr: can0.isr,
      can0Btim: can0.btim,
      can0Filt0Id: can0.filt0Id,
      can0Filt0Mask: can0.filt0Mask,
      can0TxId: can0.txId,
      can0TxDlc: can0.txDlc,
      can0RxId: can0.rxId,
      can0RxDlc: can0.rxDlc,
      plc0Cr: plc0.cr,
      plc0Sr: plc0.sr,
      plc0Ier: plc0.ier,
      plc0Isr: plc0.isr,
      plc0MacLo: plc0.macLo,
      plc0MacHi: plc0.macHi,
      plc0TxLen: plc0.txLen,
      plc0RxLen: plc0.rxLen,
      plc0Nmk0: plc0.nmk0,
      plc0Nid0: plc0.nid0,
      plc0TcpPeerIp: plc0.tcpPeerIp,
      plc0TcpPeerPort: plc0.tcpPeerPort,
      cpVoltageMv: this.peripherals.getCpVoltageMv(),
      evCpVoltageMv: this.peripherals.getBaseCpVoltageMv(),
      ppVoltageMv: this.peripherals.getPpVoltageMv(),
      currentMa: this.peripherals.getCurrentMa(),
      tempC: this.peripherals.getTempC(),
      contactorCoilOn: pins.contactorCoilOn,
      contactorClosed: pins.contactorClosed,
      statusLedOn: pins.statusLedOn,
      faultLedOn: pins.faultLedOn,
      auxInputOn: pins.auxInputOn,
      diodeShort: this.peripherals.isDiodeShort(),
      cpGlitchActive: this.peripherals.isCpGlitchActive(),
      rcdTripped: this.peripherals.isRcdTripped(),
      relayWelded: pins.relayWelded,
      evccInletMode: this.peripherals.isEvccInletMode(),
      evseCpPwmDutyPermille: this.peripherals.getEvseCpPwmDutyPermille(),
      s2SwitchOn: pins.s2SwitchOn,
      inletLockCmdOn: pins.inletLockCmdOn,
      inletLocked: pins.inletLocked,
      inletLockStalled: pins.inletLockStalled,
      vehicleCanState: this.vehicleCanBusEnabled ? this.vehicleCanBus.getState() : undefined,
      seccSlacState: this.seccSlacEnabled ? this.seccSlac.getState() : undefined,
      seccSdpState: this.seccSdpEnabled ? this.seccSdp.getState() : undefined,
      seccV2gState: this.seccV2gEnabled ? this.seccV2g.getState() : undefined,
      hardFault: this.buildHardFaultInfo(),
      watchVariables,
    };
  }

  private buildHardFaultInfo(): HardFaultInfo | null {
    const fault = this.core.getFaultState();
    if (!fault) {
      return null;
    }
    const loc = resolveAddressToLocation(this.lineTable, fault.pc);
    return {
      kind: fault.kind,
      pc: fault.pc,
      faultAddress: fault.faultAddress,
      reason: formatFaultReason(fault.kind, fault.faultAddress),
      file: loc?.file ?? null,
      line: loc?.line ?? null,
      column: loc?.column ?? null,
    };
  }
}
