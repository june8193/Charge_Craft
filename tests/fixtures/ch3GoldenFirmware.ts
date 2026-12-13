import {
  createDefaultBuildConfiguration,
  createDefaultMakefile,
  type BuildConfiguration,
} from '../../src/core/build/BuildConfig';
import type { PlayerFileRecord } from '../../src/core/vfs/WorkspaceVfs';

export const GOLDEN_CH3_PILOT_H = `#ifndef EVCC_INLET_H
#define EVCC_INLET_H
#include <stdint.h>
void evcc_inlet_init(uint8_t enable_debounce, uint8_t check_diode, uint8_t require_lock);
void evcc_inlet_step(void);
#endif
`;

export const GOLDEN_CH3_PILOT_C = `#include "evcc_inlet.h"
#include <mcu.h>

static uint8_t g_debounce = 1u;
static uint8_t g_check_diode = 1u;
static uint8_t g_require_lock = 1u;
static uint8_t g_fault_debounced = 0u;
static uint8_t g_in_fault_window = 0u;
static uint32_t g_fault_start_cycle = 0u;
static uint8_t g_lock_cmd_active = 0u;
static uint32_t g_lock_start_cycle = 0u;
static uint8_t g_lock_stalled = 0u;
static uint32_t g_last_duty_permille = 0u;

static int32_t read_cp_mv(void) {
  ADC0->CR = 0u | (1u << 4);
  while ((ADC0->SR & 1u) == 0u) {}
  return ((int32_t)(ADC0->DR & 0x0FFFu) - 2048) * 8;
}

static uint32_t read_pp_mv(void) {
  ADC0->CR = 1u | (1u << 4);
  while ((ADC0->SR & 1u) == 0u) {}
  return (uint32_t)(ADC0->DR & 0x0FFFu);
}

void evcc_inlet_init(uint8_t enable_debounce, uint8_t check_diode, uint8_t require_lock) {
  g_debounce = enable_debounce;
  g_check_diode = check_diode;
  g_require_lock = require_lock;
  g_fault_debounced = 0u;
  g_in_fault_window = 0u;
  g_lock_cmd_active = 0u;
  g_lock_start_cycle = 0u;
  g_lock_stalled = 0u;
  g_last_duty_permille = 0u;

  /* Pin 0: S2_SWITCH, Pin 1: STATUS_LED, Pin 2: FAULT_LED, Pin 3: INLET_LOCK_CMD */
  GPIO->DIR = (1u << 0) | (1u << 1) | (1u << 2) | (1u << 3);
  GPIO->BSRR = (1u << 1); /* STATUS_LED ON */

  /* TIM0 Input Capture mode (EN=1, PWM_EN=0) */
  TIM0->CR = 1u;
}

void evcc_inlet_step(void) {
  uint32_t pp_mv = read_pp_mv();
  uint8_t pp_valid = 0u;
  uint8_t pp_open = 0u;
  uint8_t pp_invalid = 0u;

  if ((pp_mv >= 320u && pp_mv <= 470u) ||
      (pp_mv >= 640u && pp_mv <= 820u) ||
      (pp_mv >= 1200u && pp_mv <= 1440u) ||
      (pp_mv >= 1860u && pp_mv <= 2100u)) {
    pp_valid = 1u;
  } else if (pp_mv >= 2800u) {
    pp_open = 1u;
  } else {
    pp_invalid = 1u;
  }

  uint8_t locked = 1u;
  if (g_require_lock != 0u) {
    if (pp_valid != 0u) {
      GPIO->BSRR = (1u << 3); /* INLET_LOCK_CMD ON */
      if (g_lock_cmd_active == 0u) {
        g_lock_cmd_active = 1u;
        g_lock_start_cycle = SYS->CYCLE_LO;
        g_lock_stalled = 0u;
      }
      locked = ((GPIO->IN & (1u << 8)) != 0u) ? 1u : 0u;
      if (locked != 0u) {
        g_lock_stalled = 0u;
      } else if ((SYS->CYCLE_LO - g_lock_start_cycle) >= 400000u) {
        g_lock_stalled = 1u;
      }
    } else {
      GPIO->BSRR = (1u << (16 + 3)); /* INLET_LOCK_CMD OFF */
      g_lock_cmd_active = 0u;
      g_lock_stalled = 0u;
      locked = 0u;
    }
  }

  /* Sample CP over ~1.05 ms (10,500 cycles) to capture positive & negative peaks */
  uint32_t sample_start = SYS->CYCLE_LO;
  int32_t pos_mv = -30000;
  int32_t neg_mv = 30000;
  uint8_t instant_glitch = 0u;
  while ((SYS->CYCLE_LO - sample_start) < 10500u) {
    int32_t v = read_cp_mv();
    if (v > pos_mv) {
      pos_mv = v;
    }
    if (v < neg_mv) {
      neg_mv = v;
    }
    if (g_debounce == 0u && v > -8000 && v < 5200) {
      instant_glitch = 1u;
    }
  }

  if ((TIM0->IC_SR & 1u) != 0u) {
    uint32_t period = TIM0->IC_PERIOD;
    uint32_t high = TIM0->IC_HIGH;
    TIM0->IC_SR = 1u; /* W1C */
    g_last_duty_permille = (period > 0u) ? ((high * 1000u) / period) : 0u;
  }

  uint8_t has_pwm = ((pos_mv - neg_mv) >= 2000) ? 1u : 0u;
  if (has_pwm == 0u) {
    g_last_duty_permille = 0u;
  }

  uint8_t is_state_a = (pos_mv >= 11200 && pos_mv <= 12800 && neg_mv >= 11200) ? 1u : 0u;
  uint8_t is_cp_high_ok = (pos_mv >= 5200 && pos_mv <= 9800) ? 1u : 0u;
  uint8_t diode_bad = (g_check_diode != 0u && is_cp_high_ok != 0u && neg_mv >= -8000) ? 1u : 0u;
  uint8_t raw_cp_fault = ((is_state_a == 0u && is_cp_high_ok == 0u) || diode_bad != 0u || instant_glitch != 0u) ? 1u : 0u;

  if (raw_cp_fault != 0u) {
    if (g_debounce == 0u) {
      g_fault_debounced = 1u;
    } else {
      uint32_t now = SYS->CYCLE_LO;
      if (g_in_fault_window == 0u) {
        g_in_fault_window = 1u;
        g_fault_start_cycle = now;
        return;
      } else if ((now - g_fault_start_cycle) >= 30000u) {
        g_fault_debounced = 1u;
      } else {
        return;
      }
    }
  } else {
    g_in_fault_window = 0u;
    g_fault_debounced = 0u;
  }

  if (g_fault_debounced != 0u || pp_invalid != 0u || g_lock_stalled != 0u) {
    GPIO->BSRR = (1u << (16 + 0)) | (1u << 2); /* S2_SWITCH OFF, FAULT_LED ON */
    return;
  }

  if (is_state_a != 0u || pp_open != 0u || locked == 0u) {
    GPIO->BSRR = (1u << (16 + 0)) | (1u << (16 + 2)); /* S2_SWITCH OFF, FAULT_LED OFF */
    return;
  }

  if (has_pwm != 0u && g_last_duty_permille >= 30u && g_last_duty_permille <= 70u) {
    /* 5% HLC: do not close S2 for AC */
    GPIO->BSRR = (1u << (16 + 0)) | (1u << (16 + 2));
    return;
  }

  if (has_pwm != 0u &&
      g_last_duty_permille >= 100u &&
      g_last_duty_permille <= 960u &&
      is_cp_high_ok != 0u &&
      locked != 0u) {
    GPIO->BSRR = (1u << 0) | (1u << (16 + 2)); /* S2_SWITCH ON, FAULT_LED OFF */
  } else {
    GPIO->BSRR = (1u << (16 + 0)) | (1u << (16 + 2));
  }
}
`;

