import { describe, expect, it } from 'vitest';
import {
  IRQ_NUM_PLC0,
  PERIPHERAL_WINDOW_SIZE,
  PLC0_BASE,
  PLC0_CR_EN,
  PLC0_CR_LOOPBACK,
  PLC0_CR_OFFSET,
  PLC0_ISR_L2_RXIF,
  PLC0_ISR_L2_TXIF,
  PLC0_ISR_OFFSET,
  PLC0_MAC_HI_OFFSET,
  PLC0_MAC_LO_OFFSET,
  PLC0_MAX_FRAME_LEN,
  PLC0_MIN_FRAME_LEN,
  PLC0_NID0_OFFSET,
  PLC0_NID1_OFFSET,
  PLC0_NMK0_OFFSET,
  PLC0_RX_FIFO_OFFSET,
  PLC0_RX_LEN_OFFSET,
  PLC0_SR_L2_RXNE,
  PLC0_SR_L2_TX_EMPTY,
  PLC0_SR_LINK_UP,
  PLC0_SR_OFFSET,
  PLC0_TX_FIFO_OFFSET,
  PLC0_TX_LEN_OFFSET,
} from '../../src/core/simulation/MemoryMap';
import { PeripheralBus } from '../../src/core/simulation/Peripherals';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import {
  BUILD_STAGE_2_OVERLAY_FILES,
  SYSTEM_OVERLAY_FILES,
} from '../../src/core/starter/systemOverlay';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';

