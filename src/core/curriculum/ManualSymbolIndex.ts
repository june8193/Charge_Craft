import { MANUAL_SECTIONS, type ManualSection } from './curriculumData';

export interface ManualSymbolMatch {
  symbol: string;
  manualSectionId: string;
  title: string;
  summary: string;
  address?: string;
}

const PERIPHERAL_SECTION_PREFIX: Record<string, string> = {
  'mcu-sys': 'SYS',
  'mcu-gpio': 'GPIO',
  'mcu-uart0': 'UART0',
  'mcu-adc0': 'ADC0',
  'mcu-irq-ctrl': 'IRQ_CTRL',
  'mcu-tim0': 'TIM0',
  'mcu-exti': 'EXTI',
  'mcu-wdt': 'WDT',
};

const SPEC_SYMBOL_SECTIONS: Record<string, { sectionId: string; summary: string }> = {
  ISR_TIM0: { sectionId: 'mcu-tim0', summary: 'TIM0 주기/비교 일치 인터럽트 핸들러 (IRQ 0)' },
  ISR_ADC0: { sectionId: 'mcu-adc0', summary: 'ADC0 변환 완료 인터럽트 핸들러 (IRQ 1)' },
  ISR_EXTI: { sectionId: 'mcu-exti', summary: 'EXTI RCD 누전 안전 인터럽트 핸들러 (IRQ 2)' },
  __enable_irq: { sectionId: 'mcu-irq-ctrl', summary: '전역 인터럽트 활성화 (IRQ_CTRL->GIE = 1)' },
  __disable_irq: { sectionId: 'mcu-irq-ctrl', summary: '전역 인터럽트 비활성화 (임계 구역 진입)' },
  CONTACTOR_COIL: { sectionId: 'testbed-1-1', summary: 'GPIO Pin 0: AC 메인 컨택터 코일 출력' },
  STATUS_LED: { sectionId: 'testbed-1-1', summary: 'GPIO Pin 1: 녹색 상태 LED 출력' },
  FAULT_LED: { sectionId: 'testbed-1-1', summary: 'GPIO Pin 2: 적색 고장 LED 출력' },
  CONTACTOR_AUX: { sectionId: 'testbed-1-1', summary: 'GPIO Pin 8: 컨택터 보조 접점 피드백 입력' },
  ADC0_CH_CP: { sectionId: 'iec-cp-states', summary: 'ADC0 CH0: Control Pilot 양극성 전압 채널' },
  ADC0_CH_PP: { sectionId: 'iec-pp-table', summary: 'ADC0 CH1: Proximity Pilot 케이블 코딩 저항 채널' },
  ADC0_CH_CURRENT: { sectionId: 'mcu-adc0', summary: 'ADC0 CH2: 충전 전류 센서 채널 (20 mA/LSB)' },
  ADC0_CH_TEMP: { sectionId: 'mcu-adc0', summary: 'ADC0 CH3: NTC 온도 센서 채널 (temp_c*20+500 mV)' },
  WDT_KR_UNLOCK: { sectionId: 'mcu-wdt', summary: '0x5555: WDT PR/RLR 쓰기 잠금 해제 키' },
  WDT_KR_KICK: { sectionId: 'mcu-wdt', summary: '0xAAAA: WDT 카운터 리로드(킥) 키' },
  WDT_KR_ENABLE: { sectionId: 'mcu-wdt', summary: '0xCCCC: WDT 워치독 시작 키' },
  SYS_RST_SR_POR: { sectionId: 'mcu-sys', summary: 'SYS->RST_SR bit 0: Power-On Reset 플래그' },
  SYS_RST_SR_WDT: { sectionId: 'mcu-sys', summary: 'SYS->RST_SR bit 1: Watchdog 타임아웃 리셋 플래그' },
  EXTI_CR_EN: { sectionId: 'mcu-exti', summary: 'EXTI->CR bit 0: 외부 인터럽트 블록 활성화' },
  EXTI_CR_RISING: { sectionId: 'mcu-exti', summary: 'EXTI->CR bit 1: 상승 에지 트리거(RCD 트립)' },
  EXTI_SR_RCD: { sectionId: 'mcu-exti', summary: 'EXTI->SR bit 0: RCD 트립 R/W1C 펜딩 플래그' },
  isnan: { sectionId: 'c-fpu-guide', summary: '<math.h> NaN 판별 매크로 (NaN 비교 우회 방지 가드)' },
  isinf: { sectionId: 'c-fpu-guide', summary: '<math.h> ±Infinity 판별 매크로' },
  isfinite: { sectionId: 'c-fpu-guide', summary: '<math.h> 유한 실수 판별 매크로 (NaN/Inf 안전 가드)' },
  sqrtf: { sectionId: 'c-fpu-guide', summary: '<math.h> 단정밀도 제곱근 (RV32IMF에서 fsqrt.s 가속)' },
  fabsf: { sectionId: 'c-fpu-guide', summary: '<math.h> 단정밀도 절댓값' },
  fminf: { sectionId: 'c-fpu-guide', summary: '<math.h> 단정밀도 최솟값' },
  fmaxf: { sectionId: 'c-fpu-guide', summary: '<math.h> 단정밀도 최댓값' },
  NAN: { sectionId: 'c-fpu-guide', summary: '<math.h> Quiet NaN 상수 (모든 크기 비교가 거짓)' },
  INFINITY: { sectionId: 'c-fpu-guide', summary: '<math.h> 양의 무한대 상수' },
  FLT_EPSILON: { sectionId: 'c-fpu-guide', summary: '<float.h> 단정밀도 float(24-bit 가수) 기계 엡실론' },
};

