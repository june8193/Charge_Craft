import {
  applyStageStarterFiles,
  createDefaultBuildConfiguration,
  createDefaultMakefile,
  ensureStage4Makefile,
  type BuildConfiguration,
} from '../../src/core/build/BuildConfig';
import { STAGE_B5_STARTER_FILES } from '../../src/core/starter/starterFiles';
import type { PlayerFileRecord } from '../../src/core/vfs/WorkspaceVfs';
import {
  createCh6GoldenProject,
} from './ch6GoldenFirmware';

export const GOLDEN_SDP_H = `#ifndef SDP_H
#define SDP_H

#include <stdint.h>

void sdp_init(void);
void sdp_on_unplug(void);
void sdp_tick(uint32_t now_cycles, int link_up);
void sdp_on_rx_frame(const uint8_t *rx, uint32_t rx_len);
uint8_t sdp_is_discovered(void);

#endif
`;

export const GOLDEN_SDP_C = `#include "sdp.h"
#include "plc.h"
#include <mcu.h>

#define SDP_RETRY_CYCLES 2500000u

static uint8_t s_sdp_discovered = 0u;
static uint8_t s_sdp_sent = 0u;
static uint32_t s_sdp_last_tx_cycle = 0u;

static const uint8_t s_evcc_mac[6] = {0x02u, 0xCCu, 0x00u, 0x00u, 0x00u, 0x01u};
static const uint8_t s_all_nodes_mac[6] = {0x33u, 0x33u, 0x00u, 0x00u, 0x00u, 0x01u};
static const uint8_t s_evcc_ipv6[16] = {
  0xFEu, 0x80u, 0x00u, 0x00u, 0x00u, 0x00u, 0x00u, 0x00u,
  0x00u, 0xCCu, 0x00u, 0xFFu, 0xFEu, 0x00u, 0x00u, 0x01u
};
static const uint8_t s_all_nodes_ipv6[16] = {
  0xFFu, 0x02u, 0x00u, 0x00u, 0x00u, 0x00u, 0x00u, 0x00u,
  0x00u, 0x00u, 0x00u, 0x00u, 0x00u, 0x00u, 0x00u, 0x01u
};

static uint16_t ipv6_udp_checksum(
    const uint8_t *src_ip,
    const uint8_t *dst_ip,
    const uint8_t *udp,
    uint16_t udp_len) {
  uint32_t sum = 0u;
  for (uint16_t i = 0u; i < 16u; i += 2u) {
    sum += ((uint32_t)src_ip[i] << 8) | (uint32_t)src_ip[i + 1u];
    sum += ((uint32_t)dst_ip[i] << 8) | (uint32_t)dst_ip[i + 1u];
  }
  sum += (uint32_t)udp_len;
  sum += 17u;
  for (uint16_t i = 0u; i + 1u < udp_len; i += 2u) {
    sum += ((uint32_t)udp[i] << 8) | (uint32_t)udp[i + 1u];
  }
  if ((udp_len & 1u) != 0u) {
    sum += (uint32_t)udp[udp_len - 1u] << 8;
  }
  while ((sum >> 16) != 0u) {
    sum = (sum & 0xFFFFu) + (sum >> 16);
  }
  return (uint16_t)(~sum & 0xFFFFu);
}

static void send_sdp_request(uint32_t now_cycles) {
  uint8_t tx[72];
  for (uint32_t i = 0u; i < 72u; i++) tx[i] = 0u;

  for (uint32_t i = 0u; i < 6u; i++) {
    tx[i] = s_all_nodes_mac[i];
    tx[6u + i] = s_evcc_mac[i];
  }
  tx[12] = 0x86u;
  tx[13] = 0xDDu;

  /* IPv6 Header (40B at offset 14) */
  tx[14] = 0x60u;
  tx[18] = 0x00u;
  tx[19] = 18u; /* UDP(8) + V2GTP(8) + SDP(2) */
  tx[20] = 17u; /* UDP */
  tx[21] = 64u;
  for (uint32_t i = 0u; i < 16u; i++) {
    tx[22u + i] = s_evcc_ipv6[i];
    tx[38u + i] = s_all_nodes_ipv6[i];
  }

  /* UDP Header (8B at offset 54) */
  tx[54] = 0xC0u;
  tx[55] = 0x00u; /* Src port 49152 */
  tx[56] = 0x3Bu;
  tx[57] = 0x0Eu; /* Dst port 15118 */
  tx[58] = 0x00u;
  tx[59] = 18u;

  /* V2GTP Header (8B at offset 62) */
  tx[62] = 0x01u;
  tx[63] = 0xFEu;
  tx[64] = 0x90u;
  tx[65] = 0x00u;
  tx[69] = 0x02u;

  /* SDP Request (2B at offset 70) */
  tx[70] = 0x10u; /* No TLS / EIM */
  tx[71] = 0x00u; /* TCP */

  uint16_t csum = ipv6_udp_checksum(&tx[22], &tx[38], &tx[54], 18u);
  if (csum == 0u) csum = 0xFFFFu;
  tx[60] = (uint8_t)((csum >> 8) & 0xFFu);
  tx[61] = (uint8_t)(csum & 0xFFu);

  plc_send_l2(tx, 72u);
  s_sdp_sent = 1u;
  s_sdp_last_tx_cycle = now_cycles;
}

void sdp_init(void) {
  s_sdp_discovered = 0u;
  s_sdp_sent = 0u;
  s_sdp_last_tx_cycle = 0u;
}

void sdp_on_unplug(void) {
  sdp_init();
}

void sdp_tick(uint32_t now_cycles, int link_up) {
  if (!link_up) {
    sdp_init();
    return;
  }
  if (s_sdp_discovered != 0u) {
    return;
  }
  if (s_sdp_sent == 0u || (now_cycles - s_sdp_last_tx_cycle) >= SDP_RETRY_CYCLES) {
    send_sdp_request(now_cycles);
  }
}

void sdp_on_rx_frame(const uint8_t *rx, uint32_t rx_len) {
  if (rx_len < 90u) return;
  if (rx[12] != 0x86u || rx[13] != 0xDDu) return;
  if ((rx[14] >> 4) != 6u || rx[20] != 17u) return;

  uint16_t udp_len = (uint16_t)(((uint16_t)rx[58] << 8) | rx[59]);
  uint16_t udp_csum = (uint16_t)(((uint16_t)rx[60] << 8) | rx[61]);
  if (udp_len < 36u || (54u + udp_len) > rx_len || udp_csum == 0u) return;
  if (ipv6_udp_checksum(&rx[22], &rx[38], &rx[54], udp_len) != 0u) return;

  /* V2GTP header check: Version=0x01, Inverse=0xFE, PayloadType=0x9001, Length=20 */
  if (rx[62] != 0x01u || rx[63] != 0xFEu) return;
  uint16_t ptype = (uint16_t)(((uint16_t)rx[64] << 8) | rx[65]);
  if (ptype != 0x9001u) return;
  uint32_t plen = ((uint32_t)rx[66] << 24) | ((uint32_t)rx[67] << 16) |
                  ((uint32_t)rx[68] << 8) | (uint32_t)rx[69];
  if (plen != 20u) return;

  const uint8_t *p = &rx[70];
  for (uint32_t i = 0u; i < 4u; i++) {
    PLC0->TCP_PEER_IP[i] =
        ((uint32_t)p[i * 4u] << 24) | ((uint32_t)p[i * 4u + 1u] << 16) |
        ((uint32_t)p[i * 4u + 2u] << 8) | (uint32_t)p[i * 4u + 3u];
  }
  PLC0->TCP_PEER_PORT = ((uint32_t)p[16] << 8) | (uint32_t)p[17];
  s_sdp_discovered = 1u;
}

uint8_t sdp_is_discovered(void) {
  return s_sdp_discovered;
}
`;

