import {
  createDefaultBuildConfiguration,
  createDefaultMakefile,
  type BuildConfiguration,
} from '../../src/core/build/BuildConfig';
import type { PlayerFileRecord } from '../../src/core/vfs/WorkspaceVfs';
import {
  GOLDEN_CAN_C,
  GOLDEN_CAN_H,
  GOLDEN_DBC_MATRIX_C,
  GOLDEN_DBC_MATRIX_H,
  GOLDEN_E2E_C,
  GOLDEN_E2E_H,
} from './ch4GoldenFirmware';

export interface Ch5GoldenOptions {
  checkOvertemp?: 0 | 1;
  checkGearP?: 0 | 1;
  checkCpLoss?: 0 | 1;
  enableWdt?: 0 | 1;
  checkWdtReset?: 0 | 1;
  recoverTier1OnStateA?: 0 | 1;
  latchPermanentFault?: 0 | 1;
  requireInletLockForS2?: 0 | 1;
  dynamicCurrentMin?: 0 | 1;
  cleanStopUnlock?: 0 | 1;
}

const GOLDEN_EVCC_APP_H = `#ifndef EVCC_APP_H
#define EVCC_APP_H
#include <stdint.h>

typedef struct {
  uint8_t check_overtemp;
  uint8_t check_gear_p;
  uint8_t check_cp_loss;
  uint8_t enable_wdt;
  uint8_t check_wdt_reset;
  uint8_t recover_tier1_on_state_a;
  uint8_t latch_permanent_fault;
  uint8_t require_inlet_lock_for_s2;
  uint8_t dynamic_current_min;
  uint8_t clean_stop_unlock;
} EvccAppConfig;

void evcc_app_run(const EvccAppConfig *cfg);
#endif
`;

