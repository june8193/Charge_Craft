import { describe, expect, it } from 'vitest';
import {
  applyStageStarterFiles,
  createDefaultBuildConfiguration,
  ensureStage4Makefile,
  type BuildConfiguration,
} from '../../src/core/build/BuildConfig';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { VerificationRunner } from '../../src/core/simulation/VerificationRunner';
import { getSystemOverlayFilesForStage } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs, type PlayerFileRecord } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import {
  GOLDEN_CH2_MAIN_C,
  GOLDEN_CP_ADC_C,
  GOLDEN_CP_ADC_H,
  GOLDEN_TIM0_C,
  GOLDEN_TIM0_H,
} from '../fixtures/ch2GoldenHal';
import { createCh3GoldenProject } from '../fixtures/ch3GoldenFirmware';
import { createCh4GoldenProject } from '../fixtures/ch4GoldenFirmware';
import { createCh5GoldenProject } from '../fixtures/ch5GoldenFirmware';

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

const GOLDEN_1_1_1_2_MAIN_C = `#include <stdint.h>
#include <stdbool.h>

#define GPIO_DIR (*(volatile uint32_t *)0x40001000u)
#define GPIO_OUT (*(volatile uint32_t *)0x40001004u)
#define GPIO_IN  (*(volatile uint32_t *)0x40001008u)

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

bool gpio_read_aux(void) {
  return (GPIO_IN & (1u << 8)) != 0u;
}

int main(void) {
  gpio_init_outputs();
  while (1) { gpio_set_status_led(true); }
  return 0;
}
`;

interface GoldenStageFixture {
  playerFiles: PlayerFileRecord[];
  buildConfig?: BuildConfiguration;
}

function buildMakefileStageFixture(
  stageId: string,
  baseFiles: readonly PlayerFileRecord[],
  registry: CurriculumRegistry,
  patchFiles: (files: PlayerFileRecord[]) => PlayerFileRecord[],
): GoldenStageFixture {
  const stage = registry.getStage(stageId)!;
  const baseConfig = createDefaultBuildConfiguration(baseFiles);
  const injected = applyStageStarterFiles(baseFiles, baseConfig, stage.starterFiles);
  const ensured = ensureStage4Makefile(injected.playerFiles, stageId, injected.buildConfig);
  return {
    playerFiles: patchFiles(ensured.playerFiles),
    buildConfig: injected.buildConfig,
  };
}

