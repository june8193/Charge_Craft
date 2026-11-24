export const FLASH_BASE = 0x08000000;
export const FLASH_SIZE = 256 * 1024;
export const SRAM_BASE = 0x20000000;
export const SRAM_SIZE = 64 * 1024;

const EM_RISCV = 243;
const PT_LOAD = 1;
const SHT_SYMTAB = 2;

export class ElfParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ElfParseError';
  }
}

export interface ElfSegment {
  vaddr: number;
  paddr: number;
  filesz: number;
  memsz: number;
  flags: number;
  data: Uint8Array;
}

export interface ElfSection {
  name: string;
  type: number;
  flags: number;
  addr: number;
  offset: number;
  size: number;
  link: number;
  entsize: number;
}

export interface ElfSymbol {
  name: string;
  address: number;
  size: number;
  type: number;
  bind: number;
}

export type ObjectSymbolKind = 'T' | 'U' | 't';

export interface ObjectSymbol {
  name: string;
  kind: ObjectSymbolKind;
  size: number;
  address: number;
  type: number;
  bind: number;
  shndx: number;
}

export type MemoryRegionKind = 'flash' | 'sram' | 'other';

export interface ElfSectionMemoryInfo {
  name: string;
  region: MemoryRegionKind;
  addr: number;
  size: number;
}

export interface ElfMemoryMapSummary {
  sections: ElfSectionMemoryInfo[];
  flashUsedBytes: number;
  flashTotalBytes: number;
  sramUsedBytes: number;
  sramTotalBytes: number;
}

export interface MemoryUsageSummary {
  flashUsedBytes: number;
  flashTotalBytes: number;
  sramUsedBytes: number;
  sramTotalBytes: number;
}

export interface LineTableEntry {
  address: number;
  file: string;
  line: number;
  column: number;
  isStmt: boolean;
  endSequence: boolean;
}

export interface SourceLocation {
  file: string;
  line: number;
  column: number;
}

export interface ParsedElf {
  entryPoint: number;
  segments: ElfSegment[];
  sections: ElfSection[];
  symbols: ElfSymbol[];
  lineTable: LineTableEntry[];
  memoryUsage: MemoryUsageSummary;
}

function decodeUtf8(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; ) {
    const b0 = bytes[i++];
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
    } else if ((b0 & 0xe0) === 0xc0 && i < bytes.length) {
      const b1 = bytes[i++];
      out += String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f));
    } else if ((b0 & 0xf0) === 0xe0 && i + 1 < bytes.length) {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      out += String.fromCharCode(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f));
    } else if ((b0 & 0xf8) === 0xf0 && i + 2 < bytes.length) {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      const b3 = bytes[i++];
      const cp = ((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f);
      out += String.fromCodePoint(cp);
    } else {
      out += '\uFFFD';
    }
  }
  return out;
}

function readCString(bytes: Uint8Array, offset: number): { value: string; nextOffset: number } {
  let end = offset;
  while (end < bytes.length && bytes[end] !== 0) {
    end++;
  }
  return {
    value: decodeUtf8(bytes.subarray(offset, end)),
    nextOffset: end < bytes.length ? end + 1 : end,
  };
}

function readUleb128(bytes: Uint8Array, offset: number): { value: number; nextOffset: number } {
  let result = 0;
  let shift = 0;
  let pos = offset;
  while (pos < bytes.length) {
    const byte = bytes[pos++];
    result |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) {
      break;
    }
    shift += 7;
  }
  return { value: result >>> 0, nextOffset: pos };
}

function readSleb128(bytes: Uint8Array, offset: number): { value: number; nextOffset: number } {
  let result = 0;
  let shift = 0;
  let pos = offset;
  let byte = 0;
  while (pos < bytes.length) {
    byte = bytes[pos++];
    result |= (byte & 0x7f) << shift;
    shift += 7;
    if ((byte & 0x80) === 0) {
      break;
    }
  }
  if (shift < 32 && (byte & 0x40) !== 0) {
    result |= ~0 << shift;
  }
  return { value: result | 0, nextOffset: pos };
}

function normalizePath(dir: string, file: string): string {
  const normalizedFile = file.replace(/\\/g, '/');
  if (!dir || normalizedFile.startsWith('/')) {
    return normalizedFile;
  }
  const normalizedDir = dir.replace(/\\/g, '/').replace(/\/+$/, '');
  return `${normalizedDir}/${normalizedFile}`;
}

