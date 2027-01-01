import { describe, expect, it } from 'vitest';
import {
  ADC0_BASE,
  ADC0_CH_CP,
  ADC0_CR_OFFSET,
  ADC0_DR_OFFSET,
  ADC0_SR_OFFSET,
  IRQ_CTRL_BASE,
  IRQ_CTRL_IPR_OFFSET,
  IRQ_NUM_TIM0,
  TIM0_ARR_OFFSET,
  TIM0_BASE,
  TIM0_CCR_OFFSET,
  TIM0_CNT_OFFSET,
  TIM0_CR_OFFSET,
  TIM0_IER_OFFSET,
  TIM0_PSC_OFFSET,
  TIM0_SR_OFFSET,
} from '../../src/core/simulation/MemoryMap';
import { PeripheralBus } from '../../src/core/simulation/Peripherals';
import { TestbedPlant } from '../../src/core/simulation/TestbedPlant';
import { unpackAnalogScopeBuffer } from '../../src/core/simulation/OscilloscopeTrace';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import {
  BUILD_STAGE_2_OVERLAY_FILES,
  SYSTEM_OVERLAY_FILES,
} from '../../src/core/starter/systemOverlay';
import { createDefaultBuildConfiguration } from '../../src/core/build/BuildConfig';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import { VerificationRunner } from '../../src/core/simulation/VerificationRunner';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';

