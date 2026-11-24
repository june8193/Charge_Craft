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

export type HardFaultKind =
  | 'unmapped_access'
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

  pc = FLASH_BASE;
  entryPoint = FLASH_BASE;
  cycleCount = 0;

  halted = false;
  ebreakHit = false;
  ecallHit = false;
  faultKind: HardFaultKind | null = null;
  faultAddress = 0;
  faultPc = 0;

  private readonly peripherals: PeripheralBus;
  private mtvec = 0;
  private mcause = 0;
  private activeIrqStack: Array<{ returnPc: number; priority: number; prevMcause: number }> = [];

  constructor(peripherals: PeripheralBus) {
    this.peripherals = peripherals;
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

  private readCsr(csr: number): number {
    if (csr === 0x305) {
      return this.mtvec >>> 0;
    }
    if (csr === 0x342) {
      return this.mcause >>> 0;
    }
    return 0;
  }

  private writeCsr(csr: number, val: number): void {
    const uval = val >>> 0;
    if (csr === 0x305) {
      this.mtvec = uval;
    } else if (csr === 0x342) {
      this.mcause = uval;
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

  private readMem(addr: number, size: 1 | 2 | 4): number {
    const u = addr >>> 0;
    if (u >= SRAM_BASE && u + size <= SRAM_END) {
      return this.readDataView(this.sramView, this.sramBytes, u - SRAM_BASE, size);
    }
    if (u >= FLASH_BASE && u + size <= FLASH_END) {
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
        if (funct3 === 1 || funct3 === 2 || funct3 === 3) {
          const oldVal = this.readCsr(imm12);
          const src = this.regs[rs1] >>> 0;
          if (funct3 === 1) {
            this.writeCsr(imm12, src);
          } else if (funct3 === 2 && rs1 !== 0) {
            this.writeCsr(imm12, oldVal | src);
          } else if (funct3 === 3 && rs1 !== 0) {
            this.writeCsr(imm12, oldVal & ~src);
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
