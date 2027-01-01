import { describe, expect, it } from 'vitest';
import {
  ADC0_BASE,
  ADC0_CH_PP,
  ADC0_CONVERSION_CYCLES,
  ADC0_CR_OFFSET,
  ADC0_CR_START,
  ADC0_DR_OFFSET,
  GPIO_BASE,
  GPIO_DIR_OFFSET,
  GPIO_IN_OFFSET,
  GPIO_OUT_OFFSET,
  TIM0_BASE,
  TIM0_CR_EN,
  TIM0_CR_OFFSET,
  TIM0_IC_HIGH_OFFSET,
  TIM0_IC_PERIOD_OFFSET,
  TIM0_IC_SR_CAP_FLAG,
  TIM0_IC_SR_OFFSET,
} from '../../src/core/simulation/MemoryMap';
import { getPpCableVoltageMv } from '../../src/core/simulation/EvseTestbedModel';
import { PeripheralBus } from '../../src/core/simulation/Peripherals';
import { TestbedPlant } from '../../src/core/simulation/TestbedPlant';
import { BUILD_STAGE_2_OVERLAY_FILES } from '../../src/core/starter/systemOverlay';

describe('TIM0 Input Capture & Vehicle Inlet Quasi-Physical Model (M6-02)', () => {
  it('exposes IC_PERIOD, IC_HIGH, and IC_SR in <mcu.h> TIM0_TypeDef', () => {
    const mcuH = BUILD_STAGE_2_OVERLAY_FILES['system/include/mcu.h'];
    expect(mcuH).toBeDefined();
    expect(mcuH).toContain('volatile uint32_t IC_PERIOD;');
    expect(mcuH).toContain('volatile uint32_t IC_HIGH;');
    expect(mcuH).toContain('volatile uint32_t IC_SR;');
  });

  it('captures 1 kHz EVSE CP PWM period and high cycles in IC_PERIOD/IC_HIGH with W1C IC_SR', () => {
    const bus = new PeripheralBus();
    const plant = new TestbedPlant(bus);
    plant.setEvccInletMode(true);
    plant.setCpVoltageMv(9000);
    plant.setEvseCpPwmDutyPermille(533); // 53.3% -> 5330 / 10000

    expect(bus.read32(TIM0_BASE + TIM0_IC_PERIOD_OFFSET)).toEqual({ ok: true, value: 0 });
    expect(bus.read32(TIM0_BASE + TIM0_IC_HIGH_OFFSET)).toEqual({ ok: true, value: 0 });
    expect(bus.read32(TIM0_BASE + TIM0_IC_SR_OFFSET)).toEqual({ ok: true, value: 0 });

    // Enable TIM0 (without PWM_EN) for input capture
    expect(bus.write32(TIM0_BASE + TIM0_CR_OFFSET, TIM0_CR_EN)).toBe(true);

    // Advance 1 full 1 kHz period (10,000 cycles at 10 MHz)
    for (let c = 1; c <= 10_000; c++) {
      bus.setCycleCount(c);
    }

    expect(bus.read32(TIM0_BASE + TIM0_IC_SR_OFFSET).value & TIM0_IC_SR_CAP_FLAG).toBe(
      TIM0_IC_SR_CAP_FLAG,
    );
    expect(bus.read32(TIM0_BASE + TIM0_IC_PERIOD_OFFSET).value).toBe(10_000);
    expect(bus.read32(TIM0_BASE + TIM0_IC_HIGH_OFFSET).value).toBe(5330);

    // W1C clears IC_SR
    expect(bus.write32(TIM0_BASE + TIM0_IC_SR_OFFSET, TIM0_IC_SR_CAP_FLAG)).toBe(true);
    expect(bus.read32(TIM0_BASE + TIM0_IC_SR_OFFSET).value).toBe(0);

    // Switch duty to 5% (50 permille -> 500 / 10000) and advance another period
    plant.setEvseCpPwmDutyPermille(50);
    for (let c = 10_001; c <= 20_000; c++) {
      bus.setCycleCount(c);
    }
    expect(bus.read32(TIM0_BASE + TIM0_IC_SR_OFFSET).value & TIM0_IC_SR_CAP_FLAG).toBe(
      TIM0_IC_SR_CAP_FLAG,
    );
    expect(bus.read32(TIM0_BASE + TIM0_IC_PERIOD_OFFSET).value).toBe(10_000);
    expect(bus.read32(TIM0_BASE + TIM0_IC_HIGH_OFFSET).value).toBe(500);
  });

  it('transitions CP State B (+9V) <-> State C (+6V) via S2_SWITCH (Pin 0) in EVCC mode', () => {
    const bus = new PeripheralBus();
    const plant = new TestbedPlant(bus);
    plant.setEvccInletMode(true);
    plant.setCpVoltageMv(9000);
    plant.setEvseCpPwmDutyPermille(250); // 25% duty (0..2499 high, 2500..9999 -12V)

    // S2_SWITCH = 0 -> State B (+9V) during high half-cycle, -12V during low half-cycle
    expect(plant.getCpVoltageMv()).toBe(9000);
    bus.setCycleCount(3000);
    expect(plant.getCpVoltageMv()).toBe(-12000);

    // Close S2_SWITCH (Pin 0 = 1) -> State C (+6V) during high half-cycle
    bus.write32(GPIO_BASE + GPIO_DIR_OFFSET, 1 << 0);
    bus.write32(GPIO_BASE + GPIO_OUT_OFFSET, 1 << 0);
    bus.setCycleCount(10_100);
    expect(plant.getCpVoltageMv()).toBe(6000);

    // Open S2_SWITCH (Pin 0 = 0) -> returns to State B (+9V)
    bus.write32(GPIO_BASE + GPIO_OUT_OFFSET, 0);
    bus.setCycleCount(10_200);
    expect(plant.getCpVoltageMv()).toBe(9000);
  });

  it('models INLET_LOCK_CMD (Pin 3) mechanical delay -> INLET_LOCK_FB (Pin 8) and lock stall fault', () => {
    const bus = new PeripheralBus();
    const plant = new TestbedPlant(bus);
    plant.setEvccInletMode(true);
    bus.write32(GPIO_BASE + GPIO_DIR_OFFSET, 1 << 3);

    // Initially unlocked
    expect((bus.read32(GPIO_BASE + GPIO_IN_OFFSET).value >> 8) & 1).toBe(0);

    // Command lock at cycle 0
    bus.write32(GPIO_BASE + GPIO_OUT_OFFSET, 1 << 3);
    bus.setCycleCount(100_000); // 10 ms -> not yet locked
    expect((bus.read32(GPIO_BASE + GPIO_IN_OFFSET).value >> 8) & 1).toBe(0);

    // At 20 ms (200,000 cycles) -> locked
    bus.setCycleCount(200_000);
    expect((bus.read32(GPIO_BASE + GPIO_IN_OFFSET).value >> 8) & 1).toBe(1);

    // Unlock command -> unlocks after 20 ms
    bus.write32(GPIO_BASE + GPIO_OUT_OFFSET, 0);
    bus.setCycleCount(400_000);
    expect((bus.read32(GPIO_BASE + GPIO_IN_OFFSET).value >> 8) & 1).toBe(0);

    // Inject lock stall fault -> INLET_LOCK_FB stays stuck at 0 even after 20 ms
    plant.setInletLockStall(true);
    bus.write32(GPIO_BASE + GPIO_OUT_OFFSET, 1 << 3);
    bus.setCycleCount(700_000);
    expect((bus.read32(GPIO_BASE + GPIO_IN_OFFSET).value >> 8) & 1).toBe(0);

    // PP/PD voltage preset readable via ADC0 CH1
    plant.setPpVoltageMv(getPpCableVoltageMv('32A'));
    bus.write32(ADC0_BASE + ADC0_CR_OFFSET, ADC0_CR_START | ADC0_CH_PP);
    bus.setCycleCount(700_000 + ADC0_CONVERSION_CYCLES);
    expect(bus.read32(ADC0_BASE + ADC0_DR_OFFSET).value).toBe(726);
  });
});
