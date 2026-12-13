export const STAGE_0_1_STARTER_MAIN_C = `#include <stdint.h>
#include <stdbool.h>

// Virtual MCU GPIO MMIO 레지스터 (Datasheet: 0x4000_1000)
#define GPIO_DIR (*(volatile uint32_t *)0x40001000u)
#define GPIO_OUT (*(volatile uint32_t *)0x40001004u)

void tutorial_turn_on_status_led(void) {
  // TODO 1: GPIO_DIR의 Pin 1 (STATUS_LED)을 출력(1)으로 설정하세요 (기존 비트 유지)
  // TODO 2: GPIO_OUT의 Pin 1 (STATUS_LED)을 ON(1)으로 설정하세요 (기존 비트 유지)
}

int main(void) {
  tutorial_turn_on_status_led();
  while (1) {
  }
  return 0;
}
`;

export const STAGE_1_1_BIT_UTILS_H = `#ifndef BIT_UTILS_H
#define BIT_UTILS_H

#include <stdint.h>
#include <stdbool.h>

static inline void reg_set_bit(volatile uint32_t *reg, uint8_t bit) {
  (void)reg;
  (void)bit;
  // TODO: *reg의 bit 위치만 1로 세트 (인접 비트 보존, 1u << bit 사용)
}

static inline void reg_clear_bit(volatile uint32_t *reg, uint8_t bit) {
  (void)reg;
  (void)bit;
  // TODO: *reg의 bit 위치만 0으로 클리어 (인접 비트 보존)
}

static inline void reg_write_bit(volatile uint32_t *reg, uint8_t bit, bool value) {
  (void)reg;
  (void)bit;
  (void)value;
  // TODO: value가 true면 세트, false면 클리어
}

static inline bool reg_read_bit(const volatile uint32_t *reg, uint8_t bit) {
  (void)reg;
  (void)bit;
  // TODO: *reg의 bit 위치가 1인지 여부를 bool로 반환
  return false;
}

#endif
`;

export const STAGE_1_1_DEMO_MAIN_C = `#include <stdint.h>
#include <stdbool.h>
#include "bit_utils.h"

// Virtual MCU GPIO MMIO 레지스터 (Datasheet: 0x4000_1000)
#define GPIO_DIR (*(volatile uint32_t *)0x40001000u)
#define GPIO_OUT (*(volatile uint32_t *)0x40001004u)

int main(void) {
  // 0-1의 STATUS_LED 점등을 include/bit_utils.h 공용 함수로 리팩토링한 데모
  // Sandbox Run으로 Testbed 녹색 STATUS_LED 점등을 확인하세요.
  reg_set_bit(&GPIO_DIR, 1u);
  reg_set_bit(&GPIO_OUT, 1u);
  while (1) {
  }
  return 0;
}
`;

export const STAGE_1_2_STARTER_MAIN_C = `#include <stdint.h>
#include <stdbool.h>
// Tip: 1-1에서 구현한 공용 함수를 재사용하려면 직접 #include "bit_utils.h" 를 추가하세요.
// (직접 비트 연산 |=, &= ~ 또는 BSRR 레지스터로 구현해도 검증을 통과합니다.)

// Virtual MCU MMIO Base Addresses (Stage 1-2: GPIO)
// Refer to Datasheet -> Virtual MCU Datasheet for register offsets.

void gpio_init_outputs(void) {
  // TODO: Configure Pin 0 (CONTACTOR_COIL), Pin 1 (STATUS_LED), Pin 2 (FAULT_LED) as outputs
}

void gpio_set_status_led(bool on) {
  (void)on;
  // TODO: Set or clear Pin 1 without clobbering adjacent bits
}

void gpio_set_fault_led(bool on) {
  (void)on;
  // TODO: Set or clear Pin 2 without clobbering adjacent bits
}

void gpio_set_contactor_coil(bool on) {
  (void)on;
  // TODO: Set or clear Pin 0 without clobbering adjacent bits
}

int main(void) {
  gpio_init_outputs();
  while (1) {
    gpio_set_status_led(true);
  }
  return 0;
}
`;

