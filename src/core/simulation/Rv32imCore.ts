import {
  FLASH_BASE,
  FLASH_END,
  FLASH_SIZE,
  MMIO_BASE,
  MMIO_END,
  SRAM_BASE,
  SRAM_END,
  SRAM_SIZE,
} from './MemoryMap';
import type { PeripheralBus } from './Peripherals';
import {
  faddF32,
  fclassF32,
  fcmpF32,
  fcvtFromIntF32,
  fcvtToIntF32,
  fdivF32,
  fmaF32,
  fminmaxF32,
  fmulF32,
  fsgnjF32,
  fsqrtF32,
  type RoundingMode,
} from './Rv32fMath';

export type HardFaultKind =
  | 'unmapped_access'
  | 'unaligned_access'
  | 'flash_write'
  | 'sram_exec'
  | 'unmapped_fetch'
  | 'misaligned_fetch'
  | 'mmio_unmapped'
  | 'mmio_unaligned'
  | 'illegal_instruction';

export interface CoreStepOutcome {
  status: 'running' | 'halted' | 'fault';
  cyclesExecuted: number;
}

function signExtend(value: number, bits: number): number {
  const shift = 32 - bits;
  return (value << shift) >> shift;
}

function mulhu32(a: number, b: number): number {
  const ua = a >>> 0;
  const ub = b >>> 0;
  const aLo = ua & 0xffff;
  const aHi = ua >>> 16;
  const bLo = ub & 0xffff;
  const bHi = ub >>> 16;
  const lo = aLo * bLo;
  const mid1 = aHi * bLo + (lo >>> 16);
  const mid2 = aLo * bHi + (mid1 & 0xffff);
  return (aHi * bHi + (mid1 >>> 16) + (mid2 >>> 16)) >>> 0;
}

function mulh32(a: number, b: number): number {
  const sa = a | 0;
  const sb = b | 0;
  const ua = a >>> 0;
  const ub = b >>> 0;
  return (mulhu32(ua, ub) - (sa < 0 ? ub : 0) - (sb < 0 ? ua : 0)) >>> 0;
}

function mulhsu32(a: number, b: number): number {
  const sa = a | 0;
  const ub = b >>> 0;
  return (mulhu32(a >>> 0, ub) - (sa < 0 ? ub : 0)) >>> 0;
}

export class Rv32imCore {
  readonly flashBytes = new Uint8Array(FLASH_SIZE);
  readonly sramBytes = new Uint8Array(SRAM_SIZE);
  private readonly flashView = new DataView(this.flashBytes.buffer);
  private readonly sramView = new DataView(this.sramBytes.buffer);
  readonly regs = new Uint32Array(32);
  readonly fregs = new Uint32Array(32);

  pc = FLASH_BASE;
  entryPoint = FLASH_BASE;
  cycleCount = 0;
  fcsr = 0;

  halted = false;
  ebreakHit = false;
  ecallHit = false;
  faultKind: HardFaultKind | null = null;
  faultAddress = 0;
  faultPc = 0;

  private readonly peripherals: PeripheralBus;
  private strictAlignment = false;
  private mtvec = 0;
  private mcause = 0;
  private mstatus = 0;
  private activeIrqStack: Array<{ returnPc: number; priority: number; prevMcause: number }> = [];

  constructor(peripherals: PeripheralBus) {
    this.peripherals = peripherals;
  }

  setStrictAlignment(enabled: boolean): void {
    this.strictAlignment = enabled;
  }

  clearMemory(): void {
    this.flashBytes.fill(0);
    this.sramBytes.fill(0);
  }

  loadSegment(paddr: number, data: Uint8Array): void {
    if (data.length === 0) {
      return;
    }
    const addr = paddr >>> 0;
    if (addr >= FLASH_BASE && addr + data.length <= FLASH_END) {
      this.flashBytes.set(data, addr - FLASH_BASE);
    } else if (addr >= SRAM_BASE && addr + data.length <= SRAM_END) {
      this.sramBytes.set(data, addr - SRAM_BASE);
    }
  }

