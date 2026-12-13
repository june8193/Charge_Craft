import { describe, expect, it } from 'vitest';
import { createDefaultBuildConfiguration } from '../../src/core/build/BuildConfig';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import { buildGoldenFixtureForStage } from '../fixtures/goldenStageFixtures';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import {
  getSystemOverlayFilesForStage,
  STAGE_1_1_DEMO_MAIN_C,
  SYSTEM_OVERLAY_FILES,
} from '../../src/core/starter/starterFiles';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import {
  CH1_GENERAL_STAGE_IDS,
  CH2_GENERAL_STAGE_IDS,
  CH3_GENERAL_STAGE_IDS,
  CH4_GENERAL_STAGE_IDS,
  CH5_GENERAL_STAGE_IDS,
  getStageVerificationScenarios,
  recheckCh1Stages,
  recheckCh2Stages,
  recheckChapterRegression,
  VerificationRunner,
} from '../../src/core/simulation/VerificationRunner';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import {
  GOLDEN_CH2_MAIN_C,
  GOLDEN_CP_ADC_C,
  GOLDEN_CP_ADC_H,
  GOLDEN_TIM0_C,
  GOLDEN_TIM0_H,
} from '../fixtures/ch2GoldenHal';

const GOLDEN_BITMASK_MAIN_C = `#include <stdint.h>
#include <stdbool.h>

#define GPIO_DIR (*(volatile uint32_t *)0x40001000u)
#define GPIO_OUT (*(volatile uint32_t *)0x40001004u)

void gpio_init_outputs(void) {
  GPIO_DIR |= (1u << 0) | (1u << 1) | (1u << 2);
}

void gpio_set_status_led(bool on) {
  if (on) { GPIO_OUT |= (1u << 1); } else { GPIO_OUT &= ~(1u << 1); }
}

void gpio_set_fault_led(bool on) {
  if (on) { GPIO_OUT |= (1u << 2); } else { GPIO_OUT &= ~(1u << 2); }
}

void gpio_set_contactor_coil(bool on) {
  if (on) { GPIO_OUT |= (1u << 0); } else { GPIO_OUT &= ~(1u << 0); }
}

int main(void) {
  gpio_init_outputs();
  while (1) { gpio_set_status_led(true); }
  return 0;
}
`;

const GOLDEN_BSRR_MAIN_C = `#include <stdint.h>
#include <stdbool.h>

#define GPIO_DIR  (*(volatile uint32_t *)0x40001000u)
#define GPIO_BSRR (*(volatile uint32_t *)0x4000100Cu)

void gpio_init_outputs(void) {
  GPIO_DIR |= 0x7u;
}

void gpio_set_status_led(bool on) {
  GPIO_BSRR = on ? (1u << 1) : (1u << (16 + 1));
}

void gpio_set_fault_led(bool on) {
  GPIO_BSRR = on ? (1u << 2) : (1u << (16 + 2));
}

void gpio_set_contactor_coil(bool on) {
  GPIO_BSRR = on ? (1u << 0) : (1u << (16 + 0));
}

int main(void) {
  gpio_init_outputs();
  while (1) { gpio_set_status_led(true); }
  return 0;
}
`;

const GOLDEN_0_1_MAIN_C = `#include <stdint.h>
#include <stdbool.h>

#define GPIO_DIR (*(volatile uint32_t *)0x40001000u)
#define GPIO_OUT (*(volatile uint32_t *)0x40001004u)

void tutorial_turn_on_status_led(void) {
  GPIO_DIR |= (1u << 1);
  GPIO_OUT |= (1u << 1);
}

int main(void) {
  tutorial_turn_on_status_led();
  while (1) {
  }
  return 0;
}
`;

describe('VerificationRunner (Stage 0-1 E2E)', () => {
  const toolchain = new NativeCompilerToolchain();
  const engine = new BuildEngine(toolchain);

  async function runStage01Verify(mainC: string, maxCycles = 200_000) {
    const vfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [{ path: 'src/main.c', content: mainC, mtimeSeq: 1 }],
    });
    const buildResult = await engine.buildVerify(vfs, '0-1');
    if (!buildResult.ok) {
      throw new Error(`Verify build failed (${buildResult.failedStage}): ${buildResult.rawLog}`);
    }
    const session = new SimulationSession();
    const runner = new VerificationRunner();
    return runner.runStage(session, buildResult.elf, '0-1', { maxCycles });
  }

  it('passes both 0-1 scenarios for golden Pin 1 DIR + STATUS_LED firmware', async () => {
    const result = await runStage01Verify(GOLDEN_0_1_MAIN_C);
    expect(result.passed).toBe(true);
    expect(result.haltReason).toBe('ebreak_pass');
    expect(result.failureDiagnostic).toBeNull();
    expect(result.scenarios).toHaveLength(2);
    expect(result.scenarios.every((s) => s.status === 'passed')).toBe(true);
  });

  it('fails at scenario 1 when GPIO_DIR overwrites adjacent bits or omits Pin 1', async () => {
    const clobberDir = GOLDEN_0_1_MAIN_C.replace(
      'GPIO_DIR |= (1u << 1);',
      'GPIO_DIR = (1u << 1);',
    );
    const result = await runStage01Verify(clobberDir);
    expect(result.passed).toBe(false);
    expect(result.haltReason).toBe('ebreak_fail');
    expect(result.failedScenarioId).toBe(1);
    expect(result.scenarios[0]?.status).toBe('failed');
    expect(result.scenarios[1]?.status).toBe('pending');
  });

  it('fails at scenario 2 when GPIO_OUT omits Pin 1 or clobbers adjacent bits', async () => {
    const missingOut = GOLDEN_0_1_MAIN_C.replace('GPIO_OUT |= (1u << 1);', '');
    const result = await runStage01Verify(missingOut);
    expect(result.passed).toBe(false);
    expect(result.haltReason).toBe('ebreak_fail');
    expect(result.failedScenarioId).toBe(2);
    expect(result.scenarios[0]?.status).toBe('passed');
    expect(result.scenarios[1]?.status).toBe('failed');
  });
});

const GOLDEN_BIT_UTILS_H = `#ifndef BIT_UTILS_H
#define BIT_UTILS_H

#include <stdint.h>
#include <stdbool.h>

static inline void reg_set_bit(volatile uint32_t *reg, uint8_t bit) {
  *reg |= (1u << bit);
}

static inline void reg_clear_bit(volatile uint32_t *reg, uint8_t bit) {
  *reg &= ~(1u << bit);
}

static inline void reg_write_bit(volatile uint32_t *reg, uint8_t bit, bool value) {
  if (value) {
    reg_set_bit(reg, bit);
  } else {
    reg_clear_bit(reg, bit);
  }
}

static inline bool reg_read_bit(const volatile uint32_t *reg, uint8_t bit) {
  return ((*reg >> bit) & 1u) != 0u;
}

#endif
`;