export const DEFAULT_DOCS_MEMO_MD = `# 설계 메모 (Design Memo)

\`docs/\` 폴더는 C 빌드 파이프라인(컴파일·링킹)에 영향을 주지 않는 자유 설계 노트 공간입니다.
가상 MCU 레지스터 핀 배정, 펌웨어 모듈 인터페이스, EVSE 충전 상태 흐름을 코드 작성 전에 정리해 보세요.

## 구현 체크리스트

- [ ] 미션 브리핑과 Reference Manual에서 대상 핀·레지스터 주소 확인
- [ ] 경계 조건 및 결함 시나리오(안전 차단·폴트 래치 등) 예외 처리 점검
- [ ] Sandbox Run 동작 관찰 후 Verify 제출

## 상태 흐름 다이어그램 예시

\`\`\`mermaid
flowchart TD
  Idle["대기 (State A: +12V)"] --> Connected["차량 연결 (State B: +9V)"]
  Connected --> Charging["충전 중 (State C: +6V PWM)"]
  Charging --> Fault["결함 차단 (Fault Latch: -12V)"]
\`\`\`
`;

export const STARTER_FILES: Record<string, string> = {
  'src/main.c': STAGE_0_1_STARTER_MAIN_C,
  'docs/memo.md': DEFAULT_DOCS_MEMO_MD,
};

/** Backwards-compatible alias for Stage 1-2 starter main.c */
export const STAGE_1_1_STARTER_MAIN_C = STAGE_1_2_STARTER_MAIN_C;

export const STAGE_2_1_STARTER_FILES: Record<string, string> = {
  'include/hal/board_defs.h': `// TODO: Add include guard (#ifndef HAL_BOARD_DEFS_H / #define HAL_BOARD_DEFS_H / #endif)
#include <stdint.h>

#define PREP_CP_SCALE_MV 8u
#define PREP_BAUD_DIV    104u

typedef struct {
  uint32_t baud_div;
  uint32_t cp_scale;
} BoardPrepConfig;
`,
  'include/hal/board_helper.h': `#ifndef HAL_BOARD_HELPER_H
#define HAL_BOARD_HELPER_H

#include "board_defs.h"

// TODO: Resolve macro collision (PREP_CP_SCALE_MV should remain 8u from board_defs.h)
#define PREP_CP_SCALE_MV 99u

#endif
`,
  'src/prep_lab.c': `#include <stdint.h>
#include "board_defs.h"
#include "board_helper.h"

uint32_t prep_lab_get_cp_scale(void) {
  return PREP_CP_SCALE_MV;
}

uint32_t prep_lab_get_baud_div(void) {
  BoardPrepConfig cfg = { PREP_BAUD_DIV, PREP_CP_SCALE_MV };
  return cfg.baud_div;
}

uint32_t prep_lab_checksum(void) {
  return prep_lab_get_baud_div() + prep_lab_get_cp_scale();
}
`,
};

export const STAGE_2_2_STARTER_FILES: Record<string, string> = {
  'include/hal_status.h': `#ifndef HAL_STATUS_H
#define HAL_STATUS_H

#include <stdint.h>

// BUG: Non-extern definition in header causes duplicate symbol across multiple .c files!
uint32_t g_hal_duplicate_flag = 1u;

// Declared extern here, must be defined in src/hal_status.c
extern uint32_t g_hal_status_count;

void hal_status_reset(void);
void hal_status_step(void);
uint32_t hal_status_get_count(void);

#endif
`,
  'src/hal_status.c': `#include "hal_status.h"

// TODO: Define g_hal_duplicate_flag = 1u and g_hal_status_count = 0u here
static uint32_t s_hal_internal_steps = 0u;

static void hal_status_increment(void) {
  s_hal_internal_steps += 1u;
}

void hal_status_reset(void) {
  s_hal_internal_steps = 0u;
}

void hal_status_step(void) {
  hal_status_increment();
}

// BUG: Marked static (internal 't' symbol) instead of external 'T' hal_status_get_count!
static uint32_t hal_status_get_count_internal(void) {
  return s_hal_internal_steps;
}
`,
  'src/hal_module_client.c': `#include "hal_status.h"

uint32_t hal_client_probe(void) {
  return g_hal_duplicate_flag;
}
`,
};

