import type { HarnessScenarioMeta } from './types';

const STAGE_1_1_BITMASK_SCENARIOS: readonly HarnessScenarioMeta[] = [
  {
    id: 1,
    name: 'reg_set_bit() bit 0~31 경계값 및 인접 비트 보존',
    summary: 'reg_set_bit(reg, bit)는 bit 0~31 대상 비트만 1로 세트하고 인접 비트를 보존해야 합니다.',
    manualSectionId: 'c-bitwise',
  },
  {
    id: 2,
    name: 'reg_clear_bit() bit 0~31 경계값 및 인접 비트 보존',
    summary: 'reg_clear_bit(reg, bit)는 bit 0~31 대상 비트만 0으로 클리어하고 인접 비트를 보존해야 합니다.',
    manualSectionId: 'c-bitwise',
  },
  {
    id: 3,
    name: 'reg_write_bit() true/false 분기 및 인접 비트 보존',
    summary: 'reg_write_bit(reg, bit, value)는 value에 따라 대상 비트만 1 또는 0으로 쓰고 인접 비트를 보존해야 합니다.',
    manualSectionId: 'c-bitwise',
  },
  {
    id: 4,
    name: 'reg_read_bit() const volatile 포인터 bit 0~31 판독',
    summary: 'reg_read_bit(reg, bit)는 대상 비트가 1이면 true, 0이면 false를 반환해야 합니다.',
    manualSectionId: 'c-bitwise',
  },
  {
    id: 5,
    name: 'GPIO MMIO 레지스터(DIR, OUT, IN) 통합 제어',
    summary: 'bit_utils.h 함수들이 실제 Virtual MCU GPIO DIR/OUT/IN 레지스터에서 정상 동작해야 합니다.',
    manualSectionId: 'mcu-gpio',
  },
];

const STAGE_1_1_SCENARIOS: readonly HarnessScenarioMeta[] = [
  {
    id: 1,
    name: 'DIR 출력 설정 및 인접 비트 보존',
    summary: 'gpio_init_outputs()는 Pin 0, 1, 2의 DIR 비트를 1로 설정하면서 기존 인접 비트를 보존해야 합니다.',
    manualSectionId: 'mcu-gpio',
  },
  {
    id: 2,
    name: 'STATUS_LED(Pin 1) ON 및 타 비트 무훼손',
    summary: 'gpio_set_status_led(true)는 Pin 1만 1로 설정하고 인접 비트를 훼손하지 않아야 합니다.',
    manualSectionId: 'c-bitwise',
  },
  {
    id: 3,
    name: 'STATUS_LED(Pin 1) OFF 및 타 비트 무훼손',
    summary: 'gpio_set_status_led(false)는 Pin 1만 0으로 지우고 인접 비트를 보존해야 합니다.',
    manualSectionId: 'c-bitwise',
  },
  {
    id: 4,
    name: 'FAULT_LED(Pin 2) ON 및 타 비트 무훼손',
    summary: 'gpio_set_fault_led(true)는 Pin 2만 1로 설정하고 인접 비트를 보존해야 합니다.',
    manualSectionId: 'c-bitwise',
  },
  {
    id: 5,
    name: 'FAULT_LED(Pin 2) OFF 및 타 비트 무훼손',
    summary: 'gpio_set_fault_led(false)는 Pin 2만 0으로 지우고 인접 비트를 보존해야 합니다.',
    manualSectionId: 'c-bitwise',
  },
  {
    id: 6,
    name: 'CONTACTOR_COIL(Pin 0) ON 및 타 비트 무훼손',
    summary: 'gpio_set_contactor_coil(true)는 Pin 0만 1로 설정하고 인접 비트를 보존해야 합니다.',
    manualSectionId: 'c-bitwise',
  },
  {
    id: 7,
    name: 'CONTACTOR_COIL(Pin 0) OFF 및 타 비트 무훼손',
    summary: 'gpio_set_contactor_coil(false)는 Pin 0만 0으로 지우고 인접 비트를 보존해야 합니다.',
    manualSectionId: 'c-bitwise',
  },
  {
    id: 8,
    name: 'BSRR / 비트 마스킹 연속 토글',
    summary: '연속 ON/OFF 토글 시 모든 출력 핀이 독립적으로 제어되고 상위/인접 비트가 유지되어야 합니다.',
    manualSectionId: 'c-bitwise',
  },
];

