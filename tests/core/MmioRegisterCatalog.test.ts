import { describe, expect, it } from 'vitest';
import * as MemoryMap from '../../src/core/simulation/MemoryMap';
import {
  buildLiveMmioRegisterMap,
  extractBitfieldValue,
  getMmioRegisterValue,
  parseBitfieldResetValue,
} from '../../src/core/simulation/MmioBitfields';
import {
  createMmioRegisterBlock,
  MMIO_REGISTER_CATALOG,
  MMIO_REGISTER_COUNT,
  MMIO_REGISTER_INDEX,
  resetMmioRegisterBlock,
} from '../../src/core/simulation/MmioRegisterCatalog';
import {
  PLC0_BASE,
  PLC0_TCP_CMD_CONNECT,
  PLC0_TCP_CMD_OFFSET,
  PLC0_TCP_PEER_IP0_OFFSET,
  PLC0_TCP_PEER_IP3_OFFSET,
  PLC0_TCP_PEER_PORT_OFFSET,
  PLC0_TCP_TX_LEN_OFFSET,
} from '../../src/core/simulation/MemoryMap';
import { PeripheralBus } from '../../src/core/simulation/Peripherals';
import {
  createInitialSimulationSnapshot,
  SimulationSession,
} from '../../src/core/simulation/SimulationSession';
import { buildProgramElf, emitWriteMmio } from './rv32TestElf';

const EXPECTED_PERIPHERALS = [
  'SYS',
  'GPIO',
  'UART0',
  'ADC0',
  'IRQ_CTRL',
  'TIM0',
  'EXTI',
  'WDT',
  'CAN0',
  'PLC0',
] as const;

const MEMORY_MAP_ARRAY_WINDOW_OFFSETS = new Set([
  'CAN0_TX_DATA_OFFSET',
  'CAN0_RX_DATA_OFFSET',
]);