export const STAGE_B1_STARTER_FILES: Record<string, string> = {
  'include/b1_volatile.h': `#ifndef B1_VOLATILE_H
#define B1_VOLATILE_H

#include <stdint.h>

uint32_t b1_wait_sys_cycle_delta(uint32_t min_delta);

#endif
`,
  'src/b1_volatile.c': `#include "b1_volatile.h"

#define B1_SYS_CYCLE_LO_ADDR 0x40000004u

uint32_t b1_wait_sys_cycle_delta(uint32_t min_delta) {
  // BUG: Missing 'volatile'! Under -O2, *cycle_lo is hoisted out of the loop -> infinite loop!
  uint32_t *cycle_lo = (uint32_t *)B1_SYS_CYCLE_LO_ADDR;
  uint32_t start = *cycle_lo;
  while ((*cycle_lo - start) < min_delta) {
  }
  return *cycle_lo - start;
}
`,
};

export const STAGE_2_3_STARTER_FILES: Record<string, string> = {
  'include/tim0_hal.h': `#ifndef TIM0_HAL_H
#define TIM0_HAL_H

#include <stdbool.h>
#include <stdint.h>

void tim0_init_pwm_1khz(uint16_t duty_permille);
void tim0_set_duty_permille(uint16_t duty_permille);
void tim0_set_dc_mode(bool low_level);
uint32_t tim0_get_tick_count(void);
void ISR_TIM0(void);

#endif
`,
  'src/tim0_hal.c': `#include "tim0_hal.h"
#include <mcu.h>

static volatile uint32_t s_tim0_ticks = 0u;

void ISR_TIM0(void) {
  // TODO: Clear TIM0->SR UIF (W1C) and IRQ_CTRL->IPR bit 0, then increment s_tim0_ticks
}

void tim0_set_duty_permille(uint16_t duty_permille) {
  // TODO: Clamp duty_permille (0..1000) and update TIM0->CCR
  (void)duty_permille;
}

void tim0_init_pwm_1khz(uint16_t duty_permille) {
  // TODO: Configure TIM0 PSC/ARR for 1 kHz on 10 MHz clock, enable UIE, IRQ_CTRL, PWM_EN, and __enable_irq()
  (void)duty_permille;
}

void tim0_set_dc_mode(bool low_level) {
  // TODO: Disable PWM_EN and drive fixed DC (+12V when low_level=false, -12V when low_level=true)
  (void)low_level;
}

uint32_t tim0_get_tick_count(void) {
  return s_tim0_ticks;
}
`,
};

export const STAGE_2_4_STARTER_FILES: Record<string, string> = {
  'include/cp_adc_sync.h': `#ifndef CP_ADC_SYNC_H
#define CP_ADC_SYNC_H

#include <stdint.h>

void cp_adc_sync_init(uint16_t duty_permille);
int32_t cp_adc_get_pos_peak_mv(void);
int32_t cp_adc_get_neg_peak_mv(void);
uint32_t cp_adc_get_sample_count(void);
void ISR_ADC0(void);

#endif
`,
  'src/cp_adc_sync.c': `#include "cp_adc_sync.h"
#include <mcu.h>

static volatile int32_t s_pos_peak_mv = 0;
static volatile int32_t s_neg_peak_mv = 0;
static volatile uint32_t s_sample_count = 0u;

void ISR_ADC0(void) {
  // TODO: Read ADC0->DR, convert to mV, store positive vs negative plateau peak, increment s_sample_count, and W1C IRQ_CTRL->IPR bit 1
}

void cp_adc_sync_init(uint16_t duty_permille) {
  // TODO: Configure TIM0 1kHz PWM with TRGO_MODE, ADC0 TRIG_SRC=TIM0_TRGO | EOCIE, IRQ_CTRL->IER bit 1, and __enable_irq()
  (void)duty_permille;
}

int32_t cp_adc_get_pos_peak_mv(void) {
  return s_pos_peak_mv;
}

int32_t cp_adc_get_neg_peak_mv(void) {
  return s_neg_peak_mv;
}

uint32_t cp_adc_get_sample_count(void) {
  return s_sample_count;
}
`,
};

