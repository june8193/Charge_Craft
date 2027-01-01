import { describe, expect, it } from 'vitest';
import { createDefaultBuildConfiguration } from '../../src/core/build/BuildConfig';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import {
  ADC0_BASE,
  ADC0_CH_CP,
  ADC0_CR_EOCIE,
  ADC0_CR_OFFSET,
  ADC0_CR_TRIG_SRC_TIM0_TRGO,
  ADC0_DR_OFFSET,
  ADC0_SR_OFFSET,
  CP_SETTLING_CYCLES,
  IRQ_CTRL_BASE,
  IRQ_CTRL_GIE_OFFSET,
  IRQ_CTRL_IER_OFFSET,
  IRQ_CTRL_IPR_OFFSET,
  IRQ_NUM_ADC0,
  TIM0_ARR_OFFSET,
  TIM0_BASE,
  TIM0_CCR_OFFSET,
  TIM0_CR_OFFSET,
  TIM0_CR_TRGO_COMPARE,
  TIM0_CR_TRGO_UPDATE,
  TIM0_PSC_OFFSET,
} from '../../src/core/simulation/MemoryMap';
import {
  buildLiveMmioRegisterMap,
  extractBitfieldValue,
} from '../../src/core/simulation/MmioBitfields';
import { OscilloscopeDecimator, unpackAnalogScopeBuffer } from '../../src/core/simulation/OscilloscopeTrace';
import { PeripheralBus } from '../../src/core/simulation/Peripherals';
import { TestbedPlant } from '../../src/core/simulation/TestbedPlant';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { VerificationRunner } from '../../src/core/simulation/VerificationRunner';
import {
  BUILD_STAGE_2_OVERLAY_FILES,
  SYSTEM_OVERLAY_FILES,
} from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';

