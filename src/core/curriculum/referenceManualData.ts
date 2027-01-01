export type ManualTabId = 'mcu' | 'iec' | 'c-guide' | 'concepts';
export type RegisterAccess = 'R' | 'W' | 'RW' | 'R/W1C' | 'W1C';

export interface MemoryMapRegion {
  baseAddress: string;
  endAddress: string;
  name: string;
  size: string;
  permissions: string;
  description: string;
}

export interface BitfieldSpec {
  bits: string;
  name: string;
  access: RegisterAccess;
  resetValue: string;
  description: string;
}

export interface RegisterSpec {
  name: string;
  baseAddress: string;
  offset: string;
  address: string;
  access: RegisterAccess;
  resetValue: string;
  summary: string;
  bitfields: readonly BitfieldSpec[];
}

export interface ManualSection {
  id: string;
  tabId: ManualTabId;
  title: string;
  unlocked: boolean;
  unlockedFromStage?: string;
  unlockMilestone?: string;
  summary: string;
  keywords: readonly string[];
  paragraphs: readonly string[];
  mermaidDiagrams?: readonly { label: string; code: string }[];
  codeExamples?: readonly { label: string; code: string }[];
  memoryMap?: readonly MemoryMapRegion[];
  registers?: readonly RegisterSpec[];
  relatedSectionId?: string;
}

export interface ManualTabMeta {
  id: ManualTabId;
  label: string;
}

export const MANUAL_TABS: readonly ManualTabMeta[] = [
  { id: 'mcu', label: 'Virtual MCU Datasheet' },
  { id: 'iec', label: 'IEC 61851-1 & Testbed Spec' },
  { id: 'c-guide', label: 'C & Build Guide' },
  { id: 'concepts', label: 'Concepts & Help' },
];

export const MANUAL_SECTION_ALIASES: Record<string, string> = {
  'memory-map': 'mcu-memory-map',
  'iec-cp-pp': 'iec-cp-states',
};

