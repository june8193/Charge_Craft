import {
  createDefaultBuildConfiguration,
  createDefaultMakefile,
  type BuildConfiguration,
} from '../../src/core/build/BuildConfig';
import type { PlayerFileRecord } from '../../src/core/vfs/WorkspaceVfs';
import { createCh7V2gGoldenProject } from './ch7GoldenFirmware';

const GOLDEN_CH8_MAIN_C = `#include <stdint.h>
#include <stdbool.h>
#include <mcu.h>
#include <v2g_exi.h>
#include "can.h"
#include "dbc_matrix.h"
#include "e2e.h"
#include "plc.h"
#include "sdp.h"
#include "v2g.h"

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

static uint16_t pp_adc_to_amps_01a(uint32_t pp_mv, uint8_t *out_invalid) {
  *out_invalid = 0u;
  if (pp_mv >= 2800u) return 0u;
  if (pp_mv >= 1860u && pp_mv <= 2100u) return 130u;
  if (pp_mv >= 1200u && pp_mv <= 1440u) return 200u;
  if (pp_mv >= 640u && pp_mv <= 820u) return 320u;
  if (pp_mv >= 320u && pp_mv <= 470u) return 630u;
  *out_invalid = 1u;
  return 0u;
}

static uint16_t cp_duty_to_current_01a(uint32_t permille) {
  if (permille < 100u || permille > 960u) return 0u;
  if (permille <= 850u) return (uint16_t)((permille * 6u + 5u) / 10u);
  return (uint16_t)(((permille - 640u) * 25u + 5u) / 10u);
}

int main(void) {
  GPIO->DIR |= (1u << 0) | (1u << 1) | (1u << 2) | (1u << 3);
  GPIO->BSRR = (1u << 16) | (1u << 17) | (1u << 18) | (1u << 19);

  TIM0->CR = 1u;
  can0_init_heartbeat_filter(0x100u, 0x700u);

  uint32_t last_duty_permille = 0u;
  uint8_t tx_ac_obc = 0u;
  uint32_t last_tx_cycle = 0u;

  VcuStatus vcu = { 0u, true, 0u };
  BmsStatus bms = { 3800u, 0, 4000u, 320u, 0u, false };
  bool bms_rx_seen = false;
  E2eRxState e2e_vcu;
  E2eRxState e2e_bms;
  e2e_rx_init(&e2e_vcu);
  e2e_rx_init(&e2e_bms);

  CanFdMessage msg;
  uint8_t rx_bytes[64];
  uint8_t tx_bytes[12];
  uint32_t tx_words[3];

  while (1) {
    uint32_t sample_start = SYS->CYCLE_LO;
    int32_t pos_mv = -30000;
    while ((SYS->CYCLE_LO - sample_start) < 10500u) {
      int32_t v = ((int32_t)read_adc_ch(0u) - 2048) * 8;
      if (v > pos_mv) pos_mv = v;
    }

    uint32_t now = SYS->CYCLE_LO;
    if ((TIM0->IC_SR & 1u) != 0u) {
      uint32_t period = TIM0->IC_PERIOD;
      uint32_t high = TIM0->IC_HIGH;
      TIM0->IC_SR = 1u;
      if (period > 0u) {
        last_duty_permille = (high * 1000u + period / 2u) / period;
      }
    }

    uint32_t pp_mv = read_adc_ch(1u);
    uint8_t pp_invalid = 0u;
    uint16_t pp_amps_01a = pp_adc_to_amps_01a(pp_mv, &pp_invalid);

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
          bms_rx_seen = true;
        }
      }
    }

    bool cp_state_bc = (pos_mv >= 4800 && pos_mv <= 10400);
    bool is_hlc = (last_duty_permille >= 30u && last_duty_permille <= 70u);

    if (is_hlc && cp_state_bc) {
      /* CP 5% HLC Branch: run PLC0 L2 -> SLAC -> SDP -> V2G -> 500V CableCheck */
      plc_hlc_tick();

      if (v2g_has_error()) {
        GPIO->BSRR = (1u << 16) | (1u << 17) | (1u << 2);
      } else if (v2g_is_cable_check_finished()) {
        GPIO->BSRR = (1u << 0) | (1u << 1) | (1u << 18) | (1u << 3);
      } else if (v2g_is_ready()) {
        GPIO->BSRR = (1u << 3); /* Command INLET_LOCK_CMD = 1 */
        uint8_t locked = ((GPIO->IN & (1u << 8)) != 0u) ? 1u : 0u;
        if (locked != 0u && bms_rx_seen) {
          if (bms.dc_relay_state == 0u && !bms.bms_fault) {
            GPIO->BSRR = (1u << 0) | (1u << 1) | (1u << 18); /* S2 ON (State C) */
            v2g_dc_cable_check_tick(SYS->CYCLE_LO, 1u);
          } else {
            GPIO->BSRR = (1u << 16) | (1u << 17) | (1u << 2); /* S2 OFF + FAULT_LED */
            v2g_abort_session();
          }
        }
      } else {
        GPIO->BSRR = (1u << 16) | (1u << 1) | (1u << 18);
      }
    } else {
      if (!cp_state_bc) {
        last_duty_permille = 0u;
      }
      plc_hlc_unplug();
      /* CP 10~96% AC Slow Mode (non-regression) */
      bool cp_ok = cp_state_bc && (last_duty_permille >= 100u && last_duty_permille <= 960u);
      bool gear_ok = (vcu.gear_pos == 0u && vcu.charge_permission);
      bool want_lock = cp_ok && gear_ok && (pp_amps_01a > 0u) && (pp_invalid == 0u);
      if (want_lock) {
        GPIO->BSRR = (1u << 3);
      } else {
        GPIO->BSRR = (1u << (16 + 3));
      }
      uint8_t locked = ((GPIO->IN & (1u << 8)) != 0u) ? 1u : 0u;
      uint16_t cp_amps_01a = cp_duty_to_current_01a(last_duty_permille);
      bool allow_ac = want_lock && (locked != 0u) && (cp_amps_01a > 0u);
      if (allow_ac) {
        GPIO->BSRR = (1u << 0) | (1u << 1) | (1u << 18);
      } else {
        GPIO->BSRR = (1u << 16) | (1u << 17) | (1u << 18);
      }
      if ((now - last_tx_cycle) >= 50000u) {
        last_tx_cycle = now;
        uint16_t target_curr = cp_amps_01a;
        if (pp_amps_01a < target_curr) target_curr = pp_amps_01a;
        if (bms.max_charge_current_01a < target_curr) target_curr = bms.max_charge_current_01a;
        dbc_encode_evcc_obc_cmd(tx_bytes, allow_ac, allow_ac ? target_curr : 0u);
        e2e_p5_protect(tx_bytes, 12u, E2E_DATA_ID_EVCC_OBC_CMD, &tx_ac_obc);
        bytes_to_words(tx_bytes, tx_words, 3u);
        can0_send_fd(0x210u, 9u, true, true, tx_words);
      }
    }
  }
  return 0;
}
`;