describe('TIM0 Peripheral, 1kHz PWM & Oscilloscope Integration', () => {
  it('exposes TIM0 registers at 0x4000_5000 with reset defaults and RW1C SR', () => {
    const bus = new PeripheralBus();

    expect(bus.read32(TIM0_BASE + TIM0_CR_OFFSET)).toEqual({ ok: true, value: 0 });
    expect(bus.read32(TIM0_BASE + TIM0_PSC_OFFSET)).toEqual({ ok: true, value: 0 });
    expect(bus.read32(TIM0_BASE + TIM0_ARR_OFFSET)).toEqual({ ok: true, value: 1000 });
    expect(bus.read32(TIM0_BASE + TIM0_CCR_OFFSET)).toEqual({ ok: true, value: 500 });
    expect(bus.read32(TIM0_BASE + TIM0_SR_OFFSET)).toEqual({ ok: true, value: 0 });
    expect(bus.read32(TIM0_BASE + TIM0_IER_OFFSET)).toEqual({ ok: true, value: 0 });
    expect(bus.read32(TIM0_BASE + TIM0_CNT_OFFSET)).toEqual({ ok: true, value: 0 });
    expect(bus.read32(TIM0_BASE + 0x28)).toEqual({ ok: false, value: 0 });

    // Configure PSC=9, ARR=1000, CCR=250, IER=UIE|CCIE, CR=EN|PWM_EN
    expect(bus.write32(TIM0_BASE + TIM0_PSC_OFFSET, 9)).toBe(true);
    expect(bus.write32(TIM0_BASE + TIM0_ARR_OFFSET, 1000)).toBe(true);
    expect(bus.write32(TIM0_BASE + TIM0_CCR_OFFSET, 250)).toBe(true);
    expect(bus.write32(TIM0_BASE + TIM0_IER_OFFSET, 0x3)).toBe(true);
    expect(bus.write32(TIM0_BASE + TIM0_CR_OFFSET, 0x3)).toBe(true);

    // At 2500 cycles (250 us): CNT reaches 250 -> CCIF set
    for (let c = 1; c <= 2500; c++) {
      bus.setCycleCount(c);
    }
    expect(bus.read32(TIM0_BASE + TIM0_CNT_OFFSET).value).toBe(250);
    expect(bus.read32(TIM0_BASE + TIM0_SR_OFFSET).value & 0x2).toBe(0x2);
    expect(bus.read32(TIM0_BASE + TIM0_SR_OFFSET).value & 0x1).toBe(0);

    // W1C clears CCIF
    bus.write32(TIM0_BASE + TIM0_SR_OFFSET, 0x2);
    expect(bus.read32(TIM0_BASE + TIM0_SR_OFFSET).value).toBe(0);

    // At 10000 cycles (1000 us = 1 kHz): CNT wraps to 0 -> UIF set & TIM0 IRQ raised
    for (let c = 2501; c <= 10000; c++) {
      bus.setCycleCount(c);
    }
    expect(bus.read32(TIM0_BASE + TIM0_CNT_OFFSET).value).toBe(0);
    expect(bus.read32(TIM0_BASE + TIM0_SR_OFFSET).value & 0x1).toBe(0x1);
    expect(bus.read32(IRQ_CTRL_BASE + IRQ_CTRL_IPR_OFFSET).value & (1 << IRQ_NUM_TIM0)).toBe(
      1 << IRQ_NUM_TIM0,
    );
  });

  it('switches Testbed CP output deterministically between DC (+12V/-12V) and 1kHz PWM (+12V/+9V/+6V <-> -12V)', () => {
    const bus = new PeripheralBus();
    const plant = new TestbedPlant(bus);

    // Default DC mode (PWM_EN=0, DC_LOW=0) -> +12V
    expect(plant.getCpVoltageMv()).toBe(12000);

    // DC_LOW=1 (bit 4) -> -12V
    bus.write32(TIM0_BASE + TIM0_CR_OFFSET, 1 << 4);
    expect(plant.getCpVoltageMv()).toBe(-12000);

    // Back to +9V EV state and enable 25% PWM (PSC=9, ARR=1000, CCR=250)
    plant.setCpVoltageMv(9000);
    bus.write32(TIM0_BASE + TIM0_PSC_OFFSET, 9);
    bus.write32(TIM0_BASE + TIM0_ARR_OFFSET, 1000);
    bus.write32(TIM0_BASE + TIM0_CCR_OFFSET, 250);
    bus.write32(TIM0_BASE + TIM0_CR_OFFSET, 0x3); // EN | PWM_EN

    // CNT=0 (< 250) -> +9V
    expect(plant.getCpVoltageMv()).toBe(9000);

    // Advance 2499 cycles (CNT=249) -> still +9V
    for (let c = 1; c <= 2499; c++) {
      bus.setCycleCount(c);
    }
    expect(plant.getCpVoltageMv()).toBe(9000);

    // Cycle 2500 (CNT=250 >= CCR) starts falling edge; after 50-cycle (5us) settling -> -12V
    for (let c = 2500; c <= 2550; c++) {
      bus.setCycleCount(c);
    }
    expect(plant.getCpVoltageMv()).toBe(-12000);

    // Verify ADC0 CH_CP samples the active PWM voltage (-12V)
    bus.write32(ADC0_BASE + ADC0_CR_OFFSET, ADC0_CH_CP | (1 << 4));
    for (let c = 2551; c <= 2605; c++) {
      bus.setCycleCount(c);
    }
    expect(bus.read32(ADC0_BASE + ADC0_SR_OFFSET).value).toBe(1);
    const rawNeg = bus.read32(ADC0_BASE + ADC0_DR_OFFSET).value;
    expect((rawNeg - 2048) * 8).toBe(-12000);

    // Advance to next period (10000 cycles, CNT=0) + 50-cycle settling -> +9V again
    for (let c = 2606; c <= 10050; c++) {
      bus.setCycleCount(c);
    }
    expect(plant.getCpVoltageMv()).toBe(9000);

    // Also verify +6V EV state
    plant.setCpVoltageMv(6000);
    expect(plant.getCpVoltageMv()).toBe(6000);
  });

  it('streams 1kHz CP PWM transitions into 60Hz Min-Max OscilloscopeDecimator without losing peaks', async () => {
    const vfs = new WorkspaceVfs({
      overlayFiles: { ...SYSTEM_OVERLAY_FILES, ...BUILD_STAGE_2_OVERLAY_FILES },
      playerFiles: [
        {
          path: 'src/main.c',
          content: `#include <mcu.h>
int main(void) {
  TIM0->PSC = 9u;
  TIM0->ARR = 1000u;
  TIM0->CCR = 500u;
  TIM0->CR = 0x3u;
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
    expect(build.ok).toBe(true);
    if (!build.ok) return;

    const session = new SimulationSession();
    session.loadElf(build.elf);
    session.beginScopeFrame();
    // Run ~16.6ms (166,000 cycles = ~16.6 PWM periods at 1kHz)
    session.step(166_000);
    const frame = session.finishScopeFrame();
    const unpacked = unpackAnalogScopeBuffer(frame.analogScopeBuffer);

    expect(unpacked.bucketCount).toBe(128);
    let sawHigh = false;
    let sawLow = false;
    for (let i = 0; i < unpacked.bucketCount; i++) {
      if (unpacked.cpMaxMv[i] === 12000) sawHigh = true;
      if (unpacked.cpMinMv[i] === -12000) sawLow = true;
    }
    expect(sawHigh).toBe(true);
    expect(sawLow).toBe(true);
  });

  it('re-enters ISR_TIM0 if TIM0->SR UIF is not cleared via W1C', async () => {
    const vfs = new WorkspaceVfs({
      overlayFiles: { ...SYSTEM_OVERLAY_FILES, ...BUILD_STAGE_2_OVERLAY_FILES },
      playerFiles: [
        {
          path: 'src/main.c',
          content: `#include <mcu.h>
volatile uint32_t g_isr_hits = 0u;
void ISR_TIM0(void) {
  g_isr_hits++;
  /* BUG: clears IRQ_CTRL->IPR only, forgets TIM0->SR = 1u (W1C) */
  IRQ_CTRL->IPR = 1u;
}
int main(void) {
  TIM0->PSC = 9u;
  TIM0->ARR = 100u;
  TIM0->IER = 1u;
  IRQ_CTRL->IER = 1u;
  TIM0->CR = 1u;
  __enable_irq();
  while (1) {}
  return 0;
}
`,
          mtimeSeq: 1,
        },
      ],
    });

    const engine = new BuildEngine(new NativeCompilerToolchain());
    const build = await engine.build(vfs);
    expect(build.ok).toBe(true);
    if (!build.ok) return;

    const session = new SimulationSession();
    session.loadElf(build.elf);
    // Run 5000 cycles (500 us); with ARR=100 (100 us), without W1C bug it should fire <= 5 times.
    // With W1C bug it re-enters continuously (> 20 times).
    session.step(5000);
    const hitsVar = session.getWatchVariables().find((v) => v.name === 'g_isr_hits');
    expect(hitsVar).toBeDefined();
    const hits = new DataView(new Uint8Array(hitsVar!.rawBytes).buffer).getUint32(0, true);
    expect(hits).toBeGreaterThan(20);
  });
});

describe('Stage 2-3 (1kHz Heartbeat) Curriculum, Reference Manual & E2E Verification', () => {
  it('exposes TIM0 in include/mcu.h without prescaler/reload macros and unlocks mcu-tim0 manual + 2-3 stage', () => {
    const mcuH = BUILD_STAGE_2_OVERLAY_FILES['system/include/mcu.h'] ?? '';
    expect(mcuH).toContain('TIM0_TypeDef');
    expect(mcuH).toContain('#define TIM0');
    expect(mcuH).not.toMatch(/TIM0_PSC_1KHZ|TIM0_ARR_1KHZ/);

    const registry = new CurriculumRegistry();
    const tree = registry.getTechTree({
      '1-1': { status: 'cleared' },
      '1-2': { status: 'cleared' },
      '1-3': { status: 'cleared' },
      '1-4': { status: 'cleared' },
      'ch1-cert': { status: 'cleared' },
      '2-1': { status: 'cleared' },
      '2-2': { status: 'cleared' },
    });
    const ch2 = tree.chapters.find((c) => c.id === 'ch2');
    const node23 = ch2?.nodes.find((n) => n.id === '2-3');
    expect(node23?.status).toBe('active');

    const stage = registry.getStage('2-3');
    expect(stage?.id).toBe('2-3');
    expect(stage?.hints).toHaveLength(3);
    expect(stage?.functionStub).toContain('tim0_init_pwm_1khz');

    const manual = registry.getManualSection('mcu-tim0', '2-3');
    expect(manual?.unlocked).toBe(true);
    expect(manual?.registers?.map((r) => r.name)).toEqual([
      'TIM0->CR',
      'TIM0->PSC',
      'TIM0->ARR',
      'TIM0->CCR',
      'TIM0->SR',
      'TIM0->IER',
      'TIM0->CNT',
      'TIM0->IC_PERIOD',
      'TIM0->IC_HIGH',
      'TIM0->IC_SR',
    ]);
    expect(manual?.paragraphs.join(' ')).toContain('10 MHz');
  });

  const GOLDEN_2_3_C = `#include <stdbool.h>
#include <stdint.h>
#include <mcu.h>

static volatile uint32_t s_tim0_ticks = 0u;

void ISR_TIM0(void) {
  if ((TIM0->SR & 1u) != 0u) {
    TIM0->SR = 1u;
    s_tim0_ticks++;
  }
  IRQ_CTRL->IPR = 1u;
}

void tim0_set_duty_permille(uint16_t duty_permille) {
  if (duty_permille > 1000u) {
    duty_permille = 1000u;
  }
  TIM0->CCR = duty_permille;
}

void tim0_init_pwm_1khz(uint16_t duty_permille) {
  TIM0->CR = 0u;
  TIM0->PSC = 9u;
  TIM0->ARR = 1000u;
  tim0_set_duty_permille(duty_permille);
  TIM0->SR = 3u;
  TIM0->IER = 1u;
  IRQ_CTRL->IER |= 1u;
  IRQ_CTRL->IPR = 1u;
  TIM0->CR = 0x3u;
  __enable_irq();
}

void tim0_set_dc_mode(bool low_level) {
  TIM0->CR = low_level ? (1u << 4) : 0u;
}

uint32_t tim0_get_tick_count(void) {
  return s_tim0_ticks;
}
`;

  it('passes Stage 2-3 E2E verification with golden TIM0 1kHz PWM & ISR_TIM0 firmware', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const vfs = new WorkspaceVfs({
      overlayFiles: { ...SYSTEM_OVERLAY_FILES, ...BUILD_STAGE_2_OVERLAY_FILES },
      playerFiles: [{ path: 'src/tim0_hal.c', content: GOLDEN_2_3_C, mtimeSeq: 1 }],
    });

    const build = await engine.buildVerify(
      vfs,
      '2-3',
      createDefaultBuildConfiguration(vfs.getPlayerFiles()),
    );
    expect(build.ok ? '' : build.rawLog).toBe('');
    expect(build.ok).toBe(true);
    if (!build.ok) return;

    const result = new VerificationRunner().runStage(new SimulationSession(), build.elf, '2-3');
    expect(result.passed).toBe(true);
    expect(result.haltReason).toBe('ebreak_pass');
    expect(result.scenarios.every((s) => s.status === 'passed')).toBe(true);
  });

  it('fails Stage 2-3 E2E verification when PSC is misconfigured or TIM0->SR W1C is omitted', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();

    // Case 1: Wrong PSC (99 instead of 9)
    const wrongPscVfs = new WorkspaceVfs({
      overlayFiles: { ...SYSTEM_OVERLAY_FILES, ...BUILD_STAGE_2_OVERLAY_FILES },
      playerFiles: [
        {
          path: 'src/tim0_hal.c',
          content: GOLDEN_2_3_C.replace('TIM0->PSC = 9u;', 'TIM0->PSC = 99u;'),
          mtimeSeq: 1,
        },
      ],
    });
    const wrongPscBuild = await engine.buildVerify(
      wrongPscVfs,
      '2-3',
      createDefaultBuildConfiguration(wrongPscVfs.getPlayerFiles()),
    );
    expect(wrongPscBuild.ok).toBe(true);
    if (wrongPscBuild.ok) {
      const res = runner.runStage(new SimulationSession(), wrongPscBuild.elf, '2-3');
      expect(res.passed).toBe(false);
      expect(res.haltReason).toBe('ebreak_fail');
    }

    // Case 2: Missing TIM0->SR = 1u W1C clear -> infinite ISR_TIM0 re-entry
    const missingW1cVfs = new WorkspaceVfs({
      overlayFiles: { ...SYSTEM_OVERLAY_FILES, ...BUILD_STAGE_2_OVERLAY_FILES },
      playerFiles: [
        {
          path: 'src/tim0_hal.c',
          content: GOLDEN_2_3_C.replace('TIM0->SR = 1u;', '/* missing W1C */'),
          mtimeSeq: 1,
        },
      ],
    });
    const missingW1cBuild = await engine.buildVerify(
      missingW1cVfs,
      '2-3',
      createDefaultBuildConfiguration(missingW1cVfs.getPlayerFiles()),
    );
    expect(missingW1cBuild.ok).toBe(true);
    if (missingW1cBuild.ok) {
      const res = runner.runStage(new SimulationSession(), missingW1cBuild.elf, '2-3');
      expect(res.passed).toBe(false);
      expect(res.haltReason).toBe('timeout');
    }
  });
});
