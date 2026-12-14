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

export function createCh4MainC(options: Ch4GoldenOptions = {}): string {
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

  return `#include "evse_pilot.h"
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
}

export function createCh4GoldenProject(options: Ch4GoldenOptions = {}): {
  playerFiles: PlayerFileRecord[];
  buildConfig: BuildConfiguration;
} {
  const mainC = createCh4MainC(options);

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

export const GOLDEN_CAN_H = `#ifndef CAN_H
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

export const GOLDEN_CAN_C = `#include "can.h"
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

export const GOLDEN_DBC_MATRIX_H = `#ifndef DBC_MATRIX_H
#define DBC_MATRIX_H

#include <stdbool.h>
#include <stdint.h>

typedef struct {
  uint8_t gear_pos;
  bool charge_permission;
  uint16_t vehicle_speed_01kph;
} VcuStatus;

typedef struct {
  uint16_t pack_voltage_01v;
  int16_t pack_current_01a;
  uint16_t target_voltage_01v;
  uint16_t max_charge_current_01a;
  uint8_t dc_relay_state;
  bool bms_fault;
} BmsStatus;

typedef struct {
  uint8_t obc_state;
  uint16_t ac_present_current_01a;
  int16_t obc_temp_c;
} ObcStatus;

void dbc_decode_vcu_status(const uint8_t *bytes, VcuStatus *out);
void dbc_decode_bms_status(const uint8_t *bytes, BmsStatus *out);
void dbc_decode_obc_status(const uint8_t *bytes, ObcStatus *out);
void dbc_encode_evcc_obc_cmd(uint8_t *bytes, bool obc_enable, uint16_t max_ac_current_01a);
void dbc_encode_evcc_bms_cmd(
  uint8_t *bytes,
  uint8_t charge_mode,
  bool dc_relay_req,
  uint16_t evse_max_voltage_01v,
  uint16_t evse_max_current_01a,
  uint16_t evse_present_v_01v
);

#endif
`;

export const GOLDEN_DBC_MATRIX_C = `#include "dbc_matrix.h"

static uint16_t read_u16_le(const uint8_t *b) {
  return (uint16_t)b[0] | ((uint16_t)b[1] << 8);
}

static uint16_t read_u16_be(const uint8_t *b) {
  return ((uint16_t)b[0] << 8) | (uint16_t)b[1];
}

static void write_u16_le(uint8_t *b, uint16_t v) {
  b[0] = (uint8_t)(v & 0xFFu);
  b[1] = (uint8_t)((v >> 8) & 0xFFu);
}

static void write_u16_be(uint8_t *b, uint16_t v) {
  b[0] = (uint8_t)((v >> 8) & 0xFFu);
  b[1] = (uint8_t)(v & 0xFFu);
}

void dbc_decode_vcu_status(const uint8_t *bytes, VcuStatus *out) {
  out->gear_pos = bytes[3] & 0x03u;
  out->charge_permission = (bytes[3] & 0x04u) != 0u;
  out->vehicle_speed_01kph = read_u16_be(&bytes[4]);
}

void dbc_decode_bms_status(const uint8_t *bytes, BmsStatus *out) {
  out->pack_voltage_01v = read_u16_le(&bytes[3]);
  uint16_t raw_current = read_u16_le(&bytes[5]);
  out->pack_current_01a = (int16_t)((int32_t)raw_current - 4000);
  out->target_voltage_01v = read_u16_be(&bytes[7]);
  out->max_charge_current_01a = read_u16_le(&bytes[9]);
  out->dc_relay_state = bytes[11] & 0x03u;
  out->bms_fault = (bytes[11] & 0x04u) != 0u;
}

void dbc_decode_obc_status(const uint8_t *bytes, ObcStatus *out) {
  out->obc_state = bytes[3] & 0x03u;
  out->ac_present_current_01a = read_u16_le(&bytes[4]);
  out->obc_temp_c = (int16_t)bytes[6] - 40;
}

void dbc_encode_evcc_obc_cmd(uint8_t *bytes, bool obc_enable, uint16_t max_ac_current_01a) {
  for (uint8_t i = 0u; i < 12u; i++) {
    bytes[i] = 0u;
  }
  bytes[3] = obc_enable ? 1u : 0u;
  write_u16_le(&bytes[4], max_ac_current_01a);
}

void dbc_encode_evcc_bms_cmd(
  uint8_t *bytes,
  uint8_t charge_mode,
  bool dc_relay_req,
  uint16_t evse_max_voltage_01v,
  uint16_t evse_max_current_01a,
  uint16_t evse_present_v_01v
) {
  for (uint8_t i = 0u; i < 12u; i++) {
    bytes[i] = 0u;
  }
  bytes[3] = (uint8_t)((charge_mode & 0x03u) | (dc_relay_req ? 0x04u : 0u));
  write_u16_be(&bytes[4], evse_max_voltage_01v);
  write_u16_le(&bytes[6], evse_max_current_01a);
  write_u16_le(&bytes[8], evse_present_v_01v);
}
`;

const GOLDEN_4_2_MAIN_C = `#include "can.h"
#include "dbc_matrix.h"
#include <mcu.h>

static void words_to_bytes(const uint32_t *words, uint8_t *bytes, uint8_t byte_len) {
  for (uint8_t i = 0u; i < byte_len; i++) {
    bytes[i] = (uint8_t)((words[i / 4u] >> ((i % 4u) * 8u)) & 0xFFu);
  }
}

static void bytes_to_words(const uint8_t *bytes, uint32_t *words, uint8_t word_count) {
  for (uint8_t w = 0u; w < word_count; w++) {
    uint8_t b = (uint8_t)(w * 4u);
    words[w] = (uint32_t)bytes[b] |
               ((uint32_t)bytes[b + 1u] << 8) |
               ((uint32_t)bytes[b + 2u] << 16) |
               ((uint32_t)bytes[b + 3u] << 24);
  }
}

int main(void) {
  GPIO->DIR = (1u << 1) | (1u << 2);
  GPIO->OUT = 0u;
  can0_init_heartbeat_filter(0x100u, 0x700u);

  VcuStatus vcu = {0u, true, 0u};
  BmsStatus bms = {3800u, 0, 4000u, 320u, 1u, false};
  ObcStatus obc = {1u, 0u, 25};
  bool has_vcu = false;
  bool has_bms = false;

  CanFdMessage msg;
  uint8_t rx_bytes[64];
  uint8_t tx_bytes[12];
  uint32_t tx_words[3];

  while (1) {
    if (!can0_pop_rx(&msg)) {
      continue;
    }
    words_to_bytes(msg.words, rx_bytes, 16u);
    bool should_send = false;
    if (msg.id == 0x110u) {
      dbc_decode_vcu_status(rx_bytes, &vcu);
      has_vcu = true;
      should_send = has_bms;
    } else if (msg.id == 0x120u) {
      dbc_decode_bms_status(rx_bytes, &bms);
      has_bms = true;
      should_send = has_vcu;
    } else if (msg.id == 0x130u) {
      dbc_decode_obc_status(rx_bytes, &obc);
      should_send = true;
    }

    if (should_send) {
      bool fault = (vcu.gear_pos != 0u) || !vcu.charge_permission || bms.bms_fault || (obc.obc_temp_c > 85);
      uint16_t clamped_current = bms.max_charge_current_01a;
      if (clamped_current > 320u) {
        clamped_current = 320u;
      }
      if (fault) {
        clamped_current = 0u;
        GPIO->BSRR = (1u << 17) | (1u << 2); /* STATUS_LED OFF, FAULT_LED ON */
      } else {
        GPIO->BSRR = (1u << 1) | (1u << 18); /* STATUS_LED ON, FAULT_LED OFF */
      }

      dbc_encode_evcc_obc_cmd(tx_bytes, !fault, clamped_current);
      bytes_to_words(tx_bytes, tx_words, 3u);
      can0_send_fd(0x210u, 9u, true, true, tx_words);

      dbc_encode_evcc_bms_cmd(
        tx_bytes,
        fault ? 0u : 1u,
        !fault,
        bms.target_voltage_01v,
        clamped_current,
        bms.pack_voltage_01v
      );
      bytes_to_words(tx_bytes, tx_words, 3u);
      can0_send_fd(0x220u, 9u, true, true, tx_words);
    }
  }
  return 0;
}
`;

export function createCh4DbcGoldenProject(): {
  playerFiles: PlayerFileRecord[];
  buildConfig: BuildConfiguration;
} {
  const baseFiles: PlayerFileRecord[] = [
    { path: 'include/can.h', content: GOLDEN_CAN_H, mtimeSeq: 1 },
    { path: 'src/can.c', content: GOLDEN_CAN_C, mtimeSeq: 2 },
    { path: 'include/dbc_matrix.h', content: GOLDEN_DBC_MATRIX_H, mtimeSeq: 3 },
    { path: 'src/dbc_matrix.c', content: GOLDEN_DBC_MATRIX_C, mtimeSeq: 4 },
    { path: 'src/main.c', content: GOLDEN_4_2_MAIN_C, mtimeSeq: 5 },
  ];
  const buildConfig = createDefaultBuildConfiguration(baseFiles);
  const makefile = createDefaultMakefile(buildConfig);
  return {
    playerFiles: [...baseFiles, { path: 'Makefile', content: makefile, mtimeSeq: 6 }],
    buildConfig,
  };
}

export const GOLDEN_E2E_H = `#ifndef E2E_H
#define E2E_H

#include <stdbool.h>
#include <stdint.h>

#define E2E_DATA_ID_VCU_STATUS 0x1101u
#define E2E_DATA_ID_BMS_STATUS 0x1201u
#define E2E_DATA_ID_OBC_STATUS 0x1301u
#define E2E_DATA_ID_EVCC_OBC_CMD 0x2101u
#define E2E_DATA_ID_EVCC_BMS_CMD 0x2201u
#define E2E_MAX_DELTA 2u
#define E2E_MAX_ERROR_COUNT 3u
#define E2E_RX_TIMEOUT_CYCLES 1000000u

typedef struct {
  bool initialized;
  uint8_t last_ac;
  uint8_t err_count;
  uint32_t last_ok_cycle;
  bool failsafe;
} E2eRxState;

void e2e_rx_init(E2eRxState *state);
uint16_t e2e_p5_crc16(const uint8_t *bytes, uint8_t len, uint16_t data_id);
void e2e_p5_protect(uint8_t *bytes, uint8_t len, uint16_t data_id, uint8_t *tx_ac);
bool e2e_p5_check(
  const uint8_t *bytes,
  uint8_t len,
  uint16_t data_id,
  uint32_t now_cycle,
  E2eRxState *state
);

#endif
`;

export const GOLDEN_E2E_C = `#include "e2e.h"

static uint16_t crc16_update(uint16_t crc, uint8_t byte) {
  crc ^= (uint16_t)byte << 8;
  for (uint8_t bit = 0u; bit < 8u; bit++) {
    if ((crc & 0x8000u) != 0u) {
      crc = (uint16_t)((crc << 1) ^ 0x1021u);
    } else {
      crc = (uint16_t)(crc << 1);
    }
  }
  return crc;
}

void e2e_rx_init(E2eRxState *state) {
  state->initialized = false;
  state->last_ac = 0u;
  state->err_count = 0u;
  state->last_ok_cycle = 0u;
  state->failsafe = false;
}

uint16_t e2e_p5_crc16(const uint8_t *bytes, uint8_t len, uint16_t data_id) {
  uint16_t crc = 0xFFFFu;
  for (uint8_t i = 2u; i < len; i++) {
    crc = crc16_update(crc, bytes[i]);
  }
  crc = crc16_update(crc, (uint8_t)(data_id & 0xFFu));
  crc = crc16_update(crc, (uint8_t)((data_id >> 8) & 0xFFu));
  return crc;
}

void e2e_p5_protect(uint8_t *bytes, uint8_t len, uint16_t data_id, uint8_t *tx_ac) {
  bytes[2] = *tx_ac;
  *tx_ac = (uint8_t)(*tx_ac + 1u);
  uint16_t crc = e2e_p5_crc16(bytes, len, data_id);
  bytes[0] = (uint8_t)(crc & 0xFFu);
  bytes[1] = (uint8_t)((crc >> 8) & 0xFFu);
}

bool e2e_p5_check(
  const uint8_t *bytes,
  uint8_t len,
  uint16_t data_id,
  uint32_t now_cycle,
  E2eRxState *state
) {
  uint16_t expected = e2e_p5_crc16(bytes, len, data_id);
  uint16_t actual = (uint16_t)bytes[0] | ((uint16_t)bytes[1] << 8);
  if (actual != expected) {
    state->err_count++;
    if (state->err_count >= E2E_MAX_ERROR_COUNT) {
      state->failsafe = true;
    }
    return false;
  }

  uint8_t rx_ac = bytes[2];
  if (!state->initialized) {
    state->initialized = true;
    state->last_ac = rx_ac;
    state->err_count = 0u;
    state->last_ok_cycle = now_cycle;
    return true;
  }

  uint8_t delta = (uint8_t)(rx_ac - state->last_ac);
  state->last_ac = rx_ac;
  if (delta == 1u) {
    state->err_count = 0u;
    state->last_ok_cycle = now_cycle;
    return true;
  }

  state->err_count++;
  if (state->err_count >= E2E_MAX_ERROR_COUNT) {
    state->failsafe = true;
  }
  return false;
}
`;

const GOLDEN_4_3_MAIN_C = `#include "can.h"
#include "dbc_matrix.h"
#include "e2e.h"
#include <mcu.h>

static void words_to_bytes(const uint32_t *words, uint8_t *bytes, uint8_t byte_len) {
  for (uint8_t i = 0u; i < byte_len; i++) {
    bytes[i] = (uint8_t)((words[i / 4u] >> ((i % 4u) * 8u)) & 0xFFu);
  }
}

static void bytes_to_words(const uint8_t *bytes, uint32_t *words, uint8_t word_count) {
  for (uint8_t w = 0u; w < word_count; w++) {
    uint8_t b = (uint8_t)(w * 4u);
    words[w] = (uint32_t)bytes[b] |
               ((uint32_t)bytes[b + 1u] << 8) |
               ((uint32_t)bytes[b + 2u] << 16) |
               ((uint32_t)bytes[b + 3u] << 24);
  }
}

static uint8_t dlc_to_bytes(uint8_t dlc) {
  if (dlc <= 8u) return dlc;
  if (dlc == 9u) return 12u;
  if (dlc == 10u) return 16u;
  return 12u;
}

int main(void) {
  GPIO->DIR = (1u << 1) | (1u << 2);
  GPIO->OUT = 0u;
  can0_init_heartbeat_filter(0x100u, 0x700u);

  VcuStatus vcu = {0u, true, 0u};
  BmsStatus bms = {3800u, 0, 4000u, 320u, 1u, false};
  ObcStatus obc = {1u, 0u, 25};
  bool has_vcu = false;
  bool has_bms = false;

  E2eRxState e2e_vcu;
  E2eRxState e2e_bms;
  E2eRxState e2e_obc;
  e2e_rx_init(&e2e_vcu);
  e2e_rx_init(&e2e_bms);
  e2e_rx_init(&e2e_obc);

  uint8_t tx_ac_obc = 0u;
  uint8_t tx_ac_bms = 0u;
  bool failsafe_sent = false;

  CanFdMessage msg;
  uint8_t rx_bytes[64];
  uint8_t tx_bytes[12];
  uint32_t tx_words[3];

  while (1) {
    uint32_t now = SYS->CYCLE_LO;
    bool bus_off = (CAN0->SR & (1u << 2)) != 0u;
    bool timeout_vcu = e2e_vcu.initialized && ((uint32_t)(now - e2e_vcu.last_ok_cycle) > E2E_RX_TIMEOUT_CYCLES);
    bool timeout_bms = e2e_bms.initialized && ((uint32_t)(now - e2e_bms.last_ok_cycle) > E2E_RX_TIMEOUT_CYCLES);
    bool e2e_failsafe = e2e_vcu.failsafe || e2e_bms.failsafe || e2e_obc.failsafe || timeout_vcu || timeout_bms;

    if (bus_off) {
      GPIO->BSRR = (1u << 17) | (1u << 2);
    }

    if (e2e_failsafe && !failsafe_sent) {
      failsafe_sent = true;
      GPIO->BSRR = (1u << 17) | (1u << 2);
      dbc_encode_evcc_obc_cmd(tx_bytes, false, 0u);
      e2e_p5_protect(tx_bytes, 12u, E2E_DATA_ID_EVCC_OBC_CMD, &tx_ac_obc);
      bytes_to_words(tx_bytes, tx_words, 3u);
      can0_send_fd(0x210u, 9u, true, true, tx_words);

      dbc_encode_evcc_bms_cmd(tx_bytes, 0u, false, bms.target_voltage_01v, 0u, bms.pack_voltage_01v);
      e2e_p5_protect(tx_bytes, 12u, E2E_DATA_ID_EVCC_BMS_CMD, &tx_ac_bms);
      bytes_to_words(tx_bytes, tx_words, 3u);
      can0_send_fd(0x220u, 9u, true, true, tx_words);
      continue;
    }

    if (!can0_pop_rx(&msg)) {
      continue;
    }

    uint8_t byte_len = dlc_to_bytes(msg.dlc);
    words_to_bytes(msg.words, rx_bytes, byte_len);
    bool should_send = false;
    if (msg.id == 0x110u) {
      if (e2e_p5_check(rx_bytes, byte_len, E2E_DATA_ID_VCU_STATUS, now, &e2e_vcu)) {
        dbc_decode_vcu_status(rx_bytes, &vcu);
        has_vcu = true;
        should_send = has_bms;
      }
    } else if (msg.id == 0x120u) {
      if (e2e_p5_check(rx_bytes, byte_len, E2E_DATA_ID_BMS_STATUS, now, &e2e_bms)) {
        dbc_decode_bms_status(rx_bytes, &bms);
        has_bms = true;
        should_send = has_vcu;
      }
    } else if (msg.id == 0x130u) {
      if (e2e_p5_check(rx_bytes, byte_len, E2E_DATA_ID_OBC_STATUS, now, &e2e_obc)) {
        dbc_decode_obc_status(rx_bytes, &obc);
        should_send = true;
      }
    }

    if (should_send && !e2e_failsafe) {
      bool fault = (vcu.gear_pos != 0u) || !vcu.charge_permission || bms.bms_fault || (obc.obc_temp_c > 85) || bus_off;
      uint16_t clamped_current = bms.max_charge_current_01a;
      if (clamped_current > 320u) {
        clamped_current = 320u;
      }
      if (fault) {
        clamped_current = 0u;
        GPIO->BSRR = (1u << 17) | (1u << 2);
      } else {
        GPIO->BSRR = (1u << 1) | (1u << 18);
      }

      dbc_encode_evcc_obc_cmd(tx_bytes, !fault, clamped_current);
      e2e_p5_protect(tx_bytes, 12u, E2E_DATA_ID_EVCC_OBC_CMD, &tx_ac_obc);
      bytes_to_words(tx_bytes, tx_words, 3u);
      can0_send_fd(0x210u, 9u, true, true, tx_words);

      dbc_encode_evcc_bms_cmd(
        tx_bytes,
        fault ? 0u : 1u,
        !fault,
        bms.target_voltage_01v,
        clamped_current,
        bms.pack_voltage_01v
      );
      e2e_p5_protect(tx_bytes, 12u, E2E_DATA_ID_EVCC_BMS_CMD, &tx_ac_bms);
      bytes_to_words(tx_bytes, tx_words, 3u);
      can0_send_fd(0x220u, 9u, true, true, tx_words);
    }
  }
  return 0;
}
`;

export function createCh4E2eGoldenProject(): {
  playerFiles: PlayerFileRecord[];
  buildConfig: BuildConfiguration;
} {
  const baseFiles: PlayerFileRecord[] = [
    { path: 'include/can.h', content: GOLDEN_CAN_H, mtimeSeq: 1 },
    { path: 'src/can.c', content: GOLDEN_CAN_C, mtimeSeq: 2 },
    { path: 'include/dbc_matrix.h', content: GOLDEN_DBC_MATRIX_H, mtimeSeq: 3 },
    { path: 'src/dbc_matrix.c', content: GOLDEN_DBC_MATRIX_C, mtimeSeq: 4 },
    { path: 'include/e2e.h', content: GOLDEN_E2E_H, mtimeSeq: 5 },
    { path: 'src/e2e.c', content: GOLDEN_E2E_C, mtimeSeq: 6 },
    { path: 'src/main.c', content: GOLDEN_4_3_MAIN_C, mtimeSeq: 7 },
  ];
  const buildConfig = createDefaultBuildConfiguration(baseFiles);
  const makefile = createDefaultMakefile(buildConfig);
  return {
    playerFiles: [...baseFiles, { path: 'Makefile', content: makefile, mtimeSeq: 8 }],
    buildConfig,
  };
}