export function createCh8CableCheckGoldenProject(): {
  playerFiles: PlayerFileRecord[];
  buildConfig: BuildConfiguration;
} {
  const ch7V2g = createCh7V2gGoldenProject();
  const updatedFiles = ch7V2g.playerFiles
    .filter((f) => f.path !== 'Makefile')
    .map((f) => {
      if (f.path === 'include/v2g.h') {
        return {
          ...f,
          content: f.content.replace(
            '#endif',
            `void v2g_dc_cable_check_tick(uint32_t now_cycles, uint8_t relay_open_ok);
uint8_t v2g_is_cable_check_finished(void);
void v2g_abort_session(void);

#endif`,
          ),
          mtimeSeq: f.mtimeSeq + 1,
        };
      }
      if (f.path === 'src/v2g.c') {
        const withStates = f.content
          .replace(
            '  V2G_ST_READY = 7,\n  V2G_ST_ERROR = 8\n} v2g_state_t;',
            '  V2G_ST_READY = 7,\n  V2G_ST_WAIT_CABLE_CHECK = 8,\n  V2G_ST_CABLE_CHECK_DONE = 9,\n  V2G_ST_ERROR = 10\n} v2g_state_t;',
          )
          .replace(
            'if (sdp_discovered == 0u || s_v2g_state == V2G_ST_READY || s_v2g_state == V2G_ST_ERROR) {',
            'if (sdp_discovered == 0u || s_v2g_state >= V2G_ST_READY) {',
          )
          .replace(
            'uint8_t v2g_is_ready(void) {\n  return (s_v2g_state == V2G_ST_READY) ? 1u : 0u;\n}',
            'uint8_t v2g_is_ready(void) {\n  return (s_v2g_state >= V2G_ST_READY && s_v2g_state < V2G_ST_ERROR) ? 1u : 0u;\n}',
          );
        const withCableCheck = `${withStates}

static void send_cable_check_req(uint32_t now_cycles) {
  uint8_t exi[32];
  v2g_cable_check_req_t req;
  for (uint32_t i = 0u; i < 8u; i++) req.session_id[i] = s_session_id[i];
  req.dc_ev_ready = 1u;
  req.dc_ev_error_code = 0u;
  req.ev_soc = 35u;
  int n = v2g_exi_encode_cable_check_req(&req, exi, sizeof(exi));
  s_v2g_state = V2G_ST_WAIT_CABLE_CHECK;
  v2g_send_exi(exi, n, now_cycles);
}

void v2g_dc_cable_check_tick(uint32_t now_cycles, uint8_t relay_open_ok) {
  if (s_v2g_state == V2G_ST_CABLE_CHECK_DONE || s_v2g_state == V2G_ST_ERROR) {
    return;
  }
  if (relay_open_ok == 0u) {
    v2g_close_with_error();
    return;
  }
  if (s_v2g_state == V2G_ST_READY) {
    send_cable_check_req(now_cycles);
    return;
  }
  if (s_v2g_state == V2G_ST_WAIT_CABLE_CHECK) {
    uint8_t exi[128];
    int exi_len = v2g_recv_exi(exi, sizeof(exi));
    if (exi_len > 0) {
      uint8_t mtype = 0u;
      v2g_cable_check_res_t res;
      if (v2g_exi_decode_msg_type(exi, (uint32_t)exi_len, &mtype) != 0 ||
          mtype != V2G_MSG_CABLE_CHECK_RES ||
          v2g_exi_decode_cable_check_res(exi, (uint32_t)exi_len, &res) != 0 ||
          res.response_code >= V2G_RC_FAILED ||
          res.evse_isolation_status == V2G_ISOLATION_FAULT) {
        v2g_close_with_error();
        return;
      }
      if (res.evse_processing == V2G_PROC_FINISHED &&
          res.evse_isolation_status == V2G_ISOLATION_VALID) {
        s_v2g_state = V2G_ST_CABLE_CHECK_DONE;
      } else {
        send_cable_check_req(now_cycles);
      }
      return;
    }
    if ((uint32_t)(now_cycles - s_req_tx_cycle) >= V2G_MSG_TIMEOUT_CYCLES) {
      v2g_close_with_error();
    }
  }
}

uint8_t v2g_is_cable_check_finished(void) {
  return (s_v2g_state == V2G_ST_CABLE_CHECK_DONE) ? 1u : 0u;
}

void v2g_abort_session(void) {
  if (s_v2g_state != V2G_ST_ERROR) {
    v2g_close_with_error();
  }
}
`;
        return { ...f, content: withCableCheck, mtimeSeq: f.mtimeSeq + 1 };
      }
      if (f.path === 'src/main.c') {
        return { ...f, content: GOLDEN_CH8_MAIN_C, mtimeSeq: f.mtimeSeq + 1 };
      }
      return f;
    });

  const buildConfig = createDefaultBuildConfiguration(updatedFiles);
  return {
    buildConfig,
    playerFiles: [
      ...updatedFiles,
      { path: 'Makefile', content: createDefaultMakefile(buildConfig), mtimeSeq: 40 },
    ],
  };
}