const GOLDEN_EVCC_APP_C = `#include "evcc_app.h"
#include "can.h"
#include "dbc_matrix.h"
#include "e2e.h"
#include <mcu.h>

static uint32_t read_adc_ch(uint32_t ch) {
  ADC0->CR = (ch & 0x0Fu) | (1u << 4);
  while ((ADC0->SR & 1u) == 0u) {}
  return (uint32_t)(ADC0->DR & 0x0FFFu);
}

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

static uint16_t cp_duty_to_current_01a(uint32_t duty_permille) {
  if (duty_permille >= 100u && duty_permille <= 850u) {
    return (uint16_t)((duty_permille * 6u + 5u) / 10u);
  }
  if (duty_permille > 850u && duty_permille <= 960u) {
    return (uint16_t)(((duty_permille - 640u) * 25u + 5u) / 10u);
  }
  return 0u;
}

void evcc_app_run(const EvccAppConfig *cfg) {
  uint8_t permanent_fault = 0u;
  uint8_t tier1_fault = 0u;

  uint32_t rst = SYS->RST_SR;
  SYS->RST_SR = rst;
  if (cfg->check_wdt_reset != 0u && (rst & (1u << 1)) != 0u) {
    if (cfg->latch_permanent_fault != 0u) {
      permanent_fault = 1u;
    } else {
      tier1_fault = 1u;
    }
  }

  /* Pin 0: S2_SWITCH, Pin 1: STATUS_LED, Pin 2: FAULT_LED, Pin 3: INLET_LOCK_CMD */
  GPIO->DIR = (1u << 0) | (1u << 1) | (1u << 2) | (1u << 3);
  GPIO->BSRR = (1u << 16) | (1u << (16 + 3));
  if (permanent_fault != 0u) {
    GPIO->BSRR = (1u << 17) | (1u << 2);
  } else {
    GPIO->BSRR = (1u << 1) | (1u << 18);
  }

  /* TIM0 Input Capture mode (EN=1, PWM_EN=0) */
  TIM0->CR = 1u;
  can0_init_heartbeat_filter(0x100u, 0x700u);

  if (cfg->enable_wdt != 0u) {
    WDT->KR = 0x5555u;
    WDT->PR = 9u;
    WDT->RLR = 50000u;
    WDT->KR = 0xCCCCu;
  }

  VcuStatus vcu = {0u, true, 0u};
  BmsStatus bms = {3800u, 0, 4000u, 320u, 1u, false};
  ObcStatus obc = {1u, 0u, 25};

  E2eRxState e2e_vcu;
  E2eRxState e2e_bms;
  E2eRxState e2e_obc;
  e2e_rx_init(&e2e_vcu);
  e2e_rx_init(&e2e_bms);
  e2e_rx_init(&e2e_obc);

  uint8_t tx_ac_obc = 0u;
  uint8_t tx_ac_bms = 0u;
  uint32_t last_tx_cycle = 0u;
  bool last_obc_en = false;
  uint16_t last_obc_curr = 0u;
  bool has_sent_once = false;

  uint32_t last_duty_permille = 0u;
  uint8_t lock_cmd_active = 0u;
  uint32_t lock_start_cycle = 0u;
  uint8_t lock_stalled = 0u;
  uint8_t locked_curr_init = 0u;
  uint16_t locked_curr_01a = 320u;

  CanFdMessage msg;
  uint8_t rx_bytes[64];
  uint8_t tx_bytes[12];
  uint32_t tx_words[3];

  while (1) {
    if (cfg->enable_wdt != 0u) {
      WDT->KR = 0xAAAAu;
    }

    uint32_t now = SYS->CYCLE_LO;
    while (can0_pop_rx(&msg)) {
      uint8_t byte_len = dlc_to_bytes(msg.dlc);
      words_to_bytes(msg.words, rx_bytes, byte_len);
      if (msg.id == 0x110u) {
        if (e2e_p5_check(rx_bytes, byte_len, E2E_DATA_ID_VCU_STATUS, now, &e2e_vcu)) {
          dbc_decode_vcu_status(rx_bytes, &vcu);
        }
      } else if (msg.id == 0x120u) {
        if (e2e_p5_check(rx_bytes, byte_len, E2E_DATA_ID_BMS_STATUS, now, &e2e_bms)) {
          dbc_decode_bms_status(rx_bytes, &bms);
        }
      } else if (msg.id == 0x130u) {
        if (e2e_p5_check(rx_bytes, byte_len, E2E_DATA_ID_OBC_STATUS, now, &e2e_obc)) {
          dbc_decode_obc_status(rx_bytes, &obc);
        }
      }
    }

    now = SYS->CYCLE_LO;
    bool bus_off = (CAN0->SR & (1u << 2)) != 0u;
    bool timeout_vcu = e2e_vcu.initialized && ((uint32_t)(now - e2e_vcu.last_ok_cycle) > E2E_RX_TIMEOUT_CYCLES);
    bool timeout_bms = e2e_bms.initialized && ((uint32_t)(now - e2e_bms.last_ok_cycle) > E2E_RX_TIMEOUT_CYCLES);
    bool e2e_failsafe = e2e_vcu.failsafe || e2e_bms.failsafe || e2e_obc.failsafe || timeout_vcu || timeout_bms || bus_off;

    /* Read PP & NTC Temp */
    uint32_t pp_mv = read_adc_ch(1u);
    uint16_t pp_amps_01a = 0u;
    uint8_t pp_open = 0u;
    uint8_t pp_invalid = 0u;
    if (pp_mv >= 320u && pp_mv <= 470u) {
      pp_amps_01a = 630u;
    } else if (pp_mv >= 640u && pp_mv <= 820u) {
      pp_amps_01a = 320u;
    } else if (pp_mv >= 1200u && pp_mv <= 1440u) {
      pp_amps_01a = 200u;
    } else if (pp_mv >= 1860u && pp_mv <= 2100u) {
      pp_amps_01a = 130u;
    } else if (pp_mv >= 2800u) {
      pp_open = 1u;
    } else {
      pp_invalid = 1u;
    }

    uint32_t temp_adc = read_adc_ch(3u);
    bool overtemp = (cfg->check_overtemp != 0u) && (temp_adc > 2200u);

    /* Sample CP over ~1.05 ms (10,500 cycles) */
    uint32_t sample_start = SYS->CYCLE_LO;
    int32_t pos_mv = -30000;
    int32_t neg_mv = 30000;
    while ((SYS->CYCLE_LO - sample_start) < 10500u) {
      int32_t v = ((int32_t)read_adc_ch(0u) - 2048) * 8;
      if (v > pos_mv) pos_mv = v;
      if (v < neg_mv) neg_mv = v;
    }

    if ((TIM0->IC_SR & 1u) != 0u) {
      uint32_t period = TIM0->IC_PERIOD;
      uint32_t high = TIM0->IC_HIGH;
      TIM0->IC_SR = 1u;
      if (period > 0u) {
        last_duty_permille = (high * 1000u + period / 2u) / period;
      }
    }

    bool cp_state_a = (pos_mv >= 10500);
    bool cp_state_bc = (pos_mv >= 4800 && pos_mv <= 10400);
    bool cp_diode_short = cp_state_bc && (neg_mv > -8000);
    bool cp_invalid = !cp_state_a && !cp_state_bc;

    if (cp_state_a) {
      if (cfg->check_cp_loss != 0u) {
        last_duty_permille = 0u;
      }
      if (cfg->recover_tier1_on_state_a != 0u && pp_invalid == 0u) {
        tier1_fault = 0u;
      }
    }

    if (cp_diode_short || (cfg->check_cp_loss != 0u && cp_invalid) || pp_invalid != 0u) {
      tier1_fault = 1u;
    }

    if (overtemp || bms.bms_fault || (bms.dc_relay_state == 2u) || (obc.obc_temp_c > 85)) {
      if (cfg->latch_permanent_fault != 0u) {
        permanent_fault = 1u;
      } else {
        tier1_fault = 1u;
      }
    }

    bool cp_loss = (cfg->check_cp_loss != 0u) && (cp_state_a || cp_invalid);
    bool gear_ok = (cfg->check_gear_p == 0u) || (vcu.gear_pos == 0u && vcu.charge_permission);
    bool fault_active = (permanent_fault != 0u) || (tier1_fault != 0u) || e2e_failsafe;

    bool cp_ok = (cfg->check_cp_loss == 0u)
      ? (last_duty_permille >= 100u)
      : (cp_state_bc && last_duty_permille >= 100u);

    /* Inlet Lock control */
    bool want_lock = !fault_active && (pp_amps_01a > 0u) && cp_ok && gear_ok;
    uint8_t locked = 1u;
    if (cfg->require_inlet_lock_for_s2 != 0u) {
      if (want_lock) {
        GPIO->BSRR = (1u << 3); /* INLET_LOCK_CMD ON */
        if (lock_cmd_active == 0u) {
          lock_cmd_active = 1u;
          lock_start_cycle = SYS->CYCLE_LO;
          lock_stalled = 0u;
        }
        locked = ((GPIO->IN & (1u << 8)) != 0u) ? 1u : 0u;
        if (locked != 0u) {
          lock_stalled = 0u;
        } else if ((SYS->CYCLE_LO - lock_start_cycle) >= 400000u) {
          lock_stalled = 1u;
        }
      } else {
        /* Staged stop: ensure OBC 0A & S2_SWITCH OFF before unlocking inlet */
        bool s2_still_on = (GPIO->OUT & (1u << 0)) != 0u;
        if (cfg->clean_stop_unlock != 0u && !last_obc_en && !s2_still_on) {
          GPIO->BSRR = (1u << (16 + 3)); /* INLET_LOCK_CMD OFF */
          lock_cmd_active = 0u;
        }
        lock_stalled = 0u;
        locked = 0u;
      }
    } else if (pp_open != 0u || cp_state_a) {
      if (cfg->clean_stop_unlock != 0u) {
        GPIO->BSRR = (1u << (16 + 3));
      }
    }

    uint16_t cp_amps_01a = cp_duty_to_current_01a(last_duty_permille);
    bool allow_charge =
      !fault_active &&
      !cp_loss &&
      gear_ok &&
      (pp_amps_01a > 0u) &&
      (cp_amps_01a > 0u) &&
      (locked != 0u) &&
      (lock_stalled == 0u);

    uint16_t target_curr = 0u;
    if (allow_charge) {
      target_curr = cp_amps_01a;
      if (pp_amps_01a < target_curr) target_curr = pp_amps_01a;
      if (bms.max_charge_current_01a < target_curr) target_curr = bms.max_charge_current_01a;
      if (cfg->dynamic_current_min == 0u) {
        if (locked_curr_init == 0u) {
          locked_curr_01a = target_curr;
          locked_curr_init = 1u;
        }
        target_curr = locked_curr_01a;
      }
    } else {
      locked_curr_init = 0u;
    }

    if (fault_active || (lock_stalled != 0u) || (!gear_ok && cp_state_bc && pp_amps_01a > 0u)) {
      GPIO->BSRR = (1u << 17) | (1u << 2); /* STATUS_LED OFF, FAULT_LED ON */
    } else {
      GPIO->BSRR = (1u << 1) | (1u << 18); /* STATUS_LED ON, FAULT_LED OFF */
    }

    if (allow_charge) {
      GPIO->BSRR = (1u << 0); /* S2_SWITCH ON */
    } else {
      GPIO->BSRR = (1u << 16); /* S2_SWITCH OFF */
    }

    now = SYS->CYCLE_LO;
    bool state_changed = !has_sent_once || (allow_charge != last_obc_en) || (target_curr != last_obc_curr);
    bool periodic_due = (uint32_t)(now - last_tx_cycle) >= 200000u;
    if (state_changed || periodic_due) {
      has_sent_once = true;
      last_tx_cycle = now;
      last_obc_en = allow_charge;
      last_obc_curr = target_curr;

      dbc_encode_evcc_obc_cmd(tx_bytes, allow_charge, target_curr);
      e2e_p5_protect(tx_bytes, 12u, E2E_DATA_ID_EVCC_OBC_CMD, &tx_ac_obc);
      bytes_to_words(tx_bytes, tx_words, 3u);
      can0_send_fd(0x210u, 9u, true, true, tx_words);

      dbc_encode_evcc_bms_cmd(
        tx_bytes,
        allow_charge ? 1u : 0u,
        allow_charge,
        bms.target_voltage_01v,
        target_curr,
        bms.pack_voltage_01v
      );
      e2e_p5_protect(tx_bytes, 12u, E2E_DATA_ID_EVCC_BMS_CMD, &tx_ac_bms);
      bytes_to_words(tx_bytes, tx_words, 3u);
      can0_send_fd(0x220u, 9u, true, true, tx_words);
    }
  }
}
`;

