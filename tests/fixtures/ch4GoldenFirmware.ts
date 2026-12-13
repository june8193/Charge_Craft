import {
  createDefaultBuildConfiguration,
  createDefaultMakefile,
  type BuildConfiguration,
} from '../../src/core/build/BuildConfig';
import type { PlayerFileRecord } from '../../src/core/vfs/WorkspaceVfs';

export const GOLDEN_CH4_SAFETY_H = `#ifndef EVSE_SAFETY_H
#define EVSE_SAFETY_H
#include <stdint.h>
void evse_safety_init(
  uint8_t enable_exti_rcd,
  uint8_t check_relay_weld,
  uint8_t check_overcurrent,
  uint8_t check_overtemp,
  uint8_t enable_wdt,
  uint8_t check_wdt_reset,
  uint8_t latch_permanent_fault
);
uint8_t evse_safety_step(void);
uint8_t evse_safety_is_fault_latched(void);
#endif
`;

export const GOLDEN_CH4_SAFETY_C = `#include "evse_safety.h"
#include <mcu.h>

static volatile uint8_t g_permanent_fault = 0u;
static uint8_t g_enable_exti_rcd = 1u;
static uint8_t g_check_relay_weld = 1u;
static uint8_t g_check_overcurrent = 1u;
static uint8_t g_check_overtemp = 1u;
static uint8_t g_enable_wdt = 1u;
static uint8_t g_check_wdt_reset = 1u;
static uint8_t g_latch_permanent_fault = 1u;

static uint8_t g_coil_off_tracking = 0u;
static uint32_t g_coil_off_start_cycle = 0u;

static uint32_t read_adc_ch(uint32_t ch) {
  ADC0->CR = (ch & 0x0Fu) | (1u << 4);
  while ((ADC0->SR & 1u) == 0u) {}
  return (uint32_t)(ADC0->DR & 0x0FFFu);
}

static void enforce_state_f_outputs(void) {
  GPIO->DIR |= (1u << 0) | (1u << 1) | (1u << 2);
  GPIO->BSRR = (1u << (16 + 0)) | (1u << 2); // COIL OFF, FAULT_LED ON
  TIM0->CR = (1u << 0) | (1u << 4);        // EN | DC_LOW (-12V State F), PWM_EN=0
}

static void latch_fault(void) {
  enforce_state_f_outputs();
  if (g_latch_permanent_fault != 0u) {
    g_permanent_fault = 1u;
  }
}

void ISR_EXTI(void) {
  if (g_enable_exti_rcd != 0u) {
    latch_fault();
  }
  EXTI->SR = 1u;
  IRQ_CTRL->IPR = (1u << 2);
}

void evse_safety_init(
  uint8_t enable_exti_rcd,
  uint8_t check_relay_weld,
  uint8_t check_overcurrent,
  uint8_t check_overtemp,
  uint8_t enable_wdt,
  uint8_t check_wdt_reset,
  uint8_t latch_permanent_fault
) {
  g_enable_exti_rcd = enable_exti_rcd;
  g_check_relay_weld = check_relay_weld;
  g_check_overcurrent = check_overcurrent;
  g_check_overtemp = check_overtemp;
  g_enable_wdt = enable_wdt;
  g_check_wdt_reset = check_wdt_reset;
  g_latch_permanent_fault = latch_permanent_fault;
  g_permanent_fault = 0u;
  g_coil_off_tracking = 0u;

  uint32_t rst = SYS->RST_SR;
  SYS->RST_SR = rst; // W1C clear
  if (g_check_wdt_reset != 0u && (rst & (1u << 1)) != 0u) {
    latch_fault();
    return;
  }

  if (g_enable_exti_rcd != 0u) {
    EXTI->CR = (1u << 0) | (1u << 1); // EN | RISING
    EXTI->IER = 1u;
    IRQ_CTRL->PRIO0 = (IRQ_CTRL->PRIO0 & ~(0xFFu << 16)) | (0u << 16);
    IRQ_CTRL->IER |= (1u << 2);
    __enable_irq();
  }

  if (g_enable_wdt != 0u) {
    WDT->KR = 0x5555u;
    WDT->PR = 9u;
    WDT->RLR = 50000u; // 50 ms at 1 MHz
    WDT->KR = 0xCCCCu;
  }
}

uint8_t evse_safety_is_fault_latched(void) {
  return g_permanent_fault;
}

uint8_t evse_safety_step(void) {
  if (g_enable_wdt != 0u) {
    WDT->KR = 0xAAAAu;
  }

  if (g_permanent_fault != 0u) {
    enforce_state_f_outputs();
    return 1u;
  }

  if (g_latch_permanent_fault == 0u && (TIM0->CR & (1u << 4)) != 0u) {
    TIM0->CR = (1u << 0) | (1u << 1); // Non-latching bug: restores PWM when fault clears
  }

  if (g_check_overcurrent != 0u) {
    uint32_t current_raw = read_adc_ch(2u);
    if ((current_raw * 20u) > 35000u) {
      latch_fault();
      return 1u;
    }
  }

  if (g_check_overtemp != 0u) {
    uint32_t temp_raw = read_adc_ch(3u);
    if (temp_raw > 2200u) { // > 85 C (85*20 + 500 = 2200)
      latch_fault();
      return 1u;
    }
  }

  if (g_check_relay_weld != 0u) {
    uint8_t coil_on = (GPIO->OUT & 1u) != 0u;
    if (coil_on) {
      g_coil_off_tracking = 0u;
    } else {
      uint32_t now = SYS->CYCLE_LO;
      if (g_coil_off_tracking == 0u) {
        g_coil_off_tracking = 1u;
        g_coil_off_start_cycle = now;
      } else if ((now - g_coil_off_start_cycle) >= 250000u) {
        if ((GPIO->IN & (1u << 8)) != 0u) {
          latch_fault();
          return 1u;
        }
      }
    }
  }

  return 0u;
}
`;

