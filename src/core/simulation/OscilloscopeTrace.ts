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

  private frameStartCycle = 0;
  private currentMask = 0;
  private transCount = 0;

  reset(initialMask = 0, startCycle = 0): void {
    this.beginFrame(startCycle, initialMask);
  }

  beginFrame(startCycle: number, initialMask: number): void {
    this.frameStartCycle = startCycle;
    this.currentMask = initialMask;
    this.transCount = 0;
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

  finishFrame(endCycle: number, initialMaskForFrame: number): {
    frameStartCycle: number;
    frameEndCycle: number;
    scopeBuffer: ArrayBuffer;
  } {
    const startCycle = this.frameStartCycle;
    const totalCycles = Math.max(0, Math.floor(endCycle - startCycle));
    if (totalCycles === 0) {
      this.frameStartCycle = endCycle;
      this.transCount = 0;
      return {
        frameStartCycle: startCycle,
        frameEndCycle: endCycle,
        scopeBuffer: new ArrayBuffer(0),
      };
    }

    const bucketCount = Math.min(OSCILLOSCOPE_BUCKETS_PER_FRAME, totalCycles);
    this.minMasks.fill(0xff, 0, bucketCount);
    this.maxMasks.fill(0, 0, bucketCount);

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

    const scopeBuffer = new ArrayBuffer(bucketCount * 2);
    const out = new Uint8Array(scopeBuffer);
    for (let i = 0; i < bucketCount; i++) {
      out[i * 2] = this.minMasks[i]!;
      out[i * 2 + 1] = this.maxMasks[i]!;
    }

    this.frameStartCycle = endCycle;
    this.transCount = 0;
    return {
      frameStartCycle: startCycle,
      frameEndCycle: endCycle,
      scopeBuffer,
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

export type SnapshotReason =
  | typeof SNAPSHOT_REASON_GPIO
  | typeof SNAPSHOT_REASON_BREAKPOINT
  | typeof SNAPSHOT_REASON_STEP
  | typeof SNAPSHOT_REASON_HALTED
  | typeof SNAPSHOT_REASON_FAULT
  | typeof SNAPSHOT_REASON_AUX
  | typeof SNAPSHOT_REASON_UART_TX;

export interface SnapshotRingSummary {
  cycleCount: number;
  pc: number;
  gpioOut: number;
  reason: SnapshotReason;
}

export interface SnapshotRecordInput {
  cycleCount: number;
  pc: number;
  sysRstSr: number;
  sysCycleLo: number;
  sysCycleHi: number;
  gpioDir: number;
  gpioOut: number;
  gpioIn: number;
  uart0Sr: number;
  pinMask: number;
  reason: SnapshotReason;
}

export interface SnapshotRingEntry {
  cycleCount: number;
  pc: number;
  sysRstSr: number;
  sysCycleLo: number;
  sysCycleHi: number;
  gpioDir: number;
  gpioOut: number;
  gpioIn: number;
  uart0Sr: number;
  pinMask: number;
  reason: SnapshotReason;
  watchSliceData: Uint8Array;
}

/**
 * Fixed-capacity Zero-GC event snapshot ring buffer backed by pre-allocated TypedArrays.
 */
export class SnapshotRingBuffer {
  private readonly capacity: number;
  private readonly cycles: Float64Array;
  private readonly pcs: Uint32Array;
  private readonly sysRstSr: Uint32Array;
  private readonly sysCycleLo: Uint32Array;
  private readonly sysCycleHi: Uint32Array;
  private readonly gpioDir: Uint32Array;
  private readonly gpioOut: Uint32Array;
  private readonly gpioIn: Uint32Array;
  private readonly uart0Sr: Uint32Array;
  private readonly pinMasks: Uint8Array;
  private readonly reasons: Uint8Array;
  private readonly watchSlice: Uint8Array;

  private head = 0;
  private count = 0;

  constructor(capacity = SNAPSHOT_RING_CAPACITY) {
    this.capacity = capacity;
    this.cycles = new Float64Array(capacity);
    this.pcs = new Uint32Array(capacity);
    this.sysRstSr = new Uint32Array(capacity);
    this.sysCycleLo = new Uint32Array(capacity);
    this.sysCycleHi = new Uint32Array(capacity);
    this.gpioDir = new Uint32Array(capacity);
    this.gpioOut = new Uint32Array(capacity);
    this.gpioIn = new Uint32Array(capacity);
    this.uart0Sr = new Uint32Array(capacity);
    this.pinMasks = new Uint8Array(capacity);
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
  ): void {
    const slot = this.head;
    this.cycles[slot] = input.cycleCount;
    this.pcs[slot] = input.pc >>> 0;
    this.sysRstSr[slot] = input.sysRstSr >>> 0;
    this.sysCycleLo[slot] = input.sysCycleLo >>> 0;
    this.sysCycleHi[slot] = input.sysCycleHi >>> 0;
    this.gpioDir[slot] = input.gpioDir >>> 0;
    this.gpioOut[slot] = input.gpioOut >>> 0;
    this.gpioIn[slot] = input.gpioIn >>> 0;
    this.uart0Sr[slot] = input.uart0Sr >>> 0;
    this.pinMasks[slot] = input.pinMask & 0xff;
    this.reasons[slot] = input.reason & 0xff;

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
        gpioOut: this.gpioOut[slot]!,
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
    const sliceOffset = bestSlot * SNAPSHOT_WATCH_SLICE_BYTES;
    return {
      cycleCount: this.cycles[bestSlot]!,
      pc: this.pcs[bestSlot]!,
      sysRstSr: this.sysRstSr[bestSlot]!,
      sysCycleLo: this.sysCycleLo[bestSlot]!,
      sysCycleHi: this.sysCycleHi[bestSlot]!,
      gpioDir: this.gpioDir[bestSlot]!,
      gpioOut: this.gpioOut[bestSlot]!,
      gpioIn: this.gpioIn[bestSlot]!,
      uart0Sr: this.uart0Sr[bestSlot]!,
      pinMask: this.pinMasks[bestSlot]!,
      reason: this.reasons[bestSlot]! as SnapshotReason,
      watchSliceData: this.watchSlice.slice(sliceOffset, sliceOffset + SNAPSHOT_WATCH_SLICE_BYTES),
    };
  }
}
