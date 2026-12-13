import { describe, expect, it } from 'vitest';
import {
  createDefaultBuildConfiguration,
  createDefaultMakefile,
} from '../../src/core/build/BuildConfig';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { VerificationRunner } from '../../src/core/simulation/VerificationRunner';
import { getSystemOverlayFilesForStage } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';

const GOLDEN_CP_H = `#ifndef CP_DRIVER_H
#define CP_DRIVER_H
#include <stdint.h>
void cp_driver_setup(uint8_t enable_debounce, uint8_t check_diode);
void cp_driver_poll(void);
#endif
`;

const GOLDEN_CP_C = `#include "cp_driver.h"
#include <mcu.h>

static uint8_t g_enable_debounce = 1u;
static uint8_t g_check_diode = 1u;
static uint8_t g_fault_latched_sample = 0u;
static uint32_t g_fault_start_cycle = 0u;
static uint8_t g_in_fault_window = 0u;

static int32_t read_cp_mv(void) {
  ADC0->CR = 0u | (1u << 4);
  while ((ADC0->SR & 1u) == 0u) {}
  return ((int32_t)(ADC0->DR & 0x0FFFu) - 2048) * 8;
}

void cp_driver_setup(uint8_t enable_debounce, uint8_t check_diode) {
  g_enable_debounce = enable_debounce;
  g_check_diode = check_diode;
  g_fault_latched_sample = 0u;
  g_in_fault_window = 0u;

  GPIO->DIR = (1u << 0) | (1u << 1) | (1u << 2);
  GPIO->BSRR = (1u << 1); // STATUS_LED ON

  TIM0->PSC = 9u;
  TIM0->ARR = 1000u;
  TIM0->CCR = 533u; // 32A -> 53.3% duty
  TIM0->CR = (1u << 0) | (1u << 1); // EN | PWM_EN
}

void cp_driver_poll(void) {
  // Sample settled positive half-cycle (60..470)
  while (TIM0->CNT < 60u || TIM0->CNT >= 470u) {}
  int32_t pos_mv = read_cp_mv();

  // Sample settled negative half-cycle (600..940)
  while (TIM0->CNT < 600u || TIM0->CNT >= 940u) {}
  int32_t neg_mv = read_cp_mv();

  uint8_t is_state_a = (pos_mv >= 11200 && pos_mv <= 12800);
  uint8_t is_state_b = (pos_mv >= 8200 && pos_mv <= 9800);
  uint8_t is_state_c = (pos_mv >= 5200 && pos_mv <= 6800);
  uint8_t diode_bad = (g_check_diode != 0u) && (neg_mv >= -8000);
  uint8_t raw_fault = (!is_state_a && !is_state_b && !is_state_c) || diode_bad;

  if (raw_fault) {
    if (g_enable_debounce == 0u) {
      g_fault_latched_sample = 1u;
    } else {
      uint32_t now = SYS->CYCLE_LO;
      if (g_in_fault_window == 0u) {
        g_in_fault_window = 1u;
        g_fault_start_cycle = now;
        return; // Hold previous debounced state during transient glitch
      } else if ((now - g_fault_start_cycle) >= 30000u) {
        g_fault_latched_sample = 1u;
      } else {
        return; // Hold previous debounced state until debounce window expires
      }
    }
  } else {
    g_in_fault_window = 0u;
    g_fault_latched_sample = 0u;
  }

  if (g_fault_latched_sample != 0u) {
    GPIO->BSRR = (1u << (16 + 0)) | (1u << 2); // COIL OFF, FAULT_LED ON
    return;
  }

  if (is_state_c && !diode_bad) {
    GPIO->BSRR = (1u << 0) | (1u << (16 + 2)); // COIL ON, FAULT OFF
  } else {
    GPIO->BSRR = (1u << (16 + 0)) | (1u << (16 + 2)); // COIL OFF, FAULT OFF
  }
}
`;