export const GOLDEN_CH4_PILOT_H = `#ifndef EVSE_PILOT_H
#define EVSE_PILOT_H
#include <stdint.h>
void evse_pilot_init(uint8_t enable_debounce, uint8_t check_diode, uint8_t clamp_evse);
void evse_pilot_step(void);
#endif
`;

export const GOLDEN_CH4_PILOT_C = `#include "evse_pilot.h"
#include "evse_safety.h"
#include <mcu.h>

static uint8_t g_debounce = 1u;
static uint8_t g_check_diode = 1u;
static uint8_t g_clamp_evse = 1u;
static uint8_t g_fault_debounced = 0u;
static uint8_t g_in_fault_window = 0u;
static uint32_t g_fault_start_cycle = 0u;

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

void evse_pilot_init(uint8_t enable_debounce, uint8_t check_diode, uint8_t clamp_evse) {
  g_debounce = enable_debounce;
  g_check_diode = check_diode;
  g_clamp_evse = clamp_evse;
  g_fault_debounced = 0u;
  g_in_fault_window = 0u;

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
    GPIO->BSRR = (1u << (16 + 0)) | (1u << 2); // COIL OFF, FAULT_LED ON
    return;
  }

  if (pp_open != 0u || !is_state_c) {
    GPIO->BSRR = (1u << (16 + 0)) | (1u << (16 + 2)); // COIL OFF, FAULT_LED OFF
    return;
  }

  GPIO->BSRR = (1u << 0) | (1u << (16 + 2)); // COIL ON, FAULT_LED OFF
}
`;

export interface Ch4GoldenOptions {
  enableDebounce?: number;
  checkDiode?: number;
  clampEvse?: number;
  enableExtiRcd?: number;
  checkRelayWeld?: number;
  checkOvercurrent?: number;
  checkOvertemp?: number;
  enableWdt?: number;
  checkWdtReset?: number;
  latchPermanentFault?: number;
}