const STAGE_1_2_SCENARIOS: readonly HarnessScenarioMeta[] = [
  {
    id: 1,
    name: 'AUX LOW(0) 판독 및 출력 핀 혼동 방지',
    summary: 'gpio_read_aux()는 Pin 8(CONTACTOR_AUX)이 LOW일 때 출력 핀(Pin 0~2) 상태와 무관하게 false를 반환해야 합니다.',
    manualSectionId: 'mcu-gpio',
  },
  {
    id: 2,
    name: 'AUX HIGH(1) 판독',
    summary: 'gpio_read_aux()는 GPIO->IN Pin 8(CONTACTOR_AUX)이 HIGH일 때 true를 반환해야 합니다.',
    manualSectionId: 'mcu-gpio',
  },
  {
    id: 3,
    name: '출력 구동 중 AUX HIGH(1) 판독',
    summary: 'gpio_read_aux()는 LED/코일 출력이 켜진 상태에서도 Pin 8 입력을 정확히 읽어 true를 반환해야 합니다.',
    manualSectionId: 'mcu-gpio',
  },
  {
    id: 4,
    name: 'AUX LOW ↔ HIGH 실시간 토글 추적',
    summary: 'gpio_read_aux()는 캐싱 없이 매 호출마다 volatile GPIO->IN 레지스터를 읽어 토글 변화를 즉시 반영해야 합니다.',
    manualSectionId: 'mcu-gpio',
  },
];

const STAGE_1_3_SCENARIOS: readonly HarnessScenarioMeta[] = [
  {
    id: 1,
    name: 'UART0->SR.TX_READY 폴링 및 연속 바이트 전송',
    summary: 'uart0_putc()는 UART0->SR bit 0 (TX_READY == 1)을 폴링한 뒤 UART0->TXDR에 써야 연속 바이트가 드롭되지 않습니다.',
    manualSectionId: 'mcu-uart0',
  },
  {
    id: 2,
    name: 'uart0_puts() 문자열 순차 전송',
    summary: 'uart0_puts()는 NULL 종료 문자열의 모든 문자를 빈 문자열 포함 누락 없이 순서대로 전송해야 합니다.',
    manualSectionId: 'mcu-uart0',
  },
  {
    id: 3,
    name: 'uart0_put_dec(0) 0 출력 처리',
    summary: 'uart0_put_dec(0)은 빈 출력이 아닌 문자 "0"을 전송해야 합니다.',
    manualSectionId: 'mcu-uart0',
  },
  {
    id: 4,
    name: 'uart0_put_dec() 양의 정수 10진 출력',
    summary: 'uart0_put_dec(12345)는 상위 자릿수부터 정확한 10진 ASCII 문자열을 전송해야 합니다.',
    manualSectionId: 'mcu-uart0',
  },
  {
    id: 5,
    name: 'uart0_put_dec() 음수 및 INT32_MIN 출력',
    summary: 'uart0_put_dec()는 음수 부호("-")와 INT32_MIN(-2147483648)을 부호 오버플로 없이 정확히 출력해야 합니다.',
    manualSectionId: 'mcu-uart0',
  },
];