interface DwarfEntryFormat {
  contentType: number;
  form: number;
}

function readDwarfEntryFormats(
  bytes: Uint8Array,
  offset: number,
  formatCount: number,
): { formats: DwarfEntryFormat[]; nextOffset: number } {
  const formats: DwarfEntryFormat[] = [];
  let pos = offset;
  for (let i = 0; i < formatCount; i++) {
    const ct = readUleb128(bytes, pos);
    const fm = readUleb128(bytes, ct.nextOffset);
    formats.push({ contentType: ct.value, form: fm.value });
    pos = fm.nextOffset;
  }
  return { formats, nextOffset: pos };
}

function readDwarfFormValue(
  bytes: Uint8Array,
  view: DataView,
  offset: number,
  form: number,
  debugLineStr?: Uint8Array,
): { str?: string; num?: number; nextOffset: number } {
  switch (form) {
    case 0x08: {
      // DW_FORM_string
      const s = readCString(bytes, offset);
      return { str: s.value, nextOffset: s.nextOffset };
    }
    case 0x1f: {
      // DW_FORM_line_strp (4-byte offset into .debug_line_str)
      const strOff = view.getUint32(offset, true);
      const str = debugLineStr ? readCString(debugLineStr, strOff).value : '';
      return { str, nextOffset: offset + 4 };
    }
    case 0x0b: // DW_FORM_data1
      return { num: bytes[offset], nextOffset: offset + 1 };
    case 0x05: // DW_FORM_data2
      return { num: view.getUint16(offset, true), nextOffset: offset + 2 };
    case 0x06: // DW_FORM_data4
      return { num: view.getUint32(offset, true), nextOffset: offset + 4 };
    case 0x0f: {
      // DW_FORM_udata
      const u = readUleb128(bytes, offset);
      return { num: u.value, nextOffset: u.nextOffset };
    }
    case 0x12: // DW_FORM_data8
      return { num: view.getUint32(offset, true), nextOffset: offset + 8 };
    case 0x1e: // DW_FORM_data16
      return { nextOffset: offset + 16 };
    default:
      return { nextOffset: offset };
  }
}

