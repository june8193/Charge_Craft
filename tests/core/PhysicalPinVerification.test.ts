import { describe, expect, it } from 'vitest';
import {
  createDefaultBuildConfiguration,
  createDefaultMakefile,
} from '../../src/core/build/BuildConfig';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import {
  VerificationRunner,
  type PhysicalPinScenario,
} from '../../src/core/simulation/VerificationRunner';
import { getSystemOverlayFilesForStage } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';

const CUSTOM_EVSE_HEADER = `#ifndef CUSTOM_EVSE_H
#define CUSTOM_EVSE_H
#include <stdint.h>
void my_custom_evse_step(void);
void my_custom_evse_init(void);
#endif
`;

const CUSTOM_EVSE_C = `#include "custom_evse.h"
#include <mcu.h>

static uint8_t glitch_count = 0;

void my_custom_evse_init(void) {
  GPIO->DIR = (1u << 0) | (1u << 1) | (1u << 2);
  GPIO->BSRR = (1u << 1); // STATUS_LED ON
  TIM0->PSC = 9u;
  TIM0->ARR = 1000u;
  TIM0->CCR = 500u;
  TIM0->CR = (1u << 0) | (1u << 1); // EN | PWM_EN
}

static int32_t read_cp_mv_sync(void) {
  ADC0->CR = 0u | (1u << 4); // CH_CP | START
  while ((ADC0->SR & 1u) == 0u) {}
  return ((int32_t)(ADC0->DR & 0x0FFFu) - 2048) * 8;
}

static int32_t read_pp_mv_sync(void) {
  ADC0->CR = 1u | (1u << 4); // CH_PP | START
  while ((ADC0->SR & 1u) == 0u) {}
  return (int32_t)(ADC0->DR & 0x0FFFu);
}

void my_custom_evse_step(void) {
  int32_t cp_mv = read_cp_mv_sync();
  int32_t pp_mv = read_pp_mv_sync();

  // Valid PP: 13A(1980), 20A(1320), 32A(726), 63A(396)
  uint8_t pp_valid = (pp_mv >= 340 && pp_mv <= 450) ||
                     (pp_mv >= 660 && pp_mv <= 790) ||
                     (pp_mv >= 1220 && pp_mv <= 1420) ||
                     (pp_mv >= 1860 && pp_mv <= 2100);

  // Limit duty by PP: 13A -> 216 (21.6%), 20A+ -> 500 (50%)
  if (pp_mv >= 1860 && pp_mv <= 2100) {
    TIM0->CCR = 216u;
  } else {
    TIM0->CCR = 500u;
  }

  // Ignore -12V PWM low half-cycle in this simple test firmware
  if (cp_mv < -8000) {
    return;
  }

  // Non-standard +3V or State E (0V) -> require 3 consecutive samples to debounce glitch
  if ((cp_mv >= 2500 && cp_mv <= 3500) || (cp_mv >= -500 && cp_mv <= 500)) {
    if (glitch_count < 3u) {
      glitch_count++;
      return;
    }
    GPIO->BSRR = (1u << (16 + 0)) | (1u << 2); // COIL OFF, FAULT_LED ON
    return;
  }

  glitch_count = 0;

  // State C (+6V: 5200..6800 mV) with valid PP -> COIL ON, FAULT OFF
  if (pp_valid && cp_mv >= 5200 && cp_mv <= 6800) {
    GPIO->BSRR = (1u << 0) | (1u << (16 + 2));
  } else {
    GPIO->BSRR = (1u << (16 + 0)) | (1u << (16 + 2));
  }
}
`;

const CUSTOM_MAIN_C = `#include "custom_evse.h"

int main(void) {
  my_custom_evse_init();
  while (1) {
    my_custom_evse_step();
  }
  return 0;
}
`;

function createCustomCh3Vfs(mainC = CUSTOM_MAIN_C, evseC = CUSTOM_EVSE_C): WorkspaceVfs {
  const makefile = createDefaultMakefile(
    createDefaultBuildConfiguration([
      { path: 'src/main.c' },
      { path: 'src/custom_evse.c' },
    ]),
  );
  return new WorkspaceVfs({
    overlayFiles: getSystemOverlayFilesForStage('3-2'),
    playerFiles: [
      { path: 'Makefile', content: makefile, mtimeSeq: 1 },
      { path: 'include/custom_evse.h', content: CUSTOM_EVSE_HEADER, mtimeSeq: 1 },
      { path: 'src/custom_evse.c', content: evseC, mtimeSeq: 1 },
      { path: 'src/main.c', content: mainC, mtimeSeq: 1 },
    ],
  });
}