describe('Testbed CP PWM 5us Edge Settling Transient', () => {
  it('models a deterministic ~50-cycle (5us) settling transient after PWM edges before reaching target +V_pos / -12V', () => {
    const bus = new PeripheralBus();
    const plant = new TestbedPlant(bus);
    plant.setCpVoltageMv(9000);
    bus.write32(TIM0_BASE + TIM0_PSC_OFFSET, 9);
    bus.write32(TIM0_BASE + TIM0_ARR_OFFSET, 1000);
    bus.write32(TIM0_BASE + TIM0_CCR_OFFSET, 250);
    bus.write32(TIM0_BASE + TIM0_CR_OFFSET, 0x3); // EN | PWM_EN

    // Advance to falling edge at cycle 2500 (CNT=250 -> +9V to -12V)
    for (let c = 1; c <= 2500; c++) {
      bus.setCycleCount(c);
    }

    // During 0..49 cycles after edge (e.g. +10, +25, +35 cycles), CP is in deterministic transient (not settled at -12000)
    for (let c = 2501; c <= 2510; c++) {
      bus.setCycleCount(c);
    }
    const at1us = plant.getCpVoltageMv();
    expect(at1us).not.toBe(-12000);
    expect(at1us).not.toBe(9000);

    for (let c = 2511; c <= 2525; c++) {
      bus.setCycleCount(c);
    }
    const at2_5us = plant.getCpVoltageMv();
    expect(at2_5us).not.toBe(-12000);

    // After 50 cycles (cycle 2550 = 5us), CP settles deterministically at -12000 mV
    for (let c = 2526; c <= 2550; c++) {
      bus.setCycleCount(c);
    }
    expect(plant.getCpVoltageMv()).toBe(-12000);

    // Async ADC0 polling triggered right before the edge (e.g. at cycle 2475 -> completes at 2525, inside 5us transient)
    // Re-verify on next rising edge at cycle 10000:
    for (let c = 2551; c <= 9975; c++) {
      bus.setCycleCount(c);
    }
    // Start ADC0 25 cycles before rising edge -> finishes at cycle 10025 (2.5us into rising transient)
    bus.write32(ADC0_BASE + ADC0_CR_OFFSET, ADC0_CH_CP | (1 << 4));
    for (let c = 9976; c <= 10025; c++) {
      bus.setCycleCount(c);
    }
    expect(bus.read32(ADC0_BASE + ADC0_SR_OFFSET).value).toBe(1);
    const misreadMv = (bus.read32(ADC0_BASE + ADC0_DR_OFFSET).value - 2048) * 8;
    expect(misreadMv).not.toBe(9000);
    expect(misreadMv).not.toBe(-12000);

    // After 50 cycles from rising edge (cycle 10050), CP settles at +9000 mV
    for (let c = 10026; c <= 10000 + CP_SETTLING_CYCLES; c++) {
      bus.setCycleCount(c);
    }
    expect(plant.getCpVoltageMv()).toBe(9000);
  });

  it('captures CP PWM 5us edge overshoot/ringing in OscilloscopeDecimator analog trace', () => {
    const bus = new PeripheralBus();
    const plant = new TestbedPlant(bus);
    const decimator = new OscilloscopeDecimator();
    plant.setCpVoltageMv(9000);
    decimator.beginFrame(0, 0, 9000, 3300);
    plant.setObservers({
      onCpVoltageChange: (cycle, cpMv, ppMv) => {
        decimator.recordAnalogChange(cycle, cpMv, ppMv);
      },
    });

    bus.write32(TIM0_BASE + TIM0_PSC_OFFSET, 9);
    bus.write32(TIM0_BASE + TIM0_ARR_OFFSET, 1000);
    bus.write32(TIM0_BASE + TIM0_CCR_OFFSET, 250);
    bus.write32(TIM0_BASE + TIM0_CR_OFFSET, 0x3);

    for (let c = 1; c <= 10200; c++) {
      bus.setCycleCount(c);
    }

    const frame = decimator.finishFrame(10200, 0);
    const analog = unpackAnalogScopeBuffer(frame.analogScopeBuffer);
    const maxCp = Math.max(...Array.from(analog.cpMaxMv));
    const minCp = Math.min(...Array.from(analog.cpMinMv));
    // Overshoot/ringing exceeds steady-state +9000mV / -12000mV
    expect(maxCp).toBeGreaterThan(9000);
    expect(minCp).toBeLessThan(-12000);
  });

  it('triggers ADC0 automatic 50-cycle conversion via TIM0 TRGO and raises ADC0 IRQ when EOCIE=1', () => {
    const bus = new PeripheralBus();
    const plant = new TestbedPlant(bus);
    plant.setCpVoltageMv(9000);

    // Configure ADC0: CH_CP, EOCIE=1, TRIG_SRC=TIM0_TRGO (01) without setting START (bit 4)
    bus.write32(
      ADC0_BASE + ADC0_CR_OFFSET,
      ADC0_CH_CP | ADC0_CR_EOCIE | ADC0_CR_TRIG_SRC_TIM0_TRGO,
    );
    expect(bus.read32(ADC0_BASE + ADC0_CR_OFFSET).value).toBe(
      ADC0_CH_CP | ADC0_CR_EOCIE | ADC0_CR_TRIG_SRC_TIM0_TRGO,
    );

    // Enable ADC0 IRQ in IRQ_CTRL
    bus.write32(IRQ_CTRL_BASE + IRQ_CTRL_IER_OFFSET, 1 << IRQ_NUM_ADC0);
    bus.write32(IRQ_CTRL_BASE + IRQ_CTRL_GIE_OFFSET, 1);

    // Configure TIM0: PSC=9, ARR=1000, CCR=250, TRGO_MODE=Compare (10) -> triggers at CNT=250 (cycle 2500)
    bus.write32(TIM0_BASE + TIM0_PSC_OFFSET, 9);
    bus.write32(TIM0_BASE + TIM0_ARR_OFFSET, 1000);
    bus.write32(TIM0_BASE + TIM0_CCR_OFFSET, 250);
    bus.write32(TIM0_BASE + TIM0_CR_OFFSET, 0x3 | TIM0_CR_TRGO_COMPARE);

    // Before cycle 2550 (50 cycles after TRGO at 2500), EOC is 0
    for (let c = 1; c <= 2549; c++) {
      bus.setCycleCount(c);
    }
    expect(bus.read32(ADC0_BASE + ADC0_SR_OFFSET).value).toBe(0);

    // At cycle 2550, conversion completes, SR.EOC=1, IRQ_NUM_ADC0 pending, DR=-12000mV
    bus.setCycleCount(2550);
    expect(bus.read32(ADC0_BASE + ADC0_SR_OFFSET).value).toBe(1);
    expect(bus.read32(IRQ_CTRL_BASE + IRQ_CTRL_IPR_OFFSET).value & (1 << IRQ_NUM_ADC0)).toBe(
      1 << IRQ_NUM_ADC0,
    );
    const negMv = (bus.read32(ADC0_BASE + ADC0_DR_OFFSET).value - 2048) * 8;
    expect(negMv).toBe(-12000);

    // Clear ADC0 IPR W1C and switch TRGO_MODE to Update (01) -> triggers at CNT=0 (cycle 10000)
    bus.write32(IRQ_CTRL_BASE + IRQ_CTRL_IPR_OFFSET, 1 << IRQ_NUM_ADC0);
    bus.write32(TIM0_BASE + TIM0_CR_OFFSET, 0x3 | TIM0_CR_TRGO_UPDATE);

    for (let c = 2551; c <= 10050; c++) {
      bus.setCycleCount(c);
    }
    expect(bus.read32(ADC0_BASE + ADC0_SR_OFFSET).value).toBe(1);
    expect(bus.read32(IRQ_CTRL_BASE + IRQ_CTRL_IPR_OFFSET).value & (1 << IRQ_NUM_ADC0)).toBe(
      1 << IRQ_NUM_ADC0,
    );
    const posMv = (bus.read32(ADC0_BASE + ADC0_DR_OFFSET).value - 2048) * 8;
    expect(posMv).toBe(9000);
  });
});