const GOLDEN_CH8_PRECHARGE_MAIN_C = GOLDEN_CH8_MAIN_C.replace(
  '  uint8_t tx_ac_obc = 0u;\n  uint32_t last_tx_cycle = 0u;',
  '  uint8_t tx_ac_obc = 0u;\n  uint8_t tx_dc_bms = 0u;\n  uint32_t last_tx_cycle = 0u;\n  uint32_t last_bms_tx_cycle = 0u;',
).replace(
  `      if (v2g_has_error()) {
        GPIO->BSRR = (1u << 16) | (1u << 17) | (1u << 2);
      } else if (v2g_is_cable_check_finished()) {
        GPIO->BSRR = (1u << 0) | (1u << 1) | (1u << 18) | (1u << 3);
      } else if (v2g_is_ready()) {`,
  `      if (v2g_has_error()) {
        GPIO->BSRR = (1u << 16) | (1u << 17) | (1u << 2);
        if ((now - last_bms_tx_cycle) >= 200000u) {
          last_bms_tx_cycle = now;
          dbc_encode_evcc_bms_cmd(tx_bytes, 1u, false, 5000u, 1250u, 0u);
          e2e_p5_protect(tx_bytes, 12u, E2E_DATA_ID_EVCC_BMS_CMD, &tx_dc_bms);
          bytes_to_words(tx_bytes, tx_words, 3u);
          can0_send_fd(0x220u, 9u, true, true, tx_words);
        }
      } else if (v2g_is_cable_check_finished()) {
        GPIO->BSRR = (1u << 0) | (1u << 1) | (1u << 18) | (1u << 3);
        uint16_t pack_v = (uint16_t)(bms.pack_voltage_01v / 10u);
        uint16_t target_v = (uint16_t)(bms.target_voltage_01v / 10u);
        uint16_t target_a = (uint16_t)(bms.max_charge_current_01a / 10u);
        if (target_a > 125u) target_a = 125u;
        uint8_t want_relay = 0u;
        v2g_dc_power_tick(
          SYS->CYCLE_LO,
          pack_v,
          target_v,
          target_a,
          (bms.dc_relay_state == 1u) ? 1u : 0u,
          &want_relay
        );
        if ((now - last_bms_tx_cycle) >= 200000u || want_relay != 0u) {
          if ((now - last_bms_tx_cycle) >= 200000u || (want_relay != 0u && bms.dc_relay_state == 0u)) {
            last_bms_tx_cycle = now;
            dbc_encode_evcc_bms_cmd(
              tx_bytes,
              1u,
              want_relay != 0u,
              5000u,
              1250u,
              (uint16_t)(v2g_get_evse_present_v() * 10u)
            );
            e2e_p5_protect(tx_bytes, 12u, E2E_DATA_ID_EVCC_BMS_CMD, &tx_dc_bms);
            bytes_to_words(tx_bytes, tx_words, 3u);
            can0_send_fd(0x220u, 9u, true, true, tx_words);
          }
        }
      } else if (v2g_is_ready()) {`,
);