export function createCh4GoldenProject(options: Ch4GoldenOptions = {}): {
  playerFiles: PlayerFileRecord[];
  buildConfig: BuildConfiguration;
} {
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

  const mainC = `#include "evse_pilot.h"
#include "evse_safety.h"

int main(void) {
  evse_safety_init(${enableExtiRcd}u, ${checkRelayWeld}u, ${checkOvercurrent}u, ${checkOvertemp}u, ${enableWdt}u, ${checkWdtReset}u, ${latchPermanentFault}u);
  evse_pilot_init(${enableDebounce}u, ${checkDiode}u, ${clampEvse}u);
  while (1) {
    if (evse_safety_step() == 0u) {
      evse_pilot_step();
    }
  }
  return 0;
}
`;

  const baseFiles: PlayerFileRecord[] = [
    { path: 'include/evse_pilot.h', content: GOLDEN_CH4_PILOT_H, mtimeSeq: 1 },
    { path: 'include/evse_safety.h', content: GOLDEN_CH4_SAFETY_H, mtimeSeq: 2 },
    { path: 'src/evse_pilot.c', content: GOLDEN_CH4_PILOT_C, mtimeSeq: 3 },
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

const GOLDEN_CAN_H = `#ifndef CAN_H
#define CAN_H

#include <stdbool.h>
#include <stdint.h>

typedef struct {
  uint16_t id;
  uint8_t dlc;
  bool fdf;
  bool brs;
  uint32_t words[16];
} CanFdMessage;

void can0_init_heartbeat_filter(uint16_t match_id, uint16_t mask);
bool can0_pop_rx(CanFdMessage *out);
void can0_send_fd(uint16_t id, uint8_t dlc, bool fdf, bool brs, const uint32_t *words);
bool can0_is_bus_off(void);

#endif
`;

const GOLDEN_CAN_C = `#include "can.h"
#include <mcu.h>

static volatile uint8_t g_can_rx_pending = 0u;
static volatile uint8_t g_can_bus_off = 0u;

static uint8_t dlc_to_word_count(uint8_t dlc, bool fdf) {
  static const uint8_t kFdLens[16] = {0, 1, 2, 3, 4, 5, 6, 7, 8, 12, 16, 20, 24, 32, 48, 64};
  uint8_t d = dlc & 0x0Fu;
  uint8_t bytes = fdf ? kFdLens[d] : (d > 8u ? 8u : d);
  return (uint8_t)((bytes + 3u) / 4u);
}

void ISR_CAN0(void) {
  uint32_t isr = CAN0->ISR;
  if ((isr & CAN0_ISR_RXIF) != 0u) {
    g_can_rx_pending = 1u;
    CAN0->ISR = CAN0_ISR_RXIF;
  }
  if ((isr & CAN0_ISR_ERRIF) != 0u) {
    g_can_bus_off = 1u;
    CAN0->ISR = CAN0_ISR_ERRIF;
  }
  IRQ_CTRL->IPR = (1u << IRQ_NUM_CAN0);
}

void can0_init_heartbeat_filter(uint16_t match_id, uint16_t mask) {
  CAN0->CR = 0u;
  CAN0->FILT0_ID = (uint32_t)match_id & 0x7FFu;
  CAN0->FILT0_MASK = (uint32_t)mask & 0x7FFu;
  CAN0->IER = CAN0_IER_RXIE | CAN0_IER_ERRIE;
  CAN0->CR = CAN0_CR_EN | CAN0_CR_FDF | CAN0_CR_BRS;
  IRQ_CTRL->IER |= (1u << IRQ_NUM_CAN0);
  __enable_irq();
}

bool can0_pop_rx(CanFdMessage *out) {
  if ((CAN0->SR & CAN0_SR_RXNE) == 0u) {
    g_can_rx_pending = 0u;
    return false;
  }
  uint32_t rx_id = CAN0->RX_ID & 0x7FFu;
  uint32_t rx_dlc = CAN0->RX_DLC;
  uint8_t dlc = (uint8_t)(rx_dlc & CAN0_DLC_MASK);
  bool fdf = (rx_dlc & CAN0_DLC_FDF) != 0u;
  bool brs = (rx_dlc & CAN0_DLC_BRS) != 0u;
  uint8_t wc = dlc_to_word_count(dlc, fdf);
  for (uint8_t i = 0u; i < wc; i++) {
    out->words[i] = CAN0->RX_DATA[i];
  }
  out->id = (uint16_t)rx_id;
  out->dlc = dlc;
  out->fdf = fdf;
  out->brs = brs;
  CAN0->RX_DLC = 0u;
  return true;
}

void can0_send_fd(uint16_t id, uint8_t dlc, bool fdf, bool brs, const uint32_t *words) {
  while ((CAN0->SR & CAN0_SR_TX_FULL) != 0u) {
  }
  uint8_t wc = dlc_to_word_count(dlc, fdf);
  for (uint8_t i = 0u; i < wc; i++) {
    CAN0->TX_DATA[i] = words[i];
  }
  CAN0->TX_ID = (uint32_t)id & 0x7FFu;
  uint32_t dlc_reg = (uint32_t)(dlc & CAN0_DLC_MASK);
  if (fdf) {
    dlc_reg |= CAN0_DLC_FDF;
  }
  if (brs) {
    dlc_reg |= CAN0_DLC_BRS;
  }
  CAN0->TX_DLC = dlc_reg;
}

bool can0_is_bus_off(void) {
  return g_can_bus_off != 0u;
}
`;

const GOLDEN_4_1_MAIN_C = `#include "can.h"
#include <mcu.h>

int main(void) {
  GPIO->DIR = (1u << 1) | (1u << 2);
  GPIO->OUT = 0u;
  can0_init_heartbeat_filter(0x110u, 0x7FFu);

  CanFdMessage msg;
  while (1) {
    if ((CAN0->SR & CAN0_SR_BUS_OFF) != 0u) {
      GPIO->BSRR = (1u << 17) | (1u << 2); /* STATUS_LED OFF, FAULT_LED ON */
      continue;
    }
    if (can0_pop_rx(&msg)) {
      if (msg.id == 0x110u) {
        can0_send_fd(0x210u, msg.dlc, true, true, msg.words);
        GPIO->BSRR = (1u << 1) | (1u << 18); /* STATUS_LED ON, FAULT_LED OFF */
      }
    }
  }
  return 0;
}
`;

export function createCh4Can0GoldenProject(): {
  playerFiles: PlayerFileRecord[];
  buildConfig: BuildConfiguration;
} {
  const baseFiles: PlayerFileRecord[] = [
    { path: 'include/can.h', content: GOLDEN_CAN_H, mtimeSeq: 1 },
    { path: 'src/can.c', content: GOLDEN_CAN_C, mtimeSeq: 2 },
    { path: 'src/main.c', content: GOLDEN_4_1_MAIN_C, mtimeSeq: 3 },
  ];
  const buildConfig = createDefaultBuildConfiguration(baseFiles);
  const makefile = createDefaultMakefile(buildConfig);
  return {
    playerFiles: [...baseFiles, { path: 'Makefile', content: makefile, mtimeSeq: 4 }],
    buildConfig,
  };
}
