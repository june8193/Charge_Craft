import type { BuildDiagnostic } from '../build/DiagnosticsParser';
import type { BuildResult } from '../build/BuildEngine';
import type { ParsedElf } from '../build/ElfParser';
import { normalizeStageId } from '../curriculum/curriculumData';
import {
  getRegressionGroupStageIds,
  getStagePolicy,
} from '../curriculum/stagePolicyCatalog';
import type { StageProgressEntry } from '../persistence/SaveSchema';
import {
  getDefaultPhysicalScenarios,
  runPhysicalPinTimeline,
  type PhysicalPinScenario,
} from './PhysicalPinVerifier';
import { SimulationSession, type SimulationSnapshot } from './SimulationSession';

export type {
  PhysicalPinInputState,
  PhysicalPinObservation,
  PhysicalPinScenario,
  PhysicalPinStep,
  PhysicalPinTim0Expectation,
} from './PhysicalPinVerifier';

export type VerificationHaltReason =
  | 'ebreak_pass'
  | 'ebreak_fail'
  | 'hard_fault'
  | 'timeout';

export type ScenarioStatus = 'passed' | 'failed' | 'pending';

export interface VerificationScenarioResult {
  id: number;
  name: string;
  status: ScenarioStatus;
  snapshot?: SimulationSnapshot;
  failureSummary?: string;
}

export interface VerificationResult {
  stageId: string;
  passed: boolean;
  haltReason: VerificationHaltReason;
  failedScenarioId: number | null;
  scenarios: VerificationScenarioResult[];
  failureDiagnostic: BuildDiagnostic | null;
  snapshot: SimulationSnapshot;
}

interface ScenarioMeta {
  id: number;
  name: string;
  summary: string;
  manualSectionId: string;
}

const STAGE_0_1_SCENARIOS: readonly ScenarioMeta[] = [
  {
    id: 1,
    name: 'Pin 1 DIR 출력 설정 및 인접 비트 보존',
    summary: 'tutorial_turn_on_status_led()는 GPIO_DIR의 Pin 1 비트를 1로 설정하면서 기존 인접 비트를 보존해야 합니다.',
    manualSectionId: 'mcu-gpio',
  },
  {
    id: 2,
    name: 'Pin 1 STATUS_LED ON',
    summary: 'tutorial_turn_on_status_led()는 GPIO_OUT의 Pin 1(STATUS_LED) 비트를 1로 설정하면서 인접 비트를 보존해야 합니다.',
    manualSectionId: 'mcu-gpio',
  },
];