export function createCh5MainC(options: Ch5GoldenOptions = {}): string {
  const opts: Required<Ch5GoldenOptions> = {
    checkOvertemp: options.checkOvertemp ?? 1,
    checkGearP: options.checkGearP ?? 1,
    checkCpLoss: options.checkCpLoss ?? 1,
    enableWdt: options.enableWdt ?? 1,
    checkWdtReset: options.checkWdtReset ?? 1,
    recoverTier1OnStateA: options.recoverTier1OnStateA ?? 1,
    latchPermanentFault: options.latchPermanentFault ?? 1,
    requireInletLockForS2: options.requireInletLockForS2 ?? 1,
    dynamicCurrentMin: options.dynamicCurrentMin ?? 1,
    cleanStopUnlock: options.cleanStopUnlock ?? 1,
  };

  return `#include "evcc_app.h"

int main(void) {
  EvccAppConfig cfg = {
    ${opts.checkOvertemp}u,
    ${opts.checkGearP}u,
    ${opts.checkCpLoss}u,
    ${opts.enableWdt}u,
    ${opts.checkWdtReset}u,
    ${opts.recoverTier1OnStateA}u,
    ${opts.latchPermanentFault}u,
    ${opts.requireInletLockForS2}u,
    ${opts.dynamicCurrentMin}u,
    ${opts.cleanStopUnlock}u
  };
  evcc_app_run(&cfg);
  return 0;
}
`;
}

export function createCh5GoldenProject(options: Ch5GoldenOptions = {}): {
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
    { path: 'include/evcc_app.h', content: GOLDEN_EVCC_APP_H, mtimeSeq: 7 },
    { path: 'src/evcc_app.c', content: GOLDEN_EVCC_APP_C, mtimeSeq: 8 },
    { path: 'src/main.c', content: createCh5MainC(options), mtimeSeq: 9 },
  ];
  const buildConfig = createDefaultBuildConfiguration(baseFiles);
  const makefile = createDefaultMakefile(buildConfig);
  return {
    playerFiles: [...baseFiles, { path: 'Makefile', content: makefile, mtimeSeq: 10 }],
    buildConfig,
  };
}