  getFaultState(): { kind: HardFaultKind; pc: number; faultAddress: number } | null {
    if (this.faultKind === null) {
      return null;
    }
    return {
      kind: this.faultKind,
      pc: this.faultPc,
      faultAddress: this.faultAddress,
    };
  }

  peekInstruction(addr: number): number | null {
    const pc = addr >>> 0;
    if ((pc & 3) !== 0 || pc < FLASH_BASE || pc + 4 > FLASH_END) {
      return null;
    }
    return this.flashView.getUint32(pc - FLASH_BASE, true);
  }

  readMemoryBytes(addr: number, size: number): Uint8Array | null {
    if (size <= 0) {
      return new Uint8Array(0);
    }
    const u = addr >>> 0;
    if (u >= SRAM_BASE && u + size <= SRAM_END) {
      const off = u - SRAM_BASE;
      return this.sramBytes.slice(off, off + size);
    }
    if (u >= FLASH_BASE && u + size <= FLASH_END) {
      const off = u - FLASH_BASE;
      return this.flashBytes.slice(off, off + size);
    }
    return null;
  }

  copyMemoryBytes(addr: number, dest: Uint8Array, destOffset: number, size: number): boolean {
    if (size <= 0) {
      return true;
    }
    const u = addr >>> 0;
    if (u >= SRAM_BASE && u + size <= SRAM_END) {
      const off = u - SRAM_BASE;
      dest.set(this.sramBytes.subarray(off, off + size), destOffset);
      return true;
    }
    if (u >= FLASH_BASE && u + size <= FLASH_END) {
      const off = u - FLASH_BASE;
      dest.set(this.flashBytes.subarray(off, off + size), destOffset);
      return true;
    }
    return false;
  }

  reset(entryPoint = this.entryPoint): void {
    this.hardwareReset(entryPoint);
    this.cycleCount = 0;
  }

  hardwareReset(entryPoint = this.entryPoint): void {
    this.entryPoint = entryPoint >>> 0;
    this.regs.fill(0);
    this.fregs.fill(0);
    this.sramBytes.fill(0);
    this.pc = this.entryPoint;
    this.halted = false;
    this.ebreakHit = false;
    this.ecallHit = false;
    this.faultKind = null;
    this.faultAddress = 0;
    this.faultPc = 0;
    this.mtvec = 0;
    this.mcause = 0;
    this.mstatus = 0;
    this.fcsr = 0;
    this.activeIrqStack = [];
  }

  private getActiveIrqPriority(): number | null {
    if (this.activeIrqStack.length === 0) {
      return null;
    }
    return this.activeIrqStack[this.activeIrqStack.length - 1]!.priority;
  }

  private checkAndDispatchIrq(): void {
    if (this.mtvec === 0) {
      return;
    }
    const pending = this.peripherals.getHighestPendingIrq(this.getActiveIrqPriority());
    if (!pending) {
      return;
    }
    this.activeIrqStack.push({
      returnPc: this.pc >>> 0,
      priority: pending.priority,
      prevMcause: this.mcause >>> 0,
    });
    this.mcause = (0x80000000 | (pending.irq & 0x1f)) >>> 0;
    this.pc = this.mtvec >>> 0;
  }

  private readonly csrHandlers: Record<
    number,
    { fp?: boolean; read: () => number; write: (val: number) => void }
  > = {
    0x001: {
      fp: true,
      read: () => this.fcsr & 0x1f,
      write: (v) => {
        this.fcsr = (this.fcsr & 0xe0) | (v & 0x1f);
        this.markFpuDirty();
      },
    },
    0x002: {
      fp: true,
      read: () => (this.fcsr >>> 5) & 0x7,
      write: (v) => {
        this.fcsr = (this.fcsr & 0x1f) | ((v & 0x7) << 5);
        this.markFpuDirty();
      },
    },
    0x003: {
      fp: true,
      read: () => this.fcsr & 0xff,
      write: (v) => {
        this.fcsr = v & 0xff;
        this.markFpuDirty();
      },
    },
    0x300: {
      read: () => this.mstatus >>> 0,
      write: (v) => {
        this.mstatus = v >>> 0;
      },
    },
    0x305: {
      read: () => this.mtvec >>> 0,
      write: (v) => {
        this.mtvec = v >>> 0;
      },
    },
    0x342: {
      read: () => this.mcause >>> 0,
      write: (v) => {
        this.mcause = v >>> 0;
      },
    },
  };