function parseDwarfLineProgram(
  debugLine: Uint8Array,
  debugLineStr?: Uint8Array,
): LineTableEntry[] {
  const entries: LineTableEntry[] = [];
  const view = new DataView(debugLine.buffer, debugLine.byteOffset, debugLine.byteLength);
  let pos = 0;

  while (pos + 6 <= debugLine.length) {
    const unitLength = view.getUint32(pos, true);
    pos += 4;
    if (unitLength === 0 || pos + unitLength > debugLine.length) {
      break;
    }
    const unitEnd = pos + unitLength;
    const version = view.getUint16(pos, true);
    pos += 2;

    if (version < 2 || version > 5) {
      pos = unitEnd;
      continue;
    }

    if (version === 5) {
      pos += 2; // address_size (1) + segment_selector_size (1)
    }

    const headerLength = view.getUint32(pos, true);
    pos += 4;
    const programStart = pos + headerLength;

    const minInsnLength = debugLine[pos++];
    const maxOpsPerInsn = version >= 4 ? debugLine[pos++] : 1;
    const defaultIsStmt = debugLine[pos++] !== 0;
    const lineBase = view.getInt8(pos++);
    const lineRange = debugLine[pos++];
    const opcodeBase = debugLine[pos++];

    const standardOpcodeLengths: number[] = [0];
    for (let i = 1; i < opcodeBase; i++) {
      standardOpcodeLengths.push(debugLine[pos++]);
    }

    const directories: string[] = [];
    const files: string[] = [];

    if (version <= 4) {
      directories.push(''); // index 0 = compilation dir
      while (pos < programStart && debugLine[pos] !== 0) {
        const s = readCString(debugLine, pos);
        directories.push(s.value);
        pos = s.nextOffset;
      }
      pos++; // skip trailing 0

      files.push(''); // 1-based indexing
      while (pos < programStart && debugLine[pos] !== 0) {
        const nameRes = readCString(debugLine, pos);
        pos = nameRes.nextOffset;
        const dirIdxRes = readUleb128(debugLine, pos);
        pos = dirIdxRes.nextOffset;
        pos = readUleb128(debugLine, pos).nextOffset; // mtime
        pos = readUleb128(debugLine, pos).nextOffset; // size
        const dir = directories[dirIdxRes.value] ?? '';
        files.push(normalizePath(dir, nameRes.value));
      }
    } else {
      // DWARF v5
      const dirFormatCount = debugLine[pos++];
      const dirFmtRes = readDwarfEntryFormats(debugLine, pos, dirFormatCount);
      const dirFormats = dirFmtRes.formats;
      pos = dirFmtRes.nextOffset;
      const dirCountRes = readUleb128(debugLine, pos);
      pos = dirCountRes.nextOffset;
      for (let i = 0; i < dirCountRes.value; i++) {
        let dirStr = '';
        for (const fmt of dirFormats) {
          const val = readDwarfFormValue(debugLine, view, pos, fmt.form, debugLineStr);
          pos = val.nextOffset;
          if (fmt.contentType === 1 && val.str !== undefined) {
            dirStr = val.str;
          }
        }
        directories.push(dirStr);
      }

      const fileFormatCount = debugLine[pos++];
      const fileFmtRes = readDwarfEntryFormats(debugLine, pos, fileFormatCount);
      const fileFormats = fileFmtRes.formats;
      pos = fileFmtRes.nextOffset;
      const fileCountRes = readUleb128(debugLine, pos);
      pos = fileCountRes.nextOffset;
      for (let i = 0; i < fileCountRes.value; i++) {
        let fileName = '';
        let dirIdx = 0;
        for (const fmt of fileFormats) {
          const val = readDwarfFormValue(debugLine, view, pos, fmt.form, debugLineStr);
          pos = val.nextOffset;
          if (fmt.contentType === 1 && val.str !== undefined) {
            fileName = val.str;
          } else if (fmt.contentType === 2 && val.num !== undefined) {
            dirIdx = val.num;
          }
        }
        const dir = directories[dirIdx] ?? '';
        files.push(normalizePath(dir, fileName));
      }
    }

    pos = programStart;

    let address = 0;
    let opIndex = 0;
    let fileIdx = 1;
    let line = 1;
    let column = 0;
    let isStmt = defaultIsStmt;

    const resetState = () => {
      address = 0;
      opIndex = 0;
      fileIdx = 1;
      line = 1;
      column = 0;
      isStmt = defaultIsStmt;
    };

    const resolveFile = (idx: number): string => {
      if (version <= 4) {
        return files[idx] ?? '';
      }
      return files[idx] ?? files[0] ?? '';
    };

    const advancePc = (opAdvance: number) => {
      const total = opIndex + opAdvance;
      address = (address + minInsnLength * Math.floor(total / maxOpsPerInsn)) >>> 0;
      opIndex = total % maxOpsPerInsn;
    };

    while (pos < unitEnd) {
      const opcode = debugLine[pos++];

      if (opcode === 0) {
        // Extended opcode
        const extLenRes = readUleb128(debugLine, pos);
        pos = extLenRes.nextOffset;
        const extEnd = pos + extLenRes.value;
        const subOpcode = debugLine[pos++];

        if (subOpcode === 1) {
          // DW_LNE_end_sequence
          entries.push({
            address,
            file: resolveFile(fileIdx),
            line,
            column,
            isStmt,
            endSequence: true,
          });
          resetState();
        } else if (subOpcode === 2 && extEnd - pos === 4) {
          // DW_LNE_set_address (32-bit)
          address = view.getUint32(pos, true);
          opIndex = 0;
        } else if (subOpcode === 4) {
          // DW_LNE_set_discriminator
          readUleb128(debugLine, pos);
        }
        pos = extEnd;
      } else if (opcode < opcodeBase) {
        // Standard opcode
        switch (opcode) {
          case 1: // DW_LNS_copy
            entries.push({
              address,
              file: resolveFile(fileIdx),
              line,
              column,
              isStmt,
              endSequence: false,
            });
            break;
          case 2: {
            // DW_LNS_advance_pc
            const adv = readUleb128(debugLine, pos);
            pos = adv.nextOffset;
            advancePc(adv.value);
            break;
          }
          case 3: {
            // DW_LNS_advance_line
            const adv = readSleb128(debugLine, pos);
            pos = adv.nextOffset;
            line += adv.value;
            break;
          }
          case 4: {
            // DW_LNS_set_file
            const f = readUleb128(debugLine, pos);
            pos = f.nextOffset;
            fileIdx = f.value;
            break;
          }
          case 5: {
            // DW_LNS_set_column
            const c = readUleb128(debugLine, pos);
            pos = c.nextOffset;
            column = c.value;
            break;
          }
          case 6: // DW_LNS_negate_stmt
            isStmt = !isStmt;
            break;
          case 7: // DW_LNS_set_basic_block
          case 10: // DW_LNS_set_prologue_end
          case 11: // DW_LNS_set_epilogue_begin
            break;
          case 8: {
            // DW_LNS_const_add_pc
            const adj = 255 - opcodeBase;
            advancePc(Math.floor(adj / lineRange));
            break;
          }
          case 9: {
            // DW_LNS_fixed_advance_pc
            const adv = view.getUint16(pos, true);
            pos += 2;
            address = (address + adv) >>> 0;
            opIndex = 0;
            break;
          }
          case 12: {
            // DW_LNS_set_isa
            pos = readUleb128(debugLine, pos).nextOffset;
            break;
          }
          default: {
            const argCount = standardOpcodeLengths[opcode] ?? 0;
            for (let a = 0; a < argCount; a++) {
              pos = readUleb128(debugLine, pos).nextOffset;
            }
            break;
          }
        }
      } else {
        // Special opcode
        const adj = opcode - opcodeBase;
        const opAdvance = Math.floor(adj / lineRange);
        const lineAdvance = lineBase + (adj % lineRange);
        advancePc(opAdvance);
        line += lineAdvance;
        entries.push({
          address,
          file: resolveFile(fileIdx),
          line,
          column,
          isStmt,
          endSequence: false,
        });
      }
    }

    pos = unitEnd;
  }

  entries.sort((a, b) => {
    if (a.address !== b.address) {
      return a.address - b.address;
    }
    return Number(a.endSequence) - Number(b.endSequence);
  });
  return entries;
}

