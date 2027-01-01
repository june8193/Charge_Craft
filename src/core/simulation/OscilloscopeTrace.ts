import { DEFAULT_CP_VOLTAGE_MV, DEFAULT_PP_VOLTAGE_MV } from './MemoryMap';
import {
  MMIO_REGISTER_COUNT,
  MMIO_REGISTER_INDEX,
  resetMmioRegisterBlock,
} from './MmioRegisterCatalog';

export const SCOPE_CH_COIL = 1 << 0;
export const SCOPE_CH_STATUS = 1 << 1;
export const SCOPE_CH_FAULT = 1 << 2;
export const SCOPE_CH_AUX = 1 << 3;
export const SCOPE_CH_UART_TX = 1 << 4;

export const OSCILLOSCOPE_BUCKETS_PER_FRAME = 128;
const MAX_FRAME_TRANSITIONS = 2048;

export interface UnpackedScopeBuffer {
  bucketCount: number;
  minMasks: Uint8Array;
  maxMasks: Uint8Array;
}

export interface UnpackedAnalogScopeBuffer {
  bucketCount: number;
  cpMinMv: Int16Array;
  cpMaxMv: Int16Array;
  ppMinMv: Int16Array;
  ppMaxMv: Int16Array;
}

export interface ScopeWaveformFrame {
  startCycle: number;
  endCycle: number;
  bucketCount: number;
  minMasks: Uint8Array;
  maxMasks: Uint8Array;
  cpMinMv?: Int16Array;
  cpMaxMv?: Int16Array;
  ppMinMv?: Int16Array;
  ppMaxMv?: Int16Array;
}

export function packPinMask(
  contactorCoilOn: boolean,
  statusLedOn: boolean,
  faultLedOn: boolean,
  auxInputOn: boolean,
): number {
  return (
    (contactorCoilOn ? SCOPE_CH_COIL : 0) |
    (statusLedOn ? SCOPE_CH_STATUS : 0) |
    (faultLedOn ? SCOPE_CH_FAULT : 0) |
    (auxInputOn ? SCOPE_CH_AUX : 0)
  );
}

export function unpackScopeBuffer(buffer: ArrayBuffer): UnpackedScopeBuffer {
  const bytes = new Uint8Array(buffer);
  const bucketCount = Math.floor(bytes.length / 2);
  const minMasks = new Uint8Array(bucketCount);
  const maxMasks = new Uint8Array(bucketCount);
  for (let i = 0; i < bucketCount; i++) {
    minMasks[i] = bytes[i * 2] ?? 0;
    maxMasks[i] = bytes[i * 2 + 1] ?? 0;
  }
  return { bucketCount, minMasks, maxMasks };
}

export function unpackAnalogScopeBuffer(buffer: ArrayBuffer): UnpackedAnalogScopeBuffer {
  const words = new Int16Array(buffer);
  const bucketCount = Math.floor(words.length / 4);
  const cpMinMv = new Int16Array(bucketCount);
  const cpMaxMv = new Int16Array(bucketCount);
  const ppMinMv = new Int16Array(bucketCount);
  const ppMaxMv = new Int16Array(bucketCount);
  for (let i = 0; i < bucketCount; i++) {
    const base = i * 4;
    cpMinMv[i] = words[base] ?? 0;
    cpMaxMv[i] = words[base + 1] ?? 0;
    ppMinMv[i] = words[base + 2] ?? 0;
    ppMaxMv[i] = words[base + 3] ?? 0;
  }
  return { bucketCount, cpMinMv, cpMaxMv, ppMinMv, ppMaxMv };
}

/**
 * Zero-GC Min-Max peak-preserving decimator for 60Hz oscilloscope streaming.
 * Records exact cycle transitions within a frame into pre-allocated TypedArrays
 * and buckets them into Transferable [min, max] pairs without losing ~5 us pulses.
 */
export class OscilloscopeDecimator {
  private readonly minMasks = new Uint8Array(OSCILLOSCOPE_BUCKETS_PER_FRAME);
  private readonly maxMasks = new Uint8Array(OSCILLOSCOPE_BUCKETS_PER_FRAME);
  private readonly transCycles = new Float64Array(MAX_FRAME_TRANSITIONS);
  private readonly transMasks = new Uint8Array(MAX_FRAME_TRANSITIONS);