export const STAGE_3_1_STARTER_FILES: Record<string, string> = {
  'include/make_lab.h': `#ifndef MAKE_LAB_H
#define MAKE_LAB_H

#include <stdint.h>

// TODO: 3-1에서 500u (50% 듀티, 30A)로 변경한 뒤 Makefile에 헤더 의존성을 추가하세요.
#define MAKE_LAB_PWM_DUTY_PERMILLE 250u

uint16_t make_lab_get_duty_permille(void);

#endif
`,
  'src/make_lab.c': `#include "make_lab.h"

uint16_t make_lab_get_duty_permille(void) {
  return MAKE_LAB_PWM_DUTY_PERMILLE;
}
`,
};

export const STAGE_B2_STARTER_FILES: Record<string, string> = {
  'include/b2_sram_lab.h': `#ifndef B2_SRAM_LAB_H
#define B2_SRAM_LAB_H

#include <stdint.h>

// TODO: 64KB SRAM(.bss) 한계를 초과하지 않도록 버퍼 크기를 최적화하세요.
#define B2_TRACE_CAP 20480u

void b2_record_sample(uint32_t idx, uint32_t mv);
uint32_t b2_get_sample(uint32_t idx);

#endif
`,
  'src/b2_sram_lab.c': `#include "b2_sram_lab.h"

// BUG: 20480 * 4 = 81,920 bytes > 64KB SRAM -> ld.lld RAM overflow!
uint32_t g_b2_trace_buf[B2_TRACE_CAP];

void b2_record_sample(uint32_t idx, uint32_t mv) {
  if (idx < B2_TRACE_CAP) {
    g_b2_trace_buf[idx] = mv;
  }
}

uint32_t b2_get_sample(uint32_t idx) {
  return (idx < B2_TRACE_CAP) ? g_b2_trace_buf[idx] : 0u;
}
`,
};

export const STAGE_B3_STARTER_FILES: Record<string, string> = {
  'include/b3_filter_lab.h': `#ifndef B3_FILTER_LAB_H
#define B3_FILTER_LAB_H

#include <stdint.h>

typedef struct {
  float current_a;
  float temp_c;
} B3FilterState;

void b3_filter_init(B3FilterState *state, float init_current_a, float init_temp_c);
void b3_filter_step(B3FilterState *state, uint16_t raw_current_adc, uint16_t raw_temp_adc);

#endif
`,
  'src/b3_filter_lab.c': `#include "b3_filter_lab.h"

void b3_filter_init(B3FilterState *state, float init_current_a, float init_temp_c) {
  state->current_a = init_current_a;
  state->temp_c = init_temp_c;
}

// ADC0 CH2: 1 LSB = 20 mA = 0.02 A
// ADC0 CH3: mV = temp_c * 20 + 500  =>  temp_c = (raw_mv - 500) * 0.05
// TODO:
// 1) Makefile에 build/src/b3_filter_lab.o를 포함하고 -march=rv32imf (및 -Wdouble-promotion)를 적용하세요.
// 2) f 접미사 누락으로 인한 double 암묵적 승격(Soft-Float 폴백)을 제거해 사이클 예산 내에 수렴시키세요.
void b3_filter_step(B3FilterState *state, uint16_t raw_current_adc, uint16_t raw_temp_adc) {
  float meas_current = (float)raw_current_adc * 0.02;
  float meas_temp = ((float)raw_temp_adc - 500.0) * 0.05;

  state->current_a = state->current_a * 0.85 + meas_current * 0.15;
  state->temp_c = state->temp_c * 0.85 + meas_temp * 0.15;
}
`,
};

