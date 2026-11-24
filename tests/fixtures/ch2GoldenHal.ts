export const GOLDEN_TIM0_H = `#ifndef TIM0_H
#define TIM0_H
#include <stdbool.h>
#include <stdint.h>
void tim0_init_pwm_1khz(uint16_t duty_permille);
void tim0_set_duty_permille(uint16_t duty_permille);
void tim0_set_dc_mode(bool low_level);
uint32_t tim0_get_tick_count(void);
void ISR_TIM0(void);
#endif
`;

export const GOLDEN_TIM0_C = `#include "tim0.h"
#include <mcu.h>

static volatile uint32_t s_tim0_ticks = 0u;

void ISR_TIM0(void) {
  if (TIM0->SR & 1u) {
    TIM0->SR = 1u;
    s_tim0_ticks++;
  }
  IRQ_CTRL->IPR = 1u;
}

void tim0_init_pwm_1khz(uint16_t duty_permille) {
  s_tim0_ticks = 0u;
  TIM0->PSC = 9u;
  TIM0->ARR = 1000u;
  tim0_set_duty_permille(duty_permille);
  TIM0->SR = 3u;
  TIM0->IER = 1u;
  IRQ_CTRL->IER |= 1u;
  TIM0->CR = 0x3u;
  __enable_irq();
}

void tim0_set_duty_permille(uint16_t duty_permille) {
  TIM0->CCR = (duty_permille > 1000u) ? 1000u : duty_permille;
}

void tim0_set_dc_mode(bool low_level) {
  TIM0->CR = low_level ? (1u << 4) : 0u;
}

uint32_t tim0_get_tick_count(void) {
  return s_tim0_ticks;
}
`;

export const GOLDEN_CP_ADC_H = `#ifndef CP_ADC_SYNC_H
#define CP_ADC_SYNC_H
#include <stdint.h>
void cp_adc_sync_init(uint16_t duty_permille);
int32_t cp_adc_get_pos_peak_mv(void);
int32_t cp_adc_get_neg_peak_mv(void);
uint32_t cp_adc_get_sample_count(void);
void ISR_ADC0(void);
#endif
`;

export const GOLDEN_CP_ADC_C = `#include "cp_adc_sync.h"
#include <mcu.h>

static volatile int32_t s_pos_peak_mv = 0;
static volatile int32_t s_neg_peak_mv = 0;
static volatile uint32_t s_sample_count = 0u;

void ISR_ADC0(void) {
  int32_t raw = (int32_t)(ADC0->DR & 0x0FFFu);
  int32_t mv = (raw - 2048) * 8;
  if (TIM0->CNT < TIM0->CCR) {
    s_pos_peak_mv = mv;
  } else {
    s_neg_peak_mv = mv;
  }
  s_sample_count++;
  IRQ_CTRL->IPR = (1u << 1);
}

void cp_adc_sync_init(uint16_t duty_permille) {
  uint32_t ccr = (duty_permille > 1000u) ? 1000u : duty_permille;
  s_pos_peak_mv = 0;
  s_neg_peak_mv = 0;
  s_sample_count = 0u;
  TIM0->PSC = 9u;
  TIM0->ARR = 1000u;
  TIM0->CCR = ccr;
  TIM0->SR = 3u;
  ADC0->CR = (1u << 6) | (1u << 5);
  IRQ_CTRL->IER |= (1u << 1);
  TIM0->CR = (3u << 2) | 0x3u;
  __enable_irq();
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
`;

export const GOLDEN_CH2_MAIN_C = `#include <ch2_contract.h>
int main(void) {
  tim0_init_pwm_1khz(500u);
  cp_adc_sync_init(250u);
  while (1) {}
  return 0;
}
`;