export function createCh3GoldenProject(options?: {
  enableDebounce?: number;
  checkDiode?: number;
  requireLock?: number;
}): { buildConfig: BuildConfiguration; playerFiles: PlayerFileRecord[] } {
  const enableDebounce = options?.enableDebounce ?? 1;
  const checkDiode = options?.checkDiode ?? 1;
  const requireLock = options?.requireLock ?? 1;
  const mainC = `#include "evcc_inlet.h"

int main(void) {
  evcc_inlet_init(${enableDebounce}u, ${checkDiode}u, ${requireLock}u);
  while (1) {
    evcc_inlet_step();
  }
  return 0;
}
`;
  const sourceFiles: PlayerFileRecord[] = [
    { path: 'include/evcc_inlet.h', content: GOLDEN_CH3_PILOT_H, mtimeSeq: 1 },
    { path: 'src/evcc_inlet.c', content: GOLDEN_CH3_PILOT_C, mtimeSeq: 2 },
    { path: 'src/main.c', content: mainC, mtimeSeq: 3 },
  ];
  const buildConfig = createDefaultBuildConfiguration(sourceFiles);
  return {
    buildConfig,
    playerFiles: [
      ...sourceFiles,
      {
        path: 'Makefile',
        content: createDefaultMakefile(buildConfig),
        mtimeSeq: 4,
      },
    ],
  };
}