function validateElf32RiscvHeader(bytes: Uint8Array): DataView {
  if (bytes.length < 52) {
    throw new ElfParseError('ELF binary too small');
  }
  if (bytes[0] !== 0x7f || bytes[1] !== 0x45 || bytes[2] !== 0x4c || bytes[3] !== 0x46) {
    throw new ElfParseError('Invalid ELF magic header');
  }
  if (bytes[4] !== 1 || bytes[5] !== 1) {
    throw new ElfParseError('Only 32-bit little-endian ELF is supported');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const machine = view.getUint16(18, true);
  if (machine !== EM_RISCV) {
    throw new ElfParseError(`Unsupported ELF machine architecture: ${machine} (expected RISC-V ${EM_RISCV})`);
  }
  return view;
}

function parseElfSections(bytes: Uint8Array, view: DataView): ElfSection[] {
  const shoff = view.getUint32(32, true);
  const shentsize = view.getUint16(46, true);
  const shnum = view.getUint16(48, true);
  const shstrndx = view.getUint16(50, true);

  const rawSections: Array<{
    nameOff: number;
    type: number;
    flags: number;
    addr: number;
    offset: number;
    size: number;
    link: number;
    entsize: number;
  }> = [];

  for (let i = 0; i < shnum; i++) {
    const off = shoff + i * shentsize;
    if (off + 40 > bytes.length) {
      break;
    }
    rawSections.push({
      nameOff: view.getUint32(off, true),
      type: view.getUint32(off + 4, true),
      flags: view.getUint32(off + 8, true),
      addr: view.getUint32(off + 12, true),
      offset: view.getUint32(off + 16, true),
      size: view.getUint32(off + 20, true),
      link: view.getUint32(off + 24, true),
      entsize: view.getUint32(off + 36, true),
    });
  }

  const shstrRaw = rawSections[shstrndx];
  const shstrData = shstrRaw
    ? bytes.subarray(shstrRaw.offset, shstrRaw.offset + shstrRaw.size)
    : new Uint8Array(0);

  return rawSections.map((sec) => ({
    name: shstrData.length > 0 ? readCString(shstrData, sec.nameOff).value : '',
    type: sec.type,
    flags: sec.flags,
    addr: sec.addr,
    offset: sec.offset,
    size: sec.size,
    link: sec.link,
    entsize: sec.entsize,
  }));
}

interface RawSymtabEntry {
  name: string;
  address: number;
  size: number;
  type: number;
  bind: number;
  shndx: number;
}

function parseSymtabEntries(
  bytes: Uint8Array,
  view: DataView,
  sections: readonly ElfSection[],
): RawSymtabEntry[] {
  const entries: RawSymtabEntry[] = [];
  const symtabSec = sections.find((s) => s.type === SHT_SYMTAB);
  if (!symtabSec || symtabSec.entsize < 16) {
    return entries;
  }
  const strtabSec = sections[symtabSec.link];
  const strtab = strtabSec
    ? bytes.subarray(strtabSec.offset, strtabSec.offset + strtabSec.size)
    : new Uint8Array(0);

  const count = Math.floor(symtabSec.size / symtabSec.entsize);
  for (let i = 0; i < count; i++) {
    const off = symtabSec.offset + i * symtabSec.entsize;
    if (off + 16 > bytes.length) {
      break;
    }
    const stName = view.getUint32(off, true);
    const stValue = view.getUint32(off + 4, true);
    const stSize = view.getUint32(off + 8, true);
    const stInfo = bytes[off + 12];
    const stShndx = view.getUint16(off + 14, true);
    const name = stName > 0 && strtab.length > 0 ? readCString(strtab, stName).value : '';
    if (name) {
      entries.push({
        name,
        address: stValue,
        size: stSize,
        type: stInfo & 0x0f,
        bind: stInfo >> 4,
        shndx: stShndx,
      });
    }
  }
  return entries;
}

export function parseElf32(bytes: Uint8Array): ParsedElf {
  const view = validateElf32RiscvHeader(bytes);

  const entryPoint = view.getUint32(24, true);
  const phoff = view.getUint32(28, true);
  const phentsize = view.getUint16(42, true);
  const phnum = view.getUint16(44, true);

  const segments: ElfSegment[] = [];
  for (let i = 0; i < phnum; i++) {
    const off = phoff + i * phentsize;
    if (off + 32 > bytes.length) {
      break;
    }
    const pType = view.getUint32(off, true);
    if (pType !== PT_LOAD) {
      continue;
    }
    const offset = view.getUint32(off + 4, true);
    const vaddr = view.getUint32(off + 8, true);
    const paddr = view.getUint32(off + 12, true);
    const filesz = view.getUint32(off + 16, true);
    const memsz = view.getUint32(off + 20, true);
    const flags = view.getUint32(off + 24, true);
    const data = filesz > 0 ? bytes.slice(offset, offset + filesz) : new Uint8Array(0);
    segments.push({ vaddr, paddr, filesz, memsz, flags, data });
  }

  const sections = parseElfSections(bytes, view);
  const symbols: ElfSymbol[] = parseSymtabEntries(bytes, view, sections).map(
    ({ name, address, size, type, bind }) => ({
      name,
      address,
      size,
      type,
      bind,
    }),
  );

  // Extract .debug_line
  const debugLineSec = sections.find((s) => s.name === '.debug_line');
  const debugLineStrSec = sections.find((s) => s.name === '.debug_line_str');
  const debugLineStr = debugLineStrSec
    ? bytes.subarray(debugLineStrSec.offset, debugLineStrSec.offset + debugLineStrSec.size)
    : undefined;
  const lineTable = debugLineSec
    ? parseDwarfLineProgram(
        bytes.subarray(debugLineSec.offset, debugLineSec.offset + debugLineSec.size),
        debugLineStr,
      )
    : [];

  // Compute Flash & SRAM usage from PT_LOAD segments
  let flashUsedBytes = 0;
  let sramUsedBytes = 0;
  for (const seg of segments) {
    if (seg.paddr >= FLASH_BASE && seg.paddr < FLASH_BASE + FLASH_SIZE) {
      flashUsedBytes += seg.filesz;
    }
    if (seg.vaddr >= SRAM_BASE && seg.vaddr < SRAM_BASE + SRAM_SIZE) {
      sramUsedBytes += seg.memsz;
    }
  }

  return {
    entryPoint,
    segments,
    sections,
    symbols,
    lineTable,
    memoryUsage: {
      flashUsedBytes,
      flashTotalBytes: FLASH_SIZE,
      sramUsedBytes,
      sramTotalBytes: SRAM_SIZE,
    },
  };
}

export function resolveAddressToLocation(
  lineTable: readonly LineTableEntry[],
  pc: number,
): SourceLocation | null {
  if (lineTable.length === 0) {
    return null;
  }

  let lo = 0;
  let hi = lineTable.length - 1;
  let match: LineTableEntry | null = null;

  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const entry = lineTable[mid];
    if (entry.address <= pc) {
      match = entry;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  if (!match || match.endSequence || !match.file) {
    return null;
  }

  return {
    file: match.file,
    line: match.line,
    column: match.column,
  };
}

function normalizeDebugPath(filePath: string): string {
  return filePath.replace(/\\/g, '/').replace(/^\.\//, '');
}

export function debugPathsMatch(entryFile: string, targetFile: string): boolean {
  const normEntry = normalizeDebugPath(entryFile);
  const normTarget = normalizeDebugPath(targetFile);
  if (!normEntry || !normTarget) {
    return false;
  }
  return (
    normEntry === normTarget ||
    normEntry.endsWith(`/${normTarget}`) ||
    normTarget.endsWith(`/${normEntry}`)
  );
}

export function resolveLocationToAddresses(
  lineTable: readonly LineTableEntry[],
  file: string,
  line: number,
): number[] {
  const stmtAddrs: number[] = [];
  const fallbackAddrs: number[] = [];

  for (const entry of lineTable) {
    if (entry.endSequence || entry.line !== line || !debugPathsMatch(entry.file, file)) {
      continue;
    }
    const addr = entry.address >>> 0;
    if (entry.isStmt) {
      if (!stmtAddrs.includes(addr)) {
        stmtAddrs.push(addr);
      }
    } else if (!fallbackAddrs.includes(addr)) {
      fallbackAddrs.push(addr);
    }
  }

  return stmtAddrs.length > 0 ? stmtAddrs : fallbackAddrs;
}

const STT_SECTION = 3;
const STT_FILE = 4;
const SHN_UNDEF = 0;
const STB_LOCAL = 0;

/**
 * Parses a relocatable ELF32 (.o) symbol table and classifies each symbol as:
 * - 'T': global/weak defined symbol
 * - 'U': undefined external reference (SHN_UNDEF)
 * - 't': static/local symbol (STB_LOCAL)
 */
export function parseObjectSymbols(bytes: Uint8Array): ObjectSymbol[] {
  const view = validateElf32RiscvHeader(bytes);
  const sections = parseElfSections(bytes, view);
  return parseSymtabEntries(bytes, view, sections)
    .filter((entry) => entry.type !== STT_SECTION && entry.type !== STT_FILE)
    .map((entry) => {
      const kind: ObjectSymbolKind =
        entry.shndx === SHN_UNDEF ? 'U' : entry.bind === STB_LOCAL ? 't' : 'T';
      return {
        name: entry.name,
        kind,
        size: entry.size,
        address: entry.address,
        type: entry.type,
        bind: entry.bind,
        shndx: entry.shndx,
      };
    });
}

const STANDARD_MEMORY_SECTIONS: ReadonlyArray<{ name: string; region: MemoryRegionKind }> = [
  { name: '.text', region: 'flash' },
  { name: '.rodata', region: 'flash' },
  { name: '.data', region: 'sram' },
  { name: '.bss', region: 'sram' },
];

/**
 * Summarizes .text, .rodata, .data, and .bss section sizes alongside Flash/SRAM usage.
 */
export function summarizeElfMemoryMap(elf: ParsedElf): ElfMemoryMapSummary {
  const sections: ElfSectionMemoryInfo[] = STANDARD_MEMORY_SECTIONS.map(({ name, region }) => {
    const matched = elf.sections.find((s) => s.name === name);
    return {
      name,
      region,
      addr: matched?.addr ?? 0,
      size: matched?.size ?? 0,
    };
  });

  return {
    sections,
    flashUsedBytes: elf.memoryUsage.flashUsedBytes,
    flashTotalBytes: elf.memoryUsage.flashTotalBytes,
    sramUsedBytes: elf.memoryUsage.sramUsedBytes,
    sramTotalBytes: elf.memoryUsage.sramTotalBytes,
  };
}