function createPpVfs(clampEvse: number, ignorePpLimit: number): WorkspaceVfs {
  const ppH = `#ifndef PP_SENSE_H
#define PP_SENSE_H
#include <stdint.h>
void pp_sense_init(uint8_t clamp_evse, uint8_t ignore_pp_limit);
void pp_sense_tick(void);
#endif
`;
  const ppC = `#include "pp_sense.h"
#include <mcu.h>

static uint8_t g_clamp_evse = 1u;
static uint8_t g_ignore_pp_limit = 0u;

static int32_t read_cp_mv_pp(void) {
  ADC0->CR = 0u | (1u << 4);
  while ((ADC0->SR & 1u) == 0u) {}
  return ((int32_t)(ADC0->DR & 0x0FFFu) - 2048) * 8;
}

static uint32_t read_pp_mv(void) {
  ADC0->CR = 1u | (1u << 4);
  while ((ADC0->SR & 1u) == 0u) {}
  return (uint32_t)(ADC0->DR & 0x0FFFu);
}

void pp_sense_init(uint8_t clamp_evse, uint8_t ignore_pp_limit) {
  g_clamp_evse = clamp_evse;
  g_ignore_pp_limit = ignore_pp_limit;
  GPIO->DIR = (1u << 0) | (1u << 1) | (1u << 2);
  GPIO->BSRR = (1u << 1);
  TIM0->PSC = 9u;
  TIM0->ARR = 1000u;
  TIM0->CCR = 533u;
  TIM0->CR = (1u << 0) | (1u << 1);
}

void pp_sense_tick(void) {
  uint32_t pp_mv = read_pp_mv();
  uint32_t cable_amps = 0u;
  uint8_t pp_fault = 0u;

  if (pp_mv >= 320u && pp_mv <= 470u) {
    cable_amps = 63u;
  } else if (pp_mv >= 640u && pp_mv <= 820u) {
    cable_amps = 32u;
  } else if (pp_mv >= 1200u && pp_mv <= 1440u) {
    cable_amps = 20u;
  } else if (pp_mv >= 1860u && pp_mv <= 2100u) {
    cable_amps = 13u;
  } else if (pp_mv >= 2800u) {
    cable_amps = 0u; // Open
  } else {
    cable_amps = 0u;
    pp_fault = 1u; // Invalid coding resistor
  }

  uint32_t target_amps = cable_amps;
  if (g_ignore_pp_limit != 0u) {
    target_amps = 32u;
  } else if (g_clamp_evse != 0u && target_amps > 32u) {
    target_amps = 32u;
  }

  if (target_amps >= 6u) {
    if (target_amps <= 51u) {
      TIM0->CCR = (target_amps * 1000u) / 60u;
    } else {
      TIM0->CCR = 640u + (target_amps * 10u) / 25u;
    }
  }

  int32_t cp_mv = read_cp_mv_pp();
  if (cp_mv < -8000) {
    return;
  }

  if (pp_fault != 0u) {
    GPIO->BSRR = (1u << (16 + 0)) | (1u << 2); // COIL OFF, FAULT_LED ON
    return;
  }

  if (cable_amps >= 13u && cp_mv >= 5200 && cp_mv <= 6800) {
    GPIO->BSRR = (1u << 0) | (1u << (16 + 2)); // COIL ON, FAULT OFF
  } else {
    GPIO->BSRR = (1u << (16 + 0)) | (1u << (16 + 2)); // COIL OFF, FAULT OFF
  }
}
`;
  const mainC = `#include "pp_sense.h"
int main(void) {
  pp_sense_init(${clampEvse}u, ${ignorePpLimit}u);
  while (1) {
    pp_sense_tick();
  }
  return 0;
}
`;
  const makefile = createDefaultMakefile(
    createDefaultBuildConfiguration([
      { path: 'src/main.c' },
      { path: 'src/pp_sense.c' },
    ]),
  );
  return new WorkspaceVfs({
    overlayFiles: getSystemOverlayFilesForStage('3-3'),
    playerFiles: [
      { path: 'Makefile', content: makefile, mtimeSeq: 1 },
      { path: 'include/pp_sense.h', content: ppH, mtimeSeq: 1 },
      { path: 'src/pp_sense.c', content: ppC, mtimeSeq: 1 },
      { path: 'src/main.c', content: mainC, mtimeSeq: 1 },
    ],
  });
}

