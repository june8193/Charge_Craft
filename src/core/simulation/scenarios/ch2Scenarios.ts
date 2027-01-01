import type { HarnessScenarioMeta } from './types';

const STAGE_2_1_SCENARIOS: readonly HarnessScenarioMeta[] = [
  {
    id: 1,
    name: '매크로 충돌 해소 (PREP_CP_SCALE_MV == 8)',
    summary: 'board_helper.h의 중복 #define PREP_CP_SCALE_MV 충돌을 제거해 8u가 유지되어야 합니다.',
    manualSectionId: 'c-header-guards',
  },
  {
    id: 2,
    name: '헤더 가드 & -I 인클루드 경로 해결',
    summary: 'board_defs.h의 헤더 가드(#ifndef/#define/#endif)와 hal/ 인클루드 경로를 수정해 BoardPrepConfig.baud_div(104)를 반환해야 합니다.',
    manualSectionId: 'c-header-guards',
  },
  {
    id: 3,
    name: '전처리 통합 체크섬 검증',
    summary: 'prep_lab_checksum()이 112u(104 + 8)를 반환해야 합니다.',
    manualSectionId: 'c-header-guards',
  },
];

const STAGE_2_2_SCENARIOS: readonly HarnessScenarioMeta[] = [
  {
    id: 1,
    name: 'hal_status_reset() 및 extern 카운터 초기화',
    summary: 'hal_status_reset() 호출 후 hal_status_get_count()와 extern g_hal_status_count가 모두 0이어야 합니다.',
    manualSectionId: 'c-hal-headers',
  },
  {
    id: 2,
    name: 'hal_status_step() 외부 심볼(T) 및 extern 상태 동기화',
    summary: 'hal_status_step() 3회 호출 후 hal_status_get_count()와 g_hal_status_count가 모두 3이어야 합니다.',
    manualSectionId: 'c-hal-headers',
  },
  {
    id: 3,
    name: '다중 .c 모듈 간 extern 플래그 링킹',
    summary: 'g_hal_duplicate_flag가 헤더에서 extern 선언되고 hal_status.c에 단일 정의되어 hal_client_probe()가 1을 반환해야 합니다.',
    manualSectionId: 'c-hal-headers',
  },
];

const STAGE_B1_SCENARIOS: readonly HarnessScenarioMeta[] = [
  {
    id: 1,
    name: '-O2 최적화 하 volatile MMIO 폴링 정상 탈출 (40 cycles)',
    summary: '-O2에서 컴파일러가 *cycle_lo 읽기를 루프 밖으로 호이스팅하지 않도록 volatile uint32_t * 포인터를 사용해야 합니다.',
    manualSectionId: 'c-volatile-o2',
  },
  {
    id: 2,
    name: '-O2 최적화 하 반복 폴링 결정론적 통과 (60 cycles)',
    summary: '연속적인 b1_wait_sys_cycle_delta(60) 호출이 무한 루프 없이 60 사이클 이상 경과를 반환해야 합니다.',
    manualSectionId: 'c-volatile-o2',
  },
];

const STAGE_2_3_SCENARIOS: readonly HarnessScenarioMeta[] = [
  {
    id: 1,
    name: 'TIM0 1 kHz 설정 (PSC=9, ARR=1000, EN|PWM_EN) 및 초기 듀티',
    summary: '10 MHz 클럭에서 PSC=9(1 µs 틱), ARR=1000(1000 µs = 1 kHz), CCR=duty_permille 및 IRQ_CTRL TIM0 인터럽트를 활성화해야 합니다.',
    manualSectionId: 'mcu-tim0',
  },
  {
    id: 2,
    name: 'ISR_TIM0 1 kHz 주기 호출 및 SR W1C 클리어',
    summary: 'ISR_TIM0는 TIM0->SR UIF(bit 0)와 IRQ_CTRL->IPR bit 0을 W1C로 클리어해 무한 재진입 없이 정확히 1 ms마다 1회씩 틱을 누적해야 합니다.',
    manualSectionId: 'mcu-tim0',
  },
  {
    id: 3,
    name: '가변 듀티(25%, 80%, 50%) 정밀도 및 CP PWM 극성',
    summary: 'tim0_set_duty_permille()은 CCR을 갱신해 High(+12V)와 Low(-12V) 구간 비율을 결정론적으로 제어해야 합니다.',
    manualSectionId: 'mcu-tim0',
  },
  {
    id: 4,
    name: '고정 DC(+12V/-12V) ↔ 1 kHz PWM 모드 전환',
    summary: 'tim0_set_dc_mode()는 PWM_EN을 끄고 +12V 또는 -12V 고정 DC를 출력하며, tim0_init_pwm_1khz() 호출 시 PWM으로 복귀해야 합니다.',
    manualSectionId: 'mcu-tim0',
  },
];