describe('VerificationRunner (Stage 1-1 Bitmasking Common Functions E2E)', () => {
  const toolchain = new NativeCompilerToolchain();
  const engine = new BuildEngine(toolchain);

  async function runStage11Verify(bitUtilsH: string, mainC = STAGE_1_1_DEMO_MAIN_C, maxCycles = 200_000) {
    const vfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [
        { path: 'include/bit_utils.h', content: bitUtilsH, mtimeSeq: 1 },
        { path: 'src/main.c', content: mainC, mtimeSeq: 2 },
      ],
    });
    const buildResult = await engine.buildVerify(vfs, '1-1');
    if (!buildResult.ok) {
      throw new Error(`Verify build failed (${buildResult.failedStage}): ${buildResult.rawLog}`);
    }
    const session = new SimulationSession();
    const runner = new VerificationRunner();
    return runner.runStage(session, buildResult.elf, '1-1', { maxCycles });
  }

  it('lights up Testbed green STATUS_LED in Sandbox Run with refactored demo src/main.c and golden include/bit_utils.h', async () => {
    const vfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [
        { path: 'include/bit_utils.h', content: GOLDEN_BIT_UTILS_H, mtimeSeq: 1 },
        { path: 'src/main.c', content: STAGE_1_1_DEMO_MAIN_C, mtimeSeq: 2 },
      ],
    });
    const buildResult = await engine.build(vfs);
    if (!buildResult.ok) {
      throw new Error(`Sandbox build failed (${buildResult.failedStage}): ${buildResult.rawLog}`);
    }
    const session = new SimulationSession();
    session.loadElf(buildResult.elf);
    session.step(20_000);
    const snap = session.getSnapshot();
    expect(snap.gpioDir & (1 << 1)).toBe(1 << 1);
    expect(snap.gpioOut & (1 << 1)).toBe(1 << 1);
    expect(snap.statusLedOn).toBe(true);
  });

  it('passes all 5 Stage 1-1 scenarios (SRAM bit 0~31 boundaries + adjacent preservation + GPIO MMIO) for golden bit_utils.h', async () => {
    const result = await runStage11Verify(GOLDEN_BIT_UTILS_H);
    expect(result.passed).toBe(true);
    expect(result.haltReason).toBe('ebreak_pass');
    expect(result.failureDiagnostic).toBeNull();
    expect(result.scenarios).toHaveLength(5);
    expect(result.scenarios.every((s) => s.status === 'passed')).toBe(true);
  });

  it('fails at scenario 1 when reg_set_bit clobbers adjacent bits or breaks bit 31 boundary', async () => {
    const clobberSet = GOLDEN_BIT_UTILS_H.replace(
      '*reg |= (1u << bit);',
      '*reg = (1u << bit);',
    );
    const res1 = await runStage11Verify(clobberSet);
    expect(res1.passed).toBe(false);
    expect(res1.haltReason).toBe('ebreak_fail');
    expect(res1.failedScenarioId).toBe(1);

    const brokenBit31 = GOLDEN_BIT_UTILS_H.replace(
      '*reg |= (1u << bit);',
      'if (bit >= 31u) return; *reg |= (1u << bit);',
    );
    const res2 = await runStage11Verify(brokenBit31);
    expect(res2.passed).toBe(false);
    expect(res2.haltReason).toBe('ebreak_fail');
    expect(res2.failedScenarioId).toBe(1);
  });

  it('fails at scenario 2 when reg_clear_bit clobbers adjacent bits', async () => {
    const clobberClear = GOLDEN_BIT_UTILS_H.replace(
      '*reg &= ~(1u << bit);',
      '*reg = 0u;',
    );
    const result = await runStage11Verify(clobberClear);
    expect(result.passed).toBe(false);
    expect(result.haltReason).toBe('ebreak_fail');
    expect(result.failedScenarioId).toBe(2);
  });

  it('fails at scenario 4 when reg_read_bit returns wrong boolean', async () => {
    const brokenRead = GOLDEN_BIT_UTILS_H.replace(
      'return ((*reg >> bit) & 1u) != 0u;',
      'return false;',
    );
    const result = await runStage11Verify(brokenRead);
    expect(result.passed).toBe(false);
    expect(result.haltReason).toBe('ebreak_fail');
    expect(result.failedScenarioId).toBe(4);
  });
});

describe('VerificationRunner (Stage 1-2 E2E)', () => {
  const toolchain = new NativeCompilerToolchain();
  const engine = new BuildEngine(toolchain);

  async function runVerificationForSource(mainC: string, maxCycles = 200_000) {
    const vfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [{ path: 'src/main.c', content: mainC, mtimeSeq: 1 }],
    });
    const buildResult = await engine.buildVerify(vfs, '1-2');
    if (!buildResult.ok) {
      throw new Error(`Verify build failed (${buildResult.failedStage}): ${buildResult.rawLog}`);
    }
    const session = new SimulationSession();
    const runner = new VerificationRunner();
    return runner.runStage(session, buildResult.elf, '1-2', { maxCycles });
  }

  it('passes all 1-2 scenarios for golden raw MMIO bit-masking firmware', async () => {
    const result = await runVerificationForSource(GOLDEN_BITMASK_MAIN_C);
    expect(result.passed).toBe(true);
    expect(result.haltReason).toBe('ebreak_pass');
    expect(result.failureDiagnostic).toBeNull();
    expect(result.scenarios.length).toBeGreaterThanOrEqual(8);
    expect(result.scenarios.every((s) => s.status === 'passed')).toBe(true);
  });

  it('passes all 1-2 scenarios for golden BSRR atomic set/reset firmware', async () => {
    const result = await runVerificationForSource(GOLDEN_BSRR_MAIN_C);
    expect(result.passed).toBe(true);
    expect(result.haltReason).toBe('ebreak_pass');
    expect(result.failureDiagnostic).toBeNull();
  });

  it('passes all 1-2 scenarios when player directly #includes bit_utils.h and reuses reg_set_bit/reg_write_bit', async () => {
    const bitUtilsMainC = `#include <stdint.h>
#include <stdbool.h>
#include "bit_utils.h"

#define GPIO_DIR (*(volatile uint32_t *)0x40001000u)
#define GPIO_OUT (*(volatile uint32_t *)0x40001004u)

void gpio_init_outputs(void) {
  reg_set_bit(&GPIO_DIR, 0u);
  reg_set_bit(&GPIO_DIR, 1u);
  reg_set_bit(&GPIO_DIR, 2u);
}

void gpio_set_status_led(bool on) {
  reg_write_bit(&GPIO_OUT, 1u, on);
}

void gpio_set_fault_led(bool on) {
  reg_write_bit(&GPIO_OUT, 2u, on);
}

void gpio_set_contactor_coil(bool on) {
  reg_write_bit(&GPIO_OUT, 0u, on);
}

int main(void) {
  gpio_init_outputs();
  while (1) {
    gpio_set_status_led(true);
  }
  return 0;
}
`;
    const vfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [
        { path: 'include/bit_utils.h', content: GOLDEN_BIT_UTILS_H, mtimeSeq: 1 },
        { path: 'src/main.c', content: bitUtilsMainC, mtimeSeq: 2 },
      ],
    });
    const buildResult = await engine.buildVerify(vfs, '1-2');
    expect(buildResult.ok).toBe(true);
    if (!buildResult.ok) return;

    const result = new VerificationRunner().runStage(
      new SimulationSession(),
      buildResult.elf,
      '1-2',
      { maxCycles: 200_000 },
    );
    expect(result.passed).toBe(true);
    expect(result.haltReason).toBe('ebreak_pass');
    expect(result.failureDiagnostic).toBeNull();
    expect(result.scenarios.every((s) => s.status === 'passed')).toBe(true);
  });

  it('halts immediately at first clobbering failure when using = instead of |=', async () => {
    const clobbering = GOLDEN_BITMASK_MAIN_C.replace(
      'if (on) { GPIO_OUT |= (1u << 1); } else { GPIO_OUT &= ~(1u << 1); }',
      'GPIO_OUT = on ? (1u << 1) : 0u;',
    );
    const result = await runVerificationForSource(clobbering);

    expect(result.passed).toBe(false);
    expect(result.haltReason).toBe('ebreak_fail');
    expect(result.failedScenarioId).toBe(2);
    expect(result.snapshot.status).toBe('halted');
    expect(result.snapshot.gpioOut).toBe(0x00000002);
    expect(result.failureDiagnostic).not.toBeNull();
    expect(result.failureDiagnostic?.manualSectionId).toBe('c-bitwise');
  });

  it('halts at DIR scenario when gpio_init_outputs does not configure DIR', async () => {
    const noDir = GOLDEN_BITMASK_MAIN_C.replace(
      'GPIO_DIR |= (1u << 0) | (1u << 1) | (1u << 2);',
      '/* omitted */',
    );
    const result = await runVerificationForSource(noDir);

    expect(result.passed).toBe(false);
    expect(result.haltReason).toBe('ebreak_fail');
    expect(result.failedScenarioId).toBe(1);
    expect(result.failureDiagnostic?.manualSectionId).toBe('mcu-gpio');
  });

  it('halts with HardFault diagnostic and file:line on invalid memory access', async () => {
    const faulting = GOLDEN_BITMASK_MAIN_C.replace(
      'GPIO_DIR |= (1u << 0) | (1u << 1) | (1u << 2);',
      '*(volatile uint32_t *)0x00000000u = 1u;',
    );
    const result = await runVerificationForSource(faulting);

    expect(result.passed).toBe(false);
    expect(result.haltReason).toBe('hard_fault');
    expect(result.snapshot.status).toBe('fault');
    expect(result.failureDiagnostic?.stage).toBe('runtime');
    expect(result.failureDiagnostic?.file).toContain('main.c');
    expect(result.failureDiagnostic?.line).toBeGreaterThan(0);
    expect(result.failureDiagnostic?.manualSectionId).toBe('mcu-memory-map');
  });

  it('halts with timeout diagnostic on infinite loop inside player function', async () => {
    const infiniteLoop = GOLDEN_BITMASK_MAIN_C.replace(
      'GPIO_DIR |= (1u << 0) | (1u << 1) | (1u << 2);',
      'while (1) {}',
    );
    const result = await runVerificationForSource(infiniteLoop, 10_000);

    expect(result.passed).toBe(false);
    expect(result.haltReason).toBe('timeout');
    expect(result.failureDiagnostic).not.toBeNull();
    expect(result.failureDiagnostic?.stage).toBe('runtime');
  });
});