function createCpVfs(enableDebounce: number, checkDiode: number): WorkspaceVfs {
  const mainC = `#include "cp_driver.h"
int main(void) {
  cp_driver_setup(${enableDebounce}u, ${checkDiode}u);
  while (1) {
    cp_driver_poll();
  }
  return 0;
}
`;
  const makefile = createDefaultMakefile(
    createDefaultBuildConfiguration([
      { path: 'src/main.c' },
      { path: 'src/cp_driver.c' },
    ]),
  );
  return new WorkspaceVfs({
    overlayFiles: getSystemOverlayFilesForStage('3-2'),
    playerFiles: [
      { path: 'Makefile', content: makefile, mtimeSeq: 1 },
      { path: 'include/cp_driver.h', content: GOLDEN_CP_H, mtimeSeq: 1 },
      { path: 'src/cp_driver.c', content: GOLDEN_CP_C, mtimeSeq: 1 },
      { path: 'src/main.c', content: mainC, mtimeSeq: 1 },
    ],
  });
}

async function buildAndVerifyStage(vfs: WorkspaceVfs, stageId: string) {
  const engine = new BuildEngine(new NativeCompilerToolchain());
  const runner = new VerificationRunner();
  const build = await engine.buildVerify(vfs, stageId);
  expect(build.ok).toBe(true);
  if (!build.ok) {
    throw new Error(`Expected buildVerify to succeed for ${stageId}`);
  }
  return runner.runStage(new SimulationSession(), build.elf, stageId);
}

