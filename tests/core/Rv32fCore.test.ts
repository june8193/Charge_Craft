import { describe, expect, it } from 'vitest';
import { FLASH_BASE, SRAM_BASE } from '../../src/core/simulation/MemoryMap';
import { PeripheralBus } from '../../src/core/simulation/Peripherals';
import { Rv32imCore } from '../../src/core/simulation/Rv32imCore';

function encodeIType(opcode: number, rd: number, funct3: number, rs1: number, imm12: number): number {
  return (
    (((imm12 & 0xfff) << 20) |
      ((rs1 & 0x1f) << 15) |
      ((funct3 & 0x7) << 12) |
      ((rd & 0x1f) << 7) |
      (opcode & 0x7f)) >>>
    0
  );
}

function encodeSType(opcode: number, funct3: number, rs1: number, rs2: number, imm12: number): number {
  const immHi = (imm12 >>> 5) & 0x7f;
  const immLo = imm12 & 0x1f;
  return (
    ((immHi << 25) |
      ((rs2 & 0x1f) << 20) |
      ((rs1 & 0x1f) << 15) |
      ((funct3 & 0x7) << 12) |
      (immLo << 7) |
      (opcode & 0x7f)) >>>
    0
  );
}

function encodeRType(
  opcode: number,
  rd: number,
  funct3: number,
  rs1: number,
  rs2: number,
  funct7: number,
): number {
  return (
    (((funct7 & 0x7f) << 25) |
      ((rs2 & 0x1f) << 20) |
      ((rs1 & 0x1f) << 15) |
      ((funct3 & 0x7) << 12) |
      ((rd & 0x1f) << 7) |
      (opcode & 0x7f)) >>>
    0
  );
}

const EBREAK = 0x00100073;

function encodeR4Type(
  opcode: number,
  rd: number,
  rm: number,
  rs1: number,
  rs2: number,
  rs3: number,
  fmt = 0,
): number {
  return (
    (((rs3 & 0x1f) << 27) |
      ((fmt & 0x3) << 25) |
      ((rs2 & 0x1f) << 20) |
      ((rs1 & 0x1f) << 15) |
      ((rm & 0x7) << 12) |
      ((rd & 0x1f) << 7) |
      (opcode & 0x7f)) >>>
    0
  );
}

function f32ToBits(value: number): number {
  const buf = new ArrayBuffer(4);
  new DataView(buf).setFloat32(0, value, true);
  return new DataView(buf).getUint32(0, true);
}

function runWithFpuEnabled(insns: number[], init?: (core: Rv32imCore) => void): Rv32imCore {
  const bus = new PeripheralBus();
  const core = new Rv32imCore(bus);
  const prog = new Uint32Array([
    encodeIType(0x73, 0, 2, 31, 0x300), // csrrs x0, mstatus, x31 (x31 = 0x2000)
    ...insns,
    EBREAK,
  ]);
  core.loadSegment(FLASH_BASE, new Uint8Array(prog.buffer));
  core.reset(FLASH_BASE);
  core.regs[31] = 0x2000;
  init?.(core);
  const outcome = core.step(prog.length + 5);
  expect(outcome.status).toBe('halted');
  return core;
}