const GOLDEN_1_2_MAIN_C = `${GOLDEN_BITMASK_MAIN_C}
#define GPIO_IN (*(volatile uint32_t *)0x40001008u)

bool gpio_read_aux(void) {
  return (GPIO_IN & (1u << 8)) != 0u;
}
`;

describe('VerificationRunner (Stage 1-3 E2E)', () => {
  const toolchain = new NativeCompilerToolchain();
  const engine = new BuildEngine(toolchain);

  async function run12Verification(mainC: string, maxCycles = 200_000) {
    const vfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [{ path: 'src/main.c', content: mainC, mtimeSeq: 1 }],
    });
    const buildResult = await engine.buildVerify(vfs, '1-3');
    if (!buildResult.ok) {
      throw new Error(`Verify 1-3 build failed (${buildResult.failedStage}): ${buildResult.rawLog}`);
    }
    const session = new SimulationSession();
    const runner = new VerificationRunner();
    return runner.runStage(session, buildResult.elf, '1-3', { maxCycles });
  }

  it('passes all 1-3 scenarios for golden gpio_read_aux firmware tracking Aux LOW/HIGH toggles', async () => {
    const result = await run12Verification(GOLDEN_1_2_MAIN_C);
    expect(result.stageId).toBe('1-3');
    expect(result.passed).toBe(true);
    expect(result.haltReason).toBe('ebreak_pass');
    expect(result.failureDiagnostic).toBeNull();
    expect(result.scenarios.length).toBeGreaterThanOrEqual(4);
    expect(result.scenarios.every((s) => s.status === 'passed')).toBe(true);
  });

  it('halts immediately when gpio_read_aux ignores Aux pin and returns false', async () => {
    const ignoredAux = GOLDEN_1_2_MAIN_C.replace(
      'return (GPIO_IN & (1u << 8)) != 0u;',
      'return false;',
    );
    const result = await run12Verification(ignoredAux);

    expect(result.passed).toBe(false);
    expect(result.haltReason).toBe('ebreak_fail');
    expect(result.failedScenarioId).toBe(2);
    expect(result.failureDiagnostic).not.toBeNull();
    expect(result.failureDiagnostic?.manualSectionId).toBe('mcu-gpio');
  });

  it('halts immediately when gpio_read_aux reads wrong pin bit (Pin 0 instead of Pin 8)', async () => {
    const wrongPin = GOLDEN_1_2_MAIN_C.replace(
      'return (GPIO_IN & (1u << 8)) != 0u;',
      'return (GPIO_IN & (1u << 0)) != 0u;',
    );
    const result = await run12Verification(wrongPin);

    expect(result.passed).toBe(false);
    expect(result.haltReason).toBe('ebreak_fail');
    expect(result.failedScenarioId).toBe(1);
    expect(result.failureDiagnostic?.manualSectionId).toBe('mcu-gpio');
  });

  it('halts at toggle scenario when gpio_read_aux caches initial reading instead of polling GPIO->IN', async () => {
    const cachedAux = `${GOLDEN_BITMASK_MAIN_C}
#define GPIO_IN (*(volatile uint32_t *)0x40001008u)

static bool cached_init = false;
static bool cached_val = false;

bool gpio_read_aux(void) {
  if (!cached_init) {
    cached_init = true;
    cached_val = (GPIO_IN & (1u << 8)) != 0u;
  }
  return cached_val;
}
`;
    const result = await run12Verification(cachedAux);

    expect(result.passed).toBe(false);
    expect(result.haltReason).toBe('ebreak_fail');
    expect(result.failedScenarioId).toBe(2);
    expect(result.failureDiagnostic?.manualSectionId).toBe('mcu-gpio');
  });
});

describe('VerificationRunner (Stage 1-4 E2E)', () => {
  async function run13Verification(mainC: string) {
    const { getSystemOverlayFilesForStage } = await import(
      '../../src/core/starter/starterFiles'
    );
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('1-4'),
      playerFiles: [{ path: 'src/main.c', content: mainC, mtimeSeq: 1 }],
    });
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const build = await engine.buildVerify(vfs, '1-4');
    expect(build.ok).toBe(true);
    if (!build.ok) {
      throw new Error(build.rawLog);
    }
    const runner = new VerificationRunner();
    return runner.runStage(new SimulationSession(), build.elf, '1-4');
  }

  it('passes all 1-4 scenarios for golden firmware using #include <mcu.h> and <ch1_contract.h>', async () => {
    const golden13 = `#include <stdbool.h>
#include <stdint.h>
#include <mcu.h>
#include <ch1_contract.h>

void uart0_putc(char c) {
  while ((UART0->SR & 1u) == 0u) {}
  UART0->TXDR = (uint8_t)c;
}

void uart0_puts(const char *s) {
  if (!s) return;
  while (*s) {
    uart0_putc(*s++);
  }
}

void uart0_put_dec(int32_t v) {
  uint32_t mag;
  if (v < 0) {
    uart0_putc('-');
    mag = (uint32_t)(-(v + 1)) + 1u;
  } else {
    mag = (uint32_t)v;
  }
  char buf[12];
  int idx = 0;
  do {
    buf[idx++] = (char)('0' + (mag % 10u));
    mag /= 10u;
  } while (mag > 0u);
  while (idx > 0) {
    uart0_putc(buf[--idx]);
  }
}
`;
    const result = await run13Verification(golden13);
    expect(result.passed).toBe(true);
    expect(result.haltReason).toBe('ebreak_pass');
    expect(result.scenarios.every((s) => s.status === 'passed')).toBe(true);
  });

  it('fails at scenario 1 when uart0_putc does not poll UART0->SR TX_READY', async () => {
    const noPoll = `#include <stdint.h>
#include <mcu.h>
#include <ch1_contract.h>

void uart0_putc(char c) {
  UART0->TXDR = (uint8_t)c;
}
void uart0_puts(const char *s) { while (*s) uart0_putc(*s++); }
void uart0_put_dec(int32_t v) { (void)v; }
`;
    const result = await run13Verification(noPoll);
    expect(result.passed).toBe(false);
    expect(result.haltReason).toBe('ebreak_fail');
    expect(result.failedScenarioId).toBe(1);
    expect(result.failureDiagnostic?.manualSectionId).toBe('mcu-uart0');
  });

  it('fails when uart0_put_dec mishandles zero or negative INT32_MIN', async () => {
    const buggyDec = `#include <stdint.h>
#include <mcu.h>
#include <ch1_contract.h>

void uart0_putc(char c) {
  while ((UART0->SR & 1u) == 0u) {}
  UART0->TXDR = (uint8_t)c;
}
void uart0_puts(const char *s) { while (*s) uart0_putc(*s++); }
void uart0_put_dec(int32_t v) {
  // Bug: prints nothing for 0 and overflows on INT32_MIN
  if (v == 0) return;
  if (v < 0) { uart0_putc('-'); v = -v; }
  char buf[12];
  int i = 0;
  while (v > 0) { buf[i++] = (char)('0' + (v % 10)); v /= 10; }
  while (i > 0) uart0_putc(buf[--i]);
}
`;
    const result = await run13Verification(buggyDec);
    expect(result.passed).toBe(false);
    expect(result.haltReason).toBe('ebreak_fail');
    expect(result.failedScenarioId).toBe(3);
  });
});