export function createCh8PreChargeGoldenProject(): {
  playerFiles: PlayerFileRecord[];
  buildConfig: BuildConfiguration;
} {
  const ch8CableCheck = createCh8CableCheckGoldenProject();
  const updatedFiles = ch8CableCheck.playerFiles
    .filter((f) => f.path !== 'Makefile')
    .map((f) => {
      if (f.path === 'include/v2g.h') {
        return {
          ...f,
          content: f.content.replace(
            '#endif',
            `void v2g_dc_power_tick(
  uint32_t now_cycles,
  uint16_t pack_v,
  uint16_t target_v,
  uint16_t target_a,
  uint8_t dc_relay_closed,
  uint8_t *out_want_relay_close
);
uint16_t v2g_get_evse_present_v(void);

#endif`,
          ),
          mtimeSeq: f.mtimeSeq + 1,
        };
      }
      if (f.path === 'src/v2g.c') {
        const withStates = f.content
          .replace(
            '  V2G_ST_CABLE_CHECK_DONE = 9,\n  V2G_ST_ERROR = 10\n} v2g_state_t;',
            `  V2G_ST_CABLE_CHECK_DONE = 9,
  V2G_ST_PRECHARGE_TX = 10,
  V2G_ST_WAIT_PRECHARGE = 11,
  V2G_ST_PRECHARGE_MATCHED = 12,
  V2G_ST_WAIT_POWER_DELIVERY = 13,
  V2G_ST_CURRENT_DEMAND = 14,
  V2G_ST_WAIT_CURRENT_DEMAND = 15,
  V2G_ST_ERROR = 16
} v2g_state_t;`,
          )
          .replace(
            'uint8_t v2g_is_cable_check_finished(void) {\n  return (s_v2g_state == V2G_ST_CABLE_CHECK_DONE) ? 1u : 0u;\n}',
            'uint8_t v2g_is_cable_check_finished(void) {\n  return (s_v2g_state >= V2G_ST_CABLE_CHECK_DONE && s_v2g_state < V2G_ST_ERROR) ? 1u : 0u;\n}',
          );

        const withPreCharge = `${withStates}

#define V2G_PRECHARGE_TIMEOUT_CYCLES 70000000u
static uint32_t s_precharge_start_cycle = 0u;
static uint8_t s_precharge_started = 0u;
static uint16_t s_evse_present_v = 0u;
static uint8_t s_want_relay_close = 0u;

static void send_precharge_req(uint32_t now_cycles, uint16_t pack_v) {
  uint8_t exi[32];
  v2g_pre_charge_req_t req;
  for (uint32_t i = 0u; i < 8u; i++) req.session_id[i] = s_session_id[i];
  req.dc_ev_ready = 1u;
  req.dc_ev_error_code = 0u;
  req.ev_soc = 35u;
  req.ev_target_voltage_v = pack_v;
  req.ev_target_current_a = 2u;
  int n = v2g_exi_encode_pre_charge_req(&req, exi, sizeof(exi));
  s_v2g_state = V2G_ST_WAIT_PRECHARGE;
  v2g_send_exi(exi, n, now_cycles);
}

static void send_power_delivery_start(uint32_t now_cycles) {
  uint8_t exi[32];
  v2g_power_delivery_req_t req;
  for (uint32_t i = 0u; i < 8u; i++) req.session_id[i] = s_session_id[i];
  req.charge_progress = 0u;
  req.dc_ev_ready = 1u;
  req.dc_ev_error_code = 0u;
  req.ev_soc = 35u;
  int n = v2g_exi_encode_power_delivery_req(&req, exi, sizeof(exi));
  s_v2g_state = V2G_ST_WAIT_POWER_DELIVERY;
  v2g_send_exi(exi, n, now_cycles);
}

static void send_current_demand_req(uint32_t now_cycles, uint16_t target_v, uint16_t target_a) {
  uint8_t exi[32];
  v2g_current_demand_req_t req;
  for (uint32_t i = 0u; i < 8u; i++) req.session_id[i] = s_session_id[i];
  req.dc_ev_ready = 1u;
  req.dc_ev_error_code = 0u;
  req.ev_soc = 36u;
  req.ev_target_voltage_v = target_v;
  req.ev_target_current_a = target_a;
  req.ev_max_voltage_limit_v = 500u;
  req.ev_max_current_limit_a = 125u;
  req.charging_complete = 0u;
  int n = v2g_exi_encode_current_demand_req(&req, exi, sizeof(exi));
  s_v2g_state = V2G_ST_WAIT_CURRENT_DEMAND;
  v2g_send_exi(exi, n, now_cycles);
}

uint16_t v2g_get_evse_present_v(void) {
  return s_evse_present_v;
}

void v2g_dc_power_tick(
  uint32_t now_cycles,
  uint16_t pack_v,
  uint16_t target_v,
  uint16_t target_a,
  uint8_t dc_relay_closed,
  uint8_t *out_want_relay_close
) {
  if (out_want_relay_close) {
    *out_want_relay_close = s_want_relay_close;
  }
  if (s_v2g_state == V2G_ST_ERROR) {
    s_want_relay_close = 0u;
    if (out_want_relay_close) *out_want_relay_close = 0u;
    return;
  }
  if (s_v2g_state == V2G_ST_CABLE_CHECK_DONE) {
    s_precharge_start_cycle = now_cycles;
    s_precharge_started = 1u;
    s_want_relay_close = 0u;
    send_precharge_req(now_cycles, pack_v);
    return;
  }
  if (s_v2g_state == V2G_ST_WAIT_PRECHARGE) {
    if (s_precharge_started != 0u &&
        (uint32_t)(now_cycles - s_precharge_start_cycle) >= V2G_PRECHARGE_TIMEOUT_CYCLES) {
      s_want_relay_close = 0u;
      if (out_want_relay_close) *out_want_relay_close = 0u;
      v2g_close_with_error();
      return;
    }
    uint8_t exi[128];
    int exi_len = v2g_recv_exi(exi, sizeof(exi));
    if (exi_len > 0) {
      uint8_t mtype = 0u;
      v2g_pre_charge_res_t res;
      if (v2g_exi_decode_msg_type(exi, (uint32_t)exi_len, &mtype) != 0 ||
          mtype != V2G_MSG_PRE_CHARGE_RES ||
          v2g_exi_decode_pre_charge_res(exi, (uint32_t)exi_len, &res) != 0 ||
          res.response_code >= V2G_RC_FAILED) {
        s_want_relay_close = 0u;
        v2g_close_with_error();
        return;
      }
      s_evse_present_v = res.evse_present_voltage_v;
      uint16_t diff_v = (s_evse_present_v > pack_v)
        ? (uint16_t)(s_evse_present_v - pack_v)
        : (uint16_t)(pack_v - s_evse_present_v);
      if (diff_v <= 20u) {
        s_want_relay_close = 1u;
        if (out_want_relay_close) *out_want_relay_close = 1u;
        s_v2g_state = V2G_ST_PRECHARGE_MATCHED;
      } else {
        send_precharge_req(now_cycles, pack_v);
      }
      return;
    }
    if ((uint32_t)(now_cycles - s_req_tx_cycle) >= V2G_MSG_TIMEOUT_CYCLES) {
      s_want_relay_close = 0u;
      v2g_close_with_error();
    }
    return;
  }
  if (s_v2g_state == V2G_ST_PRECHARGE_MATCHED) {
    s_want_relay_close = 1u;
    if (out_want_relay_close) *out_want_relay_close = 1u;
    if (dc_relay_closed != 0u) {
      send_power_delivery_start(now_cycles);
    }
    return;
  }
  if (s_v2g_state == V2G_ST_WAIT_POWER_DELIVERY) {
    uint8_t exi[128];
    int exi_len = v2g_recv_exi(exi, sizeof(exi));
    if (exi_len > 0) {
      uint8_t mtype = 0u;
      v2g_power_delivery_res_t res;
      if (v2g_exi_decode_msg_type(exi, (uint32_t)exi_len, &mtype) != 0 ||
          mtype != V2G_MSG_POWER_DELIVERY_RES ||
          v2g_exi_decode_power_delivery_res(exi, (uint32_t)exi_len, &res) != 0 ||
          res.response_code >= V2G_RC_FAILED) {
        s_want_relay_close = 0u;
        v2g_close_with_error();
        return;
      }
      send_current_demand_req(now_cycles, target_v, target_a);
      return;
    }
    if ((uint32_t)(now_cycles - s_req_tx_cycle) >= V2G_MSG_TIMEOUT_CYCLES) {
      s_want_relay_close = 0u;
      v2g_close_with_error();
    }
    return;
  }
  if (s_v2g_state == V2G_ST_WAIT_CURRENT_DEMAND) {
    uint8_t exi[128];
    int exi_len = v2g_recv_exi(exi, sizeof(exi));
    if (exi_len > 0) {
      uint8_t mtype = 0u;
      v2g_current_demand_res_t res;
      if (v2g_exi_decode_msg_type(exi, (uint32_t)exi_len, &mtype) != 0 ||
          mtype != V2G_MSG_CURRENT_DEMAND_RES ||
          v2g_exi_decode_current_demand_res(exi, (uint32_t)exi_len, &res) != 0 ||
          res.response_code >= V2G_RC_FAILED) {
        s_want_relay_close = 0u;
        v2g_close_with_error();
        return;
      }
      s_evse_present_v = res.evse_present_voltage_v;
      send_current_demand_req(now_cycles, target_v, target_a);
      return;
    }
    if ((uint32_t)(now_cycles - s_req_tx_cycle) >= V2G_MSG_TIMEOUT_CYCLES) {
      s_want_relay_close = 0u;
      v2g_close_with_error();
    }
  }
}
`;
        return { ...f, content: withPreCharge, mtimeSeq: f.mtimeSeq + 1 };
      }
      if (f.path === 'src/main.c') {
        return { ...f, content: GOLDEN_CH8_PRECHARGE_MAIN_C, mtimeSeq: f.mtimeSeq + 1 };
      }
      return f;
    });

  const buildConfig = createDefaultBuildConfiguration(updatedFiles);
  return {
    buildConfig,
    playerFiles: [
      ...updatedFiles,
      { path: 'Makefile', content: createDefaultMakefile(buildConfig), mtimeSeq: 50 },
    ],
  };
}