const STAGE_2_4_SCENARIOS: readonly HarnessScenarioMeta[] = [
  {
    id: 1,
    name: 'TIM0 TRGO 및 ADC0 하드웨어 트리거(TRIG_SRC, EOCIE) 설정',
    summary: 'TIM0->CR.TRGO_MODE와 ADC0->CR(TRIG_SRC=01, EOCIE=1), IRQ_CTRL ADC0 인터럽트를 활성화해야 합니다.',
    manualSectionId: 'mcu-adc0',
  },
  {
    id: 2,
    name: '소프트웨어 START 없는 ISR_ADC0 주기적 자동 변환 트리거',
    summary: 'TIM0 TRGO 이벤트로 ADC0가 자동 변환(50 cycles) 후 ISR_ADC0를 주기적으로 실행하고 IRQ_CTRL->IPR bit 1을 W1C로 클리어해야 합니다.',
    manualSectionId: 'mcu-adc0',
  },
  {
    id: 3,
    name: '+9V EV 상태 1 kHz PWM 양/음 피크 분리 캡처 (5µs 과도구간 회피)',
    summary: '1 kHz 25% PWM 구동 중 5 µs 에지 정착 이후 양전압(+9000 mV ± 300 mV)과 음전압(-12000 mV ± 300 mV) 피크를 정확히 분리 측정해야 합니다.',
    manualSectionId: 'mcu-adc0',
  },
  {
    id: 4,
    name: '+6V EV 상태 전환 시 동적 피크 추적 (+6V / -12V)',
    summary: 'EV 상태가 +6V(50% 듀티)로 전환된 뒤에도 양전압(+6000 mV ± 300 mV)과 음전압(-12000 mV ± 300 mV)을 오차 범위 내로 분리 캡처해야 합니다.',
    manualSectionId: 'mcu-adc0',
  },
];

const STAGE_2_5_SCENARIOS: readonly HarnessScenarioMeta[] = [
  {
    id: 1,
    name: '[누적 2-3] TIM0 1 kHz PWM 설정 및 ISR_TIM0 주기 틱',
    summary: 'PSC=9, ARR=1000으로 1 kHz PWM을 초기화하고 ISR_TIM0이 3 ms 동안 2~4회 주기로 실행되어야 합니다.',
    manualSectionId: 'mcu-tim0',
  },
  {
    id: 2,
    name: '[누적 2-3] TIM0 듀티 정밀도 및 DC(+12V/-12V) ↔ PWM 전환',
    summary: 'tim0_set_duty_permille()과 tim0_set_dc_mode()가 PWM/DC 출력을 정확히 전환해야 합니다.',
    manualSectionId: 'mcu-tim0',
  },
  {
    id: 3,
    name: '[누적 2-4] TIM0 TRGO ↔ ADC0 하드웨어 트리거 및 ISR_ADC0',
    summary: '소프트웨어 START 없이 TIM0 TRGO로 ADC0 변환 및 ISR_ADC0 인터럽트가 주기적으로 동작해야 합니다.',
    manualSectionId: 'mcu-adc0',
  },
  {
    id: 4,
    name: '[누적 2-4] +9V EV 상태 5 µs 과도구간 회피 양/음 피크 분리 캡처',
    summary: '+9V 25% PWM에서 양전압(+9000 mV ± 300 mV)과 음전압(-12000 mV ± 300 mV) 피크를 정확히 분리 캡처해야 합니다.',
    manualSectionId: 'mcu-adc0',
  },
  {
    id: 5,
    name: '[2-5 통합] +6V 동적 피크 추적 및 다중 파일 HAL 동시 동작',
    summary: '+6V 50% PWM 전환 후 피크 추적(+6000 mV / -12000 mV)과 듀티 갱신이 단일 HAL 코드베이스에서 동시 통과해야 합니다.',
    manualSectionId: 'mcu-adc0',
  },
];

export const CH2_HARNESS_SCENARIOS: Readonly<Record<string, readonly HarnessScenarioMeta[]>> = {
  '2-1': STAGE_2_1_SCENARIOS,
  '2-2': STAGE_2_2_SCENARIOS,
  b1: STAGE_B1_SCENARIOS,
  '2-3': STAGE_2_3_SCENARIOS,
  '2-4': STAGE_2_4_SCENARIOS,
  'ch2-cert': STAGE_2_5_SCENARIOS,
};