describe('VerificationRunner (Stage 1-5 E2E)', () => {
  async function run14Verification(mainC: string) {
    const { getSystemOverlayFilesForStage } = await import(
      '../../src/core/starter/starterFiles'
    );
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('1-5'),
      playerFiles: [{ path: 'src/main.c', content: mainC, mtimeSeq: 1 }],
    });
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const build = await engine.buildVerify(vfs, '1-5');
    expect(build.ok).toBe(true);
    if (!build.ok) {
      throw new Error(build.rawLog);
    }
    const runner = new VerificationRunner();
    return runner.runStage(new SimulationSession(), build.elf, '1-5');
  }

  it('passes all 1-5 scenarios for golden ADC0 polling and integer mV scaling firmware', async () => {
    const golden14 = `#include <stdbool.h>
#include <stdint.h>
#include <mcu.h>
#include <ch1_contract.h>

uint16_t adc0_read_raw(uint8_t ch) {
  ADC0->CR = (uint32_t)(ch & 0x0Fu) | (1u << 4);
  while ((ADC0->SR & 1u) == 0u) {}
  return (uint16_t)(ADC0->DR & 0x0FFFu);
}

int32_t adc0_read_cp_mv(void) {
  uint16_t raw = adc0_read_raw(0u);
  return ((int32_t)raw - 2048) * 8;
}

int32_t adc0_read_pp_mv(void) {
  uint16_t raw = adc0_read_raw(1u);
  return (int32_t)raw;
}
`;
    const result = await run14Verification(golden14);
    expect(result.passed).toBe(true);
    expect(result.haltReason).toBe('ebreak_pass');
    expect(result.scenarios.every((s) => s.status === 'passed')).toBe(true);
  });

  it('fails at scenario 1 when adc0_read_raw does not poll ADC0->SR.EOC', async () => {
    const noEocPoll = `#include <stdint.h>
#include <mcu.h>
#include <ch1_contract.h>

uint16_t adc0_read_raw(uint8_t ch) {
  ADC0->CR = (uint32_t)(ch & 0x0Fu) | (1u << 4);
  return (uint16_t)(ADC0->DR & 0x0FFFu);
}
int32_t adc0_read_cp_mv(void) { return ((int32_t)adc0_read_raw(0u) - 2048) * 8; }
int32_t adc0_read_pp_mv(void) { return (int32_t)adc0_read_raw(1u); }
`;
    const result = await run14Verification(noEocPoll);
    expect(result.passed).toBe(false);
    expect(result.haltReason).toBe('ebreak_fail');
    expect(result.failedScenarioId).toBe(1);
    expect(result.failureDiagnostic?.manualSectionId).toBe('mcu-adc0');
  });

  it('fails when adc0_read_cp_mv has sign or offset scaling error', async () => {
    const wrongCpScale = `#include <stdint.h>
#include <mcu.h>
#include <ch1_contract.h>

uint16_t adc0_read_raw(uint8_t ch) {
  ADC0->CR = (uint32_t)(ch & 0x0Fu) | (1u << 4);
  while ((ADC0->SR & 1u) == 0u) {}
  return (uint16_t)(ADC0->DR & 0x0FFFu);
}
int32_t adc0_read_cp_mv(void) {
  // Bug: missing - 2048 bipolar offset
  return (int32_t)adc0_read_raw(0u) * 8;
}
int32_t adc0_read_pp_mv(void) { return (int32_t)adc0_read_raw(1u); }
`;
    const result = await run14Verification(wrongCpScale);
    expect(result.passed).toBe(false);
    expect(result.haltReason).toBe('ebreak_fail');
    expect(result.failedScenarioId).toBe(2);
    expect(result.failureDiagnostic?.manualSectionId).toBe('mcu-adc0');
  });
});

const GOLDEN_CH1_MAIN_C = `#include <stdbool.h>
#include <stdint.h>
#include <mcu.h>
#include <ch1_contract.h>

void gpio_init_outputs(void) {
  GPIO->DIR |= (1u << 0) | (1u << 1) | (1u << 2);
}

void gpio_set_status_led(bool on) {
  GPIO->BSRR = on ? (1u << 1) : (1u << (16 + 1));
}

void gpio_set_fault_led(bool on) {
  GPIO->BSRR = on ? (1u << 2) : (1u << (16 + 2));
}

void gpio_set_contactor_coil(bool on) {
  GPIO->BSRR = on ? (1u << 0) : (1u << (16 + 0));
}

bool gpio_read_aux(void) {
  return (GPIO->IN & (1u << 8)) != 0u;
}

void uart0_putc(char c) {
  while ((UART0->SR & 1u) == 0u) {}
  UART0->TXDR = (uint8_t)c;
}

void uart0_puts(const char *s) {
  while (*s != '\\0') {
    uart0_putc(*s++);
  }
}

void uart0_put_dec(int32_t v) {
  char buf[12];
  uint32_t mag;
  int idx = 0;
  if (v == 0) {
    uart0_putc('0');
    return;
  }
  if (v < 0) {
    uart0_putc('-');
    mag = (uint32_t)(-(v + 1)) + 1u;
  } else {
    mag = (uint32_t)v;
  }
  while (mag > 0u) {
    buf[idx++] = (char)('0' + (mag % 10u));
    mag /= 10u;
  }
  while (idx > 0) {
    uart0_putc(buf[--idx]);
  }
}

uint16_t adc0_read_raw(uint8_t ch) {
  ADC0->CR = (uint32_t)(ch & 0x0Fu) | (1u << 4);
  while ((ADC0->SR & 1u) == 0u) {}
  return (uint16_t)(ADC0->DR & 0x0FFFu);
}

int32_t adc0_read_cp_mv(void) {
  return ((int32_t)adc0_read_raw(0u) - 2048) * 8;
}

int32_t adc0_read_pp_mv(void) {
  return (int32_t)adc0_read_raw(1u);
}

bool post_run(void) {
  gpio_set_contactor_coil(false);
  bool aux = gpio_read_aux();
  int32_t cp_mv = adc0_read_cp_mv();
  bool pass = (!aux) && (cp_mv >= 11000 && cp_mv <= 13000);
  if (pass) {
    gpio_set_status_led(true);
    gpio_set_fault_led(false);
    uart0_puts("POST:PASS CP=");
    uart0_put_dec(cp_mv);
    uart0_putc('\\n');
  } else {
    gpio_set_contactor_coil(false);
    gpio_set_status_led(false);
    gpio_set_fault_led(true);
    uart0_puts("POST:FAIL AUX=");
    uart0_put_dec(aux ? 1 : 0);
    uart0_puts(" CP=");
    uart0_put_dec(cp_mv);
    uart0_putc('\\n');
  }
  return pass;
}

int main(void) {
  gpio_init_outputs();
  (void)post_run();
  while (1) {}
  return 0;
}
`;

