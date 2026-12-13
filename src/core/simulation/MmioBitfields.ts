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

export function buildLiveMmioRegisterMap(snapshot: SimulationSnapshot): Record<string, number> {
  return {
    '0x4000_0000': snapshot.sysRstSr >>> 0,
    '0x4000_0004': snapshot.sysCycleLo >>> 0,
    '0x4000_0008': snapshot.sysCycleHi >>> 0,
    '0x4000_1000': snapshot.gpioDir >>> 0,
    '0x4000_1004': snapshot.gpioOut >>> 0,
    '0x4000_1008': snapshot.gpioIn >>> 0,
    '0x4000_100C': 0,
    '0x4000_2000': snapshot.uart0Sr >>> 0,
    '0x4000_2004': 0,
    '0x4000_3000': snapshot.adc0Cr >>> 0,
    '0x4000_3004': snapshot.adc0Sr >>> 0,
    '0x4000_3008': snapshot.adc0Dr >>> 0,
    '0x4000_4000': snapshot.irqCtrlIer >>> 0,
    '0x4000_4004': snapshot.irqCtrlIpr >>> 0,
    '0x4000_4008': snapshot.irqCtrlPrio0 >>> 0,
    '0x4000_400C': snapshot.irqCtrlGie >>> 0,
    '0x4000_5000': snapshot.tim0Cr >>> 0,
    '0x4000_5004': snapshot.tim0Psc >>> 0,
    '0x4000_5008': snapshot.tim0Arr >>> 0,
    '0x4000_500C': snapshot.tim0Ccr >>> 0,
    '0x4000_5010': snapshot.tim0Sr >>> 0,
    '0x4000_5014': snapshot.tim0Ier >>> 0,
    '0x4000_5018': snapshot.tim0Cnt >>> 0,
    '0x4000_501C': (snapshot.tim0IcPeriod ?? 0) >>> 0,
    '0x4000_5020': (snapshot.tim0IcHigh ?? 0) >>> 0,
    '0x4000_5024': (snapshot.tim0IcSr ?? 0) >>> 0,
    '0x4000_6000': (snapshot.extiCr ?? 0) >>> 0,
    '0x4000_6004': (snapshot.extiSr ?? 0) >>> 0,
    '0x4000_6008': (snapshot.extiIer ?? 0) >>> 0,
    '0x4000_7000': 0,
    '0x4000_7004': (snapshot.wdtPr ?? 0) >>> 0,
    '0x4000_7008': (snapshot.wdtRlr ?? 0) >>> 0,
    '0x4000_700C': (snapshot.wdtSr ?? 0) >>> 0,
    '0x4000_8000': (snapshot.can0Cr ?? 0) >>> 0,
    '0x4000_8004': (snapshot.can0Sr ?? 0) >>> 0,
    '0x4000_8008': (snapshot.can0Ier ?? 0) >>> 0,
    '0x4000_800C': (snapshot.can0Isr ?? 0) >>> 0,
    '0x4000_8010': (snapshot.can0Btim ?? 0) >>> 0,
    '0x4000_8014': (snapshot.can0Filt0Id ?? 0) >>> 0,
    '0x4000_8018': (snapshot.can0Filt0Mask ?? 0) >>> 0,
    '0x4000_8040': (snapshot.can0TxId ?? 0) >>> 0,
    '0x4000_8044': (snapshot.can0TxDlc ?? 0) >>> 0,
    '0x4000_8090': (snapshot.can0RxId ?? 0) >>> 0,
    '0x4000_8094': (snapshot.can0RxDlc ?? 0) >>> 0,
    '0x4000_9000': (snapshot.plc0Cr ?? 0) >>> 0,
    '0x4000_9004': (snapshot.plc0Sr ?? 0) >>> 0,
    '0x4000_9008': (snapshot.plc0Ier ?? 0) >>> 0,
    '0x4000_900C': (snapshot.plc0Isr ?? 0) >>> 0,
    '0x4000_9010': (snapshot.plc0MacLo ?? 0) >>> 0,
    '0x4000_9014': (snapshot.plc0MacHi ?? 0) >>> 0,
    '0x4000_9018': (snapshot.plc0TxLen ?? 0) >>> 0,
    '0x4000_9020': (snapshot.plc0RxLen ?? 0) >>> 0,
    '0x4000_9028': (snapshot.plc0Nmk0 ?? 0) >>> 0,
    '0x4000_9038': (snapshot.plc0Nid0 ?? 0) >>> 0,
  };
}
