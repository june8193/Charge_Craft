import { describe, expect, it } from 'vitest';
import type { ParsedElf } from '../../src/core/build/ElfParser';
import {
  ADC0_BASE,
  ADC0_CR_OFFSET,
  ADC0_CR_START,
  ADC0_DR_OFFSET,
  ADC0_SR_OFFSET,
  CAN0_BASE,
  CAN0_BTIM_OFFSET,
  CAN0_CR_EN,
  CAN0_CR_FDF,
  CAN0_CR_OFFSET,
  CAN0_FILT0_ID_OFFSET,
  CAN0_FILT0_MASK_OFFSET,
  CAN0_FILT_EN,
  CAN0_TX_DLC_OFFSET,
  CAN0_TX_ID_OFFSET,
  CYCLES_PER_MS,
  EXTI_BASE,
  EXTI_CR_EN,
  EXTI_CR_OFFSET,
  EXTI_CR_RISING,
  EXTI_IER_OFFSET,
  EXTI_IER_RCD,
  FLASH_BASE,
  FLASH_SIZE,
  GPIO_BASE,
  GPIO_DIR_OFFSET,
  GPIO_OUT_OFFSET,
  PIN_CONTACTOR_COIL,
  PIN_INLET_LOCK_CMD,
  PIN_S2_SWITCH,
  PIN_STATUS_LED,
  PLC0_BASE,
  PLC0_CR_EN,
  PLC0_CR_OFFSET,
  PLC0_MAC_HI_OFFSET,
  PLC0_MAC_LO_OFFSET,
  PLC0_NID0_OFFSET,
  PLC0_NMK0_OFFSET,
  PLC0_SR_OFFSET,
  PLC0_SR_TCP_RXNE,
  PLC0_TCP_CMD_CONNECT,
  PLC0_TCP_CMD_OFFSET,
  PLC0_TCP_PEER_IP0_OFFSET,
  PLC0_TCP_PEER_IP1_OFFSET,
  PLC0_TCP_PEER_IP2_OFFSET,
  PLC0_TCP_PEER_IP3_OFFSET,
  PLC0_TCP_PEER_PORT_OFFSET,
  PLC0_TCP_RX_LEN_OFFSET,
  SRAM_SIZE,
  TIM0_BASE,
  TIM0_CR_EN,
  TIM0_CR_OFFSET,
  TIM0_IC_SR_CAP_FLAG,
  WDT_BASE,
  WDT_KR_ENABLE,
  WDT_KR_OFFSET,
  WDT_KR_UNLOCK,
  WDT_PR_OFFSET,
  WDT_RLR_OFFSET,
} from '../../src/core/simulation/MemoryMap';
import {
  MMIO_REGISTER_CATALOG,
  MMIO_REGISTER_COUNT,
  MMIO_REGISTER_INDEX,
} from '../../src/core/simulation/MmioRegisterCatalog';
import {
  PLANT_FLAG_CONTACTOR_CLOSED,
  PLANT_FLAG_CP_GLITCH_ACTIVE,
  PLANT_FLAG_DIODE_SHORT,
  PLANT_FLAG_EVCC_INLET_MODE,
  PLANT_FLAG_INLET_LOCK_CMD_ON,
  PLANT_FLAG_INLET_LOCK_STALLED,
  PLANT_FLAG_INLET_LOCKED,
  PLANT_FLAG_RCD_TRIPPED,
  PLANT_FLAG_RELAY_WELDED,
  PLANT_FLAG_S2_SWITCH_ON,
  SCOPE_CH_AUX,
  SCOPE_CH_COIL,
  SCOPE_CH_FAULT,
  SCOPE_CH_STATUS,
  SNAPSHOT_REASON_AUX,
  SNAPSHOT_REASON_STEP,
  SnapshotRingBuffer,
} from '../../src/core/simulation/OscilloscopeTrace';
import { PeripheralBus } from '../../src/core/simulation/Peripherals';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { TestbedPlant } from '../../src/core/simulation/TestbedPlant';

function lui(rd: number, imm20: number): number {
  return (((imm20 & 0xfffff) << 12) | ((rd & 0x1f) << 7) | 0x37) >>> 0;
}

function addi(rd: number, rs1: number, imm12: number): number {
  return (((imm12 & 0xfff) << 20) | ((rs1 & 0x1f) << 15) | ((rd & 0x1f) << 7) | 0x13) >>> 0;
}

