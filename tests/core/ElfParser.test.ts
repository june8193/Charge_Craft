import { describe, expect, it } from 'vitest';
import {
  ElfParseError,
  parseElf32,
  parseObjectSymbols,
  resolveAddressToLocation,
  summarizeElfMemoryMap,
} from '../../src/core/build/ElfParser';

function createSyntheticElf32(): Uint8Array {
  // Build a minimal valid ELF32 LE EM_RISCV binary with:
  // - 2 PT_LOAD segments (Flash + SRAM)
  // - .shstrtab, .symtab, .strtab, .debug_line sections
  const encoder = new TextEncoder();

  const shstrtabBytes = encoder.encode('\0.shstrtab\0.symtab\0.strtab\0.debug_line\0');
  const strtabBytes = encoder.encode('\0_start\0main\0');

  // DWARF v4 .debug_line unit:
  // Header: unit_length(4), version(2)=4, header_length(4), min_insn_len(1)=2,
  // max_ops_per_insn(1)=1, default_is_stmt(1)=1, line_base(1)=-5, line_range(1)=14,
  // opcode_base(1)=13, standard_opcode_lengths(12 bytes),
  // include_directories: "src\0\0"
  // file_names: "main.c\0", dir_idx=1, mtime=0, size=0, "\0"
  // Program:
  //   DW_LNE_set_address (0x00, 5, 0x02, u32 0x08000020)
  //   DW_LNS_advance_line (0x03, sleb128 +25 -> line 1+25=26)
  //   DW_LNS_copy (0x01)
  //   DW_LNS_advance_pc (0x02, uleb128 2 -> +4 bytes => 0x08000024)
  //   DW_LNS_advance_line (0x03, sleb128 +1 -> line 27)
  //   DW_LNS_copy (0x01)
  //   DW_LNE_end_sequence (0x00, 1, 0x01)
  const dirAndFiles = encoder.encode('src\0\0main.c\0');
  const fileTail = new Uint8Array([1, 0, 0, 0]); // dir=1, mtime=0, size=0, end=0
  const stdOpcodes = new Uint8Array([0, 1, 1, 1, 1, 0, 0, 0, 1, 0, 0, 1]);
  const lineProgram = new Uint8Array([
    0x00, 0x05, 0x02, 0x20, 0x00, 0x00, 0x08, // DW_LNE_set_address 0x08000020
    0x03, 0x19, // DW_LNS_advance_line +25 (line 26)
    0x01,       // DW_LNS_copy
    0x02, 0x02, // DW_LNS_advance_pc 2 * min_insn_len(2) = +4 -> 0x08000024
    0x03, 0x01, // DW_LNS_advance_line +1 (line 27)
    0x01,       // DW_LNS_copy
    0x02, 0x02, // DW_LNS_advance_pc +4 -> 0x08000028
    0x00, 0x01, 0x01, // DW_LNE_end_sequence
  ]);

  const headerBodyLen = 1 + 1 + 1 + 1 + 1 + 1 + stdOpcodes.length + dirAndFiles.length + fileTail.length;
  const totalUnitLen = 2 + 4 + headerBodyLen + lineProgram.length; // after unit_length field
  const debugLineBytes = new Uint8Array(4 + totalUnitLen);
  const dlView = new DataView(debugLineBytes.buffer);
  let p = 0;
  dlView.setUint32(p, totalUnitLen, true); p += 4;
  dlView.setUint16(p, 4, true); p += 2; // version 4
  dlView.setUint32(p, headerBodyLen, true); p += 4;
  debugLineBytes[p++] = 2; // min_insn_len
  debugLineBytes[p++] = 1; // max_ops_per_insn
  debugLineBytes[p++] = 1; // default_is_stmt
  dlView.setInt8(p++, -5); // line_base
  debugLineBytes[p++] = 14; // line_range
  debugLineBytes[p++] = 13; // opcode_base
  debugLineBytes.set(stdOpcodes, p); p += stdOpcodes.length;
  debugLineBytes.set(dirAndFiles, p); p += dirAndFiles.length;
  debugLineBytes.set(fileTail, p); p += fileTail.length;
  debugLineBytes.set(lineProgram, p);

  // Symtab: 3 entries * 16 bytes (NULL, _start, main)
  const symtabBytes = new Uint8Array(48);
  const symView = new DataView(symtabBytes.buffer);
  // Entry 1: _start at 0x08000000, size 32, STT_FUNC (2) | STB_GLOBAL (1<<4) = 0x12
  symView.setUint32(16, 1, true); // st_name = 1 ("_start")
  symView.setUint32(20, 0x08000000, true);
  symView.setUint32(24, 32, true);
  symtabBytes[28] = 0x12;
  symView.setUint16(30, 1, true);
  // Entry 2: main at 0x08000020, size 64
  symView.setUint32(32, 8, true); // st_name = 8 ("main")
  symView.setUint32(36, 0x08000020, true);
  symView.setUint32(40, 64, true);
  symtabBytes[44] = 0x12;
  symView.setUint16(46, 1, true);

  const ehdrSize = 52;
  const phdrSize = 32;
  const phnum = 2;
  const flashDataOffset = ehdrSize + phnum * phdrSize; // 116
  const flashDataSize = 128;
  const sramDataOffset = flashDataOffset + flashDataSize;
  const sramDataSize = 16;

  const shstrtabOffset = sramDataOffset + sramDataSize;
  const symtabOffset = shstrtabOffset + shstrtabBytes.length;
  const strtabOffset = symtabOffset + symtabBytes.length;
  const debugLineOffset = strtabOffset + strtabBytes.length;
  const shoff = (debugLineOffset + debugLineBytes.length + 3) & ~3;
  const shnum = 5; // NULL, .shstrtab, .symtab, .strtab, .debug_line
  const shdrSize = 40;

  const buf = new Uint8Array(shoff + shnum * shdrSize);
  const view = new DataView(buf.buffer);

  // ELF Header
  buf.set([0x7f, 0x45, 0x4c, 0x46, 1, 1, 1, 0], 0);
  view.setUint16(16, 2, true); // ET_EXEC
  view.setUint16(18, 243, true); // EM_RISCV
  view.setUint32(20, 1, true); // EV_CURRENT
  view.setUint32(24, 0x08000000, true); // e_entry
  view.setUint32(28, ehdrSize, true); // e_phoff
  view.setUint32(32, shoff, true); // e_shoff
  view.setUint16(40, ehdrSize, true);
  view.setUint16(42, phdrSize, true);
  view.setUint16(44, phnum, true);
  view.setUint16(46, shdrSize, true);
  view.setUint16(48, shnum, true);
  view.setUint16(50, 1, true); // e_shstrndx = 1

  // PHDR 0: Flash
  let ph = ehdrSize;
  view.setUint32(ph + 0, 1, true); // PT_LOAD
  view.setUint32(ph + 4, flashDataOffset, true);
  view.setUint32(ph + 8, 0x08000000, true); // vaddr
  view.setUint32(ph + 12, 0x08000000, true); // paddr
  view.setUint32(ph + 16, flashDataSize, true);
  view.setUint32(ph + 20, flashDataSize, true);
  view.setUint32(ph + 24, 5, true); // PF_R | PF_X

  // PHDR 1: SRAM (.data + .bss)
  ph += phdrSize;
  view.setUint32(ph + 0, 1, true); // PT_LOAD
  view.setUint32(ph + 4, sramDataOffset, true);
  view.setUint32(ph + 8, 0x20000000, true); // vaddr
  view.setUint32(ph + 12, 0x08000080, true); // paddr (LMA in Flash)
  view.setUint32(ph + 16, sramDataSize, true); // filesz
  view.setUint32(ph + 20, 48, true); // memsz (16 .data + 32 .bss)
  view.setUint32(ph + 24, 6, true); // PF_R | PF_W

  // Payload bytes
  buf[flashDataOffset] = 0x13; // dummy instruction byte
  buf[sramDataOffset] = 0xaa;
  buf.set(shstrtabBytes, shstrtabOffset);
  buf.set(symtabBytes, symtabOffset);
  buf.set(strtabBytes, strtabOffset);
  buf.set(debugLineBytes, debugLineOffset);

  const writeShdr = (
    idx: number,
    nameOff: number,
    type: number,
    offset: number,
    size: number,
    link = 0,
    entsize = 0,
  ) => {
    const s = shoff + idx * shdrSize;
    view.setUint32(s + 0, nameOff, true);
    view.setUint32(s + 4, type, true);
    view.setUint32(s + 16, offset, true);
    view.setUint32(s + 20, size, true);
    view.setUint32(s + 24, link, true);
    view.setUint32(s + 36, entsize, true);
  };

  writeShdr(1, 1, 3, shstrtabOffset, shstrtabBytes.length); // .shstrtab (SHT_STRTAB=3)
  writeShdr(2, 11, 2, symtabOffset, symtabBytes.length, 3, 16); // .symtab (SHT_SYMTAB=2, link=3)
  writeShdr(3, 19, 3, strtabOffset, strtabBytes.length); // .strtab (SHT_STRTAB=3)
  writeShdr(4, 27, 1, debugLineOffset, debugLineBytes.length); // .debug_line (SHT_PROGBITS=1)

  return buf;
}