const STAGE_1_1_BITMASK_SCENARIOS: readonly ScenarioMeta[] = [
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

const STAGE_1_1_SCENARIOS: readonly ScenarioMeta[] = [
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

const STAGE_1_2_SCENARIOS: readonly ScenarioMeta[] = [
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

const STAGE_1_3_SCENARIOS: readonly ScenarioMeta[] = [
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

const STAGE_1_4_SCENARIOS: readonly ScenarioMeta[] = [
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

const STAGE_1_5_SCENARIOS: readonly ScenarioMeta[] = [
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

const STAGE_2_1_SCENARIOS: readonly ScenarioMeta[] = [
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

const STAGE_2_2_SCENARIOS: readonly ScenarioMeta[] = [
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

const STAGE_B1_SCENARIOS: readonly ScenarioMeta[] = [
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

const STAGE_2_3_SCENARIOS: readonly ScenarioMeta[] = [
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

const STAGE_2_4_SCENARIOS: readonly ScenarioMeta[] = [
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

const STAGE_2_5_SCENARIOS: readonly ScenarioMeta[] = [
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

const STAGE_B3_SCENARIOS: readonly ScenarioMeta[] = [
  {
    id: 1,
    name: '전류/NTC 온도 IIR 필터 수렴 정확도 검증',
    summary: '64샘플 스텝 응답 후 전류(16.0 A ± 0.2 A)와 NTC 온도(45.0 °C ± 0.5 °C)가 허용 오차 내로 수렴해야 합니다.',
    manualSectionId: 'c-fpu-guide',
  },
  {
    id: 2,
    name: '실시간 센서 필터 사이클 예산 통과 (<= 30,000 cyc)',
    summary: '단정밀도 HW FPU(-march=rv32imf) + float 리터럴(f 접미사) 또는 고정소수점 최적화로 Soft-Float/double 승격 오버헤드를 제거해야 합니다.',
    manualSectionId: 'c-fpu-guide',
  },
];

const SCENARIOS_BY_STAGE: Record<string, readonly ScenarioMeta[]> = {
  '0-1': STAGE_0_1_SCENARIOS,
  '1-1': STAGE_1_1_BITMASK_SCENARIOS,
  '1-2': STAGE_1_1_SCENARIOS,
  '1-3': STAGE_1_2_SCENARIOS,
  '1-4': STAGE_1_3_SCENARIOS,
  '1-5': STAGE_1_4_SCENARIOS,
  'ch1-cert': STAGE_1_5_SCENARIOS,
  '2-1': STAGE_2_1_SCENARIOS,
  '2-2': STAGE_2_2_SCENARIOS,
  b1: STAGE_B1_SCENARIOS,
  '2-3': STAGE_2_3_SCENARIOS,
  '2-4': STAGE_2_4_SCENARIOS,
  'ch2-cert': STAGE_2_5_SCENARIOS,
  b3: STAGE_B3_SCENARIOS,
};

export const CH1_GENERAL_STAGE_IDS = getRegressionGroupStageIds('ch1');
export const CH2_GENERAL_STAGE_IDS = getRegressionGroupStageIds('ch2');
export const CH3_GENERAL_STAGE_IDS = getRegressionGroupStageIds('ch3');
export const CH4_GENERAL_STAGE_IDS = getRegressionGroupStageIds('ch4');
export const CH5_GENERAL_STAGE_IDS = getRegressionGroupStageIds('ch5');

export interface RecheckChapterOptions {
  verifyElf?: (elf: ParsedElf, stageId: string) => Promise<VerificationResult>;
  getScenarioRev?: (stageId: string) => number;
}

export interface VerificationScenarioMeta {
  id: number;
  name: string;
}

/**
 * Returns the ordered Verification Scenario metadata (id and name) for any stage.
 */
export function getStageVerificationScenarios(stageId: string): VerificationScenarioMeta[] {
  const policy = getStagePolicy(stageId);
  const scenarios: readonly { id: number; name: string }[] =
    policy.verifyKind === 'makefile'
      ? getDefaultPhysicalScenarios(policy.id)
      : (SCENARIOS_BY_STAGE[policy.id] ?? STAGE_1_1_SCENARIOS);
  return scenarios.map((scenario) => ({
    id: scenario.id,
    name: scenario.name,
  }));
}

async function recheckChapterStages(
  chapterStageIds: readonly string[],
  activeStageId: string,
  progress: Record<string, StageProgressEntry>,
  buildStageVerify: (stageId: string) => Promise<BuildResult>,
  options?: RecheckChapterOptions,
): Promise<Record<string, StageProgressEntry> | null> {
  if (!chapterStageIds.includes(activeStageId)) {
    return null;
  }
  const stagesToRecheck = chapterStageIds.filter(
    (id) =>
      id !== activeStageId &&
      (progress[id]?.status === 'cleared' || progress[id]?.status === 'needs_reverify'),
  );
  if (stagesToRecheck.length === 0) {
    return null;
  }

  const runner = options?.verifyElf ? null : new VerificationRunner();
  const nextProgress: Record<string, StageProgressEntry> = { ...progress };
  for (const prevStageId of stagesToRecheck) {
    const prevEntry = nextProgress[prevStageId];
    const buildRes = await buildStageVerify(prevStageId);
    let passed = false;
    if (buildRes.ok) {
      if (options?.verifyElf) {
        passed = (await options.verifyElf(buildRes.elf, prevStageId)).passed;
      } else {
        passed = runner!.runStage(new SimulationSession(), buildRes.elf, prevStageId).passed;
      }
    }
    const preservedRev = options?.getScenarioRev
      ? options.getScenarioRev(prevStageId)
      : prevEntry?.verifiedScenarioRev;
    nextProgress[prevStageId] = passed
      ? {
          status: 'cleared',
          clearedAt: prevEntry?.clearedAt ?? new Date().toISOString(),
          ...(preservedRev !== undefined ? { verifiedScenarioRev: preservedRev } : {}),
        }
      : { ...prevEntry, status: 'needs_reverify' };
  }
  return nextProgress;
}

/**
 * Re-verifies previously cleared (or needs_reverify) stages in the active stage's
 * chapter regression group, delegating ELF execution through `options.verifyElf` when provided
 * and preserving `clearedAt` and `verifiedScenarioRev` for stages that pass.
 */
export async function recheckChapterRegression(
  activeStageId: string,
  progress: Record<string, StageProgressEntry>,
  buildStageVerify: (stageId: string) => Promise<BuildResult>,
  options?: RecheckChapterOptions,
): Promise<Record<string, StageProgressEntry> | null> {
  const group = getStagePolicy(activeStageId).regressionGroup;
  if (!group) {
    return null;
  }
  return recheckChapterStages(
    getRegressionGroupStageIds(group),
    activeStageId,
    progress,
    buildStageVerify,
    options,
  );
}

/**
 * Re-verifies previously cleared (or needs_reverify) Ch 1 general stages
 * after a Verify run on another general Ch 1 stage, returning updated progress
 * or null if no rechecks were needed.
 */
export async function recheckCh1Stages(
  activeStageId: string,
  progress: Record<string, StageProgressEntry>,
  buildStageVerify: (stageId: string) => Promise<BuildResult>,
): Promise<Record<string, StageProgressEntry> | null> {
  return recheckChapterStages(CH1_GENERAL_STAGE_IDS, activeStageId, progress, buildStageVerify);
}

/**
 * Re-verifies previously cleared (or needs_reverify) Ch 2 general stages (2-1..2-4, excluding B1)
 * after a Verify run on another general Ch 2 stage, returning updated progress
 * or null if no rechecks were needed.
 */
export async function recheckCh2Stages(
  activeStageId: string,
  progress: Record<string, StageProgressEntry>,
  buildStageVerify: (stageId: string) => Promise<BuildResult>,
): Promise<Record<string, StageProgressEntry> | null> {
  return recheckChapterStages(CH2_GENERAL_STAGE_IDS, activeStageId, progress, buildStageVerify);
}

/**
 * Re-verifies previously cleared (or needs_reverify) Ch 3 general stages (3-1..3-3, excluding B2)
 * after a Verify run on another general Ch 3 stage, returning updated progress
 * or null if no rechecks were needed.
 */
export async function recheckCh3Stages(
  activeStageId: string,
  progress: Record<string, StageProgressEntry>,
  buildStageVerify: (stageId: string) => Promise<BuildResult>,
): Promise<Record<string, StageProgressEntry> | null> {
  return recheckChapterStages(CH3_GENERAL_STAGE_IDS, activeStageId, progress, buildStageVerify);
}

/**
 * Re-verifies previously cleared (or needs_reverify) Ch 4 general stages (4-1..4-3)
 * after a Verify run on another general Ch 4 stage, returning updated progress
 * or null if no rechecks were needed.
 */
export async function recheckCh4Stages(
  activeStageId: string,
  progress: Record<string, StageProgressEntry>,
  buildStageVerify: (stageId: string) => Promise<BuildResult>,
): Promise<Record<string, StageProgressEntry> | null> {
  return recheckChapterStages(CH4_GENERAL_STAGE_IDS, activeStageId, progress, buildStageVerify);
}

const VERIFY_SYSCALL_SET_AUX = 1;
const VERIFY_SYSCALL_UART_GET_LEN = 2;
const VERIFY_SYSCALL_UART_GET_BYTE = 3;
const VERIFY_SYSCALL_UART_CLEAR = 4;
const VERIFY_SYSCALL_SET_CP_MV = 5;
const VERIFY_SYSCALL_SET_PP_MV = 6;
const VERIFY_SYSCALL_SCENARIO_PASS = 7;

const DEFAULT_MAX_VERIFY_CYCLES = 500_000;
const VERIFY_STEP_CHUNK_CYCLES = 10_000;

function formatHex32(value: number): string {
  return `0x${(value >>> 0).toString(16).padStart(8, '0')}`;
}

function findInterruptedScenarioId(
  stageScenarios: readonly ScenarioMeta[],
  passedSnapshots: ReadonlyMap<number, SimulationSnapshot>,
  lastPassedScenarioId: number,
): number | null {
  if (stageScenarios.length === 0) {
    return null;
  }
  const nextPending =
    stageScenarios.find(
      (meta) => meta.id > lastPassedScenarioId && !passedSnapshots.has(meta.id),
    ) ?? stageScenarios.find((meta) => !passedSnapshots.has(meta.id));
  return nextPending?.id ?? stageScenarios[stageScenarios.length - 1]!.id;
}

export interface BuildVerificationScenarioResultsOptions {
  scenarios: readonly { id: number; name: string }[];
  passed: boolean;
  failedScenarioId: number | null;
  passedSnapshots: ReadonlyMap<number, SimulationSnapshot>;
  finalSnapshot?: SimulationSnapshot;
  failureSummary?: string;
}

/**
 * Maps scenario metadata and captured checkpoint snapshots into VerificationScenarioResult rows.
 */
export function buildVerificationScenarioResults({
  scenarios,
  passed,
  failedScenarioId,
  passedSnapshots,
  finalSnapshot,
  failureSummary,
}: BuildVerificationScenarioResultsOptions): VerificationScenarioResult[] {
  return scenarios.map((meta) => {
    const capturedSnapshot = passedSnapshots.get(meta.id);
    if (passed) {
      const snapshot = capturedSnapshot ?? finalSnapshot;
      return {
        id: meta.id,
        name: meta.name,
        status: 'passed',
        ...(snapshot ? { snapshot } : {}),
      };
    }
    if (capturedSnapshot || (failedScenarioId !== null && meta.id < failedScenarioId)) {
      return {
        id: meta.id,
        name: meta.name,
        status: 'passed',
        ...(capturedSnapshot ? { snapshot: capturedSnapshot } : {}),
      };
    }
    if (failedScenarioId !== null && meta.id === failedScenarioId) {
      return {
        id: meta.id,
        name: meta.name,
        status: 'failed',
        ...(finalSnapshot ? { snapshot: finalSnapshot } : {}),
        ...(failureSummary ? { failureSummary } : {}),
      };
    }
    return { id: meta.id, name: meta.name, status: 'pending' };
  });
}

export interface RunVerifyOptions {
  maxCycles?: number;
  physicalScenarios?: readonly PhysicalPinScenario[];
}

/**
 * Pure TypeScript stage verification runner.
 * Executes Ch 1~2 `-e __verify_main` ELFs via ecall/ebreak harness,
 * and Ch 3+ normal `_start -> main` ELFs via Virtual MCU physical pin & waveform timelines.
 */
export class VerificationRunner {
  runStage(
    session: SimulationSession,
    elf: ParsedElf,
    stageId: string,
    options: RunVerifyOptions = {},
  ): VerificationResult {
    const normalizedStage = normalizeStageId(stageId);
    const policy = getStagePolicy(normalizedStage);
    if (
      options.physicalScenarios ||
      policy.verifyKind === 'makefile'
    ) {
      session.loadElf(elf);
      const scenarios =
        options.physicalScenarios ?? getDefaultPhysicalScenarios(normalizedStage);
      return runPhysicalPinTimeline(session, stageId, scenarios, VERIFY_STEP_CHUNK_CYCLES);
    }

    const stageScenarios = SCENARIOS_BY_STAGE[normalizedStage] ?? STAGE_1_1_SCENARIOS;
    const maxCycles = options.maxCycles ?? DEFAULT_MAX_VERIFY_CYCLES;
    session.loadElf(elf);

    const passedSnapshots = new Map<number, SimulationSnapshot>();
    let lastPassedScenarioId = 0;

    let totalCycles = 0;
    while (totalCycles < maxCycles) {
      const chunk = Math.min(VERIFY_STEP_CHUNK_CYCLES, maxCycles - totalCycles);
      const step = session.step(chunk);
      totalCycles += step.cyclesExecuted;
      if (step.status === 'fault') {
        break;
      }
      if (step.status === 'halted') {
        const ecall = session.consumeEcall();
        if (ecall) {
          if (ecall.syscallId === VERIFY_SYSCALL_SET_AUX) {
            session.applyTestbedStimulus({ auxOn: ecall.arg0 !== 0 });
          } else if (ecall.syscallId === VERIFY_SYSCALL_UART_GET_LEN) {
            session.setEcallReturn(session.getUartByteLength());
          } else if (ecall.syscallId === VERIFY_SYSCALL_UART_GET_BYTE) {
            session.setEcallReturn(session.getUartByteAt(ecall.arg0));
          } else if (ecall.syscallId === VERIFY_SYSCALL_UART_CLEAR) {
            session.clearUartOutput();
          } else if (ecall.syscallId === VERIFY_SYSCALL_SET_CP_MV) {
            session.applyTestbedStimulus({ cpMv: ecall.arg0 | 0 });
          } else if (ecall.syscallId === VERIFY_SYSCALL_SET_PP_MV) {
            session.applyTestbedStimulus({ ppMv: ecall.arg0 | 0 });
          } else if (ecall.syscallId === VERIFY_SYSCALL_SCENARIO_PASS) {
            const scenarioId = ecall.arg0 >>> 0;
            passedSnapshots.set(scenarioId, session.getSnapshot());
            if (scenarioId > lastPassedScenarioId) {
              lastPassedScenarioId = scenarioId;
            }
          }
          continue;
        }
        break;
      }
      if (step.cyclesExecuted === 0) {
        break;
      }
    }

    const snapshot = session.getSnapshot();

    if (snapshot.status === 'fault' && snapshot.hardFault) {
      const fault = snapshot.hardFault;
      const failedScenarioId = findInterruptedScenarioId(
        stageScenarios,
        passedSnapshots,
        lastPassedScenarioId,
      );
      const failureSummary = `HardFault: ${fault.reason}`;
      return {
        stageId,
        passed: false,
        haltReason: 'hard_fault',
        failedScenarioId,
        scenarios: buildVerificationScenarioResults({
          scenarios: stageScenarios,
          passed: false,
          failedScenarioId,
          passedSnapshots,
          finalSnapshot: snapshot,
          failureSummary,
        }),
        failureDiagnostic: {
          stage: 'runtime',
          stageLabel: 'HardFault',
          severity: 'error',
          message: fault.reason,
          explanation: `검증 중 PC=${formatHex32(fault.pc)}에서 잘못된 메모리 접근(${formatHex32(fault.faultAddress)})이 발생했습니다.`,
          file: fault.file,
          line: fault.line,
          column: fault.column,
          manualSectionId: 'mcu-memory-map',
        },
        snapshot,
      };
    }

    const report = session.getVerifyReportRegisters();
    if (snapshot.status === 'halted' && report) {
      if (report.status === 0) {
        return {
          stageId,
          passed: true,
          haltReason: 'ebreak_pass',
          failedScenarioId: null,
          scenarios: buildVerificationScenarioResults({
            scenarios: stageScenarios,
            passed: true,
            failedScenarioId: null,
            passedSnapshots,
            finalSnapshot: snapshot,
          }),
          failureDiagnostic: null,
          snapshot,
        };
      }

      const meta =
        stageScenarios.find((s) => s.id === report.scenarioId) ?? stageScenarios[0];
      const failureSummary = `기대값: ${formatHex32(report.expected)}, 실제값: ${formatHex32(report.actual)}`;
      return {
        stageId,
        passed: false,
        haltReason: 'ebreak_fail',
        failedScenarioId: report.scenarioId,
        scenarios: buildVerificationScenarioResults({
          scenarios: stageScenarios,
          passed: false,
          failedScenarioId: report.scenarioId,
          passedSnapshots,
          finalSnapshot: snapshot,
          failureSummary,
        }),
        failureDiagnostic: {
          stage: 'runtime',
          stageLabel: `Verify 실패 #${report.scenarioId}`,
          severity: 'error',
          message: `${meta.name} 검증 실패`,
          explanation: `${meta.summary} (${failureSummary})`,
          file: 'src/main.c',
          line: null,
          column: null,
          manualSectionId: meta.manualSectionId,
        },
        snapshot,
      };
    }

    const isB1Timeout = normalizeStageId(stageId) === 'b1';
    const failedScenarioId = findInterruptedScenarioId(
      stageScenarios,
      passedSnapshots,
      lastPassedScenarioId,
    );
    const timeoutSummary = isB1Timeout
      ? '타임아웃: -O2 volatile 누락 의심 (제한 사이클 초과)'
      : `타임아웃: 제한 사이클(${maxCycles.toLocaleString()} cyc) 초과`;
    return {
      stageId,
      passed: false,
      haltReason: 'timeout',
      failedScenarioId,
      scenarios: buildVerificationScenarioResults({
        scenarios: stageScenarios,
        passed: false,
        failedScenarioId,
        passedSnapshots,
        finalSnapshot: snapshot,
        failureSummary: timeoutSummary,
      }),
      failureDiagnostic: {
        stage: 'runtime',
        stageLabel: 'Verify 타임아웃',
        severity: 'error',
        message: `검증 제한 사이클(${maxCycles.toLocaleString()} cyc)을 초과해 정지했습니다.`,
        explanation: isB1Timeout
          ? '-O2 최적화에서 volatile이 누락된 MMIO 포인터 폴링이 무한 루프로 최적화되었습니다. 포인터에 volatile 키워드를 추가하세요.'
          : '작성한 스테이지 함수 내부에 무한 루프(while(1))가 없는지 확인하세요.',
        file: isB1Timeout ? 'src/b1_volatile.c' : 'src/main.c',
        line: null,
        column: null,
        manualSectionId: isB1Timeout ? 'c-volatile-o2' : 'mcu-gpio',
      },
      snapshot,
    };
  }
}