describe('PLC0 L2 Raw Ethernet FIFO Peripheral & ISR_PLC0 (M7-01)', () => {
  it('places all PLC0 L2 registers within PERIPHERAL_WINDOW_SIZE and defines IRQ_NUM_PLC0 = 4', () => {
    expect(PLC0_BASE).toBe(0x40009000);
    expect(IRQ_NUM_PLC0).toBe(4);
    expect(PLC0_MIN_FRAME_LEN).toBe(60);
    expect(PLC0_MAX_FRAME_LEN).toBe(1518);
    expect(PLC0_NID1_OFFSET + 4).toBeLessThanOrEqual(PERIPHERAL_WINDOW_SIZE);
  });

  it('exposes PLC0_TypeDef, PLC0 base/IRQ macros, and L2 bitfields in read-only <mcu.h>', () => {
    const mcuH = BUILD_STAGE_2_OVERLAY_FILES['system/include/mcu.h'];
    expect(mcuH).toBeDefined();
    expect(mcuH).toContain('#define PLC0_BASE');
    expect(mcuH).toContain('0x40009000UL');
    expect(mcuH).toContain('#define IRQ_NUM_PLC0');
    expect(mcuH).toContain('PLC0_TypeDef');
    expect(mcuH).toContain('#define PLC0');
    expect(mcuH).toContain('PLC0_CR_EN');
    expect(mcuH).toContain('PLC0_SR_L2_RXNE');
    expect(mcuH).toContain('PLC0_SR_LINK_UP');
    expect(mcuH).toContain('PLC0_ISR_L2_RXIF');
  });

  it('supports MAC/NMK/NID configuration, 60B..1518B loopback TX/RX FIFO, and W1C ISR', () => {
    const bus = new PeripheralBus();
    bus.write32(PLC0_BASE + PLC0_CR_OFFSET, PLC0_CR_EN | PLC0_CR_LOOPBACK);

    // MAC, NMK, NID read/write
    bus.write32(PLC0_BASE + PLC0_MAC_LO_OFFSET, 0x11223344);
    bus.write32(PLC0_BASE + PLC0_MAC_HI_OFFSET, 0x000002aa);
    expect(bus.read32(PLC0_BASE + PLC0_MAC_LO_OFFSET).value).toBe(0x11223344);
    expect(bus.read32(PLC0_BASE + PLC0_MAC_HI_OFFSET).value).toBe(0x000002aa);

    for (let i = 0; i < 4; i++) {
      bus.write32(PLC0_BASE + PLC0_NMK0_OFFSET + i * 4, 0xa0b0c0d0 + i);
      expect(bus.read32(PLC0_BASE + PLC0_NMK0_OFFSET + i * 4).value).toBe(0xa0b0c0d0 + i);
    }
    bus.write32(PLC0_BASE + PLC0_NID0_OFFSET, 0x12345678);
    bus.write32(PLC0_BASE + PLC0_NID1_OFFSET, 0x00abcdef);
    expect(bus.read32(PLC0_BASE + PLC0_NID0_OFFSET).value).toBe(0x12345678);
    expect(bus.read32(PLC0_BASE + PLC0_NID1_OFFSET).value).toBe(0x00abcdef);

    const srInit = bus.read32(PLC0_BASE + PLC0_SR_OFFSET).value;
    expect(srInit & PLC0_SR_LINK_UP).toBeTruthy();
    expect(srInit & PLC0_SR_L2_TX_EMPTY).toBeTruthy();
    expect(srInit & PLC0_SR_L2_RXNE).toBe(0);

    // Invalid lengths (<60 or >1518) must not enqueue a TX frame
    bus.write32(PLC0_BASE + PLC0_TX_LEN_OFFSET, 59);
    bus.write32(PLC0_BASE + PLC0_TX_LEN_OFFSET, 1519);

    // Send 60-byte frame (15 words) via loopback
    const frame60 = new Uint8Array(60);
    frame60[12] = 0x88;
    frame60[13] = 0xe1; // EtherType 0x88E1
    for (let i = 14; i < 60; i++) frame60[i] = i & 0xff;

    bus.write32(PLC0_BASE + PLC0_TX_LEN_OFFSET, 60);
    for (let i = 0; i < 60; i += 4) {
      const w =
        (frame60[i]! |
          (frame60[i + 1]! << 8) |
          (frame60[i + 2]! << 16) |
          (frame60[i + 3]! << 24)) >>>
        0;
      bus.write32(PLC0_BASE + PLC0_TX_FIFO_OFFSET, w);
    }

    // Advance cycles to drain TX -> loopback RX
    bus.setCycleCount(1000);

    const srAfter = bus.read32(PLC0_BASE + PLC0_SR_OFFSET).value;
    expect(srAfter & PLC0_SR_L2_RXNE).toBeTruthy();
    expect(bus.read32(PLC0_BASE + PLC0_ISR_OFFSET).value & (PLC0_ISR_L2_TXIF | PLC0_ISR_L2_RXIF)).toBe(
      PLC0_ISR_L2_TXIF | PLC0_ISR_L2_RXIF,
    );

    // Read RX_LEN and 15 words from RX_FIFO
    expect(bus.read32(PLC0_BASE + PLC0_RX_LEN_OFFSET).value).toBe(60);
    const rxBytes = new Uint8Array(60);
    for (let i = 0; i < 60; i += 4) {
      const w = bus.read32(PLC0_BASE + PLC0_RX_FIFO_OFFSET).value;
      rxBytes[i] = w & 0xff;
      rxBytes[i + 1] = (w >>> 8) & 0xff;
      rxBytes[i + 2] = (w >>> 16) & 0xff;
      rxBytes[i + 3] = (w >>> 24) & 0xff;
    }
    expect(Array.from(rxBytes)).toEqual(Array.from(frame60));
    expect(bus.read32(PLC0_BASE + PLC0_SR_OFFSET).value & PLC0_SR_L2_RXNE).toBe(0);

    // W1C ISR
    bus.write32(PLC0_BASE + PLC0_ISR_OFFSET, PLC0_ISR_L2_RXIF | PLC0_ISR_L2_TXIF);
    expect(bus.read32(PLC0_BASE + PLC0_ISR_OFFSET).value).toBe(0);

    // Test 1518B max boundary (380 words, last word has 2 valid bytes)
    const frame1518 = new Uint8Array(1518);
    frame1518[12] = 0x86;
    frame1518[13] = 0xdd;
    frame1518[1517] = 0x5a;
    bus.write32(PLC0_BASE + PLC0_TX_LEN_OFFSET, 1518);
    for (let i = 0; i < 1518; i += 4) {
      const w =
        ((frame1518[i] ?? 0) |
          ((frame1518[i + 1] ?? 0) << 8) |
          ((frame1518[i + 2] ?? 0) << 16) |
          ((frame1518[i + 3] ?? 0) << 24)) >>>
        0;
      bus.write32(PLC0_BASE + PLC0_TX_FIFO_OFFSET, w);
    }
    bus.setCycleCount(2000);
    expect(bus.read32(PLC0_BASE + PLC0_RX_LEN_OFFSET).value).toBe(1518);
    let lastWord = 0;
    for (let i = 0; i < 380; i++) {
      lastWord = bus.read32(PLC0_BASE + PLC0_RX_FIFO_OFFSET).value;
    }
    expect((lastWord >>> 8) & 0xff).toBe(0x5a);
    expect(bus.read32(PLC0_BASE + PLC0_SR_OFFSET).value & PLC0_SR_L2_RXNE).toBe(0);
  });

  it('dispatches ISR_PLC0 (IRQ_NUM_PLC0 = 4) when L2 RX frame arrives in a compiled ELF', async () => {
    const vfs = new WorkspaceVfs({
      overlayFiles: { ...SYSTEM_OVERLAY_FILES, ...BUILD_STAGE_2_OVERLAY_FILES },
      playerFiles: [
        {
          path: 'src/main.c',
          mtimeSeq: 1,
          content: `#include <mcu.h>
#include <stdint.h>

volatile uint32_t g_rx_len = 0;
volatile uint32_t g_rx_ethertype = 0;

void ISR_PLC0(void) {
  if (PLC0->ISR & PLC0_ISR_L2_RXIF) {
    uint32_t len = PLC0->RX_LEN;
    uint32_t words = (len + 3u) / 4u;
    uint32_t w[16];
    for (uint32_t i = 0; i < words && i < 16u; i++) {
      w[i] = PLC0->RX_FIFO;
    }
    g_rx_len = len;
    g_rx_ethertype = ((w[3] & 0xFFu) << 8) | ((w[3] >> 8) & 0xFFu);
    PLC0->ISR = PLC0_ISR_L2_RXIF;
  }
  IRQ_CTRL->IPR = (1u << IRQ_NUM_PLC0);
}

int main(void) {
  PLC0->CR = PLC0_CR_EN | PLC0_CR_LOOPBACK;
  PLC0->IER = PLC0_IER_L2_RXIE;
  IRQ_CTRL->IER |= (1u << IRQ_NUM_PLC0);
  __enable_irq();

  PLC0->TX_LEN = 60u;
  for (uint32_t i = 0; i < 15u; i++) {
    PLC0->TX_FIFO = (i == 3u) ? 0x0000E188u : (0x11223300u + i);
  }

  while (g_rx_len == 0u) {
  }
  return 0;
}
`,
        },
      ],
    });

    const buildEngine = new BuildEngine(new NativeCompilerToolchain());
    const build = await buildEngine.build(vfs);
    expect(build.ok ? '' : build.rawLog).toBe('');
    if (!build.ok) return;

    const session = new SimulationSession();
    session.loadElf(build.elf);
    session.step(10_000);
    const snap = session.getSnapshot();

    expect(snap.status).toBe('halted');
    const symLen = snap.watchVariables.find((w) => w.name === 'g_rx_len');
    const symEther = snap.watchVariables.find((w) => w.name === 'g_rx_ethertype');
    expect(symLen?.rawBytes[0]).toBe(60);
    expect(symEther ? (symEther.rawBytes[0] | (symEther.rawBytes[1] << 8)) : 0).toBe(0x88e1);
  });
});
