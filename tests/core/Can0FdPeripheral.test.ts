import { describe, expect, it } from 'vitest';
import {
  CAN0_BASE,
  CAN0_BTIM_OFFSET,
  CAN0_CR_BRS,
  CAN0_CR_EN,
  CAN0_CR_FDF,
  CAN0_CR_LOOPBACK,
  CAN0_CR_OFFSET,
  CAN0_DLC_BRS,
  CAN0_DLC_FDF,
  CAN0_FILT0_ID_OFFSET,
  CAN0_FILT0_MASK_OFFSET,
  CAN0_FILT1_ID_OFFSET,
  CAN0_FILT1_MASK_OFFSET,
  CAN0_IER_ERRIE,
  CAN0_IER_OFFSET,
  CAN0_ISR_ERRIF,
  CAN0_ISR_OFFSET,
  CAN0_RX_DATA_OFFSET,
  CAN0_RX_DLC_OFFSET,
  CAN0_RX_ID_OFFSET,
  CAN0_SR_BUS_OFF,
  CAN0_SR_ERR_CNT_SHIFT,
  CAN0_SR_OFFSET,
  CAN0_SR_RXNE,
  CAN0_SR_TX_EMPTY,
  CAN0_SR_TX_FULL,
  CAN0_TX_DATA_OFFSET,
  CAN0_TX_DLC_OFFSET,
  CAN0_TX_ID_OFFSET,
  IRQ_NUM_CAN0,
  PERIPHERAL_WINDOW_SIZE,
} from '../../src/core/simulation/MemoryMap';
import { canDlcToBytes, PeripheralBus } from '../../src/core/simulation/Peripherals';
import { buildLiveMmioRegisterMap } from '../../src/core/simulation/MmioBitfields';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import {
  BUILD_STAGE_2_OVERLAY_FILES,
  SYSTEM_OVERLAY_FILES,
} from '../../src/core/starter/systemOverlay';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';