export const STAGE_B4_STARTER_FILES: Record<string, string> = {
  'include/b4_packed_lab.h': `#ifndef B4_PACKED_LAB_H
#define B4_PACKED_LAB_H

#include <stdint.h>

typedef struct {
  uint8_t charge_mode;
  uint16_t evse_max_v_01v;
  uint16_t evse_max_i_01a;
} B4DecodedFrame;

void b4_extract_unaligned(const uint8_t *rx_buf_at_offset1, B4DecodedFrame *out);

#endif
`,
  'src/b4_packed_lab.c': `#include "b4_packed_lab.h"

// TODO:
// 1) Makefile OBJS에 build/src/b4_packed_lab.o를 포함하세요.
// 2) rx_buf_at_offset1은 비정렬(홀수) 주소일 수 있습니다.
//    아래처럼 uint16_t* 포인터 캐스팅으로 역참조하면 RV32IM에서 unaligned_access HardFault가 발생합니다.
//    바이트 단위 시프트/OR 또는 memcpy로 비정렬 주소에서도 안전하게 추출하도록 수정하세요.
void b4_extract_unaligned(const uint8_t *rx_buf_at_offset1, B4DecodedFrame *out) {
  out->charge_mode = rx_buf_at_offset1[8] & 0x03u;
  const uint16_t *p_v = (const uint16_t *)&rx_buf_at_offset1[4];
  const uint16_t *p_i = (const uint16_t *)&rx_buf_at_offset1[6];
  uint16_t raw_v = *p_v; /* HardFault 위험! (Byte[7] 홀수 주소) */
  out->evse_max_v_01v = (uint16_t)((raw_v >> 8) | (raw_v << 8));
  out->evse_max_i_01a = *p_i; /* HardFault 위험! (Byte[9] 홀수 주소) */
}
`,
};