export const GOLDEN_PLC_SDP_C = `#include "plc.h"
#include "slac.h"
#include "sdp.h"
#include <mcu.h>

static uint8_t s_plc_initialized = 0u;
static uint8_t s_rx_buf[256];
static const uint8_t s_evcc_mac[6] = {0x02u, 0xCCu, 0x00u, 0x00u, 0x00u, 0x01u};

void plc_init(void) {
  if (s_plc_initialized != 0u) {
    return;
  }
  PLC0->MAC_LO = 0x00000001u;
  PLC0->MAC_HI = 0x000002CCu;
  PLC0->CR = PLC0_CR_EN;
  slac_init();
  sdp_init();
  s_plc_initialized = 1u;
}

int plc_send_l2(const uint8_t *frame, uint32_t len) {
  if (len < 60u || len > 1518u) return -1;
  if ((PLC0->SR & PLC0_SR_L2_TX_FULL) != 0u) return -1;
  PLC0->TX_LEN = len;
  uint32_t words = (len + 3u) / 4u;
  for (uint32_t i = 0u; i < words; i++) {
    uint32_t base = i * 4u;
    uint32_t w = (uint32_t)frame[base];
    if (base + 1u < len) w |= ((uint32_t)frame[base + 1u] << 8);
    if (base + 2u < len) w |= ((uint32_t)frame[base + 2u] << 16);
    if (base + 3u < len) w |= ((uint32_t)frame[base + 3u] << 24);
    PLC0->TX_FIFO = w;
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
  for (uint32_t q = 0u; q < 8u; q++) {
    int rx_len = plc_recv_l2(s_rx_buf, sizeof(s_rx_buf));
    if (rx_len <= 0) break;
    slac_on_rx_frame(s_rx_buf, (uint32_t)rx_len, s_evcc_mac);
    sdp_on_rx_frame(s_rx_buf, (uint32_t)rx_len);
  }
  slac_tick(SYS->CYCLE_LO, s_evcc_mac);
  int link_up = ((PLC0->SR & PLC0_SR_LINK_UP) != 0u) ? 1 : 0;
  sdp_tick(SYS->CYCLE_LO, link_up);
}

void plc_hlc_unplug(void) {
  slac_on_unplug();
  sdp_on_unplug();
}
`;

