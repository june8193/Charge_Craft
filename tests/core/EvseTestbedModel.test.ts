import { describe, expect, it } from 'vitest';
import {
  ADC0_BASE,
  ADC0_CH_CP,
  ADC0_CH_PP,
  ADC0_CONVERSION_CYCLES,
  ADC0_CR_OFFSET,
  ADC0_CR_START,
  ADC0_DR_OFFSET,
  TIM0_ARR_OFFSET,
  TIM0_BASE,
  TIM0_CCR_OFFSET,
  TIM0_CR_OFFSET,
  TIM0_PSC_OFFSET,
} from '../../src/core/simulation/MemoryMap';
import {
  CP_EV_STATES,
  PP_CABLE_STATES,
  decodeEvCpStateFromMv,
  decodePpCableStateFromMv,
  getEvCpVoltageMv,
  getPpCableVoltageMv,
} from '../../src/core/simulation/EvseTestbedModel';
import { PeripheralBus } from '../../src/core/simulation/Peripherals';
import { TestbedPlant } from '../../src/core/simulation/TestbedPlant';

function readAdcChannel(bus: PeripheralBus, channel: number, startCycle: number): number {
  bus.write32(ADC0_BASE + ADC0_CR_OFFSET, ADC0_CR_START | (channel & 0x0f));
  bus.setCycleCount(startCycle + ADC0_CONVERSION_CYCLES);
  return bus.read32(ADC0_BASE + ADC0_DR_OFFSET).value;
}

describe('EVSE CP/PP Quasi-Physical Testbed Model', () => {
  it('models IEC 61851-1 CP voltage divider states (A/B/C/E/F/+3V) and Type 2 PP coding resistors', () => {
    expect(CP_EV_STATES.map((s) => [s.state, s.mv])).toEqual([
      ['A', 12000],
      ['B', 9000],
      ['C', 6000],
      ['E', 0],
      ['F', -12000],
      ['invalid_3v', 3000],
    ]);
    expect(getEvCpVoltageMv('B')).toBe(9000);
    expect(getEvCpVoltageMv('invalid_3v')).toBe(3000);
    expect(decodeEvCpStateFromMv(6000)).toBe('C');
    expect(decodeEvCpStateFromMv(3000)).toBe('invalid_3v');

    expect(PP_CABLE_STATES.map((p) => [p.state, p.resistanceOhm, p.maxAmps, p.mv])).toEqual([
      ['open', null, 0, 3300],
      ['13A', 1500, 13, 1980],
      ['20A', 680, 20, 1320],
      ['32A', 220, 32, 726],
      ['63A', 100, 63, 396],
      ['invalid', 470, 0, 1050],
    ]);
    expect(getPpCableVoltageMv('32A')).toBe(726);
    expect(decodePpCableStateFromMv(1320)).toBe('20A');
    expect(decodePpCableStateFromMv(1050)).toBe('invalid');

    const bus = new PeripheralBus();
    bus.setPpVoltageMv(getPpCableVoltageMv('63A'));
    expect(readAdcChannel(bus, ADC0_CH_PP, 0)).toBe(396);

    bus.setPpVoltageMv(getPpCableVoltageMv('invalid'));
    expect(readAdcChannel(bus, ADC0_CH_PP, 100)).toBe(1050);
  });

  it('models D1 diode short by eliminating the -12V negative PWM half-cycle', () => {
    const bus = new PeripheralBus();
    const plant = new TestbedPlant(bus);
    plant.setCpVoltageMv(getEvCpVoltageMv('B')); // +9000 mV
    bus.write32(TIM0_BASE + TIM0_PSC_OFFSET, 9);
    bus.write32(TIM0_BASE + TIM0_ARR_OFFSET, 1000);
    bus.write32(TIM0_BASE + TIM0_CCR_OFFSET, 250); // 25% duty
    bus.write32(TIM0_BASE + TIM0_CR_OFFSET, 0x3); // EN | PWM_EN

    // Normal: CNT=0 (<250) -> +9000 mV, CNT=300 (>=250) -> -12000 mV
    expect(plant.getCpVoltageMv()).toBe(9000);
    for (let c = 1; c <= 3000; c++) {
      bus.setCycleCount(c);
    }
    expect(plant.getCpVoltageMv()).toBe(-12000);

    // Enable D1 diode short: negative half-cycle -12V is lost -> stays at +9000 mV
    plant.setDiodeShort(true);
    expect(plant.getCpVoltageMv()).toBe(9000);
    expect(readAdcChannel(bus, ADC0_CH_CP, 3000)).toBe(Math.round(9000 / 8 + 2048));

    // State E (0V) stays 0V even during PWM
    plant.setDiodeShort(false);
    plant.setCpVoltageMv(getEvCpVoltageMv('E'));
    expect(plant.getCpVoltageMv()).toBe(0);
  });

  it('injects deterministic spike glitch pulses over CP voltage and restores cleanly', () => {
    const bus = new PeripheralBus();
    const plant = new TestbedPlant(bus);
    plant.setCpVoltageMv(getEvCpVoltageMv('B')); // +9000 mV
    bus.setCycleCount(1000);
    expect(plant.getCpVoltageMv()).toBe(9000);

    // Inject a 0 mV glitch for 500 cycles starting at cycle 1000
    plant.injectCpGlitch(0, 500);
    expect(plant.isCpGlitchActive()).toBe(true);
    expect(plant.getCpVoltageMv()).toBe(0);
    expect(readAdcChannel(bus, ADC0_CH_CP, 1000)).toBe(2048);

    // At cycle 1499 -> still active
    bus.setCycleCount(1499);
    expect(plant.isCpGlitchActive()).toBe(true);
    expect(plant.getCpVoltageMv()).toBe(0);

    // At cycle 1500 -> glitch ended, restored to +9000 mV
    bus.setCycleCount(1500);
    expect(plant.isCpGlitchActive()).toBe(false);
    expect(plant.getCpVoltageMv()).toBe(9000);
  });
});