describe('Ch 3 Stages 3-2 (Control Pilot) & 3-3 (Proximity Pilot) Curriculum & Manual', () => {
  it('provides 3-2 and 3-3 stage definitions, 3-tier hints, and unlocked IEC 61851-1 CP/PP manual sections', () => {
    const registry = new CurriculumRegistry();

    const stage32 = registry.getStage('3-2');
    expect(stage32).toBeDefined();
    expect(stage32?.chapterId).toBe('ch3');
    expect(stage32?.defaultManualSectionId).toBe('iec-cp-states');
    expect(stage32?.hints).toHaveLength(3);
    expect(stage32?.hints.map((h) => h.tier)).toEqual([1, 2, 3]);

    const stage33 = registry.getStage('3-3');
    expect(stage33).toBeDefined();
    expect(stage33?.chapterId).toBe('ch3');
    expect(stage33?.defaultManualSectionId).toBe('iec-pp-table');
    expect(stage33?.hints).toHaveLength(3);
    expect(stage33?.hints.map((h) => h.tier)).toEqual([1, 2, 3]);

    const cpSection = registry.getManualSection('iec-cp-states', '3-2');
    expect(cpSection?.unlocked).toBe(true);
    expect(cpSection?.paragraphs.join(' ')).toContain('D * 0.6');
    expect(cpSection?.paragraphs.join(' ')).toContain('(D - 64) * 2.5');
    expect(cpSection?.paragraphs.join(' ')).toContain('-12V');

    const ppSection = registry.getManualSection('iec-pp-table', '3-3');
    expect(ppSection?.unlocked).toBe(true);
    expect(ppSection?.paragraphs.join(' ')).toContain('1500');
    expect(ppSection?.paragraphs.join(' ')).toContain('680');
    expect(ppSection?.paragraphs.join(' ')).toContain('220');
    expect(ppSection?.paragraphs.join(' ')).toContain('100');

    // Alias 'iec-cp-pp' should also resolve cleanly
    expect(registry.resolveManualSection('iec-cp-pp', '3-2')?.id).toBe('iec-cp-states');
  });

  it('3-2 passes golden refactored CP firmware and rejects non-debounced glitch & unmonitored D1 diode short', async () => {
    // Golden 3-2 firmware (debounce=1, checkDiode=1)
    const goldenRes = await buildAndVerifyStage(createCpVfs(1, 1), '3-2');
    expect(goldenRes.failureDiagnostic).toBeNull();
    expect(goldenRes.passed).toBe(true);
    expect(goldenRes.haltReason).toBe('ebreak_pass');
    expect(goldenRes.scenarios.length).toBeGreaterThanOrEqual(4);
    expect(goldenRes.scenarios.every((s) => s.status === 'passed')).toBe(true);

    // Wrong firmware 1: no glitch debouncing (trips on 200us spike)
    const noDebounceRes = await buildAndVerifyStage(createCpVfs(0, 1), '3-2');
    expect(noDebounceRes.passed).toBe(false);
    expect(noDebounceRes.failedScenarioId).toBe(2);

    // Wrong firmware 2: ignores D1 diode -12V negative peak
    const noDiodeRes = await buildAndVerifyStage(createCpVfs(1, 0), '3-2');
    expect(noDiodeRes.passed).toBe(false);
    expect(noDiodeRes.failedScenarioId).toBe(3);
  });

  it('3-2 rejects fast-polling non-debounced firmware that trips on first glitch sample and recovers, and increments scenarioRev', async () => {
    const registry = new CurriculumRegistry();
    expect(registry.getScenarioRev('3-2')).toBeGreaterThanOrEqual(2);

    const fastPollingNoDebounceMain = `#include <mcu.h>
static int32_t read_cp_mv(void) {
  ADC0->CR = 0u | (1u << 4);
  while ((ADC0->SR & 1u) == 0u) {}
  return ((int32_t)(ADC0->DR & 0x0FFFu) - 2048) * 8;
}
int main(void) {
  GPIO->DIR = (1u << 0) | (1u << 1) | (1u << 2);
  GPIO->BSRR = (1u << 1);
  TIM0->PSC = 9u;
  TIM0->ARR = 1000u;
  TIM0->CCR = 533u;
  TIM0->CR = (1u << 0) | (1u << 1);
  while (1) {
    uint32_t cnt = TIM0->CNT;
    if (cnt >= 50u && cnt < 470u) {
      int32_t pos_mv = read_cp_mv();
      if (pos_mv >= 5200 && pos_mv <= 6800) {
        GPIO->BSRR = (1u << 0) | (1u << (16 + 2));
      } else if (pos_mv >= 8200 && pos_mv <= 12800) {
        GPIO->BSRR = (1u << (16 + 0)) | (1u << (16 + 2));
      } else {
        GPIO->BSRR = (1u << (16 + 0)) | (1u << 2);
      }
    } else if (cnt >= 600u && cnt < 940u) {
      if (read_cp_mv() >= -8000) {
        GPIO->BSRR = (1u << (16 + 0)) | (1u << 2);
      }
    }
  }
  return 0;
}
`;
    const sourceFiles = [
      { path: 'src/main.c', content: fastPollingNoDebounceMain, mtimeSeq: 10 },
    ];
    const buildConfig = createDefaultBuildConfiguration(sourceFiles);
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('3-2'),
      playerFiles: [
        ...sourceFiles,
        { path: 'Makefile', content: createDefaultMakefile(buildConfig), mtimeSeq: 11 },
      ],
    });
    const res = await buildAndVerifyStage(vfs, '3-2');
    expect(res.passed).toBe(false);
    expect(res.failedScenarioId).toBe(2);
  });

  it('3-3 passes golden refactored PP firmware and rejects exceeding PP cable or EVSE rated current limits', async () => {
    // Golden 3-3 firmware: min(I_EVSE_rated=32A, I_PP_cable), rejects Open & Invalid
    const goldenRes = await buildAndVerifyStage(createPpVfs(1, 0), '3-3');
    expect(goldenRes.failureDiagnostic).toBeNull();
    expect(goldenRes.passed).toBe(true);
    expect(goldenRes.haltReason).toBe('ebreak_pass');
    expect(goldenRes.scenarios.length).toBeGreaterThanOrEqual(3);
    expect(goldenRes.scenarios.every((s) => s.status === 'passed')).toBe(true);

    // Wrong firmware 1: ignores PP cable limit (outputs 32A on 13A cable)
    const exceedPpRes = await buildAndVerifyStage(createPpVfs(1, 1), '3-3');
    expect(exceedPpRes.passed).toBe(false);
    expect(exceedPpRes.failedScenarioId).toBe(1);

    // Wrong firmware 2: ignores EVSE rated limit (outputs 63A / 89.2% on 63A cable)
    const exceedEvseRes = await buildAndVerifyStage(createPpVfs(0, 0), '3-3');
    expect(exceedEvseRes.passed).toBe(false);
    expect(exceedEvseRes.failedScenarioId).toBe(2);
  });
});