  private isFpuEnabled(): boolean {
    return (this.mstatus & 0x6000) !== 0;
  }

  private markFpuDirty(): void {
    this.mstatus = (this.mstatus | 0x6000) >>> 0;
  }

  private requireRoundingMode(rmField: number, pc: number): RoundingMode | null {
    const rm = rmField === 7 ? (this.fcsr >>> 5) & 0x7 : rmField;
    if (rm > 4) {
      this.triggerFault('illegal_instruction', pc);
      return null;
    }
    return rm as RoundingMode;
  }

  private commitFpResult(rd: number, bits: number, flags: number): void {
    this.fregs[rd] = bits >>> 0;
    this.fcsr = (this.fcsr | (flags & 0x1f)) & 0xff;
    this.markFpuDirty();
  }

  private commitIntFpResult(rd: number, value: number, flags: number): void {
    if (rd !== 0) {
      this.regs[rd] = value >>> 0;
    }
    if (flags !== 0) {
      this.fcsr = (this.fcsr | (flags & 0x1f)) & 0xff;
      this.markFpuDirty();
    }
  }

  private triggerFault(kind: HardFaultKind, addr: number): void {
    this.faultKind = kind;
    this.faultAddress = addr >>> 0;
    this.faultPc = this.pc >>> 0;
    this.halted = true;
  }

  private readDataView(view: DataView, bytes: Uint8Array, offset: number, size: 1 | 2 | 4): number {
    if (size === 1) {
      return bytes[offset];
    }
    if (size === 2) {
      return view.getUint16(offset, true);
    }
    return view.getUint32(offset, true);
  }

  private writeDataView(
    view: DataView,
    bytes: Uint8Array,
    offset: number,
    size: 1 | 2 | 4,
    val: number,
  ): void {
    if (size === 1) {
      bytes[offset] = val & 0xff;
    } else if (size === 2) {
      view.setUint16(offset, val & 0xffff, true);
    } else {
      view.setUint32(offset, val >>> 0, true);
    }
  }

  private hasAlignmentFault(addr: number, size: 1 | 2 | 4): boolean {
    if (this.strictAlignment && size > 1 && (addr & (size - 1)) !== 0) {
      this.triggerFault('unaligned_access', addr);
      return true;
    }
    return false;
  }

  private readMem(addr: number, size: 1 | 2 | 4): number {
    const u = addr >>> 0;
    if (u >= SRAM_BASE && u + size <= SRAM_END) {
      if (this.hasAlignmentFault(u, size)) return 0;
      return this.readDataView(this.sramView, this.sramBytes, u - SRAM_BASE, size);
    }
    if (u >= FLASH_BASE && u + size <= FLASH_END) {
      if (this.hasAlignmentFault(u, size)) return 0;
      return this.readDataView(this.flashView, this.flashBytes, u - FLASH_BASE, size);
    }
    if (u >= MMIO_BASE && u + size <= MMIO_END) {
      if (size !== 4 || (u & 3) !== 0) {
        this.triggerFault('mmio_unaligned', u);
        return 0;
      }
      this.peripherals.setCycleCount(this.cycleCount);
      const res = this.peripherals.read32(u);
      if (!res.ok) {
        this.triggerFault('mmio_unmapped', u);
        return 0;
      }
      return res.value >>> 0;
    }
    this.triggerFault('unmapped_access', u);
    return 0;
  }

  private writeMem(addr: number, size: 1 | 2 | 4, val: number): void {
    const u = addr >>> 0;
    if (u >= SRAM_BASE && u + size <= SRAM_END) {
      if (this.hasAlignmentFault(u, size)) return;
      this.writeDataView(this.sramView, this.sramBytes, u - SRAM_BASE, size, val);
      return;
    }
    if (u >= FLASH_BASE && u + size <= FLASH_END) {
      this.triggerFault('flash_write', u);
      return;
    }
    if (u >= MMIO_BASE && u + size <= MMIO_END) {
      if (size !== 4 || (u & 3) !== 0) {
        this.triggerFault('mmio_unaligned', u);
        return;
      }
      this.peripherals.setCycleCount(this.cycleCount);
      if (!this.peripherals.write32(u, val >>> 0)) {
        this.triggerFault('mmio_unmapped', u);
      }
      return;
    }
    this.triggerFault('unmapped_access', u);
  }