const GOLDEN_CH8_SHUTDOWN_MAIN_C = GOLDEN_CH8_PRECHARGE_MAIN_C
  .replace(
    '  bool bms_rx_seen = false;',
    '  bool bms_rx_seen = false;\n  bool dc_power_active = false;\n  bool dc_fault_latch = false;',
  )
  .replace(
    '    uint32_t pp_mv = read_adc_ch(1u);\n    uint8_t pp_invalid = 0u;\n    uint16_t pp_amps_01a = pp_adc_to_amps_01a(pp_mv, &pp_invalid);',
    '    uint32_t pp_mv = read_adc_ch(1u);\n    uint8_t pp_invalid = 0u;\n    uint16_t pp_amps_01a = pp_adc_to_amps_01a(pp_mv, &pp_invalid);\n    uint32_t temp_adc = read_adc_ch(3u);\n    bool inlet_overtemp = (temp_adc > 2200u);',
  )
  .replace(
    `      } else if (msg.id == 0x120u) {
        if (e2e_p5_check(rx_bytes, byte_len, E2E_DATA_ID_BMS_STATUS, now, &e2e_bms)) {
          dbc_decode_bms_status(rx_bytes, &bms);
          bms_rx_seen = true;
        }
      }`,
    `      } else if (msg.id == 0x120u) {
        if (e2e_p5_check(rx_bytes, byte_len, E2E_DATA_ID_BMS_STATUS, now, &e2e_bms)) {
          dbc_decode_bms_status(rx_bytes, &bms);
          bms_rx_seen = true;
        } else if (dc_power_active && e2e_bms.err_count >= 2u) {
          dc_fault_latch = true;
        }
      }`,
  )
  .replace(
    `    bool cp_state_bc = (pos_mv >= 4800 && pos_mv <= 10400);
    bool is_hlc = (last_duty_permille >= 30u && last_duty_permille <= 70u);

    if (is_hlc && cp_state_bc) {`,
    `    bool cp_state_bc = (pos_mv >= 4800 && pos_mv <= 10400);
    bool is_hlc = (last_duty_permille >= 30u && last_duty_permille <= 70u);

    if (dc_power_active && (!cp_state_bc || inlet_overtemp || (e2e_bms.err_count >= 2u))) {
      dc_fault_latch = true;
    }

    if (dc_fault_latch) {
      v2g_abort_session();
      GPIO->BSRR = (1u << 16) | (1u << 17) | (1u << 2); /* S2 OFF + STATUS OFF + FAULT_LED ON */
      if ((now - last_bms_tx_cycle) >= 200000u || bms.dc_relay_state != 0u) {
        last_bms_tx_cycle = now;
        dbc_encode_evcc_bms_cmd(tx_bytes, 1u, false, 5000u, 1250u, 0u);
        e2e_p5_protect(tx_bytes, 12u, E2E_DATA_ID_EVCC_BMS_CMD, &tx_dc_bms);
        bytes_to_words(tx_bytes, tx_words, 3u);
        can0_send_fd(0x220u, 9u, true, true, tx_words);
      }
    } else if (is_hlc && cp_state_bc) {`,
  )
  .replace(
    `      } else if (v2g_is_cable_check_finished()) {
        GPIO->BSRR = (1u << 0) | (1u << 1) | (1u << 18) | (1u << 3);
        uint16_t pack_v = (uint16_t)(bms.pack_voltage_01v / 10u);
        uint16_t target_v = (uint16_t)(bms.target_voltage_01v / 10u);
        uint16_t target_a = (uint16_t)(bms.max_charge_current_01a / 10u);
        if (target_a > 125u) target_a = 125u;
        uint8_t want_relay = 0u;
        v2g_dc_power_tick(
          SYS->CYCLE_LO,
          pack_v,
          target_v,
          target_a,
          (bms.dc_relay_state == 1u) ? 1u : 0u,
          &want_relay
        );
        if ((now - last_bms_tx_cycle) >= 200000u || want_relay != 0u) {
          if ((now - last_bms_tx_cycle) >= 200000u || (want_relay != 0u && bms.dc_relay_state == 0u)) {
            last_bms_tx_cycle = now;
            dbc_encode_evcc_bms_cmd(
              tx_bytes,
              1u,
              want_relay != 0u,
              5000u,
              1250u,
              (uint16_t)(v2g_get_evse_present_v() * 10u)
            );
            e2e_p5_protect(tx_bytes, 12u, E2E_DATA_ID_EVCC_BMS_CMD, &tx_dc_bms);
            bytes_to_words(tx_bytes, tx_words, 3u);
            can0_send_fd(0x220u, 9u, true, true, tx_words);
          }
        }`,
    `      } else if (v2g_is_cable_check_finished()) {
        dc_power_active = true;
        uint16_t pack_v = (uint16_t)(bms.pack_voltage_01v / 10u);
        uint16_t target_v = (uint16_t)(bms.target_voltage_01v / 10u);
        uint16_t target_a = (uint16_t)(bms.max_charge_current_01a / 10u);
        if (target_a > 125u) target_a = 125u;
        uint8_t want_relay = 0u;
        uint8_t want_s2 = 1u;
        uint8_t want_unlock = 0u;
        v2g_dc_shutdown_tick(
          SYS->CYCLE_LO,
          pack_v,
          target_v,
          target_a,
          bms.pack_current_01a,
          (bms.dc_relay_state == 1u) ? 1u : 0u,
          (!vcu.charge_permission) ? 1u : 0u,
          &want_relay,
          &want_s2,
          &want_unlock
        );
        if (v2g_has_error()) {
          dc_fault_latch = true;
          GPIO->BSRR = (1u << 16) | (1u << 17) | (1u << 2);
        } else {
          uint32_t bsrr = (want_s2 != 0u) ? ((1u << 0) | (1u << 1) | (1u << 18)) : ((1u << 16) | (1u << 17) | (1u << 18));
          bsrr |= (want_unlock != 0u) ? (1u << (16 + 3)) : (1u << 3);
          GPIO->BSRR = bsrr;
        }
        bool relay_changed = ((want_relay != 0u) != (bms.dc_relay_state != 0u));
        if ((now - last_bms_tx_cycle) >= 200000u || relay_changed) {
          last_bms_tx_cycle = now;
          dbc_encode_evcc_bms_cmd(
            tx_bytes,
            1u,
            want_relay != 0u,
            5000u,
            1250u,
            (uint16_t)(v2g_get_evse_present_v() * 10u)
          );
          e2e_p5_protect(tx_bytes, 12u, E2E_DATA_ID_EVCC_BMS_CMD, &tx_dc_bms);
          bytes_to_words(tx_bytes, tx_words, 3u);
          can0_send_fd(0x220u, 9u, true, true, tx_words);
        }`,
  );