describe('VerificationRunner (Stage 1-5 / Ch 1 Certification POST E2E)', () => {
  async function run15Verification(mainC: string, stageId = 'ch1-cert') {
    const { getSystemOverlayFilesForStage } = await import(
      '../../src/core/starter/starterFiles'
    );
    const toolchain = new NativeCompilerToolchain();
    const engine = new BuildEngine(toolchain);
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage(stageId),
      playerFiles: [{ path: 'src/main.c', content: mainC, mtimeSeq: 1 }],
    });
    const build = await engine.buildVerify(vfs, stageId);
    if (!build.ok) {
      throw new Error(`Verify 1-5 build failed (${build.failedStage}): ${build.rawLog}`);
    }
    const runner = new VerificationRunner();
    return runner.runStage(new SimulationSession(), build.elf, stageId, {
      maxCycles: 1_000_000,
    });
  }

  it('passes all cumulative 1-1~1-5 scenarios for golden Ch 1 firmware', async () => {
    const result = await run15Verification(GOLDEN_CH1_MAIN_C);
    expect(result.stageId).toBe('ch1-cert');
    expect(result.passed).toBe(true);
    expect(result.haltReason).toBe('ebreak_pass');
    expect(result.failureDiagnostic).toBeNull();
    expect(result.scenarios.length).toBeGreaterThanOrEqual(7);
    expect(result.scenarios.every((s) => s.status === 'passed')).toBe(true);
  });

  it('fails when post_run does not detect stuck AUX==1', async () => {
    const ignoreAux = GOLDEN_CH1_MAIN_C.replace(
      'bool aux = gpio_read_aux();',
      'bool aux = false;',
    );
    const result = await run15Verification(ignoreAux);
    expect(result.passed).toBe(false);
    expect(result.haltReason).toBe('ebreak_fail');
    expect(result.failedScenarioId).toBe(6);
  });

  it('fails when post_run accepts out-of-range CP voltage', async () => {
    const wideCp = GOLDEN_CH1_MAIN_C.replace(
      'cp_mv >= 11000 && cp_mv <= 13000',
      'cp_mv >= 8000 && cp_mv <= 15000',
    );
    const result = await run15Verification(wideCp);
    expect(result.passed).toBe(false);
    expect(result.haltReason).toBe('ebreak_fail');
    expect(result.failedScenarioId).toBe(7);
  });

  it('fails when post_run outputs wrong UART0 report format', async () => {
    const badFormat = GOLDEN_CH1_MAIN_C.replace(
      'uart0_puts("POST:PASS CP=");',
      'uart0_puts("POST:OK CP=");',
    );
    const result = await run15Verification(badFormat);
    expect(result.passed).toBe(false);
    expect(result.haltReason).toBe('ebreak_fail');
    expect(result.failedScenarioId).toBe(5);
  });

  it('fails at cumulative stage 1-1 scenario when gpio_set_status_led regresses', async () => {
    const regressed11 = GOLDEN_CH1_MAIN_C.replace(
      'GPIO->BSRR = on ? (1u << 1) : (1u << (16 + 1));',
      'GPIO->OUT = on ? (1u << 1) : 0u;',
    );
    const result = await run15Verification(regressed11);
    expect(result.passed).toBe(false);
    expect(result.haltReason).toBe('ebreak_fail');
    expect(result.failedScenarioId).toBe(1);
  });
});

