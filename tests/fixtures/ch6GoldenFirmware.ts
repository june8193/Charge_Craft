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

export const GOLDEN_MME_H = `#ifndef MME_H
#define MME_H
#include <stdint.h>

#define ETH_TYPE_HOMEPLUG_AV 0x88E1u
#define HOMEPLUG_MMV_1_1     0x01u
#define MME_MIN_FRAME_LEN    60u
#define MME_MAX_FRAME_LEN    1518u
#define MME_HEADER_OFFSET    14u
#define MME_PAYLOAD_OFFSET   19u

int mme_parse_and_build_cnf(
    const uint8_t *rx,
    uint32_t rx_len,
    const uint8_t *our_mac,
    uint8_t *tx_out,
    uint32_t *tx_len);

#endif
`;

export const GOLDEN_MME_C = `#include "mme.h"

static uint16_t read_u16_be(const uint8_t *p) {
  return ((uint16_t)p[0] << 8) | (uint16_t)p[1];
}

static uint16_t read_u16_le(const uint8_t *p) {
  return (uint16_t)p[0] | ((uint16_t)p[1] << 8);
}

static void write_u16_be(uint8_t *p, uint16_t v) {
  p[0] = (uint8_t)(v >> 8);
  p[1] = (uint8_t)(v & 0xFFu);
}

static void write_u16_le(uint8_t *p, uint16_t v) {
  p[0] = (uint8_t)(v & 0xFFu);
  p[1] = (uint8_t)(v >> 8);
}

int mme_parse_and_build_cnf(
    const uint8_t *rx,
    uint32_t rx_len,
    const uint8_t *our_mac,
    uint8_t *tx_out,
    uint32_t *tx_len) {
  if (rx_len < MME_MIN_FRAME_LEN || rx_len > MME_MAX_FRAME_LEN) return -1;

  uint16_t ethertype = read_u16_be(&rx[12]);
  if (ethertype != ETH_TYPE_HOMEPLUG_AV) return -2;

  uint8_t mmv = rx[MME_HEADER_OFFSET];
  if (mmv != HOMEPLUG_MMV_1_1) return -3;

  uint16_t mmtype = read_u16_le(&rx[15]);
  if ((mmtype & 0x0003u) != 0x0000u) return -4;

  uint16_t fmi = read_u16_le(&rx[17]);

  for (uint32_t i = 0u; i < 6u; i++) {
    tx_out[i] = rx[6u + i];
    tx_out[6u + i] = our_mac[i];
  }
  write_u16_be(&tx_out[12], ETH_TYPE_HOMEPLUG_AV);
  tx_out[14] = HOMEPLUG_MMV_1_1;
  write_u16_le(&tx_out[15], (uint16_t)((mmtype & 0xFFFCu) | 0x0001u));
  write_u16_le(&tx_out[17], fmi);

  for (uint32_t i = MME_PAYLOAD_OFFSET; i < rx_len; i++) {
    tx_out[i] = rx[i];
  }
  *tx_len = rx_len;
  return 0;
}
`;

export const GOLDEN_PLC_H = `#ifndef PLC_H
#define PLC_H
#include <stdint.h>

void plc_init(void);
int plc_send_l2(const uint8_t *frame, uint32_t len);
int plc_recv_l2(uint8_t *out_frame, uint32_t max_len);
void plc_hlc_tick(void);

#endif
`;