  private readonly cpMinMv = new Int16Array(OSCILLOSCOPE_BUCKETS_PER_FRAME);
  private readonly cpMaxMv = new Int16Array(OSCILLOSCOPE_BUCKETS_PER_FRAME);
  private readonly ppMinMv = new Int16Array(OSCILLOSCOPE_BUCKETS_PER_FRAME);
  private readonly ppMaxMv = new Int16Array(OSCILLOSCOPE_BUCKETS_PER_FRAME);
  private readonly analogCycles = new Float64Array(MAX_FRAME_TRANSITIONS);
  private readonly analogCpMv = new Int16Array(MAX_FRAME_TRANSITIONS);
  private readonly analogPpMv = new Int16Array(MAX_FRAME_TRANSITIONS);

  private frameStartCycle = 0;
  private currentMask = 0;
  private transCount = 0;
  private currentCpMv = DEFAULT_CP_VOLTAGE_MV;
  private currentPpMv = DEFAULT_PP_VOLTAGE_MV;
  private analogTransCount = 0;

  reset(
    initialMask = 0,
    startCycle = 0,
    initialCpMv = DEFAULT_CP_VOLTAGE_MV,
    initialPpMv = DEFAULT_PP_VOLTAGE_MV,
  ): void {
    this.beginFrame(startCycle, initialMask, initialCpMv, initialPpMv);
  }

  beginFrame(
    startCycle: number,
    initialMask: number,
    initialCpMv = this.currentCpMv,
    initialPpMv = this.currentPpMv,
  ): void {
    this.frameStartCycle = startCycle;
    this.currentMask = initialMask;
    this.transCount = 0;
    this.currentCpMv = initialCpMv;
    this.currentPpMv = initialPpMv;
    this.analogTransCount = 0;
  }

  recordTransition(cycle: number, newMask: number): void {
    if (newMask === this.currentMask) {
      return;
    }
    if (this.transCount < MAX_FRAME_TRANSITIONS) {
      this.transCycles[this.transCount] = cycle;
      this.transMasks[this.transCount] = newMask;
      this.transCount++;
    } else {
      // Saturate last slot if frame has extreme toggle rate, preserving peak
      this.transMasks[MAX_FRAME_TRANSITIONS - 1] |= newMask;
    }
    this.currentMask = newMask;
  }

  recordAnalogChange(cycle: number, cpMv: number, ppMv: number): void {
    if (cpMv === this.currentCpMv && ppMv === this.currentPpMv) {
      return;
    }
    if (this.analogTransCount < MAX_FRAME_TRANSITIONS) {
      this.analogCycles[this.analogTransCount] = cycle;
      this.analogCpMv[this.analogTransCount] = cpMv;
      this.analogPpMv[this.analogTransCount] = ppMv;
      this.analogTransCount++;
    } else {
      this.analogCpMv[MAX_FRAME_TRANSITIONS - 1] = cpMv;
      this.analogPpMv[MAX_FRAME_TRANSITIONS - 1] = ppMv;
    }
    this.currentCpMv = cpMv;
    this.currentPpMv = ppMv;
  }