describe('ElfParser', () => {
  it('extracts entry point, PT_LOAD segments, Flash/SRAM usage, .symtab, and .debug_line', () => {
    const elf = parseElf32(createSyntheticElf32());

    expect(elf.entryPoint).toBe(0x08000000);
    expect(elf.segments).toHaveLength(2);
    expect(elf.segments[0].vaddr).toBe(0x08000000);
    expect(elf.segments[0].data[0]).toBe(0x13);
    expect(elf.segments[1].vaddr).toBe(0x20000000);
    expect(elf.segments[1].paddr).toBe(0x08000080);

    expect(elf.memoryUsage).toEqual({
      flashUsedBytes: 128 + 16,
      flashTotalBytes: 256 * 1024,
      sramUsedBytes: 48,
      sramTotalBytes: 64 * 1024,
    });

    expect(elf.symbols).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: '_start', address: 0x08000000, size: 32 }),
        expect.objectContaining({ name: 'main', address: 0x08000020, size: 64 }),
      ]),
    );

    expect(resolveAddressToLocation(elf.lineTable, 0x08000020)).toEqual({
      file: 'src/main.c',
      line: 26,
      column: 0,
    });
    expect(resolveAddressToLocation(elf.lineTable, 0x08000024)).toEqual({
      file: 'src/main.c',
      line: 27,
      column: 0,
    });
  });

  it('rejects non-ELF or non-RISC-V binaries', () => {
    expect(() => parseElf32(new Uint8Array([0, 1, 2, 3]))).toThrow(ElfParseError);

    const badMachine = createSyntheticElf32();
    new DataView(badMachine.buffer).setUint16(18, 62, true); // x86-64
    expect(() => parseElf32(badMachine)).toThrow(ElfParseError);
  });

  it('parses T (global), U (undefined), and t (static/local) symbols from relocatable .o files', () => {
    const encoder = new TextEncoder();
    const shstrtabBytes = encoder.encode('\0.shstrtab\0.symtab\0.strtab\0.text\0');
    const strtabBytes = encoder.encode('\0hal_init\0external_helper\0internal_tick\0');

    // Symtab: 4 entries * 16 bytes (NULL, hal_init[T], external_helper[U], internal_tick[t])
    const symtabBytes = new Uint8Array(64);
    const symView = new DataView(symtabBytes.buffer);
    // Entry 1: hal_init -> STB_GLOBAL (1) | STT_FUNC (2) = 0x12, shndx = 4 (.text)
    symView.setUint32(16, 1, true);
    symView.setUint32(20, 0x0, true);
    symView.setUint32(24, 24, true);
    symtabBytes[28] = 0x12;
    symView.setUint16(30, 4, true);
    // Entry 2: external_helper -> STB_GLOBAL (1) | STT_NOTYPE (0) = 0x10, shndx = 0 (SHN_UNDEF)
    symView.setUint32(32, 10, true);
    symView.setUint32(36, 0, true);
    symView.setUint32(40, 0, true);
    symtabBytes[44] = 0x10;
    symView.setUint16(46, 0, true);
    // Entry 3: internal_tick -> STB_LOCAL (0) | STT_FUNC (2) = 0x02, shndx = 4 (.text)
    symView.setUint32(48, 26, true);
    symView.setUint32(52, 0x18, true);
    symView.setUint32(56, 12, true);
    symtabBytes[60] = 0x02;
    symView.setUint16(62, 4, true);

    const ehdrSize = 52;
    const shstrtabOffset = ehdrSize;
    const symtabOffset = shstrtabOffset + shstrtabBytes.length;
    const strtabOffset = symtabOffset + symtabBytes.length;
    const shoff = (strtabOffset + strtabBytes.length + 3) & ~3;
    const shnum = 5;
    const shdrSize = 40;

    const buf = new Uint8Array(shoff + shnum * shdrSize);
    const view = new DataView(buf.buffer);
    buf.set([0x7f, 0x45, 0x4c, 0x46, 1, 1, 1, 0], 0);
    view.setUint16(16, 1, true); // ET_REL
    view.setUint16(18, 243, true); // EM_RISCV
    view.setUint32(20, 1, true);
    view.setUint32(32, shoff, true);
    view.setUint16(40, ehdrSize, true);
    view.setUint16(46, shdrSize, true);
    view.setUint16(48, shnum, true);
    view.setUint16(50, 1, true);

    buf.set(shstrtabBytes, shstrtabOffset);
    buf.set(symtabBytes, symtabOffset);
    buf.set(strtabBytes, strtabOffset);

    const writeShdr = (idx: number, nameOff: number, type: number, offset: number, size: number, link = 0, entsize = 0) => {
      const s = shoff + idx * shdrSize;
      view.setUint32(s + 0, nameOff, true);
      view.setUint32(s + 4, type, true);
      view.setUint32(s + 16, offset, true);
      view.setUint32(s + 20, size, true);
      view.setUint32(s + 24, link, true);
      view.setUint32(s + 36, entsize, true);
    };
    writeShdr(1, 1, 3, shstrtabOffset, shstrtabBytes.length);
    writeShdr(2, 11, 2, symtabOffset, symtabBytes.length, 3, 16);
    writeShdr(3, 19, 3, strtabOffset, strtabBytes.length);
    writeShdr(4, 27, 1, ehdrSize, 0);

    const symbols = parseObjectSymbols(buf);
    expect(symbols).toEqual([
      expect.objectContaining({ name: 'hal_init', kind: 'T', size: 24 }),
      expect.objectContaining({ name: 'external_helper', kind: 'U', size: 0 }),
      expect.objectContaining({ name: 'internal_tick', kind: 't', size: 12 }),
    ]);
  });

  it('summarizes .text, .rodata, .data, and .bss section sizes with Flash/SRAM usage', () => {
    const parsed = parseElf32(createSyntheticElf32());
    parsed.sections.push(
      { name: '.text', type: 1, flags: 6, addr: 0x08000000, offset: 116, size: 100, link: 0, entsize: 0 },
      { name: '.rodata', type: 1, flags: 2, addr: 0x08000064, offset: 216, size: 28, link: 0, entsize: 0 },
      { name: '.data', type: 1, flags: 3, addr: 0x20000000, offset: 244, size: 16, link: 0, entsize: 0 },
      { name: '.bss', type: 8, flags: 3, addr: 0x20000010, offset: 260, size: 32, link: 0, entsize: 0 },
    );

    const summary = summarizeElfMemoryMap(parsed);
    expect(summary.flashUsedBytes).toBe(144);
    expect(summary.sramUsedBytes).toBe(48);
    expect(summary.sections).toEqual([
      { name: '.text', region: 'flash', addr: 0x08000000, size: 100 },
      { name: '.rodata', region: 'flash', addr: 0x08000064, size: 28 },
      { name: '.data', region: 'sram', addr: 0x20000000, size: 16 },
      { name: '.bss', region: 'sram', addr: 0x20000010, size: 32 },
    ]);
  });
});