export function createCh8ShutdownGoldenProject(): {
  playerFiles: PlayerFileRecord[];
  buildConfig: BuildConfiguration;
} {
  const ch8PreCharge = createCh8PreChargeGoldenProject();
  const updatedFiles = ch8PreCharge.playerFiles
    .filter((f) => f.path !== 'Makefile')
    .map((f) => {
      if (f.path === 'include/v2g.h') {
        return {
          ...f,
          content: f.content.replace(
            '#endif',
            `void v2g_dc_shutdown_tick(
  uint32_t now_cycles,
  uint16_t pack_v,
  uint16_t target_v,
  uint16_t target_a,
  int16_t pack_current_01a,
  uint8_t dc_relay_closed,
  uint8_t stop_requested,
  uint8_t *out_want_relay_close,
  uint8_t *out_want_s2_on,
  uint8_t *out_want_inlet_unlock
);

#endif`,
          ),
          mtimeSeq: f.mtimeSeq + 1,
        };
      }
      if (f.path === 'src/v2g.c') {
        const withStates = f.content
          .replace(
            '  V2G_ST_ERROR = 16\n} v2g_state_t;',
            `  V2G_ST_WAIT_POWER_STOP = 16,
  V2G_ST_WAIT_ZERO_CURRENT = 17,
  V2G_ST_WAIT_WELDING_DETECTION = 18,
  V2G_ST_WAIT_SESSION_STOP = 19,
  V2G_ST_SESSION_DONE = 20,
  V2G_ST_ERROR = 21
} v2g_state_t;`,
          );

        const withShutdown = `${withStates}

#define V2G_WELDING_TIMEOUT_CYCLES 15000000u
static uint32_t s_weld_start_cycle = 0u;
static uint8_t s_want_s2_on = 1u;
static uint8_t s_want_inlet_unlock = 0u;

static void send_power_delivery_stop(uint32_t now_cycles) {
  uint8_t exi[32];
  v2g_power_delivery_req_t req;
  for (uint32_t i = 0u; i < 8u; i++) req.session_id[i] = s_session_id[i];
  req.charge_progress = 1u; /* Stop */
  req.dc_ev_ready = 1u;
  req.dc_ev_error_code = 0u;
  req.ev_soc = 36u;
  int n = v2g_exi_encode_power_delivery_req(&req, exi, sizeof(exi));
  s_v2g_state = V2G_ST_WAIT_POWER_STOP;
  v2g_send_exi(exi, n, now_cycles);
}

static void send_welding_detection_req(uint32_t now_cycles) {
  uint8_t exi[32];
  v2g_welding_detection_req_t req;
  for (uint32_t i = 0u; i < 8u; i++) req.session_id[i] = s_session_id[i];
  req.dc_ev_ready = 1u;
  req.dc_ev_error_code = 0u;
  req.ev_soc = 36u;
  int n = v2g_exi_encode_welding_detection_req(&req, exi, sizeof(exi));
  s_v2g_state = V2G_ST_WAIT_WELDING_DETECTION;
  v2g_send_exi(exi, n, now_cycles);
}

static void send_session_stop_req(uint32_t now_cycles) {
  uint8_t exi[32];
  v2g_session_stop_req_t req;
  for (uint32_t i = 0u; i < 8u; i++) req.session_id[i] = s_session_id[i];
  req.charging_session = 0u; /* Terminate */
  int n = v2g_exi_encode_session_stop_req(&req, exi, sizeof(exi));
  s_v2g_state = V2G_ST_WAIT_SESSION_STOP;
  v2g_send_exi(exi, n, now_cycles);
}

void v2g_dc_shutdown_tick(
  uint32_t now_cycles,
  uint16_t pack_v,
  uint16_t target_v,
  uint16_t target_a,
  int16_t pack_current_01a,
  uint8_t dc_relay_closed,
  uint8_t stop_requested,
  uint8_t *out_want_relay_close,
  uint8_t *out_want_s2_on,
  uint8_t *out_want_inlet_unlock
) {
  if (s_v2g_state <= V2G_ST_WAIT_CURRENT_DEMAND) {
    if (stop_requested != 0u && s_v2g_state == V2G_ST_WAIT_CURRENT_DEMAND) {
      uint8_t exi[128];
      int exi_len = v2g_recv_exi(exi, sizeof(exi));
      if (exi_len > 0) {
        s_want_s2_on = 1u;
        s_want_inlet_unlock = 0u;
        send_power_delivery_stop(now_cycles);
      } else if ((uint32_t)(now_cycles - s_req_tx_cycle) >= V2G_MSG_TIMEOUT_CYCLES) {
        s_want_relay_close = 0u;
        s_want_s2_on = 0u;
        v2g_close_with_error();
      }
    } else {
      v2g_dc_power_tick(now_cycles, pack_v, target_v, target_a, dc_relay_closed, &s_want_relay_close);
      s_want_s2_on = 1u;
      s_want_inlet_unlock = 0u;
    }
  } else if (s_v2g_state == V2G_ST_WAIT_POWER_STOP) {
    uint8_t exi[128];
    int exi_len = v2g_recv_exi(exi, sizeof(exi));
    if (exi_len > 0) {
      uint8_t mtype = 0u;
      v2g_power_delivery_res_t res;
      if (v2g_exi_decode_msg_type(exi, (uint32_t)exi_len, &mtype) != 0 ||
          mtype != V2G_MSG_POWER_DELIVERY_RES ||
          v2g_exi_decode_power_delivery_res(exi, (uint32_t)exi_len, &res) != 0 ||
          res.response_code >= V2G_RC_FAILED) {
        s_want_relay_close = 0u;
        s_want_s2_on = 0u;
        v2g_close_with_error();
      } else {
        s_v2g_state = V2G_ST_WAIT_ZERO_CURRENT;
      }
    } else if ((uint32_t)(now_cycles - s_req_tx_cycle) >= V2G_MSG_TIMEOUT_CYCLES) {
      s_want_relay_close = 0u;
      s_want_s2_on = 0u;
      v2g_close_with_error();
    }
  } else if (s_v2g_state == V2G_ST_WAIT_ZERO_CURRENT) {
    if (pack_current_01a < 50 && pack_current_01a > -50) {
      s_want_relay_close = 0u;
      s_want_s2_on = 0u;
      s_weld_start_cycle = now_cycles;
      send_welding_detection_req(now_cycles);
    }
  } else if (s_v2g_state == V2G_ST_WAIT_WELDING_DETECTION) {
    s_want_relay_close = 0u;
    s_want_s2_on = 0u;
    uint8_t exi[128];
    int exi_len = v2g_recv_exi(exi, sizeof(exi));
    if (exi_len > 0) {
      uint8_t mtype = 0u;
      v2g_welding_detection_res_t res;
      if (v2g_exi_decode_msg_type(exi, (uint32_t)exi_len, &mtype) != 0 ||
          mtype != V2G_MSG_WELDING_DETECTION_RES ||
          v2g_exi_decode_welding_detection_res(exi, (uint32_t)exi_len, &res) != 0 ||
          res.response_code >= V2G_RC_FAILED) {
        v2g_close_with_error();
      } else {
        s_evse_present_v = res.evse_present_voltage_v;
        if (s_evse_present_v < 60u) {
          s_want_inlet_unlock = 1u;
          send_session_stop_req(now_cycles);
        } else if ((uint32_t)(now_cycles - s_weld_start_cycle) >= V2G_WELDING_TIMEOUT_CYCLES) {
          s_want_inlet_unlock = 0u;
          v2g_close_with_error();
        } else {
          send_welding_detection_req(now_cycles);
        }
      }
    } else if ((uint32_t)(now_cycles - s_req_tx_cycle) >= V2G_MSG_TIMEOUT_CYCLES) {
      v2g_close_with_error();
    }
  } else if (s_v2g_state == V2G_ST_WAIT_SESSION_STOP) {
    uint8_t exi[128];
    int exi_len = v2g_recv_exi(exi, sizeof(exi));
    if (exi_len > 0) {
      s_v2g_state = V2G_ST_SESSION_DONE;
      PLC0->TCP_CMD = PLC0_TCP_CMD_CLOSE;
    } else if ((uint32_t)(now_cycles - s_req_tx_cycle) >= V2G_MSG_TIMEOUT_CYCLES) {
      v2g_close_with_error();
    }
  } else if (s_v2g_state == V2G_ST_SESSION_DONE) {
    s_want_relay_close = 0u;
    s_want_s2_on = 0u;
    s_want_inlet_unlock = 1u;
  }

  if (out_want_relay_close) *out_want_relay_close = s_want_relay_close;
  if (out_want_s2_on) *out_want_s2_on = s_want_s2_on;
  if (out_want_inlet_unlock) *out_want_inlet_unlock = s_want_inlet_unlock;
}
`;
        return { ...f, content: withShutdown, mtimeSeq: f.mtimeSeq + 1 };
      }
      if (f.path === 'src/main.c') {
        return { ...f, content: GOLDEN_CH8_SHUTDOWN_MAIN_C, mtimeSeq: f.mtimeSeq + 1 };
      }
      return f;
    });

  const buildConfig = createDefaultBuildConfiguration(updatedFiles);
  return {
    buildConfig,
    playerFiles: [
      ...updatedFiles,
      { path: 'Makefile', content: createDefaultMakefile(buildConfig), mtimeSeq: 60 },
    ],
  };
}