describe('Rv32imCore RV32F FPU', () => {
  it('initializes f0-f31, fcsr, and mstatus.FS to 0 on reset, traps when mstatus.FS=0, and supports FLW/FSW/FMV/fcsr when enabled', () => {
    const bus = new PeripheralBus();
    const core = new Rv32imCore(bus);

    // Verify initial state
    expect(core.fregs.length).toBe(32);
    expect(core.fregs.every((v) => v === 0)).toBe(true);
    expect(core.fcsr).toBe(0);

    // When mstatus.FS == 0, FMV.W.X f1, x1 should trap illegal_instruction
    const trapProg = new Uint32Array([
      encodeRType(0x53, 1, 0, 1, 0, 0x78), // FMV.W.X f1, x1
      EBREAK,
    ]);
    core.loadSegment(FLASH_BASE, new Uint8Array(trapProg.buffer));
    core.reset(FLASH_BASE);
    core.regs[1] = 0x3f800000;
    expect(core.step(10)).toEqual({ status: 'fault', cyclesExecuted: 0 });
    expect(core.getFaultState()?.kind).toBe('illegal_instruction');

    // Enable mstatus.FS = 1 (0x2000) via CSRRS x0, mstatus, x2
    // Then:
    //   FMV.W.X f1, x1 (f1 = 1.5f = 0x3fc00000)
    //   FSW f1, 0(x3)
    //   FLW f2, 0(x3)
    //   FMV.X.W x4, f2
    //   CSRRWI x0, fcsr, 0x1f (via CSRRW x0, fcsr, x5 where x5 = 0xff -> masks to 0xff)
    //   CSRR x6, fflags (0x001)
    //   CSRR x7, frm (0x002)
    //   CSRR x8, fcsr (0x003)
    //   EBREAK
    const prog = new Uint32Array([
      encodeIType(0x73, 0, 2, 2, 0x300), // csrrs x0, mstatus, x2
      encodeRType(0x53, 1, 0, 1, 0, 0x78), // fmv.w.x f1, x1
      encodeSType(0x27, 2, 3, 1, 0), // fsw f1, 0(x3)
      encodeIType(0x07, 2, 2, 3, 0), // flw f2, 0(x3)
      encodeRType(0x53, 4, 0, 2, 0, 0x70), // fmv.x.w x4, f2
      encodeIType(0x73, 0, 1, 5, 0x003), // csrrw x0, fcsr, x5
      encodeIType(0x73, 6, 2, 0, 0x001), // csrr x6, fflags
      encodeIType(0x73, 7, 2, 0, 0x002), // csrr x7, frm
      encodeIType(0x73, 8, 2, 0, 0x003), // csrr x8, fcsr
      EBREAK,
    ]);
    core.clearMemory();
    core.loadSegment(FLASH_BASE, new Uint8Array(prog.buffer));
    core.reset(FLASH_BASE);
    core.regs[1] = 0x3fc00000; // 1.5f
    core.regs[2] = 0x2000; // mstatus.FS = Initial
    core.regs[3] = SRAM_BASE;
    core.regs[5] = 0x1ff; // only 8 bits valid for fcsr (0xff)

    const outcome = core.step(20);
    expect(outcome).toEqual({ status: 'halted', cyclesExecuted: 10 });
    expect(core.fregs[1]).toBe(0x3fc00000);
    expect(core.fregs[2]).toBe(0x3fc00000);
    expect(core.regs[4]).toBe(0x3fc00000);
    expect(core.regs[6]).toBe(0x1f); // fflags = 5 bits
    expect(core.regs[7]).toBe(0x07); // frm = 3 bits
    expect(core.regs[8]).toBe(0xff); // fcsr = 8 bits
    expect(core.fcsr).toBe(0xff);

    // Hardware reset clears fregs, fcsr, and mstatus
    core.hardwareReset(FLASH_BASE);
    expect(core.fregs.every((v) => v === 0)).toBe(true);
    expect(core.fcsr).toBe(0);
  });

  it('executes FADD.S, FSUB.S, FMUL.S, FDIV.S, FSQRT.S and 4 FMA variants with IEEE-754 edge cases and fflags', () => {
    const core = runWithFpuEnabled(
      [
        encodeRType(0x53, 3, 7, 1, 2, 0x00), // fadd.s f3, f1, f2 (1.5 + 2.25 = 3.75)
        encodeRType(0x53, 4, 7, 1, 2, 0x04), // fsub.s f4, f1, f2 (1.5 - 2.25 = -0.75)
        encodeRType(0x53, 5, 7, 1, 2, 0x08), // fmul.s f5, f1, f2 (1.5 * 2.25 = 3.375)
        encodeRType(0x53, 6, 7, 1, 2, 0x0c), // fdiv.s f6, f1, f2 (1.5 / 2.25 = 0.6666667 -> NX)
        encodeRType(0x53, 7, 7, 8, 0, 0x2c), // fsqrt.s f7, f8 (sqrt(9.0) = 3.0)
        // FMA 4 variants: f9 = 2.0, f10 = 3.0, f11 = 1.0
        encodeR4Type(0x43, 12, 7, 9, 10, 11), // fmadd.s  f12 =  2*3 + 1 =  7.0
        encodeR4Type(0x47, 13, 7, 9, 10, 11), // fmsub.s  f13 =  2*3 - 1 =  5.0
        encodeR4Type(0x4b, 14, 7, 9, 10, 11), // fnmsub.s f14 = -(2*3) + 1 = -5.0
        encodeR4Type(0x4f, 15, 7, 9, 10, 11), // fnmadd.s f15 = -(2*3) - 1 = -7.0
      ],
      (c) => {
        c.fregs[1] = f32ToBits(1.5);
        c.fregs[2] = f32ToBits(2.25);
        c.fregs[8] = f32ToBits(9.0);
        c.fregs[9] = f32ToBits(2.0);
        c.fregs[10] = f32ToBits(3.0);
        c.fregs[11] = f32ToBits(1.0);
      },
    );

    expect(core.fregs[3]).toBe(f32ToBits(3.75));
    expect(core.fregs[4]).toBe(f32ToBits(-0.75));
    expect(core.fregs[5]).toBe(f32ToBits(3.375));
    expect(core.fregs[6]).toBe(f32ToBits(1.5 / 2.25));
    expect(core.fregs[7]).toBe(f32ToBits(3.0));
    expect(core.fregs[12]).toBe(f32ToBits(7.0));
    expect(core.fregs[13]).toBe(f32ToBits(5.0));
    expect(core.fregs[14]).toBe(f32ToBits(-5.0));
    expect(core.fregs[15]).toBe(f32ToBits(-7.0));
    expect(core.fcsr & 0x1f).toBe(0x01); // NX from 1.5 / 2.25

    // Edge cases:
    // 1.0 / 0.0 -> +Inf, DZ (0x08)
    const dzCore = runWithFpuEnabled(
      [encodeRType(0x53, 3, 7, 1, 2, 0x0c)],
      (c) => {
        c.fregs[1] = f32ToBits(1.0);
        c.fregs[2] = 0x00000000;
      },
    );
    expect(dzCore.fregs[3]).toBe(0x7f800000);
    expect(dzCore.fcsr & 0x1f).toBe(0x08);

    // sqrt(-1.0) -> canonical NaN (0x7fc00000), NV (0x10)
    const sqrtNegCore = runWithFpuEnabled(
      [encodeRType(0x53, 3, 7, 1, 0, 0x2c)],
      (c) => {
        c.fregs[1] = f32ToBits(-1.0);
      },
    );
    expect(sqrtNegCore.fregs[3]).toBe(0x7fc00000);
    expect(sqrtNegCore.fcsr & 0x1f).toBe(0x10);

    // +Inf + (-Inf) -> canonical NaN, NV (0x10)
    const infSubCore = runWithFpuEnabled(
      [encodeRType(0x53, 3, 7, 1, 2, 0x00)],
      (c) => {
        c.fregs[1] = 0x7f800000;
        c.fregs[2] = 0xff800000;
      },
    );
    expect(infSubCore.fregs[3]).toBe(0x7fc00000);
    expect(infSubCore.fcsr & 0x1f).toBe(0x10);

    // +0.0 + (-0.0) in RNE -> +0.0; in RDN (rm=2) -> -0.0
    const zeroRne = runWithFpuEnabled(
      [encodeRType(0x53, 3, 0, 1, 2, 0x00)],
      (c) => {
        c.fregs[1] = 0x00000000;
        c.fregs[2] = 0x80000000;
      },
    );
    expect(zeroRne.fregs[3]).toBe(0x00000000);

    const zeroRdn = runWithFpuEnabled(
      [encodeRType(0x53, 3, 2, 1, 2, 0x00)],
      (c) => {
        c.fregs[1] = 0x00000000;
        c.fregs[2] = 0x80000000;
      },
    );
    expect(zeroRdn.fregs[3]).toBe(0x80000000);

    // Overflow: FLT_MAX * 2.0 -> +Inf, OF | NX (0x05)
    const ofCore = runWithFpuEnabled(
      [encodeRType(0x53, 3, 0, 1, 2, 0x08)],
      (c) => {
        c.fregs[1] = 0x7f7fffff; // FLT_MAX
        c.fregs[2] = f32ToBits(2.0);
      },
    );
    expect(ofCore.fregs[3]).toBe(0x7f800000);
    expect(ofCore.fcsr & 0x1f).toBe(0x05);

    // FMA exact single rounding: (1.0 + 2^-23) * (1.0 - 2^-23) - 1.0 = -2^-46 (not 0!)
    const fmaExact = runWithFpuEnabled(
      [encodeR4Type(0x47, 4, 0, 1, 2, 3)], // fmsub.s
      (c) => {
        c.fregs[1] = 0x3f800001; // 1 + 2^-23
        c.fregs[2] = 0x3f7ffffe; // 1 - 2^-23 = (1 - 2^-24)*... wait: 0x3f7ffffe is 1 - 2*2^-24 = 1 - 2^-23!
        c.fregs[3] = 0x3f800000; // 1.0
      },
    );
    expect(fmaExact.fregs[4]).toBe(f32ToBits(-Math.pow(2, -46)));
  });

  it('executes FSGNJ/N/X, FMIN/FMAX, FEQ/FLT/FLE, FCLASS, FCVT.W.S/WU.S/S.W/S.WU with saturation and traps RV32D', () => {
    const core = runWithFpuEnabled(
      [
        // FSGNJ.S f3, f1(+2.0), f2(-3.0) -> -2.0
        encodeRType(0x53, 3, 0, 1, 2, 0x10),
        // FSGNJN.S f4, f1(+2.0), f2(-3.0) -> +2.0
        encodeRType(0x53, 4, 1, 1, 2, 0x10),
        // FSGNJX.S f5, f2(-3.0), f2(-3.0) -> +3.0
        encodeRType(0x53, 5, 2, 2, 2, 0x10),
        // FMIN.S f6, f7(-0.0), f8(+0.0) -> -0.0
        encodeRType(0x53, 6, 0, 7, 8, 0x14),
        // FMAX.S f9, f7(-0.0), f8(+0.0) -> +0.0
        encodeRType(0x53, 9, 1, 7, 8, 0x14),
        // FMIN.S f10, f1(+2.0), f11(qNaN) -> +2.0 (non-NaN)
        encodeRType(0x53, 10, 0, 1, 11, 0x14),
        // FEQ.S x1, f7(-0.0), f8(+0.0) -> 1
        encodeRType(0x53, 1, 2, 7, 8, 0x50),
        // FLT.S x2, f2(-3.0), f1(+2.0) -> 1
        encodeRType(0x53, 2, 1, 2, 1, 0x50),
        // FLE.S x3, f7(-0.0), f8(+0.0) -> 1
        encodeRType(0x53, 3, 0, 7, 8, 0x50),
        // FCLASS.S x4, f7(-0.0) -> 0x008
        encodeRType(0x53, 4, 1, 7, 0, 0x70),
        // FCLASS.S x5, f11(qNaN) -> 0x200
        encodeRType(0x53, 5, 1, 11, 0, 0x70),
        // FCVT.S.W f12, x6(-42) -> -42.0f
        encodeRType(0x53, 12, 0, 6, 0, 0x68),
        // FCVT.S.WU f13, x7(0x80000001) -> rounded 2147483649.0f (NX)
        encodeRType(0x53, 13, 0, 7, 1, 0x68),
        // FCVT.W.S x8, f14(-3.75, RTZ=1) -> -3 (NX)
        encodeRType(0x53, 8, 1, 14, 0, 0x60),
        // FCVT.WU.S x9, f15(-0.5, RTZ=1) -> 0 (NX, NOT NV)
        encodeRType(0x53, 9, 1, 15, 1, 0x60),
      ],
      (c) => {
        c.fregs[1] = f32ToBits(2.0);
        c.fregs[2] = f32ToBits(-3.0);
        c.fregs[7] = 0x80000000; // -0.0
        c.fregs[8] = 0x00000000; // +0.0
        c.fregs[11] = 0x7fc00000; // qNaN
        c.fregs[14] = f32ToBits(-3.75);
        c.fregs[15] = f32ToBits(-0.5);
        c.regs[6] = (-42) >>> 0;
        c.regs[7] = 0x80000001;
      },
    );

    expect(core.fregs[3]).toBe(f32ToBits(-2.0));
    expect(core.fregs[4]).toBe(f32ToBits(2.0));
    expect(core.fregs[5]).toBe(f32ToBits(3.0));
    expect(core.fregs[6]).toBe(0x80000000);
    expect(core.fregs[9]).toBe(0x00000000);
    expect(core.fregs[10]).toBe(f32ToBits(2.0));
    expect(core.regs[1]).toBe(1);
    expect(core.regs[2]).toBe(1);
    expect(core.regs[3]).toBe(1);
    expect(core.regs[4]).toBe(0x008);
    expect(core.regs[5]).toBe(0x200);
    expect(core.fregs[12]).toBe(f32ToBits(-42.0));
    expect(core.fregs[13]).toBe(f32ToBits(2147483649));
    expect(core.regs[8] | 0).toBe(-3);
    expect(core.regs[9]).toBe(0);
    expect(core.fcsr & 0x1f).toBe(0x01); // NX only, no NV

    // Saturation & NaN comparison flags:
    const satCore = runWithFpuEnabled(
      [
        encodeRType(0x53, 1, 1, 1, 0, 0x60), // FCVT.W.S x1, +Inf -> INT32_MAX (NV)
        encodeRType(0x53, 2, 1, 2, 0, 0x60), // FCVT.W.S x2, -Inf -> INT32_MIN (NV)
        encodeRType(0x53, 3, 1, 3, 0, 0x60), // FCVT.W.S x3, NaN  -> INT32_MAX (NV)
        encodeRType(0x53, 4, 1, 2, 1, 0x60), // FCVT.WU.S x4, -Inf -> 0 (NV)
        encodeRType(0x53, 5, 1, 1, 1, 0x60), // FCVT.WU.S x5, +Inf -> UINT32_MAX (NV)
        encodeRType(0x53, 6, 1, 4, 1, 0x60), // FCVT.WU.S x6, -1.0 -> 0 (NV)
      ],
      (c) => {
        c.fregs[1] = 0x7f800000;
        c.fregs[2] = 0xff800000;
        c.fregs[3] = 0x7fc00000;
        c.fregs[4] = f32ToBits(-1.0);
      },
    );
    expect(satCore.regs[1]).toBe(0x7fffffff);
    expect(satCore.regs[2]).toBe(0x80000000);
    expect(satCore.regs[3]).toBe(0x7fffffff);
    expect(satCore.regs[4]).toBe(0);
    expect(satCore.regs[5]).toBe(0xffffffff);
    expect(satCore.regs[6]).toBe(0);
    expect(satCore.fcsr & 0x1f).toBe(0x10); // NV

    // RV32D instructions must trap as illegal_instruction
    const bus = new PeripheralBus();
    const dCore = new Rv32imCore(bus);
    const dProg = new Uint32Array([
      encodeIType(0x73, 0, 2, 31, 0x300), // enable FPU
      encodeRType(0x53, 3, 0, 1, 2, 0x01), // FADD.D (fmt=1)
      EBREAK,
    ]);
    dCore.loadSegment(FLASH_BASE, new Uint8Array(dProg.buffer));
    dCore.reset(FLASH_BASE);
    dCore.regs[31] = 0x2000;
    expect(dCore.step(10)).toEqual({ status: 'fault', cyclesExecuted: 1 });
    expect(dCore.getFaultState()?.kind).toBe('illegal_instruction');
  });
});