describe('Ch 3+ Physical Pin Seam VerificationRunner', () => {
  it('builds normal _start -> main ELF via BuildEngine.buildVerify for Ch 3+ without crt0_verify and passes physical pin timeline', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const vfs = createCustomCh3Vfs();

    const buildRes = await engine.buildVerify(vfs, '3-2');
    expect(buildRes.ok).toBe(true);
    if (!buildRes.ok) return;

    // Must be normal _start -> main ELF (no __verify_main symbol)
    const symbolNames = buildRes.elf.symbols.map((s) => s.name);
    expect(symbolNames).toContain('_start');
    expect(symbolNames).toContain('main');
    expect(symbolNames).not.toContain('__verify_main');

    const scenarios: PhysicalPinScenario[] = [
      {
        id: 1,
        name: '1 kHz CP PWM 및 State C (32A PP) 충전 허가',
        summary: '1 kHz PWM과 State C (+6V) + 32A PP 조건에서 CONTACTOR_COIL ON',
        manualSectionId: 'mcu-tim0',
        steps: [
          {
            inputs: { evState: 'C', ppState: '32A' },
            runCycles: 20_000,
            observeWindowCycles: 5_000,
            observe: {
              contactorCoilOn: true,
              faultLedOn: false,
              tim0: {
                pwmEnabled: true,
                frequencyHz: { target: 1000, toleranceHz: 20 },
                dutyPercent: { target: 50, tolerancePercent: 2 },
              },
            },
          },
        ],
      },
      {
        id: 2,
        name: 'PP 13A 케이블 전류 제한 (듀티 ~21.6%) 및 비규격 +3V 차단',
        summary: '13A PP 케이블에서 듀티가 21.6%로 제한되고 +3V 비규격에서 코일 차단',
        manualSectionId: 'iec-cp-pp',
        steps: [
          {
            inputs: { evState: 'C', ppState: '13A' },
            runCycles: 20_000,
            observe: {
              contactorCoilOn: true,
              tim0: {
                pwmEnabled: true,
                dutyPercent: { target: 21.6, tolerancePercent: 1 },
              },
            },
          },
          {
            inputs: { evState: 'invalid_3v', ppState: '13A' },
            runCycles: 20_000,
            observe: {
              contactorCoilOn: false,
              faultLedOn: true,
            },
          },
        ],
      },
    ];

    const runner = new VerificationRunner();
    const result = runner.runStage(new SimulationSession(), buildRes.elf, '3-2', {
      physicalScenarios: scenarios,
    });

    expect(result.passed).toBe(true);
    expect(result.haltReason).toBe('ebreak_pass');
    expect(result.failedScenarioId).toBeNull();
    expect(result.scenarios.every((s) => s.status === 'passed')).toBe(true);
  });

  it('halts with failed scenario id, diagnostic, and snapshot when physical pin observation fails', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    // Broken firmware: never turns on CONTACTOR_COIL
    const brokenMain = `#include <mcu.h>
int main(void) {
  GPIO->DIR = 0x7u;
  TIM0->PSC = 9u;
  TIM0->ARR = 1000u;
  TIM0->CCR = 500u;
  TIM0->CR = (1u << 0) | (1u << 1);
  while (1) {}
  return 0;
}
`;
    const vfs = createCustomCh3Vfs(brokenMain);
    const buildRes = await engine.buildVerify(vfs, '3-2');
    expect(buildRes.ok).toBe(true);
    if (!buildRes.ok) return;

    const runner = new VerificationRunner();
    const result = runner.runStage(new SimulationSession(), buildRes.elf, '3-2');

    expect(result.passed).toBe(false);
    expect(result.haltReason).toBe('ebreak_fail');
    expect(result.failedScenarioId).toBe(1);
    expect(result.failureDiagnostic).not.toBeNull();
    expect(result.snapshot.cycleCount).toBeGreaterThan(0);
  });

  it('captures per-scenario SimulationSnapshot on pass and preserves passed snapshots with failureSummary on scenario 2 failure', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const scenarios: PhysicalPinScenario[] = [
      {
        id: 1,
        name: 'State C 충전 허가',
        summary: 'State C에서 CONTACTOR_COIL ON',
        manualSectionId: 'mcu-tim0',
        steps: [
          {
            inputs: { evState: 'C', ppState: '32A' },
            runCycles: 20_000,
            observe: { contactorCoilOn: true, faultLedOn: false },
          },
        ],
      },
      {
        id: 2,
        name: '비규격 +3V 차단',
        summary: '+3V 비규격에서 CONTACTOR_COIL OFF 및 FAULT_LED ON',
        manualSectionId: 'iec-cp-pp',
        steps: [
          {
            inputs: { evState: 'invalid_3v', ppState: '13A' },
            runCycles: 20_000,
            observe: { contactorCoilOn: false, faultLedOn: true },
          },
        ],
      },
    ];

    const passBuild = await engine.buildVerify(createCustomCh3Vfs(), '3-2');
    if (!passBuild.ok) throw new Error(passBuild.rawLog);

    const runner = new VerificationRunner();
    const passResult = runner.runStage(new SimulationSession(), passBuild.elf, '3-2', {
      physicalScenarios: scenarios,
    });
    expect(passResult.passed).toBe(true);
    expect(passResult.scenarios[0]?.snapshot?.contactorCoilOn).toBe(true);
    expect(passResult.scenarios[1]?.snapshot?.faultLedOn).toBe(true);
    expect(passResult.scenarios[1]!.snapshot!.cycleCount).toBeGreaterThan(
      passResult.scenarios[0]!.snapshot!.cycleCount,
    );

    const brokenScenario2Evse = CUSTOM_EVSE_C.replace(
      'GPIO->BSRR = (1u << (16 + 0)) | (1u << 2); // COIL OFF, FAULT_LED ON',
      'GPIO->BSRR = (1u << (16 + 0)); // missing FAULT_LED ON',
    );
    const failBuild = await engine.buildVerify(
      createCustomCh3Vfs(CUSTOM_MAIN_C, brokenScenario2Evse),
      '3-2',
    );
    if (!failBuild.ok) throw new Error(failBuild.rawLog);

    const failResult = runner.runStage(new SimulationSession(), failBuild.elf, '3-2', {
      physicalScenarios: scenarios,
    });
    expect(failResult.passed).toBe(false);
    expect(failResult.failedScenarioId).toBe(2);
    expect(failResult.scenarios[0]?.status).toBe('passed');
    expect(failResult.scenarios[0]?.snapshot?.contactorCoilOn).toBe(true);
    expect(failResult.scenarios[1]?.status).toBe('failed');
    expect(failResult.scenarios[1]?.snapshot).toBeDefined();
    expect(failResult.scenarios[1]?.failureSummary).toContain('FAULT_LED');
  });
});
