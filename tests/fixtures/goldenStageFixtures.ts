import {
  applyStageStarterFiles,
  createDefaultBuildConfiguration,
  ensureStage4Makefile,
  type BuildConfiguration,
} from '../../src/core/build/BuildConfig';
import type { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import type { PlayerFileRecord } from '../../src/core/vfs/WorkspaceVfs';
import {
  GOLDEN_CH2_MAIN_C,
  GOLDEN_CP_ADC_C,
  GOLDEN_CP_ADC_H,
  GOLDEN_TIM0_C,
  GOLDEN_TIM0_H,
} from './ch2GoldenHal';
import { createCh3GoldenProject } from './ch3GoldenFirmware';
import {
  createCh4Can0GoldenProject,
  createCh4DbcGoldenProject,
  createCh4E2eGoldenProject,
  createCh4GoldenProject,
} from './ch4GoldenFirmware';
import { createCh5GoldenProject } from './ch5GoldenFirmware';
import { createCh6GoldenProject } from './ch6GoldenFirmware';
import {
  createB5GoldenProject,
  createCh7GoldenProject,
  createCh7V2gGoldenProject,
} from './ch7GoldenFirmware';
import {
  createCh8CableCheckGoldenProject,
  createCh8PreChargeGoldenProject,
  createCh8ShutdownGoldenProject,
} from './ch8GoldenFirmware';

export interface GoldenStageFixture {
  playerFiles: PlayerFileRecord[];
  buildConfig?: BuildConfiguration;
}

function createCh1HalMainC(tailSource: string): string {
  return `#include <stdbool.h>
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

${tailSource}`;
}

const GOLDEN_CH1_MAIN_C = createCh1HalMainC(`uint16_t adc0_read_raw(uint8_t ch) {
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
`);

const GOLDEN_1_4_MAIN_C = createCh1HalMainC(`uint16_t adc0_read_raw(uint8_t ch) {
  (void)ch;
  return 0u;
}

int32_t adc0_read_cp_mv(void) {
  return 0;
}

int32_t adc0_read_pp_mv(void) {
  return 0;
}

bool post_run(void) {
  return false;
}

int main(void) {
  gpio_init_outputs();
  while (1) { gpio_set_status_led(true); }
  return 0;
}
`);

function createCh1GpioMainC(auxReturnExpr: string): string {
  return `#include <stdint.h>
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
  return ${auxReturnExpr};
}

int main(void) {
  gpio_init_outputs();
  while (1) { gpio_set_status_led(true); }
  return 0;
}
`;
}

const GOLDEN_1_2_MAIN_C = createCh1GpioMainC('false');
const GOLDEN_1_3_MAIN_C = createCh1GpioMainC('(GPIO_IN & (1u << 8)) != 0u');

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

/**
 * Builds the cumulative golden firmware fixture for any of the 25 playable stages.
 * Test-only helper shared across golden regression tests and stage-entry seed builders.
 */
export function buildGoldenFixtureForStage(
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
      return {
        playerFiles: [{ path: 'src/main.c', content: GOLDEN_1_2_MAIN_C, mtimeSeq: 1 }],
      };
    case '1-3':
      return {
        playerFiles: [{ path: 'src/main.c', content: GOLDEN_1_3_MAIN_C, mtimeSeq: 1 }],
      };
    case '1-4':
      return {
        playerFiles: [{ path: 'src/main.c', content: GOLDEN_1_4_MAIN_C, mtimeSeq: 1 }],
      };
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
    case '2-3': {
      const files: PlayerFileRecord[] = [
        { path: 'include/tim0.h', content: GOLDEN_TIM0_H, mtimeSeq: 1 },
        { path: 'src/tim0.c', content: GOLDEN_TIM0_C, mtimeSeq: 2 },
        {
          path: 'src/main.c',
          content: '#include <ch2_contract.h>\nint main(void) {\n  tim0_init_pwm_1khz(500u);\n  while (1) {}\n  return 0;\n}\n',
          mtimeSeq: 3,
        },
      ];
      return { playerFiles: files, buildConfig: createDefaultBuildConfiguration(files) };
    }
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
      return createCh3GoldenProject({ requireLock: 0 });
    case '3-3':
    case 'ch3-cert':
      return createCh3GoldenProject();
    case '4-1':
      return createCh4Can0GoldenProject();
    case '4-2':
      return createCh4DbcGoldenProject();
    case 'b4': {
      const ch4Dbc = createCh4DbcGoldenProject();
      const b4Stage = registry.getStage('b4')!;
      const injected = applyStageStarterFiles(
        ch4Dbc.playerFiles,
        ch4Dbc.buildConfig,
        b4Stage.starterFiles,
      );
      const goldenB4C = `#include "b4_packed_lab.h"

void b4_extract_unaligned(const uint8_t *rx_buf_at_offset1, B4DecodedFrame *out) {
  out->charge_mode = rx_buf_at_offset1[8] & 0x03u;
  out->evse_max_v_01v = (uint16_t)(((uint16_t)rx_buf_at_offset1[4] << 8) | (uint16_t)rx_buf_at_offset1[5]);
  out->evse_max_i_01a = (uint16_t)((uint16_t)rx_buf_at_offset1[6] | ((uint16_t)rx_buf_at_offset1[7] << 8));
}
`;
      const updated = injected.playerFiles.map((f) => {
        if (f.path === 'src/b4_packed_lab.c') {
          return { ...f, content: goldenB4C, mtimeSeq: f.mtimeSeq + 1 };
        }
        if (f.path === 'src/main.c') {
          return {
            ...f,
            content: `#include "b4_packed_lab.h"\n${f.content.replace(
              'dbc_decode_bms_status(rx_bytes, &bms);',
              `dbc_decode_bms_status(rx_bytes, &bms);
      {
        B4DecodedFrame b4_check;
        b4_extract_unaligned(&rx_bytes[3], &b4_check);
        bms.target_voltage_01v = b4_check.evse_max_v_01v;
        bms.max_charge_current_01a = b4_check.evse_max_i_01a;
      }`,
            )}`,
            mtimeSeq: f.mtimeSeq + 1,
          };
        }
        if (f.path === 'Makefile') {
          return {
            ...f,
            content: f.content.replace(/^(OBJS\s*:=.*)$/m, '$1 build/src/b4_packed_lab.o'),
            mtimeSeq: f.mtimeSeq + 1,
          };
        }
        return f;
      });
      return {
        ...ensureStage4Makefile(updated, 'b4', injected.buildConfig),
      };
    }
    case '4-3':
    case 'ch4-cert':
      return createCh4E2eGoldenProject();
    case 'b3': {
      const ch4 = createCh4GoldenProject({
        enableExtiRcd: 1,
        checkRelayWeld: 1,
        checkOvercurrent: 1,
        checkOvertemp: 1,
        enableWdt: 0,
        checkWdtReset: 0,
        latchPermanentFault: 1,
      });
      const b3Stage = registry.getStage('b3')!;
      const injected = applyStageStarterFiles(ch4.playerFiles, ch4.buildConfig!, b3Stage.starterFiles);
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
      return createCh5GoldenProject({
        enableWdt: 0,
        checkWdtReset: 0,
        recoverTier1OnStateA: 0,
        latchPermanentFault: 0,
        dynamicCurrentMin: 0,
        cleanStopUnlock: 0,
      });
    case '5-2':
      return createCh5GoldenProject({
        dynamicCurrentMin: 0,
        cleanStopUnlock: 0,
      });
    case '5-3':
    case 'ch5-cert':
      return createCh5GoldenProject();
    case '6-1':
      return createCh6GoldenProject();
    case '6-2':
      return createCh6GoldenProject({ mmeCodec: true });
    case '6-3':
    case 'ch6-cert':
      return createCh6GoldenProject({ slacInitiator: true });
    case '7-1':
      return createCh7GoldenProject();
    case 'b5':
      return createB5GoldenProject();
    case '7-2':
    case 'ch7-cert':
      return createCh7V2gGoldenProject();
    case '8-1':
      return createCh8CableCheckGoldenProject();
    case '8-2':
      return createCh8PreChargeGoldenProject();
    case '8-3':
    case 'ch8-cert':
      return createCh8ShutdownGoldenProject();
    default:
      throw new Error(`No golden firmware fixture configured for stage: ${stageId}`);
  }
}