describe('MmioRegisterCatalog', () => {
  it('defines unique contiguous descriptors for every Ch 0-8 peripheral register with 1:1 MemoryMap parity', () => {
    expect(MMIO_REGISTER_COUNT).toBe(MMIO_REGISTER_CATALOG.length);

    const seenIds = new Set<string>();
    const seenAddresses = new Set<number>();
    const seenAddressKeys = new Set<string>();
    const seenPeripherals = new Set<string>();

    for (let i = 0; i < MMIO_REGISTER_CATALOG.length; i++) {
      const reg = MMIO_REGISTER_CATALOG[i]!;
      expect(reg.index).toBe(i);
      expect(MMIO_REGISTER_INDEX[reg.id]).toBe(i);
      expect(seenIds.has(reg.id)).toBe(false);
      expect(seenAddresses.has(reg.address)).toBe(false);
      expect(seenAddressKeys.has(reg.addressKey)).toBe(false);
      expect(reg.address).toBe((reg.baseAddress + reg.offset) >>> 0);
      expect(reg.address % 4).toBe(0);
      expect(reg.addressKey).toMatch(/^0x[0-9A-F]{4}_[0-9A-F]{4}$/);
      expect(reg.label).toBe(`${reg.peripheral}->${reg.name}`);

      seenIds.add(reg.id);
      seenAddresses.add(reg.address);
      seenAddressKeys.add(reg.addressKey);
      seenPeripherals.add(reg.peripheral);

      // Bitfield validity & uniqueness within register
      expect(reg.bitfields.length).toBeGreaterThan(0);
      const seenBfNames = new Set<string>();
      for (const bf of reg.bitfields) {
        expect(seenBfNames.has(bf.name)).toBe(false);
        seenBfNames.add(bf.name);
        const parts = bf.bits.split(':');
        const msb = Number.parseInt(parts[0] ?? '', 10);
        const lsb = parts.length > 1 ? Number.parseInt(parts[1] ?? '', 10) : msb;
        expect(Number.isInteger(msb) && Number.isInteger(lsb)).toBe(true);
        expect(msb).toBeGreaterThanOrEqual(lsb);
        expect(lsb).toBeGreaterThanOrEqual(0);
        expect(msb).toBeLessThanOrEqual(31);
        const expectedBfReset = extractBitfieldValue(reg.resetValue, bf.bits);
        const actualBfReset = parseBitfieldResetValue(bf.resetValue);
        expect(actualBfReset).toBe(expectedBfReset);
      }
    }

    for (const p of EXPECTED_PERIPHERALS) {
      expect(seenPeripherals.has(p)).toBe(true);
    }

    // Explicitly verify previously missing PLC0 TCP and TIM0 IC registers are present with expected addressKeys
    const expectedKeySpots: Record<string, string> = {
      TIM0_IC_PERIOD: '0x4000_501C',
      TIM0_IC_HIGH: '0x4000_5020',
      TIM0_IC_SR: '0x4000_5024',
      PLC0_TCP_CMD: '0x4000_9040',
      PLC0_TCP_PEER_IP0: '0x4000_9044',
      PLC0_TCP_PEER_IP1: '0x4000_9048',
      PLC0_TCP_PEER_IP2: '0x4000_904C',
      PLC0_TCP_PEER_IP3: '0x4000_9050',
      PLC0_TCP_PEER_PORT: '0x4000_9054',
      PLC0_TCP_TX_LEN: '0x4000_9058',
      PLC0_TCP_TX_FIFO: '0x4000_905C',
      PLC0_TCP_RX_LEN: '0x4000_9060',
      PLC0_TCP_RX_FIFO: '0x4000_9064',
    };
    for (const [requiredId, expectedKey] of Object.entries(expectedKeySpots)) {
      const found = MMIO_REGISTER_CATALOG.find((entry) => entry.id === requiredId);
      expect(found, `Missing required register ${requiredId}`).toBeDefined();
      expect(found!.addressKey).toBe(expectedKey);
    }

    // Write-to-pop RX FIFO head registers expose RW register access with R-only head bitfields
    for (const popId of ['CAN0_RX_ID', 'CAN0_RX_DLC', 'PLC0_RX_LEN', 'PLC0_TCP_RX_LEN'] as const) {
      const reg = MMIO_REGISTER_CATALOG[MMIO_REGISTER_INDEX[popId]]!;
      expect(reg.access).toBe('RW');
      for (const bf of reg.bitfields) {
        expect(bf.access, `${popId}.${bf.name} should be read-only`).toBe('R');
      }
    }

    // 1:1 parity with every scalar *_OFFSET constant exported by MemoryMap.ts
    const expectedFromMemoryMap = new Map<string, number>();
    for (const [key, val] of Object.entries(MemoryMap)) {
      if (!key.endsWith('_OFFSET') || typeof val !== 'number') {
        continue;
      }
      if (MEMORY_MAP_ARRAY_WINDOW_OFFSETS.has(key)) {
        continue;
      }
      const id = key.slice(0, -'_OFFSET'.length);
      const peripheral = EXPECTED_PERIPHERALS.find((p) => id.startsWith(`${p}_`));
      expect(peripheral, `Unknown peripheral prefix for ${key}`).toBeDefined();
      const base = (MemoryMap as Record<string, unknown>)[`${peripheral!}_BASE`];
      expect(typeof base, `Missing ${peripheral!}_BASE`).toBe('number');
      expectedFromMemoryMap.set(id, ((base as number) + val) >>> 0);
    }

    expect(MMIO_REGISTER_CATALOG.length).toBe(expectedFromMemoryMap.size);
    for (const [id, expectedAddr] of expectedFromMemoryMap) {
      const reg = MMIO_REGISTER_CATALOG.find((entry) => entry.id === id);
      expect(reg, `Catalog missing MemoryMap register ${id}`).toBeDefined();
      expect(reg!.address).toBe(expectedAddr);
    }
  });

  it('matches fresh PeripheralBus reset reads and initializes contiguous Uint32Array register blocks', () => {
    const bus = new PeripheralBus();
    const block = createMmioRegisterBlock();
    expect(block).toBeInstanceOf(Uint32Array);
    expect(block.length).toBe(MMIO_REGISTER_COUNT);

    for (const reg of MMIO_REGISTER_CATALOG) {
      const readRes = bus.read32(reg.address);
      expect(readRes.ok, `PeripheralBus rejected ${reg.id} at ${reg.addressKey}`).toBe(true);
      expect(reg.resetValue, `Reset mismatch for ${reg.id}`).toBe(readRes.value >>> 0);
      expect(block[reg.index]).toBe(reg.resetValue);
    }

    // Independent literal spot-checks from hardware spec
    expect(block[MMIO_REGISTER_INDEX.SYS_RST_SR]).toBe(0x0000_0001);
    expect(block[MMIO_REGISTER_INDEX.UART0_SR]).toBe(0x0000_0001);
    expect(block[MMIO_REGISTER_INDEX.TIM0_ARR]).toBe(1000);
    expect(block[MMIO_REGISTER_INDEX.TIM0_CCR]).toBe(500);
    expect(block[MMIO_REGISTER_INDEX.WDT_RLR]).toBe(0x0fff);
    expect(block[MMIO_REGISTER_INDEX.CAN0_SR]).toBe(0x0000_0002);
    expect(block[MMIO_REGISTER_INDEX.PLC0_SR]).toBe(0x0000_0010);
    expect(block[MMIO_REGISTER_INDEX.PLC0_MAC_LO]).toBe(0x0000_0001);
    expect(block[MMIO_REGISTER_INDEX.PLC0_MAC_HI]).toBe(0x0000_02cc);

    // Resetting a slice inside a larger contiguous backing store preserves neighbors
    const stride = MMIO_REGISTER_COUNT;
    const arena = new Uint32Array(stride * 3);
    arena.fill(0xdead_beef);
    resetMmioRegisterBlock(arena, stride);
    for (let i = 0; i < stride; i++) {
      expect(arena[i]).toBe(0xdead_beef);
      expect(arena[stride + i]).toBe(MMIO_REGISTER_CATALOG[i]!.resetValue);
      expect(arena[stride * 2 + i]).toBe(0xdead_beef);
    }

    // Mutate and reset standalone block at default offset 0
    block.fill(0);
    resetMmioRegisterBlock(block);
    expect(block[MMIO_REGISTER_INDEX.TIM0_ARR]).toBe(1000);
    expect(block[MMIO_REGISTER_INDEX.PLC0_SR]).toBe(0x10);

    // Out-of-bounds guards
    expect(() => resetMmioRegisterBlock(new Uint32Array(MMIO_REGISTER_COUNT - 1))).toThrow(RangeError);
    expect(() => resetMmioRegisterBlock(arena, stride * 2 + 1)).toThrow(RangeError);
    expect(() => resetMmioRegisterBlock(arena, -1)).toThrow(RangeError);
  });

  it('derives createInitialSimulationSnapshot defaults and flat fields from MMIO catalog reset values', () => {
    const initial = createInitialSimulationSnapshot();
    expect(initial.status).toBe('idle');
    expect(initial.mmioRegisters).toBeInstanceOf(Uint32Array);
    expect(initial.mmioRegisters.length).toBe(MMIO_REGISTER_COUNT);

    for (const reg of MMIO_REGISTER_CATALOG) {
      expect(initial.mmioRegisters[reg.index], `initial mmio[${reg.id}]`).toBe(reg.resetValue);
    }

    // Spot-check flat fields match catalog reset literals
    expect(initial.sysRstSr).toBe(0x0000_0001);
    expect(initial.uart0Sr).toBe(0x0000_0001);
    expect(initial.tim0Arr).toBe(1000);
    expect(initial.tim0Ccr).toBe(500);
    expect(initial.wdtRlr).toBe(0x0fff);
    expect(initial.can0Sr).toBe(0x0000_0002);
    expect(initial.plc0Sr).toBe(0x0000_0010);
    expect(initial.plc0MacLo).toBe(0x0000_0001);
    expect(initial.plc0MacHi).toBe(0x0000_02cc);
    expect(initial.plc0TcpPeerIp).toEqual([0, 0, 0, 0]);
    expect(initial.plc0TcpPeerPort).toBe(0);
    expect(initial.cpVoltageMv).toBe(12000);
    expect(initial.ppVoltageMv).toBe(3300);

    // Mutating the returned snapshot's mmioRegisters does not corrupt subsequent calls
    initial.mmioRegisters[MMIO_REGISTER_INDEX.TIM0_ARR] = 9999;
    expect(createInitialSimulationSnapshot().mmioRegisters[MMIO_REGISTER_INDEX.TIM0_ARR]).toBe(1000);
  });

  it('derives buildLiveMmioRegisterMap and getMmioRegisterValue from catalog including PLC0 TCP registers', () => {
    const initial = createInitialSimulationSnapshot();
    const initialMap = buildLiveMmioRegisterMap(initial);
    expect(Object.keys(initialMap).length).toBe(MMIO_REGISTER_COUNT);
    for (const reg of MMIO_REGISTER_CATALOG) {
      expect(initialMap[reg.addressKey], `map[${reg.id}]`).toBe(reg.resetValue);
      expect(getMmioRegisterValue(initial, reg)).toBe(reg.resetValue);
    }

    // Verify PLC0 TCP registers propagate from live firmware writes through SimulationSession public seam
    const insns: number[] = [];
    emitWriteMmio(insns, PLC0_BASE + PLC0_TCP_PEER_IP0_OFFSET, 0xfe80_0000);
    emitWriteMmio(insns, PLC0_BASE + PLC0_TCP_PEER_IP3_OFFSET, 0xfe15_1182);
    emitWriteMmio(insns, PLC0_BASE + PLC0_TCP_PEER_PORT_OFFSET, 15118);
    emitWriteMmio(insns, PLC0_BASE + PLC0_TCP_TX_LEN_OFFSET, 32);
    emitWriteMmio(insns, PLC0_BASE + PLC0_TCP_CMD_OFFSET, PLC0_TCP_CMD_CONNECT);
    insns.push(0x0010_0073); // ebreak

    const session = new SimulationSession();
    session.loadElf(buildProgramElf(insns));
    session.step(100);

    const liveSnap = session.getSnapshot();
    const liveMap = buildLiveMmioRegisterMap(liveSnap);
    expect(liveMap['0x4000_9040']).toBe(PLC0_TCP_CMD_CONNECT);
    expect(liveMap['0x4000_9044']).toBe(0xfe80_0000);
    expect(liveMap['0x4000_9050']).toBe(0xfe15_1182);
    expect(liveMap['0x4000_9054']).toBe(15118);
    expect(liveMap['0x4000_9058']).toBe(32);

    // Fail fast on a truncated MMIO register block rather than silently returning 0
    const truncated = { ...liveSnap, mmioRegisters: new Uint32Array(1) };
    expect(() =>
      getMmioRegisterValue(truncated, MMIO_REGISTER_CATALOG[MMIO_REGISTER_INDEX.PLC0_TCP_PEER_PORT]!),
    ).toThrow(RangeError);
    expect(() => buildLiveMmioRegisterMap(truncated)).toThrow(RangeError);
  });
});