const STAGE_1_4_SCENARIOS: readonly HarnessScenarioMeta[] = [
  {
    id: 1,
    name: 'ADC0->SR.EOC 폴링 및 12-bit 원시값 판독',
    summary: 'adc0_read_raw()는 ADC0->CR에 CH_SEL과 START(bit 4)를 쓴 뒤 SR.EOC(bit 0 == 1)를 폴링해 DR[11:0]을 읽어야 합니다.',
    manualSectionId: 'mcu-adc0',
  },
  {
    id: 2,
    name: 'CP 양극성(+12V/+9V/+6V/0V/-12V) 정수 mV 환산',
    summary: 'adc0_read_cp_mv()는 CH0 원시값을 ((int32_t)raw - 2048) * 8 공식으로 부호 있는 mV로 환산해야 합니다.',
    manualSectionId: 'mcu-adc0',
  },
  {
    id: 3,
    name: 'PP 단극성(0V~3.3V) 정수 mV 환산',
    summary: 'adc0_read_pp_mv()는 CH1 원시값을 1 LSB = 1 mV 스케일로 정수 mV 환산해야 합니다.',
    manualSectionId: 'mcu-adc0',
  },
  {
    id: 4,
    name: '미할당 채널 0 반환 및 CH0/CH1 채널 격리',
    summary: '미할당 채널(2 이상) 조회 시 0을 반환하며 CH0/CH1 연속 전환 시 채널 간 오차가 없어야 합니다.',
    manualSectionId: 'mcu-adc0',
  },
];

const STAGE_1_5_SCENARIOS: readonly HarnessScenarioMeta[] = [
  {
    id: 1,
    name: '누적 1-2: GPIO 출력 설정 및 인접 비트 보존',
    summary: '단일 코드베이스의 gpio_init_outputs 및 LED/코일 제어 함수가 기존 1-2 비트 보존 계약을 유지해야 합니다.',
    manualSectionId: 'mcu-gpio',
  },
  {
    id: 2,
    name: '누적 1-3: gpio_read_aux() 입력 판독',
    summary: '단일 코드베이스의 gpio_read_aux()가 Pin 8(CONTACTOR_AUX) 토글을 정확히 반환해야 합니다.',
    manualSectionId: 'mcu-gpio',
  },
  {
    id: 3,
    name: '누적 1-4: UART0 문자열 및 정수 전송',
    summary: '단일 코드베이스의 uart0_putc/uart0_puts/uart0_put_dec()가 TX_READY 폴링으로 정확히 출력해야 합니다.',
    manualSectionId: 'mcu-uart0',
  },
  {
    id: 4,
    name: '누적 1-5: ADC0 CP/PP 정수 mV 환산',
    summary: '단일 코드베이스의 adc0_read_raw/adc0_read_cp_mv/adc0_read_pp_mv()가 1-5 계약을 유지해야 합니다.',
    manualSectionId: 'mcu-adc0',
  },
  {
    id: 5,
    name: 'POST PASS: AUX=0 & CP +12V ± 1V 판정 및 UART 리포트',
    summary: 'AUX==0이고 CP가 11000~13000 mV일 때 post_run()은 true를 반환하고 STATUS_LED ON, FAULT_LED OFF, UART0 "POST:PASS CP=<mv>\\n"을 출력해야 합니다.',
    manualSectionId: 'mcu-adc0',
  },
  {
    id: 6,
    name: 'POST FAIL: 코일 OFF 시 AUX==1 고착 감지',
    summary: 'CONTACTOR_COIL OFF 후 AUX==1이면 post_run()은 false를 반환하고 COIL OFF, FAULT_LED ON, UART0 "POST:FAIL AUX=1 CP=<mv>\\n"을 출력해야 합니다.',
    manualSectionId: 'mcu-gpio',
  },
  {
    id: 7,
    name: 'POST FAIL: CP 전압 범위(11000~13000 mV) 이탈 감지',
    summary: 'CP가 11000~13000 mV 범위를 벗어나면 post_run()은 false를 반환하고 COIL OFF, FAULT_LED ON, UART0 "POST:FAIL AUX=0 CP=<mv>\\n"을 출력해야 합니다.',
    manualSectionId: 'mcu-adc0',
  },
];

export const CH1_HARNESS_SCENARIOS: Readonly<Record<string, readonly HarnessScenarioMeta[]>> = {
  '1-1': STAGE_1_1_BITMASK_SCENARIOS,
  '1-2': STAGE_1_1_SCENARIOS,
  '1-3': STAGE_1_2_SCENARIOS,
  '1-4': STAGE_1_3_SCENARIOS,
  '1-5': STAGE_1_4_SCENARIOS,
  'ch1-cert': STAGE_1_5_SCENARIOS,
};