function buildSymbolIndex(): Map<string, ManualSymbolMatch> {
  const index = new Map<string, ManualSymbolMatch>();
  const sectionById = new Map<string, ManualSection>();
  for (const section of MANUAL_SECTIONS) {
    sectionById.set(section.id, section);
  }

  for (const [sectionId, periphName] of Object.entries(PERIPHERAL_SECTION_PREFIX)) {
    const section = sectionById.get(sectionId);
    if (!section) {
      continue;
    }
    index.set(periphName, {
      symbol: periphName,
      manualSectionId: section.id,
      title: section.title,
      summary: section.summary,
    });
    for (const reg of section.registers ?? []) {
      const regName = reg.name.includes('->') ? reg.name.split('->')[1] : reg.name;
      const fullKey = `${periphName}->${regName}`;
      index.set(fullKey, {
        symbol: fullKey,
        manualSectionId: section.id,
        title: `${fullKey} (${reg.address})`,
        summary: reg.summary,
        address: reg.address,
      });
    }
  }

  for (const [symbol, spec] of Object.entries(SPEC_SYMBOL_SECTIONS)) {
    const section = sectionById.get(spec.sectionId);
    if (!section) {
      continue;
    }
    index.set(symbol, {
      symbol,
      manualSectionId: section.id,
      title: `${symbol} · ${section.title}`,
      summary: spec.summary,
    });
  }

  return index;
}

const SYMBOL_INDEX = buildSymbolIndex();

function isIdentChar(ch: string | undefined): boolean {
  return ch !== undefined && /[A-Za-z0-9_]/.test(ch);
}

/**
 * Resolves an exact MMIO register expression (e.g. `GPIO->BSRR`) or spec symbol
 * to its Reference Manual section metadata.
 */
export function resolveManualSymbol(symbol: string): ManualSymbolMatch | null {
  return SYMBOL_INDEX.get(symbol.trim()) ?? null;
}

/**
 * Extracts and resolves the MMIO register expression (`PERIPH->REG`) or spec symbol
 * at the given character offset in source text.
 */
export function findManualSymbolAtOffset(text: string, offset: number): ManualSymbolMatch | null {
  if (offset < 0 || offset >= text.length) {
    return null;
  }

  let anchor = offset;
  if (!isIdentChar(text[anchor])) {
    if (text.slice(anchor, anchor + 2) === '->' && isIdentChar(text[anchor - 1])) {
      anchor = anchor - 1;
    } else if (text.slice(anchor - 1, anchor + 1) === '->' && isIdentChar(text[anchor - 2])) {
      anchor = anchor - 2;
    } else {
      return null;
    }
  }

  let start = anchor;
  while (start > 0 && isIdentChar(text[start - 1])) {
    start -= 1;
  }
  let end = anchor + 1;
  while (end < text.length && isIdentChar(text[end])) {
    end += 1;
  }

  // Expand `PERIPH->REG` if cursor is on `PERIPH` or on `REG`.
  if (text.slice(end, end + 2) === '->' && isIdentChar(text[end + 2])) {
    let regEnd = end + 2;
    while (regEnd < text.length && isIdentChar(text[regEnd])) {
      regEnd += 1;
    }
    const arrowMatch = resolveManualSymbol(text.slice(start, regEnd));
    if (arrowMatch) {
      return arrowMatch;
    }
  }
  if (start >= 2 && text.slice(start - 2, start) === '->' && isIdentChar(text[start - 3])) {
    let periphStart = start - 3;
    while (periphStart > 0 && isIdentChar(text[periphStart - 1])) {
      periphStart -= 1;
    }
    const arrowMatch = resolveManualSymbol(text.slice(periphStart, end));
    if (arrowMatch) {
      return arrowMatch;
    }
  }

  return resolveManualSymbol(text.slice(start, end));
}