describe('VerificationRunner (Stages 2-1, 2-2, B1 E2E)', () => {
  it('fails starter 2-1 build due to missing -I path / header guard, fails verify on macro collision, and passes when fixed', async () => {
    const starter21Files = {
      'src/main.c': GOLDEN_CH1_MAIN_C,
      'include/hal/board_defs.h': `#include <stdint.h>\n#define PREP_CP_SCALE_MV 8u\n#define PREP_BAUD_DIV 104u\ntypedef struct { uint32_t baud_div; uint32_t cp_scale; } BoardPrepConfig;\n`,
      'include/hal/board_helper.h': `#ifndef HAL_BOARD_HELPER_H\n#define HAL_BOARD_HELPER_H\n#include "board_defs.h"\n#define PREP_CP_SCALE_MV 99u\n#endif\n`,
      'src/prep_lab.c': `#include <stdint.h>\n#include "board_defs.h"\n#include "board_helper.h"\nuint32_t prep_lab_get_cp_scale(void) { return PREP_CP_SCALE_MV; }\nuint32_t prep_lab_get_baud_div(void) { BoardPrepConfig cfg = { PREP_BAUD_DIV, PREP_CP_SCALE_MV }; return cfg.baud_div; }\nuint32_t prep_lab_checksum(void) { return prep_lab_get_baud_div() + prep_lab_get_cp_scale(); }\n`,
    };

    const engine = new BuildEngine(new NativeCompilerToolchain());

    // 1. Starter fails at preprocess/compile
    const vfsBroken = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('2-1'),
      playerFiles: Object.entries(starter21Files).map(([path, content], i) => ({
        path,
        content,
        mtimeSeq: i + 1,
      })),
    });
    const brokenBuild = await engine.buildVerify(
      vfsBroken,
      '2-1',
      createDefaultBuildConfiguration(vfsBroken.getPlayerFiles()),
    );
    expect(brokenBuild.ok).toBe(false);

    // 2. Fixed path & header guard, but macro collision (99u instead of 8u) -> builds, fails verify
    const vfsMacroBug = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('2-1'),
      playerFiles: [
        { path: 'src/main.c', content: GOLDEN_CH1_MAIN_C, mtimeSeq: 1 },
        {
          path: 'include/hal/board_defs.h',
          content: `#ifndef HAL_BOARD_DEFS_H\n#define HAL_BOARD_DEFS_H\n#include <stdint.h>\n#define PREP_CP_SCALE_MV 8u\n#define PREP_BAUD_DIV 104u\ntypedef struct { uint32_t baud_div; uint32_t cp_scale; } BoardPrepConfig;\n#endif\n`,
          mtimeSeq: 2,
        },
        {
          path: 'include/hal/board_helper.h',
          content: `#ifndef HAL_BOARD_HELPER_H\n#define HAL_BOARD_HELPER_H\n#include "hal/board_defs.h"\n#define PREP_CP_SCALE_MV 99u\n#endif\n`,
          mtimeSeq: 3,
        },
        {
          path: 'src/prep_lab.c',
          content: `#include <stdint.h>\n#include "hal/board_defs.h"\n#include "hal/board_helper.h"\nuint32_t prep_lab_get_cp_scale(void) { return PREP_CP_SCALE_MV; }\nuint32_t prep_lab_get_baud_div(void) { BoardPrepConfig cfg = { PREP_BAUD_DIV, PREP_CP_SCALE_MV }; return cfg.baud_div; }\nuint32_t prep_lab_checksum(void) { return prep_lab_get_baud_div() + prep_lab_get_cp_scale(); }\n`,
          mtimeSeq: 4,
        },
      ],
    });
    const macroBuild = await engine.buildVerify(
      vfsMacroBug,
      '2-1',
      createDefaultBuildConfiguration(vfsMacroBug.getPlayerFiles()),
    );
    expect(macroBuild.ok, macroBuild.ok ? '' : macroBuild.rawLog).toBe(true);
    if (macroBuild.ok) {
      const res = new VerificationRunner().runStage(new SimulationSession(), macroBuild.elf, '2-1');
      expect(res.passed).toBe(false);
      expect(res.haltReason).toBe('ebreak_fail');
    }

    // 3. Golden 2-1 -> passes all scenarios
    const vfsGolden = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('2-1'),
      playerFiles: [
        { path: 'src/main.c', content: GOLDEN_CH1_MAIN_C, mtimeSeq: 1 },
        {
          path: 'include/hal/board_defs.h',
          content: `#ifndef HAL_BOARD_DEFS_H\n#define HAL_BOARD_DEFS_H\n#include <stdint.h>\n#define PREP_CP_SCALE_MV 8u\n#define PREP_BAUD_DIV 104u\ntypedef struct { uint32_t baud_div; uint32_t cp_scale; } BoardPrepConfig;\n#endif\n`,
          mtimeSeq: 2,
        },
        {
          path: 'include/hal/board_helper.h',
          content: `#ifndef HAL_BOARD_HELPER_H\n#define HAL_BOARD_HELPER_H\n#include "hal/board_defs.h"\n#endif\n`,
          mtimeSeq: 3,
        },
        {
          path: 'src/prep_lab.c',
          content: `#include <stdint.h>\n#include "hal/board_defs.h"\n#include "hal/board_helper.h"\nuint32_t prep_lab_get_cp_scale(void) { return PREP_CP_SCALE_MV; }\nuint32_t prep_lab_get_baud_div(void) { BoardPrepConfig cfg = { PREP_BAUD_DIV, PREP_CP_SCALE_MV }; return cfg.baud_div; }\nuint32_t prep_lab_checksum(void) { return prep_lab_get_baud_div() + prep_lab_get_cp_scale(); }\n`,
          mtimeSeq: 4,
        },
      ],
    });
    const goldenBuild = await engine.buildVerify(
      vfsGolden,
      '2-1',
      createDefaultBuildConfiguration(vfsGolden.getPlayerFiles()),
    );
    expect(goldenBuild.ok).toBe(true);
    if (goldenBuild.ok) {
      const res = new VerificationRunner().runStage(new SimulationSession(), goldenBuild.elf, '2-1');
      expect(res.passed).toBe(true);
      expect(res.haltReason).toBe('ebreak_pass');
    }
  });

  it('fails starter 2-2 link due to static/extern/duplicate symbol and passes when split HAL module is fixed and linked', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());

    // 1. Broken starter 2-2 (duplicate symbol in header + static function)
    const vfsBroken = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('2-2'),
      playerFiles: [
        { path: 'src/main.c', content: GOLDEN_CH1_MAIN_C, mtimeSeq: 1 },
        {
          path: 'include/hal_status.h',
          content: `#ifndef HAL_STATUS_H\n#define HAL_STATUS_H\n#include <stdint.h>\nuint32_t g_hal_duplicate_flag = 1u;\nextern uint32_t g_hal_status_count;\nvoid hal_status_reset(void);\nvoid hal_status_step(void);\nuint32_t hal_status_get_count(void);\n#endif\n`,
          mtimeSeq: 2,
        },
        {
          path: 'src/hal_status.c',
          content: `#include "hal_status.h"\nstatic uint32_t s_hal_internal_steps = 0u;\nstatic void hal_status_increment(void) { s_hal_internal_steps += 1u; }\nvoid hal_status_reset(void) { s_hal_internal_steps = 0u; }\nvoid hal_status_step(void) { hal_status_increment(); }\nstatic uint32_t hal_status_get_count_internal(void) { return s_hal_internal_steps; }\n`,
          mtimeSeq: 3,
        },
        {
          path: 'src/hal_module_client.c',
          content: `#include "hal_status.h"\nuint32_t hal_client_probe(void) { return g_hal_duplicate_flag; }\n`,
          mtimeSeq: 4,
        },
      ],
    });
    const brokenBuild = await engine.buildVerify(
      vfsBroken,
      '2-2',
      createDefaultBuildConfiguration(vfsBroken.getPlayerFiles()),
    );
    expect(brokenBuild.ok).toBe(false);
    if (!brokenBuild.ok) {
      expect(brokenBuild.failedStage).toBe('link');
    }

    // 2. Golden 2-2
    const vfsGolden = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('2-2'),
      playerFiles: [
        { path: 'src/main.c', content: GOLDEN_CH1_MAIN_C, mtimeSeq: 1 },
        {
          path: 'include/hal_status.h',
          content: `#ifndef HAL_STATUS_H\n#define HAL_STATUS_H\n#include <stdint.h>\nextern uint32_t g_hal_duplicate_flag;\nextern uint32_t g_hal_status_count;\nvoid hal_status_reset(void);\nvoid hal_status_step(void);\nuint32_t hal_status_get_count(void);\n#endif\n`,
          mtimeSeq: 2,
        },
        {
          path: 'src/hal_status.c',
          content: `#include "hal_status.h"\nuint32_t g_hal_duplicate_flag = 1u;\nuint32_t g_hal_status_count = 0u;\nstatic uint32_t s_hal_internal_steps = 0u;\nstatic void hal_status_increment(void) { s_hal_internal_steps += 1u; g_hal_status_count += 1u; }\nvoid hal_status_reset(void) { s_hal_internal_steps = 0u; g_hal_status_count = 0u; }\nvoid hal_status_step(void) { hal_status_increment(); }\nuint32_t hal_status_get_count(void) { return s_hal_internal_steps; }\n`,
          mtimeSeq: 3,
        },
        {
          path: 'src/hal_module_client.c',
          content: `#include "hal_status.h"\nuint32_t hal_client_probe(void) { return g_hal_duplicate_flag; }\n`,
          mtimeSeq: 4,
        },
      ],
    });
    const goldenBuild = await engine.buildVerify(
      vfsGolden,
      '2-2',
      createDefaultBuildConfiguration(vfsGolden.getPlayerFiles()),
    );
    expect(goldenBuild.ok).toBe(true);
    if (goldenBuild.ok) {
      const res = new VerificationRunner().runStage(new SimulationSession(), goldenBuild.elf, '2-2');
      expect(res.passed).toBe(true);
      expect(res.haltReason).toBe('ebreak_pass');
    }
  });

  it('times out B1 under -O2 when volatile is missing and passes when volatile is added', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());

    // 1. Starter B1 (missing volatile) under -O2 -> infinite loop timeout
    const vfsBroken = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('b1'),
      playerFiles: [
        { path: 'src/main.c', content: GOLDEN_CH1_MAIN_C, mtimeSeq: 1 },
        {
          path: 'include/b1_volatile.h',
          content: `#ifndef B1_VOLATILE_H\n#define B1_VOLATILE_H\n#include <stdint.h>\nuint32_t b1_wait_sys_cycle_delta(uint32_t min_delta);\n#endif\n`,
          mtimeSeq: 2,
        },
        {
          path: 'src/b1_volatile.c',
          content: `#include "b1_volatile.h"\nuint32_t b1_wait_sys_cycle_delta(uint32_t min_delta) {\n  uint32_t *cycle_lo = (uint32_t *)0x40000004u;\n  uint32_t start = *cycle_lo;\n  while ((*cycle_lo - start) < min_delta) {}\n  return *cycle_lo - start;\n}\n`,
          mtimeSeq: 3,
        },
      ],
    });
    const brokenConfig = {
      ...createDefaultBuildConfiguration(vfsBroken.getPlayerFiles()),
      optLevel: '-O2' as const,
    };
    const brokenBuild = await engine.buildVerify(vfsBroken, 'b1', brokenConfig);
    expect(brokenBuild.ok, brokenBuild.ok ? '' : brokenBuild.rawLog).toBe(true);
    if (brokenBuild.ok) {
      const res = new VerificationRunner().runStage(new SimulationSession(), brokenBuild.elf, 'b1', {
        maxCycles: 50_000,
      });
      expect(res.passed).toBe(false);
      expect(res.haltReason).toBe('timeout');
      expect(res.failureDiagnostic?.manualSectionId).toBe('c-volatile-o2');
    }

    // 2. Fixed B1 (with volatile) under -O2 -> passes
    const vfsGolden = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('b1'),
      playerFiles: [
        { path: 'src/main.c', content: GOLDEN_CH1_MAIN_C, mtimeSeq: 1 },
        {
          path: 'include/b1_volatile.h',
          content: `#ifndef B1_VOLATILE_H\n#define B1_VOLATILE_H\n#include <stdint.h>\nuint32_t b1_wait_sys_cycle_delta(uint32_t min_delta);\n#endif\n`,
          mtimeSeq: 2,
        },
        {
          path: 'src/b1_volatile.c',
          content: `#include "b1_volatile.h"\nuint32_t b1_wait_sys_cycle_delta(uint32_t min_delta) {\n  volatile uint32_t *cycle_lo = (volatile uint32_t *)0x40000004u;\n  uint32_t start = *cycle_lo;\n  while ((*cycle_lo - start) < min_delta) {}\n  return *cycle_lo - start;\n}\n`,
          mtimeSeq: 3,
        },
      ],
    });
    const goldenBuild = await engine.buildVerify(vfsGolden, 'b1', brokenConfig);
    expect(goldenBuild.ok).toBe(true);
    if (goldenBuild.ok) {
      const res = new VerificationRunner().runStage(new SimulationSession(), goldenBuild.elf, 'b1', {
        maxCycles: 50_000,
      });
      expect(res.passed).toBe(true);
      expect(res.haltReason).toBe('ebreak_pass');
    }
  });
});

