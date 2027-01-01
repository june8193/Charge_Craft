import type { ParsedElf } from '../../src/core/build/ElfParser';
import { FLASH_BASE, FLASH_SIZE, SRAM_SIZE } from '../../src/core/simulation/MemoryMap';

export function lui(rd: number, imm20: number): number {
  return (((imm20 & 0xfffff) << 12) | ((rd & 0x1f) << 7) | 0x37) >>> 0;
}

export function addi(rd: number, rs1: number, imm12: number): number {
  return (((imm12 & 0xfff) << 20) | ((rs1 & 0x1f) << 15) | ((rd & 0x1f) << 7) | 0x13) >>> 0;
}

export function sw(rs2: number, rs1: number, imm12: number): number {
  const imm = imm12 & 0xfff;
  return (
    ((((imm >>> 5) & 0x7f) << 25) |
      ((rs2 & 0x1f) << 20) |
      ((rs1 & 0x1f) << 15) |
      (2 << 12) |
      ((imm & 0x1f) << 7) |
      0x23) >>>
    0
  );
}

export function jal(rd: number, offsetBytes: number): number {
  const imm = offsetBytes & 0x1fffff;
  const b20 = (imm >>> 20) & 1;
  const b10_1 = (imm >>> 1) & 0x3ff;
  const b11 = (imm >>> 11) & 1;
  const b19_12 = (imm >>> 12) & 0xff;
  return ((b20 << 31) | (b10_1 << 21) | (b11 << 20) | (b19_12 << 12) | ((rd & 0x1f) << 7) | 0x6f) >>> 0;
}

export function bne(rs1: number, rs2: number, offsetBytes: number): number {
  const imm = offsetBytes & 0x1fff;
  const b12 = (imm >>> 12) & 1;
  const b11 = (imm >>> 11) & 1;
  const b10_5 = (imm >>> 5) & 0x3f;
  const b4_1 = (imm >>> 1) & 0x0f;
  return (
    ((b12 << 31) |
      (b10_5 << 25) |
      ((rs2 & 0x1f) << 20) |
      ((rs1 & 0x1f) << 15) |
      (1 << 12) |
      (b4_1 << 8) |
      (b11 << 7) |
      0x63) >>>
    0
  );
}

export function emitLoadImm32(out: number[], rd: number, value: number): void {
  const uval = value >>> 0;
  const hi20 = ((uval + 0x800) >>> 12) & 0xfffff;
  const lo12 = (uval - (hi20 << 12)) & 0xfff;
  out.push(lui(rd, hi20));
  if (lo12 !== 0) {
    out.push(addi(rd, rd, lo12));
  }
}

export function emitWriteMmio(out: number[], addr: number, value: number): void {
  emitLoadImm32(out, 1, addr);
  emitLoadImm32(out, 2, value);
  out.push(sw(2, 1, 0));
}

export function buildProgramElf(words: number[]): ParsedElf {
  const bytes = new Uint8Array(words.length * 4);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < words.length; i++) {
    view.setUint32(i * 4, words[i]!, true);
  }
  return {
    entryPoint: FLASH_BASE,
    segments: [
      {
        vaddr: FLASH_BASE,
        paddr: FLASH_BASE,
        filesz: bytes.length,
        memsz: bytes.length,
        flags: 5,
        data: bytes,
      },
    ],
    sections: [],
    symbols: [],
    lineTable: [],
    memoryUsage: {
      flashUsedBytes: bytes.length,
      flashTotalBytes: FLASH_SIZE,
      sramUsedBytes: 0,
      sramTotalBytes: SRAM_SIZE,
    },
  };
}