export const GOLDEN_PLC_C = `#include "plc.h"
#include <mcu.h>

static uint8_t s_plc_initialized = 0u;
static uint8_t s_hlc_probe_sent = 0u;
static uint8_t s_rx_buf[1520];

void plc_init(void) {
  if (s_plc_initialized != 0u) return;
  PLC0->MAC_LO = 0x00000001u;
  PLC0->MAC_HI = 0x000002CCu;
  PLC0->IER = PLC0_IER_L2_RXIE;
  PLC0->CR = PLC0_CR_EN;
  s_plc_initialized = 1u;
}

int plc_send_l2(const uint8_t *frame, uint32_t len) {
  if (len < 60u || len > 1518u) return -1;
  if ((PLC0->SR & PLC0_SR_L2_TX_FULL) != 0u) return -2;
  PLC0->TX_LEN = len;
  uint32_t words = (len + 3u) / 4u;
  for (uint32_t i = 0u; i < words; i++) {
    uint32_t base = i * 4u;
    uint32_t b0 = frame[base];
    uint32_t b1 = (base + 1u < len) ? frame[base + 1u] : 0u;
    uint32_t b2 = (base + 2u < len) ? frame[base + 2u] : 0u;
    uint32_t b3 = (base + 3u < len) ? frame[base + 3u] : 0u;
    PLC0->TX_FIFO = b0 | (b1 << 8) | (b2 << 16) | (b3 << 24);
  }
  return (int)len;
}

int plc_recv_l2(uint8_t *out_frame, uint32_t max_len) {
  if ((PLC0->SR & PLC0_SR_L2_RXNE) == 0u) return 0;
  uint32_t len = PLC0->RX_LEN;
  if (len < 60u || len > 1518u) {
    PLC0->RX_LEN = 0u;
    return -1;
  }
  uint32_t words = (len + 3u) / 4u;
  for (uint32_t i = 0u; i < words; i++) {
    uint32_t w = PLC0->RX_FIFO;
    uint32_t base = i * 4u;
    if (base < max_len) out_frame[base] = (uint8_t)(w & 0xFFu);
    if (base + 1u < len && base + 1u < max_len) out_frame[base + 1u] = (uint8_t)((w >> 8) & 0xFFu);
    if (base + 2u < len && base + 2u < max_len) out_frame[base + 2u] = (uint8_t)((w >> 16) & 0xFFu);
    if (base + 3u < len && base + 3u < max_len) out_frame[base + 3u] = (uint8_t)((w >> 24) & 0xFFu);
  }
  PLC0->ISR = PLC0_ISR_L2_RXIF;
  return (int)len;
}

void plc_hlc_tick(void) {
  plc_init();
  if (s_hlc_probe_sent == 0u) {
    uint8_t probe[60];
    for (uint32_t i = 0u; i < 60u; i++) probe[i] = 0u;
    for (uint32_t i = 0u; i < 6u; i++) probe[i] = 0xFFu;
    probe[6] = 0x02u; probe[7] = 0xCCu; probe[11] = 0x01u;
    probe[12] = 0x88u; probe[13] = 0xE1u;
    if (plc_send_l2(probe, 60u) == 60) {
      s_hlc_probe_sent = 1u;
    }
  }
  int rx_len = plc_recv_l2(s_rx_buf, sizeof(s_rx_buf));
  if (rx_len >= 60 && rx_len <= 1518) {
    plc_send_l2(s_rx_buf, (uint32_t)rx_len);
  }
}
`;

const GOLDEN_CH6_MAIN_C = `#include "can.h"
#include "dbc_matrix.h"
#include "e2e.h"
#include "plc.h"
#include <mcu.h>
#include <stdbool.h>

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
  if (permille <= 850u) return (uint16_t)((permille * 6u) / 10u);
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
  BmsStatus bms = { 3800u, 0, 4000u, 320u, 1u, false };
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
        }
      }
    }

    bool cp_state_bc = (pos_mv >= 4800 && pos_mv <= 10400);
    bool is_hlc = (last_duty_permille >= 30u && last_duty_permille <= 70u);

    if (is_hlc) {
      /* CP 5% HLC Branch: S2 remains OPEN, STATUS_LED ON, run PLC0 L2 */
      GPIO->BSRR = (1u << 16) | (1u << 1) | (1u << 18);
      plc_hlc_tick();
    } else {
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

export const GOLDEN_PLC_MME_C = `#include "mme.h"
#include "plc.h"
#include <mcu.h>

static uint8_t s_plc_initialized = 0u;
static uint8_t s_hlc_probe_sent = 0u;
static uint8_t s_rx_buf[1520];
static uint8_t s_tx_buf[1520];
static const uint8_t s_evcc_mac[6] = { 0x02u, 0xCCu, 0x00u, 0x00u, 0x00u, 0x01u };

void plc_init(void) {
  if (s_plc_initialized != 0u) return;
  PLC0->MAC_LO = 0x00000001u;
  PLC0->MAC_HI = 0x000002CCu;
  PLC0->IER = PLC0_IER_L2_RXIE;
  PLC0->CR = PLC0_CR_EN;
  s_plc_initialized = 1u;
}

int plc_send_l2(const uint8_t *frame, uint32_t len) {
  if (len < 60u || len > 1518u) return -1;
  if ((PLC0->SR & PLC0_SR_L2_TX_FULL) != 0u) return -2;
  PLC0->TX_LEN = len;
  uint32_t words = (len + 3u) / 4u;
  for (uint32_t i = 0u; i < words; i++) {
    uint32_t base = i * 4u;
    uint32_t b0 = frame[base];
    uint32_t b1 = (base + 1u < len) ? frame[base + 1u] : 0u;
    uint32_t b2 = (base + 2u < len) ? frame[base + 2u] : 0u;
    uint32_t b3 = (base + 3u < len) ? frame[base + 3u] : 0u;
    PLC0->TX_FIFO = b0 | (b1 << 8) | (b2 << 16) | (b3 << 24);
  }
  return (int)len;
}

