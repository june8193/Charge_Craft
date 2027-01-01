import {
  MMIO_REGISTER_CATALOG,
  type MmioRegisterDescriptor,
} from './MmioRegisterCatalog';
import type { SimulationSnapshot } from './SimulationSession';

export function formatHex32(value: number): string {
  return `0x${(value >>> 0).toString(16).padStart(8, '0')}`;
}

export function extractBitfieldValue(regValue: number, bitsSpec: string): number {
  const parts = bitsSpec.split(':');
  const msb = Number.parseInt(parts[0] ?? '0', 10);
  const lsb = parts.length > 1 ? Number.parseInt(parts[1] ?? '0', 10) : msb;
  if (!Number.isFinite(msb) || !Number.isFinite(lsb) || msb < lsb || msb > 31 || lsb < 0) {
    return 0;
  }
  const width = msb - lsb + 1;
  const mask = width === 32 ? 0xffffffff : ((1 << width) - 1) >>> 0;
  return ((regValue >>> lsb) & mask) >>> 0;
}

export function parseBitfieldResetValue(resetValue: string): number {
  const cleaned = resetValue.trim().replace(/_/g, '');
  if (!cleaned) {
    return 0;
  }
  const parsed = Number.parseInt(cleaned, cleaned.startsWith('0x') || cleaned.startsWith('0X') ? 16 : 10);
  return Number.isFinite(parsed) ? parsed >>> 0 : 0;
}

export function isBitfieldActive(liveValue: number, resetValue: string): boolean {
  return liveValue !== 0 || liveValue !== parseBitfieldResetValue(resetValue);
}

export function getMmioRegisterValue(
  snapshot: SimulationSnapshot,
  descriptor: MmioRegisterDescriptor,
): number {
  const block = snapshot.mmioRegisters;
  if (descriptor.index >= block.length) {
    throw new RangeError(
      `MMIO register block length ${block.length} does not cover ${descriptor.id} (index ${descriptor.index})`,
    );
  }
  return block[descriptor.index]! >>> 0;
}

export function buildLiveMmioRegisterMap(snapshot: SimulationSnapshot): Record<string, number> {
  const out: Record<string, number> = {};
  for (const reg of MMIO_REGISTER_CATALOG) {
    out[reg.addressKey] = getMmioRegisterValue(snapshot, reg);
  }
  return out;
}
