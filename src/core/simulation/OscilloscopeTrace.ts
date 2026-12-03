import { DEFAULT_CP_VOLTAGE_MV, DEFAULT_PP_VOLTAGE_MV } from './MemoryMap';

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
  cpVoltageMv: number;
  ppVoltageMv: number;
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
  cpVoltageMv: number;
  ppVoltageMv: number;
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
  private readonly adc0Cr: Uint32Array;
  private readonly adc0Sr: Uint32Array;
  private readonly adc0Dr: Uint32Array;
  private readonly irqCtrlIer: Uint32Array;
  private readonly irqCtrlIpr: Uint32Array;
  private readonly irqCtrlPrio0: Uint32Array;
  private readonly irqCtrlGie: Uint32Array;
  private readonly tim0Cr: Uint32Array;
  private readonly tim0Psc: Uint32Array;
  private readonly tim0Arr: Uint32Array;
  private readonly tim0Ccr: Uint32Array;
  private readonly tim0Sr: Uint32Array;
  private readonly tim0Ier: Uint32Array;
  private readonly tim0Cnt: Uint32Array;
  private readonly cpVoltageMv: Int32Array;
  private readonly ppVoltageMv: Int32Array;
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
    this.adc0Cr = new Uint32Array(capacity);
    this.adc0Sr = new Uint32Array(capacity);
    this.adc0Dr = new Uint32Array(capacity);
    this.irqCtrlIer = new Uint32Array(capacity);
    this.irqCtrlIpr = new Uint32Array(capacity);
    this.irqCtrlPrio0 = new Uint32Array(capacity);
    this.irqCtrlGie = new Uint32Array(capacity);
    this.tim0Cr = new Uint32Array(capacity);
    this.tim0Psc = new Uint32Array(capacity);
    this.tim0Arr = new Uint32Array(capacity);
    this.tim0Ccr = new Uint32Array(capacity);
    this.tim0Sr = new Uint32Array(capacity);
    this.tim0Ier = new Uint32Array(capacity);
    this.tim0Cnt = new Uint32Array(capacity);
    this.cpVoltageMv = new Int32Array(capacity);
    this.ppVoltageMv = new Int32Array(capacity);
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
    this.adc0Cr[slot] = input.adc0Cr >>> 0;
    this.adc0Sr[slot] = input.adc0Sr >>> 0;
    this.adc0Dr[slot] = input.adc0Dr >>> 0;
    this.irqCtrlIer[slot] = input.irqCtrlIer >>> 0;
    this.irqCtrlIpr[slot] = input.irqCtrlIpr >>> 0;
    this.irqCtrlPrio0[slot] = input.irqCtrlPrio0 >>> 0;
    this.irqCtrlGie[slot] = input.irqCtrlGie >>> 0;
    this.tim0Cr[slot] = input.tim0Cr >>> 0;
    this.tim0Psc[slot] = input.tim0Psc >>> 0;
    this.tim0Arr[slot] = input.tim0Arr >>> 0;
    this.tim0Ccr[slot] = input.tim0Ccr >>> 0;
    this.tim0Sr[slot] = input.tim0Sr >>> 0;
    this.tim0Ier[slot] = input.tim0Ier >>> 0;
    this.tim0Cnt[slot] = input.tim0Cnt >>> 0;
    this.cpVoltageMv[slot] = input.cpVoltageMv | 0;
    this.ppVoltageMv[slot] = input.ppVoltageMv | 0;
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
      adc0Cr: this.adc0Cr[bestSlot]!,
      adc0Sr: this.adc0Sr[bestSlot]!,
      adc0Dr: this.adc0Dr[bestSlot]!,
      irqCtrlIer: this.irqCtrlIer[bestSlot]!,
      irqCtrlIpr: this.irqCtrlIpr[bestSlot]!,
      irqCtrlPrio0: this.irqCtrlPrio0[bestSlot]!,
      irqCtrlGie: this.irqCtrlGie[bestSlot]!,
      tim0Cr: this.tim0Cr[bestSlot]!,
      tim0Psc: this.tim0Psc[bestSlot]!,
      tim0Arr: this.tim0Arr[bestSlot]!,
      tim0Ccr: this.tim0Ccr[bestSlot]!,
      tim0Sr: this.tim0Sr[bestSlot]!,
      tim0Ier: this.tim0Ier[bestSlot]!,
      tim0Cnt: this.tim0Cnt[bestSlot]!,
      cpVoltageMv: this.cpVoltageMv[bestSlot]!,
      ppVoltageMv: this.ppVoltageMv[bestSlot]!,
      pinMask: this.pinMasks[bestSlot]!,
      reason: this.reasons[bestSlot]! as SnapshotReason,
      watchSliceData: this.watchSlice.slice(sliceOffset, sliceOffset + SNAPSHOT_WATCH_SLICE_BYTES),
    };
  }
}