describe('CAN0 CAN-FD 64B Peripheral & ISR_CAN0 (M6-03)', () => {
  it('maps ISO 11898-1:2015 DLC 0..15 to 0..64 bytes and keeps registers inside PERIPHERAL_WINDOW_SIZE', () => {
    expect(canDlcToBytes(0, true)).toBe(0);
    expect(canDlcToBytes(8, true)).toBe(8);
    expect(canDlcToBytes(9, true)).toBe(12);
    expect(canDlcToBytes(10, true)).toBe(16);
    expect(canDlcToBytes(11, true)).toBe(20);
    expect(canDlcToBytes(12, true)).toBe(24);
    expect(canDlcToBytes(13, true)).toBe(32);
    expect(canDlcToBytes(14, true)).toBe(48);
    expect(canDlcToBytes(15, true)).toBe(64);
    // Classical CAN clamps DLC > 8 to 8 bytes
    expect(canDlcToBytes(15, false)).toBe(8);

    expect(CAN0_RX_DATA_OFFSET + 15 * 4).toBeLessThan(PERIPHERAL_WINDOW_SIZE);
    expect(IRQ_NUM_CAN0).toBe(3);
  });

  it('exposes CAN0_TypeDef and CAN0 base/IRQ macros in read-only <mcu.h>', () => {
    const mcuH = BUILD_STAGE_2_OVERLAY_FILES['system/include/mcu.h'];
    expect(mcuH).toBeDefined();
    expect(mcuH).toContain('#define CAN0_BASE');
    expect(mcuH).toContain('0x40008000UL');
    expect(mcuH).toContain('CAN0_TypeDef');
    expect(mcuH).toContain('#define CAN0');
    expect(mcuH).toContain('#define IRQ_NUM_CAN0');
  });

  it('supports 64B CAN-FD loopback TX/RX with FDF/BRS and 4-bank ID mask filtering', () => {
    const bus = new PeripheralBus();
    bus.write32(CAN0_BASE + CAN0_CR_OFFSET, CAN0_CR_EN | CAN0_CR_FDF | CAN0_CR_BRS | CAN0_CR_LOOPBACK);
    bus.write32(CAN0_BASE + CAN0_BTIM_OFFSET, 0x001c_0001);
    expect(bus.read32(CAN0_BASE + CAN0_BTIM_OFFSET).value).toBe(0x001c_0001);

    // Configure Bank 0: exact match 0x110; Bank 1: range 0x200..0x20F
    bus.write32(CAN0_BASE + CAN0_FILT0_ID_OFFSET, 0x110);
    bus.write32(CAN0_BASE + CAN0_FILT0_MASK_OFFSET, 0x7ff);
    bus.write32(CAN0_BASE + CAN0_FILT1_ID_OFFSET, 0x200);
    bus.write32(CAN0_BASE + CAN0_FILT1_MASK_OFFSET, 0x7f0);

    // Send 64B (DLC 15) frame to 0x110 in loopback
    for (let w = 0; w < 16; w++) {
      bus.write32(CAN0_BASE + CAN0_TX_DATA_OFFSET + w * 4, 0x01020300 + w);
    }
    bus.write32(CAN0_BASE + CAN0_TX_ID_OFFSET, 0x110);
    bus.write32(CAN0_BASE + CAN0_TX_DLC_OFFSET, 15 | CAN0_DLC_FDF | CAN0_DLC_BRS);
    bus.setCycleCount(600);

    expect(bus.read32(CAN0_BASE + CAN0_SR_OFFSET).value & CAN0_SR_RXNE).toBe(CAN0_SR_RXNE);
    expect(bus.read32(CAN0_BASE + CAN0_RX_ID_OFFSET).value).toBe(0x110);
    expect(bus.read32(CAN0_BASE + CAN0_RX_DLC_OFFSET).value).toBe(15 | CAN0_DLC_FDF | CAN0_DLC_BRS);
    expect(bus.read32(CAN0_BASE + CAN0_RX_DATA_OFFSET).value).toBe(0x01020300);
    expect(bus.read32(CAN0_BASE + CAN0_RX_DATA_OFFSET + 15 * 4).value).toBe(0x0102030f);

    // Pop RX FIFO
    bus.write32(CAN0_BASE + CAN0_RX_DLC_OFFSET, 0);
    expect(bus.read32(CAN0_BASE + CAN0_SR_OFFSET).value & CAN0_SR_RXNE).toBe(0);

    // Non-matching ID 0x355 must be filtered out; 0x205 must be accepted by Bank 1
    bus.injectCanRxFrame({ id: 0x355, dlc: 8, fdf: true, brs: false, data: new Uint8Array(8).fill(0xaa) });
    expect(bus.read32(CAN0_BASE + CAN0_SR_OFFSET).value & CAN0_SR_RXNE).toBe(0);

    bus.injectCanRxFrame({ id: 0x205, dlc: 9, fdf: true, brs: true, data: new Uint8Array(12).fill(0x5a) });
    expect(bus.read32(CAN0_BASE + CAN0_SR_OFFSET).value & CAN0_SR_RXNE).toBe(CAN0_SR_RXNE);
    expect(bus.read32(CAN0_BASE + CAN0_RX_ID_OFFSET).value).toBe(0x205);
    expect(bus.read32(CAN0_BASE + CAN0_RX_DLC_OFFSET).value).toBe(9 | CAN0_DLC_FDF | CAN0_DLC_BRS);
  });

  it('signals TX_FULL when TX FIFO overflows capacity and BUS_OFF + ERRIF on bus-off', () => {
    const bus = new PeripheralBus();
    bus.write32(CAN0_BASE + CAN0_CR_OFFSET, CAN0_CR_EN | CAN0_CR_FDF);
    bus.write32(CAN0_BASE + CAN0_IER_OFFSET, CAN0_IER_ERRIE);

    expect(bus.read32(CAN0_BASE + CAN0_SR_OFFSET).value & CAN0_SR_TX_EMPTY).toBe(CAN0_SR_TX_EMPTY);

    // Queue 4 frames (capacity = 4) -> TX_FULL becomes 1
    for (let i = 0; i < 4; i++) {
      bus.write32(CAN0_BASE + CAN0_TX_ID_OFFSET, 0x210 + i);
      bus.write32(CAN0_BASE + CAN0_TX_DLC_OFFSET, 8 | CAN0_DLC_FDF);
    }
    const srFull = bus.read32(CAN0_BASE + CAN0_SR_OFFSET).value;
    expect(srFull & CAN0_SR_TX_FULL).toBe(CAN0_SR_TX_FULL);
    expect(srFull & CAN0_SR_TX_EMPTY).toBe(0);

    // Trigger Bus-Off
    bus.setCanBusOff(true, 256);
    const srOff = bus.read32(CAN0_BASE + CAN0_SR_OFFSET).value;
    expect(srOff & CAN0_SR_BUS_OFF).toBe(CAN0_SR_BUS_OFF);
    expect((srOff >>> CAN0_SR_ERR_CNT_SHIFT) & 0xff).toBe(255);
    expect(bus.read32(CAN0_BASE + CAN0_ISR_OFFSET).value & CAN0_ISR_ERRIF).toBe(CAN0_ISR_ERRIF);

    // W1C clears ISR.ERRIF; disabling & re-enabling CR.EN recovers from Bus-Off
    bus.write32(CAN0_BASE + CAN0_ISR_OFFSET, CAN0_ISR_ERRIF);
    expect(bus.read32(CAN0_BASE + CAN0_ISR_OFFSET).value & CAN0_ISR_ERRIF).toBe(0);
    bus.setCanBusOff(false, 0);
    bus.write32(CAN0_BASE + CAN0_CR_OFFSET, 0);
    bus.write32(CAN0_BASE + CAN0_CR_OFFSET, CAN0_CR_EN | CAN0_CR_FDF);
    expect(bus.read32(CAN0_BASE + CAN0_SR_OFFSET).value & CAN0_SR_BUS_OFF).toBe(0);
  });

  it('preempts into weak crt0 ISR_CAN0 (IRQ_NUM_CAN0 = 3) in SimulationSession and exposes CAN0 in Watch MMIO', async () => {
    const vfs = new WorkspaceVfs({
      overlayFiles: { ...SYSTEM_OVERLAY_FILES, ...BUILD_STAGE_2_OVERLAY_FILES },
      playerFiles: [
        {
          path: 'src/main.c',
          mtimeSeq: 1,
          content: `#include <mcu.h>
#include <stdint.h>

volatile uint32_t g_can_irq_hits = 0;
volatile uint32_t g_last_rx_id = 0;

void ISR_CAN0(void) {
  if (CAN0->ISR & CAN0_ISR_RXIF) {
    g_last_rx_id = CAN0->RX_ID;
    CAN0->RX_DLC = 0u;
    CAN0->ISR = CAN0_ISR_RXIF;
    g_can_irq_hits++;
  }
  IRQ_CTRL->IPR = (1u << IRQ_NUM_CAN0);
}

int main(void) {
  CAN0->FILT0_ID = 0x110u;
  CAN0->FILT0_MASK = 0x7FFu;
  CAN0->IER = CAN0_IER_RXIE;
  CAN0->CR = CAN0_CR_EN | CAN0_CR_FDF | CAN0_CR_BRS | CAN0_CR_LOOPBACK;
  IRQ_CTRL->IER = (1u << IRQ_NUM_CAN0);
  __enable_irq();

  CAN0->TX_DATA[0] = 0xDEADBEEFu;
  CAN0->TX_ID = 0x110u;
  CAN0->TX_DLC = 9u | CAN0_DLC_FDF | CAN0_DLC_BRS;

  while (g_can_irq_hits == 0u) {
  }
  return 0;
}
`,
        },
      ],
    });
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const build = await engine.build(vfs);
    expect(build.ok ? '' : build.rawLog).toBe('');
    if (!build.ok) return;

    const session = new SimulationSession();
    session.loadElf(build.elf);
    session.step(5000);
    const snap = session.getSnapshot();

    expect(snap.status).toBe('halted');
    const hits = snap.watchVariables.find((w) => w.name === 'g_can_irq_hits');
    const lastId = snap.watchVariables.find((w) => w.name === 'g_last_rx_id');
    expect(hits?.rawBytes[0]).toBe(1);
    expect(lastId ? (lastId.rawBytes[0] | (lastId.rawBytes[1] << 8)) : 0).toBe(0x110);

    const mmioMap = buildLiveMmioRegisterMap(snap);
    expect(mmioMap['0x4000_8000']).toBeDefined();
    expect(mmioMap['0x4000_8000'] & CAN0_CR_EN).toBe(CAN0_CR_EN);
  });
});