  finishFrame(
    endCycle: number,
    initialMaskForFrame: number,
    initialCpMv = this.currentCpMv,
    initialPpMv = this.currentPpMv,
  ): {
    frameStartCycle: number;
    frameEndCycle: number;
    scopeBuffer: ArrayBuffer;
    analogScopeBuffer: ArrayBuffer;
  } {
    const startCycle = this.frameStartCycle;
    const totalCycles = Math.max(0, Math.floor(endCycle - startCycle));
    if (totalCycles === 0) {
      this.frameStartCycle = endCycle;
      this.transCount = 0;
      this.analogTransCount = 0;
      return {
        frameStartCycle: startCycle,
        frameEndCycle: endCycle,
        scopeBuffer: new ArrayBuffer(0),
        analogScopeBuffer: new ArrayBuffer(0),
      };
    }

    const bucketCount = Math.min(OSCILLOSCOPE_BUCKETS_PER_FRAME, totalCycles);
    this.minMasks.fill(0xff, 0, bucketCount);
    this.maxMasks.fill(0, 0, bucketCount);
    this.cpMinMv.fill(32767, 0, bucketCount);
    this.cpMaxMv.fill(-32768, 0, bucketCount);
    this.ppMinMv.fill(32767, 0, bucketCount);
    this.ppMaxMv.fill(-32768, 0, bucketCount);

    let segStart = startCycle;
    let segMask = initialMaskForFrame;

    for (let t = 0; t <= this.transCount; t++) {
      const segEnd = t < this.transCount ? this.transCycles[t]! : endCycle;
      const clampedStart = Math.max(startCycle, Math.min(endCycle, segStart));
      const clampedEnd = Math.max(clampedStart, Math.min(endCycle, segEnd));
      if (clampedEnd > clampedStart) {
        const b0 = Math.max(
          0,
          Math.min(
            bucketCount - 1,
            Math.floor(((clampedStart - startCycle) * bucketCount) / totalCycles),
          ),
        );
        const b1 = Math.max(
          b0,
          Math.min(
            bucketCount - 1,
            Math.floor(((clampedEnd - 1 - startCycle) * bucketCount) / totalCycles),
          ),
        );
        for (let b = b0; b <= b1; b++) {
          this.minMasks[b] &= segMask;
          this.maxMasks[b] |= segMask;
        }
      }
      if (t < this.transCount) {
        segStart = segEnd;
        segMask = this.transMasks[t]!;
      }
    }

    let aStart = startCycle;
    let aCp = initialCpMv;
    let aPp = initialPpMv;
    for (let t = 0; t <= this.analogTransCount; t++) {
      const aEnd = t < this.analogTransCount ? this.analogCycles[t]! : endCycle;
      const clampedStart = Math.max(startCycle, Math.min(endCycle, aStart));
      const clampedEnd = Math.max(clampedStart, Math.min(endCycle, aEnd));
      if (clampedEnd > clampedStart) {
        const b0 = Math.max(
          0,
          Math.min(
            bucketCount - 1,
            Math.floor(((clampedStart - startCycle) * bucketCount) / totalCycles),
          ),
        );
        const b1 = Math.max(
          b0,
          Math.min(
            bucketCount - 1,
            Math.floor(((clampedEnd - 1 - startCycle) * bucketCount) / totalCycles),
          ),
        );
        for (let b = b0; b <= b1; b++) {
          if (aCp < this.cpMinMv[b]!) this.cpMinMv[b] = aCp;
          if (aCp > this.cpMaxMv[b]!) this.cpMaxMv[b] = aCp;
          if (aPp < this.ppMinMv[b]!) this.ppMinMv[b] = aPp;
          if (aPp > this.ppMaxMv[b]!) this.ppMaxMv[b] = aPp;
        }
      }
      if (t < this.analogTransCount) {
        aStart = aEnd;
        aCp = this.analogCpMv[t]!;
        aPp = this.analogPpMv[t]!;
      }
    }

    const scopeBuffer = new ArrayBuffer(bucketCount * 2);
    const out = new Uint8Array(scopeBuffer);
    for (let i = 0; i < bucketCount; i++) {
      out[i * 2] = this.minMasks[i]!;
      out[i * 2 + 1] = this.maxMasks[i]!;
    }

    const analogScopeBuffer = new ArrayBuffer(bucketCount * 8);
    const analogOut = new Int16Array(analogScopeBuffer);
    for (let i = 0; i < bucketCount; i++) {
      const base = i * 4;
      analogOut[base] = this.cpMinMv[i]!;
      analogOut[base + 1] = this.cpMaxMv[i]!;
      analogOut[base + 2] = this.ppMinMv[i]!;
      analogOut[base + 3] = this.ppMaxMv[i]!;
    }

    this.frameStartCycle = endCycle;
    this.transCount = 0;
    this.analogTransCount = 0;
    return {
      frameStartCycle: startCycle,
      frameEndCycle: endCycle,
      scopeBuffer,
      analogScopeBuffer,
    };
  }
}

export const SNAPSHOT_RING_CAPACITY = 256;
export const SNAPSHOT_WATCH_SLICE_BYTES = 256;

export const SNAPSHOT_REASON_GPIO = 0;
export const SNAPSHOT_REASON_BREAKPOINT = 1;
export const SNAPSHOT_REASON_STEP = 2;
export const SNAPSHOT_REASON_HALTED = 3;
export const SNAPSHOT_REASON_FAULT = 4;
export const SNAPSHOT_REASON_AUX = 5;
export const SNAPSHOT_REASON_UART_TX = 6;
export const SNAPSHOT_REASON_ADC_EOC = 7;

