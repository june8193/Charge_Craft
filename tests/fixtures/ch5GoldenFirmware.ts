import {
  createDefaultBuildConfiguration,
  createDefaultMakefile,
  type BuildConfiguration,
} from '../../src/core/build/BuildConfig';
import type { PlayerFileRecord } from '../../src/core/vfs/WorkspaceVfs';
import {
  GOLDEN_CH4_SAFETY_C,
  GOLDEN_CH4_SAFETY_H,
  type Ch4GoldenOptions,
} from './ch4GoldenFirmware';

export const GOLDEN_CH5_PILOT_H = `#ifndef EVSE_PILOT_H
#define EVSE_PILOT_H
#include <stdint.h>
void evse_pilot_init(
  uint8_t enable_debounce,
  uint8_t check_diode,
  uint8_t clamp_evse,
  uint8_t recover_tier1_on_state_a,
  uint8_t dynamic_current_limit
);
void evse_pilot_step(void);
#endif
`;

export const GOLDEN_CH5_PILOT_C = `#include "evse_pilot.h"
#include "evse_safety.h"
#include <mcu.h>

static uint8_t g_debounce = 1u;
static uint8_t g_check_diode = 1u;
static uint8_t g_clamp_evse = 1u;
static uint8_t g_recover_tier1 = 1u;
static uint8_t g_dynamic_current_limit = 1u;
static uint8_t g_fault_debounced = 0u;
static uint8_t g_in_fault_window = 0u;
static uint32_t g_fault_start_cycle = 0u;
static uint8_t g_tier1_latched_bug = 0u;
static uint8_t g_locked_amps_initialized = 0u;
static uint32_t g_locked_amps = 32u;

static uint32_t read_adc_ch(uint32_t ch) {
  ADC0->CR = (ch & 0x0Fu) | (1u << 4);
  while ((ADC0->SR & 1u) == 0u) {}
  return (uint32_t)(ADC0->DR & 0x0FFFu);
}

static int32_t read_cp_mv(void) {
  return ((int32_t)read_adc_ch(0u) - 2048) * 8;
}

static uint32_t read_pp_mv(void) {
  return read_adc_ch(1u);
}

void evse_pilot_init(
  uint8_t enable_debounce,
  uint8_t check_diode,
  uint8_t clamp_evse,
  uint8_t recover_tier1_on_state_a,
  uint8_t dynamic_current_limit
) {
  g_debounce = enable_debounce;
  g_check_diode = check_diode;
  g_clamp_evse = clamp_evse;
  g_recover_tier1 = recover_tier1_on_state_a;
  g_dynamic_current_limit = dynamic_current_limit;
  g_fault_debounced = 0u;
  g_in_fault_window = 0u;
  g_tier1_latched_bug = 0u;
  g_locked_amps_initialized = 0u;
  g_locked_amps = 32u;

  if (evse_safety_is_fault_latched() != 0u) {
    return;
  }

  GPIO->DIR = (1u << 0) | (1u << 1) | (1u << 2);
  GPIO->BSRR = (1u << 1); // STATUS_LED ON

  TIM0->PSC = 9u;
  TIM0->ARR = 1000u;
  TIM0->CCR = 533u;
  TIM0->CR = (1u << 0) | (1u << 1); // EN | PWM_EN
}

void evse_pilot_step(void) {
  if (evse_safety_is_fault_latched() != 0u) {
    return;
  }

  uint32_t pp_mv = read_pp_mv();
  uint32_t cable_amps = 0u;
  uint8_t pp_open = 0u;
  uint8_t pp_invalid = 0u;

  if (pp_mv >= 320u && pp_mv <= 470u) {
    cable_amps = 63u;
  } else if (pp_mv >= 640u && pp_mv <= 820u) {
    cable_amps = 32u;
  } else if (pp_mv >= 1200u && pp_mv <= 1440u) {
    cable_amps = 20u;
  } else if (pp_mv >= 1860u && pp_mv <= 2100u) {
    cable_amps = 13u;
  } else if (pp_mv >= 2800u) {
    pp_open = 1u;
  } else {
    pp_invalid = 1u;
  }

  uint32_t target_amps = cable_amps;
  if (g_dynamic_current_limit == 0u) {
    if (g_locked_amps_initialized == 0u && cable_amps >= 6u) {
      g_locked_amps = cable_amps;
      g_locked_amps_initialized = 1u;
    }
    if (g_locked_amps_initialized != 0u) {
      target_amps = g_locked_amps;
    }
  }
  if (g_clamp_evse != 0u && target_amps > 32u) {
    target_amps = 32u;
  }
  if (target_amps >= 6u) {
    if (target_amps <= 51u) {
      TIM0->CCR = (target_amps * 1000u) / 60u;
    } else {
      TIM0->CCR = 640u + (target_amps * 10u) / 25u;
    }
  }

  while (TIM0->CNT < 60u || TIM0->CNT >= 470u) {
    if (evse_safety_is_fault_latched() != 0u) return;
  }
  int32_t pos_mv = read_cp_mv();
  while (TIM0->CNT < 600u || TIM0->CNT >= 940u) {
    if (evse_safety_is_fault_latched() != 0u) return;
  }
  int32_t neg_mv = read_cp_mv();

  if (evse_safety_is_fault_latched() != 0u) {
    return;
  }

  uint8_t is_state_a = (pos_mv >= 11200 && pos_mv <= 12800);
  uint8_t is_state_b = (pos_mv >= 8200 && pos_mv <= 9800);
  uint8_t is_state_c = (pos_mv >= 5200 && pos_mv <= 6800);
  uint8_t diode_bad = (g_check_diode != 0u) && (neg_mv >= -8000);
  uint8_t raw_cp_fault = (!is_state_a && !is_state_b && !is_state_c) || diode_bad;

  if (raw_cp_fault) {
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

  if (g_fault_debounced != 0u || pp_invalid != 0u) {
    if (g_recover_tier1 == 0u) {
      g_tier1_latched_bug = 1u;
    }
    GPIO->BSRR = (1u << (16 + 0)) | (1u << 2); // COIL OFF, FAULT_LED ON
    return;
  }

  if (g_tier1_latched_bug != 0u) {
    GPIO->BSRR = (1u << (16 + 0)) | (1u << 2); // Buggy: never clears Tier 1 fault
    return;
  }

  if (pp_open != 0u || !is_state_c) {
    GPIO->BSRR = (1u << (16 + 0)) | (1u << (16 + 2)); // COIL OFF, FAULT_LED OFF
    return;
  }

  GPIO->BSRR = (1u << 0) | (1u << (16 + 2)); // COIL ON, FAULT_LED OFF
}
`;

