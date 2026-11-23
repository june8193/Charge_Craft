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
