import { describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import {
  ADC0_BASE,
  ADC0_CH_CURRENT,
  ADC0_CH_TEMP,
  ADC0_CR_OFFSET,
  ADC0_CR_START,
  ADC0_DR_OFFSET,
  ADC0_SR_OFFSET,
  CONTACTOR_DELAY_CYCLES,
  EXTI_BASE,
  EXTI_CR_EN,
  EXTI_CR_OFFSET,
  EXTI_CR_RISING,
  EXTI_IER_OFFSET,
  EXTI_IER_RCD,
  EXTI_SR_OFFSET,
  EXTI_SR_RCD,
  GPIO_BASE,
  GPIO_DIR_OFFSET,
  GPIO_IN_OFFSET,
  GPIO_OUT_OFFSET,
  IRQ_NUM_EXTI,
  PIN_CONTACTOR_AUX,
  SYS_BASE,
  SYS_RST_SR_OFFSET,
  SYS_RST_SR_POR,
  SYS_RST_SR_WDT,
  WDT_BASE,
  WDT_KR_ENABLE,
  WDT_KR_KICK,
  WDT_KR_OFFSET,
  WDT_KR_UNLOCK,
  WDT_PR_OFFSET,
  WDT_RLR_OFFSET,
  WDT_SR_EN,
  WDT_SR_OFFSET,
} from '../../src/core/simulation/MemoryMap';
import { buildLiveMmioRegisterMap } from '../../src/core/simulation/MmioBitfields';
import {
  createMmioRegisterBlock,
  MMIO_REGISTER_INDEX,
} from '../../src/core/simulation/MmioRegisterCatalog';
import { PeripheralBus } from '../../src/core/simulation/Peripherals';
import { TestbedPlant } from '../../src/core/simulation/TestbedPlant';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { BUILD_STAGE_2_OVERLAY_FILES, SYSTEM_OVERLAY_FILES } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';

describe('Safety Peripherals & Quasi-Physical Contactor', () => {
  it('EXTI (0x4000_6000) triggers IRQ_NUM_EXTI=2 on RCD rising edge, supports W1C SR, and ISR_EXTI preempts lower-priority ISR and main loop', async () => {
    const bus = new PeripheralBus();
    expect(IRQ_NUM_EXTI).toBe(2);
    expect(bus.read32(EXTI_BASE + EXTI_CR_OFFSET)).toEqual({ ok: true, value: 0 });
    expect(bus.read32(EXTI_BASE + EXTI_SR_OFFSET)).toEqual({ ok: true, value: 0 });
    expect(bus.read32(EXTI_BASE + EXTI_IER_OFFSET)).toEqual({ ok: true, value: 0 });

    expect(bus.write32(EXTI_BASE + EXTI_CR_OFFSET, EXTI_CR_EN | EXTI_CR_RISING)).toBe(true);
    expect(bus.write32(EXTI_BASE + EXTI_IER_OFFSET, EXTI_IER_RCD)).toBe(true);

    bus.setRcdTrip(true);
    expect(bus.read32(EXTI_BASE + EXTI_SR_OFFSET)).toEqual({ ok: true, value: EXTI_SR_RCD });

    // W1C: writing 0 does not clear; writing EXTI_SR_RCD clears
    expect(bus.write32(EXTI_BASE + EXTI_SR_OFFSET, 0)).toBe(true);
    expect(bus.read32(EXTI_BASE + EXTI_SR_OFFSET)).toEqual({ ok: true, value: EXTI_SR_RCD });
    expect(bus.write32(EXTI_BASE + EXTI_SR_OFFSET, EXTI_SR_RCD)).toBe(true);
    expect(bus.read32(EXTI_BASE + EXTI_SR_OFFSET)).toEqual({ ok: true, value: 0 });

    const mmio = createMmioRegisterBlock();
    mmio[MMIO_REGISTER_INDEX.EXTI_CR] = 0x3;
    mmio[MMIO_REGISTER_INDEX.EXTI_SR] = 0x1;
    mmio[MMIO_REGISTER_INDEX.EXTI_IER] = 0x1;
    const snap = {
      ...new SimulationSession().getSnapshot(),
      mmioRegisters: mmio,
    };
    const regMap = buildLiveMmioRegisterMap(snap);
    expect(regMap['0x4000_6000']).toBe(0x3);
    expect(regMap['0x4000_6004']).toBe(0x1);
    expect(regMap['0x4000_6008']).toBe(0x1);

    // Compile real C firmware with ISR_TIM0 (prio 2) and ISR_EXTI (prio 0)
    const vfs = new WorkspaceVfs({
      overlayFiles: { ...SYSTEM_OVERLAY_FILES, ...BUILD_STAGE_2_OVERLAY_FILES },
      playerFiles: [
        {
          path: 'src/main.c',
          content: `#include <stdint.h>
#include <mcu.h>

volatile uint32_t exti_preempted_tim0 = 0;
volatile uint32_t in_tim0_isr = 0;

void ISR_TIM0(void) {
  in_tim0_isr = 1u;
  TIM0->SR = 1u;
  IRQ_CTRL->IPR = (1u << 0);
  /* Busy-wait so RCD trip arrives while inside lower-priority ISR_TIM0 */
  for (volatile uint32_t i = 0; i < 400; i++) {
  }
  in_tim0_isr = 0u;
}

void ISR_EXTI(void) {
  if (in_tim0_isr) {
    exti_preempted_tim0 = 1u;
  }
  GPIO->BSRR = (1u << 16); /* Turn OFF contactor coil immediately */
  EXTI->SR = 1u;           /* W1C clear */
  IRQ_CTRL->IPR = (1u << 2);
}

int main(void) {
  GPIO->DIR = 0x7u;
  GPIO->OUT = 0x1u; /* Contactor coil ON */

  EXTI->CR = (1u << 0) | (1u << 1); /* EN | RISING */
  EXTI->IER = 1u;

  TIM0->PSC = 0u;
  TIM0->ARR = 50u;
  TIM0->IER = 1u;
  TIM0->CR = 1u;

  /* Priority: TIM0 (IRQ0) = 2, EXTI (IRQ2) = 0 (highest) */
  IRQ_CTRL->PRIO0 = (2u << 0) | (0u << 8);
  IRQ_CTRL->IER = (1u << 0) | (1u << 2);
  __enable_irq();

  while (1) {
  }
  return 0;
}
`,
          mtimeSeq: 1,
        },
      ],
    });
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const build = await engine.build(vfs);
    expect(build.ok ? '' : build.rawLog).toBe('');
    expect(build.ok).toBe(true);
    if (!build.ok) return;

    const session = new SimulationSession();
    session.loadElf(build.elf);

    // Step until inside ISR_TIM0
    session.step(200);
    const beforeTrip = session.getSnapshot();
    expect(beforeTrip.contactorCoilOn).toBe(true);
    const inTim0 = session.getWatchVariables().find((v) => v.name === 'in_tim0_isr')?.rawBytes[0];
    expect(inTim0).toBe(1);

    // Inject RCD trip -> ISR_EXTI must immediately preempt ISR_TIM0 and cut off coil
    session.applyTestbedStimulus({ rcdTrip: true });
    session.step(80);
    const afterTrip = session.getSnapshot();
    expect(afterTrip.contactorCoilOn).toBe(false);
    expect(afterTrip.rcdTripped).toBe(true);
    const preempted = session
      .getWatchVariables()
      .find((v) => v.name === 'exti_preempted_tim0')?.rawBytes[0];
    expect(preempted).toBe(1);
  });

  it('WDT (0x4000_7000) prevents reset when kicked via KR, resets MCU + zeroes GPIO on timeout, and sets SYS->RST_SR WDT_FLAG (W1C)', async () => {
    const bus = new PeripheralBus();
    expect(bus.read32(SYS_BASE + SYS_RST_SR_OFFSET)).toEqual({ ok: true, value: SYS_RST_SR_POR });
    expect(bus.read32(WDT_BASE + WDT_SR_OFFSET)).toEqual({ ok: true, value: 0 });

    // Unlock, configure PR=0, RLR=100, and enable WDT
    expect(bus.write32(WDT_BASE + WDT_KR_OFFSET, WDT_KR_UNLOCK)).toBe(true);
    expect(bus.write32(WDT_BASE + WDT_PR_OFFSET, 0)).toBe(true);
    expect(bus.write32(WDT_BASE + WDT_RLR_OFFSET, 100)).toBe(true);
    expect(bus.write32(WDT_BASE + WDT_KR_OFFSET, WDT_KR_ENABLE)).toBe(true);
    expect(bus.read32(WDT_BASE + WDT_SR_OFFSET)).toEqual({ ok: true, value: WDT_SR_EN });

    let timeouts = 0;
    bus.setOnWatchdogTimeout(() => {
      timeouts++;
    });

    // Kick before timeout -> no timeout
    bus.setCycleCount(60);
    expect(timeouts).toBe(0);
    expect(bus.write32(WDT_BASE + WDT_KR_OFFSET, WDT_KR_KICK)).toBe(true);
    bus.setCycleCount(120);
    expect(timeouts).toBe(0);

    // Let timeout expire (60 + 100 = 160)
    bus.setCycleCount(165);
    expect(timeouts).toBe(1);

    // MmioBitfields mapping
    const wdtMmio = createMmioRegisterBlock();
    wdtMmio[MMIO_REGISTER_INDEX.WDT_PR] = 1;
    wdtMmio[MMIO_REGISTER_INDEX.WDT_RLR] = 200;
    wdtMmio[MMIO_REGISTER_INDEX.WDT_SR] = WDT_SR_EN;
    const regMap = buildLiveMmioRegisterMap({
      ...new SimulationSession().getSnapshot(),
      mmioRegisters: wdtMmio,
    });
    expect(regMap['0x4000_7000']).toBe(0);
    expect(regMap['0x4000_7004']).toBe(1);
    expect(regMap['0x4000_7008']).toBe(200);
    expect(regMap['0x4000_700C']).toBe(WDT_SR_EN);

    // Real C firmware: on POR, enables GPIO outputs (coil=1) and WDT, kicks once, then hangs -> WDT resets MCU, zeroes GPIO, and sets SYS->RST_SR WDT_FLAG
    const vfs = new WorkspaceVfs({
      overlayFiles: { ...SYSTEM_OVERLAY_FILES, ...BUILD_STAGE_2_OVERLAY_FILES },
      playerFiles: [
        {
          path: 'src/main.c',
          content: `#include <stdint.h>
#include <mcu.h>

volatile uint32_t observed_rst_sr = 0;
volatile uint32_t wdt_reboot_count = 0;

int main(void) {
  uint32_t rst = SYS->RST_SR;
  observed_rst_sr = rst;
  SYS->RST_SR = rst; /* W1C clear */

  if (rst & (1u << 1)) {
    /* Rebooted due to WDT: GPIO must have been reset to 0 by hardware */
    wdt_reboot_count = 1u;
    while (1) {
    }
  }

  /* Initial POR boot: turn ON contactor coil + status LED */
  GPIO->DIR = 0x7u;
  GPIO->OUT = 0x3u;

  /* Configure WDT for ~300 cycles */
  WDT->KR = 0x5555u;
  WDT->PR = 0u;
  WDT->RLR = 300u;
  WDT->KR = 0xCCCCu;

  /* Kick once, then hang without kicking */
  for (volatile uint32_t i = 0; i < 40u; i++) {
  }
  WDT->KR = 0xAAAAu;

  while (1) {
    /* Deadlock: stop kicking WDT */
  }
  return 0;
}
`,
          mtimeSeq: 1,
        },
      ],
    });
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const build = await engine.build(vfs);
    expect(build.ok ? '' : build.rawLog).toBe('');
    expect(build.ok).toBe(true);
    if (!build.ok) return;

    const session = new SimulationSession();
    session.loadElf(build.elf);

    // Before timeout: coil is ON
    session.step(200);
    const beforeWdt = session.getSnapshot();
    expect(beforeWdt.contactorCoilOn).toBe(true);
    expect(beforeWdt.gpioDir).toBe(0x7);

    // Advance past WDT timeout -> hardware reset occurs, GPIO returns to 0, WDT_FLAG observed and cleared
    session.step(600);
    const afterWdt = session.getSnapshot();
    expect(afterWdt.contactorCoilOn).toBe(false);
    expect(afterWdt.gpioDir).toBe(0);
    expect(afterWdt.gpioOut).toBe(0);
    expect(afterWdt.sysRstSr).toBe(0); // Cleared by W1C in rebooted main

    const vars = session.getWatchVariables();
    const obsRst = vars.find((v) => v.name === 'observed_rst_sr')?.rawBytes[0];
    const rebootCnt = vars.find((v) => v.name === 'wdt_reboot_count')?.rawBytes[0];
    expect(obsRst).toBe(SYS_RST_SR_WDT);
    expect(rebootCnt).toBe(1);
  });

  it('ADC0 samples ADC0_CH_CURRENT (ch 2, 20 mA/LSB) and ADC0_CH_TEMP (ch 3, 20 mV/C + 500 mV) with integer linear scales', () => {
    expect(ADC0_CH_CURRENT).toBe(2);
    expect(ADC0_CH_TEMP).toBe(3);

    const session = new SimulationSession();
    // Default ambient: 0 mA, 25 C
    expect(session.getSnapshot().currentMa).toBe(0);
    expect(session.getSnapshot().tempC).toBe(25);

    session.applyTestbedStimulus({ currentMa: 32000, tempC: 95 });
    expect(session.getSnapshot().currentMa).toBe(32000);
    expect(session.getSnapshot().tempC).toBe(95);

    const bus = new PeripheralBus();
    bus.setCurrentMa(40000);
    bus.setTempC(95);

    // Sample CH 2 (Current): 40000 mA / 20 = 2000
    bus.write32(ADC0_BASE + ADC0_CR_OFFSET, ADC0_CH_CURRENT | ADC0_CR_START);
    bus.setCycleCount(60);
    expect(bus.read32(ADC0_BASE + ADC0_SR_OFFSET)).toEqual({ ok: true, value: 1 });
    expect(bus.read32(ADC0_BASE + ADC0_DR_OFFSET)).toEqual({ ok: true, value: 2000 });

    // Sample CH 3 (Temp): 95 * 20 + 500 = 2400
    bus.write32(ADC0_BASE + ADC0_CR_OFFSET, ADC0_CH_TEMP | ADC0_CR_START);
    bus.setCycleCount(120);
    expect(bus.read32(ADC0_BASE + ADC0_SR_OFFSET)).toEqual({ ok: true, value: 1 });
    expect(bus.read32(ADC0_BASE + ADC0_DR_OFFSET)).toEqual({ ok: true, value: 2400 });
  });

  it('applies 20ms (200_000 cycles) mechanical delay to main/Aux contacts and latches Aux closed on relay weld', () => {
    expect(CONTACTOR_DELAY_CYCLES).toBe(200_000);
    const bus = new PeripheralBus();
    const plant = new TestbedPlant(bus);
    bus.setCycleCount(0);

    // Turn ON contactor coil at cycle 0
    bus.write32(GPIO_BASE + GPIO_DIR_OFFSET, 0x1);
    bus.write32(GPIO_BASE + GPIO_OUT_OFFSET, 0x1);
    expect(plant.getTestbedPins().contactorCoilOn).toBe(true);
    expect(plant.getTestbedPins().contactorClosed).toBe(false);
    expect(plant.getTestbedPins().auxInputOn).toBe(false);

    // At 199,999 cycles: still open
    bus.setCycleCount(199_999);
    expect(plant.getTestbedPins().contactorClosed).toBe(false);
    expect(plant.getTestbedPins().auxInputOn).toBe(false);

    // At 200,000 cycles: closed
    bus.setCycleCount(200_000);
    expect(plant.getTestbedPins().contactorClosed).toBe(true);
    expect(plant.getTestbedPins().auxInputOn).toBe(true);
    expect((bus.read32(GPIO_BASE + GPIO_IN_OFFSET).value >>> PIN_CONTACTOR_AUX) & 1).toBe(1);

    // Turn OFF contactor coil at cycle 200,000 -> opens after 200,000 cycles
    bus.write32(GPIO_BASE + GPIO_OUT_OFFSET, 0x0);
    expect(plant.getTestbedPins().contactorCoilOn).toBe(false);
    bus.setCycleCount(399_999);
    expect(plant.getTestbedPins().contactorClosed).toBe(true);
    expect(plant.getTestbedPins().auxInputOn).toBe(true);

    bus.setCycleCount(400_000);
    expect(plant.getTestbedPins().contactorClosed).toBe(false);
    expect(plant.getTestbedPins().auxInputOn).toBe(false);

    // Close again, inject relay weld, then turn OFF coil -> Aux stays stuck HIGH
    bus.write32(GPIO_BASE + GPIO_OUT_OFFSET, 0x1);
    bus.setCycleCount(600_000);
    expect(plant.getTestbedPins().auxInputOn).toBe(true);

    plant.setRelayWelded(true);
    bus.write32(GPIO_BASE + GPIO_OUT_OFFSET, 0x0);
    bus.setCycleCount(900_000);
    expect(plant.getTestbedPins().contactorCoilOn).toBe(false);
    expect(plant.getTestbedPins().relayWelded).toBe(true);
    expect(plant.getTestbedPins().auxInputOn).toBe(true);
    expect((bus.read32(GPIO_BASE + GPIO_IN_OFFSET).value >>> PIN_CONTACTOR_AUX) & 1).toBe(1);
  });
});