describe('Stage 2-4 (5us Trap) Reference Manual, MmioBitfields & E2E Verification', () => {
  it('documents ADC0 TRIG_SRC, EOCIE, and CP 5us settling in Reference Manual and extracts them via MmioBitfields', async () => {
    const registry = new CurriculumRegistry();
    const stage24 = registry.getStage('2-4');
    expect(stage24?.id).toBe('2-4');
    expect(stage24?.hints).toHaveLength(3);
    expect(stage24?.starterFiles['include/cp_adc_sync.h']).toBeDefined();
    expect(stage24?.starterFiles['src/cp_adc_sync.c']).toBeDefined();

    const adcManual = registry.getManualSection('mcu-adc0');
    const crReg = adcManual?.registers?.find((r) => r.name === 'CR');
    const trigBf = crReg?.bitfields.find((bf) => bf.name === 'TRIG_SRC');
    const eocieBf = crReg?.bitfields.find((bf) => bf.name === 'EOCIE');
    expect(trigBf).toBeDefined();
    expect(eocieBf).toBeDefined();
    expect(adcManual?.paragraphs.join(' ')).toContain('5 µs');

    // Verify MmioBitfields extracts TRIG_SRC and EOCIE from live ADC0->CR snapshot
    const vfs = new WorkspaceVfs({
      overlayFiles: { ...SYSTEM_OVERLAY_FILES, ...BUILD_STAGE_2_OVERLAY_FILES },
      playerFiles: [
        {
          path: 'src/main.c',
          content: `#include <mcu.h>
int main(void) {
  ADC0->CR = (1u << 6) | (1u << 5) | 0u;
  while (1) {}
  return 0;
}
`,
          mtimeSeq: 1,
        },
      ],
    });
    const build = await new BuildEngine(new NativeCompilerToolchain()).build(vfs);
    expect(build.ok).toBe(true);
    if (!build.ok) return;
    const session = new SimulationSession();
    session.loadElf(build.elf);
    session.step(50);
    const regMap = buildLiveMmioRegisterMap(session.getSnapshot());
    const adc0Cr = regMap['0x4000_3000']!;
    expect(extractBitfieldValue(adc0Cr, trigBf!.bits)).toBe(1);
    expect(extractBitfieldValue(adc0Cr, eocieBf!.bits)).toBe(1);
  });

  const CP_ADC_SYNC_H = `#ifndef CP_ADC_SYNC_H
#define CP_ADC_SYNC_H
#include <stdint.h>
void cp_adc_sync_init(uint16_t duty_permille);
int32_t cp_adc_get_pos_peak_mv(void);
int32_t cp_adc_get_neg_peak_mv(void);
uint32_t cp_adc_get_sample_count(void);
void ISR_ADC0(void);
#endif
`;

  async function runStage24Verify(cpAdcSyncC: string, mainC: string) {
    const vfs = new WorkspaceVfs({
      overlayFiles: { ...SYSTEM_OVERLAY_FILES, ...BUILD_STAGE_2_OVERLAY_FILES },
      playerFiles: [
        { path: 'include/cp_adc_sync.h', content: CP_ADC_SYNC_H, mtimeSeq: 1 },
        { path: 'src/cp_adc_sync.c', content: cpAdcSyncC, mtimeSeq: 1 },
        { path: 'src/main.c', content: mainC, mtimeSeq: 1 },
      ],
    });

    const build = await new BuildEngine(new NativeCompilerToolchain()).buildVerify(
      vfs,
      '2-4',
      createDefaultBuildConfiguration(vfs.getPlayerFiles()),
    );
    expect(build.ok ? '' : build.rawLog).toBe('');
    expect(build.ok).toBe(true);
    if (!build.ok) {
      throw new Error(build.rawLog);
    }

    return new VerificationRunner().runStage(new SimulationSession(), build.elf, '2-4');
  }

  it('passes Stage 2-4 E2E verification with golden TIM0 TRGO + ISR_ADC0 firmware', async () => {
    const result = await runStage24Verify(
      `#include "cp_adc_sync.h"
#include <mcu.h>

static volatile int32_t s_pos_peak_mv = 0;
static volatile int32_t s_neg_peak_mv = 0;
static volatile uint32_t s_sample_count = 0u;

void ISR_ADC0(void) {
  int32_t raw = (int32_t)(ADC0->DR & 0x0FFFu);
  int32_t mv = (raw - 2048) * 8;
  if (TIM0->CNT < TIM0->CCR) {
    s_pos_peak_mv = mv;
  } else {
    s_neg_peak_mv = mv;
  }
  s_sample_count++;
  IRQ_CTRL->IPR = (1u << 1);
}

void cp_adc_sync_init(uint16_t duty_permille) {
  uint32_t ccr = duty_permille;
  if (ccr > 1000u) {
    ccr = 1000u;
  }
  s_pos_peak_mv = 0;
  s_neg_peak_mv = 0;
  s_sample_count = 0u;
  TIM0->PSC = 9u;
  TIM0->ARR = 1000u;
  TIM0->CCR = ccr;
  TIM0->SR = 3u;
  ADC0->CR = (1u << 6) | (1u << 5) | 0u;
  IRQ_CTRL->IER |= (1u << 1);
  TIM0->CR = (3u << 2) | 0x3u;
  __enable_irq();
}

int32_t cp_adc_get_pos_peak_mv(void) {
  return s_pos_peak_mv;
}

int32_t cp_adc_get_neg_peak_mv(void) {
  return s_neg_peak_mv;
}

uint32_t cp_adc_get_sample_count(void) {
  return s_sample_count;
}
`,
      `#include "cp_adc_sync.h"
int main(void) {
  cp_adc_sync_init(500u);
  while (1) {}
  return 0;
}
`,
    );
    expect(result.failureDiagnostic).toBeNull();
    expect(result.passed).toBe(true);
    expect(result.scenarios).toHaveLength(4);
    expect(result.scenarios.every((s) => s.status === 'passed')).toBe(true);
  });

  it('fails Stage 2-4 E2E verification when using async polling without TIM0 TRGO / ISR_ADC0', async () => {
    const result = await runStage24Verify(
      `#include "cp_adc_sync.h"
#include <mcu.h>

void ISR_ADC0(void) {
  (void)ADC0->DR;
  IRQ_CTRL->IPR = (1u << 1);
}

void cp_adc_sync_init(uint16_t duty_permille) {
  /* Bug: async polling setup without TRGO_MODE, TRIG_SRC, or EOCIE */
  TIM0->PSC = 9u;
  TIM0->ARR = 1000u;
  TIM0->CCR = duty_permille;
  TIM0->CR = 0x3u;
  ADC0->CR = 0x10u;
}

int32_t cp_adc_get_pos_peak_mv(void) { return 0; }
int32_t cp_adc_get_neg_peak_mv(void) { return 0; }
uint32_t cp_adc_get_sample_count(void) { return 0u; }
`,
      `#include "cp_adc_sync.h"
int main(void) { return 0; }
`,
    );
    expect(result.passed).toBe(false);
    expect(result.failedScenarioId).toBe(1);
  });
});
