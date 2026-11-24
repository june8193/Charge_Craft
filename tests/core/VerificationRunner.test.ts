import { describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { SYSTEM_OVERLAY_FILES } from '../../src/core/starter/starterFiles';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { VerificationRunner } from '../../src/core/simulation/VerificationRunner';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';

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

describe('VerificationRunner (Stage 1-1 E2E)', () => {
  const toolchain = new NativeCompilerToolchain();
  const engine = new BuildEngine(toolchain);

  async function runVerificationForSource(mainC: string, maxCycles = 200_000) {
    const vfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [{ path: 'src/main.c', content: mainC, mtimeSeq: 1 }],
    });
    const buildResult = await engine.buildVerify(vfs, '1-1');
    if (!buildResult.ok) {
      throw new Error(`Verify build failed (${buildResult.failedStage}): ${buildResult.rawLog}`);
    }
    const session = new SimulationSession();
    const runner = new VerificationRunner();
    return runner.runStage(session, buildResult.elf, '1-1', { maxCycles });
  }

  it('passes all 1-1 scenarios for golden raw MMIO bit-masking firmware', async () => {
    const result = await runVerificationForSource(GOLDEN_BITMASK_MAIN_C);
    expect(result.passed).toBe(true);
    expect(result.haltReason).toBe('ebreak_pass');
    expect(result.failureDiagnostic).toBeNull();
    expect(result.scenarios.length).toBeGreaterThanOrEqual(8);
    expect(result.scenarios.every((s) => s.status === 'passed')).toBe(true);
  });

  it('passes all 1-1 scenarios for golden BSRR atomic set/reset firmware', async () => {
    const result = await runVerificationForSource(GOLDEN_BSRR_MAIN_C);
    expect(result.passed).toBe(true);
    expect(result.haltReason).toBe('ebreak_pass');
    expect(result.failureDiagnostic).toBeNull();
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

describe('VerificationRunner (Stage 1-2 E2E)', () => {
  const toolchain = new NativeCompilerToolchain();
  const engine = new BuildEngine(toolchain);

  async function run12Verification(mainC: string, maxCycles = 200_000) {
    const vfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [{ path: 'src/main.c', content: mainC, mtimeSeq: 1 }],
    });
    const buildResult = await engine.buildVerify(vfs, '1-2');
    if (!buildResult.ok) {
      throw new Error(`Verify 1-2 build failed (${buildResult.failedStage}): ${buildResult.rawLog}`);
    }
    const session = new SimulationSession();
    const runner = new VerificationRunner();
    return runner.runStage(session, buildResult.elf, '1-2', { maxCycles });
  }

  it('passes all 1-2 scenarios for golden gpio_read_aux firmware tracking Aux LOW/HIGH toggles', async () => {
    const result = await run12Verification(GOLDEN_1_2_MAIN_C);
    expect(result.stageId).toBe('1-2');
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

describe('VerificationRunner (Stage 1-3 E2E)', () => {
  async function run13Verification(mainC: string) {
    const { getSystemOverlayFilesForStage } = await import(
      '../../src/core/starter/starterFiles'
    );
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('1-3'),
      playerFiles: [{ path: 'src/main.c', content: mainC, mtimeSeq: 1 }],
    });
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const build = await engine.buildVerify(vfs, '1-3');
    expect(build.ok).toBe(true);
    if (!build.ok) {
      throw new Error(build.rawLog);
    }
    const runner = new VerificationRunner();
    return runner.runStage(new SimulationSession(), build.elf, '1-3');
  }

  it('passes all 1-3 scenarios for golden firmware using #include <mcu.h> and <ch1_contract.h>', async () => {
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

describe('VerificationRunner (Stage 1-4 E2E)', () => {
  async function run14Verification(mainC: string) {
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

  it('passes all 1-4 scenarios for golden ADC0 polling and integer mV scaling firmware', async () => {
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
