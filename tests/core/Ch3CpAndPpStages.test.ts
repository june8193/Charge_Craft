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
import { createCh3GoldenProject } from '../fixtures/ch3GoldenFirmware';

function createPpVfs(requireLock: number, ignoreStall = 0): WorkspaceVfs {
  const ppH = `#ifndef PP_LOCK_H
#define PP_LOCK_H
#include <stdint.h>
void pp_lock_init(uint8_t require_lock, uint8_t ignore_stall);
void pp_lock_tick(void);
#endif
`;
  const ppC = `#include "pp_lock.h"
#include <mcu.h>

static uint8_t g_require_lock = 1u;
static uint8_t g_ignore_stall = 0u;
static uint8_t g_lock_active = 0u;
static uint32_t g_lock_start = 0u;

static uint32_t read_pp_mv(void) {
  ADC0->CR = 1u | (1u << 4);
  while ((ADC0->SR & 1u) == 0u) {}
  return (uint32_t)(ADC0->DR & 0x0FFFu);
}

void pp_lock_init(uint8_t require_lock, uint8_t ignore_stall) {
  g_require_lock = require_lock;
  g_ignore_stall = ignore_stall;
  g_lock_active = 0u;
  g_lock_start = 0u;
  GPIO->DIR = (1u << 0) | (1u << 1) | (1u << 2) | (1u << 3);
  GPIO->BSRR = (1u << 1);
}

void pp_lock_tick(void) {
  uint32_t pp_mv = read_pp_mv();
  uint8_t pp_valid = 0u;
  uint8_t pp_invalid = 0u;

  if ((pp_mv >= 320u && pp_mv <= 470u) ||
      (pp_mv >= 640u && pp_mv <= 820u) ||
      (pp_mv >= 1200u && pp_mv <= 1440u) ||
      (pp_mv >= 1860u && pp_mv <= 2100u)) {
    pp_valid = 1u;
  } else if (pp_mv < 2800u) {
    pp_invalid = 1u;
  }

  if (pp_invalid != 0u) {
    GPIO->BSRR = (1u << (16 + 0)) | (1u << (16 + 3)) | (1u << 2);
    g_lock_active = 0u;
    return;
  }

  if (pp_valid == 0u) {
    GPIO->BSRR = (1u << (16 + 0)) | (1u << (16 + 3)) | (1u << (16 + 2));
    g_lock_active = 0u;
    return;
  }

  if (g_require_lock != 0u) {
    GPIO->BSRR = (1u << 3);
    if (g_lock_active == 0u) {
      g_lock_active = 1u;
      g_lock_start = SYS->CYCLE_LO;
    }
    if ((GPIO->IN & (1u << 8)) != 0u) {
      GPIO->BSRR = (1u << 0) | (1u << (16 + 2));
    } else if (g_ignore_stall == 0u && (SYS->CYCLE_LO - g_lock_start) >= 400000u) {
      GPIO->BSRR = (1u << (16 + 0)) | (1u << 2);
    } else {
      GPIO->BSRR = (1u << (16 + 0)) | (1u << (16 + 2));
    }
  } else {
    GPIO->BSRR = (1u << 0) | (1u << (16 + 2));
  }
}
`;
  const mainC = `#include "pp_lock.h"
int main(void) {
  pp_lock_init(${requireLock}u, ${ignoreStall}u);
  while (1) {
    pp_lock_tick();
  }
  return 0;
}
`;
  const makefile = createDefaultMakefile(
    createDefaultBuildConfiguration([
      { path: 'src/main.c' },
      { path: 'src/pp_lock.c' },
    ]),
  );
  return new WorkspaceVfs({
    overlayFiles: getSystemOverlayFilesForStage('3-3'),
    playerFiles: [
      { path: 'Makefile', content: makefile, mtimeSeq: 1 },
      { path: 'include/pp_lock.h', content: ppH, mtimeSeq: 1 },
      { path: 'src/pp_lock.c', content: ppC, mtimeSeq: 1 },
      { path: 'src/main.c', content: mainC, mtimeSeq: 1 },
    ],
  });
}

function createCpVfs(enableDebounce: number, checkDiode: number): WorkspaceVfs {
  const { playerFiles } = createCh3GoldenProject({
    enableDebounce,
    checkDiode,
    requireLock: 0,
  });
  return new WorkspaceVfs({
    overlayFiles: getSystemOverlayFilesForStage('3-2'),
    playerFiles,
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

describe('Ch 3 Stages 3-2 (EVCC CP Duty & S2) & 3-3 (PP/PD & Inlet Lock) Curriculum & Manual', () => {
  it('provides 3-2 and 3-3 stage definitions, 3-tier hints, and unlocked EVCC CP/PP manual sections', () => {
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
    expect(cpSection?.paragraphs.join(' ')).toContain('S2_SWITCH');
    expect(cpSection?.paragraphs.join(' ')).toContain('IC_PERIOD');

    const ppSection = registry.getManualSection('iec-pp-table', '3-3');
    expect(ppSection?.unlocked).toBe(true);
    expect(ppSection?.paragraphs.join(' ')).toContain('1500');
    expect(ppSection?.paragraphs.join(' ')).toContain('680');
    expect(ppSection?.paragraphs.join(' ')).toContain('220');
    expect(ppSection?.paragraphs.join(' ')).toContain('100');
    expect(ppSection?.paragraphs.join(' ')).toContain('INLET_LOCK_CMD');

    // Alias 'iec-cp-pp' should also resolve cleanly
    expect(registry.resolveManualSection('iec-cp-pp', '3-2')?.id).toBe('iec-cp-states');
  });

  it('3-2 passes golden EVCC CP Input Capture firmware and rejects non-debounced glitch & unmonitored D1 diode short', async () => {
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
    expect(noDebounceRes.failedScenarioId).toBe(3);

    // Wrong firmware 2: ignores D1 diode -12V negative peak
    const noDiodeRes = await buildAndVerifyStage(createCpVfs(1, 0), '3-2');
    expect(noDiodeRes.passed).toBe(false);
    expect(noDiodeRes.failedScenarioId).toBe(4);
  });

  it('3-2 increments scenarioRev to 3', () => {
    const registry = new CurriculumRegistry();
    expect(registry.getScenarioRev('3-2')).toBeGreaterThanOrEqual(3);
  });

  it('3-3 passes golden EVCC PP/PD + Inlet Lock firmware and rejects missing lock or stall timeout ignore', async () => {
    // Golden 3-3 firmware: PP detection, INLET_LOCK_CMD -> FB, Stall timeout
    const goldenRes = await buildAndVerifyStage(createPpVfs(1, 0), '3-3');
    expect(goldenRes.failureDiagnostic).toBeNull();
    expect(goldenRes.passed).toBe(true);
    expect(goldenRes.haltReason).toBe('ebreak_pass');
    expect(goldenRes.scenarios.length).toBeGreaterThanOrEqual(3);
    expect(goldenRes.scenarios.every((s) => s.status === 'passed')).toBe(true);

    // Wrong firmware 1: ignores INLET_LOCK_CMD (never locks inlet)
    const noLockRes = await buildAndVerifyStage(createPpVfs(0, 0), '3-3');
    expect(noLockRes.passed).toBe(false);
    expect(noLockRes.failedScenarioId).toBe(1);

    // Wrong firmware 2: ignores lock stall timeout
    const ignoreStallRes = await buildAndVerifyStage(createPpVfs(1, 1), '3-3');
    expect(ignoreStallRes.passed).toBe(false);
    expect(ignoreStallRes.failedScenarioId).toBe(3);
  });
});