  step(maxCycles: number): CoreStepOutcome {
    let executed = 0;
    while (executed < maxCycles && !this.halted) {
      this.stepOne();
      if (this.faultKind !== null) {
        return { status: 'fault', cyclesExecuted: executed };
      }
      executed++;
      this.cycleCount++;
      if (this.halted) {
        return { status: 'halted', cyclesExecuted: executed };
      }
    }
    if (this.faultKind !== null) {
      return { status: 'fault', cyclesExecuted: executed };
    }
    return {
      status: this.halted ? 'halted' : 'running',
      cyclesExecuted: executed,
    };
  }

  private stepOne(): void {
    this.peripherals.setCycleCount(this.cycleCount);
    this.checkAndDispatchIrq();
    const pc = this.pc >>> 0;
    if ((pc & 3) !== 0) {
      this.triggerFault('misaligned_fetch', pc);
      return;
    }
    if (pc >= SRAM_BASE && pc < SRAM_END) {
      this.triggerFault('sram_exec', pc);
      return;
    }
    if (pc < FLASH_BASE || pc + 4 > FLASH_END) {
      this.triggerFault('unmapped_fetch', pc);
      return;
    }

    const insn = this.flashView.getUint32(pc - FLASH_BASE, true);
    const opcode = insn & 0x7f;
    const rd = (insn >>> 7) & 0x1f;
    const funct3 = (insn >>> 12) & 0x7;
    const rs1 = (insn >>> 15) & 0x1f;
    const rs2 = (insn >>> 20) & 0x1f;
    const funct7 = (insn >>> 25) & 0x7f;

    let nextPc = (pc + 4) >>> 0;

    switch (opcode) {
      case 0x37: {
        // LUI
        if (rd !== 0) {
          this.regs[rd] = (insn & 0xfffff000) >>> 0;
        }
        break;
      }
      case 0x17: {
        // AUIPC
        if (rd !== 0) {
          this.regs[rd] = (pc + (insn & 0xfffff000)) >>> 0;
        }
        break;
      }
      case 0x6f: {
        // JAL
        const imm =
          ((insn & 0x80000000) >> 11) |
          (insn & 0xff000) |
          ((insn >>> 9) & 0x800) |
          ((insn >>> 20) & 0x7fe);
        if (rd !== 0) {
          this.regs[rd] = nextPc;
        }
        nextPc = (pc + imm) >>> 0;
        break;
      }
      case 0x67: {
        // JALR
        const imm = signExtend(insn >>> 20, 12);
        const target = (this.regs[rs1] + imm) & ~1;
        if (rd !== 0) {
          this.regs[rd] = nextPc;
        }
        nextPc = target >>> 0;
        break;
      }
      case 0x63: {
        // BRANCH
        const imm =
          ((insn & 0x80000000) >> 19) |
          ((insn & 0x80) << 4) |
          ((insn >>> 20) & 0x7e0) |
          ((insn >>> 7) & 0x1e);
        const a = this.regs[rs1];
        const b = this.regs[rs2];
        let take = false;
        switch (funct3) {
          case 0:
            take = a === b;
            break;
          case 1:
            take = a !== b;
            break;
          case 4:
            take = (a | 0) < (b | 0);
            break;
          case 5:
            take = (a | 0) >= (b | 0);
            break;
          case 6:
            take = (a >>> 0) < (b >>> 0);
            break;
          case 7:
            take = (a >>> 0) >= (b >>> 0);
            break;
          default:
            this.triggerFault('illegal_instruction', pc);
            return;
        }
        if (take) {
          nextPc = (pc + imm) >>> 0;
        }
        break;
      }
      case 0x03: {
        // LOAD
        const imm = signExtend(insn >>> 20, 12);
        const addr = (this.regs[rs1] + imm) >>> 0;
        let val = 0;
        switch (funct3) {
          case 0:
            val = signExtend(this.readMem(addr, 1), 8) >>> 0;
            break;
          case 1:
            val = signExtend(this.readMem(addr, 2), 16) >>> 0;
            break;
          case 2:
            val = this.readMem(addr, 4);
            break;
          case 4:
            val = this.readMem(addr, 1) >>> 0;
            break;
          case 5:
            val = this.readMem(addr, 2) >>> 0;
            break;
          default:
            this.triggerFault('illegal_instruction', pc);
            return;
        }
        if (this.faultKind !== null) {
          return;
        }
        if (rd !== 0) {
          this.regs[rd] = val;
        }
        break;
      }
      case 0x23: {
        // STORE
        const imm = signExtend(((insn >>> 20) & 0xfe0) | ((insn >>> 7) & 0x1f), 12);
        const addr = (this.regs[rs1] + imm) >>> 0;
        const val = this.regs[rs2];
        switch (funct3) {
          case 0:
            this.writeMem(addr, 1, val);
            break;
          case 1:
            this.writeMem(addr, 2, val);
            break;
          case 2:
            this.writeMem(addr, 4, val);
            break;
          default:
            this.triggerFault('illegal_instruction', pc);
            return;
        }
        if (this.faultKind !== null) {
          return;
        }
        break;
      }
      case 0x13: {
        // OP-IMM
        const imm = signExtend(insn >>> 20, 12);
        const a = this.regs[rs1];
        const shamt = rs2;
        let res = 0;
        switch (funct3) {
          case 0:
            res = (a + imm) >>> 0;
            break;
          case 2:
            res = (a | 0) < imm ? 1 : 0;
            break;
          case 3:
            res = (a >>> 0) < (imm >>> 0) ? 1 : 0;
            break;
          case 4:
            res = (a ^ imm) >>> 0;
            break;
          case 6:
            res = (a | imm) >>> 0;
            break;
          case 7:
            res = (a & imm) >>> 0;
            break;
          case 1:
            res = (a << shamt) >>> 0;
            break;
          case 5:
            res = (insn & 0x40000000) !== 0 ? ((a | 0) >> shamt) >>> 0 : a >>> shamt;
            break;
        }
        if (rd !== 0) {
          this.regs[rd] = res;
        }
        break;
      }
      case 0x33: {
        // OP (RV32I + RV32M)
        const a = this.regs[rs1];
        const b = this.regs[rs2];
        let res = 0;
        if (funct7 === 0x01) {
          // RV32M
          const sa = a | 0;
          const sb = b | 0;
          const ua = a >>> 0;
          const ub = b >>> 0;
          switch (funct3) {
            case 0: // MUL
              res = Math.imul(sa, sb) >>> 0;
              break;
            case 1: // MULH
              res = mulh32(sa, sb);
              break;
            case 2: // MULHSU
              res = mulhsu32(sa, ub);
              break;
            case 3: // MULHU
              res = mulhu32(ua, ub);
              break;
            case 4: // DIV
              if (sb === 0) {
                res = 0xffffffff;
              } else if (sa === -0x80000000 && sb === -1) {
                res = 0x80000000;
              } else {
                res = ((sa / sb) | 0) >>> 0;
              }
              break;
            case 5: // DIVU
              res = ub === 0 ? 0xffffffff : ((ua / ub) >>> 0);
              break;
            case 6: // REM
              if (sb === 0) {
                res = ua;
              } else if (sa === -0x80000000 && sb === -1) {
                res = 0;
              } else {
                res = (sa % sb) >>> 0;
              }
              break;
            case 7: // REMU
              res = ub === 0 ? ua : ((ua % ub) >>> 0);
              break;
          }
        } else {
          const shamt = b & 0x1f;
          switch (funct3) {
            case 0:
              res = funct7 === 0x20 ? (a - b) >>> 0 : (a + b) >>> 0;
              break;
            case 1:
              res = (a << shamt) >>> 0;
              break;
            case 2:
              res = (a | 0) < (b | 0) ? 1 : 0;
              break;
            case 3:
              res = (a >>> 0) < (b >>> 0) ? 1 : 0;
              break;
            case 4:
              res = (a ^ b) >>> 0;
              break;
            case 5:
              res = funct7 === 0x20 ? ((a | 0) >> shamt) >>> 0 : a >>> shamt;
              break;
            case 6:
              res = (a | b) >>> 0;
              break;
            case 7:
              res = (a & b) >>> 0;
              break;
          }
        }
        if (rd !== 0) {
          this.regs[rd] = res;
        }
        break;
      }
      case 0x0f: {
        // FENCE -> NOP
        break;
      }
      case 0x07: {
        // LOAD-FP (RV32F: FLW)
        if (!this.isFpuEnabled() || funct3 !== 2) {
          this.triggerFault('illegal_instruction', pc);
          return;
        }
        const imm = signExtend(insn >>> 20, 12);
        const addr = (this.regs[rs1] + imm) >>> 0;
        const val = this.readMem(addr, 4);
        if (this.faultKind !== null) {
          return;
        }
        this.fregs[rd] = val >>> 0;
        this.markFpuDirty();
        break;
      }
      case 0x27: {
        // STORE-FP (RV32F: FSW)
        if (!this.isFpuEnabled() || funct3 !== 2) {
          this.triggerFault('illegal_instruction', pc);
          return;
        }
        const imm = signExtend(((insn >>> 20) & 0xfe0) | ((insn >>> 7) & 0x1f), 12);
        const addr = (this.regs[rs1] + imm) >>> 0;
        this.writeMem(addr, 4, this.fregs[rs2]);
        if (this.faultKind !== null) {
          return;
        }
        break;
      }
      case 0x43:
      case 0x47:
      case 0x4b:
      case 0x4f: {
        // FMADD.S / FMSUB.S / FNMSUB.S / FNMADD.S
        const fmt = funct7 & 0x3;
        if (!this.isFpuEnabled() || fmt !== 0) {
          this.triggerFault('illegal_instruction', pc);
          return;
        }
        const rm = this.requireRoundingMode(funct3, pc);
        if (rm === null) return;
        const rs3 = (insn >>> 27) & 0x1f;
        const negProd = opcode === 0x4b || opcode === 0x4f;
        const negC = opcode === 0x47 || opcode === 0x4f;
        const res = fmaF32(this.fregs[rs1], this.fregs[rs2], this.fregs[rs3], rm, negProd, negC);
        this.commitFpResult(rd, res.bits, res.flags);
        break;
      }
      case 0x53: {
        // OP-FP (RV32F)
        if (!this.isFpuEnabled()) {
          this.triggerFault('illegal_instruction', pc);
          return;
        }
        if (funct7 === 0x00 || funct7 === 0x04 || funct7 === 0x08 || funct7 === 0x0c) {
          const rm = this.requireRoundingMode(funct3, pc);
          if (rm === null) return;
          const a = this.fregs[rs1];
          const b = this.fregs[rs2];
          const res =
            funct7 === 0x00
              ? faddF32(a, b, rm, false)
              : funct7 === 0x04
                ? faddF32(a, b, rm, true)
                : funct7 === 0x08
                  ? fmulF32(a, b, rm)
                  : fdivF32(a, b, rm);
          this.commitFpResult(rd, res.bits, res.flags);
          break;
        }
        if (funct7 === 0x2c && rs2 === 0) {
          const rm = this.requireRoundingMode(funct3, pc);
          if (rm === null) return;
          const res = fsqrtF32(this.fregs[rs1], rm);
          this.commitFpResult(rd, res.bits, res.flags);
          break;
        }
        if (funct7 === 0x10 && (funct3 === 0 || funct3 === 1 || funct3 === 2)) {
          // FSGNJ.S / FSGNJN.S / FSGNJX.S
          const mode = funct3 === 0 ? 'copy' : funct3 === 1 ? 'negate' : 'xor';
          const bits = fsgnjF32(this.fregs[rs1], this.fregs[rs2], mode);
          this.commitFpResult(rd, bits, 0);
          break;
        }
        if (funct7 === 0x14 && (funct3 === 0 || funct3 === 1)) {
          // FMIN.S / FMAX.S
          const res = fminmaxF32(this.fregs[rs1], this.fregs[rs2], funct3 === 1);
          this.commitFpResult(rd, res.bits, res.flags);
          break;
        }
        if (funct7 === 0x50 && (funct3 === 0 || funct3 === 1 || funct3 === 2)) {
          // FLE.S / FLT.S / FEQ.S
          const op = funct3 === 2 ? 'eq' : funct3 === 1 ? 'lt' : 'le';
          const res = fcmpF32(this.fregs[rs1], this.fregs[rs2], op);
          this.commitIntFpResult(rd, res.value, res.flags);
          break;
        }
        if (funct7 === 0x60 && (rs2 === 0 || rs2 === 1)) {
          // FCVT.W.S / FCVT.WU.S
          const rm = this.requireRoundingMode(funct3, pc);
          if (rm === null) return;
          const res = fcvtToIntF32(this.fregs[rs1], rm, rs2 === 1);
          this.commitIntFpResult(rd, res.value, res.flags);
          break;
        }
        if (funct7 === 0x68 && (rs2 === 0 || rs2 === 1)) {
          // FCVT.S.W / FCVT.S.WU
          const rm = this.requireRoundingMode(funct3, pc);
          if (rm === null) return;
          const res = fcvtFromIntF32(this.regs[rs1], rm, rs2 === 1);
          this.commitFpResult(rd, res.bits, res.flags);
          break;
        }
        if (funct7 === 0x70 && rs2 === 0 && funct3 === 1) {
          // FCLASS.S
          this.commitIntFpResult(rd, fclassF32(this.fregs[rs1]), 0);
          break;
        }
        if (funct7 === 0x70 && rs2 === 0 && funct3 === 0) {
          // FMV.X.W
          if (rd !== 0) {
            this.regs[rd] = this.fregs[rs1] >>> 0;
          }
          break;
        }
        if (funct7 === 0x78 && rs2 === 0 && funct3 === 0) {
          // FMV.W.X
          this.fregs[rd] = this.regs[rs1] >>> 0;
          this.markFpuDirty();
          break;
        }
        this.triggerFault('illegal_instruction', pc);
        return;
      }
      case 0x73: {
        // SYSTEM (ECALL / EBREAK / MRET / CSR*)
        const imm12 = insn >>> 20;
        if (funct3 === 0 && imm12 === 1) {
          this.ebreakHit = true;
          this.halted = true;
          return;
        }
        if (funct3 === 0 && imm12 === 0) {
          this.ecallHit = true;
          this.pc = nextPc;
          this.halted = true;
          return;
        }
        if (funct3 === 0 && imm12 === 0x302) {
          const frame = this.activeIrqStack.pop();
          if (!frame) {
            this.triggerFault('illegal_instruction', pc);
            return;
          }
          this.mcause = frame.prevMcause >>> 0;
          nextPc = frame.returnPc >>> 0;
          break;
        }
        if (
          funct3 === 1 ||
          funct3 === 2 ||
          funct3 === 3 ||
          funct3 === 5 ||
          funct3 === 6 ||
          funct3 === 7
        ) {
          const handler = this.csrHandlers[imm12];
          if (handler?.fp && !this.isFpuEnabled()) {
            this.triggerFault('illegal_instruction', pc);
            return;
          }
          const oldVal = handler ? handler.read() : 0;
          const isImm = funct3 >= 5;
          const src = isImm ? rs1 : this.regs[rs1] >>> 0;
          const op = funct3 & 0x3;
          if (handler) {
            if (op === 1) {
              handler.write(src);
            } else if (op === 2 && rs1 !== 0) {
              handler.write(oldVal | src);
            } else if (op === 3 && rs1 !== 0) {
              handler.write(oldVal & ~src);
            }
          }
          if (rd !== 0) {
            this.regs[rd] = oldVal >>> 0;
          }
          break;
        }
        this.triggerFault('illegal_instruction', pc);
        return;
      }
      default:
        this.triggerFault('illegal_instruction', pc);
        return;
    }

    this.regs[0] = 0;
    this.pc = nextPc;
  }
}