describe('Stage 2-5 / Ch 2 Certification E2E', () => {
  async function runCh2Cert(files: Array<{ path: string; content: string; mtimeSeq: number }>) {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('ch2-cert'),
      playerFiles: files,
    });
    const build = await engine.buildVerify(
      vfs,
      'ch2-cert',
      createDefaultBuildConfiguration(vfs.getPlayerFiles()),
    );
    return {
      build,
      result: build.ok
        ? new VerificationRunner().runStage(new SimulationSession(), build.elf, 'ch2-cert')
        : null,
    };
  }

  it('passes all cumulative Ch 2 HAL scenarios (2-3 TIM0 + 2-4 TRGO/ADC0) for multi-file HAL firmware without requiring B1', async () => {
    const { build, result } = await runCh2Cert([
      { path: 'include/tim0.h', content: GOLDEN_TIM0_H, mtimeSeq: 1 },
      { path: 'src/tim0.c', content: GOLDEN_TIM0_C, mtimeSeq: 2 },
      { path: 'include/cp_adc_sync.h', content: GOLDEN_CP_ADC_H, mtimeSeq: 3 },
      { path: 'src/cp_adc_sync.c', content: GOLDEN_CP_ADC_C, mtimeSeq: 4 },
      { path: 'src/main.c', content: GOLDEN_CH2_MAIN_C, mtimeSeq: 5 },
    ]);

    expect(build.ok ? '' : build.rawLog).toBe('');
    expect(build.ok).toBe(true);
    expect(result).not.toBeNull();
    expect(result!.passed).toBe(true);
    expect(result!.stageId).toBe('ch2-cert');
    expect(result!.haltReason).toBe('ebreak_pass');
    expect(result!.scenarios.length).toBeGreaterThanOrEqual(4);
    expect(result!.scenarios.every((s) => s.status === 'passed')).toBe(true);
  });

  it('fails ch2-cert when a partial Ch 2 HAL contract (e.g. TIM0 DC mode or ADC0 peak tracking) is broken', async () => {
    const brokenCpAdcC = GOLDEN_CP_ADC_C.replace(
      'return s_pos_peak_mv;',
      'return 0; /* broken pos peak */',
    );
    const { build, result } = await runCh2Cert([
      { path: 'include/tim0.h', content: GOLDEN_TIM0_H, mtimeSeq: 1 },
      { path: 'src/tim0.c', content: GOLDEN_TIM0_C, mtimeSeq: 2 },
      { path: 'include/cp_adc_sync.h', content: GOLDEN_CP_ADC_H, mtimeSeq: 3 },
      { path: 'src/cp_adc_sync.c', content: brokenCpAdcC, mtimeSeq: 4 },
      { path: 'src/main.c', content: GOLDEN_CH2_MAIN_C, mtimeSeq: 5 },
    ]);

    expect(build.ok).toBe(true);
    expect(result!.passed).toBe(false);
    expect(result!.haltReason).toBe('ebreak_fail');
    expect(result!.failedScenarioId).toBe(4);
  });

  it('derives chapter cumulative regression stage lists from the declarative catalog', () => {
    expect(CH1_GENERAL_STAGE_IDS).toEqual(['1-1', '1-2', '1-3', '1-4', '1-5']);
    expect(CH2_GENERAL_STAGE_IDS).toEqual(['2-1', '2-2', '2-3', '2-4']);
    expect(CH3_GENERAL_STAGE_IDS).toEqual(['3-1', '3-2', '3-3']);
    expect(CH4_GENERAL_STAGE_IDS).toEqual(['4-1', '4-2', '4-3']);
    expect(CH5_GENERAL_STAGE_IDS).toEqual(['5-1', '5-2', '5-3']);
  });

  it('recheckCh1Stages passes 1-1~1-3 with <mcu.h> overlay and marks only regressed 1-2/1-3 stages as needs_reverify', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const bitUtilsHeader = buildGoldenFixtureForStage('1-1', new CurriculumRegistry()).playerFiles.find(
      (file) => file.path === 'include/bit_utils.h',
    )!;

    const cleanVfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('1-4'),
      playerFiles: [
        { ...bitUtilsHeader, mtimeSeq: 1 },
        { path: 'src/main.c', content: GOLDEN_CH1_MAIN_C, mtimeSeq: 2 },
      ],
    });
    const cleanConfig = createDefaultBuildConfiguration(cleanVfs.getPlayerFiles());
    const cleanProgress = {
      '1-1': { status: 'cleared' as const, clearedAt: '2026-11-24T00:01:00Z' },
      '1-2': { status: 'cleared' as const, clearedAt: '2026-11-24T00:02:00Z' },
      '1-3': { status: 'cleared' as const, clearedAt: '2026-11-24T00:03:00Z' },
      '1-4': { status: 'cleared' as const, clearedAt: '2026-11-24T00:04:00Z' },
    };

    const cleanRechecked = await recheckCh1Stages('1-4', cleanProgress, (stageId) =>
      engine.buildVerify(cleanVfs, stageId, cleanConfig),
    );
    expect(cleanRechecked).not.toBeNull();
    expect(cleanRechecked!['1-1']?.status).toBe('cleared');
    expect(cleanRechecked!['1-2']?.status).toBe('cleared');
    expect(cleanRechecked!['1-3']?.status).toBe('cleared');

    const regressedMain = GOLDEN_CH1_MAIN_C
      .replace(
        'GPIO->BSRR = on ? (1u << 1) : (1u << (16 + 1));',
        'GPIO->OUT = on ? (1u << 1) : 0u;',
      )
      .replace('return (GPIO->IN & (1u << 8)) != 0u;', 'return false;');
    const regressedVfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('1-4'),
      playerFiles: [
        { ...bitUtilsHeader, mtimeSeq: 1 },
        { path: 'src/main.c', content: regressedMain, mtimeSeq: 2 },
      ],
    });
    const regressedRechecked = await recheckCh1Stages('1-4', cleanProgress, (stageId) =>
      engine.buildVerify(regressedVfs, stageId, cleanConfig),
    );
    expect(regressedRechecked).not.toBeNull();
    expect(regressedRechecked!['1-1']?.status).toBe('cleared');
    expect(regressedRechecked!['1-2']?.status).toBe('needs_reverify');
    expect(regressedRechecked!['1-3']?.status).toBe('needs_reverify');
  });

  it('recheckCh2Stages marks regressed cleared Ch 2 stages as needs_reverify while excluding B1', async () => {
    expect(CH2_GENERAL_STAGE_IDS).toEqual(['2-1', '2-2', '2-3', '2-4']);

    const engine = new BuildEngine(new NativeCompilerToolchain());
    const regressedTim0C = GOLDEN_TIM0_C.replace('TIM0->PSC = 9u;', 'TIM0->PSC = 0u; /* regressed */');
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('2-4'),
      playerFiles: [
        { path: 'include/tim0.h', content: GOLDEN_TIM0_H, mtimeSeq: 1 },
        { path: 'src/tim0.c', content: regressedTim0C, mtimeSeq: 2 },
        { path: 'include/cp_adc_sync.h', content: GOLDEN_CP_ADC_H, mtimeSeq: 3 },
        { path: 'src/cp_adc_sync.c', content: GOLDEN_CP_ADC_C, mtimeSeq: 4 },
        { path: 'src/main.c', content: GOLDEN_CH2_MAIN_C, mtimeSeq: 5 },
      ],
    });
    const buildConfig = createDefaultBuildConfiguration(vfs.getPlayerFiles());
    const checkedStages: string[] = [];

    const rechecked = await recheckCh2Stages(
      '2-4',
      {
        '2-3': { status: 'cleared', clearedAt: '2026-11-24T00:01:00Z' },
        b1: { status: 'cleared', clearedAt: '2026-11-24T00:02:00Z' },
        '2-4': { status: 'cleared', clearedAt: '2026-11-24T00:03:00Z' },
      },
      (stageId) => {
        checkedStages.push(stageId);
        return engine.buildVerify(vfs, stageId, buildConfig);
      },
    );

    expect(checkedStages).toEqual(['2-3']);
    expect(rechecked).not.toBeNull();
    expect(rechecked!['2-3']?.status).toBe('needs_reverify');
    expect(rechecked!.b1?.status).toBe('cleared');
    expect(rechecked!['2-4']?.status).toBe('cleared');
  });

  it('recheckChapterRegression delegates verification via async verifyElf and preserves clearedAt and verifiedScenarioRev', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('2-4'),
      playerFiles: [
        { path: 'include/tim0.h', content: GOLDEN_TIM0_H, mtimeSeq: 1 },
        { path: 'src/tim0.c', content: GOLDEN_TIM0_C, mtimeSeq: 2 },
        { path: 'include/cp_adc_sync.h', content: GOLDEN_CP_ADC_H, mtimeSeq: 3 },
        { path: 'src/cp_adc_sync.c', content: GOLDEN_CP_ADC_C, mtimeSeq: 4 },
        { path: 'src/main.c', content: GOLDEN_CH2_MAIN_C, mtimeSeq: 5 },
      ],
    });
    const buildConfig = createDefaultBuildConfiguration(vfs.getPlayerFiles());
    const delegatedStages: string[] = [];

    const rechecked = await recheckChapterRegression(
      '2-4',
      {
        '2-3': {
          status: 'cleared',
          clearedAt: '2026-11-24T00:01:00Z',
          verifiedScenarioRev: 3,
        },
        '2-4': {
          status: 'cleared',
          clearedAt: '2026-11-24T00:03:00Z',
          verifiedScenarioRev: 2,
        },
      },
      (stageId) => engine.buildVerify(vfs, stageId, buildConfig),
      {
        verifyElf: async (_elf, stageId) => {
          delegatedStages.push(stageId);
          return {
            stageId,
            passed: true,
            scenarios: [],
            failedScenarioId: null,
            failureDiagnostic: null,
            haltReason: 'ebreak_pass',
            snapshot: {} as never,
          };
        },
      },
    );

    expect(delegatedStages).toEqual(['2-3']);
    expect(rechecked).not.toBeNull();
    expect(rechecked!['2-3']).toEqual({
      status: 'cleared',
      clearedAt: '2026-11-24T00:01:00Z',
      verifiedScenarioRev: 3,
    });
  });
});