int plc_recv_l2(uint8_t *out_frame, uint32_t max_len) {
  if ((PLC0->SR & PLC0_SR_L2_RXNE) == 0u) return 0;
  uint32_t len = PLC0->RX_LEN;
  if (len < 60u || len > 1518u) {
    PLC0->RX_LEN = 0u;
    return -1;
  }
  uint32_t words = (len + 3u) / 4u;
  for (uint32_t i = 0u; i < words; i++) {
    uint32_t w = PLC0->RX_FIFO;
    uint32_t base = i * 4u;
    if (base < max_len) out_frame[base] = (uint8_t)(w & 0xFFu);
    if (base + 1u < len && base + 1u < max_len) out_frame[base + 1u] = (uint8_t)((w >> 8) & 0xFFu);
    if (base + 2u < len && base + 2u < max_len) out_frame[base + 2u] = (uint8_t)((w >> 16) & 0xFFu);
    if (base + 3u < len && base + 3u < max_len) out_frame[base + 3u] = (uint8_t)((w >> 24) & 0xFFu);
  }
  PLC0->ISR = PLC0_ISR_L2_RXIF;
  return (int)len;
}

void plc_hlc_tick(void) {
  plc_init();
  if (s_hlc_probe_sent == 0u) {
    uint8_t probe[60];
    for (uint32_t i = 0u; i < 60u; i++) probe[i] = 0u;
    for (uint32_t i = 0u; i < 6u; i++) probe[i] = 0xFFu;
    for (uint32_t i = 0u; i < 6u; i++) probe[6u + i] = s_evcc_mac[i];
    probe[12] = 0x88u; probe[13] = 0xE1u;
    probe[14] = 0x01u;
    probe[15] = 0x64u; probe[16] = 0x60u;
    if (plc_send_l2(probe, 60u) == 60) {
      s_hlc_probe_sent = 1u;
    }
  }
  for (uint32_t q = 0u; q < 8u; q++) {
    int rx_len = plc_recv_l2(s_rx_buf, sizeof(s_rx_buf));
    if (rx_len <= 0) break;
    uint32_t tx_len = 0u;
    if (mme_parse_and_build_cnf(s_rx_buf, (uint32_t)rx_len, s_evcc_mac, s_tx_buf, &tx_len) == 0) {
      plc_send_l2(s_tx_buf, tx_len);
    }
  }
}
`;

export function createCh6GoldenProject(options?: { mmeCodec?: boolean }): {
  playerFiles: PlayerFileRecord[];
  buildConfig: BuildConfiguration;
} {
  const mmeCodec = options?.mmeCodec ?? false;
  const baseFiles: PlayerFileRecord[] = [
    { path: 'include/can.h', content: GOLDEN_CAN_H, mtimeSeq: 1 },
    { path: 'src/can.c', content: GOLDEN_CAN_C, mtimeSeq: 2 },
    { path: 'include/dbc_matrix.h', content: GOLDEN_DBC_MATRIX_H, mtimeSeq: 3 },
    { path: 'src/dbc_matrix.c', content: GOLDEN_DBC_MATRIX_C, mtimeSeq: 4 },
    { path: 'include/e2e.h', content: GOLDEN_E2E_H, mtimeSeq: 5 },
    { path: 'src/e2e.c', content: GOLDEN_E2E_C, mtimeSeq: 6 },
    ...(mmeCodec
      ? [
          { path: 'include/mme.h', content: GOLDEN_MME_H, mtimeSeq: 7 },
          { path: 'src/mme.c', content: GOLDEN_MME_C, mtimeSeq: 8 },
        ]
      : []),
    { path: 'include/plc.h', content: GOLDEN_PLC_H, mtimeSeq: 9 },
    { path: 'src/plc.c', content: mmeCodec ? GOLDEN_PLC_MME_C : GOLDEN_PLC_C, mtimeSeq: 10 },
    { path: 'src/main.c', content: GOLDEN_CH6_MAIN_C, mtimeSeq: 11 },
  ];
  const buildConfig = createDefaultBuildConfiguration(baseFiles);
  return {
    buildConfig,
    playerFiles: [
      ...baseFiles,
      { path: 'Makefile', content: createDefaultMakefile(buildConfig), mtimeSeq: 12 },
    ],
  };
}