export const MANUAL_SECTIONS: readonly ManualSection[] = [
  // --- Tab 1: Virtual MCU Datasheet ---
  {
    id: 'mcu-memory-map',
    tabId: 'mcu',
    title: '1. 메모리 맵 & 권한 보호 (Memory Map)',
    unlocked: true,
    summary:
      'RV32IM Virtual MCU(10 MHz, CPI=1)의 32비트 주소 공간 배치 및 HardFault 메모리 보호 규칙입니다.',
    keywords: ['memory map', 'flash', 'sram', 'mmio', '0x0800_0000', '0x2000_0000', '0x4000_0000', 'hardfault'],
    paragraphs: [
      '모든 주변장치 레지스터는 0x4000_0000부터 시작하는 MMIO 영역에 32비트 워드 정렬로 매핑됩니다.',
      '미매핑 영역 접근, Flash 쓰기, SRAM 명령어 실행 페치, 비정렬 또는 미할당 MMIO 접근 시 즉시 HardFault 트랩이 발생합니다.',
    ],
    memoryMap: [
      {
        baseAddress: '0x0000_0000',
        endAddress: '0x07FF_FFFF',
        name: 'Reserved / Unmapped',
        size: '128 MB',
        permissions: '---',
        description: 'NULL 역참조 포함 모든 R/W/X 접근 시 즉시 HardFault',
      },
      {
        baseAddress: '0x0800_0000',
        endAddress: '0x0803_FFFF',
        name: 'Flash',
        size: '256 KB',
        permissions: 'R-X',
        description: '프로그램 코드(.text) 및 읽기 전용 데이터(.rodata). 쓰기 시 HardFault',
      },
      {
        baseAddress: '0x2000_0000',
        endAddress: '0x2000_FFFF',
        name: 'SRAM',
        size: '64 KB',
        permissions: 'RW-',
        description: '.data, .bss, 스택(_stack_top = 0x2001_0000). 실행 페치 시 HardFault',
      },
      {
        baseAddress: '0x4000_0000',
        endAddress: '0x4000_FFFF',
        name: 'MMIO',
        size: '64 KB',
        permissions: 'RW-',
        description: '주변장치 제어 레지스터(32비트 워드 접근). 미할당 오프셋 접근 시 HardFault',
      },
    ],
  },
  {
    id: 'mcu-sys',
    tabId: 'mcu',
    title: '2. SYS — 시스템 제어 (0x4000_0000)',
    unlocked: true,
    summary: '리셋 원인(POR/WDT) 판별 및 10 MHz 고정 클럭 기반 64비트 사이클 카운터를 제공합니다.',
    keywords: ['sys', 'rst_sr', 'por_flag', 'wdt_flag', 'watchdog reset', 'cycle_lo', 'cycle_hi', '0x4000_0000', 'w1c', 'clock'],
    paragraphs: [
      'SYS 블록은 0x4000_0000 베이스 주소에 위치하며, 1 cycle = 0.1 µs (10 MHz) 단위로 단조 증가하는 카운터를 제공합니다.',
      '부팅 직후 RST_SR을 읽어 전원 리셋(POR_FLAG, bit 0)과 워치독 타임아웃 리셋(WDT_FLAG, bit 1)을 구분한 뒤, 읽은 값을 그대로 써서(W1C) 플래그를 클리어하세요.',
    ],
    registers: [
      {
        name: 'RST_SR',
        baseAddress: '0x4000_0000',
        offset: '+0x00',
        address: '0x4000_0000',
        access: 'R/W1C',
        resetValue: '0x0000_0001',
        summary: '리셋 원인 상태 레지스터 (W1C: 1을 쓰면 해당 플래그 클리어)',
        bitfields: [
          { bits: '31:2', name: 'RESERVED', access: 'R', resetValue: '0', description: '예약 비트 (항상 0)' },
          { bits: '1', name: 'WDT_FLAG', access: 'R/W1C', resetValue: '0', description: '워치독(WDT) 타임아웃 하드웨어 리셋 발생 플래그 (1 쓰기로 클리어)' },
          { bits: '0', name: 'POR_FLAG', access: 'R/W1C', resetValue: '1', description: 'Power-On Reset 발생 플래그 (1 쓰기로 클리어)' },
        ],
      },
      {
        name: 'CYCLE_LO',
        baseAddress: '0x4000_0000',
        offset: '+0x04',
        address: '0x4000_0004',
        access: 'R',
        resetValue: '0x0000_0000',
        summary: '64비트 실행 사이클 카운터 하위 32비트 (10 MHz)',
        bitfields: [
          { bits: '31:0', name: 'CYCLE_LO', access: 'R', resetValue: '0x0000_0000', description: '하위 32비트 사이클 카운트' },
        ],
      },
      {
        name: 'CYCLE_HI',
        baseAddress: '0x4000_0000',
        offset: '+0x08',
        address: '0x4000_0008',
        access: 'R',
        resetValue: '0x0000_0000',
        summary: '64비트 실행 사이클 카운터 상위 32비트 (10 MHz)',
        bitfields: [
          { bits: '31:0', name: 'CYCLE_HI', access: 'R', resetValue: '0x0000_0000', description: '상위 32비트 사이클 카운트' },
        ],
      },
    ],
  },
  {
    id: 'mcu-gpio',
    tabId: 'mcu',
    title: '3. GPIO — 범용 입출력 (0x4000_1000)',
    unlocked: true,
    summary: '16개의 입출력 핀(Pin 0~15)을 제어하고 핀 상태를 감지하는 32비트 GPIO 포트입니다.',
    keywords: ['gpio', 'dir', 'out', 'in', 'bsrr', '0x4000_1000', 'pin 0', 'pin 1', 'pin 2', 'pin 8', '16-pin'],
    relatedSectionId: 'testbed-1-1',
    paragraphs: [
      '1-1 ~ 1-3 스테이지에서는 mcu.h 없이 0x4000_1000 베이스 주소와 오프셋을 volatile uint32_t * 포인터로 직접 참조합니다.',
      '출력 핀을 제어할 때는 다른 핀의 비트를 덮어쓰지 않도록 1-1에서 만든 bit_utils.h 공용 함수(reg_set_bit, reg_clear_bit, reg_write_bit), 원시 RMW(|=, &= ~), 또는 원자적 BSRR 레지스터를 사용해야 합니다.',
    ],
    codeExamples: [
      {
        label: '포인터 기반 GPIO 기본 C 코드 예제 (Pin 1 출력 제어)',
        code: `#define GPIO_DIR (*(volatile uint32_t *)0x40001000)
#define GPIO_OUT (*(volatile uint32_t *)0x40001004)

// 1) Pin 1 방향을 출력(1)으로 설정 (다른 비트 보존)
GPIO_DIR |= (1u << 1);

// 2) Pin 1 출력 ON(1) / OFF(0)
GPIO_OUT |= (1u << 1);
GPIO_OUT &= ~(1u << 1);`,
      },
      {
        label: '1-1 bit_utils.h 공용 함수 재사용 예제 (1-2 이후 직접 #include 시)',
        code: `#include "bit_utils.h"

#define GPIO_DIR (*(volatile uint32_t *)0x40001000u)
#define GPIO_OUT (*(volatile uint32_t *)0x40001004u)
#define GPIO_IN  (*(volatile uint32_t *)0x40001008u)

reg_set_bit(&GPIO_DIR, 1u);
reg_write_bit(&GPIO_OUT, 1u, true);
bool aux = reg_read_bit(&GPIO_IN, 8u);`,
      },
    ],
    registers: [
      {
        name: 'DIR',
        baseAddress: '0x4000_1000',
        offset: '+0x00',
        address: '0x4000_1000',
        access: 'RW',
        resetValue: '0x0000_0000',
        summary: '핀 입출력 방향 설정 (1 = Output, 0 = Input)',
        bitfields: [
          { bits: '31:16', name: 'RESERVED', access: 'R', resetValue: '0', description: '예약 비트 (0 유지)' },
          { bits: '15:0', name: 'DIR[15:0]', access: 'RW', resetValue: '0x0000', description: 'Pin n 입출력 방향 설정 (n = 0..15, 0 = Input, 1 = Output)' },
        ],
      },
      {
        name: 'OUT',
        baseAddress: '0x4000_1000',
        offset: '+0x04',
        address: '0x4000_1004',
        access: 'RW',
        resetValue: '0x0000_0000',
        summary: '출력 래치 레지스터 (DIR=1인 핀에 논리 레벨 출력)',
        bitfields: [
          { bits: '31:16', name: 'RESERVED', access: 'R', resetValue: '0', description: '예약 비트 (0 유지)' },
          { bits: '15:0', name: 'OUT[15:0]', access: 'RW', resetValue: '0x0000', description: 'Pin n 출력 래치 값 (DIR[n] = 1인 핀에 논리 레벨 출력, RMW 시 인접 비트 보존 필수)' },
        ],
      },
      {
        name: 'IN',
        baseAddress: '0x4000_1000',
        offset: '+0x08',
        address: '0x4000_1008',
        access: 'R',
        resetValue: '0x0000_0000',
        summary: '핀 입력 상태 레지스터 (외부 핀 입력 및 활성 출력 반영)',
        bitfields: [
          { bits: '31:16', name: 'RESERVED', access: 'R', resetValue: '0', description: '예약 비트 (항상 0)' },
          { bits: '15:0', name: 'IN[15:0]', access: 'R', resetValue: '0x0000', description: 'Pin n 현재 입력 상태 (DIR[n] = 0이면 외부 핀 입력, DIR[n] = 1이면 현재 출력 구동 레벨 반영)' },
        ],
      },
      {
        name: 'BSRR',
        baseAddress: '0x4000_1000',
        offset: '+0x0C',
        address: '0x4000_100C',
        access: 'W',
        resetValue: '0x0000_0000',
        summary: '비트 단위 원자적 Set/Reset 레지스터 (읽기 시 항상 0 반환, Set 우선)',
        bitfields: [
          { bits: '31:16', name: 'BR[15:0]', access: 'W', resetValue: '0x0000', description: 'Bit Reset — bit (16 + n)에 1을 쓰면 OUT[n]을 0으로 원자적 클리어 (0 쓰기는 무시)' },
          { bits: '15:0', name: 'BS[15:0]', access: 'W', resetValue: '0x0000', description: 'Bit Set — bit n에 1을 쓰면 OUT[n]을 1로 원자적 세트 (동시 Set/Reset 시 Set 우선)' },
        ],
      },
    ],
  },
  {
    id: 'mcu-uart0',
    tabId: 'mcu',
    title: '4. UART0 — 시리얼 콘솔 (0x4000_2000)',
    unlocked: false,
    unlockedFromStage: '1-4',
    unlockMilestone: '1-4 스테이지 진입 시 해금',
    summary: '단방향 TX 전용 시리얼 콘솔 주변장치입니다. TXDR 쓰기 후 약 100 cycles(10 µs) 동안 SR.TX_READY가 0으로 유지됩니다.',
    keywords: ['uart0', 'uart', 'sr', 'txdr', 'tx_ready', '0x4000_2000', 'serial', 'polling'],
    paragraphs: [
      'UART0는 0x4000_2000 베이스 주소에 매핑된 단방향 송신(TX) 주변장치입니다. Build 2단계에서는 <mcu.h>의 UART0->SR 및 UART0->TXDR로 접근합니다.',
      'TXDR에 바이트를 쓰면 즉시 100 cycles(10 µs) 동안 전송 중(TX_READY = 0) 상태가 됩니다. TX_READY == 0인 상태에서 TXDR에 연속 쓰기를 시도하면 새 바이트는 드롭되므로, 매 바이트 전송 전 반드시 `while ((UART0->SR & 1u) == 0u) {}`로 폴링해야 합니다.',
    ],
    registers: [
      {
        name: 'SR',
        baseAddress: '0x4000_2000',
        offset: '+0x00',
        address: '0x4000_2000',
        access: 'R',
        resetValue: '0x0000_0001',
        summary: 'UART0 상태 레지스터 (bit 0 = TX_READY)',
        bitfields: [
          { bits: '31:1', name: 'RESERVED', access: 'R', resetValue: '0', description: '예약 비트 (항상 0)' },
          { bits: '0', name: 'TX_READY', access: 'R', resetValue: '1', description: '전송 가능 플래그 (1=전송 가능, 0=전송 중 ~100 cycles)' },
        ],
      },
      {
        name: 'TXDR',
        baseAddress: '0x4000_2000',
        offset: '+0x04',
        address: '0x4000_2004',
        access: 'W',
        resetValue: '0x0000_0000',
        summary: '송신 데이터 레지스터 (쓰기 전용, 읽기 시 항상 0 반환)',
        bitfields: [
          { bits: '31:8', name: 'RESERVED', access: 'W', resetValue: '0', description: '상위 비트 무시' },
          { bits: '7:0', name: 'DATA', access: 'W', resetValue: '0', description: 'TX 바이트 (TX_READY == 0일 때 쓰면 드롭됨)' },
        ],
      },
    ],
  },
  {
    id: 'mcu-adc0',
    tabId: 'mcu',
    title: '5. ADC0 — 12-bit 아날로그 변환기 (0x4000_3000)',
    unlocked: false,
    unlockedFromStage: '1-5',
    unlockMilestone: '1-5 스테이지 진입 시 해금',
    summary:
      '소프트웨어 START 및 TIM0 TRGO 하드웨어 트리거 기반 12-bit ADC입니다. 트리거 후 약 50 cycles(5 µs) 뒤 SR.EOC가 1이 되며 EOCIE=1일 때 IRQ_CTRL ADC0 IRQ(ISR_ADC0)를 발생시킵니다. DR 읽기 시 EOC가 클리어됩니다.',
    keywords: ['adc0', 'adc', 'cr', 'sr', 'dr', 'eoc', 'eocie', 'trig_src', 'trgo', 'start', 'ch_sel', '0x4000_3000', 'cp', 'pp', 'current', 'overcurrent', 'temp', 'ntc', 'ch2', 'ch3', 'mv', '5us'],
    paragraphs: [
      'ADC0는 0x4000_3000 베이스 주소에 매핑되며, CH0(CP 양극성), CH1(PP 단극성), CH2(충전 전류), CH3(INLET_TEMP, 인렛 NTC 온도) 전압을 12-bit(0~4095) 정수로 변환합니다.',
      'CH0 (CP 양극성): 0 V = 2048, 1 LSB = 8 mV → mV = ((int32_t)raw - 2048) * 8 (-16384 mV ~ +16376 mV).',
      'CH1 (PP 단극성): 0 V = 0, 1 LSB = 1 mV → mV = (int32_t)raw (0 mV ~ 4095 mV).',
      'CH2 (ADC0_CH_CURRENT, 충전 전류): 1 LSB = 20 mA → mA = raw * 20 (예: 35 A = 35,000 mA → raw = 1750, raw > 1750 시 과전류).',
      'CH3 (INLET_TEMP, 인렛 NTC 온도): 1 LSB = 1 mV, mV = temp_c * 20 + 500 (예: 25 °C = 1000 mV, 85 °C = 2200 mV → raw > 2200 시 과온도).',
      'CP PWM 에지 정착 시간 특성: TIM0 PWM 전이 직후 약 ~5 µs(50 cycles) 동안 CP 아날로그 전압은 과도 슬루/링잉 구간을 거칩니다. 비동기 폴링이 에지 직후 5 µs 이내에 완료되면 과도기 오독이 발생합니다.',
      'TIM0 TRGO 하드웨어 트리거(CR.TRIG_SRC = 01)와 CR.EOCIE = 1을 활성화하면 소프트웨어 START 없이 TIM0 위상(Update/Compare)에 맞춰 자동 변환(50 cycles)을 시작하고 완료 시 ISR_ADC0 인터럽트로 안정 구간 전압을 캡처합니다.',
      '미할당 채널(CH >= 4) 변환 결과는 0을 반환합니다. 기본 RV32IM(FPU OFF)에서는 Soft-Float 오버헤드(사이클·Flash 증가)가 발생하므로 정수(mV) 스케일링을 권장합니다.',
    ],
    registers: [
      {
        name: 'CR',
        baseAddress: '0x4000_3000',
        offset: '+0x00',
        address: '0x4000_3000',
        access: 'RW',
        resetValue: '0x0000_0000',
        summary: 'ADC0 제어 레지스터 (채널 선택, 트리거 소스, EOCIE 및 변환 시작)',
        bitfields: [
          { bits: '31:8', name: 'RESERVED', access: 'R', resetValue: '0', description: '예약 비트 (항상 0)' },
          { bits: '7:6', name: 'TRIG_SRC', access: 'RW', resetValue: '0', description: '변환 트리거 소스 (00: 소프트웨어 START, 01: TIM0_TRGO 하드웨어 트리거)' },
          { bits: '5', name: 'EOCIE', access: 'RW', resetValue: '0', description: '변환 완료 인터럽트 활성화 (1: SR.EOC 시 IRQ_CTRL ADC0 IRQ 발생)' },
          { bits: '4', name: 'START', access: 'W', resetValue: '0', description: '1 쓰기로 단일 변환 시작 (자동 클리어, 읽기 시 0)' },
          { bits: '3:0', name: 'CH_SEL', access: 'RW', resetValue: '0', description: '채널 선택 (0=CP 양극성, 1=PP 단극성, 2=CURRENT 20mA/LSB, 3=TEMP NTC mV, 기타=0)' },
        ],
      },
      {
        name: 'SR',
        baseAddress: '0x4000_3000',
        offset: '+0x04',
        address: '0x4000_3004',
        access: 'R',
        resetValue: '0x0000_0000',
        summary: 'ADC0 상태 레지스터 (bit 0 = EOC)',
        bitfields: [
          { bits: '31:1', name: 'RESERVED', access: 'R', resetValue: '0', description: '예약 비트 (항상 0)' },
          { bits: '0', name: 'EOC', access: 'R', resetValue: '0', description: '변환 완료 플래그 (START 시 0, ~50 cycles 후 1, DR 읽기 시 0으로 클리어)' },
        ],
      },
      {
        name: 'DR',
        baseAddress: '0x4000_3000',
        offset: '+0x08',
        address: '0x4000_3008',
        access: 'R',
        resetValue: '0x0000_0000',
        summary: 'ADC0 데이터 레지스터 (읽기 시 SR.EOC 클리어)',
        bitfields: [
          { bits: '31:12', name: 'RESERVED', access: 'R', resetValue: '0', description: '상위 비트 (항상 0)' },
          { bits: '11:0', name: 'DATA', access: 'R', resetValue: '0', description: '12-bit 변환 결과 (0 ~ 4095)' },
        ],
      },
    ],
  },
  {
    id: 'mcu-tim0',
    tabId: 'mcu',
    title: '6. TIM0 — 1 kHz PWM 타이머 (0x4000_5000)',
    unlocked: false,
    unlockedFromStage: '2-3',
    unlockMilestone: '2-3 스테이지 진입 시 해금',
    summary:
      '10 MHz 시스템 클럭 기반의 16-bit 프리스케일러·자동 리로드 타이머입니다. 고정 DC(+12V/-12V), 1 kHz CP PWM 출력, 주기 인터럽트(UIF/CCIF) 및 외부 CP PWM 입력 캡처(IC_PERIOD/IC_HIGH/IC_SR)를 지원합니다.',
    keywords: ['tim0', 'pwm', 'psc', 'arr', 'ccr', 'uif', 'ccif', 'ic_period', 'ic_high', 'ic_sr', 'input capture', '1khz', '10mhz', '0x4000_5000'],
    paragraphs: [
      'TIM0는 0x4000_5000 베이스 주소에 매핑되며, 프리스케일러(PSC)로 틱 주기를 tick = (PSC + 1) 코어 사이클로 분주합니다. 10 MHz(10 cycles/µs)에서 PSC = 9를 설정하면 1 µs 틱이 됩니다.',
      '1 kHz(주기 1000 µs) PWM 계산 공식: f_pwm = f_clk / ((PSC + 1) * ARR) = 10,000,000 / ((9 + 1) * 1000) = 1000 Hz (1 kHz). 듀티 사이클은 CCR / ARR (0 ~ ARR)이며 CNT < CCR 구간은 High(+12V/+9V/+6V), CNT >= CCR 구간은 Low(-12V)가 출력됩니다.',
      'SR의 UIF(bit 0) 및 CCIF(bit 1)는 R/W1C(1 쓰기로 클리어)입니다. ISR_TIM0 내부에서 TIM0->SR = 1u로 플래그를 클리어하지 않으면 인터럽트 라인이 계속 활성화되어 무한 재진입이 발생합니다.',
      '입력 캡처(Input Capture) 모드(EVCC Ch 3+): PWM_EN=0, EN=1 상태에서 충전기(EVSE)가 인가하는 외부 1 kHz CP PWM의 1주기(10 MHz 사이클 수)와 High 구간 사이클 수가 매 주기 완료 시 IC_PERIOD(+0x1C)와 IC_HIGH(+0x20)에 래치되며, IC_SR(+0x24) bit 0(CAP_FLAG)이 1로 세트됩니다. 읽기 후 TIM0->IC_SR = 1u(W1C)로 클리어하세요.',
    ],
    codeExamples: [
      {
        label: '1 kHz PWM 초기화 및 ISR_TIM0 W1C 클리어 예제',
        code: `#include <mcu.h>

static volatile uint32_t g_ticks = 0u;

void ISR_TIM0(void) {
  if ((TIM0->SR & 1u) != 0u) {
    TIM0->SR = 1u; /* R/W1C: UIF 클리어 */
    g_ticks++;
  }
  IRQ_CTRL->IPR = 1u; /* R/W1C: TIM0 IRQ 클리어 */
}

void pwm_init_50pct(void) {
  TIM0->PSC = 9u;     /* 10 MHz / (9 + 1) = 1 MHz (1 us tick) */
  TIM0->ARR = 1000u;  /* 1000 us = 1 kHz */
  TIM0->CCR = 500u;   /* 50% duty */
  TIM0->IER = 1u;     /* UIE */
  IRQ_CTRL->IER |= 1u;
  TIM0->CR = 0x3u;    /* EN | PWM_EN */
  __enable_irq();
}`,
      },
    ],
    registers: [
      {
        name: 'TIM0->CR',
        offset: '+0x00',
        address: '0x4000_5000',
        baseAddress: '0x4000_5000',
        access: 'RW',
        resetValue: '0x0000_0000',
        summary: 'TIM0 제어 레지스터',
        bitfields: [
          { bits: '4', name: 'DC_LOW', access: 'RW', resetValue: '0', description: 'PWM_EN=0일 때 고정 DC 레벨 (0: +12V, 1: -12V)' },
          { bits: '3:2', name: 'TRGO_MODE', access: 'RW', resetValue: '0', description: 'TRGO 트리거 출력 모드 (00: 비활성, 01: Update, 10: Compare, 11: Update+Compare)' },
          { bits: '1', name: 'PWM_EN', access: 'RW', resetValue: '0', description: 'CP PWM 출력 활성화 (0: 고정 DC, 1: 1 kHz PWM)' },
          { bits: '0', name: 'EN', access: 'RW', resetValue: '0', description: '타이머 카운터 활성화' },
        ],
      },
      {
        name: 'TIM0->PSC',
        offset: '+0x04',
        address: '0x4000_5004',
        baseAddress: '0x4000_5000',
        access: 'RW',
        resetValue: '0x0000_0000',
        summary: '16-bit 프리스케일러 (tick = (PSC + 1) cycles)',
        bitfields: [
          { bits: '15:0', name: 'PSC', access: 'RW', resetValue: '0', description: '분주비 값 (10 MHz에서 9 설정 시 1 µs 틱)' },
        ],
      },
      {
        name: 'TIM0->ARR',
        offset: '+0x08',
        address: '0x4000_5008',
        baseAddress: '0x4000_5000',
        access: 'RW',
        resetValue: '0x0000_03E8',
        summary: '16-bit 자동 리로드 주기 (기본값 1000)',
        bitfields: [
          { bits: '15:0', name: 'ARR', access: 'RW', resetValue: '1000', description: '카운터 주기 (1000 틱 = 1000 µs = 1 kHz)' },
        ],
      },
      {
        name: 'TIM0->CCR',
        offset: '+0x0C',
        address: '0x4000_500C',
        baseAddress: '0x4000_5000',
        access: 'RW',
        resetValue: '0x0000_01F4',
        summary: '16-bit 비교 일치값 (듀티 = CCR / ARR)',
        bitfields: [
          { bits: '15:0', name: 'CCR', access: 'RW', resetValue: '500', description: 'High 구간 틱 수 (0 ~ ARR)' },
        ],
      },
      {
        name: 'TIM0->SR',
        offset: '+0x10',
        address: '0x4000_5010',
        baseAddress: '0x4000_5000',
        access: 'R/W1C',
        resetValue: '0x0000_0000',
        summary: 'TIM0 상태 레지스터 (1 쓰기로 클리어)',
        bitfields: [
          { bits: '1', name: 'CCIF', access: 'R/W1C', resetValue: '0', description: '비교 일치 플래그 (1 쓰기로 클리어)' },
          { bits: '0', name: 'UIF', access: 'R/W1C', resetValue: '0', description: '주기 업데이트 플래그 (1 쓰기로 클리어)' },
        ],
      },
      {
        name: 'TIM0->IER',
        offset: '+0x14',
        address: '0x4000_5014',
        baseAddress: '0x4000_5000',
        access: 'RW',
        resetValue: '0x0000_0000',
        summary: 'TIM0 인터럽트 활성화 레지스터',
        bitfields: [
          { bits: '1', name: 'CCIE', access: 'RW', resetValue: '0', description: '비교 일치 인터럽트 활성화' },
          { bits: '0', name: 'UIE', access: 'RW', resetValue: '0', description: '주기 업데이트 인터럽트 활성화' },
        ],
      },
      {
        name: 'TIM0->CNT',
        offset: '+0x18',
        address: '0x4000_5018',
        baseAddress: '0x4000_5000',
        access: 'R',
        resetValue: '0x0000_0000',
        summary: '현재 타이머 카운터 값 (0 ~ ARR-1)',
        bitfields: [
          { bits: '15:0', name: 'CNT', access: 'R', resetValue: '0', description: '현재 틱 카운트' },
        ],
      },
      {
        name: 'TIM0->IC_PERIOD',
        offset: '+0x1C',
        address: '0x4000_501C',
        baseAddress: '0x4000_5000',
        access: 'R',
        resetValue: '0x0000_0000',
        summary: '입력 캡처 CP 1주기 사이클 수 (10 MHz 클럭 기준, 1 kHz = 10,000)',
        bitfields: [
          { bits: '31:0', name: 'IC_PERIOD', access: 'R', resetValue: '0', description: '최근 완료된 CP PWM 1주기 사이클 수' },
        ],
      },
      {
        name: 'TIM0->IC_HIGH',
        offset: '+0x20',
        address: '0x4000_5020',
        baseAddress: '0x4000_5000',
        access: 'R',
        resetValue: '0x0000_0000',
        summary: '입력 캡처 CP High 구간 사이클 수 (듀티‰ = IC_HIGH * 1000 / IC_PERIOD)',
        bitfields: [
          { bits: '31:0', name: 'IC_HIGH', access: 'R', resetValue: '0', description: '최근 완료된 CP PWM High 구간 사이클 수' },
        ],
      },
      {
        name: 'TIM0->IC_SR',
        offset: '+0x24',
        address: '0x4000_5024',
        baseAddress: '0x4000_5000',
        access: 'R/W1C',
        resetValue: '0x0000_0000',
        summary: '입력 캡처 상태 레지스터 (bit 0 = CAP_FLAG, 1 쓰기로 클리어)',
        bitfields: [
          { bits: '0', name: 'CAP_FLAG', access: 'R/W1C', resetValue: '0', description: '새 CP 주기 캡처 완료 플래그 (1 쓰기로 클리어)' },
        ],
      },
    ],
  },
  {
    id: 'mcu-irq-ctrl',
    tabId: 'mcu',
    title: '7. IRQ_CTRL — 선점형 인터럽트 컨트롤러 (0x4000_4000)',
    unlocked: false,
    unlockedFromStage: '2-3',
    unlockMilestone: '2-3 스테이지 진입 시 해금',
    summary:
      '우선순위 기반 선점형 인터럽트 컨트롤러입니다. crt0 약한 심볼 C 벡터 테이블(ISR_TIM0, ISR_ADC0, ISR_EXTI)과 __enable_irq()/__disable_irq() 헬퍼를 통해 ISR 진입·중첩·복귀를 제어합니다.',
    keywords: ['irq_ctrl', 'irq', 'isr', 'ier', 'ipr', 'prio0', 'gie', 'isr_tim0', 'isr_adc0', 'isr_exti', '__enable_irq', '__disable_irq', '0x4000_4000'],
    paragraphs: [
      'IRQ_CTRL은 0x4000_4000 베이스 주소에 매핑되며, 전역 인터럽트 활성화(GIE), 개별 인터럽트 활성화(IER), 펜딩 플래그(IPR, RW1C), 4-bit 우선순위(PRIO0)를 제공합니다.',
      '낮은 숫자일수록 높은 우선순위(0 = 최고, 15 = 최저)이며, 동일 우선순위일 때는 IRQ 번호가 낮은 쪽(bit 0 TIM0 < bit 1 ADC0 < bit 2 EXTI)이 먼저 실행됩니다. 실행 중인 ISR보다 높은 우선순위의 IRQ가 발생하면 즉시 선점(중첩) 후 mret로 복귀합니다.',
      'crt0는 ISR_TIM0, ISR_ADC0, ISR_EXTI 약한 심볼(.weak) C 벡터 테이블을 기본 스텁에 연결하므로, 필요한 ISR 함수만 C 코드에 정의하면 자동으로 벡터가 연결됩니다. ISR 내부에서 IRQ_CTRL->IPR에 해당 비트를 1로 써서(W1C) 펜딩을 클리어하세요.',
    ],
    codeExamples: [
      {
        label: 'C 벡터 테이블 오버라이드 및 임계 구역 예제',
        code: `#include <mcu.h>

volatile uint32_t g_ticks = 0;

void ISR_TIM0(void) {
  g_ticks++;
  IRQ_CTRL->IPR = (1u << 0); /* W1C: 펜딩 클리어 */
}

void ISR_ADC0(void) {
  /* PRIO0에서 ADC0 우선순위(0) < TIM0(2) 설정 시 ISR_TIM0 선점 가능 */
  IRQ_CTRL->IPR = (1u << 1);
}

int main(void) {
  IRQ_CTRL->PRIO0 = (0u << 4) | 2u; /* ADC0=0, TIM0=2 */
  IRQ_CTRL->IER = (1u << 0) | (1u << 1);
  __disable_irq();
  /* 임계 구역 */
  __enable_irq();
  while (1) {}
}`,
      },
    ],
    registers: [
      {
        name: 'IER',
        baseAddress: '0x4000_4000',
        offset: '+0x00',
        address: '0x4000_4000',
        access: 'RW',
        resetValue: '0x0000_0000',
        summary: '인터럽트 활성화 마스크 (1 = 해당 IRQ 허용)',
        bitfields: [
          { bits: '31:3', name: 'RESERVED', access: 'R', resetValue: '0', description: '예약 비트 (항상 0)' },
          { bits: '2', name: 'EXTI_IE', access: 'RW', resetValue: '0', description: 'EXTI 외부 안전 인터럽트 활성화 (IRQ 2)' },
          { bits: '1', name: 'ADC0_IE', access: 'RW', resetValue: '0', description: 'ADC0 변환 완료 인터럽트 활성화' },
          { bits: '0', name: 'TIM0_IE', access: 'RW', resetValue: '0', description: 'TIM0 타이머 인터럽트 활성화' },
        ],
      },
      {
        name: 'IPR',
        baseAddress: '0x4000_4000',
        offset: '+0x04',
        address: '0x4000_4004',
        access: 'R/W1C',
        resetValue: '0x0000_0000',
        summary: '인터럽트 펜딩 마스크 (1 쓰기로 클리어)',
        bitfields: [
          { bits: '31:3', name: 'RESERVED', access: 'R', resetValue: '0', description: '예약 비트 (항상 0)' },
          { bits: '2', name: 'EXTI_IP', access: 'R/W1C', resetValue: '0', description: 'EXTI 펜딩 플래그 (1 쓰기로 클리어)' },
          { bits: '1', name: 'ADC0_IP', access: 'R/W1C', resetValue: '0', description: 'ADC0 펜딩 플래그 (1 쓰기로 클리어)' },
          { bits: '0', name: 'TIM0_IP', access: 'R/W1C', resetValue: '0', description: 'TIM0 펜딩 플래그 (1 쓰기로 클리어)' },
        ],
      },
      {
        name: 'PRIO0',
        baseAddress: '0x4000_4000',
        offset: '+0x08',
        address: '0x4000_4008',
        access: 'RW',
        resetValue: '0x0000_0000',
        summary: 'IRQ 0~7 우선순위 (4-bit/IRQ, 낮은 숫자가 높은 우선순위)',
        bitfields: [
          { bits: '31:12', name: 'IRQ7_3_PRIO', access: 'RW', resetValue: '0', description: '예약 IRQ 3~7 우선순위 (각 4-bit)' },
          { bits: '11:8', name: 'EXTI_PRIO', access: 'RW', resetValue: '0', description: 'IRQ 2 (EXTI) 우선순위 (0=최고 ~ 15=최저)' },
          { bits: '7:4', name: 'ADC0_PRIO', access: 'RW', resetValue: '0', description: 'IRQ 1 (ADC0) 우선순위 (0=최고 ~ 15=최저)' },
          { bits: '3:0', name: 'TIM0_PRIO', access: 'RW', resetValue: '0', description: 'IRQ 0 (TIM0) 우선순위 (0=최고 ~ 15=최저)' },
        ],
      },
      {
        name: 'GIE',
        baseAddress: '0x4000_4000',
        offset: '+0x0C',
        address: '0x4000_400C',
        access: 'RW',
        resetValue: '0x0000_0000',
        summary: '전역 인터럽트 활성화 (bit 0 = 1일 때 선점 디스패치 허용)',
        bitfields: [
          { bits: '31:1', name: 'RESERVED', access: 'R', resetValue: '0', description: '예약 비트 (항상 0)' },
          { bits: '0', name: 'GIE', access: 'RW', resetValue: '0', description: '전역 인터럽트 활성화 (__enable_irq=1, __disable_irq=0)' },
        ],
      },
    ],
  },
  {
    id: 'mcu-exti',
    tabId: 'mcu',
    title: '8. EXTI — 외부 안전 인터럽트 (0x4000_6000)',
    unlocked: false,
    unlockedFromStage: '4-1',
    unlockMilestone: 'Chapter 4 (4-1~4-3) 진입 시 해금',
    summary:
      'RCD 누전 트립(AC 30 mA / DC 6 mA) 등 즉각적인 차단이 필요한 외부 안전 에지 이벤트를 감지하고 IRQ_CTRL IRQ 2(ISR_EXTI)로 즉시 선점하는 주변장치입니다.',
    keywords: ['exti', 'rcd', 'isr_exti', 'cr', 'sr', 'ier', 'rising', 'falling', '0x4000_6000', 'irq 2', 'w1c'],
    paragraphs: [
      'EXTI는 0x4000_6000 베이스 주소에 매핑되며, CR(제어), SR(R/W1C 펜딩 상태), IER(인터럽트 활성화) 3개의 32비트 레지스터를 제공합니다.',
      'RCD 트립(rising/falling edge)이 발생하면 CR의 에지 설정과 IER.RCD_IE 조건이 충족될 때 SR.RCD가 세트되고 IRQ_CTRL IRQ 2가 트리거됩니다. IRQ_CTRL->PRIO0에서 EXTI 우선순위(bits 11:8)를 최고(0)로 두면 메인 루프와 저순위 ISR을 즉시 선점합니다.',
      'ISR_EXTI 내부에서는 즉시 컨택터 코일을 끄고 영구 State F(-12V) 래치를 설정한 뒤, EXTI->SR = 1u 및 IRQ_CTRL->IPR = (1u << 2)를 W1C로 클리어해야 무한 재진입을 방지할 수 있습니다.',
    ],
    codeExamples: [
      {
        label: 'EXTI RCD 트립 초기화 및 ISR_EXTI 선점 예제',
        code: `#include <mcu.h>

void ISR_EXTI(void) {
  if ((EXTI->SR & 1u) != 0u) {
    GPIO->BSRR = (1u << 16) | (1u << 2); /* COIL OFF, FAULT_LED ON */
    TIM0->CR = (1u << 4);                /* PWM_EN=0, DC_LOW(-12V) */
    EXTI->SR = 1u;                       /* R/W1C: RCD 플래그 클리어 */
  }
  IRQ_CTRL->IPR = (1u << 2);             /* R/W1C: IRQ 2 클리어 */
}

void exti_init_rcd(void) {
  EXTI->CR = (1u << 0) | (1u << 1);      /* EN | RISING */
  EXTI->IER = 1u;                        /* RCD_IE */
  IRQ_CTRL->PRIO0 &= ~(0xFu << 8);       /* IRQ 2 = 최고 우선순위(0) */
  IRQ_CTRL->IER |= (1u << 2);            /* EXTI_IE */
  __enable_irq();
}`,
      },
    ],
    registers: [
      {
        name: 'CR',
        baseAddress: '0x4000_6000',
        offset: '+0x00',
        address: '0x4000_6000',
        access: 'RW',
        resetValue: '0x0000_0000',
        summary: 'EXTI 제어 레지스터 (활성화 및 에지 트리거 선택)',
        bitfields: [
          { bits: '31:3', name: 'RESERVED', access: 'R', resetValue: '0', description: '예약 비트 (항상 0)' },
          { bits: '2', name: 'FALLING', access: 'RW', resetValue: '0', description: '하강 에지 감지 활성화 (1=활성)' },
          { bits: '1', name: 'RISING', access: 'RW', resetValue: '0', description: '상승 에지 감지 활성화 (1=활성, RCD 트립 표준)' },
          { bits: '0', name: 'EN', access: 'RW', resetValue: '0', description: 'EXTI 블록 활성화 (1=활성)' },
        ],
      },
      {
        name: 'SR',
        baseAddress: '0x4000_6000',
        offset: '+0x04',
        address: '0x4000_6004',
        access: 'R/W1C',
        resetValue: '0x0000_0000',
        summary: 'EXTI 상태 레지스터 (bit 0 = RCD 펜딩 플래그, 1 쓰기로 클리어)',
        bitfields: [
          { bits: '31:1', name: 'RESERVED', access: 'R', resetValue: '0', description: '예약 비트 (항상 0)' },
          { bits: '0', name: 'RCD', access: 'R/W1C', resetValue: '0', description: 'RCD 누전 트립 감지 플래그 (1 쓰기로 클리어)' },
        ],
      },
      {
        name: 'IER',
        baseAddress: '0x4000_6000',
        offset: '+0x08',
        address: '0x4000_6008',
        access: 'RW',
        resetValue: '0x0000_0000',
        summary: 'EXTI 인터럽트 활성화 레지스터',
        bitfields: [
          { bits: '31:1', name: 'RESERVED', access: 'R', resetValue: '0', description: '예약 비트 (항상 0)' },
          { bits: '0', name: 'RCD_IE', access: 'RW', resetValue: '0', description: 'RCD 트립 인터럽트 활성화 (1=IRQ_CTRL IRQ 2 발생)' },
        ],
      },
    ],
  },
  {
    id: 'mcu-wdt',
    tabId: 'mcu',
    title: '9. WDT — 독립 워치독 타이머 (0x4000_7000)',
    unlocked: false,
    unlockedFromStage: '4-1',
    unlockMilestone: 'Chapter 4 (4-1~4-3) 진입 시 해금',
    summary:
      '펌웨어 무한 루프·데드락 감지 시 MCU 하드웨어 리셋을 수행해 모든 GPIO 출력을 0으로 내리고 SYS->RST_SR.WDT_FLAG를 세트하는 안전 워치독입니다.',
    keywords: ['wdt', 'watchdog', 'kr', 'pr', 'rlr', 'sr', '0x5555', '0xaaaa', '0xcccc', '0x4000_7000', 'rst_sr', 'wdt_flag', 'hang'],
    paragraphs: [
      'WDT는 0x4000_7000 베이스 주소에 매핑되며, 키 레지스터(KR)를 통해서만 잠금 해제(0x5555), 활성화(0xCCCC), 카운터 리로드/킥(0xAAAA)을 수행해 오동작 중 우발적 비활성화를 방지합니다.',
      '타임아웃 주기 공식: T_wdt = ((PR + 1) * RLR) / 10,000,000 초 (10 MHz 기준). 예: PR = 9 (1 µs 틱), RLR = 50000 → 50 ms 타임아웃.',
      '워치독이 만료되면 즉시 하드웨어 리셋이 발생하여 모든 GPIO DIR/OUT이 0(컨택터 자동 개방)으로 초기화되고 SYS->RST_SR의 WDT_FLAG(bit 1)가 1로 세트됩니다. 재부팅 시 main() 최상단에서 SYS->RST_SR을 읽고 W1C 클리어해 WDT 리셋 여부를 판별하세요.',
    ],
    codeExamples: [
      {
        label: 'SYS->RST_SR 판별 및 WDT 초기화·킥 시퀀스',
        code: `#include <mcu.h>

void wdt_init_50ms(void) {
  WDT->KR = 0x5555u; /* UNLOCK: PR/RLR 쓰기 허용 */
  WDT->PR = 9u;      /* 10 MHz / (9 + 1) = 1 MHz (1 us tick) */
  WDT->RLR = 50000u; /* 50,000 us = 50 ms */
  WDT->KR = 0xCCCCu; /* ENABLE & 잠금 복원 */
}

int main(void) {
  uint32_t rst = SYS->RST_SR;
  SYS->RST_SR = rst; /* W1C 클리어 */
  if ((rst & (1u << 1)) != 0u) {
    /* WDT 리셋 복구: 안전 상태(State F) 유지 */
  }
  wdt_init_50ms();
  while (1) {
    WDT->KR = 0xAAAAu; /* 주기적 킥 */
  }
}`,
      },
    ],
    registers: [
      {
        name: 'KR',
        baseAddress: '0x4000_7000',
        offset: '+0x00',
        address: '0x4000_7000',
        access: 'W',
        resetValue: '0x0000_0000',
        summary: 'WDT 키 레지스터 (쓰기 전용, 읽기 시 항상 0 반환)',
        bitfields: [
          { bits: '31:16', name: 'RESERVED', access: 'W', resetValue: '0', description: '상위 비트 무시' },
          { bits: '15:0', name: 'KEY', access: 'W', resetValue: '0', description: '0x5555=UNLOCK, 0xAAAA=KICK(리로드), 0xCCCC=ENABLE(시작)' },
        ],
      },
      {
        name: 'PR',
        baseAddress: '0x4000_7000',
        offset: '+0x04',
        address: '0x4000_7004',
        access: 'RW',
        resetValue: '0x0000_0000',
        summary: '16-bit WDT 프리스케일러 (tick = (PR + 1) cycles, UNLOCK 필요)',
        bitfields: [
          { bits: '31:16', name: 'RESERVED', access: 'R', resetValue: '0', description: '예약 비트 (항상 0)' },
          { bits: '15:0', name: 'PR', access: 'RW', resetValue: '0', description: '분주비 값 (SR.UNLOCKED=1 또는 비활성 시 쓰기 가능)' },
        ],
      },
      {
        name: 'RLR',
        baseAddress: '0x4000_7000',
        offset: '+0x08',
        address: '0x4000_7008',
        access: 'RW',
        resetValue: '0x0000_0FFF',
        summary: '16-bit WDT 리로드 카운터 값 (UNLOCK 필요)',
        bitfields: [
          { bits: '31:16', name: 'RESERVED', access: 'R', resetValue: '0', description: '예약 비트 (항상 0)' },
          { bits: '15:0', name: 'RLR', access: 'RW', resetValue: '4095', description: '카운트다운 시작값 (만료 시 하드웨어 리셋)' },
        ],
      },
      {
        name: 'SR',
        baseAddress: '0x4000_7000',
        offset: '+0x0C',
        address: '0x4000_700C',
        access: 'R',
        resetValue: '0x0000_0000',
        summary: 'WDT 동작 상태 레지스터',
        bitfields: [
          { bits: '31:2', name: 'RESERVED', access: 'R', resetValue: '0', description: '예약 비트 (항상 0)' },
          { bits: '1', name: 'UNLOCKED', access: 'R', resetValue: '0', description: 'PR/RLR 쓰기 잠금 해제 상태 (0x5555 시 1, 0xCCCC 시 0)' },
          { bits: '0', name: 'EN', access: 'R', resetValue: '0', description: 'WDT 카운터 활성화 여부 (0xCCCC 시 1)' },
        ],
      },
    ],
  },
  {
    id: 'mcu-can0',
    tabId: 'mcu',
    title: '10. CAN0 — CAN-FD 64B 컨트롤러 (0x4000_8000)',
    unlocked: false,
    unlockedFromStage: '4-1',
    unlockMilestone: 'Stage 4-1 진입 시 해금',
    summary:
      '차량 내부 제어기(VCU·BMS·OBC)와 최대 64바이트 페이로드·가변 비트레이트(BRS)로 통신하며 4뱅크 ID 마스크 필터, TX/RX FIFO, Bus-Off 감지를 제공하는 CAN-FD 컨트롤러입니다(IRQ 3 / ISR_CAN0).',
    keywords: [
      'can0',
      'can-fd',
      '64b',
      'dlc',
      'fdf',
      'brs',
      'loopback',
      'filt',
      'mask',
      'fifo',
      'bus_off',
      'isr_can0',
      '0x4000_8000',
    ],
    paragraphs: [
      '왜 CAN-FD가 필요한가? 기존 Classical CAN(최대 8바이트)은 BMS/OBC의 다중 전압·전류·E2E CRC/Counter를 한 프레임에 담기 어렵습니다. CAN-FD는 ISO 11898-1:2015 DLC 0~15 매핑으로 최대 64B 페이로드를 전송하며, BRS(Bit Rate Switch)로 데이터 구간을 고속 전송합니다.',
      'ISO 11898-1:2015 DLC → 바이트 길이 매핑: DLC 0..8 → 0..8B | 9 → 12B | 10 → 16B | 11 → 20B | 12 → 24B | 13 → 32B | 14 → 48B | 15 → 64B (Classical CAN FDF=0에서는 DLC > 8도 8B로 제한).',
      '4뱅크 ID 마스크 필터(FILT0~3): (RX_ID & MASK) == (FILT_ID & MASK) 조건을 만족하는 11비트 표준 ID만 RX FIFO(최대 8프레임)에 적재합니다. 미설정 뱅크(ID=0, MASK=0)는 비활성 상태이므로, FILT0에 0x110 / MASK 0x7FF를 설정하면 비매칭 ID가 버스에서 폭주해도 CPU 인터럽트가 발생하지 않습니다.',
      '송수신 절차: 송신은 TX_DATA[0..15]에 리틀엔디언 워드를 채우고 TX_ID를 쓴 뒤 TX_DLC(DLC | FDF | BRS)를 쓰면 TX FIFO(깊이 4)에 적재됩니다. 수신은 SR.RXNE==1 또는 ISR_CAN0(IRQ_NUM_CAN0=3)에서 RX_ID, RX_DLC, RX_DATA[0..15]를 읽은 뒤 CAN0->RX_DLC = 0u; 를 써서 RX FIFO 헤드를 팝(Pop)하고, CAN0->ISR = CAN0_ISR_RXIF 및 IRQ_CTRL->IPR = (1u << IRQ_NUM_CAN0)을 W1C 클리어합니다.',
      'TX FIFO Full & Bus-Off: TX FIFO(4프레임)가 가득 차면 SR.TX_FULL(bit 3)이 1이 됩니다. 버스 에러 누적으로 SR.BUS_OFF(bit 2)가 1이 되면 ISR.ERRIF(bit 2)가 세트되며, FAULT_LED를 점등하거나 CR.EN을 0→1로 재초기화해 복구할 수 있습니다.',
    ],
    mermaidDiagrams: [
      {
        label: 'CAN0 4뱅크 필터 · TX/RX FIFO & ISR_CAN0 흐름',
        code: `flowchart LR
  RX["CAN-FD Bus RX"] --> FILT{"FILT0..3 마스크 검사"}
  FILT -- "불일치" --> DROP["하드웨어 폐기"]
  FILT -- "일치" --> RXF["RX FIFO (8 Deep)"]
  RXF -- "RXIE=1" --> ISR["IRQ 3: ISR_CAN0"]
  TXW["TX_DATA + TX_ID + TX_DLC"] --> TXF["TX FIFO (4 Deep)"]
  TXF -- "LOOPBACK=1" --> FILT
  TXF -- "LOOPBACK=0" --> TXB["CAN-FD Bus TX"]`,
      },
    ],
    codeExamples: [
      {
        label: 'CAN0 초기화, ID 필터 설정 및 ISR_CAN0 수신/응답 예제',
        code: `#include <mcu.h>

static volatile uint8_t g_rx_ready = 0;

void ISR_CAN0(void) {
  if (CAN0->ISR & CAN0_ISR_RXIF) {
    /* RX_ID / RX_DLC / RX_DATA[...] 읽기 후 RX_DLC 쓰기로 FIFO Pop */
    g_rx_ready = 1u;
    CAN0->ISR = CAN0_ISR_RXIF;
  }
  if (CAN0->ISR & CAN0_ISR_ERRIF) {
    CAN0->ISR = CAN0_ISR_ERRIF;
  }
  IRQ_CTRL->IPR = (1u << IRQ_NUM_CAN0);
}

void can0_init(void) {
  CAN0->FILT0_ID = 0x110u;
  CAN0->FILT0_MASK = 0x7FFu; /* 0x110 정확 일치 */
  CAN0->IER = CAN0_IER_RXIE | CAN0_IER_ERRIE;
  CAN0->CR = CAN0_CR_EN | CAN0_CR_FDF | CAN0_CR_BRS;
  IRQ_CTRL->IER |= (1u << IRQ_NUM_CAN0);
  __enable_irq();
}`,
      },
    ],
    registers: [
      {
        name: 'CR',
        baseAddress: '0x4000_8000',
        offset: '+0x00',
        address: '0x4000_8000',
        access: 'RW',
        resetValue: '0x0000_0000',
        summary: 'CAN0 제어 레지스터 (EN, FDF, BRS, LOOPBACK)',
        bitfields: [
          { bits: '31:4', name: 'RESERVED', access: 'R', resetValue: '0', description: '예약 비트' },
          { bits: '3', name: 'LOOPBACK', access: 'RW', resetValue: '0', description: '내부 루프백 모드 (1=TX→필터→RX 내부 연결)' },
          { bits: '2', name: 'BRS', access: 'RW', resetValue: '0', description: '기본 Bit Rate Switch 활성화' },
          { bits: '1', name: 'FDF', access: 'RW', resetValue: '0', description: 'CAN-FD 프레임 포맷 기본 활성화' },
          { bits: '0', name: 'EN', access: 'RW', resetValue: '0', description: 'CAN0 컨트롤러 활성화 (0→1 전환 시 Bus-Off 복구)' },
        ],
      },
      {
        name: 'SR',
        baseAddress: '0x4000_8000',
        offset: '+0x04',
        address: '0x4000_8004',
        access: 'R',
        resetValue: '0x0000_0002',
        summary: 'CAN0 상태 레지스터 (RXNE, TX_EMPTY, BUS_OFF, TX_FULL, ERR_CNT)',
        bitfields: [
          { bits: '23:16', name: 'ERR_CNT', access: 'R', resetValue: '0', description: '송신 에러 카운터 (0~255)' },
          { bits: '3', name: 'TX_FULL', access: 'R', resetValue: '0', description: 'TX FIFO 가득 참 (4/4)' },
          { bits: '2', name: 'BUS_OFF', access: 'R', resetValue: '0', description: 'Bus-Off 상태 (1=송수신 정지)' },
          { bits: '1', name: 'TX_EMPTY', access: 'R', resetValue: '1', description: 'TX FIFO 비어 있음' },
          { bits: '0', name: 'RXNE', access: 'R', resetValue: '0', description: 'RX FIFO에 읽을 프레임 존재 (1=Not Empty)' },
        ],
      },
      {
        name: 'IER / ISR',
        baseAddress: '0x4000_8000',
        offset: '+0x08 / +0x0C',
        address: '0x4000_8008',
        access: 'R/W1C',
        resetValue: '0x0000_0000',
        summary: 'CAN0 인터럽트 활성화(IER) 및 W1C 상태(ISR): bit 0=RX, bit 1=TX, bit 2=ERR/BUS_OFF',
        bitfields: [
          { bits: '2', name: 'ERRIE / ERRIF', access: 'R/W1C', resetValue: '0', description: 'Bus-Off / 에러 인터럽트' },
          { bits: '1', name: 'TXIE / TXIF', access: 'R/W1C', resetValue: '0', description: 'TX FIFO 완료 인터럽트' },
          { bits: '0', name: 'RXIE / RXIF', access: 'R/W1C', resetValue: '0', description: 'RX FIFO 수신 인터럽트' },
        ],
      },
      {
        name: 'FILT0..3_ID / MASK',
        baseAddress: '0x4000_8000',
        offset: '+0x14..+0x30',
        address: '0x4000_8014',
        access: 'RW',
        resetValue: '0x0000_0000',
        summary: '4뱅크 11-bit ID 마스크 필터 (FILT0~3: +0x14/+0x18, +0x1C/+0x20, +0x24/+0x28, +0x2C/+0x30)',
        bitfields: [
          { bits: '31', name: 'FILT_EN', access: 'RW', resetValue: '0', description: '마스크 0 와일드카드 강제 활성화 (ID/MASK!=0이면 자동 활성)' },
          { bits: '10:0', name: 'ID / MASK', access: 'RW', resetValue: '0', description: '11비트 표준 CAN ID 및 비교 마스크' },
        ],
      },
      {
        name: 'TX_ID / TX_DLC / TX_DATA[0..15]',
        baseAddress: '0x4000_8000',
        offset: '+0x40 / +0x44 / +0x48..+0x84',
        address: '0x4000_8040',
        access: 'RW',
        resetValue: '0x0000_0000',
        summary: 'TX_DATA[0..15](최대 64B)와 TX_ID를 기록한 뒤 TX_DLC 쓰기로 TX FIFO에 적재합니다.',
        bitfields: [
          { bits: '5', name: 'BRS', access: 'RW', resetValue: '0', description: 'Bit Rate Switch (CAN0_DLC_BRS)' },
          { bits: '4', name: 'FDF', access: 'RW', resetValue: '0', description: 'CAN-FD 프레임 (CAN0_DLC_FDF)' },
          { bits: '3:0', name: 'DLC', access: 'RW', resetValue: '0', description: 'ISO 11898-1 DLC (0..15 → 0..64B)' },
        ],
      },
      {
        name: 'RX_ID / RX_DLC / RX_DATA[0..15]',
        baseAddress: '0x4000_8000',
        offset: '+0x90 / +0x94 / +0x98..+0xD4',
        address: '0x4000_8090',
        access: 'RW',
        resetValue: '0x0000_0000',
        summary: 'RX FIFO 헤드 프레임 읽기. RX_DLC에 아무 값이나 쓰면 헤드 프레임을 Pop합니다.',
        bitfields: [
          { bits: '5', name: 'BRS', access: 'R', resetValue: '0', description: '수신 프레임 BRS 플래그' },
          { bits: '4', name: 'FDF', access: 'R', resetValue: '0', description: '수신 프레임 FDF 플래그' },
          { bits: '3:0', name: 'DLC', access: 'R', resetValue: '0', description: '수신 프레임 DLC (0..15)' },
        ],
      },
    ],
  },

  // --- Tab 2: IEC 61851-1 & Testbed Spec ---
  {
    id: 'testbed-1-1',
    tabId: 'iec',
    title: '1. Testbed I/O 및 핀 배정',
    unlocked: true,
    summary: 'EVCC Testbed의 LED 표시등, S2 스위치, 인렛 잠금 액추에이터(INLET_LOCK_CMD) 및 잠금 피드백(INLET_LOCK_FB) 연동 규격입니다.',
    keywords: ['testbed', 'led', 's2_switch', 'inlet_lock_cmd', 'inlet_lock_fb', 'pin', '1-1', 'status_led', 'fault_led'],
    paragraphs: [
      'Pin 0 (S2_SWITCH, Output): 1을 출력하면 차량 인렛 CP 라인의 S2 스위치가 닫힙니다(ON, State B→C 전환용).',
      'Pin 1 (STATUS_LED, Output): 1을 출력하면 녹색 상태 LED가 점등됩니다.',
      'Pin 2 (FAULT_LED, Output): 1을 출력하면 적색 고장 LED가 점등됩니다.',
      'Pin 3 (INLET_LOCK_CMD, Output): 1을 출력하면 차량 인렛 잠금 액추에이터에 잠금(Lock) 명령을 인가합니다.',
      'Pin 8 (INLET_LOCK_FB, Input): Testbed의 인렛 잠금 피드백 스위치 또는 잠금 기구 피드백 상태를 IN 레지스터 bit 8로 읽어올 수 있습니다.',
    ],
  },
  {
    id: 'iec-cp-states',
    tabId: 'iec',
    title: '2. EVCC Control Pilot (TIM0 입력 캡처 · 듀티 측정 · S2 제어)',
    unlocked: false,
    unlockedFromStage: '3-2',
    unlockMilestone: '3-2 / 3-3 스테이지 진입 시 해금',
    summary: '차량(EVCC) 시점에서 충전기(EVSE) 1 kHz CP PWM 듀티(10~96% AC vs 5% HLC)를 TIM0 입력 캡처로 측정하고, S2_SWITCH(Pin 0)로 State B(+9V)↔State C(+6V)를 전환하며 글리치·결함을 차단하는 규격입니다.',
    keywords: ['iec 61851-1', 'evcc', 'cp', 'control pilot', 's2_switch', 'state a', 'state b', 'state c', 'state e', 'state f', '+3v', 'pwm', 'duty', '5%', 'hlc', 'ic_period', 'ic_high', 'ic_sr', 'diode', '-12v', 'debounce', 'glitch'],
    paragraphs: [
      'CP 전압 분압 레벨(차량 측 S2_SWITCH 연동): State A(미연결) +12V(12000 mV), State B(충전기 연결, S2_SWITCH=0 개방) +9V(9000 mV), State C(충전 요청, S2_SWITCH=1 닫힘) +6V(6000 mV), State E(단락/오류) 0V(0 mV), State F(EVSE 폴트) -12V(-12000 mV). 비규격 +3V(3000 mV)나 State E/F 인가 시 즉시 S2_SWITCH=0 개방 및 FAULT_LED ON으로 차단해야 합니다.',
      'TIM0 입력 캡처 기반 듀티 측정: EVCC 모드에서는 TIM0->CR = 1u(EN=1, PWM_EN=0)으로 두고, (TIM0->IC_SR & 1u) != 0 일 때 IC_PERIOD(10 MHz 기준 10,000)와 IC_HIGH를 읽고 TIM0->IC_SR = 1u(W1C)로 클리어합니다. 듀티 천분율 duty_permille = (IC_HIGH * 1000u) / IC_PERIOD 로 계산합니다.',
      'IEC 61851-1 듀티 해석: 10% <= D <= 85%(100~850‰)는 AC 완속 허용 전류 I_max = D * 0.6 (예: 16%→9.6A, 25%→15A, 53.3%→32A), 85% < D <= 96%(851~960‰)는 I_max = (D - 64) * 2.5입니다. 반면 3% <= D <= 7%(5% = 50‰)는 ISO 15118 HLC(고수준 PLC 통신) 요청이므로 AC 완속 S2_SWITCH를 닫지 않고 대기(S2=0, FAULT=0)해야 합니다.',
      '200 µs 글리치 디바운싱 & 음피크 감시: 충전 중 200 µs(2,000 cycles) 단발 CP 스파이크 글리치에는 오트립하지 않도록 최소 3 ms(30,000 cycles) 또는 연속 3회 이상 동일 결함이 지속될 때만 S2_SWITCH를 차단하고, D1 다이오드 단락(PWM 저전압 구간이 -8000 mV 미만으로 내려가지 않음) 시 즉시 차단(S2=0, FAULT_LED=1)해야 합니다.',
    ],
    mermaidDiagrams: [
      {
        label: 'EVCC Control Pilot & S2_SWITCH 상태 전이도',
        code: [
          'stateDiagram-v2',
          '  [*] --> StateA',
          '  StateA : State A (+12V, S2=0, 대기)',
          '  StateB : State B (+9V, PWM 듀티 측정)',
          '  StateB_HLC : 5% HLC 식별 (S2=0 유지)',
          '  StateC : State C (+6V, S2=1, AC 충전 요청)',
          '  StateE : State E/F · 결함 차단 (S2=0, FAULT_LED=1)',
          '  StateA --> StateB : +9V & PWM 감지',
          '  StateB --> StateB_HLC : 듀티 3~7% (5% HLC)',
          '  StateB --> StateC : 듀티 10~96% & 인렛 잠금 → S2=1',
          '  StateC --> StateB : 듀티 해제 / S2=0 개방',
          '  StateB --> StateE : D1 단락 / E(0V) / F(-12V) / +3V (>=3ms)',
          '  StateC --> StateE : 결함 지속 (>=3ms)',
          '  StateE --> StateA : +12V 정상 복귀 시 해제',
        ].join('\n'),
      },
    ],
    codeExamples: [
      {
        label: 'TIM0 입력 캡처로 CP 듀티(‰) 판독 예제',
        code: `TIM0->CR = 1u; /* EN=1, PWM_EN=0 (Input Capture) */
if ((TIM0->IC_SR & 1u) != 0u) {
  uint32_t period = TIM0->IC_PERIOD;
  uint32_t high = TIM0->IC_HIGH;
  TIM0->IC_SR = 1u; /* W1C */
  uint32_t duty_permille = (period > 0u) ? ((high * 1000u) / period) : 0u;
  /* 50‰ (5%): HLC, 100~960‰ (10~96%): AC 완속 유효 듀티 */
}`,
      },
    ],
  },
  {
    id: 'iec-pp-table',
    tabId: 'iec',
    title: '3. EVCC PP/PD 커넥터 감지 & 인렛 잠금 (Lock/FB)',
    unlocked: false,
    unlockedFromStage: '3-2',
    unlockMilestone: '3-2 / 3-3 스테이지 진입 시 해금',
    summary: 'ADC0 CH1(PP_PD_VOLT)로 Type 2 커넥터 체결·케이블 정격(13A/20A/32A/63A/Open/Invalid)을 판독하고, Pin 3(INLET_LOCK_CMD) 구동 후 Pin 8(INLET_LOCK_FB) 체결 및 구속(Stall) 타임아웃을 검증하는 규격입니다.',
    keywords: ['pp', 'pd', 'proximity pilot', 'inlet lock', 'inlet_lock_cmd', 'inlet_lock_fb', 'stall', 'timeout', 'type 2', '13a', '20a', '32a', '63a', 'open', 'invalid', 'adc0_ch_pp'],
    paragraphs: [
      'Type 2 PP/PD 코딩 저항(Rc) 및 ADC0 CH1(1 mV/LSB) 기준 전압: 1500 Ω → 13A (1980 mV), 680 Ω → 20A (1320 mV), 220 Ω → 32A (726 mV), 100 Ω → 63A (396 mV). Open(미체결, ~3300 mV) 또는 Invalid(비규격 저항, 예: 470 Ω / 1050 mV) 판독 시 케이블 정격을 0A로 취급해 인렛 잠금과 S2_SWITCH를 차단(Invalid 시 FAULT_LED ON)해야 합니다.',
      '인렛 잠금 액추에이터(Pin 3 INLET_LOCK_CMD) 및 피드백(Pin 8 INLET_LOCK_FB): 유효한 PP 케이블(13A~63A)이 체결되면 EVCC는 GPIO Pin 3(INLET_LOCK_CMD)을 HIGH(1)로 구동해 커넥터를 물리적으로 잠급니다.',
      '준물리 기계식 잠금 지연 및 구속(Stall) 타임아웃: INLET_LOCK_CMD = 1 인가 후 실제 INLET_LOCK_FB(GPIO_IN bit 8)가 1이 되기까지 ~20 ms(200,000 cycles @ 10 MHz)의 기계식 구동 지연이 소요됩니다. 명령 후 40~50 ms(400,000~500,000 cycles) 이내에 INLET_LOCK_FB == 1이 확인되지 않으면 액추에이터 구속(Stall) 결함으로 판정해 S2_SWITCH=0 차단 및 FAULT_LED=1을 점등해야 합니다.',
    ],
    codeExamples: [
      {
        label: 'PP 판독 및 인렛 잠금 명령·피드백 확인 예제',
        code: `// Pin 3 (OUT): INLET_LOCK_CMD, Pin 8 (IN): INLET_LOCK_FB
GPIO->BSRR = (1u << 3); /* Lock Command ON */
if ((GPIO->IN & (1u << 8)) != 0u) {
  /* INLET_LOCK_FB == 1 확인 후 S2_SWITCH 투입 허용 */
}`,
      },
    ],
  },
  {
    id: 'iec-fault-latch',
    tabId: 'iec',
    title: '4. EVCC WDT 복구 & 2단계 Fault Latch 규격',
    unlocked: false,
    unlockedFromStage: '4-1',
    unlockMilestone: 'Chapter 4 (4-1~4-3) 진입 시 해금',
    summary:
      'WDT 행 리셋(SYS->RST_SR.WDT_FLAG) 판별, 1단계 케이블 분리 복구형 오류와 2단계 치명적 결함 영구 Fault Latch 구분 규격입니다.',
    keywords: ['fault latch', 'wdt', 'rst_sr', 'wdt_flag', '100ms', 's2_switch', 'state f', '-12v', 'overtemp', 'weld', 'bms'],
    paragraphs: [
      'WDT 하드웨어 리셋 판별(SYS->RST_SR): 부팅 직후 SYS->RST_SR(0x4000_0000)을 읽어 bit 1(WDT_FLAG, 0x02)이 1이면 직전 제어 루프가 행(Hang)으로 워치독 리셋된 것이므로 즉시 2단계 영구 Fault Latch로 진입해 S2_SWITCH를 개방하고 FAULT_LED를 점등해야 합니다(읽은 뒤 W1C 클리어).',
      '1단계 일시 오류(케이블/파일럿 측): D1 다이오드 단락, 비규격 PP 저항, 비규격 CP(+3V/State E) 감지 시 즉시 S2_SWITCH OFF 및 EVCC_OBC_Cmd(ObcEnable=0, 0 A)를 전송하고 FAULT_LED를 점등하되, 케이블 분리(State A +12V) 복귀 시 오류를 해제해 재충전을 허용합니다.',
      '2단계 치명적 안전 결함(영구 Fault Latch): 인렛 과온도(> 85 °C), BMS 고장(BmsFault == 1) 또는 DC 릴레이 융착(DcRelayState == 2), WDT 리셋 감지 시 즉시 S2_SWITCH OFF + EVCC_OBC_Cmd(ObcEnable=0, 0 A) + FAULT_LED ON을 유지합니다. 케이블 분리/재연결(State A → B)을 반복해도 재충전을 절대 불허하며, 오직 MCU 하드웨어 전원 리셋(POR)으로만 해제됩니다.',
    ],
    mermaidDiagrams: [
      {
        label: '1단계 일시 오류 vs 2단계 영구 Fault Latch 전이도',
        code: [
          'stateDiagram-v2',
          '  [*] --> Boot',
          '  Boot : 부팅 (SYS.RST_SR.WDT_FLAG 검사)',
          '  Normal : 정상 대기 / 충전 (S2 & OBC 제어 허용)',
          '  Tier1TempFault : 1단계 일시 오류 (S2 OFF, OBC 0A, FAULT_LED ON)',
          '  Tier2FaultLatch : 2단계 영구 Fault Latch (재연결 불가)',
          '  Boot --> Tier2FaultLatch : WDT_FLAG == 1',
          '  Boot --> Normal : 정상 POR 부팅',
          '  Normal --> Tier1TempFault : D1 단락 / 비규격 PP / +3V / State E',
          '  Tier1TempFault --> Normal : State A(+12V) & 정상 PP 복귀',
          '  Normal --> Tier2FaultLatch : 과온도(>85°C) / BmsFault / 릴레이 융착',
          '  Tier1TempFault --> Tier2FaultLatch : 치명적 결함 발생',
          '  Tier2FaultLatch --> Tier2FaultLatch : 케이블 재연결(A→B) 해제 불가',
        ].join('\n'),
      },
    ],
    codeExamples: [
      {
        label: '부팅 시 WDT_FLAG 검사 및 2단계 영구 Fault Latch 진입',
        code: `uint32_t rst = SYS->RST_SR;
SYS->RST_SR = rst; /* W1C 클리어 */
if ((rst & (1u << 1)) != 0u) {
  enter_permanent_fault_latch(); /* S2 OFF, OBC 0A, FAULT_LED ON */
}`,
      },
    ],
  },
  {
    id: 'evcc-safety-interlocks',
    tabId: 'iec',
    title: '5. EVCC 안전 인터락 (기어 P · 인렛 과온도 · 100 ms S2 차단)',
    unlocked: false,
    unlockedFromStage: '5-1',
    unlockMilestone: '5-1 스테이지 진입 시 해금',
    summary:
      'VCU 기어 P 인터락, 인렛 NTC 과온도(> 85 °C) 판정 및 100 ms 이내 S2_SWITCH 개방·EVCC_OBC_Cmd 0 A 차단 규격입니다.',
    keywords: ['gear', 'interlock', 'inlet_temp', 'ntc', '85', 'overtemp', '100ms', 's2_switch', 'evcc_obc_cmd', '5-1'],
    paragraphs: [
      '공학적 동기(왜 필요한가?): 차량이 주행 가능 기어(R/N/D)로 전환되거나 인렛 접점이 85 °C를 초과해 과열된 상태에서 충전이 계속되면 차량 급발진이나 인렛 화재로 이어집니다. EVCC는 모든 위험 조건에서 100 ms(1,000,000 cycles @ 10 MHz) 이내에 S2_SWITCH(Pin 0)를 개방하고 CAN-FD 0x210 EVCC_OBC_Cmd(ObcEnable=0, MaxAcCurrent=0)를 송신해야 합니다.',
      '인렛 NTC 온도 판정(ADC0 CH3 INLET_TEMP): Virtual MCU의 ADC0 CH3 원시값은 raw = tempC * 20 + 500 스케일입니다. 따라서 85 °C는 raw = 85 * 20 + 500 = 2200이며, adc_read(3) > 2200이면 인렛 과온도(> 85 °C)로 판정합니다.',
      'VCU 기어 P 인터락 & CP 상실 차단: 0x110 VCU_Status의 GearPos가 0(P)이 아니거나 ChargePermission == 0인 경우, 또는 CP 파일럿 신호가 State A(+12V)/State E(0V)로 상실된 경우 즉시 S2_SWITCH를 OFF하고 EVCC_OBC_Cmd 0 A를 송신해야 합니다.',
    ],
    mermaidDiagrams: [
      {
        label: 'EVCC 안전 인터락 감시 흐름 (100 ms 차단)',
        code: [
          'stateDiagram-v2',
          '  [*] --> SafeIdle',
          '  SafeIdle : 대기 (S2 OFF, OBC 0A)',
          '  Charging : 충전 허용 (Gear P & Temp <= 85°C & CP 유효)',
          '  EmergencyCut : 비상 차단 (S2 OFF, OBC 0A, FAULT_LED ON)',
          '  SafeIdle --> Charging : Gear==P & Permission==1 & Temp<=85°C & CP 유효',
          '  Charging --> EmergencyCut : Gear!=P / Temp>85°C / CP 상실 (<=100ms)',
          '  EmergencyCut --> SafeIdle : 정상 복구 조건 (과온도 제외)',
        ].join('\n'),
      },
    ],
    codeExamples: [
      {
        label: 'ADC0 CH3 인렛 온도(>85°C) 및 기어 P 판정 예시',
        code: `uint32_t temp_adc = adc_read_ch(3u); /* raw = tempC * 20 + 500 */
bool overtemp = (temp_adc > 2200u);   /* > 85 °C */
bool gear_ok = (vcu.gear_pos == 0u) && vcu.charge_permission;`,
      },
    ],
  },
  {
    id: 'evcc-ac-sequence',
    tabId: 'iec',
    title: '6. EVCC AC 완속 충전 통합 시퀀스 & 전류 제어',
    unlocked: false,
    unlockedFromStage: '5-3',
    unlockMilestone: '5-3 스테이지 진입 시 해금',
    summary:
      '플러그 삽입 → 기어 P 확인 → 인렛 잠금 → S2 ON → min(CP, PP, BMS) OBC 전류 추종 → 정상 종료(OBC 0A → S2 OFF → 인렛 언락) 통합 규격입니다.',
    keywords: ['ac', 'sequence', 'min', 'cp', 'pp', 'bms', 'inlet_lock', 's2_switch', 'evcc_obc_cmd', '5-3', 'ch5-cert'],
    paragraphs: [
      '정상 AC 완속 시퀀스: (1) 유효 PP 케이블 감지(13A/20A/32A/63A) 및 CP State B(+9V, 10~96% PWM) 확인 → (2) VCU Gear == P(0) & ChargePermission == 1 확인 → (3) INLET_LOCK_CMD(Pin 3)=1 구동 후 INLET_LOCK_FB(Pin 8)==1 확인 → (4) S2_SWITCH(Pin 0)=1 투입(State C +6V 전이) → (5) 0x210 EVCC_OBC_Cmd(ObcEnable=1, MaxAcCurrent=min(I_CP, I_PP, I_BMS)) 주기 송신.',
      'CP 듀티 → 허용 전류 환산(IEC 61851-1, 0.1 A 단위): TIM0 입력 캡처로 측정한 듀티 d(%)에 대해 10% <= d <= 85% 구간은 I_CP_01A = d * 6 (예: 25.0% → 150 = 15.0 A, 53.3% → 320 = 32.0 A), 85% < d <= 96% 구간은 I_CP_01A = (d - 64) * 25입니다. PP 케이블 정격(130/200/320/630)과 BMS MaxChargeCurrent_01A 중 최솟값 min(I_CP, I_PP, I_BMS)을 OBC 지령 전류로 사용하며, 충전 중 CP 듀티·PP·BMS 변경 시 즉시 반영합니다.',
      '정상 종료 시퀀스: VCU ChargePermission=0 또는 CP가 State A(+12V)/듀티 0%로 종료되면 (1) EVCC_OBC_Cmd(ObcEnable=0, MaxAcCurrent=0) 송신 → (2) S2_SWITCH(Pin 0)=0 개방 → (3) INLET_LOCK_CMD(Pin 3)=0 언락 순서로 안전하게 종료합니다.',
    ],
    mermaidDiagrams: [
      {
        label: 'EVCC AC 완속 충전 통합 상태 전이도',
        code: [
          'stateDiagram-v2',
          '  [*] --> Unplugged',
          '  Unplugged : 대기 (State A, LOCK_CMD=0, S2=0, OBC 0A)',
          '  Locking : 인렛 잠금 대기 (Gear P & PP 유효 -> LOCK_CMD=1)',
          '  Charging : AC 충전 중 (LOCK_FB=1, S2=1, OBC=min(CP,PP,BMS))',
          '  Stopping : 정상 종료 (OBC 0A -> S2=0 -> LOCK_CMD=0)',
          '  FaultLatch : 안전 차단 / 폴트 래치 (S2=0, OBC 0A, FAULT_LED=1)',
          '  Unplugged --> Locking : PP 유효 & CP 10~96% & Gear P',
          '  Locking --> Charging : INLET_LOCK_FB == 1',
          '  Charging --> Stopping : Permission==0 / CP 상실',
          '  Stopping --> Unplugged : 언락 완료',
          '  Locking --> FaultLatch : 잠금 구속(Stall) / 과온도 / E2E 폴트',
          '  Charging --> FaultLatch : Gear!=P / 과온도 / E2E 폴트 / WDT',
        ].join('\n'),
      },
    ],
    codeExamples: [
      {
        label: 'min(CP, PP, BMS) 허용 전류 계산 (0.1 A 단위)',
        code: `uint16_t limit = i_cp_01a;
if (i_pp_01a < limit) limit = i_pp_01a;
if (bms.max_charge_current_01a < limit) limit = bms.max_charge_current_01a;`,
      },
    ],
  },
  // --- Tab 3: C & Build Guide ---
  {
    id: 'c-basics',
    tabId: 'c-guide',
    title: '0. 임베디드 C 기초 문법 (포인터 · 16진수 · 비트 연산)',
    unlocked: true,
    summary: 'Stage 0-1/1-1에서 바로 사용하는 포인터 역참조(volatile uint32_t *), 16진수 표기, 시프트(1u << n), 비트 마스킹(|=, &= ~) 핵심 문법입니다.',
    keywords: [
      'c-basics',
      'volatile',
      'uint32_t',
      'pointer',
      '포인터',
      '역참조',
      '16진수',
      'hex',
      '0x',
      'shift',
      '시프트',
      '1u << n',
      '비트 마스킹',
      '|=',
      '&= ~',
      '0-1',
      '1-1',
    ],
    paragraphs: [
      '포인터 역참조 `*(volatile uint32_t *)주소`: 정수 메모리 주소를 32비트 하드웨어 레지스터 포인터로 캐스팅한 뒤 `*`로 값을 읽거나 씁니다. `volatile`은 컴파일러 최적화를 방지합니다.',
      '16진수 표기 (`_` 제거 규칙): 데이터시트의 `0x4000_1000`에서 밑줄(`_`)은 자리수 구분용입니다. C 코드(C11 기준)에 적을 때는 반드시 `_`를 제거한 `0x40001000` 형태로 작성하세요.',
      '비트 시프트 `(1u << n)`: 부호 없는 정수 `1u`를 왼쪽으로 `n`칸 밀어 `Bit n` 위치만 `1`인 마스크를 만듭니다. 예: `(1u << 1)`은 `0x00000002`입니다.',
      '비트 마스킹 `|=` 및 `&= ~`: `reg |= (1u << n);`은 `Bit n`만 `1`로 켜고 나머지 비트를 보존합니다. `reg &= ~(1u << n);`은 `Bit n`만 `0`으로 끄고 나머지 비트를 보존합니다.',
    ],
    codeExamples: [
      {
        label: 'Stage 0-1 / 1-1 필수 C 문법 4종 요약',
        code: `// 1) 포인터 역참조 + 16진수 주소 ('_' 제거)
*(volatile uint32_t *)0x40001000 |= (1u << 1);   // DIR Pin 1 출력 설정

// 2) 시프트 + 비트 마스킹 (켜기: |=, 끄기: &= ~)
#define GPIO_OUT (*(volatile uint32_t *)0x40001004)
GPIO_OUT |= (1u << 1);   // Bit 1만 ON (인접 비트 보존)
GPIO_OUT &= ~(1u << 1);  // Bit 1만 OFF (인접 비트 보존)`,
      },
    ],
  },
  {
    id: 'c-bitwise',
    tabId: 'c-guide',
    title: '1. 원시 MMIO 포인터 & C 비트 연산 / bit_utils.h 가이드',
    unlocked: true,
    summary: 'volatile uint32_t * 포인터를 통한 안전한 레지스터 접근, 비트 마스킹 원리, 그리고 1-1 include/bit_utils.h static inline 공용 함수 패턴입니다.',
    keywords: ['volatile', 'uint32_t', 'mmio', 'bitwise', 'mask', 'shift', 'bsrr', 'rmw', 'bit_utils.h', 'static inline', 'reg_set_bit', 'reg_clear_bit', 'reg_write_bit', 'reg_read_bit'],
    paragraphs: [
      '하드웨어 레지스터는 컴파일러가 읽기/쓰기를 최적화로 생략하지 않도록 반드시 volatile uint32_t * 포인터로 접근해야 합니다.',
      '특정 비트만 켜려면 `*reg |= (1u << bit);`, 끄려면 `*reg &= ~(1u << bit);` 패턴을 사용해 인접 비트를 보존합니다. bit 31 시프트 시 부호 있는 정수 오버플로(UB)를 피하려면 반드시 `1u << bit` 형태로 부호 없는 32비트 리터럴을 사용하세요.',
      '1-1에서 구현한 `include/bit_utils.h`는 4개 `static inline` 공용 함수(`reg_set_bit`, `reg_clear_bit`, `reg_write_bit`, `reg_read_bit`)를 단일 헤더로 제공합니다. 특히 `reg_read_bit`는 `const volatile uint32_t *reg`를 받아 읽기 전용 레지스터(`GPIO->IN` 등)에도 경고 없이 전달할 수 있습니다. `static inline` 키워드의 원리와 헤더 공용화 이유는 `C & Build Guide > 1-1. static inline 함수 가이드`를 참고하세요.',
      '1-2 이후 스테이지에서는 필요 시 `#include "bit_utils.h"`를 직접 추가해 공용 함수를 재사용하거나, 원시 비트 연산(`|=`, `&= ~`) 및 GPIO BSRR(`(1u << pin)` Set / `(1u << (pin + 16u))` Reset)을 선택해 구현할 수 있습니다.',
    ],
    codeExamples: [
      {
        label: '일반적인 레지스터 포인터 정의 형태',
        code: `#define REG32(addr) (*(volatile uint32_t *)(addr))`,
      },
      {
        label: 'include/bit_utils.h static inline 공용 함수 계약',
        code: `static inline void reg_set_bit(volatile uint32_t *reg, uint8_t bit) {
  *reg |= (1u << bit);
}
static inline void reg_clear_bit(volatile uint32_t *reg, uint8_t bit) {
  *reg &= ~(1u << bit);
}
static inline void reg_write_bit(volatile uint32_t *reg, uint8_t bit, bool value) {
  if (value) { reg_set_bit(reg, bit); } else { reg_clear_bit(reg, bit); }
}
static inline bool reg_read_bit(const volatile uint32_t *reg, uint8_t bit) {
  return ((*reg >> bit) & 1u) != 0u;
}`,
      },
    ],
  },
  {
    id: 'c-static-inline',
    tabId: 'c-guide',
    title: '1-1. static inline 함수 가이드 (헤더 공용화)',
    unlocked: false,
    unlockedFromStage: '1-1',
    unlockMilestone: '1-1 스테이지 진입 시 해금',
    summary:
      '헤더(.h) 안에서 static과 inline을 함께 쓰는 이유(심볼 충돌 방지·호출 오버헤드 제거), #define 매크로 대비 장점, 사용 시 주의점을 정리합니다.',
    keywords: [
      'static inline',
      'static',
      'inline',
      'header',
      '헤더',
      'duplicate symbol',
      '중복 정의',
      'macro',
      '#define',
      'bit_utils.h',
      '1-1',
    ],
    paragraphs: [
      '`inline`은 컴파일러에게 함수 호출(점프/복귀) 대신 호출 지점에 함수 본문을 펼쳐 넣도록(인라인 치환) 제안하는 힌트입니다. 1~2줄짜리 레지스터 비트 조작 유틸리티에서 호출 오버헤드를 없애 줍니다.',
      '`static`은 함수의 링크 가시성(Linkage)을 현재 컴파일 단위(`.c` 파일) 내부로만 제한합니다. 다른 `.c` 파일과 전역 심볼 이름이 겹치지 않도록 가두는 역할을 합니다.',
      '헤더(`.h`)에서 둘을 합쳐 쓰는 이유: 일반 함수를 `.h`에 정의해 여러 `.c` 파일이 `#include`하면 링커가 같은 전역 심볼이 여러 번 정의됐다며 `Duplicate Symbol`(중복 정의) 에러를 냅니다. `static inline`을 붙이면 각 `.c` 파일이 자기 전용 복사본으로 안전하게 가져다 쓸 수 있어 `include/bit_utils.h` 같은 단일 헤더 공용 유틸리티의 표준 패턴이 됩니다.',
      '`#define` 함수형 매크로 대비 장점: 매크로는 단순 텍스트 치환이라 매개변수 타입 검사가 없고, `SQUARE(x++)`처럼 인자가 두 번 평가되는 부작용이나 디버깅 어려움이 생깁니다. `static inline`은 일반 C 함수와 동일하게 타입 검사·정확한 컴파일 에러 위치·안전한 1회 평가를 보장합니다.',
      '사용 시 주의점: 1~5줄 내외의 짧고 자주 쓰이는 유틸리티에만 적합합니다. 본문이 긴 함수에 남용하면 호출 지점마다 기계어가 복제되어 Flash 사용량이 늘어날 수 있으므로, 큰 로직은 Ch 2 분할 컴파일(`.h` 선언 + `.c` 정의)로 분리하는 것이 정석입니다.',
    ],
    codeExamples: [
      {
        label: '헤더(.h)에서 일반 함수 vs static inline 함수 비교',
        code: `// [잘못된 예] 일반 함수를 헤더에 정의 -> 여러 .c에서 #include 시 Duplicate Symbol 에러
uint32_t make_bit_mask(uint8_t bit) {
  return (1u << bit);
}

// [올바른 예] static inline -> 각 .c 파일 내부 전용 + 인라인 치환 가능
static inline uint32_t make_bit_mask(uint8_t bit) {
  return (1u << bit);
}`,
      },
      {
        label: '#define 매크로 vs static inline 타입·부작용 비교',
        code: `// [매크로 함정] 타입 검사 없음 + SQUARE(n++) 시 n이 2번 증가
#define SQUARE(x) ((x) * (x))

// [static inline] 타입 안전 + 인자 1회만 평가 + 컴파일러 에러 위치 명확
static inline uint32_t square_u32(uint32_t x) {
  return x * x;
}`,
      },
    ],
  },
  {
    id: 'c-preprocess',
    tabId: 'c-guide',
    title: '2. 전처리 (#include / #define) & Freestanding 헤더',
    unlocked: true,
    summary: '1-1 ~ 1-3 단계에서 사용 가능한 Freestanding 표준 헤더와 전처리 오류 해결 가이드입니다.',
    keywords: ['preprocess', 'include', 'stdint.h', 'stdbool.h', 'mcu.h', 'define'],
    paragraphs: [
      '현재 스테이지에서는 Freestanding 표준 헤더(<stdint.h>, <stdbool.h>, <stddef.h>, <limits.h>)와 워크스페이스 내 사용자 헤더("bit_utils.h")를 사용할 수 있습니다.',
      'mcu.h 헤더는 스테이지 1-4에서 해금되므로, 1-1 ~ 1-3에서는 Virtual MCU Datasheet의 주소를 직접 포인터로 참조하세요.',
    ],
  },
  {
    id: 'c-syntax',
    tabId: 'c-guide',
    title: '3. C 문법 & 선언 오류 진단 가이드',
    unlocked: true,
    summary: '세미콜론 누락, 괄호 불일치, 미선언 식별자 등 컴파일 오류 점검 체크리스트입니다.',
    keywords: ['syntax', 'semicolon', 'undeclared', 'compile', 'error'],
    paragraphs: [
      'expected ";" 오류가 발생하면 표시된 줄뿐 아니라 바로 윗줄 끝에 세미콜론이 빠졌는지 함께 확인하세요.',
      'undeclared identifier 오류 시 uint32_t / bool 사용을 위한 <stdint.h>, <stdbool.h> 포함 여부와 오타를 점검하세요.',
    ],
  },
  {
    id: 'c-types',
    tabId: 'c-guide',
    title: '4. 포인터 & 고정 폭 정수 타입 가이드',
    unlocked: true,
    summary: 'uint32_t와 volatile uint32_t * 포인터 캐스팅 규칙입니다.',
    keywords: ['type', 'pointer', 'uint32_t', 'volatile', 'cast'],
    paragraphs: [
      '32비트 MMIO 주소를 정수로 정의한 뒤 역참조할 때는 `(volatile uint32_t *)`로 명시적 캐스팅해야 타입 불일치 경고를 피할 수 있습니다.',
    ],
  },
  {
    id: 'linker-symbols',
    tabId: 'c-guide',
    title: '5. 링커 심볼 (Undefined / Duplicate Symbol)',
    unlocked: true,
    summary: 'ld.lld 링킹 단계에서 함수 정의 누락 또는 중복 정의 시 해결 방법입니다.',
    keywords: ['linker', 'ld.lld', 'undefined symbol', 'duplicate symbol'],
    paragraphs: [
      '1-2 검증 하네스는 gpio_init_outputs, gpio_set_status_led, gpio_set_fault_led, gpio_set_contactor_coil 심볼을 참조합니다. 함수 시그니처 이름을 변경하지 마세요.',
    ],
  },
  {
    id: 'build-link',
    tabId: 'c-guide',
    title: '6. 빌드 파이프라인 (전처리 → 컴파일 → 링크)',
    unlocked: true,
    summary: 'Stage 1 자동 단일 파일 빌드(.c → .i → .o → .elf) 흐름을 설명합니다.',
    keywords: ['build', 'elf', 'clang', 'ld.lld', 'link'],
    paragraphs: [
      'Build 버튼을 누르면 clang이 src/main.c를 RV32IM 오브젝트(.o)로 컴파일하고 ld.lld가 Flash(0x0800_0000)/SRAM(0x2000_0000) 배치에 맞춰 .elf를 생성합니다.',
    ],
  },
  {
    id: 'c-build-stage-2',
    tabId: 'c-guide',
    title: '6-1. Build 2단계: #include <mcu.h> & 계약 헤더',
    unlocked: false,
    unlockedFromStage: '1-4',
    unlockMilestone: '1-4 스테이지 진입 시 해금',
    summary: '스테이지 1-4부터 읽기 전용 시스템 오버레이(include/mcu.h, include/ch1_contract.h)가 마운트됩니다.',
    keywords: ['mcu.h', 'ch1_contract.h', 'include', 'build stage 2', 'typedef', 'struct'],
    paragraphs: [
      'Build 2단계에서는 #include <mcu.h>로 SYS, GPIO, UART0, ADC0 레지스터 구조체 포인터를 사용할 수 있으며, #include <ch1_contract.h>로 Ch 1 함수 시그니처 계약을 참조할 수 있습니다.',
      '단, 비트필드 마스크(예: TX_READY = 1u << 0)는 mcu.h에 제공되지 않으므로 Virtual MCU Datasheet를 보고 직접 비트 연산으로 작성해야 합니다.',
      'uart0_put_dec(int32_t v) 구현 시 INT32_MIN(-2147483648) 부호 오버플로 회피 원리: 32비트 부호 있는 정수(int32_t)의 최댓값은 2147483647이므로, v == INT32_MIN일 때 int32_t 상태에서 바로 -v를 취하면 부호 있는 정수 오버플로(UB)가 발생합니다. 음수일 때는 "-"를 출력한 뒤 uint32_t 부호 없는 정수로 변환해(예: (uint32_t)(-(v + 1)) + 1u 또는 0u - (uint32_t)v) 절댓값을 계산해야 모든 32비트 정수를 안전하게 10진 출력할 수 있습니다.',
    ],
    codeExamples: [
      {
        label: 'Build 2단계 헤더 포함 예시',
        code: `#include <mcu.h>\n#include <ch1_contract.h>\n\nwhile ((UART0->SR & 1u) == 0u) {}\nUART0->TXDR = (uint8_t)c;`,
      },
      {
        label: 'INT32_MIN(-2147483648) 안전 절댓값 변환 패턴',
        code: `// int32_t 상태에서 -v는 v == INT32_MIN일 때 UB(오버플로)\nuint32_t mag = (v < 0) ? (uint32_t)(-(v + 1)) + 1u : (uint32_t)v;`,
      },
    ],
  },
  {
    id: 'c-header-guards',
    tabId: 'c-guide',
    title: '7. 전처리 & 헤더 가드 (#ifndef / -I / 매크로 충돌)',
    unlocked: false,
    unlockedFromStage: '2-1',
    unlockMilestone: '2-1 스테이지 진입 시 해금',
    summary: '중복 포함 방지용 헤더 가드(#ifndef/#pragma once), -I 탐색 경로, 매크로 재정의 충돌 해결 가이드입니다.',
    keywords: ['header guard', 'ifndef', 'pragma once', 'include', '-I', 'macro', 'redefinition', 'preprocess'],
    paragraphs: [
      '헤더 파일(.h)이 여러 경로로 중복 포함되면 struct/typedef 재정의 오류가 발생합니다. 모든 헤더 파일 상단과 하단에 #ifndef / #define / #endif 가드(또는 #pragma once)를 반드시 감싸세요.',
      '-I 플래그로 지정된 기준 폴더(기본 include/) 대비 상대 경로(#include "hal/board_defs.h")가 일치하지 않으면 file not found 전처리 오류가 발생합니다.',
      '동일한 매크로 이름이 서로 다른 값으로 중복 #define 되면 macro redefined 경고가 발생하고 의도치 않은 상수로 치환됩니다. .i 전처리 인스펙터로 최종 치환 결과를 확인하세요.',
    ],
    codeExamples: [
      {
        label: '표준 헤더 가드 패턴',
        code: `#ifndef HAL_BOARD_DEFS_H\n#define HAL_BOARD_DEFS_H\n\n/* declarations */\n\n#endif`,
      },
    ],
  },
  {
    id: 'c-hal-headers',
    tabId: 'c-guide',
    title: '8. 분할 컴파일 & 링킹 (static / extern & T·U·t 심볼)',
    unlocked: false,
    unlockedFromStage: '2-2',
    unlockMilestone: '2-2 스테이지 진입 시 해금',
    summary: '다중 .c/.h 분할 컴파일 시 오브젝트(.o) 심볼 가시성(T/U/t)과 undefined/duplicate symbol 해결 가이드입니다.',
    keywords: ['static', 'extern', 'symbol', 'T', 'U', 't', 'undefined reference', 'multiple definition', 'split compile', 'linking'],
    paragraphs: [
      '.o 심볼 테이블에서 T는 외부 공개 정의(전역), t는 파일 내부 전용(static), U는 다른 .o에서 찾아야 하는 미정의 외부 참조를 뜻합니다.',
      '외부 모듈에서 호출해야 하는 함수나 전역 변수에 static을 붙이면 심볼이 t(내부)로 숨겨져 링커가 undefined symbol 오류를 보고합니다.',
      '전역 변수는 헤더(.h)에 extern 선언만 두고, 단 하나의 .c 파일에서만 실제 정의(초기값 포함)를 작성해야 duplicate symbol을 피할 수 있습니다.',
    ],
    codeExamples: [
      {
        label: '헤더(extern 선언)와 소스(단일 정의) 분리',
        code: `/* include/hal_status.h */\nextern uint32_t g_hal_status_count;\n\n/* src/hal_status.c */\nuint32_t g_hal_status_count = 0u;`,
      },
    ],
  },
  {
    id: 'c-volatile-o2',
    tabId: 'c-guide',
    title: '9. -O2 최적화 & volatile의 배신',
    unlocked: false,
    unlockedFromStage: 'b1',
    unlockMilestone: 'B1 스테이지 진입 시 해금',
    summary: '-O2 컴파일러 최적화 시 volatile이 누락된 MMIO/ISR 공유 변수 폴링이 무한 루프로 제거·고정되는 원리입니다.',
    keywords: ['-O2', 'volatile', 'optimization', 'infinite loop', 'mmio', 'polling', 'isr'],
    paragraphs: [
      '-O2 최적화는 루프 안에서 값이 바뀌지 않는다고 컴파일러가 판단한 일반 메모리 읽기를 레지스터에 캐싱(호이스팅)합니다.',
      '하드웨어 레지스터(MMIO)나 인터럽트(ISR)가 비동기적으로 갱신하는 변수는 반드시 volatile 키워드를 붙여 매 반복마다 실제 메모리에서 다시 읽도록 강제해야 합니다.',
    ],
    codeExamples: [
      {
        label: 'volatile MMIO 포인터 vs 비-volatile 포인터',
        code: `/* BAD (-O2에서 무한 루프 가능): uint32_t *reg = (uint32_t *)0x40000004u; */\nvolatile uint32_t *reg = (volatile uint32_t *)0x40000004u;`,
      },
    ],
  },
  {
    id: 'c-make-ssot',
    tabId: 'c-guide',
    title: '10. Makefile SSOT · Tab 규칙 & Stale .o 트러블슈팅',
    unlocked: false,
    unlockedFromStage: '3-1',
    unlockMilestone: '3-1 스테이지 진입 시 해금',
    summary: 'Build 4단계 Makefile 단일 진실의 원천(SSOT) 문법, 레시피 Tab 규칙, mtimeSeq 증분 빌드(Rebuilt/Cached) 및 .h 의존성 누락에 의한 stale .o 해결 가이드입니다.',
    keywords: ['makefile', 'ssot', 'tab', 'missing separator', 'stale .o', 'incremental', 'mtimeSeq', 'phony', '%.o', '$@', '$<', '$^'],
    paragraphs: [
      'Build 4단계(3-1+)부터는 GUI 빌드 설정 대신 루트 Makefile이 컴파일·링킹의 단일 진실의 원천(SSOT)이 됩니다. 변수(=, :=, +=, $(VAR)), 명시적 규칙(target: prereqs), 패턴 규칙(%.o: %.c), 자동 변수($@, $<, $^), .PHONY를 지원합니다.',
      '모든 레시피(명령어) 줄은 반드시 선행 Tab(\\t) 문자로 시작해야 합니다. 공백(Space)으로 들여쓰면 Make 표준 missing separator 오류가 발생하며, Quick Fix 버튼으로 즉시 Tab으로 교정할 수 있습니다.',
      '증분 빌드는 VFS의 단조 증가 시퀀스 mtimeSeq를 기준으로 모든 선행 조건(prereqs)을 검사해 Rebuilt/Cached를 판정합니다. 패턴 규칙(build/%.o: %.c)만 있고 .h 의존성이 빠져 있으면 .h 수정 후에도 .o가 Cached로 남는 stale .o 버그가 발생하므로, build/src/모듈.o: include/헤더.h 규칙을 명시해야 합니다.',
    ],
    codeExamples: [
      {
        label: '패턴 규칙 + 헤더(.h) 의존성 명시',
        code: `build/%.o: %.c\n\t$(CC) $(CFLAGS) -c $< -o $@\n\n# .h 수정 시 해당 .o가 Rebuilt되도록 헤더 의존성 추가\nbuild/src/make_lab.o: include/make_lab.h`,
      },
    ],
  },
  {
    id: 'c-sram-overflow',
    tabId: 'c-guide',
    title: '11. 64KB SRAM 한계 & .elf 메모리 맵 (.text/.rodata/.data/.bss)',
    unlocked: false,
    unlockedFromStage: 'b2',
    unlockMilestone: 'B2 스테이지 진입 시 해금',
    summary: 'ld.lld RAM Overflow 링크 오류 원인 분석, .elf 섹션(.text/.rodata/.data/.bss) 점유율 확인 및 64KB SRAM 최적화 가이드입니다.',
    keywords: ['sram', '64kb', 'ram overflow', 'ld.lld', '.text', '.rodata', '.data', '.bss', 'memory map', 'const'],
    paragraphs: [
      'Virtual MCU는 Flash 256 KB(0x0800_0000)와 SRAM 64 KB(0x2000_0000)를 가집니다. 코드(.text)와 const 읽기 전용 상수(.rodata)는 Flash에, 초기화된 전역/정적 변수(.data)와 0으로 초기화되는 전역/정적 변수(.bss)는 SRAM에 배치됩니다.',
      '64 KB(65,536 B)를 초과하는 과대 전역/정적 배열을 선언하면 ld.lld가 section .bss will not fit in region RAM: overflowed 오류를 보고합니다.',
      '[2. Build Pipeline] 인스펙터의 .elf 메모리 맵에서 .text/.rodata/.data/.bss 바이트 점유율을 확인하고, 불필요하게 큰 버퍼 크기를 줄이거나 읽기 전용 테이블에 const를 붙여 Flash(.rodata)로 이동해 64 KB 이내로 최적화하세요.',
    ],
    codeExamples: [
      {
        label: 'SRAM(.bss) 절약: 버퍼 축소 및 const(.rodata) 분리',
        code: `/* BAD: 80KB -> 64KB SRAM 초과 */\nuint32_t g_trace_buf[20480];\n\n/* GOOD: 필요한 크기로 축소하고, 불변 테이블은 const로 Flash(.rodata) 배치 */\nuint32_t g_trace_buf[256];`,
      },
    ],
  },
  {
    id: 'c-safety-isr-wdt',
    tabId: 'c-guide',
    title: '12. 안전 ISR · WDT 초기화 & 다중 모듈 통합 패턴',
    unlocked: false,
    unlockedFromStage: '4-1',
    unlockMilestone: 'Chapter 4 (4-1~4-3) 진입 시 해금',
    summary:
      'ISR_EXTI와 메인 루프 간 volatile 폴트 플래그 공유, WDT 잠금 해제·킥 패턴 및 Ch 4~5 안전 모듈 Makefile 통합 가이드입니다.',
    keywords: ['isr_exti', 'volatile', 'wdt', 'fault latch', 'makefile', 'ch4', 'ch5', 'safety'],
    paragraphs: [
      'ISR_EXTI와 메인 루프가 공유하는 g_permanent_fault 플래그는 반드시 volatile uint32_t로 선언해 -O2 최적화에서도 메인 루프가 즉시 변경을 관측하도록 해야 합니다.',
      'WDT->PR 및 WDT->RLR은 반드시 WDT->KR = 0x5555u로 잠금 해제한 뒤 설정하고 0xCCCCu로 시작해야 하며, 메인 루프 매 반복마다 타임아웃 이내에 WDT->KR = 0xAAAAu를 호출하세요.',
      'Ch 4~5에서는 프로토콜 모듈과 안전 모듈(EXTI/WDT/센서/융착 감시)을 분리한 뒤 루트 Makefile SRCS 및 헤더 의존성 규칙에 빠짐없이 등록해 단일 ELF로 링크합니다.',
    ],
  },
  {
    id: 'c-fpu-guide',
    tabId: 'c-guide',
    title: '13. 단정밀도 FPU 비교 · double 승격 · 안전 한계 (S32K 실무)',
    unlocked: false,
    unlockedFromStage: '1-5',
    unlockMilestone: '1-5 스테이지 진입 시 해금',
    summary:
      'NXP S32K11x(No-FPU) vs S32K14x/31x(단정밀도 FPU) 비교, 스타트업 활성화(CPACR/mstatus.FS) 및 ISR Stacking 비용, double 승격(-Wdouble-promotion), 전력량 누적 정밀도 소실 및 NaN 안전 한계를 다룹니다.',
    keywords: [
      'fpu',
      'rv32f',
      'rv32imf',
      'soft-float',
      'double',
      '-wdouble-promotion',
      's32k',
      's32k11x',
      's32k14x',
      's32k31x',
      'cpacr',
      'mstatus.fs',
      'isr stacking',
      'nan',
      'fixed-point',
      'float',
    ],
    paragraphs: [
      '1) FPU 유무 차이 (NXP S32K 라인업 대응): 차량·EVSE 실무 MCU에서 NXP S32K11x(Cortex-M0+, No-FPU)는 Virtual MCU의 기본 -march=rv32im 모드와 동일하게 모든 float/double 연산을 Soft-Float 런타임(__addsf3, __mulsf3 등)으로 처리해 수십~수백 사이클과 추가 Flash(.text)가 소모됩니다. 반면 S32K14x(Cortex-M4F) / S32K31x(Cortex-M7)의 단정밀도 FPU는 -march=rv32imf(RV32F) 모드에 대응하며 float(32-bit) 연산을 1사이클 하드웨어 명령어(fadd.s, fmul.s 등)로 가속합니다. 단, 배정밀도(RV32D)는 탑재되지 않아 double(64-bit)은 여전히 Soft-Float로 폴백됩니다.',
      '2) 스타트업 FPU 활성화(CPACR / mstatus.FS) 및 ISR Stacking 비용: 하드웨어 FPU는 리셋 직후 꺼져 있으므로(ARM Cortex-M의 CPACR CP10/CP11, RISC-V의 mstatus.FS) 스타트업 어셈블리(crt0)가 이를 활성화해야 FPU 명령어 실행 시 Illegal/UsageFault가 나지 않습니다. 또한 선점형 ISR 진입·복귀 시 메인 루프의 실수 레지스터(ft0~ft11, fa0~fa7, fcsr)를 보호하기 위해 추가 스택 대피·복원(ISR Stacking, 21워드 = 84B) 비용이 발생합니다.',
      '3) double 암묵적 승격 함정과 -Wdouble-promotion: C 표준에서 f 접미사가 없는 실수 리터럴(예: 0.85)은 double로 취급됩니다. float x와 x * 0.85를 연산하면 C 승격 규칙에 따라 x가 double로 변환되고(__extendsfdf2), double 곱셈(__muldf3) 후 다시 float로 절삭(__truncdfsf2)되어 단정밀도 FPU에서도 Soft-Float로 급락합니다. CFLAGS에 -Wdouble-promotion을 켜면 컴파일 시점에 즉시 경고를 받을 수 있습니다.',
      '4) 전력량(kWh) 누적 정밀도 소실 & 정수 스케일링 권장: float(유효숫자 약 7자리, 24-bit 가수)로 큰 누적 전력량에 작은 1초 증분을 계속 더하면 가수부 정밀도가 증발(Catastrophic Cancellation)합니다. 또한 기본 RV32IM(FPU OFF)에서는 Soft-Float 오버헤드가 크므로 mV/mA/mWh 단위 정수(고정소수점) 스케일링이 가장 결정론적이고 빠릅니다.',
      '5) NaN 비교 안전 한계: IEEE-754에서 NaN은 자기 자신과도 같지 않으며(NaN == NaN 거짓), NaN > threshold 비교도 항상 거짓(false)을 반환합니다. 따라서 과전류/과온도 차단 조건에 float 비교만 쓰면 센서 오류로 NaN이 유입될 때 안전 차단을 통과(우회)할 위험이 있습니다. 실수 비교 전 !isfinite(x) 또는 isnan(x) 가드를 두거나, 안전 임계값 판정은 정수 원시값(mV/mA)으로 수행해야 안전합니다.',
    ],
    codeExamples: [
      {
        label: 'double 승격 함정(0.85) vs 단정밀도(0.85f) 및 NaN 안전 가드',
        code: `#include <math.h>

/* BAD: 0.85는 double -> -march=rv32imf에서도 __extendsfdf2 + __muldf3 Soft-Float 폴백 */
float filter_bad(float prev, float meas) {
  return prev * 0.85 + meas * 0.15;
}

/* GOOD: f 접미사로 단정밀도 RV32F 1사이클 HW FPU 사용 */
float filter_fast(float prev, float meas) {
  return prev * 0.85f + meas * 0.15f;
}

/* SAFETY: NaN > 35.0f 는 거짓이므로 !isfinite() 가드 필수 */
int is_overcurrent_safe(float current_a) {
  if (!isfinite(current_a)) return 1; /* 센서 이상 -> 안전 차단 */
  return current_a > 35.0f;
}`,
      },
    ],
  },
  {
    id: 'can-dbc-matrix',
    tabId: 'iec',
    title: '차량 CAN-FD DBC 매트릭스 (VCU · BMS · OBC)',
    unlocked: false,
    unlockedFromStage: '4-2',
    keywords: ['DBC', 'VCU', 'BMS', 'OBC', '0x110', '0x120', '0x130', '0x210', '0x220', 'Little-Endian', 'Big-Endian', 'Motorola', 'Intel', 'Offset', 'Factor'],
    summary:
      '차량 내부 CAN-FD 버스(0x110 VCU_Status, 0x120 BMS_Status, 0x130 OBC_Status, 0x210 EVCC_OBC_Cmd, 0x220 EVCC_BMS_Cmd)의 바이트 오프셋, Intel Little-Endian / Motorola Big-Endian 배치, Factor/Offset 스케일링 규격서입니다.',
    paragraphs: [
      '1) E2E 헤더 예약 영역(Byte[0..2]): 모든 차량 CAN-FD 프레임의 Byte[0..1]은 AUTOSAR E2E Profile 5 CRC-16, Byte[2]는 8-bit Alive Counter를 위해 예약되어 있습니다. 따라서 DBC 사용자 시그널 페이로드는 항상 Byte[3]부터 시작합니다.',
      '2) Intel Little-Endian(LE) vs Motorola Big-Endian(BE): 16비트 시그널을 바이트 배열에 패킹/언패킹할 때 Intel LE는 낮은 주소에 하위 바이트(LSB)를, Motorola BE는 낮은 주소에 상위 바이트(MSB)를 배치합니다. 예: 4000(0x0FA0) -> LE [0xA0, 0x0F], BE [0x0F, 0xA0].',
      '3) Factor / Offset 스케일링 및 음수 오프셋 경계: 물리값 = raw * Factor + Offset, 역변환은 raw = (물리값 - Offset) / Factor입니다. 0x120 PackCurrent_01A는 Factor 0.1 A/bit, Offset -400.0 A(raw = current_01A + 4000)이며, 0x130 ObcTemp_C는 Factor 1 °C/bit, Offset -40 °C(raw = tempC + 40, raw=0이면 -40 °C)입니다.',
      '4) 상한 클램핑 및 열 보호: EVCC는 BMS 허용 전류(MaxChargeCurrent_01A)와 EVCC/EVSE 정격(32.0 A = 320) 중 최솟값으로 상한을 클램핑해 0x210 MaxAcCurrent_01A 및 0x220 EvseMaxCurrent_01A를 송신하며, OBC 온도 > 85 °C(raw > 125) 또는 BMS 결함 시 ObcEnable=0 및 FAULT_LED 점등으로 차단합니다.',
      '5) 차량 DBC 프레임 맵 요약:\n' +
        '- 0x110 VCU_Status (DLC 9 / 12B, 20 ms): Byte[3][1:0] GearPos(P=0,R=1,N=2,D=3), Byte[3][2] ChargePermission, Byte[4..5] VehicleSpeed_01kph (BE)\n' +
        '- 0x120 BMS_Status (DLC 10 / 16B, 20 ms): Byte[3..4] PackVoltage_01V (LE), Byte[5..6] PackCurrent_01A (LE, Offset -400.0A), Byte[7..8] TargetVoltage_01V (BE), Byte[9..10] MaxChargeCurrent_01A (LE), Byte[11][1:0] DcRelayState(0=OPEN,1=CLOSED,2=WELDED), Byte[11][2] BmsFault\n' +
        '- 0x130 OBC_Status (DLC 9 / 12B, 50 ms): Byte[3][1:0] ObcState(0=OFF,1=READY,2=CHARGING,3=FAULT), Byte[4..5] AcPresentCurrent_01A (LE), Byte[6] ObcTemp_C (uint8, Offset -40 °C)\n' +
        '- 0x210 EVCC_OBC_Cmd (DLC 9 / 12B, 50 ms): Byte[3][0] ObcEnable, Byte[4..5] MaxAcCurrent_01A (LE)\n' +
        '- 0x220 EVCC_BMS_Cmd (DLC 9 / 12B, 20 ms): Byte[3][1:0] ChargeMode(0=NONE,1=AC,2=DC), Byte[3][2] DcRelayReq, Byte[4..5] EvseMaxVoltage_01V (BE), Byte[6..7] EvseMaxCurrent_01A (LE), Byte[8..9] EvsePresentV_01V (LE)',
    ],
    mermaidDiagrams: [
      {
        label: 'EVCC ↔ VCU / BMS / OBC CAN-FD 데이터 흐름',
        code: `flowchart LR
  VCU["0x110 VCU_Status (20ms)"] -->|GearPos, Permit, Speed BE| EVCC["EVCC DBC Codec"]
  BMS["0x120 BMS_Status (20ms)"] -->|PackV/I LE, TargetV BE, MaxI LE| EVCC
  OBC["0x130 OBC_Status (50ms)"] -->|State, AcI LE, Temp -40C| EVCC
  EVCC -->|0x210 EVCC_OBC_Cmd| OBC
  EVCC -->|0x220 EVCC_BMS_Cmd| BMS`,
      },
    ],
    codeExamples: [
      {
        label: 'Intel LE / Motorola BE 코덱 및 -40 °C 오프셋 변환 예제',
        code: `#include <stdint.h>

static inline uint16_t read_u16_le(const uint8_t *b) {
  return (uint16_t)b[0] | ((uint16_t)b[1] << 8);
}

static inline uint16_t read_u16_be(const uint8_t *b) {
  return ((uint16_t)b[0] << 8) | (uint16_t)b[1];
}

static inline void write_u16_le(uint8_t *b, uint16_t v) {
  b[0] = (uint8_t)(v & 0xFFu);
  b[1] = (uint8_t)((v >> 8) & 0xFFu);
}

static inline void write_u16_be(uint8_t *b, uint16_t v) {
  b[0] = (uint8_t)((v >> 8) & 0xFFu);
  b[1] = (uint8_t)(v & 0xFFu);
}

/* 0x130 Byte[6]: raw = temp_c + 40 (raw=0 => -40 C) */
static inline int16_t decode_obc_temp_c(uint8_t raw) {
  return (int16_t)raw - 40;
}`,
      },
    ],
  },
  {
    id: 'e2e-profile-5',
    tabId: 'iec',
    title: 'AUTOSAR E2E Profile 5 (CRC-16 · 8-bit AC · Data ID)',
    unlocked: false,
    unlockedFromStage: '4-3',
    keywords: [
      'E2E',
      'Profile 5',
      'CRC-16',
      'CCITT-FALSE',
      '0x1021',
      '0xFFFF',
      'Alive Counter',
      'ΔAC',
      'Data ID',
      'Timeout',
      'Failsafe',
    ],
    summary:
      'AUTOSAR SWS E2E Library Profile 5 기반 종단간(End-to-End) 무결성 및 신선도 보호 규격입니다. Byte[0..1] Little-Endian CRC-16/CCITT-FALSE(0x1021, Init 0xFFFF, 암묵적 16-bit Data ID LE 포함), Byte[2] 8-bit Alive Counter(0..255), ΔAC 동결/스킵 판정 및 Rx 타임아웃 Failsafe 기준을 정의합니다.',
    paragraphs: [
      '1) 왜 E2E Profile 5가 필요한가?: CAN-FD 물리 계층 CRC는 버스 전송 중 비트 오류만 검출할 뿐, 송신 측 소프트웨어 메모리 오염, 동일 프레임 재전송(AC 동결), 프레임 유실(AC 스킵), 또는 상대 제어기 정지(Rx 타임아웃)는 막지 못합니다.',
      '2) Profile 5 프레임 레이아웃:\n' +
        '- Byte[0..1]: CRC-16/CCITT-FALSE (Poly 0x1021, Init 0xFFFF, XorOut 0x0000, Little-Endian: Byte[0]=LSB, Byte[1]=MSB)\n' +
        '- Byte[2]: 8-bit Alive Counter (0x00 ~ 0xFF 순환, 255 다음은 0)\n' +
        '- Byte[3..N-1]: 사용자 DBC 시그널 페이로드',
      '3) 암묵적 Data ID (Implicit 16-bit Data ID, Little-Endian) 포함 순서:\n' +
        'Data ID는 와이어(프레임 바이트)에 싣지 않지만, CRC-16 계산 시 Byte[2..N-1] 뒤에 DataID_Lo(LSB), DataID_Hi(MSB) 순서로 이어 붙여 계산합니다.\n' +
        '- 0x110 VCU_Status -> Data ID 0x1101 (Lo=0x01, Hi=0x11)\n' +
        '- 0x120 BMS_Status -> Data ID 0x1201 (Lo=0x01, Hi=0x12)\n' +
        '- 0x130 OBC_Status -> Data ID 0x1301 (Lo=0x01, Hi=0x13)\n' +
        '- 0x210 EVCC_OBC_Cmd -> Data ID 0x2101 (Lo=0x01, Hi=0x21)\n' +
        '- 0x220 EVCC_BMS_Cmd -> Data ID 0x2201 (Lo=0x01, Hi=0x22)',
      '4) ΔAC 상태 판정 표 및 일시 오류 허용 vs Failsafe (ΔAC = (RxAC - LastAC) & 0xFF):\n' +
        '| 조건 | 상태 | 처리 규칙 |\n' +
        '| :--- | :--- | :--- |\n' +
        '| CRC FAIL | 무결성 오류 | 프레임 즉시 폐기(LastAC·상태 갱신 금지), 연속 오류 시 Failsafe |\n' +
        '| ΔAC == 1 (또는 첫 프레임) | 정상 (OK) | 상태 갱신, 연속 오류 카운터 0 초기화 |\n' +
        '| ΔAC == 0 | 동결/중복 (Repeated) | 오류 카운터 증가, 연속 >= 3회 시 Failsafe |\n' +
        '| ΔAC > MaxDelta (2) | 시퀀스 유실 (Wrong Seq) | 오류 카운터 증가, 연속 >= 3회 시 Failsafe |\n' +
        '| Rx > 100 ms 무수신 | 타임아웃 (Timeout) | 버스 두절 판정 후 즉시 Failsafe (ObcEnable=0, FAULT_LED ON) |',
    ],
    mermaidDiagrams: [
      {
        label: 'AUTOSAR E2E Profile 5 수신 상태 전이 (stateDiagram-v2)',
        code: `stateDiagram-v2
  [*] --> INIT
  INIT --> VALID : 첫 프레임 CRC OK
  VALID --> VALID : CRC OK && ΔAC == 1
  VALID --> TRANSIENT_ERR : CRC FAIL / ΔAC==0 / ΔAC>MaxDelta (err < 3)
  TRANSIENT_ERR --> VALID : CRC OK && ΔAC == 1 (err=0)
  TRANSIENT_ERR --> FAILSAFE : 연속 오류 >= 3
  VALID --> FAILSAFE : Rx Timeout (> 100 ms)
  TRANSIENT_ERR --> FAILSAFE : Rx Timeout (> 100 ms)`,
      },
    ],
    codeExamples: [
      {
        label: 'CRC-16/CCITT-FALSE (0x1021, Init 0xFFFF) + 암묵적 Data ID LE 계산 예제',
        code: `#include <stdint.h>

static uint16_t crc16_update(uint16_t crc, uint8_t byte) {
  crc ^= (uint16_t)byte << 8;
  for (uint8_t bit = 0u; bit < 8u; bit++) {
    crc = (crc & 0x8000u) ? (uint16_t)((crc << 1) ^ 0x1021u) : (uint16_t)(crc << 1);
  }
  return crc;
}

uint16_t e2e_p5_crc16(const uint8_t *bytes, uint8_t len, uint16_t data_id) {
  uint16_t crc = 0xFFFFu;
  for (uint8_t i = 2u; i < len; i++) {
    crc = crc16_update(crc, bytes[i]);
  }
  crc = crc16_update(crc, (uint8_t)(data_id & 0xFFu));
  crc = crc16_update(crc, (uint8_t)((data_id >> 8) & 0xFFu));
  return crc;
}`,
      },
    ],
  },
  {
    id: 'c-packed-unaligned-guide',
    tabId: 'c-guide',
    title: '구조체 패킹(__attribute__((packed)))과 비정렬 접근의 함정',
    unlocked: false,
    unlockedFromStage: 'b4',
    keywords: ['packed', 'unaligned', 'HardFault', 'alignment', 'memcpy', 'RV32IM'],
    summary:
      'RISC-V RV32IM에서 비정렬(Unaligned) 16/32비트 포인터 역참조가 unaligned_access HardFault를 일으키는 원인과 바이트 단위 시프트/OR 또는 memcpy 기반 안전 추출 기법을 다룹니다.',
    paragraphs: [
      '1) 구조체 패딩(Padding)과 __attribute__((packed)): 일반 C struct는 멤버 정렬을 위해 컴파일러가 중간에 빈 패딩 바이트를 삽입합니다. 통신 프레임(Byte[3..N])을 그대로 매핑하려고 __attribute__((packed))를 붙이면 패딩은 사라지지만, 멤버의 메모리 주소가 2바이트(halfword) 또는 4바이트(word) 정렬을 어기게 됩니다.',
      '2) 포인터 캐스팅 & 멤버 주소 추출(&packed->field)의 위험: RV32IM 아키텍처는 16비트 로드(lh/lhu)는 2바이트 정렬, 32비트 로드(lw)는 4바이트 정렬을 요구합니다. uint8_t *buf의 홀수 오프셋을 (const uint16_t *)&buf[1]로 캐스팅하거나 packed 구조체 멤버의 주소를 uint16_t*로 넘겨 역참조하면 즉시 unaligned_access HardFault가 발생합니다.',
      '3) 안전한 해결책: 통신 버퍼 파싱에서는 항상 바이트 단위 시프트/OR((uint16_t)b[0] | ((uint16_t)b[1] << 8)) 또는 memcpy(&val, &buf[offset], sizeof(val))를 사용하세요. 컴파일러는 정렬 여부를 알 수 없는 바이트 접근을 안전한 lbu 명령어로 변환합니다.',
    ],
    codeExamples: [
      {
        label: '비정렬 포인터 역참조(HardFault) vs 바이트 시프트 안전 추출',
        code: `#include <stdint.h>

/* BAD: buf가 홀수 주소일 때 RV32IM HardFault 유발 */
uint16_t read_u16_unsafe(const uint8_t *buf) {
  return *(const uint16_t *)buf;
}

/* GOOD: 어떤 주소 정렬에서도 HardFault 없이 동작 */
uint16_t read_u16_le_safe(const uint8_t *buf) {
  return (uint16_t)buf[0] | ((uint16_t)buf[1] << 8);
}`,
      },
    ],
  },
  {
    id: 'mcu-plc0',
    tabId: 'mcu',
    title: '11. PLC0 — HomePlug GreenPHY L2 모뎀 & CP 5% HLC (0x4000_9000)',
    unlocked: false,
    unlockedFromStage: '6-1',
    unlockMilestone: 'Stage 6-1 진입 시 해금',
    summary:
      'DC 급속충전 및 ISO 15118 고수준 통신(HLC)을 위해 CP 5%(3%~7%) PWM을 감지하면 전력선 통신 모뎀 PLC0(IRQ 4 / ISR_PLC0)를 통해 60~1518B 원시 Ethernet II L2 프레임을 송수신합니다.',
    keywords: [
      'plc0',
      'hlc',
      'cp 5%',
      'slac',
      'ethertype',
      '0x88e1',
      'fifo',
      'nmk',
      'nid',
      'mac',
      'isr_plc0',
      '0x4000_9000',
    ],
    paragraphs: [
      '왜 CP 5% HLC와 PLC0가 필요한가? IEC 61851-1 AC 완속 충전(CP 10%~96%)은 PWM 듀티비만으로 전류 한계를 전달할 수 있지만, DC 급속충전·ISO 15118 디지털 통신은 목표 전압/전류, 인증, 세션 상태를 주고받기 위해 CP 5%(허용 오차 3%~7%, 30‰~70‰) PWM으로 디지털 HLC 모드를 요청합니다.',
      'CP 듀티비 자동 분기 규칙: TIM0 입력 캡처로 측정한 CP 듀티가 3%~7%(30‰~70‰)이면 HLC 모드로 분기해 S2_SWITCH를 닫지 않고(State B 유지) PLC0를 활성화합니다. 반면 10%~96%(100‰~960‰)이면 기존 AC 완속 모드(S2_SWITCH 투입, CAN-FD OBC 제어)로 동작해야 합니다.',
      'L2 원시 Ethernet II FIFO 송수신: PLC0는 아날로그 OFDM 변복조를 하드웨어로 처리하며 CPU에는 60~1518B 원시 Ethernet 프레임 FIFO를 제공합니다. 송신은 PLC0->TX_LEN에 길이(60~1518)를 쓴 뒤 ceil(len/4)개의 32비트 리틀엔디언 워드를 PLC0->TX_FIFO에 순서대로 쓰면 자동 전송됩니다. 수신은 SR.L2_RXNE==1 또는 ISR_PLC0(IRQ_NUM_PLC0=4)에서 PLC0->RX_LEN을 읽고 ceil(len/4)개의 워드를 PLC0->RX_FIFO에서 읽으면 헤드 프레임이 자동 팝(Pop)됩니다.',
      'MAC / NMK / NID 설정: MAC_LO/HI(48비트 MAC), NMK[0..3](16바이트 Network Membership Key), NID[0..1](7바이트 Network ID)를 설정해 HomePlug GreenPHY 네트워크에 결합할 수 있습니다. CR.LOOPBACK(bit 1)을 켜면 외부 SECC 없이도 자체 송신 프레임이 RX FIFO로 되돌아옵니다.',
    ],
    mermaidDiagrams: [
      {
        label: 'CP 듀티비 분기(AC 10~96% vs HLC 5%) & PLC0 L2 FIFO 흐름',
        code: `flowchart LR
  CP["TIM0 CP 듀티 측정"] -->|"3%..7% (HLC)"| HLC["S2=OPEN 유지 · PLC0->CR = EN"]
  CP -->|"10%..96% (AC)"| AC["기존 AC 완속 (인렛 잠금 · S2=CLOSED)"]
  HLC --> TX["TX_LEN(60..1518) + TX_FIFO 워드 쓰기"]
  TX -->|"LOOPBACK=0"| BUS["PLC 전력선 L2 송신"]
  BUSRX["PLC 전력선 L2 수신"] --> RXF["RX FIFO (8 Deep)"]
  RXF -->|"L2_RXIE=1"| ISR["IRQ 4: ISR_PLC0"]
  RXF -->|"RX_LEN + RX_FIFO 읽기"| APP["EVCC L2 프레임 버퍼"]`,
      },
    ],
    codeExamples: [
      {
        label: 'PLC0 초기화, L2 프레임 송신 및 ISR_PLC0 / 폴링 수신 예제',
        code: `#include <mcu.h>

void plc0_init(void) {
  PLC0->IER = PLC0_IER_L2_RXIE;
  PLC0->CR = PLC0_CR_EN;
  IRQ_CTRL->IER |= (1u << IRQ_NUM_PLC0);
}

void plc0_send_frame(const uint8_t *buf, uint32_t len) {
  if (len < 60u || len > 1518u) return;
  PLC0->TX_LEN = len;
  uint32_t words = (len + 3u) / 4u;
  for (uint32_t i = 0; i < words; i++) {
    uint32_t b0 = buf[i * 4u];
    uint32_t b1 = (i * 4u + 1u < len) ? buf[i * 4u + 1u] : 0u;
    uint32_t b2 = (i * 4u + 2u < len) ? buf[i * 4u + 2u] : 0u;
    uint32_t b3 = (i * 4u + 3u < len) ? buf[i * 4u + 3u] : 0u;
    PLC0->TX_FIFO = b0 | (b1 << 8) | (b2 << 16) | (b3 << 24);
  }
}`,
      },
    ],
    registers: [
      {
        name: 'CR',
        baseAddress: '0x4000_9000',
        offset: '+0x00',
        address: '0x4000_9000',
        access: 'RW',
        resetValue: '0x0000_0000',
        summary: 'PLC0 제어 레지스터 (EN, LOOPBACK)',
        bitfields: [
          { bits: '31:2', name: 'RESERVED', access: 'R', resetValue: '0', description: '예약 비트' },
          { bits: '1', name: 'LOOPBACK', access: 'RW', resetValue: '0', description: '내부 L2 루프백 모드 (1=TX→RX 내부 연결)' },
          { bits: '0', name: 'EN', access: 'RW', resetValue: '0', description: 'PLC0 모뎀 활성화' },
        ],
      },
      {
        name: 'SR',
        baseAddress: '0x4000_9000',
        offset: '+0x04',
        address: '0x4000_9004',
        access: 'R',
        resetValue: '0x0000_0010',
        summary: 'PLC0 상태 레지스터 (L2_RXNE, LINK_UP, L2_TX_EMPTY, L2_TX_FULL)',
        bitfields: [
          { bits: '5', name: 'L2_TX_FULL', access: 'R', resetValue: '0', description: 'L2 TX FIFO 가득 참 (4/4)' },
          { bits: '4', name: 'L2_TX_EMPTY', access: 'R', resetValue: '1', description: 'L2 TX FIFO 비어 있음' },
          { bits: '3', name: 'TCP_RXNE', access: 'R', resetValue: '0', description: 'TCP RX 버퍼 수신 대기 (M7 후속)' },
          { bits: '2', name: 'TCP_CONN', access: 'R', resetValue: '0', description: 'TCP 소켓 연결됨 (M7 후속)' },
          { bits: '1', name: 'LINK_UP', access: 'R', resetValue: '0', description: 'PLC 링크 활성 상태 (EN=1 & 물리 링크 연결)' },
          { bits: '0', name: 'L2_RXNE', access: 'R', resetValue: '0', description: 'L2 RX FIFO에 읽을 프레임 존재 (1=Not Empty)' },
        ],
      },
      {
        name: 'IER / ISR',
        baseAddress: '0x4000_9000',
        offset: '+0x08 / +0x0C',
        address: '0x4000_9008',
        access: 'R/W1C',
        resetValue: '0x0000_0000',
        summary: 'PLC0 인터럽트 허용(IER) 및 W1C 상태 플래그(ISR, IRQ 4)',
        bitfields: [
          { bits: '2', name: 'LINK_IE / LINK_IF', access: 'R/W1C', resetValue: '0', description: '링크 상태 변화 인터럽트' },
          { bits: '1', name: 'L2_TXIE / L2_TXIF', access: 'R/W1C', resetValue: '0', description: 'L2 송신 완료 인터럽트' },
          { bits: '0', name: 'L2_RXIE / L2_RXIF', access: 'R/W1C', resetValue: '0', description: 'L2 수신 완료 인터럽트' },
        ],
      },
      {
        name: 'MAC_LO / MAC_HI',
        baseAddress: '0x4000_9000',
        offset: '+0x10 / +0x14',
        address: '0x4000_9010',
        access: 'RW',
        resetValue: '0x0000_0001 / 0x0000_02CC',
        summary: 'EVCC PLC 48비트 MAC 주소 (MAC_LO[31:0], MAC_HI[15:0])',
        bitfields: [
          { bits: '31:0', name: 'MAC_LO / MAC_HI', access: 'RW', resetValue: '0x00000001 / 0x02CC', description: '로컬 MAC 주소 하위 32비트 및 상위 16비트' },
        ],
      },
      {
        name: 'TX_LEN / TX_FIFO',
        baseAddress: '0x4000_9000',
        offset: '+0x18 / +0x1C',
        address: '0x4000_9018',
        access: 'RW',
        resetValue: '0x0000_0000',
        summary: 'L2 송신 프레임 길이(60~1518B) 및 32비트 리틀엔디언 TX FIFO 포트',
        bitfields: [
          { bits: '31:0', name: 'TX_LEN / TX_FIFO', access: 'RW', resetValue: '0', description: 'TX_LEN 설정 후 ceil(len/4) 워드를 TX_FIFO에 쓰면 자동 송신' },
        ],
      },
      {
        name: 'RX_LEN / RX_FIFO',
        baseAddress: '0x4000_9000',
        offset: '+0x20 / +0x24',
        address: '0x4000_9020',
        access: 'R',
        resetValue: '0x0000_0000',
        summary: 'L2 수신 헤드 프레임 길이(B) 및 32비트 리틀엔디언 RX FIFO 포트',
        bitfields: [
          { bits: '31:0', name: 'RX_LEN / RX_FIFO', access: 'R', resetValue: '0', description: 'RX_LEN 확인 후 ceil(len/4) 워드를 RX_FIFO에서 읽으면 자동 팝' },
        ],
      },
      {
        name: 'NMK[0..3] / NID[0..1]',
        baseAddress: '0x4000_9000',
        offset: '+0x28..+0x3C',
        address: '0x4000_9028',
        access: 'RW',
        resetValue: '0x0000_0000',
        summary: 'HomePlug GreenPHY 16바이트 NMK 및 7바이트 NID 설정 레지스터',
        bitfields: [
          { bits: '31:0', name: 'NMK[0..3] / NID[0..1]', access: 'RW', resetValue: '0', description: 'SLAC 페어링 완료 후 SECC로부터 수신한 NMK/NID 적용' },
        ],
      },
    ],
  },
  {
    id: 'plc-mme-0x88e1',
    tabId: 'iec',
    title: 'Ethernet II & HomePlug GreenPHY MME (0x88E1) 프레임 규격',
    unlocked: false,
    unlockedFromStage: '6-2',
    unlockMilestone: 'Stage 6-2 진입 시 해금',
    summary:
      'ISO 15118-3 SLAC 제어 프레임은 14B Ethernet II 헤더(EtherType 0x88E1 Big-Endian) 뒤에 HomePlug GreenPHY MME 헤더(MMV=0x01, MMTYPE Little-Endian, FMI 2B)가 이어지는 혼합 엔디안 구조를 사용합니다.',
    keywords: [
      '0x88e1',
      'ethernet ii',
      'homeplug',
      'mme',
      'mmv',
      'mmtype',
      'fmi',
      'big-endian',
      'little-endian',
      'mixed endian',
      '6-2',
    ],
    paragraphs: [
      '왜 혼합 엔디안(Mixed-Endian)을 이해해야 하는가? 표준 Ethernet II의 EtherType 필드(Byte[12..13])는 네트워크 바이트 순서(Big-Endian: 0x88, 0xE1)인 반면, HomePlug AV/GreenPHY MME 헤더의 MMTYPE 필드(Byte[15..16])는 Little-Endian(하위 바이트 먼저: 예 0x6064 → 0x64, 0x60)으로 인코딩됩니다. 바이트 순서를 혼동하면 SLAC 메시지를 전혀 해석할 수 없습니다.',
      'L2 / MME 바이트 오프셋 및 혼합 엔디안 표 (1차 출처: ISO 15118-3 Annex A, open-plc-utils, EVerest/libslac): Byte[0..5] Dst MAC(6B) | Byte[6..11] Src MAC(6B) | Byte[12..13] EtherType=0x88E1(BE) | Byte[14] MMV=0x01(1B) | Byte[15..16] MMTYPE(LE, bits[1:0]: 00=.REQ, 01=.CNF, 10=.IND, 11=.RSP) | Byte[17..18] FMI(LE, 2B, 단편화 없을 시 0x0000) | Byte[19..len-1] MME Payload (최소 L2 길이 60B 미만은 0x00 패딩).',
      '비규격 프레임 방어 규칙: 수신 길이(len)가 60B 미만이거나 1518B를 초과하면 무시합니다. EtherType이 0x88E1이 아닌 프레임(예: 0x0800 IPv4, 0x86DD IPv6)이나 MMV != 0x01 프레임도 MME 파서가 폐기(Drop)해야 하며, 절대 잘못된 응답을 송신하지 마세요.',
      '유니캐스트 응답 조립 규칙: 유효한 MME .REQ 프레임((mmtype & 0x0003) == 0x0000)을 수신하면, 응답 프레임의 Dst MAC에 수신 프레임의 Src MAC(SECC MAC)을 복사하고, Src MAC에는 EVCC 자신의 MAC을 넣으며, MMTYPE은 .CNF((mmtype & 0xFFFC) | 0x0001)로 바꿔 60B 이상 L2 프레임으로 송신합니다.',
    ],
    mermaidDiagrams: [
      {
        label: 'Ethernet II (BE) + HomePlug MME (LE) 혼합 엔디안 파싱 & 응답 흐름',
        code: `flowchart LR
  RX["PLC0 RX 프레임 (60..1518B)"] --> CHK1{"len 60..1518 & EtherType == 0x88E1 (BE)?"}
  CHK1 -->|"No"| DROP["무시 (Drop)"]
  CHK1 -->|"Yes"| CHK2{"MMV == 0x01 & (MMTYPE LE & 0x3) == .REQ?"}
  CHK2 -->|"No"| DROP
  CHK2 -->|"Yes"| RSP["Dst=RxSrc · Src=EVCC_MAC · MMTYPE=.CNF (LE) 조립 송신"]`,
      },
    ],
    codeExamples: [
      {
        label: 'Ethernet II (0x88E1 BE) + HomePlug MME (MMTYPE LE) 파싱 및 유니캐스트 .CNF 응답 예제',
        code: `#include <stdint.h>

static inline uint16_t read_u16_be(const uint8_t *p) {
  return ((uint16_t)p[0] << 8) | (uint16_t)p[1];
}
static inline uint16_t read_u16_le(const uint8_t *p) {
  return (uint16_t)p[0] | ((uint16_t)p[1] << 8);
}
static inline void write_u16_be(uint8_t *p, uint16_t v) {
  p[0] = (uint8_t)(v >> 8);
  p[1] = (uint8_t)(v & 0xFFu);
}
static inline void write_u16_le(uint8_t *p, uint16_t v) {
  p[0] = (uint8_t)(v & 0xFFu);
  p[1] = (uint8_t)(v >> 8);
}`,
      },
    ],
  },
  {
    id: 'plc-slac-protocol',
    tabId: 'iec',
    title: 'ISO 15118-3 SLAC Initiator 프로토콜 & 크로스톡 방어',
    unlocked: false,
    unlockedFromStage: '6-3',
    unlockMilestone: 'Stage 6-3 진입 시 해금',
    summary:
      'EVCC가 전력선 물리 채널에서 이웃 충전기의 크로스톡을 배제하고 물리적으로 연결된 단일 SECC와 페어링(NID/NMK 획득 → PLC0->SR.LINK_UP)하기 위한 ISO 15118-3 SLAC 핸드셰이크 규격입니다.',
    keywords: [
      'slac',
      'iso 15118-3',
      'cm_slac_parm',
      'cm_start_atten_char',
      'cm_mnbc_sound',
      'cm_atten_char',
      'cm_slac_match',
      'runid',
      'c_ev_match_mnbc',
      'crosstalk',
      'link_up',
      '6-3',
      'ch6-cert',
    ],
    paragraphs: [
      '왜 SLAC(Signal Level Attenuation Characterization)가 필요한가? 전력선 통신(PLC) 신호는 인접한 충전기 케이블이나 공용 배선을 타고 옆 충전기(크로스톡)까지 누설될 수 있습니다. EVCC는 브로드캐스트 사운딩 펄스(CM_MNBC_SOUND.IND × 10)의 신호 감쇠량(dB)을 비교해 가장 감쇠가 적은(물리적으로 직결된) SECC만 선택하고 RunID로 세션을 격리해야 합니다.',
      'SLAC MMTYPE 상수표 (Little-Endian, 1차 출처: ISO 15118-3 Annex A, EVerest/libslac, open-plc-utils): CM_SLAC_PARM.REQ = 0x6064 | CM_SLAC_PARM.CNF = 0x6065 | CM_START_ATTEN_CHAR.IND = 0x606A | CM_ATTEN_CHAR.IND = 0x606E | CM_ATTEN_CHAR.RSP = 0x606F | CM_MNBC_SOUND.IND = 0x6076 | CM_SLAC_MATCH.REQ = 0x607C | CM_SLAC_MATCH.CNF = 0x607D.',
      '카운터 및 타이머 상수 (1차 출처: ISO 15118-3 Table A.1): C_EV_match_MNBC = 10회(사운딩 프레임 송신 횟수) | TP_EV_batch_msg_interval = 20..50 ms | TT_EV_atten_results = 1200 ms | TT_match_response = 200 ms(응답 대기 타임아웃 후 재시도) | TT_match_sequence = 400 ms.',
      'MME 페이로드 오프셋(Byte[19] = payload[0] 기준): CM_SLAC_PARM.REQ: payload[0]=AppType(0), payload[1]=SecType(0), payload[2..9]=RunID(8B). CM_SLAC_PARM.CNF: payload[0..5]=M-SOUND Target(FF:FF:FF:FF:FF:FF), payload[6]=NUM_SOUNDS(10), payload[7]=TIME_OUT(100ms 단위), payload[9..14]=EVCC MAC, payload[17..24]=RunID(8B).',
      'CM_START_ATTEN_CHAR.IND: payload[0..1]=0, payload[2]=10, payload[3]=12, payload[4]=0x01, payload[5..10]=EVCC MAC, payload[11..18]=RunID(8B). CM_MNBC_SOUND.IND(10회): payload[19]=CNT(9..0), payload[20..27]=RunID(8B), payload[28..35]=RND(8B).',
      'CM_ATTEN_CHAR.IND: payload[2..7]=EVCC MAC, payload[8..15]=RunID(8B), payload[50]=NUM_SOUNDS, payload[51]=NumGroups(58), payload[52..109]=AAG[dB](낮을수록 강한 신호). CM_ATTEN_CHAR.RSP: payload[2..7]=EVCC MAC, payload[8..15]=RunID(8B), payload[50]=0x00(OK).',
      'CM_SLAC_MATCH.REQ / .CNF: payload[2..3]=MVFLength(0x003E LE / 0x0056 LE), payload[21..26]=PEV_MAC, payload[44..49]=선택된 SECC_MAC, payload[50..57]=RunID(8B). .CNF 수신 시 payload[66..72]=NID(7B), payload[74..89]=NMK(16B)를 PLC0->NID/NMK에 기록하고 SECC가 PLC0->SR.LINK_UP을 1로 전환합니다.',
      '크로스톡 방어 및 플러그 분리 복구: (1) 현재 세션의 RunID(8B)와 일치하지 않는 .CNF/.IND는 즉시 폐기하세요. (2) 동일 RunID의 CM_ATTEN_CHAR.IND가 여러 충전기에서 도착하면 AAG 감쇠(dB)가 가장 낮은 SECC MAC을 선택해 CM_SLAC_MATCH.REQ를 전송하세요. (3) 도중 CP State A(+12V, 플러그 분리) 감지 시 LINK_UP이 해제되므로, 재연결(State B + CP 5%) 시 반드시 새로운 RunID로 SLAC을 처음부터 다시 시작해야 합니다.',
    ],
    mermaidDiagrams: [
      {
        label: 'ISO 15118-3 SLAC Initiator 시퀀스 (크로스톡 배제 & LINK_UP)',
        code: `sequenceDiagram
  participant EVCC as EVCC (PLC0)
  participant SECC as Primary SECC (12 dB)
  participant XTALK as Neighbor SECC (48 dB)
  EVCC->>SECC: CM_SLAC_PARM.REQ (0x6064, RunID)
  SECC-->>EVCC: CM_SLAC_PARM.CNF (0x6065, RunID, NUM_SOUNDS=10)
  XTALK-->>EVCC: CM_SLAC_PARM.CNF (타 RunID -> 폐기)
  EVCC->>SECC: CM_START_ATTEN_CHAR.IND (0x606A)
  EVCC->>SECC: 10x CM_MNBC_SOUND.IND (0x6076, C_EV_match_MNBC=10)
  XTALK-->>EVCC: CM_ATTEN_CHAR.IND (0x606E, 48 dB -> 후순위)
  SECC-->>EVCC: CM_ATTEN_CHAR.IND (0x606E, 12 dB -> 최저 감쇠 선택)
  EVCC->>SECC: CM_ATTEN_CHAR.RSP (0x606F)
  EVCC->>SECC: CM_SLAC_MATCH.REQ (0x607C, Primary MAC, RunID)
  SECC-->>EVCC: CM_SLAC_MATCH.CNF (0x607D, NID/NMK -> PLC0->SR.LINK_UP=1)`,
      },
    ],
    codeExamples: [
      {
        label: 'SLAC RunID 비교 및 최소 감쇠(dB) SECC 선택 패턴',
        code: `#define SLAC_MM_PARM_REQ        0x6064u
#define SLAC_MM_PARM_CNF        0x6065u
#define SLAC_MM_START_ATTEN_IND 0x606Au
#define SLAC_MM_ATTEN_IND       0x606Eu
#define SLAC_MM_ATTEN_RSP       0x606Fu
#define SLAC_MM_MNBC_SOUND_IND  0x6076u
#define SLAC_MM_MATCH_REQ       0x607Cu
#define SLAC_MM_MATCH_CNF       0x607Du
#define C_EV_MATCH_MNBC         10u

static int run_id_eq(const uint8_t *a, const uint8_t *b) {
  for (uint32_t i = 0; i < 8u; i++) {
    if (a[i] != b[i]) return 0;
  }
  return 1;
}`,
      },
    ],
  },
  {
    id: 'plc-sdp-ipv6-udp',
    tabId: 'iec',
    title: 'IPv6 Link-Local · ICMPv6 NDP · UDP 15118 SDP & V2GTP',
    unlocked: false,
    unlockedFromStage: '7-1',
    unlockMilestone: 'Stage 7-1 진입 시 해금',
    summary:
      'SLAC LINK_UP 이후 EVCC가 SECC의 TCP/TLS 포트와 IPv6 주소를 탐색하기 위해 사용하는 IPv6 Link-Local(fe80::/64), ICMPv6 NDP, 멀티캐스트(ff02::1) UDP 15118 SDP 및 V2GTP(0x9000→0x9001) 8B 프레이밍 규격입니다.',
    keywords: [
      'sdp',
      'v2gtp',
      'ipv6',
      'fe80',
      'ff02::1',
      '0x86dd',
      '15118',
      '0x9000',
      '0x9001',
      'udp',
      'checksum',
      'ndp',
      'icmpv6',
      '7-1',
    ],
    paragraphs: [
      '왜 SDP(SECC Discovery Protocol)가 필요한가? SLAC으로 L2 전력선 링크(LINK_UP)를 맺더라도 EVCC는 아직 충전기(SECC)의 L3 IPv6 주소와 L4 TCP 포트를 모릅니다. EVCC는 IPv6 All-Nodes 멀티캐스트(ff02::1, MAC 33:33:00:00:00:01)의 UDP 포트 15118로 SDP Request(V2GTP 0x9000)를 브로드캐스트해 SECC의 유니캐스트 IPv6 주소(16B)와 TCP 포트(2B)를 받아옵니다.',
      'Ethernet II & IPv6(40B, Big-Endian, 1차 출처: RFC 8200 / RFC 2464): Ethernet II EtherType = 0x86DD (Byte[12..13]). IPv6 헤더: Byte[0..3]=0x60000000(Version=6), Byte[4..5]=PayloadLength(UDP 또는 ICMPv6 전체 길이), Byte[6]=NextHeader(UDP=17, ICMPv6=58), Byte[7]=HopLimit(64 또는 255), Byte[8..23]=Src IPv6(fe80::/64 EUI-64), Byte[24..39]=Dst IPv6(ff02::1).',
      'UDP 헤더(8B, Big-Endian, 1차 출처: RFC 768 / RFC 8200 §8.1): Byte[0..1]=SrcPort(예: 49152), Byte[2..3]=DstPort(15118 = 0x3B0E), Byte[4..5]=UDP Length(8 + V2GTP 전체 길이), Byte[6..7]=Checksum. IPv6에서는 UDP 체크섬이 필수(0x0000 불가, 계산 결과가 0이면 0xFFFF 기록)이며, 40B IPv6 가상 헤더(SrcIP 16B + DstIP 16B + UpperLen 4B BE + Zero 3B + NextHeader 1B=17) + UDP 헤더 + 페이로드의 16-bit 1의 보수 합을 반전(~sum)해 계산합니다.',
      'V2GTP 8바이트 헤더(Big-Endian, 1차 출처: ISO 15118-2 §7.6 / EVerest libcbv2g): Byte[0]=ProtocolVersion(0x01) | Byte[1]=InverseProtocolVersion(0xFE, 반드시 ~Byte[0]) | Byte[2..3]=PayloadType(0x9000=SDP Req, 0x9001=SDP Res, 0x8001=EXI V2G) | Byte[4..7]=PayloadLength(4B BE). 수신 시 Byte[0]==0x01 및 Byte[1]==0xFE(역버전 일치)를 반드시 검증해야 하며, 불일치 패킷은 폐기합니다.',
      'SDP Request(2B) & SDP Response(20B): SDP Request(0x9000, Length=2): payload[0]=Security(0x10 = No TLS/EIM), payload[1]=Transport(0x00 = TCP). SDP Response(0x9001, Length=20): payload[0..15]=SECC IPv6(16B), payload[16..17]=SECC TCP Port(2B BE), payload[18]=Security(0x10), payload[19]=Transport(0x00).',
      '발견 결과 저장 위치: 유효한 0x9001 응답에서 추출한 SECC IPv6(16B)는 4바이트 Big-Endian 워드 4개로 묶어 PLC0->TCP_PEER_IP[0..3]에 기록하고, SECC TCP 포트(2B)는 PLC0->TCP_PEER_PORT에 기록하세요. 예: fe80::... -> TCP_PEER_IP[0] = ((uint32_t)ip[0]<<24)|((uint32_t)ip[1]<<16)|((uint32_t)ip[2]<<8)|ip[3].',
      'ICMPv6 NDP(NextHeader=58, RFC 4861) & 미응답 재시도: Neighbor Solicitation(Type=135) 송신 시 SECC가 Neighbor Advertisement(Type=136)로 MAC을 응답합니다. 또한 SDP Response가 유실되거나 역버전 오류 패킷만 수신된 경우, 250 ms(2,500,000 cycles) 타임아웃 후 SDP Request를 재전송해 복구해야 합니다.',
    ],
    mermaidDiagrams: [
      {
        label: 'IPv6/UDP(15118) V2GTP SDP 탐색 및 재시도 흐름',
        code: `sequenceDiagram
  participant EVCC as EVCC (fe80::...01)
  participant SECC as SECC (fe80::005e:ccff:fe00:0001)
  EVCC->>SECC: UDP 15118 -> ff02::1 | V2GTP(0x01,0xFE,0x9000) [0x10,0x00]
  Note over SECC: IPv6/UDP 체크섬 & 0x01/0xFE 검증
  SECC-->>EVCC: UDP 15118 | V2GTP(0x01,0xFE,0x9001) [SECC IPv6 16B + Port 2B]
  Note over EVCC: 역버전 불일치(0xFE != ~ver) 시 폐기 & 타임아웃 재전송
  Note over EVCC: PLC0->TCP_PEER_IP[0..3], TCP_PEER_PORT 저장`,
      },
    ],
    codeExamples: [
      {
        label: 'IPv6 UDP 가상 헤더 체크섬 & V2GTP 역버전 검사',
        code: `uint16_t ipv6_udp_checksum(const uint8_t *src_ip, const uint8_t *dst_ip,
                           const uint8_t *udp, uint16_t udp_len) {
  uint32_t sum = 0;
  for (uint16_t i = 0; i < 16u; i += 2u) {
    sum += ((uint32_t)src_ip[i] << 8) | src_ip[i + 1u];
    sum += ((uint32_t)dst_ip[i] << 8) | dst_ip[i + 1u];
  }
  sum += udp_len;
  sum += 17u; /* Next Header = UDP */
  for (uint16_t i = 0; i + 1u < udp_len; i += 2u) {
    sum += ((uint32_t)udp[i] << 8) | udp[i + 1u];
  }
  if (udp_len & 1u) sum += (uint32_t)udp[udp_len - 1u] << 8;
  while (sum >> 16) sum = (sum & 0xFFFFu) + (sum >> 16);
  uint16_t res = (uint16_t)(~sum & 0xFFFFu);
  return (res == 0u) ? 0xFFFFu : res;
}`,
      },
    ],
  },
  {
    id: 'plc-tcp-v2gtp',
    tabId: 'mcu',
    title: 'PLC0 TCP 소켓 & V2GTP (0x8001) 규격',
    unlocked: false,
    unlockedFromStage: '7-2',
    unlockMilestone: 'Stage 7-2 진입 시 해금',
    summary:
      'PLC0 경량 단일 TCP 소켓 레지스터(TCP_CMD, TCP_PEER_IP/PORT, TCP_TX/RX_FIFO)와 8바이트 Big-Endian V2GTP(0x8001) 프레이밍 및 V2G_EVCC_Msg_Timeout(2000 ms) 규격입니다.',
    keywords: ['plc0', 'tcp', 'tcp_cmd', 'tcp_tx_fifo', 'tcp_rx_fifo', 'v2gtp', '0x8001', 'timeout', '7-2'],
    paragraphs: [
      '왜 경량 TCP 소켓 오프로드인가? SDP(7-1)로 SECC의 IPv6 주소와 TCP 포트를 찾았다면 이제 신뢰성 있는 TCP 스트림 위에서 ISO 15118-2 세션을 협상해야 합니다. 슬라이딩 윈도우·재전송·혼잡 제어는 PLC0 가상 하드웨어가 처리하며, 펌웨어는 TCP_PEER_IP/PORT 설정 후 TCP_CMD = CONNECT(1) → SEND(2) → CLOSE(3)으로 제어합니다.',
      'V2GTP (Vehicle to Grid Transfer Protocol, 8B Big-Endian): TCP 스트림에서 각 EXI 메시지의 경계를 구분하기 위해 8바이트 헤더를 붙입니다. Byte[0]=0x01, Byte[1]=0xFE, Byte[2..3]=0x8001 (ISO 15118-2 EXI), Byte[4..7]=PayloadLength(Big-Endian).',
      'V2G_EVCC_Msg_Timeout (2000 ms): ISO 15118-2 규격상 EVCC는 요청 송신 후 2000 ms(SYS->CYCLE_LO 기준 20,000,000 cycles) 이내에 응답을 받지 못하면 무한 대기하지 않고 즉시 PLC0->TCP_CMD = PLC0_TCP_CMD_CLOSE(3)으로 소켓을 닫고 안전 종료해야 합니다.',
    ],
    registers: [
      {
        name: 'PLC0->TCP_CMD',
        baseAddress: '0x4000_9000',
        offset: '+0x40',
        address: '0x4000_9040',
        resetValue: '0x0000_0000',
        access: 'RW',
        summary: '경량 TCP 소켓 제어 명령 (1=CONNECT, 2=SEND, 3=CLOSE)',
        bitfields: [
          {
            bits: '31:0',
            name: 'CMD',
            access: 'RW',
            resetValue: '0x0',
            description: '1: 연결 요청, 2: TX FIFO 페이로드 송신, 3: 소켓 닫기',
          },
        ],
      },
      {
        name: 'PLC0->TCP_TX_LEN / TCP_TX_FIFO',
        baseAddress: '0x4000_9000',
        offset: '+0x58 / +0x5C',
        address: '0x4000_9058',
        resetValue: '0x0000_0000',
        access: 'RW',
        summary: 'TCP 송신 길이(1..1460B) 설정 및 32-bit LE 워드 단위 페이로드 적재 후 TCP_CMD=2로 전송',
        bitfields: [
          {
            bits: '31:0',
            name: 'LEN / DATA',
            access: 'RW',
            resetValue: '0x0',
            description: 'TCP_TX_LEN에 바이트 길이를 쓴 뒤 TCP_TX_FIFO에 32-bit LE 워드를 순서대로 기록',
          },
        ],
      },
      {
        name: 'PLC0->TCP_RX_LEN / TCP_RX_FIFO',
        baseAddress: '0x4000_9000',
        offset: '+0x60 / +0x64',
        address: '0x4000_9060',
        resetValue: '0x0000_0000',
        access: 'R',
        summary: '수신 대기 TCP 페이로드 길이(B) 조회 및 32-bit LE 워드 단위 읽기 (SR.TCP_RXNE=1일 때 유효)',
        bitfields: [
          {
            bits: '31:0',
            name: 'LEN / DATA',
            access: 'R',
            resetValue: '0x0',
            description: 'TCP_RX_LEN으로 길이를 읽은 뒤 TCP_RX_FIFO에서 32-bit LE 워드를 순차 읽기',
          },
        ],
      },
    ],
    mermaidDiagrams: [
      {
        label: 'PLC0 TCP 소켓 연결 · V2GTP 송수신 · 타임아웃 종료 흐름',
        code: `sequenceDiagram
  participant EVCC as EVCC (v2g.c)
  participant PLC0 as PLC0 TCP Socket
  participant SECC as SECC (Port 15119)
  EVCC->>PLC0: TCP_CMD = CONNECT (1)
  PLC0-->>EVCC: SR.TCP_CONN = 1
  EVCC->>PLC0: TCP_TX_LEN + TCP_TX_FIFO + TCP_CMD = SEND (2)
  PLC0->>SECC: V2GTP(0x01,0xFE,0x8001,Len) + EXI
  alt 2000 ms 이내 응답
    SECC-->>PLC0: V2GTP(0x8001) + EXI Res
    PLC0-->>EVCC: SR.TCP_RXNE = 1
  else V2G_EVCC_Msg_Timeout (>2000 ms) or FAILED
    EVCC->>PLC0: TCP_CMD = CLOSE (3)
  end`,
      },
    ],
    codeExamples: [
      {
        label: 'PLC0 TCP 송수신 헬퍼 (32-bit LE 워드 패킹)',
        code: `void plc_tcp_send(const uint8_t *buf, uint32_t len) {
  PLC0->TCP_TX_LEN = len;
  for (uint32_t i = 0; i < len; i += 4u) {
    uint32_t w = (uint32_t)buf[i]
      | ((i + 1u < len ? (uint32_t)buf[i + 1u] : 0u) << 8)
      | ((i + 2u < len ? (uint32_t)buf[i + 2u] : 0u) << 16)
      | ((i + 3u < len ? (uint32_t)buf[i + 3u] : 0u) << 24);
    PLC0->TCP_TX_FIFO = w;
  }
  PLC0->TCP_CMD = PLC0_TCP_CMD_SEND;
}`,
      },
    ],
  },
  {
    id: 'v2g-iso15118-eim',
    tabId: 'iec',
    title: 'ISO 15118-2 EIM 세션 & <v2g_exi.h> API',
    unlocked: false,
    unlockedFromStage: '7-2',
    unlockMilestone: 'Stage 7-2 진입 시 해금',
    summary:
      'ISO 15118-2 EIM(External Identification Means) 6단계 핸드셰이크(SupportedAppProtocol → ChargeParameterDiscovery)와 읽기 전용 <v2g_exi.h> EXI 코덱 사용법입니다.',
    keywords: ['iso 15118-2', 'v2g', 'exi', 'v2g_exi.h', 'eim', 'supportedappprotocol', 'sessionsetup', 'chargeparameterdiscovery', '7-2'],
    paragraphs: [
      '왜 <v2g_exi.h>는 읽기 전용 시스템 헤더인가? 실무 ISO 15118-2 펌웨어에서도 W3C EXI(Efficient XML Interchange) 비트 테이블은 XSD 스키마로부터 코드 생성기(예: libcbv2g)로 자동 생성합니다. 반면 V2GTP(8B) 프레이밍과 6단계 세션 상태 머신·타임아웃 방어는 플레이어가 직접 v2g.h/.c에 구현합니다.',
      '6단계 EIM 시퀀스: (1) SupportedAppProtocolReq/Res (schema_id=1, version=2.0) → (2) SessionSetupReq/Res (SECC로부터 8바이트 SessionID 수신·보관) → (3) ServiceDiscoveryReq/Res (EIM 지원 확인) → (4) PaymentServiceSelectionReq/Res (V2G_PAYMENT_EIM, service_id=1 선택) → (5) AuthorizationReq/Res (인증 완료 확인) → (6) ChargeParameterDiscoveryReq/Res (EV/EVSE 전압·전류 한계 교환).',
      '오류 방어: 각 응답에서 response_code가 정상(SupportedAppProtocol은 0 또는 1, 나머지는 V2G_RC_OK/OK_NEW_SESSION_ESTABLISHED/OK_OLD_SESSION_JOINED <= 2)이 아니면 즉시 세션을 중단하고 PLC0->TCP_CMD = PLC0_TCP_CMD_CLOSE로 소켓을 닫아야 합니다.',
    ],
    mermaidDiagrams: [
      {
        label: 'ISO 15118-2 EIM 셋업 및 충전 파라미터 협상 상태 머신',
        code: `stateDiagram-v2
  [*] --> TCP_CONNECT : SDP 완료
  TCP_CONNECT --> APP_PROTOCOL : TCP_CONN=1
  APP_PROTOCOL --> SESSION_SETUP : SupportedAppProtocolRes(OK)
  SESSION_SETUP --> SERVICE_DISC : SessionSetupRes(SessionID[8])
  SERVICE_DISC --> PAYMENT_SEL : ServiceDiscoveryRes(EIM)
  PAYMENT_SEL --> AUTHORIZATION : PaymentServiceSelectionRes(OK)
  AUTHORIZATION --> CHARGE_PARAMS : AuthorizationRes(OK)
  CHARGE_PARAMS --> READY : ChargeParameterDiscoveryRes(OK)
  APP_PROTOCOL --> CLOSED : FAILED or Timeout(>2000ms)
  AUTHORIZATION --> CLOSED : FAILED or Timeout(>2000ms)`,
      },
    ],
    codeExamples: [
      {
        label: '<v2g_exi.h> + V2GTP(0x8001) 송신 예시',
        code: `#include <v2g_exi.h>

uint8_t frame[128];
v2g_supported_app_protocol_req_t req = {1u, 2u, 0u, 1u, 1u};
int exi_len = v2g_exi_encode_supported_app_protocol_req(&req, &frame[8], sizeof(frame) - 8u);
frame[0] = 0x01u; frame[1] = 0xFEu;
frame[2] = 0x80u; frame[3] = 0x01u;
frame[4] = 0u; frame[5] = 0u;
frame[6] = (uint8_t)((exi_len >> 8) & 0xFFu);
frame[7] = (uint8_t)(exi_len & 0xFFu);
plc_tcp_send(frame, (uint32_t)(8 + exi_len));`,
      },
      {
        label: '<v2g_exi.h> 전체 열거형 · 구조체 · 인코더/디코더 시그니처',
        code: `// 메시지 타입 & 응답 코드
// v2g_msg_type_t: V2G_MSG_SUPPORTED_APP_PROTOCOL_REQ/RES (0x01/0x02),
//   V2G_MSG_SESSION_SETUP_REQ/RES (0x10/0x11), V2G_MSG_SERVICE_DISCOVERY_REQ/RES (0x20/0x21),
//   V2G_MSG_PAYMENT_SERVICE_SEL_REQ/RES (0x30/0x31), V2G_MSG_AUTHORIZATION_REQ/RES (0x40/0x41),
//   V2G_MSG_CHARGE_PARAM_DISCOVERY_REQ/RES (0x50/0x51)
// v2g_sap_response_code_t: V2G_SAP_RC_OK_NEGOTIATED(0), V2G_SAP_RC_OK_MINOR_DEVIATION(1), V2G_SAP_RC_FAILED_NO_NEG(2)
// v2g_response_code_t: V2G_RC_OK(0), V2G_RC_OK_NEW_SESSION_ESTABLISHED(1), V2G_RC_OK_OLD_SESSION_JOINED(2), V2G_RC_FAILED(10)..
// v2g_payment_option_t: V2G_PAYMENT_EIM(0), V2G_PAYMENT_PNC(1)
// v2g_energy_transfer_mode_t: V2G_ETM_AC_SINGLE_PHASE(0), V2G_ETM_AC_THREE_PHASE(1), V2G_ETM_DC_CORE(2), V2G_ETM_DC_EXTENDED(3)
// v2g_evse_processing_t: V2G_PROC_FINISHED(0), V2G_PROC_ONGOING(1)

typedef struct { uint8_t protocol_count, version_major, version_minor, priority; uint32_t schema_id; } v2g_supported_app_protocol_req_t;
typedef struct { uint8_t response_code, schema_id; } v2g_supported_app_protocol_res_t;
typedef struct { uint8_t evcc_id[6]; } v2g_session_setup_req_t;
typedef struct { uint8_t session_id[8], response_code, evse_id_len; char evse_id[16]; } v2g_session_setup_res_t;
typedef struct { uint8_t session_id[8], service_scope_present, service_category; } v2g_service_discovery_req_t;
typedef struct { uint8_t session_id[8], response_code, payment_option_eim, payment_option_pnc; uint16_t charge_service_id; uint8_t free_service, supported_energy_transfer_mask; } v2g_service_discovery_res_t;
typedef struct { uint8_t session_id[8], selected_payment_option; uint16_t selected_service_id; } v2g_payment_service_selection_req_t;
typedef struct { uint8_t session_id[8], response_code; } v2g_payment_service_selection_res_t;
typedef struct { uint8_t session_id[8], gen_challenge_present; } v2g_authorization_req_t;
typedef struct { uint8_t session_id[8], response_code, evse_processing; } v2g_authorization_res_t;
typedef struct { uint8_t session_id[8], requested_energy_transfer_mode; uint16_t ev_max_voltage_v, ev_max_current_a, ev_max_power_kw; } v2g_charge_parameter_discovery_req_t;
typedef struct { uint8_t session_id[8], response_code, evse_processing; uint16_t evse_max_voltage_v, evse_max_current_a, evse_max_power_kw, evse_min_voltage_v, evse_min_current_a; } v2g_charge_parameter_discovery_res_t;

int v2g_exi_decode_msg_type(const uint8_t *buf, uint32_t len, uint8_t *out_type);
int v2g_exi_encode_supported_app_protocol_req(const v2g_supported_app_protocol_req_t *msg, uint8_t *out, uint32_t max_len);
int v2g_exi_decode_supported_app_protocol_res(const uint8_t *buf, uint32_t len, v2g_supported_app_protocol_res_t *out);
int v2g_exi_encode_session_setup_req(const v2g_session_setup_req_t *msg, uint8_t *out, uint32_t max_len);
int v2g_exi_decode_session_setup_res(const uint8_t *buf, uint32_t len, v2g_session_setup_res_t *out);
int v2g_exi_encode_service_discovery_req(const v2g_service_discovery_req_t *msg, uint8_t *out, uint32_t max_len);
int v2g_exi_decode_service_discovery_res(const uint8_t *buf, uint32_t len, v2g_service_discovery_res_t *out);
int v2g_exi_encode_payment_service_selection_req(const v2g_payment_service_selection_req_t *msg, uint8_t *out, uint32_t max_len);
int v2g_exi_decode_payment_service_selection_res(const uint8_t *buf, uint32_t len, v2g_payment_service_selection_res_t *out);
int v2g_exi_encode_authorization_req(const v2g_authorization_req_t *msg, uint8_t *out, uint32_t max_len);
int v2g_exi_decode_authorization_res(const uint8_t *buf, uint32_t len, v2g_authorization_res_t *out);
int v2g_exi_encode_charge_parameter_discovery_req(const v2g_charge_parameter_discovery_req_t *msg, uint8_t *out, uint32_t max_len);
int v2g_exi_decode_charge_parameter_discovery_res(const uint8_t *buf, uint32_t len, v2g_charge_parameter_discovery_res_t *out);`,
      },
    ],
  },
  {
    id: 'dc-cablecheck-500v',
    tabId: 'iec',
    title: 'DC 500V CableCheck & 절연/릴레이 인터락 (ISO 15118-2)',
    unlocked: false,
    unlockedFromStage: '8-1',
    unlockMilestone: 'Stage 8-1 진입 시 해금',
    summary:
      'ChargeParameterDiscovery 이후 DC 500V 절연 시험(CableCheck)을 수행하기 위한 인렛 잠금·BMS 릴레이 OPEN 인터락, Ongoing → Finished 폴링, 절연 파괴(FAILED) 차단 규격 및 <v2g_exi.h> DC API입니다.',
    keywords: ['cablecheck', '500v', 'insulation', 'isolation', 'dcrelaystate', 'inlet_lock_fb', 's2', 'v2g_exi.h', '8-1'],
    paragraphs: [
      '왜 CableCheck 전에 인렛 잠금과 BMS 릴레이 OPEN을 확인하는가? SECC가 케이블 절연 시험을 위해 DC 버스에 500V 고전압을 인가할 때 커넥터가 빠지면 아크 사고가 발생하며, 차량 배터리 측 DC 릴레이가 닫혀(CLOSED/WELDED) 있으면 500V 시험 전압이 배터리 팩에 직접 충돌해 위험합니다.',
      '진입 인터락 순서: (1) V2G EIM 6단계(ChargeParameterDiscovery) 완료, (2) INLET_LOCK_CMD(Pin 3) = 1 인가 후 INLET_LOCK_FB(Pin 8) == 1 확인, (3) CAN-FD 0x120 BMS_Status의 DcRelayState == 0(OPEN) 및 BmsFault == 0 확인, (4) 위 조건 충족 시에만 S2_SWITCH(Pin 0) = ON(State C)으로 전환하고 CableCheckReq를 전송합니다.',
      '응답 처리 & 타임아웃: SECC는 500V를 인가하며 첫 응답에서 evse_processing == V2G_PROC_ONGOING(1)을 반환하고, 절연 건전성 확인 후 V2G_PROC_FINISHED(0) + evse_isolation_status == V2G_ISOLATION_VALID(1)를 반환합니다(V2G_EVCC_CableCheck_Timeout = 40 s). 만약 DcRelayState != OPEN이거나 response_code >= V2G_RC_FAILED(또는 evse_isolation_status == V2G_ISOLATION_FAULT)가 수신되면 즉시 S2_SWITCH = OFF, FAULT_LED = ON, TCP_CMD = CLOSE로 차단해야 합니다.',
    ],
    mermaidDiagrams: [
      {
        label: '8-1 인렛 잠금 · BMS 릴레이 OPEN 인터락 · 500V CableCheck 전이도',
        code: `flowchart TD
    CPD["ChargeParameterDiscovery 완료"] --> LOCK["INLET_LOCK_CMD=1 후 INLET_LOCK_FB==1 대기"]
    LOCK --> RELAY{"BMS DcRelayState == OPEN?"}
    RELAY -- "NO (CLOSED/WELDED)" --> ABORT["S2=OFF · FAULT_LED=ON · TCP CLOSE"]
    RELAY -- "YES (OPEN)" --> S2["S2_SWITCH = ON (State C)"]
    S2 --> CC["CableCheckReq 송신"]
    CC --> RES{"CableCheckRes"}
    RES -- "FAILED / ISOLATION_FAULT" --> ABORT
    RES -- "OK + ONGOING" --> CC
    RES -- "OK + FINISHED + VALID" --> DONE["CableCheck 완료 (500V 통과)"]`,
      },
    ],
    codeExamples: [
      {
        label: '<v2g_exi.h> DC 전력 단계 코덱 API (CableCheck ~ SessionStop)',
        code: `#include <v2g_exi.h>

typedef enum {
  V2G_MSG_CABLE_CHECK_REQ       = 0x60U, V2G_MSG_CABLE_CHECK_RES       = 0x61U,
  V2G_MSG_PRE_CHARGE_REQ        = 0x70U, V2G_MSG_PRE_CHARGE_RES        = 0x71U,
  V2G_MSG_POWER_DELIVERY_REQ    = 0x80U, V2G_MSG_POWER_DELIVERY_RES    = 0x81U,
  V2G_MSG_CURRENT_DEMAND_REQ    = 0x90U, V2G_MSG_CURRENT_DEMAND_RES    = 0x91U,
  V2G_MSG_WELDING_DETECTION_REQ = 0xA0U, V2G_MSG_WELDING_DETECTION_RES = 0xA1U,
  V2G_MSG_SESSION_STOP_REQ      = 0xB0U, V2G_MSG_SESSION_STOP_RES      = 0xB1U
} v2g_dc_msg_type_t;

typedef enum {
  V2G_CHARGE_PROGRESS_START = 0U, V2G_CHARGE_PROGRESS_STOP = 1U, V2G_CHARGE_PROGRESS_RENEGOTIATE = 2U
} v2g_charge_progress_t;

typedef enum {
  V2G_ISOLATION_INVALID = 0U, V2G_ISOLATION_VALID = 1U, V2G_ISOLATION_WARNING = 2U, V2G_ISOLATION_FAULT = 3U
} v2g_isolation_level_t;

typedef struct { uint8_t session_id[8]; uint8_t dc_ev_ready; uint8_t dc_ev_error_code; uint8_t ev_soc; } v2g_cable_check_req_t;
typedef struct { uint8_t session_id[8]; uint8_t response_code; uint8_t evse_processing; uint8_t evse_isolation_status; uint8_t evse_status_code; } v2g_cable_check_res_t;
typedef struct { uint8_t session_id[8]; uint8_t dc_ev_ready; uint8_t dc_ev_error_code; uint8_t ev_soc; uint16_t ev_target_voltage_v; uint16_t ev_target_current_a; } v2g_pre_charge_req_t;
typedef struct { uint8_t session_id[8]; uint8_t response_code; uint8_t evse_isolation_status; uint8_t evse_status_code; uint16_t evse_present_voltage_v; } v2g_pre_charge_res_t;
typedef struct { uint8_t session_id[8]; uint8_t charge_progress; uint8_t dc_ev_ready; uint8_t dc_ev_error_code; uint8_t ev_soc; } v2g_power_delivery_req_t;
typedef struct { uint8_t session_id[8]; uint8_t response_code; uint8_t evse_isolation_status; uint8_t evse_status_code; } v2g_power_delivery_res_t;
typedef struct { uint8_t session_id[8]; uint8_t dc_ev_ready; uint8_t dc_ev_error_code; uint8_t ev_soc; uint16_t ev_target_voltage_v; uint16_t ev_target_current_a; uint16_t ev_max_voltage_limit_v; uint16_t ev_max_current_limit_a; uint8_t charging_complete; } v2g_current_demand_req_t;
typedef struct { uint8_t session_id[8]; uint8_t response_code; uint8_t evse_isolation_status; uint8_t evse_status_code; uint16_t evse_present_voltage_v; uint16_t evse_present_current_a; uint8_t evse_current_limit_achieved; uint8_t evse_voltage_limit_achieved; uint8_t evse_power_limit_achieved; } v2g_current_demand_res_t;
typedef struct { uint8_t session_id[8]; uint8_t dc_ev_ready; uint8_t dc_ev_error_code; uint8_t ev_soc; } v2g_welding_detection_req_t;
typedef struct { uint8_t session_id[8]; uint8_t response_code; uint8_t evse_isolation_status; uint8_t evse_status_code; uint16_t evse_present_voltage_v; } v2g_welding_detection_res_t;
typedef struct { uint8_t session_id[8]; uint8_t charging_session; } v2g_session_stop_req_t;
typedef struct { uint8_t session_id[8]; uint8_t response_code; } v2g_session_stop_res_t;

int v2g_exi_encode_cable_check_req(const v2g_cable_check_req_t *msg, uint8_t *out, uint32_t max_len);
int v2g_exi_decode_cable_check_res(const uint8_t *buf, uint32_t len, v2g_cable_check_res_t *out);
int v2g_exi_encode_pre_charge_req(const v2g_pre_charge_req_t *msg, uint8_t *out, uint32_t max_len);
int v2g_exi_decode_pre_charge_res(const uint8_t *buf, uint32_t len, v2g_pre_charge_res_t *out);
int v2g_exi_encode_power_delivery_req(const v2g_power_delivery_req_t *msg, uint8_t *out, uint32_t max_len);
int v2g_exi_decode_power_delivery_res(const uint8_t *buf, uint32_t len, v2g_power_delivery_res_t *out);
int v2g_exi_encode_current_demand_req(const v2g_current_demand_req_t *msg, uint8_t *out, uint32_t max_len);
int v2g_exi_decode_current_demand_res(const uint8_t *buf, uint32_t len, v2g_current_demand_res_t *out);
int v2g_exi_encode_welding_detection_req(const v2g_welding_detection_req_t *msg, uint8_t *out, uint32_t max_len);
int v2g_exi_decode_welding_detection_res(const uint8_t *buf, uint32_t len, v2g_welding_detection_res_t *out);
int v2g_exi_encode_session_stop_req(const v2g_session_stop_req_t *msg, uint8_t *out, uint32_t max_len);
int v2g_exi_decode_session_stop_res(const uint8_t *buf, uint32_t len, v2g_session_stop_res_t *out);`,
      },
    ],
  },
  {
    id: 'dc-precharge-currentdemand',
    tabId: 'iec',
    title: 'DC PreCharge (±20V) · PowerDelivery & CurrentDemand (ISO 15118-2)',
    unlocked: false,
    unlockedFromStage: '8-2',
    unlockMilestone: 'Stage 8-2 진입 시 해금',
    summary:
      'CableCheck 완료 후 돌입 아크를 방지하기 위해 |V_EVSE - V_Bat| ≤ 20V 매칭을 기다린 뒤 EVCC_BMS_Cmd.DcRelayReq = CLOSE를 인가하고, PowerDelivery(Start) 이후 BMS_Status ↔ CurrentDemand를 실시간 브릿지하는 규격입니다.',
    keywords: ['precharge', '±20v', 'inrush', 'dcrelayreq', 'powerdelivery', 'currentdemand', 'bms_status', '8-2'],
    paragraphs: [
      '왜 ±20V PreCharge 매칭 전에 BMS DC 릴레이를 닫으면 안 되는가? CableCheck 직후 DC 버스 전압과 배터리 팩 전압(BMS_Status.PackVoltage_01V / 10) 사이에는 수백 볼트 전위차가 존재합니다. 이 상태에서 DcRelayReq = CLOSE(1)를 조기 인가하면 릴레이 접점에 치명적인 돌입 아크(Inrush Arc)가 발생해 접점이 용착되거나 퓨즈가 단선됩니다.',
      'PreCharge 루프 & 타임아웃 방어: (1) PreChargeReq에 ev_target_voltage_v = BMS.PackVoltage(V) 및 최소 전류(2A)를 담아 송신합니다. (2) PreChargeRes.evse_present_voltage_v가 |V_EVSE - V_Bat| ≤ 20 V를 만족할 때까지 DcRelayReq = 0(OPEN)을 유지하며 반복 요청합니다(V2G_EVCC_PreCharge_Timeout = 7 s). 7 s 초과 시 즉시 S2 OFF, FAULT_LED ON, TCP CLOSE로 안전 종료해야 합니다.',
      '릴레이 투입 → PowerDelivery(Start) → CurrentDemand 브릿지: (3) |V_EVSE - V_Bat| ≤ 20 V 도달 시 CAN-FD 0x220 EVCC_BMS_Cmd(ChargeMode=1, DcRelayReq=1)를 송신하고, BMS_Status.DcRelayState == CLOSED(1) 피드백을 확인합니다. (4) PowerDeliveryReq(charge_progress = 0 Start) 완료 후 CurrentDemandReq/Res 루프에 진입해 최신 BMS_Status의 TargetVoltage(0.1V→1V)와 MaxChargeCurrent(0.1A→1A, 정격 클램핑)를 실시간으로 SECC에 전달하세요.',
    ],
    mermaidDiagrams: [
      {
        label: '8-2 ±20V PreCharge · BMS 릴레이 투입 · CurrentDemand 시퀀스',
        code: `sequenceDiagram
    participant EVCC as EVCC (MCU)
    participant SECC as SECC (PLC)
    participant BMS as BMS (CAN-FD)
    Note over EVCC,BMS: CableCheck 완료 후 (DcRelayReq = OPEN 유지)
    loop |V_EVSE - V_Bat| > 20V (최대 7s)
        EVCC->>SECC: PreChargeReq(TargetV = PackV)
        SECC-->>EVCC: PreChargeRes(EVSEPresentV 램프)
    end
    Note over EVCC: |EVSEPresentV - PackV| <= 20V 달성!
    EVCC->>BMS: 0x220 EVCC_BMS_Cmd(DcRelayReq=CLOSE)
    BMS-->>EVCC: 0x120 BMS_Status(DcRelayState=CLOSED)
    EVCC->>SECC: PowerDeliveryReq(Start=0)
    SECC-->>EVCC: PowerDeliveryRes(OK)
    loop 충전 중 실시간 브릿지
        BMS-->>EVCC: 0x120 TargetVoltage / MaxChargeCurrent
        EVCC->>SECC: CurrentDemandReq(TargetV, TargetA)
        SECC-->>EVCC: CurrentDemandRes(PresentV, PresentA)
    end`,
      },
    ],
    codeExamples: [
      {
        label: '±20V 매칭 판정 및 CurrentDemand 스케일 변환',
        code: `uint16_t pack_v = (uint16_t)(bms.pack_voltage_01v / 10u);
uint16_t diff_v = (present_v > pack_v) ? (present_v - pack_v) : (pack_v - present_v);
if (diff_v <= 20u) {
  /* |V_EVSE - V_Bat| <= 20V 충족 -> 이제 DcRelayReq = CLOSE(1) 허용 */
}
uint16_t req_v = (uint16_t)(bms.target_voltage_01v / 10u);
uint16_t req_a = (uint16_t)(bms.max_charge_current_01a / 10u);`,
      },
    ],
  },
  {
    id: 'dc-welding-emergency-shutdown',
    tabId: 'iec',
    title: 'DC 무부하 종료 (<5A) · WeldingDetection (<60V) & 비상 차단 (<50ms)',
    unlocked: false,
    unlockedFromStage: '8-3',
    unlockMilestone: 'Stage 8-3 진입 시 해금',
    summary:
      'DC 급속충전 정상 종료 시 전류 < 5A 감쇠 후 릴레이 개방, WeldingDetection(< 60V 방전 확인 후 언락), SessionStop 순서 및 충전 중 E2E·CP·과온도(< 50ms) 비상 차단과 영구 Fault Latch 규격입니다.',
    keywords: ['weldingdetection', 'sessionstop', '<5a', '<60v', '<50ms', 'fault latch', '비상 차단', '8-3'],
    paragraphs: [
      '왜 <5A 무부하 개방과 <60V 방전 후 인렛 언락이 필수인가? 수십~수백 암페어가 흐르는 상태에서 S2나 DC 릴레이를 열면(활선 개방) 고에너지 직류 아크가 발생해 접점이 융착됩니다. 또한 커패시터에 60V 이상의 고전압이 남아 있을 때 커넥터 인렛 잠금을 해제하면 감전 위험이 발생합니다(IEC 61851-23 / ISO 15118-2).',
      '정상 종료 타임라인: (1) VCU_Status.ChargePermission == 0 또는 BMS 종료 조건 시 PowerDeliveryReq(charge_progress = 1 Stop)를 송신합니다. (2) BMS_Status.PackCurrent(< 50, 즉 < 5.0 A) 또는 CurrentDemandRes(0A)로 I < 5 A 감쇠를 확인한 뒤에만 S2 OFF 및 EVCC_BMS_Cmd.DcRelayReq = OPEN(0)을 인가합니다. (3) WeldingDetectionReq/Res를 반복하며 evse_present_voltage_v < 60 V 확인 후에만 INLET_LOCK_CMD = 0(언락) 및 SessionStopReq(charging_session = 0 Terminate) → TCP CLOSE로 종료합니다. 만약 컨택터 융착으로 V_bus ≥ 60 V가 지속(1.5 s 초과)되면 인렛 잠금을 유지(LOCKED)하고 FAULT_LED ON · 영구 Fault Latch로 진입합니다.',
      '<50 ms 비상 차단 & 영구 Fault Latch: DC 전력 공급(PreCharge 이후) 중 CAN-FD E2E AC 동결·CRC 오류(연속 2회 이상 또는 E2E fail-safe), CP 상실(pos_mv < 4800), 인렛 과온도(INLET_TEMP > 85 °C, ADC0 CH3 > 2200)가 발생하면 50 ms 이내에 S2 OFF, EVCC_BMS_Cmd.DcRelayReq = OPEN(0), FAULT_LED ON, TCP CLOSE를 수행하고 하드웨어 전원 리셋 전까지 영구 Fault Latch를 유지해야 합니다.',
      'EXI 메시지 바이트 레이아웃 (<v2g_exi.h>): PowerDeliveryReq(14B: [0]=0x80, [1]=0x80, [2..9]=SessionID, [10]=charge_progress 0=Start/1=Stop) | WeldingDetectionReq(13B: [0]=0x80, [1]=0xA0, [2..9]=SessionID, [10]=dc_ev_ready, [11]=err, [12]=soc) | WeldingDetectionRes(15B: [10]=rc, [11]=iso, [12]=status, [13..14]=evse_present_voltage_v BE) | SessionStopReq(11B: [0]=0x80, [1]=0xB0, [2..9]=SessionID, [10]=charging_session).',
    ],
    mermaidDiagrams: [
      {
        label: '8-3 정상 무부하 종료(<5A · <60V) & 비상 차단(<50ms) 시퀀스',
        code: `sequenceDiagram
    participant EVCC as EVCC (MCU)
    participant SECC as SECC (PLC)
    participant BMS as BMS (CAN-FD)
    Note over EVCC,BMS: 정상 종료 (VCU ChargePermission=0)
    EVCC->>SECC: PowerDeliveryReq(Stop=1)
    SECC-->>EVCC: PowerDeliveryRes(OK)
    Note over EVCC,BMS: I < 5A 감쇠 대기 (활선 개방 금지!)
    EVCC->>BMS: EVCC_BMS_Cmd(DcRelayReq=OPEN) + S2 OFF
    loop V_bus >= 60V (융착 감시)
        EVCC->>SECC: WeldingDetectionReq
        SECC-->>EVCC: WeldingDetectionRes(EVSEPresentV)
    end
    alt V_bus < 60V 정상 방전
        Note over EVCC: INLET_LOCK_CMD = 0 (안전 언락)
        EVCC->>SECC: SessionStopReq(Terminate=0)
        SECC-->>EVCC: SessionStopRes(OK)
    else V_bus >= 60V 지속 (컨택터 융착)
        Note over EVCC: 인렛 잠금 유지 + FAULT_LED + 영구 Fault Latch
    end`,
      },
    ],
    codeExamples: [
      {
        label: '무부하 개방(<5A) 및 <60V 안전 언락 판정',
        code: `/* 1) PowerDelivery(Stop) 후 I < 5A 확인 뒤에만 개방 */
if (bms.pack_current_01a < 50 && bms.pack_current_01a > -50) {
  GPIO->BSRR = (1u << 16); /* S2 OFF */
  /* EVCC_BMS_Cmd(DcRelayReq = 0 OPEN) 송신 */
}
/* 2) WeldingDetectionRes에서 V_bus < 60V 확인 후에만 언락 */
if (wd_res.evse_present_voltage_v < 60u) {
  GPIO->BSRR = (1u << (16 + 3)); /* INLET_LOCK_CMD = 0 */
}`,
      },
    ],
  },
  {
    id: 'c-ringbuf-isr-guide',
    tabId: 'c-guide',
    title: '⭐ B5. 패킷 링버퍼 & 인터럽트 경쟁 조건(Race Condition)',
    unlocked: false,
    unlockedFromStage: 'b5',
    unlockMilestone: 'Stage B5 진입 시 해금',
    summary:
      '고속 버스트 패킷 수신 시 ISR(ISR_PLC0)과 메인 루프가 링버퍼를 동시에 접근할 때 발생하는 경쟁 조건(Race Condition)을 SPSC 락프리 또는 임계 구역으로 해결하는 임베디드 동시성 가이드입니다.',
    keywords: ['ring buffer', 'isr', 'race condition', 'volatile', 'spsc', 'critical section', 'b5'],
    paragraphs: [
      '왜 경쟁 조건(Race Condition)이 발생하는가? PLC0의 하드웨어 RX FIFO 깊이는 8프레임뿐입니다. 64프레임이 연속 버스트로 도착하면 메인 루프 폴링만으로는 FIFO가 넘칩니다. 따라서 ISR_PLC0에서 즉시 프레임을 꺼내 소프트웨어 링버퍼에 넣고(Producer), 메인 루프가 꺼내 처리(Consumer)해야 합니다.',
      '공유 카운터(count++ / count--)의 함정: 메인 루프가 count = count - 1을 실행하려고 레지스터에 count를 읽은 직후 ISR_PLC0이 끼어들어 count = count + 1을 수행하면, 복귀한 메인 루프가 옛날 값에서 1을 뺀 값을 덮어써 count가 영구히 어긋납니다(Lost Update). 또한 volatile이 없으면 컴파일러가 루프 내 변수를 레지스터에 캐시해 ISR 변경을 영원히 보지 못합니다.',
      '해결책 1 — SPSC(Single-Producer Single-Consumer) 락프리 링버퍼: 공유 count 변수를 제거하고, head는 오직 ISR만 수정하며 tail은 오직 메인 루프만 수정하도록 분리합니다(둘 다 volatile uint32_t). (head + 1) % CAP == tail이면 Full, head == tail이면 Empty로 판정하면 인터럽트 잠금 없이도 안전합니다.',
      '해결책 2 — 임계 구역(Critical Section) 보호: 공유 변수를 수정하는 짧은 구간 앞뒤로 IRQ_CTRL->GIE = 0u / IRQ_CTRL->GIE = 1u로 인터럽트를 잠시 비활성화해 원자적(Atomic)으로 갱신합니다. 또한 ISR_PLC0에서는 반드시 PLC0->ISR = PLC0_ISR_L2_RXIF (W1C)를 기록하고 PLC0->SR & PLC0_SR_L2_RXNE가 0이 될 때까지 모두 드레인하세요.',
    ],
    mermaidDiagrams: [
      {
        label: 'SPSC 링버퍼: Producer(ISR_PLC0)와 Consumer(Main) 인덱스 소유권 분리',
        code: `flowchart LR
  PLC["PLC0->RX_FIFO (8프레임)"] -->|"ISR_PLC0 (head만 쓰기)"| RB["링버퍼 (16슬롯, volatile head/tail)"]
  RB -->|"메인 루프 (tail만 쓰기)"| PROC["프레임 검증 & 0x88B6 요약 보고"]`,
      },
    ],
  },
  {
    id: 'evcc-master-architecture',
    tabId: 'iec',
    title: 'EVCC 통합 아키텍처 (AC 완속 10~96% + DC 급속 5% HLC)',
    unlocked: false,
    unlockedFromStage: 'ch8-cert',
    unlockMilestone: 'Stage ch8-cert 진입 시 해금',
    summary:
      '단일 Makefile SSOT 펌웨어에서 CP 듀티 기반 AC 완속(OBC)과 DC 급속(PLC + BMS) 분기, CAN-FD E2E, SLAC/SDP/V2G 및 <5A/<60V/<50ms 안전 불변식을 통합하는 최종 EVCC 마스터 레퍼런스입니다.',
    keywords: ['evcc', 'master', 'ac', 'dc', 'cp 5%', '10~96%', 'e2e', 'slac', 'v2g', 'ch8-cert'],
    paragraphs: [
      '단일 펌웨어 AC/DC 자동 분기(ADR-0002): 모드 점퍼나 별도 빌드 없이 TIM0 입력 캡처로 측정한 CP 1 kHz PWM 듀티에 따라 자동 분기합니다. CP 10~96%(100~960‰)는 AC 완속 경로(인렛 잠금 → S2 ON → min(CP, PP, BMS) → EVCC_OBC_Cmd 0x210), CP 5%(30~70‰)는 DC 급속 HLC 경로(PLC0 SLAC → SDP → V2G EIM → CableCheck 500V → PreCharge ±20V → CurrentDemand → <5A 개방 → WeldingDetection <60V 언락 → SessionStop)로 진입합니다.',
      '전 구간 공통 안전 불변식: (1) CAN-FD 0x110(VCU_Status)/0x120(BMS_Status)는 매 프레임 AUTOSAR E2E Profile 5(CRC-16 0x1021 + 8-bit AC + Data ID)로 검증하며, 연속 오류(err_count >= 2) 또는 타임아웃 시 즉시 전력 공급을 중단합니다. (2) DC 급속 전력 공급 중 E2E 오류, CP 상실, 인렛 과온도(>85 °C) 감지 시 50 ms 이내에 S2 OFF · DcRelayReq=OPEN · FAULT_LED ON · TCP CLOSE를 수행하고 전원 리셋 전까지 영구 Fault Latch를 유지합니다.',
      '커넥터·고전압 인터락 요약: (1) 인렛 잠금(INLET_LOCK_FB == 1) 없이 S2를 닫지 않습니다. (2) CableCheck 전 BMS DcRelayState == OPEN을 확인합니다. (3) PreCharge에서 |V_EVSE - V_Bat| <= 20 V 도달 전까지 DcRelayReq = CLOSE를 금지합니다. (4) 정상 종료 시 I < 5 A 감쇠 후 S2/릴레이를 개방하고, WeldingDetection에서 V_bus < 60 V 방전 확인 후에만 인렛 잠금을 해제합니다.',
    ],
    mermaidDiagrams: [
      {
        label: 'Final EVCC Master 듀얼 모드(AC 완속 / DC 급속) 통합 분기',
        code: `flowchart TD
    CP["TIM0 CP PWM 듀티 측정"] -->|"10~96% (AC 완속)"| AC["인렛 잠금 → S2 ON → min(CP,PP,BMS) → EVCC_OBC_Cmd"]
    CP -->|"5% (30~70‰ DC HLC)"| HLC["PLC0 SLAC → SDP → V2G EIM"]
    HLC --> CC["500V CableCheck (DcRelay=OPEN 확인 → S2 ON)"]
    CC --> PC["PreCharge (|V_EVSE - V_Bat| <= 20V → DcRelay=CLOSE)"]
    PC --> CD["PowerDelivery(Start) → CurrentDemand 실시간 브릿지"]
    CD -->|"정상 종료"| STOP["PowerDelivery(Stop) → I < 5A 개방 → WeldingDetection(<60V 언락) → SessionStop"]
    CD -->|"E2E 오류 / CP 상실 / >85°C"| FAULT["<50ms 차단 (S2 OFF · DcRelay=OPEN · TCP CLOSE · 영구 Fault Latch)"]`,
      },
    ],
  },
];