export interface Ch5GoldenOptions extends Ch4GoldenOptions {
  recoverTier1OnStateA?: number;
  dynamicCurrentLimit?: number;
}

export function createCh5MainC(options: Ch5GoldenOptions = {}): string {
  const enableDebounce = options.enableDebounce ?? 1;
  const checkDiode = options.checkDiode ?? 1;
  const clampEvse = options.clampEvse ?? 1;
  const enableExtiRcd = options.enableExtiRcd ?? 1;
  const checkRelayWeld = options.checkRelayWeld ?? 1;
  const checkOvercurrent = options.checkOvercurrent ?? 1;
  const checkOvertemp = options.checkOvertemp ?? 1;
  const enableWdt = options.enableWdt ?? 1;
  const checkWdtReset = options.checkWdtReset ?? 1;
  const latchPermanentFault = options.latchPermanentFault ?? 1;
  const recoverTier1OnStateA = options.recoverTier1OnStateA ?? 1;
  const dynamicCurrentLimit = options.dynamicCurrentLimit ?? 1;

  return `#include "evse_pilot.h"
#include "evse_safety.h"

int main(void) {
  evse_safety_init(${enableExtiRcd}u, ${checkRelayWeld}u, ${checkOvercurrent}u, ${checkOvertemp}u, ${enableWdt}u, ${checkWdtReset}u, ${latchPermanentFault}u);
  evse_pilot_init(${enableDebounce}u, ${checkDiode}u, ${clampEvse}u, ${recoverTier1OnStateA}u, ${dynamicCurrentLimit}u);
  while (1) {
    if (evse_safety_step() == 0u) {
      evse_pilot_step();
    }
  }
  return 0;
}
`;
}

export function createCh5GoldenProject(options: Ch5GoldenOptions = {}): {
  playerFiles: PlayerFileRecord[];
  buildConfig: BuildConfiguration;
} {
  const mainC = createCh5MainC(options);

  const baseFiles: PlayerFileRecord[] = [
    { path: 'include/evse_pilot.h', content: GOLDEN_CH5_PILOT_H, mtimeSeq: 1 },
    { path: 'include/evse_safety.h', content: GOLDEN_CH4_SAFETY_H, mtimeSeq: 2 },
    { path: 'src/evse_pilot.c', content: GOLDEN_CH5_PILOT_C, mtimeSeq: 3 },
    { path: 'src/evse_safety.c', content: GOLDEN_CH4_SAFETY_C, mtimeSeq: 4 },
    { path: 'src/main.c', content: mainC, mtimeSeq: 5 },
  ];
  const buildConfig = createDefaultBuildConfiguration(baseFiles);
  const makefile = createDefaultMakefile(buildConfig);
  return {
    playerFiles: [...baseFiles, { path: 'Makefile', content: makefile, mtimeSeq: 6 }],
    buildConfig,
  };
}