function buildGoldenFixtureForStage(
  stageId: string,
  registry: CurriculumRegistry,
): GoldenStageFixture {
  switch (stageId) {
    case '0-1':
      return {
        playerFiles: [
          {
            path: 'src/main.c',
            content: [
              '#include <stdbool.h>',
              '#include <stdint.h>',
              '#define GPIO_DIR (*(volatile uint32_t *)0x40001000u)',
              '#define GPIO_OUT (*(volatile uint32_t *)0x40001004u)',
              'void tutorial_turn_on_status_led(void) {',
              '  GPIO_DIR |= (1u << 1);',
              '  GPIO_OUT |= (1u << 1);',
              '}',
              'int main(void) {',
              '  tutorial_turn_on_status_led();',
              '  while (1) {}',
              '  return 0;',
              '}',
            ].join('\n'),
            mtimeSeq: 1,
          },
        ],
      };
    case '1-1':
      return {
        playerFiles: [
          {
            path: 'include/bit_utils.h',
            content: [
              '#ifndef BIT_UTILS_H',
              '#define BIT_UTILS_H',
              '#include <stdint.h>',
              '#include <stdbool.h>',
              'static inline void reg_set_bit(volatile uint32_t *reg, uint8_t bit) { *reg |= (1u << bit); }',
              'static inline void reg_clear_bit(volatile uint32_t *reg, uint8_t bit) { *reg &= ~(1u << bit); }',
              'static inline void reg_write_bit(volatile uint32_t *reg, uint8_t bit, bool value) {',
              '  if (value) { reg_set_bit(reg, bit); } else { reg_clear_bit(reg, bit); }',
              '}',
              'static inline bool reg_read_bit(const volatile uint32_t *reg, uint8_t bit) { return ((*reg >> bit) & 1u) != 0u; }',
              '#endif',
            ].join('\n'),
            mtimeSeq: 1,
          },
          {
            path: 'src/main.c',
            content: [
              '#include <stdbool.h>',
              '#include <stdint.h>',
              '#include "bit_utils.h"',
              '#define GPIO_DIR (*(volatile uint32_t *)0x40001000u)',
              '#define GPIO_OUT (*(volatile uint32_t *)0x40001004u)',
              'int main(void) {',
              '  reg_set_bit(&GPIO_DIR, 1u);',
              '  reg_set_bit(&GPIO_OUT, 1u);',
              '  while (1) {}',
              '  return 0;',
              '}',
            ].join('\n'),
            mtimeSeq: 2,
          },
        ],
      };
    case '1-2':
    case '1-3':
      return {
        playerFiles: [{ path: 'src/main.c', content: GOLDEN_1_1_1_2_MAIN_C, mtimeSeq: 1 }],
      };
    case '1-4':
    case '1-5':
    case 'ch1-cert':
      return {
        playerFiles: [{ path: 'src/main.c', content: GOLDEN_CH1_MAIN_C, mtimeSeq: 1 }],
      };
    case '2-1': {
      const files: PlayerFileRecord[] = [
        { path: 'src/main.c', content: GOLDEN_CH1_MAIN_C, mtimeSeq: 1 },
        {
          path: 'include/hal/board_defs.h',
          content:
            '#ifndef HAL_BOARD_DEFS_H\n#define HAL_BOARD_DEFS_H\n#include <stdint.h>\n#define PREP_CP_SCALE_MV 8u\n#define PREP_BAUD_DIV 104u\ntypedef struct { uint32_t baud_div; uint32_t cp_scale; } BoardPrepConfig;\n#endif\n',
          mtimeSeq: 2,
        },
        {
          path: 'include/hal/board_helper.h',
          content:
            '#ifndef HAL_BOARD_HELPER_H\n#define HAL_BOARD_HELPER_H\n#include "hal/board_defs.h"\n#endif\n',
          mtimeSeq: 3,
        },
        {
          path: 'src/prep_lab.c',
          content:
            '#include <stdint.h>\n#include "hal/board_defs.h"\n#include "hal/board_helper.h"\nuint32_t prep_lab_get_cp_scale(void) { return PREP_CP_SCALE_MV; }\nuint32_t prep_lab_get_baud_div(void) { BoardPrepConfig cfg = { PREP_BAUD_DIV, PREP_CP_SCALE_MV }; return cfg.baud_div; }\nuint32_t prep_lab_checksum(void) { return prep_lab_get_baud_div() + prep_lab_get_cp_scale(); }\n',
          mtimeSeq: 4,
        },
      ];
      return { playerFiles: files, buildConfig: createDefaultBuildConfiguration(files) };
    }
    case '2-2': {
      const files: PlayerFileRecord[] = [
        { path: 'src/main.c', content: GOLDEN_CH1_MAIN_C, mtimeSeq: 1 },
        {
          path: 'include/hal_status.h',
          content:
            '#ifndef HAL_STATUS_H\n#define HAL_STATUS_H\n#include <stdint.h>\nextern uint32_t g_hal_duplicate_flag;\nextern uint32_t g_hal_status_count;\nvoid hal_status_reset(void);\nvoid hal_status_step(void);\nuint32_t hal_status_get_count(void);\n#endif\n',
          mtimeSeq: 2,
        },
        {
          path: 'src/hal_status.c',
          content:
            '#include "hal_status.h"\nuint32_t g_hal_duplicate_flag = 1u;\nuint32_t g_hal_status_count = 0u;\nstatic uint32_t s_hal_internal_steps = 0u;\nstatic void hal_status_increment(void) { s_hal_internal_steps += 1u; g_hal_status_count += 1u; }\nvoid hal_status_reset(void) { s_hal_internal_steps = 0u; g_hal_status_count = 0u; }\nvoid hal_status_step(void) { hal_status_increment(); }\nuint32_t hal_status_get_count(void) { return s_hal_internal_steps; }\n',
          mtimeSeq: 3,
        },
        {
          path: 'src/hal_module_client.c',
          content:
            '#include "hal_status.h"\nuint32_t hal_client_probe(void) { return g_hal_duplicate_flag; }\n',
          mtimeSeq: 4,
        },
      ];
      return { playerFiles: files, buildConfig: createDefaultBuildConfiguration(files) };
    }
    case 'b1': {
      const files: PlayerFileRecord[] = [
        { path: 'src/main.c', content: GOLDEN_CH1_MAIN_C, mtimeSeq: 1 },
        {
          path: 'include/b1_volatile.h',
          content:
            '#ifndef B1_VOLATILE_H\n#define B1_VOLATILE_H\n#include <stdint.h>\nuint32_t b1_wait_sys_cycle_delta(uint32_t min_delta);\n#endif\n',
          mtimeSeq: 2,
        },
        {
          path: 'src/b1_volatile.c',
          content:
            '#include "b1_volatile.h"\nuint32_t b1_wait_sys_cycle_delta(uint32_t min_delta) {\n  volatile uint32_t *cycle_lo = (volatile uint32_t *)0x40000004u;\n  uint32_t start = *cycle_lo;\n  while ((*cycle_lo - start) < min_delta) {}\n  return *cycle_lo - start;\n}\n',
          mtimeSeq: 3,
        },
      ];
      return {
        playerFiles: files,
        buildConfig: { ...createDefaultBuildConfiguration(files), optLevel: '-O2' },
      };
    }
    case '2-3':
    case '2-4':
    case 'ch2-cert': {
      const files: PlayerFileRecord[] = [
        { path: 'include/tim0.h', content: GOLDEN_TIM0_H, mtimeSeq: 1 },
        { path: 'src/tim0.c', content: GOLDEN_TIM0_C, mtimeSeq: 2 },
        { path: 'include/cp_adc_sync.h', content: GOLDEN_CP_ADC_H, mtimeSeq: 3 },
        { path: 'src/cp_adc_sync.c', content: GOLDEN_CP_ADC_C, mtimeSeq: 4 },
        { path: 'src/main.c', content: GOLDEN_CH2_MAIN_C, mtimeSeq: 5 },
      ];
      return { playerFiles: files, buildConfig: createDefaultBuildConfiguration(files) };
    }
    case '3-1': {
      const mainC: PlayerFileRecord = {
        path: 'src/main.c',
        content: [
          '#include <mcu.h>',
          '#include "make_lab.h"',
          'int main(void) {',
          '  GPIO->DIR = (1u << 0) | (1u << 1) | (1u << 2);',
          '  GPIO->BSRR = (1u << 1);',
          '  TIM0->PSC = 9u;',
          '  TIM0->ARR = 1000u;',
          '  TIM0->CCR = make_lab_get_duty_permille();',
          '  TIM0->CR = (1u << 0) | (1u << 1);',
          '  while (1) {',
          '    ADC0->CR = 0u | (1u << 4);',
          '    while ((ADC0->SR & 1u) == 0u) {}',
          '    int32_t cp_mv = ((int32_t)(ADC0->DR & 0x0FFFu) - 2048) * 8;',
          '    if (cp_mv >= 5200 && cp_mv <= 6800) {',
          '      GPIO->BSRR = (1u << 0);',
          '    } else if (cp_mv >= -500) {',
          '      GPIO->BSRR = (1u << (16 + 0));',
          '    }',
          '  }',
          '  return 0;',
          '}',
        ].join('\n'),
        mtimeSeq: 1,
      };
      const header: PlayerFileRecord = {
        path: 'include/make_lab.h',
        content:
          '#ifndef MAKE_LAB_H\n#define MAKE_LAB_H\n#include <stdint.h>\n#define MAKE_LAB_PWM_DUTY_PERMILLE 500u\nuint16_t make_lab_get_duty_permille(void);\n#endif\n',
        mtimeSeq: 2,
      };
      return buildMakefileStageFixture('3-1', [mainC, header], registry, (files) =>
        files.map((f) =>
          f.path === 'Makefile'
            ? {
                ...f,
                content: `${f.content}\nbuild/src/make_lab.o: include/make_lab.h\n`,
                mtimeSeq: f.mtimeSeq + 1,
              }
            : f,
        ),
      );
    }
    case 'b2': {
      const mainC: PlayerFileRecord = {
        path: 'src/main.c',
        content: [
          '#include <mcu.h>',
          '#include "b2_sram_lab.h"',
          'int main(void) {',
          '  GPIO->DIR = (1u << 0) | (1u << 1) | (1u << 2);',
          '  GPIO->BSRR = (1u << 1);',
          '  TIM0->PSC = 9u;',
          '  TIM0->ARR = 1000u;',
          '  TIM0->CCR = 500u;',
          '  TIM0->CR = (1u << 0) | (1u << 1);',
          '  b2_record_sample(0u, 6000u);',
          '  while (1) {',
          '    (void)b2_get_sample(0u);',
          '  }',
          '  return 0;',
          '}',
        ].join('\n'),
        mtimeSeq: 1,
      };
      return buildMakefileStageFixture('b2', [mainC], registry, (files) =>
        files.map((f) =>
          f.path === 'include/b2_sram_lab.h'
            ? {
                ...f,
                content: f.content.replace('20480u', '256u'),
                mtimeSeq: f.mtimeSeq + 1,
              }
            : f,
        ),
      );
    }
    case '3-2':
    case '3-3':
    case 'ch3-cert':
      return createCh3GoldenProject();
    case '4-1':
    case '4-2':
    case '4-3':
    case 'ch4-cert':
      return createCh4GoldenProject();
    case 'b3': {
      const ch4 = createCh4GoldenProject();
      const b3Stage = registry.getStage('b3')!;
      const injected = applyStageStarterFiles(ch4.playerFiles, ch4.buildConfig, b3Stage.starterFiles);
      const goldenB3C = [
        '#include "b3_filter_lab.h"',
        'void b3_filter_init(B3FilterState *state, float init_current_a, float init_temp_c) {',
        '  state->current_a = init_current_a;',
        '  state->temp_c = init_temp_c;',
        '}',
        'void b3_filter_step(B3FilterState *state, uint16_t raw_current_adc, uint16_t raw_temp_adc) {',
        '  float meas_current = (float)raw_current_adc * 0.02f;',
        '  float meas_temp = ((float)raw_temp_adc - 500.0f) * 0.05f;',
        '  state->current_a = state->current_a * 0.85f + meas_current * 0.15f;',
        '  state->temp_c = state->temp_c * 0.85f + meas_temp * 0.15f;',
        '}',
      ].join('\n');
      const updated = injected.playerFiles.map((f) => {
        if (f.path === 'Makefile') {
          const content = f.content
            .replace(/-march=rv32im(?:f)?/, '-march=rv32imf -Wdouble-promotion')
            .replace(/^(OBJS\s*:=.*)$/m, '$1 build/src/b3_filter_lab.o');
          return { ...f, content, mtimeSeq: f.mtimeSeq + 1 };
        }
        if (f.path === 'src/b3_filter_lab.c') {
          return { ...f, content: goldenB3C, mtimeSeq: f.mtimeSeq + 1 };
        }
        return f;
      });
      return {
        playerFiles: ensureStage4Makefile(updated, 'b3', injected.buildConfig).playerFiles,
        buildConfig: injected.buildConfig,
      };
    }
    case '5-1':
    case 'ch5-cert':
      return createCh5GoldenProject();
    default:
      throw new Error(`No golden firmware fixture configured for stage: ${stageId}`);
  }
}

