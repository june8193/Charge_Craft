import { describe, expect, it } from 'vitest';
import {
  findManualSymbolAtOffset,
  resolveManualSymbol,
} from '../../src/core/curriculum/ManualSymbolIndex';

describe('ManualSymbolIndex', () => {
  it('resolves MMIO register expressions (GPIO->BSRR, TIM0->CR, EXTI->SR, WDT->KR, SYS->RST_SR, ADC0->DR, IRQ_CTRL->PRIO0, UART0->TXDR)', () => {
    const cases: Array<[string, string, string]> = [
      ['GPIO->BSRR', 'mcu-gpio', '0x4000_100C'],
      ['TIM0->CR', 'mcu-tim0', '0x4000_5000'],
      ['EXTI->SR', 'mcu-exti', '0x4000_6004'],
      ['WDT->KR', 'mcu-wdt', '0x4000_7000'],
      ['SYS->RST_SR', 'mcu-sys', '0x4000_0000'],
      ['ADC0->DR', 'mcu-adc0', '0x4000_3008'],
      ['IRQ_CTRL->PRIO0', 'mcu-irq-ctrl', '0x4000_4008'],
      ['UART0->TXDR', 'mcu-uart0', '0x4000_2004'],
    ];

    for (const [symbol, expectedSectionId, expectedAddr] of cases) {
      const match = resolveManualSymbol(symbol);
      expect(match, `expected ${symbol} to resolve`).not.toBeNull();
      expect(match!.manualSectionId).toBe(expectedSectionId);
      expect(match!.address).toBe(expectedAddr);
      expect(match!.summary.length).toBeGreaterThan(5);
    }
  });

  it('extracts and resolves MMIO register tokens and spec symbols at a document offset', () => {
    const code = [
      'void ISR_EXTI(void) {',
      '  GPIO->BSRR = (1u << 16);',
      '  EXTI->SR = 1u;',
      '  WDT->KR = 0xAAAAu;',
      '}',
    ].join('\n');

    const isrOffset = code.indexOf('ISR_EXTI') + 2;
    expect(findManualSymbolAtOffset(code, isrOffset)?.manualSectionId).toBe('mcu-exti');

    const gpioOffset = code.indexOf('GPIO->BSRR') + 5; // on '->' or 'BSRR'
    const gpioMatch = findManualSymbolAtOffset(code, gpioOffset);
    expect(gpioMatch?.symbol).toBe('GPIO->BSRR');
    expect(gpioMatch?.manualSectionId).toBe('mcu-gpio');

    const wdtOffset = code.indexOf('WDT->KR') + 6;
    const wdtMatch = findManualSymbolAtOffset(code, wdtOffset);
    expect(wdtMatch?.symbol).toBe('WDT->KR');
    expect(wdtMatch?.manualSectionId).toBe('mcu-wdt');

    // Non-matching identifier returns null
    const voidOffset = code.indexOf('void') + 1;
    expect(findManualSymbolAtOffset(code, voidOffset)).toBeNull();
  });

  it('resolves GPIO and GPIO->* registers to mcu-gpio while resolving board wiring symbols to testbed-1-1', () => {
    for (const gpioSym of ['GPIO', 'GPIO->DIR', 'GPIO->OUT', 'GPIO->IN', 'GPIO->BSRR']) {
      const match = resolveManualSymbol(gpioSym);
      expect(match, `expected ${gpioSym} to resolve`).not.toBeNull();
      expect(match!.manualSectionId).toBe('mcu-gpio');
    }

    for (const boardSym of ['CONTACTOR_COIL', 'STATUS_LED', 'FAULT_LED', 'CONTACTOR_AUX']) {
      const match = resolveManualSymbol(boardSym);
      expect(match, `expected ${boardSym} to resolve`).not.toBeNull();
      expect(match!.manualSectionId).toBe('testbed-1-1');
    }

    const snippet = 'GPIO->OUT |= (1u << 0); // CONTACTOR_COIL';
    expect(findManualSymbolAtOffset(snippet, snippet.indexOf('GPIO->OUT') + 2)?.manualSectionId).toBe('mcu-gpio');
    expect(findManualSymbolAtOffset(snippet, snippet.indexOf('CONTACTOR_COIL') + 3)?.manualSectionId).toBe('testbed-1-1');
  });
});