export type SnapshotReason =
  | typeof SNAPSHOT_REASON_GPIO
  | typeof SNAPSHOT_REASON_BREAKPOINT
  | typeof SNAPSHOT_REASON_STEP
  | typeof SNAPSHOT_REASON_HALTED
  | typeof SNAPSHOT_REASON_FAULT
  | typeof SNAPSHOT_REASON_AUX
  | typeof SNAPSHOT_REASON_UART_TX
  | typeof SNAPSHOT_REASON_ADC_EOC;

export const PLANT_FLAG_CONTACTOR_CLOSED = 1 << 0;
export const PLANT_FLAG_DIODE_SHORT = 1 << 1;
export const PLANT_FLAG_CP_GLITCH_ACTIVE = 1 << 2;
export const PLANT_FLAG_RCD_TRIPPED = 1 << 3;
export const PLANT_FLAG_RELAY_WELDED = 1 << 4;
export const PLANT_FLAG_EVCC_INLET_MODE = 1 << 5;
export const PLANT_FLAG_S2_SWITCH_ON = 1 << 6;
export const PLANT_FLAG_INLET_LOCK_CMD_ON = 1 << 7;
export const PLANT_FLAG_INLET_LOCKED = 1 << 8;
export const PLANT_FLAG_INLET_LOCK_STALLED = 1 << 9;

export interface SnapshotRingSummary {
  cycleCount: number;
  pc: number;
  gpioOut: number;
  reason: SnapshotReason;
}

export interface SnapshotRecordInput {
  cycleCount: number;
  pc: number;
  cpVoltageMv: number;
  evCpVoltageMv: number;
  ppVoltageMv: number;
  currentMa: number;
  tempC: number;
  evseCpPwmDutyPermille: number | null;
  pinMask: number;
  plantFlags: number;
  reason: SnapshotReason;
}

export interface SnapshotRingEntry {
  cycleCount: number;
  pc: number;
  mmioRegisters: Uint32Array;
  cpVoltageMv: number;
  evCpVoltageMv: number;
  ppVoltageMv: number;
  currentMa: number;
  tempC: number;
  evseCpPwmDutyPermille: number | null;
  pinMask: number;
  plantFlags: number;
  reason: SnapshotReason;
  watchSliceData: Uint8Array;
}

/**
 * Fixed-capacity Zero-GC event snapshot ring buffer backed by pre-allocated TypedArrays.
 * Stores one contiguous MMIO register block slice per slot sized by MMIO_REGISTER_COUNT
 * alongside full physical plant telemetry and fault flags.
 */
export class SnapshotRingBuffer {
  private readonly capacity: number;
  private readonly cycles: Float64Array;
  private readonly pcs: Uint32Array;
  private readonly mmioBlocks: Uint32Array;
  private readonly cpVoltageMv: Int32Array;
  private readonly evCpVoltageMv: Int32Array;
  private readonly ppVoltageMv: Int32Array;
  private readonly currentMa: Int32Array;
  private readonly tempC: Int32Array;
  private readonly evseCpPwmDutyPermille: Int32Array;
  private readonly pinMasks: Uint8Array;
  private readonly plantFlags: Uint16Array;
  private readonly reasons: Uint8Array;
  private readonly watchSlice: Uint8Array;

  private head = 0;
  private count = 0;

  constructor(capacity = SNAPSHOT_RING_CAPACITY) {
    this.capacity = capacity;
    this.cycles = new Float64Array(capacity);
    this.pcs = new Uint32Array(capacity);
    this.mmioBlocks = new Uint32Array(capacity * MMIO_REGISTER_COUNT);
    this.cpVoltageMv = new Int32Array(capacity);
    this.evCpVoltageMv = new Int32Array(capacity);
    this.ppVoltageMv = new Int32Array(capacity);
    this.currentMa = new Int32Array(capacity);
    this.tempC = new Int32Array(capacity);
    this.evseCpPwmDutyPermille = new Int32Array(capacity);
    this.pinMasks = new Uint8Array(capacity);
    this.plantFlags = new Uint16Array(capacity);
    this.reasons = new Uint8Array(capacity);
    this.watchSlice = new Uint8Array(capacity * SNAPSHOT_WATCH_SLICE_BYTES);
  }

  clear(): void {
    this.head = 0;
    this.count = 0;
  }