describe('All 22 Stages Deterministic Golden Firmware E2E Regression Suite', () => {
  it('registers all 22 playable stages (20 main + b1 + b2) and passes every single stage in one deterministic run', async () => {
    const registry = new CurriculumRegistry();
    const playableStages = registry.getPlayableStageIds();

    expect(playableStages).toHaveLength(25);
    expect(playableStages).toContain('0-1');
    expect(playableStages).toContain('1-1');
    expect(playableStages).toContain('b1');
    expect(playableStages).toContain('b2');
    expect(playableStages).toContain('b3');
    expect(playableStages).toContain('ch5-cert');

    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();

    for (const stageId of playableStages) {
      const fixture = buildGoldenFixtureForStage(stageId, registry);
      const vfs = new WorkspaceVfs({
        overlayFiles: getSystemOverlayFilesForStage(stageId),
        playerFiles: fixture.playerFiles,
      });

      const buildResult = await engine.buildVerify(
        vfs,
        stageId,
        undefined,
        fixture.buildConfig,
      );
      expect(
        buildResult.ok,
        `Stage ${stageId} build failed: ${buildResult.ok ? '' : buildResult.rawLog}`,
      ).toBe(true);
      if (!buildResult.ok) continue;

      const verifyResult = runner.runStage(new SimulationSession(), buildResult.elf, stageId);
      expect(
        verifyResult.passed,
        `Stage ${stageId} verification failed: ${JSON.stringify(verifyResult.failureDiagnostic)}`,
      ).toBe(true);
      expect(verifyResult.failureDiagnostic).toBeNull();
    }

    // Negative cases for B3: Soft-Float (-march=rv32im) & double-promotion (-march=rv32imf with 0.85)
    for (const march of ['rv32im', 'rv32imf'] as const) {
      const ch4 = createCh4GoldenProject();
      const b3Stage = registry.getStage('b3')!;
      const injected = applyStageStarterFiles(ch4.playerFiles, ch4.buildConfig, b3Stage.starterFiles);
      const badFiles = injected.playerFiles.map((f) =>
        f.path === 'Makefile'
          ? {
              ...f,
              content: f.content
                .replace(/-march=rv32im(?:f)?/, `-march=${march}`)
                .replace(/^(OBJS\s*:=.*)$/m, '$1 build/src/b3_filter_lab.o'),
              mtimeSeq: f.mtimeSeq + 1,
            }
          : f,
      );
      const badVfs = new WorkspaceVfs({
        overlayFiles: getSystemOverlayFilesForStage('b3'),
        playerFiles: ensureStage4Makefile(badFiles, 'b3', injected.buildConfig).playerFiles,
      });
      const badBuild = await engine.buildVerify(badVfs, 'b3');
      expect(badBuild.ok).toBe(true);
      if (badBuild.ok) {
        const badVerify = runner.runStage(new SimulationSession(), badBuild.elf, 'b3');
        expect(badVerify.passed).toBe(false);
        expect(badVerify.failedScenarioId).toBe(2);
      }
    }
  }, 120_000);
});