export const STAGE_B5_STARTER_FILES: Record<string, string> = {
  'include/b5_ringbuf_lab.h': `#ifndef B5_RINGBUF_LAB_H
#define B5_RINGBUF_LAB_H

#include <stdbool.h>
#include <stdint.h>

#define B5_RING_CAPACITY 16u
#define B5_MAX_FRAME_BYTES 128u

typedef struct {
  uint8_t data[B5_RING_CAPACITY][B5_MAX_FRAME_BYTES];
  uint16_t len[B5_RING_CAPACITY];
  uint32_t head;
  uint32_t tail;
  volatile uint32_t count;
  uint32_t drop_count;
  uint32_t rx_total;
  uint32_t digest;
} B5RingBuffer;

void b5_ring_init(B5RingBuffer *rb);
bool b5_ring_push_isr(B5RingBuffer *rb, const uint8_t *frame, uint16_t len);
bool b5_ring_pop_main(B5RingBuffer *rb, uint8_t *out_frame, uint16_t *out_len);
void b5_lab_poll_and_report(void);

#endif
`,
  'src/b5_ringbuf_lab.c': `#include "b5_ringbuf_lab.h"
#include <mcu.h>

static B5RingBuffer g_b5_rb;
static uint32_t g_b5_corrupted = 0u;
static uint8_t g_b5_reported = 0u;

void b5_ring_init(B5RingBuffer *rb) {
  rb->head = 0u;
  rb->tail = 0u;
  rb->count = 0u;
  rb->drop_count = 0u;
  rb->rx_total = 0u;
  rb->digest = 0u;
}

// TODO:
// 1) Makefile OBJS에 build/src/b5_ringbuf_lab.o를 포함하세요.
// 2) 아래 코드는 공유 count++ / count-- 경쟁 조건과 ISR_PLC0 미활성화 버그가 있습니다.
//    - PLC0->IER |= PLC0_IER_L2_RXIE 및 IRQ_CTRL->IER |= (1u << IRQ_NUM_PLC0)를 활성화해
//      ISR_PLC0에서 PLC0->RX_FIFO를 즉시 링버퍼로 드레인하세요.
//    - 임계 구역(IRQ_CTRL->GIE = 0/1) 또는 SPSC 락프리(head/tail 분리, count 제거)로
//      64프레임 버스트에서도 유실/손상 0건을 보장하세요.
bool b5_ring_push_isr(B5RingBuffer *rb, const uint8_t *frame, uint16_t len) {
  if (rb->count >= B5_RING_CAPACITY || len > B5_MAX_FRAME_BYTES) {
    rb->drop_count++;
    return false;
  }
  for (uint16_t i = 0u; i < len; i++) {
    rb->data[rb->head][i] = frame[i];
  }
  rb->len[rb->head] = len;
  rb->head = (rb->head + 1u) % B5_RING_CAPACITY;
  rb->count = rb->count + 1u; /* 경쟁 조건 위험! */
  return true;
}

bool b5_ring_pop_main(B5RingBuffer *rb, uint8_t *out_frame, uint16_t *out_len) {
  if (rb->count == 0u) {
    return false;
  }
  uint16_t len = rb->len[rb->tail];
  for (uint16_t i = 0u; i < len; i++) {
    out_frame[i] = rb->data[rb->tail][i];
  }
  *out_len = len;
  rb->tail = (rb->tail + 1u) % B5_RING_CAPACITY;
  rb->count = rb->count - 1u; /* 경쟁 조건 위험! */
  return true;
}

void b5_lab_poll_and_report(void) {
  uint8_t buf[B5_MAX_FRAME_BYTES];
  uint16_t len = 0u;
  while (b5_ring_pop_main(&g_b5_rb, buf, &len)) {
    if (len >= 60u && buf[12] == 0x88u && buf[13] == 0xB5u) {
      uint8_t seq = buf[14];
      if (seq != (uint8_t)g_b5_rb.rx_total || buf[15] != (uint8_t)(seq ^ 0xA5u)) {
        g_b5_corrupted++;
      }
      g_b5_rb.digest ^= ((uint32_t)buf[14] << ((g_b5_rb.rx_total & 3u) * 8u));
      g_b5_rb.rx_total++;
    }
  }
  if (!g_b5_reported && g_b5_rb.rx_total >= 64u) {
    uint8_t tx[60];
    for (uint32_t i = 0u; i < 60u; i++) tx[i] = 0u;
    tx[12] = 0x88u;
    tx[13] = 0xB6u;
    tx[14] = (uint8_t)(g_b5_rb.rx_total & 0xFFu);
    tx[15] = (uint8_t)(g_b5_corrupted & 0xFFu);
    tx[16] = (uint8_t)(g_b5_rb.drop_count & 0xFFu);
    tx[17] = (uint8_t)((g_b5_rb.digest >> 24) & 0xFFu);
    tx[18] = (uint8_t)((g_b5_rb.digest >> 16) & 0xFFu);
    tx[19] = (uint8_t)((g_b5_rb.digest >> 8) & 0xFFu);
    tx[20] = (uint8_t)(g_b5_rb.digest & 0xFFu);
    PLC0->TX_LEN = 60u;
    for (uint32_t w = 0u; w < 15u; w++) {
      uint32_t word = (uint32_t)tx[w * 4u] | ((uint32_t)tx[w * 4u + 1u] << 8u) |
                      ((uint32_t)tx[w * 4u + 2u] << 16u) | ((uint32_t)tx[w * 4u + 3u] << 24u);
      PLC0->TX_FIFO = word;
    }
    g_b5_reported = 1u;
  }
}
`,
};

export {
  getSystemOverlayFilesForStage,
  isBuildStage2,
  SYSTEM_OVERLAY_FILES,
} from './systemOverlay';