describe('getStageVerificationScenarios', () => {
  it('returns scenario id and name metadata for all Ch 0~5, bonus, and cert stages', () => {
    const allStageIds = [
      '0-1',
      '1-1',
      '1-2',
      '1-3',
      '1-4',
      '1-5',
      'ch1-cert',
      '2-1',
      '2-2',
      'b1',
      '2-3',
      '2-4',
      'ch2-cert',
      'b3',
      '3-1',
      'b2',
      '3-2',
      '3-3',
      'ch3-cert',
      '4-1',
      '4-2',
      '4-3',
      'ch4-cert',
      '5-1',
      'ch5-cert',
    ];

    for (const stageId of allStageIds) {
      const scenarios = getStageVerificationScenarios(stageId);
      expect(scenarios.length, `expected scenarios for ${stageId}`).toBeGreaterThan(0);
      expect(scenarios.map((s) => s.id)).toEqual(scenarios.map((_, idx) => idx + 1));
      for (const scenario of scenarios) {
        expect(scenario.name.trim().length).toBeGreaterThan(0);
      }
    }

    expect(getStageVerificationScenarios('0-1')).toEqual([
      { id: 1, name: 'Pin 1 DIR 출력 설정 및 인접 비트 보존' },
      { id: 2, name: 'Pin 1 STATUS_LED ON' },
    ]);
  });
});

describe('VerificationRunner scenario checkpoints and failure summaries', () => {
  const toolchain = new NativeCompilerToolchain();
  const engine = new BuildEngine(toolchain);

  it('captures per-scenario SimulationSnapshot on pass and expected/actual failureSummary on ebreak_fail', async () => {
    const passVfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [{ path: 'src/main.c', content: GOLDEN_0_1_MAIN_C, mtimeSeq: 1 }],
    });
    const passBuild = await engine.buildVerify(passVfs, '0-1');
    if (!passBuild.ok) throw new Error(passBuild.rawLog);

    const runner = new VerificationRunner();
    const passResult = runner.runStage(new SimulationSession(), passBuild.elf, '0-1');
    expect(passResult.passed).toBe(true);
    expect(passResult.scenarios[0]?.snapshot?.gpioDir).toBe(0x0000a5f2);
    expect(passResult.scenarios[1]?.snapshot?.gpioOut).toBe(0x00005a0a);

    const failScenario2 = GOLDEN_0_1_MAIN_C.replace('GPIO_OUT |= (1u << 1);', '');
    const failVfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [{ path: 'src/main.c', content: failScenario2, mtimeSeq: 1 }],
    });
    const failBuild = await engine.buildVerify(failVfs, '0-1');
    if (!failBuild.ok) throw new Error(failBuild.rawLog);

    const failResult = runner.runStage(new SimulationSession(), failBuild.elf, '0-1');
    expect(failResult.passed).toBe(false);
    expect(failResult.haltReason).toBe('ebreak_fail');
    expect(failResult.scenarios[0]?.status).toBe('passed');
    expect(failResult.scenarios[0]?.snapshot?.gpioDir).toBe(0x0000a5f2);
    expect(failResult.scenarios[1]?.status).toBe('failed');
    expect(failResult.scenarios[1]?.snapshot).toBeDefined();
    expect(failResult.scenarios[1]?.failureSummary).toContain('0x00005a0a');
    expect(failResult.scenarios[1]?.failureSummary).toContain('0x00005a08');
  });

  it('preserves prior passed scenarios and marks interrupted scenario failed on hard_fault and timeout', async () => {
    const runner = new VerificationRunner();

    const faultAfterScenario1 = GOLDEN_BITMASK_MAIN_C.replace(
      'if (on) { GPIO_OUT |= (1u << 1); } else { GPIO_OUT &= ~(1u << 1); }',
      '*(volatile uint32_t *)0x30000000u = 1u;',
    );
    const faultVfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [{ path: 'src/main.c', content: faultAfterScenario1, mtimeSeq: 1 }],
    });
    const faultBuild = await engine.buildVerify(faultVfs, '1-2');
    if (!faultBuild.ok) throw new Error(faultBuild.rawLog);

    const faultResult = runner.runStage(new SimulationSession(), faultBuild.elf, '1-2');
    expect(faultResult.passed).toBe(false);
    expect(faultResult.haltReason).toBe('hard_fault');
    expect(faultResult.failedScenarioId).toBe(2);
    expect(faultResult.scenarios[0]?.status).toBe('passed');
    expect(faultResult.scenarios[0]?.snapshot?.gpioDir).toBe(0x0000a5f7);
    expect(faultResult.scenarios[1]?.status).toBe('failed');
    expect(faultResult.scenarios[1]?.snapshot?.hardFault).not.toBeNull();
    expect(faultResult.scenarios[1]?.failureSummary).toContain('HardFault');
    expect(faultResult.scenarios[2]?.status).toBe('pending');

    const timeoutAfterScenario1 = GOLDEN_BITMASK_MAIN_C.replace(
      'if (on) { GPIO_OUT |= (1u << 1); } else { GPIO_OUT &= ~(1u << 1); }',
      'while (1) {}',
    );
    const timeoutVfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [{ path: 'src/main.c', content: timeoutAfterScenario1, mtimeSeq: 1 }],
    });
    const timeoutBuild = await engine.buildVerify(timeoutVfs, '1-2');
    if (!timeoutBuild.ok) throw new Error(timeoutBuild.rawLog);

    const timeoutResult = runner.runStage(new SimulationSession(), timeoutBuild.elf, '1-2', {
      maxCycles: 20_000,
    });
    expect(timeoutResult.passed).toBe(false);
    expect(timeoutResult.haltReason).toBe('timeout');
    expect(timeoutResult.failedScenarioId).toBe(2);
    expect(timeoutResult.scenarios[0]?.status).toBe('passed');
    expect(timeoutResult.scenarios[0]?.snapshot?.gpioDir).toBe(0x0000a5f7);
    expect(timeoutResult.scenarios[1]?.status).toBe('failed');
    expect(timeoutResult.scenarios[1]?.snapshot).toBeDefined();
    expect(timeoutResult.scenarios[1]?.failureSummary).toContain('타임아웃');
    expect(timeoutResult.scenarios[2]?.status).toBe('pending');
  });
});