function sw(rs2: number, rs1: number, imm12: number): number {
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

function jal(rd: number, offsetBytes: number): number {
  const imm = offsetBytes & 0x1fffff;
  const b20 = (imm >>> 20) & 1;
  const b10_1 = (imm >>> 1) & 0x3ff;
  const b11 = (imm >>> 11) & 1;
  const b19_12 = (imm >>> 12) & 0xff;
  return ((b20 << 31) | (b10_1 << 21) | (b11 << 20) | (b19_12 << 12) | ((rd & 0x1f) << 7) | 0x6f) >>> 0;
}

function bne(rs1: number, rs2: number, offsetBytes: number): number {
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

function emitLoadImm32(out: number[], rd: number, value: number): void {
  const uval = value >>> 0;
  const hi20 = ((uval + 0x800) >>> 12) & 0xfffff;
  const lo12 = (uval - (hi20 << 12)) & 0xfff;
  out.push(lui(rd, hi20));
  if (lo12 !== 0) {
    out.push(addi(rd, rd, lo12));
  }
}

function emitWriteMmio(out: number[], addr: number, value: number): void {
  emitLoadImm32(out, 1, addr);
  emitLoadImm32(out, 2, value);
  out.push(sw(2, 1, 0));
}

function buildProgramElf(words: number[]): ParsedElf {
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

describe('SnapshotRingBuffer contiguous MMIO block & Zero-GC storage', () => {
  it('stores contiguous MMIO register slices and all plant/fault telemetry with wrap-around isolation', () => {
    const ring = new SnapshotRingBuffer(3);
    const allFlags =
      PLANT_FLAG_CONTACTOR_CLOSED |
      PLANT_FLAG_DIODE_SHORT |
      PLANT_FLAG_CP_GLITCH_ACTIVE |
      PLANT_FLAG_RCD_TRIPPED |
      PLANT_FLAG_RELAY_WELDED |
      PLANT_FLAG_EVCC_INLET_MODE |
      PLANT_FLAG_S2_SWITCH_ON |
      PLANT_FLAG_INLET_LOCK_CMD_ON |
      PLANT_FLAG_INLET_LOCKED |
      PLANT_FLAG_INLET_LOCK_STALLED;

    // Record 4 entries into a capacity-3 buffer so slot 0 wraps and is overwritten
    for (let i = 0; i < 4; i++) {
      ring.record(
        {
          cycleCount: (i + 1) * 100,
          pc: 0x0800_0000 + i * 4,
          cpVoltageMv: i === 1 ? 6000 : 9000 + i * 100,
          evCpVoltageMv: i === 1 ? 9000 : 12000,
          ppVoltageMv: 1500 + i * 10,
          currentMa: i * 10_000,
          tempC: 20 + i * 15,
          evseCpPwmDutyPermille: i === 1 ? 533 : null,
          pinMask: i === 1 ? SCOPE_CH_COIL | SCOPE_CH_STATUS | SCOPE_CH_AUX : SCOPE_CH_FAULT,
          plantFlags: i === 1 ? allFlags : 0,
          reason: i === 1 ? SNAPSHOT_REASON_AUX : SNAPSHOT_REASON_STEP,
        },
        undefined,
        i === 3
          ? undefined
          : (dest, destOffset) => {
              dest.fill(0, destOffset, destOffset + MMIO_REGISTER_COUNT);
              dest[destOffset + MMIO_REGISTER_INDEX.TIM0_IC_PERIOD] = 10_000 + i;
              dest[destOffset + MMIO_REGISTER_INDEX.CAN0_TX_ID] = 0x100 + i;
              dest[destOffset + MMIO_REGISTER_INDEX.PLC0_TCP_PEER_PORT] = 15118 + i;
            },
      );
    }

    const meta = ring.getMeta();
    expect(meta).toEqual({ minCycle: 200, maxCycle: 400, count: 3 });

    // Query surviving entry at cycle 200
    const entry2 = ring.findAtOrBeforeCycle(250);
    expect(entry2).not.toBeNull();
    expect(entry2!.cycleCount).toBe(200);
    expect(entry2!.mmioRegisters).toBeInstanceOf(Uint32Array);
    expect(entry2!.mmioRegisters.length).toBe(MMIO_REGISTER_COUNT);
    expect(entry2!.mmioRegisters[MMIO_REGISTER_INDEX.TIM0_IC_PERIOD]).toBe(10_001);
    expect(entry2!.mmioRegisters[MMIO_REGISTER_INDEX.CAN0_TX_ID]).toBe(0x101);
    expect(entry2!.mmioRegisters[MMIO_REGISTER_INDEX.PLC0_TCP_PEER_PORT]).toBe(15119);
    expect(entry2!.cpVoltageMv).toBe(6000);
    expect(entry2!.evCpVoltageMv).toBe(9000);
    expect(entry2!.ppVoltageMv).toBe(1510);
    expect(entry2!.currentMa).toBe(10_000);
    expect(entry2!.tempC).toBe(35);
    expect(entry2!.evseCpPwmDutyPermille).toBe(533);
    expect(entry2!.plantFlags).toBe(allFlags);

    // Overwritten slot (cycle 400 replaced cycle 100) with omitted fillMmioBlock must reset to catalog defaults
    const entry4 = ring.findAtOrBeforeCycle(400);
    expect(entry4).not.toBeNull();
    expect(entry4!.cycleCount).toBe(400);
    expect(entry4!.mmioRegisters[MMIO_REGISTER_INDEX.TIM0_IC_PERIOD]).toBe(0);
    expect(entry4!.mmioRegisters[MMIO_REGISTER_INDEX.CAN0_TX_ID]).toBe(0);
    expect(entry4!.mmioRegisters[MMIO_REGISTER_INDEX.TIM0_ARR]).toBe(1000);
    expect(entry4!.mmioRegisters[MMIO_REGISTER_INDEX.PLC0_SR]).toBe(0x10);
    expect(entry4!.evseCpPwmDutyPermille).toBeNull();
    expect(entry4!.plantFlags).toBe(0);
  });

  it('snapshots every catalog register via PeripheralBus.writeMmioSnapshot without read side effects', () => {
    const bus = new PeripheralBus();
    const plant = new TestbedPlant(bus);

    // Fresh reset parity across entire catalog
    const resetSnap = new Uint32Array(MMIO_REGISTER_COUNT);
    bus.writeMmioSnapshot(resetSnap);
    for (const reg of MMIO_REGISTER_CATALOG) {
      expect(resetSnap[reg.index], `Reset snapshot mismatch for ${reg.id}`).toBe(reg.resetValue);
    }

    // Mutate Ch 3-8 peripherals and queue ADC EOC + PLC TCP RX payload
    plant.setEvccInletMode(true);
    plant.setCpVoltageMv(9000);
    plant.setEvseCpPwmDutyPermille(500);
    bus.write32(TIM0_BASE + TIM0_CR_OFFSET, TIM0_CR_EN);
    for (let c = 1; c <= 10_000; c++) {
      bus.setCycleCount(c);
    }

    bus.write32(ADC0_BASE + ADC0_CR_OFFSET, ADC0_CR_START);
    bus.setCycleCount(10_200);
    expect(bus.read32(ADC0_BASE + ADC0_SR_OFFSET).value & 1).toBe(1);

    bus.write32(EXTI_BASE + EXTI_CR_OFFSET, EXTI_CR_EN | EXTI_CR_RISING);
    bus.write32(EXTI_BASE + EXTI_IER_OFFSET, EXTI_IER_RCD);
    bus.setRcdTrip(true);

    bus.write32(WDT_BASE + WDT_KR_OFFSET, WDT_KR_UNLOCK);
    bus.write32(WDT_BASE + WDT_PR_OFFSET, 7);
    bus.write32(WDT_BASE + WDT_RLR_OFFSET, 0x0555);
    bus.write32(WDT_BASE + WDT_KR_OFFSET, WDT_KR_ENABLE);

    bus.write32(CAN0_BASE + CAN0_CR_OFFSET, CAN0_CR_EN | CAN0_CR_FDF);
    bus.write32(CAN0_BASE + CAN0_BTIM_OFFSET, 0x0012_3456);
    bus.write32(CAN0_BASE + CAN0_FILT0_ID_OFFSET, 0x123);
    bus.write32(CAN0_BASE + CAN0_FILT0_MASK_OFFSET, CAN0_FILT_EN | 0x7ff);
    bus.write32(CAN0_BASE + CAN0_TX_ID_OFFSET, 0x201);
    bus.write32(CAN0_BASE + CAN0_TX_DLC_OFFSET, 8);

    bus.write32(PLC0_BASE + PLC0_CR_OFFSET, PLC0_CR_EN);
    bus.setPlcLinkUp(true);
    bus.write32(PLC0_BASE + PLC0_MAC_LO_OFFSET, 0xaabb_ccdd);
    bus.write32(PLC0_BASE + PLC0_MAC_HI_OFFSET, 0x1122);
    bus.write32(PLC0_BASE + PLC0_NMK0_OFFSET, 0xdead_beef);
    bus.write32(PLC0_BASE + PLC0_NID0_OFFSET, 0x1234_5678);
    bus.write32(PLC0_BASE + PLC0_TCP_PEER_IP0_OFFSET, 0xfe80_0000);
    bus.write32(PLC0_BASE + PLC0_TCP_PEER_IP1_OFFSET, 0x0000_0000);
    bus.write32(PLC0_BASE + PLC0_TCP_PEER_IP2_OFFSET, 0x0250_56ff);
    bus.write32(PLC0_BASE + PLC0_TCP_PEER_IP3_OFFSET, 0xfe15_1182);
    bus.write32(PLC0_BASE + PLC0_TCP_PEER_PORT_OFFSET, 15118);
    bus.write32(PLC0_BASE + PLC0_TCP_CMD_OFFSET, PLC0_TCP_CMD_CONNECT);
    expect(bus.injectPlcTcpRxPayload(new Uint8Array([0x01, 0xfe, 0x80, 0x01]))).toBe(true);

    // Capture into a non-zero offset inside a larger arena
    const arena = new Uint32Array(MMIO_REGISTER_COUNT * 2);
    arena.fill(0x5a5a_5a5a);
    bus.writeMmioSnapshot(arena, MMIO_REGISTER_COUNT);

    // Neighbor region untouched
    for (let i = 0; i < MMIO_REGISTER_COUNT; i++) {
      expect(arena[i]).toBe(0x5a5a_5a5a);
    }

    const base = MMIO_REGISTER_COUNT;
    expect(arena[base + MMIO_REGISTER_INDEX.TIM0_IC_PERIOD]).toBe(10_000);
    expect(arena[base + MMIO_REGISTER_INDEX.TIM0_IC_HIGH]).toBe(5000);
    expect(arena[base + MMIO_REGISTER_INDEX.TIM0_IC_SR] & TIM0_IC_SR_CAP_FLAG).toBe(TIM0_IC_SR_CAP_FLAG);
    expect(arena[base + MMIO_REGISTER_INDEX.EXTI_CR]).toBe(EXTI_CR_EN | EXTI_CR_RISING);
    expect(arena[base + MMIO_REGISTER_INDEX.EXTI_SR]).toBe(1);
    expect(arena[base + MMIO_REGISTER_INDEX.EXTI_IER]).toBe(EXTI_IER_RCD);
    expect(arena[base + MMIO_REGISTER_INDEX.WDT_PR]).toBe(7);
    expect(arena[base + MMIO_REGISTER_INDEX.WDT_RLR]).toBe(0x0555);
    expect(arena[base + MMIO_REGISTER_INDEX.WDT_SR]).toBe(1);
    expect(arena[base + MMIO_REGISTER_INDEX.CAN0_BTIM]).toBe(0x0012_3456);
    expect(arena[base + MMIO_REGISTER_INDEX.CAN0_FILT0_ID]).toBe(0x123);
    expect(arena[base + MMIO_REGISTER_INDEX.CAN0_FILT0_MASK]).toBe((CAN0_FILT_EN | 0x7ff) >>> 0);
    expect(arena[base + MMIO_REGISTER_INDEX.CAN0_TX_ID]).toBe(0x201);
    expect(arena[base + MMIO_REGISTER_INDEX.PLC0_MAC_LO]).toBe(0xaabb_ccdd);
    expect(arena[base + MMIO_REGISTER_INDEX.PLC0_MAC_HI]).toBe(0x1122);
    expect(arena[base + MMIO_REGISTER_INDEX.PLC0_NMK0]).toBe(0xdead_beef);
    expect(arena[base + MMIO_REGISTER_INDEX.PLC0_NID0]).toBe(0x1234_5678);
    expect(arena[base + MMIO_REGISTER_INDEX.PLC0_TCP_PEER_IP0]).toBe(0xfe80_0000);
    expect(arena[base + MMIO_REGISTER_INDEX.PLC0_TCP_PEER_IP3]).toBe(0xfe15_1182);
    expect(arena[base + MMIO_REGISTER_INDEX.PLC0_TCP_PEER_PORT]).toBe(15118);
    expect(arena[base + MMIO_REGISTER_INDEX.PLC0_TCP_CMD]).toBe(PLC0_TCP_CMD_CONNECT);
    expect(arena[base + MMIO_REGISTER_INDEX.PLC0_TCP_RX_LEN]).toBe(4);

    // Side-effect-free guarantee: EOC still set and TCP RX queue still intact
    expect(bus.read32(ADC0_BASE + ADC0_SR_OFFSET).value & 1).toBe(1);
    expect(bus.read32(PLC0_BASE + PLC0_SR_OFFSET).value & PLC0_SR_TCP_RXNE).toBe(PLC0_SR_TCP_RXNE);
    expect(bus.read32(PLC0_BASE + PLC0_TCP_RX_LEN_OFFSET).value).toBe(4);
    expect(arena[base + MMIO_REGISTER_INDEX.ADC0_DR]).toBe(bus.read32(ADC0_BASE + ADC0_DR_OFFSET).value);

    // Bounds guards
    expect(() => bus.writeMmioSnapshot(new Uint32Array(MMIO_REGISTER_COUNT - 1))).toThrow(RangeError);
    expect(() => bus.writeMmioSnapshot(arena, MMIO_REGISTER_COUNT + 1)).toThrow(RangeError);
    expect(() => bus.writeMmioSnapshot(arena, -1)).toThrow(RangeError);
  });

  it('restores historical Ch 3-8 registers, telemetry, and fault/plant flags with zero live leakage', () => {
    const insns: number[] = [];

    // Phase 1 setup: GPIO (S2 + Inlet Lock Cmd + Status LED), TIM0 IC, EXTI, WDT, CAN0, PLC0 L2/TCP
    emitWriteMmio(insns, GPIO_BASE + GPIO_DIR_OFFSET, (1 << PIN_S2_SWITCH) | (1 << PIN_STATUS_LED) | (1 << PIN_INLET_LOCK_CMD));
    emitWriteMmio(insns, GPIO_BASE + GPIO_OUT_OFFSET, (1 << PIN_S2_SWITCH) | (1 << PIN_INLET_LOCK_CMD));
    emitWriteMmio(insns, TIM0_BASE + TIM0_CR_OFFSET, TIM0_CR_EN);
    emitWriteMmio(insns, EXTI_BASE + EXTI_CR_OFFSET, EXTI_CR_EN | EXTI_CR_RISING);
    emitWriteMmio(insns, EXTI_BASE + EXTI_IER_OFFSET, EXTI_IER_RCD);
    emitWriteMmio(insns, WDT_BASE + WDT_KR_OFFSET, WDT_KR_UNLOCK);
    emitWriteMmio(insns, WDT_BASE + WDT_PR_OFFSET, 500);
    emitWriteMmio(insns, WDT_BASE + WDT_RLR_OFFSET, 0x0400);
    emitWriteMmio(insns, WDT_BASE + WDT_KR_OFFSET, WDT_KR_ENABLE);
    emitWriteMmio(insns, CAN0_BASE + CAN0_CR_OFFSET, CAN0_CR_EN | CAN0_CR_FDF);
    emitWriteMmio(insns, CAN0_BASE + CAN0_BTIM_OFFSET, 0x0011_2233);
    emitWriteMmio(insns, CAN0_BASE + CAN0_FILT0_ID_OFFSET, 0x111);
    emitWriteMmio(insns, CAN0_BASE + CAN0_FILT0_MASK_OFFSET, CAN0_FILT_EN | 0x7ff);
    emitWriteMmio(insns, CAN0_BASE + CAN0_TX_ID_OFFSET, 0x201);
    emitWriteMmio(insns, CAN0_BASE + CAN0_TX_DLC_OFFSET, 8);
    emitWriteMmio(insns, PLC0_BASE + PLC0_CR_OFFSET, PLC0_CR_EN);
    emitWriteMmio(insns, PLC0_BASE + PLC0_MAC_LO_OFFSET, 0x0102_0304);
    emitWriteMmio(insns, PLC0_BASE + PLC0_MAC_HI_OFFSET, 0x0506);
    emitWriteMmio(insns, PLC0_BASE + PLC0_NMK0_OFFSET, 0xaaaa_bbbb);
    emitWriteMmio(insns, PLC0_BASE + PLC0_NID0_OFFSET, 0xcccc_dddd);
    emitWriteMmio(insns, PLC0_BASE + PLC0_TCP_PEER_IP0_OFFSET, 0xfe80_0000);
    emitWriteMmio(insns, PLC0_BASE + PLC0_TCP_PEER_IP1_OFFSET, 0x0000_0000);
    emitWriteMmio(insns, PLC0_BASE + PLC0_TCP_PEER_IP2_OFFSET, 0x0250_56ff);
    emitWriteMmio(insns, PLC0_BASE + PLC0_TCP_PEER_IP3_OFFSET, 0xfe15_1182);
    emitWriteMmio(insns, PLC0_BASE + PLC0_TCP_PEER_PORT_OFFSET, 15118);

    // Spin in Phase 1 while inlet lock completes (~20 ms) and TIM0 IC captures
    // Wait ~25ms (250,000 cycles; 2 cycles per loop -> 125,000 iterations)
    emitLoadImm32(insns, 3, 125_000);
    insns.push(addi(3, 3, -1));
    insns.push(bne(3, 0, -4));
    // Marker: turn on STATUS_LED right before phase 2 mutations so ring definitely snapshots Phase 1
    emitWriteMmio(insns, GPIO_BASE + GPIO_OUT_OFFSET, (1 << PIN_S2_SWITCH) | (1 << PIN_STATUS_LED) | (1 << PIN_INLET_LOCK_CMD));

    // Mutate Ch 3-8 registers in Phase 2
    emitWriteMmio(insns, WDT_BASE + WDT_KR_OFFSET, WDT_KR_UNLOCK);
    emitWriteMmio(insns, WDT_BASE + WDT_PR_OFFSET, 600);
    emitWriteMmio(insns, WDT_BASE + WDT_RLR_OFFSET, 0x0999);
    emitWriteMmio(insns, CAN0_BASE + CAN0_BTIM_OFFSET, 0x0077_8899);
    emitWriteMmio(insns, CAN0_BASE + CAN0_FILT0_ID_OFFSET, 0x333);
    emitWriteMmio(insns, CAN0_BASE + CAN0_TX_ID_OFFSET, 0x402);
    emitWriteMmio(insns, PLC0_BASE + PLC0_MAC_LO_OFFSET, 0xdead_beef);
    emitWriteMmio(insns, PLC0_BASE + PLC0_MAC_HI_OFFSET, 0x00ff);
    emitWriteMmio(insns, PLC0_BASE + PLC0_NMK0_OFFSET, 0x1122_3344);
    emitWriteMmio(insns, PLC0_BASE + PLC0_NID0_OFFSET, 0x5566_7788);
    emitWriteMmio(insns, PLC0_BASE + PLC0_TCP_PEER_IP0_OFFSET, 0x2001_0db8);
    emitWriteMmio(insns, PLC0_BASE + PLC0_TCP_PEER_PORT_OFFSET, 443);
    emitWriteMmio(insns, EXTI_BASE + EXTI_CR_OFFSET, 0);
    emitWriteMmio(insns, EXTI_BASE + EXTI_IER_OFFSET, 0);
    emitWriteMmio(insns, GPIO_BASE + GPIO_OUT_OFFSET, 0);
    // Halt in idle loop
    insns.push(jal(0, 0));

    const session = new SimulationSession();
    session.loadElf(buildProgramElf(insns));
    session.applyTestbedStimulus({
      evccInletMode: true,
      cpMv: 9000,
      evseCpDutyPermille: 500,
      ppMv: 1500,
      currentMa: 16_000,
      tempC: 32,
      diodeShort: false,
      rcdTrip: false,
      relayWelded: false,
      inletLockStall: false,
    });

    // Step until Phase 1 finishes setup, inlet lock completes (20ms), and STATUS_LED turns ON
    // Wait: loop1 finishes at ~25ms; run 25.002ms then check STATUS_LED snapshot
    session.step(26 * CYCLES_PER_MS);
    const phase1Summary = session
      .listSnapshotSummaries()
      .find((entry) => (entry.gpioOut & (1 << PIN_STATUS_LED)) !== 0);
    expect(phase1Summary).toBeDefined();
    const phase1Cycle = phase1Summary!.cycleCount;

    // Now inject Phase 2 faults & plant mutations AFTER Phase 1 (also flips evccInletMode true -> false)
    session.applyTestbedStimulus({
      evccInletMode: false,
      cpMv: 12_000,
      evseCpDutyPermille: 250,
      ppMv: 3000,
      currentMa: 42_000,
      tempC: 88,
      diodeShort: true,
      rcdTrip: true,
      relayWelded: true,
      inletLockStall: true,
      glitch: { mv: -3000, durationCycles: 5000 },
    });
    // Record a Phase 2 snapshot explicitly via stepInstruction()
    session.stepInstruction();
    const phase2Live = session.getSnapshot();
    const phase2Cycle = phase2Live.cycleCount;

    expect(phase2Live.hardFault).toBeNull();
    expect(phase2Live.gpioOut).toBe(0);
    expect(phase2Live.currentMa).toBe(42_000);
    expect(phase2Live.tempC).toBe(88);
    expect(phase2Live.diodeShort).toBe(true);
    expect(phase2Live.rcdTripped).toBe(true);
    expect(phase2Live.relayWelded).toBe(true);
    expect(phase2Live.inletLockStalled).toBe(true);
    expect(phase2Live.cpGlitchActive).toBe(true);
    expect(phase2Live.evccInletMode).toBe(false);
    expect(phase2Live.contactorClosed).toBe(false);
    expect(phase2Live.s2SwitchOn).toBe(false);
    expect(phase2Live.inletLockCmdOn).toBe(false);
    expect(phase2Live.inletLocked).toBe(false);
    expect(phase2Live.can0TxId).toBe(0x402);
    expect(phase2Live.plc0MacLo).toBe(0xdead_beef);
    expect(phase2Live.plc0TcpPeerPort).toBe(443);

    // Clear all faults in Phase 3 (at a later cycle) to prove Phase 2 true-flags are also preserved verbatim
    session.stepInstruction();
    session.applyTestbedStimulus({
      diodeShort: false,
      rcdTrip: false,
      relayWelded: false,
      inletLockStall: false,
      currentMa: 0,
      tempC: 25,
    });
    session.step(10_000); // glitch expires
    session.stepInstruction();
    const phase3Live = session.getSnapshot();
    expect(phase3Live.diodeShort).toBe(false);
    expect(phase3Live.rcdTripped).toBe(false);
    expect(phase3Live.relayWelded).toBe(false);
    expect(phase3Live.inletLockStalled).toBe(false);
    expect(phase3Live.cpGlitchActive).toBe(false);
    expect(phase3Live.currentMa).toBe(0);
    expect(phase3Live.tempC).toBe(25);

    // Query Phase 1 historical snapshot — zero leakage from Phase 2 or Phase 3!
    const restored1 = session.getSnapshotAtCycle(phase1Cycle);
    expect(restored1).not.toBeNull();
    expect(restored1!.cycleCount).toBe(phase1Cycle);
    expect(restored1!.tim0IcPeriod).toBe(10_000);
    expect(restored1!.tim0IcHigh).toBe(5000);
    expect(restored1!.tim0IcSr! & TIM0_IC_SR_CAP_FLAG).toBe(TIM0_IC_SR_CAP_FLAG);
    expect(restored1!.extiCr).toBe(EXTI_CR_EN | EXTI_CR_RISING);
    expect(restored1!.extiIer).toBe(EXTI_IER_RCD);
    expect(restored1!.wdtPr).toBe(500);
    expect(restored1!.wdtRlr).toBe(0x0400);
    expect(restored1!.wdtSr).toBe(1);
    expect(restored1!.can0Cr).toBe(CAN0_CR_EN | CAN0_CR_FDF);
    expect(restored1!.can0Btim).toBe(0x0011_2233);
    expect(restored1!.can0Filt0Id).toBe(0x111);
    expect(restored1!.can0Filt0Mask).toBe((CAN0_FILT_EN | 0x7ff) >>> 0);
    expect(restored1!.can0TxId).toBe(0x201);
    expect(restored1!.can0TxDlc).toBe(8);
    expect(restored1!.plc0Cr).toBe(PLC0_CR_EN);
    expect(restored1!.plc0MacLo).toBe(0x0102_0304);
    expect(restored1!.plc0MacHi).toBe(0x0506);
    expect(restored1!.plc0Nmk0).toBe(0xaaaa_bbbb);
    expect(restored1!.plc0Nid0).toBe(0xcccc_dddd);
    expect(restored1!.plc0TcpPeerIp).toEqual([0xfe80_0000, 0x0000_0000, 0x0250_56ff, 0xfe15_1182]);
    expect(restored1!.plc0TcpPeerPort).toBe(15118);
    expect(restored1!.evCpVoltageMv).toBe(9000);
    expect(restored1!.ppVoltageMv).toBe(1500);
    expect(restored1!.evseCpPwmDutyPermille).toBe(500);
    expect(restored1!.currentMa).toBe(16_000);
    expect(restored1!.tempC).toBe(32);
    expect(restored1!.evccInletMode).toBe(true);
    expect(restored1!.contactorClosed).toBe(false);
    expect(restored1!.s2SwitchOn).toBe(true);
    expect(restored1!.inletLockCmdOn).toBe(true);
    expect(restored1!.inletLocked).toBe(true);
    expect(restored1!.diodeShort).toBe(false);
    expect(restored1!.rcdTripped).toBe(false);
    expect(restored1!.relayWelded).toBe(false);
    expect(restored1!.inletLockStalled).toBe(false);
    expect(restored1!.cpGlitchActive).toBe(false);

    // Query Phase 2 historical snapshot — fault flags that were TRUE at Phase 2 stay TRUE even after Phase 3 cleared them!
    const restored2 = session.getSnapshotAtCycle(phase2Cycle);
    expect(restored2).not.toBeNull();
    expect(restored2!.cycleCount).toBe(phase2Cycle);
    expect(restored2!.currentMa).toBe(42_000);
    expect(restored2!.tempC).toBe(88);
    expect(restored2!.evseCpPwmDutyPermille).toBe(250);
    expect(restored2!.diodeShort).toBe(true);
    expect(restored2!.rcdTripped).toBe(true);
    expect(restored2!.relayWelded).toBe(true);
    expect(restored2!.inletLockStalled).toBe(true);
    expect(restored2!.cpGlitchActive).toBe(true);
    expect(restored2!.evccInletMode).toBe(false);
    expect(restored2!.contactorClosed).toBe(false);
    expect(restored2!.s2SwitchOn).toBe(false);
    expect(restored2!.inletLockCmdOn).toBe(false);
    expect(restored2!.inletLocked).toBe(false);
    expect(restored2!.can0TxId).toBe(0x402);
    expect(restored2!.plc0MacLo).toBe(0xdead_beef);
    expect(restored2!.plc0TcpPeerPort).toBe(443);

    // Live head remains untouched after historical lookups
    const headAfterLookups = session.getSnapshot();
    expect(headAfterLookups.cycleCount).toBe(phase3Live.cycleCount);
    expect(headAfterLookups.diodeShort).toBe(false);
    expect(headAfterLookups.currentMa).toBe(0);
    const resumed = session.stepInstruction();
    expect(resumed.cyclesExecuted).toBe(1);
    expect(session.getSnapshot().cycleCount).toBe(phase3Live.cycleCount + 1);
  });

  it('preserves contactorClosed transitions in historical snapshots without live leakage', () => {
    const insns: number[] = [];
    emitWriteMmio(insns, GPIO_BASE + GPIO_DIR_OFFSET, 1 << PIN_CONTACTOR_COIL);
    emitWriteMmio(insns, GPIO_BASE + GPIO_OUT_OFFSET, 1 << PIN_CONTACTOR_COIL);
    // Wait ~30 ms (150,000 iterations * 2 insns) while contactor closes at 20 ms
    emitLoadImm32(insns, 3, 150_000);
    insns.push(addi(3, 3, -1));
    insns.push(bne(3, 0, -4));
    // Turn contactor coil OFF so contactor opens 20 ms later
    emitWriteMmio(insns, GPIO_BASE + GPIO_OUT_OFFSET, 0);
    insns.push(jal(0, 0));

    const session = new SimulationSession();
    session.loadElf(buildProgramElf(insns));
    session.applyTestbedStimulus({ evccInletMode: false });

    // Before 20 ms contactor delay completes: contactorClosed is false
    session.step(5 * CYCLES_PER_MS);
    session.stepInstruction();
    const openCycle = session.getSnapshot().cycleCount;
    expect(session.getSnapshot().contactorClosed).toBe(false);

    // After 20 ms delay completes (before coil turns off at ~30 ms): contactorClosed is true
    session.step(20 * CYCLES_PER_MS);
    session.stepInstruction();
    const closedCycle = session.getSnapshot().cycleCount;
    expect(session.getSnapshot().contactorClosed).toBe(true);

    // After coil turns off and another 25 ms elapses: contactorClosed returns to false
    session.step(35 * CYCLES_PER_MS);
    session.stepInstruction();
    expect(session.getSnapshot().contactorClosed).toBe(false);

    expect(session.getSnapshotAtCycle(openCycle)!.contactorClosed).toBe(false);
    expect(session.getSnapshotAtCycle(closedCycle)!.contactorClosed).toBe(true);
    expect(session.getSnapshotAtCycle(closedCycle)!.evccInletMode).toBe(false);
  });
});