export function createCh7GoldenProject(): {
  playerFiles: PlayerFileRecord[];
  buildConfig: BuildConfiguration;
} {
  const ch6 = createCh6GoldenProject({ slacInitiator: true });
  const withoutMakefile = ch6.playerFiles
    .filter((f) => f.path !== 'Makefile')
    .map((f) =>
      f.path === 'src/plc.c'
        ? { ...f, content: GOLDEN_PLC_SDP_C, mtimeSeq: f.mtimeSeq + 1 }
        : f,
    );
  const baseFiles: PlayerFileRecord[] = [
    ...withoutMakefile,
    { path: 'include/sdp.h', content: GOLDEN_SDP_H, mtimeSeq: 20 },
    { path: 'src/sdp.c', content: GOLDEN_SDP_C, mtimeSeq: 21 },
  ];
  const buildConfig = createDefaultBuildConfiguration(baseFiles);
  return {
    buildConfig,
    playerFiles: [
      ...baseFiles,
      { path: 'Makefile', content: createDefaultMakefile(buildConfig), mtimeSeq: 22 },
    ],
  };
}

const GOLDEN_B5_RINGBUF_C = `#include "b5_ringbuf_lab.h"
#include <mcu.h>

typedef struct {
  uint8_t data[B5_RING_CAPACITY][B5_MAX_FRAME_BYTES];
  uint16_t len[B5_RING_CAPACITY];
  volatile uint32_t head;
  volatile uint32_t tail;
  volatile uint32_t drop_count;
  uint32_t rx_total;
  uint32_t digest;
} B5SpscRing;

static B5SpscRing g_b5_spsc;
static uint32_t g_b5_corrupted = 0u;
static uint8_t g_b5_reported = 0u;
static uint8_t g_b5_irq_ready = 0u;

void b5_ring_init(B5RingBuffer *rb) {
  rb->head = 0u;
  rb->tail = 0u;
  rb->count = 0u;
  rb->drop_count = 0u;
  rb->rx_total = 0u;
  rb->digest = 0u;
}

bool b5_ring_push_isr(B5RingBuffer *rb, const uint8_t *frame, uint16_t len) {
  uint32_t next = (rb->head + 1u) % B5_RING_CAPACITY;
  if (next == rb->tail || len > B5_MAX_FRAME_BYTES) {
    rb->drop_count++;
    return false;
  }
  for (uint16_t i = 0u; i < len; i++) {
    rb->data[rb->head][i] = frame[i];
  }
  rb->len[rb->head] = len;
  rb->head = next;
  return true;
}

bool b5_ring_pop_main(B5RingBuffer *rb, uint8_t *out_frame, uint16_t *out_len) {
  if (rb->head == rb->tail) {
    return false;
  }
  uint16_t len = rb->len[rb->tail];
  for (uint16_t i = 0u; i < len; i++) {
    out_frame[i] = rb->data[rb->tail][i];
  }
  *out_len = len;
  rb->tail = (rb->tail + 1u) % B5_RING_CAPACITY;
  return true;
}

static bool spsc_push_isr(const uint8_t *frame, uint16_t len) {
  uint32_t next = (g_b5_spsc.head + 1u) % B5_RING_CAPACITY;
  if (next == g_b5_spsc.tail || len > B5_MAX_FRAME_BYTES) {
    g_b5_spsc.drop_count++;
    return false;
  }
  for (uint16_t i = 0u; i < len; i++) {
    g_b5_spsc.data[g_b5_spsc.head][i] = frame[i];
  }
  g_b5_spsc.len[g_b5_spsc.head] = len;
  g_b5_spsc.head = next;
  return true;
}

static bool spsc_pop_main(uint8_t *out_frame, uint16_t *out_len) {
  if (g_b5_spsc.head == g_b5_spsc.tail) {
    return false;
  }
  uint16_t len = g_b5_spsc.len[g_b5_spsc.tail];
  for (uint16_t i = 0u; i < len; i++) {
    out_frame[i] = g_b5_spsc.data[g_b5_spsc.tail][i];
  }
  *out_len = len;
  g_b5_spsc.tail = (g_b5_spsc.tail + 1u) % B5_RING_CAPACITY;
  return true;
}

void ISR_PLC0(void) {
  uint8_t rx[B5_MAX_FRAME_BYTES];
  while ((PLC0->SR & PLC0_SR_L2_RXNE) != 0u) {
    uint32_t len = PLC0->RX_LEN;
    if (len < 60u || len > 1518u) {
      PLC0->RX_LEN = 0u;
      continue;
    }
    uint32_t words = (len + 3u) / 4u;
    for (uint32_t i = 0u; i < words; i++) {
      uint32_t w = PLC0->RX_FIFO;
      uint32_t base = i * 4u;
      if (base < B5_MAX_FRAME_BYTES) rx[base] = (uint8_t)(w & 0xFFu);
      if (base + 1u < len && base + 1u < B5_MAX_FRAME_BYTES) rx[base + 1u] = (uint8_t)((w >> 8) & 0xFFu);
      if (base + 2u < len && base + 2u < B5_MAX_FRAME_BYTES) rx[base + 2u] = (uint8_t)((w >> 16) & 0xFFu);
      if (base + 3u < len && base + 3u < B5_MAX_FRAME_BYTES) rx[base + 3u] = (uint8_t)((w >> 24) & 0xFFu);
    }
    if (len <= B5_MAX_FRAME_BYTES) {
      spsc_push_isr(rx, (uint16_t)len);
    }
  }
  PLC0->ISR = PLC0_ISR_L2_RXIF;
  IRQ_CTRL->IPR = (1u << IRQ_NUM_PLC0);
}

void b5_lab_poll_and_report(void) {
  if (g_b5_irq_ready == 0u) {
    PLC0->CR = PLC0_CR_EN;
    PLC0->IER |= PLC0_IER_L2_RXIE;
    IRQ_CTRL->IER |= (1u << IRQ_NUM_PLC0);
    __enable_irq();
    g_b5_irq_ready = 1u;
  }

  uint8_t buf[B5_MAX_FRAME_BYTES];
  uint16_t len = 0u;
  while (spsc_pop_main(buf, &len)) {
    if (len >= 60u && buf[12] == 0x88u && buf[13] == 0xB5u) {
      uint8_t seq = buf[14];
      if (seq != (uint8_t)g_b5_spsc.rx_total || buf[15] != (uint8_t)(seq ^ 0xA5u)) {
        g_b5_corrupted++;
      }
      g_b5_spsc.digest ^= ((uint32_t)buf[14] << ((g_b5_spsc.rx_total & 3u) * 8u));
      g_b5_spsc.rx_total++;
    }
  }

  if (g_b5_reported == 0u && g_b5_spsc.rx_total >= 64u) {
    uint8_t tx[60];
    for (uint32_t i = 0u; i < 60u; i++) tx[i] = 0u;
    tx[12] = 0x88u;
    tx[13] = 0xB6u;
    tx[14] = (uint8_t)(g_b5_spsc.rx_total & 0xFFu);
    tx[15] = (uint8_t)(g_b5_corrupted & 0xFFu);
    tx[16] = (uint8_t)(g_b5_spsc.drop_count & 0xFFu);
    tx[17] = (uint8_t)((g_b5_spsc.digest >> 24) & 0xFFu);
    tx[18] = (uint8_t)((g_b5_spsc.digest >> 16) & 0xFFu);
    tx[19] = (uint8_t)((g_b5_spsc.digest >> 8) & 0xFFu);
    tx[20] = (uint8_t)(g_b5_spsc.digest & 0xFFu);
    PLC0->TX_LEN = 60u;
    for (uint32_t w = 0u; w < 15u; w++) {
      uint32_t word = (uint32_t)tx[w * 4u] | ((uint32_t)tx[w * 4u + 1u] << 8u) |
                      ((uint32_t)tx[w * 4u + 2u] << 16u) | ((uint32_t)tx[w * 4u + 3u] << 24u);
      PLC0->TX_FIFO = word;
    }
    g_b5_reported = 1u;
  }
}
`;