  record(
    input: SnapshotRecordInput,
    fillWatchSlice?: (dest: Uint8Array, destOffset: number, maxBytes: number) => void,
    fillMmioBlock?: (dest: Uint32Array, destOffset: number) => void,
  ): void {
    const slot = this.head;
    this.cycles[slot] = input.cycleCount;
    this.pcs[slot] = input.pc >>> 0;
    this.cpVoltageMv[slot] = input.cpVoltageMv | 0;
    this.evCpVoltageMv[slot] = input.evCpVoltageMv | 0;
    this.ppVoltageMv[slot] = input.ppVoltageMv | 0;
    this.currentMa[slot] = input.currentMa | 0;
    this.tempC[slot] = input.tempC | 0;
    this.evseCpPwmDutyPermille[slot] =
      input.evseCpPwmDutyPermille === null ? -1 : input.evseCpPwmDutyPermille | 0;
    this.pinMasks[slot] = input.pinMask & 0xff;
    this.plantFlags[slot] = input.plantFlags & 0xffff;
    this.reasons[slot] = input.reason & 0xff;

    const mmioOffset = slot * MMIO_REGISTER_COUNT;
    if (fillMmioBlock) {
      fillMmioBlock(this.mmioBlocks, mmioOffset);
    } else {
      resetMmioRegisterBlock(this.mmioBlocks, mmioOffset);
    }

    const sliceOffset = slot * SNAPSHOT_WATCH_SLICE_BYTES;
    if (fillWatchSlice) {
      fillWatchSlice(this.watchSlice, sliceOffset, SNAPSHOT_WATCH_SLICE_BYTES);
    } else {
      this.watchSlice.fill(0, sliceOffset, sliceOffset + SNAPSHOT_WATCH_SLICE_BYTES);
    }

    this.head = (this.head + 1) % this.capacity;
    if (this.count < this.capacity) {
      this.count++;
    }
  }

  getMeta(): { minCycle: number; maxCycle: number; count: number } {
    if (this.count === 0) {
      return { minCycle: 0, maxCycle: 0, count: 0 };
    }
    const oldestSlot = (this.head - this.count + this.capacity) % this.capacity;
    const newestSlot = (this.head - 1 + this.capacity) % this.capacity;
    return {
      minCycle: this.cycles[oldestSlot]!,
      maxCycle: this.cycles[newestSlot]!,
      count: this.count,
    };
  }

  listSummaries(): SnapshotRingSummary[] {
    const out: SnapshotRingSummary[] = [];
    const start = (this.head - this.count + this.capacity) % this.capacity;
    for (let i = 0; i < this.count; i++) {
      const slot = (start + i) % this.capacity;
      out.push({
        cycleCount: this.cycles[slot]!,
        pc: this.pcs[slot]!,
        gpioOut: this.mmioBlocks[slot * MMIO_REGISTER_COUNT + MMIO_REGISTER_INDEX.GPIO_OUT]!,
        reason: this.reasons[slot]! as SnapshotReason,
      });
    }
    return out;
  }

  findAtOrBeforeCycle(targetCycle: number): SnapshotRingEntry | null {
    if (this.count === 0) {
      return null;
    }
    const start = (this.head - this.count + this.capacity) % this.capacity;
    let bestSlot = start;
    for (let i = 0; i < this.count; i++) {
      const slot = (start + i) % this.capacity;
      if (this.cycles[slot]! <= targetCycle) {
        bestSlot = slot;
      } else {
        break;
      }
    }
    const mmioOffset = bestSlot * MMIO_REGISTER_COUNT;
    const sliceOffset = bestSlot * SNAPSHOT_WATCH_SLICE_BYTES;
    const duty = this.evseCpPwmDutyPermille[bestSlot]!;
    return {
      cycleCount: this.cycles[bestSlot]!,
      pc: this.pcs[bestSlot]!,
      mmioRegisters: this.mmioBlocks.slice(mmioOffset, mmioOffset + MMIO_REGISTER_COUNT),
      cpVoltageMv: this.cpVoltageMv[bestSlot]!,
      evCpVoltageMv: this.evCpVoltageMv[bestSlot]!,
      ppVoltageMv: this.ppVoltageMv[bestSlot]!,
      currentMa: this.currentMa[bestSlot]!,
      tempC: this.tempC[bestSlot]!,
      evseCpPwmDutyPermille: duty < 0 ? null : duty,
      pinMask: this.pinMasks[bestSlot]!,
      plantFlags: this.plantFlags[bestSlot]!,
      reason: this.reasons[bestSlot]! as SnapshotReason,
      watchSliceData: this.watchSlice.slice(sliceOffset, sliceOffset + SNAPSHOT_WATCH_SLICE_BYTES),
    };
  }
}