export function createB5GoldenProject(): {
  playerFiles: PlayerFileRecord[];
  buildConfig: BuildConfiguration;
} {
  const ch6 = createCh6GoldenProject({ slacInitiator: true });
  const injected = applyStageStarterFiles(ch6.playerFiles, ch6.buildConfig, STAGE_B5_STARTER_FILES);
  const updated = injected.playerFiles.map((f) => {
    if (f.path === 'Makefile') {
      return {
        ...f,
        content: f.content.replace(/^(OBJS\s*:=.*)$/m, '$1 build/src/b5_ringbuf_lab.o'),
        mtimeSeq: f.mtimeSeq + 1,
      };
    }
    if (f.path === 'src/b5_ringbuf_lab.c') {
      return { ...f, content: GOLDEN_B5_RINGBUF_C, mtimeSeq: f.mtimeSeq + 1 };
    }
    if (f.path === 'src/plc.c') {
      return {
        ...f,
        content: `#include "b5_ringbuf_lab.h"\n${f.content.replace('plc_init();', 'plc_init();\n  b5_lab_poll_and_report();')}`,
        mtimeSeq: f.mtimeSeq + 1,
      };
    }
    return f;
  });
  return {
    playerFiles: ensureStage4Makefile(updated, 'b5', injected.buildConfig).playerFiles,
    buildConfig: injected.buildConfig,
  };
}
