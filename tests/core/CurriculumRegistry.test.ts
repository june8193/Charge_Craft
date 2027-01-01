import { describe, expect, it } from 'vitest';
import {
  CurriculumRegistry,
  DEFAULT_STAGE_ID,
  resolveStageInitialFilePath,
} from '../../src/core/curriculum/CurriculumRegistry';
import { computeVerticalTechTreeLayout } from '../../src/core/curriculum/techTreeLayout';

describe('CurriculumRegistry', () => {
  const registry = new CurriculumRegistry();

  it('provides stage 1-1 bitmasking common functions starter (include/bit_utils.h + src/main.c), briefing, checklist, and 3-tier hints', () => {
    const stage = registry.getStage('1-1');
    expect(stage).toBeDefined();
    expect(stage!.chapterId).toBe('ch1');
    expect(stage!.title).toBe('1-1. 비트마스킹 공용 함수');
    expect(stage!.starterFiles['include/bit_utils.h']).toContain('#ifndef BIT_UTILS_H');
    expect(stage!.starterFiles['include/bit_utils.h']).toContain('reg_set_bit');
    expect(stage!.starterFiles['include/bit_utils.h']).toContain('reg_clear_bit');
    expect(stage!.starterFiles['include/bit_utils.h']).toContain('reg_write_bit');
    expect(stage!.starterFiles['include/bit_utils.h']).toContain('reg_read_bit');
    expect(stage!.starterFiles['src/main.c']).toContain('#include "bit_utils.h"');
    expect(stage!.starterFiles['src/main.c']).toContain('reg_set_bit');
    expect(stage!.briefing.summary.length).toBeGreaterThan(20);
    expect(stage!.checklist.length).toBeGreaterThanOrEqual(4);

    const hints = registry.getHints('1-1');
    expect(hints).toHaveLength(3);
    expect(hints.every((h) => h.penalty === 0)).toBe(true);
    expect(hints[0].manualSectionId).toBe('c-bitwise');
    expect(hints[2].body).not.toContain('*reg |=');
  });

  it('provides stage 1-2 starter src/main.c, field briefing, checklist, and 3-tier penalty-free hints without full C solution', () => {
    const stage = registry.getStage('1-2');
    expect(stage).toBeDefined();
    expect(stage!.title).toBe('1-2. 비트와 LED');
    expect(stage!.starterFiles['src/main.c']).toContain('gpio_init_outputs');
    expect(stage!.briefing.summary.length).toBeGreaterThan(20);
    expect(stage!.checklist.length).toBeGreaterThanOrEqual(4);

    const hints = registry.getHints('1-2');
    expect(hints).toHaveLength(3);
    expect(hints[0].tier).toBe(1);
    expect(hints[0].penalty).toBe(0);
    expect(hints[0].manualSectionId).toBe('mcu-gpio');

    expect(hints[1].tier).toBe(2);
    expect(hints[1].penalty).toBe(0);
    expect(hints[1].body).toMatch(/DIR|BSRR|비트/);

    expect(hints[2].tier).toBe(3);
    expect(hints[2].penalty).toBe(0);
    // Tier 3 must be a pseudocode sketch, NOT copy-pasteable C MMIO solution code
    expect(hints[2].body).not.toMatch(/\*\s*\(\s*volatile\s+uint32_t\s*\*\s*\)\s*0x4000/i);
    expect(hints[2].body).not.toContain('void gpio_init_outputs(void)');
  });

  it('provides stage 0-1 tutorial starter, briefing, checklist, and 3-tier penalty-free hints as DEFAULT_STAGE_ID', () => {
    expect(DEFAULT_STAGE_ID).toBe('0-1');

    const stage = registry.getStage('0-1');
    expect(stage).toBeDefined();
    expect(stage!.chapterId).toBe('ch0');
    expect(stage!.title).toBe('0-1. 첫 LED 켜기');
    expect(stage!.starterFiles['src/main.c']).toContain('GPIO_DIR');
    expect(stage!.starterFiles['src/main.c']).toContain('GPIO_OUT');
    expect(stage!.starterFiles['src/main.c']).toContain('tutorial_turn_on_status_led');
    expect(stage!.briefing.summary.length).toBeGreaterThan(20);
    expect(stage!.checklist.length).toBeGreaterThanOrEqual(2);

    const hints = registry.getHints('0-1');
    expect(hints).toHaveLength(3);
    expect(hints.every((h) => h.penalty === 0)).toBe(true);
    expect(hints[0].manualSectionId).toBe('mcu-gpio');
    expect(hints[2].body).not.toContain('void tutorial_turn_on_status_led(void)');
  });

  it('provides 7-chapter tech tree with 0-1 active at top, 1-2 requiring 0-1, and legacy 1-2+ backward compatibility', () => {
    const initialTree = registry.getTechTree({});
    expect(initialTree.chapters).toHaveLength(9);

    const ch0 = initialTree.chapters[0];
    expect(ch0.id).toBe('ch0');
    expect(ch0.nodes).toHaveLength(1);
    expect(ch0.nodes[0].id).toBe('0-1');
    expect(ch0.nodes[0].status).toBe('active');

    const ch1 = initialTree.chapters[1];
    expect(ch1.nodes[0].id).toBe('1-1');
    expect(ch1.nodes[0].requires).toEqual(['0-1']);
    expect(ch1.nodes[0].status).toBe('locked');
    expect(ch1.nodes[1].id).toBe('1-2');
    expect(ch1.nodes[1].requires).toEqual(['1-1']);
    expect(ch1.nodes.slice(1).every((n) => n.status === 'locked')).toBe(true);
    expect(initialTree.chapters.slice(2).every((c) => c.nodes.every((n) => n.status === 'locked'))).toBe(true);

    const layout = computeVerticalTechTreeLayout(initialTree);
    expect(layout.chapterBands[0]?.shortLabel).toBe('CH 0');
    const node01 = layout.nodes.find((n) => n.node.id === '0-1');
    const node11 = layout.nodes.find((n) => n.node.id === '1-1');
    const node12 = layout.nodes.find((n) => n.node.id === '1-2');
    expect(node01?.row).toBe(0);
    expect(node11?.row).toBe(1);
    expect(node12?.row).toBe(2);

    const cleared01Tree = registry.getTechTree({
      '0-1': { status: 'cleared', clearedAt: '2026-11-23T00:00:00Z' },
    });
    expect(cleared01Tree.chapters[0].nodes[0].status).toBe('cleared');
    expect(cleared01Tree.chapters[1].nodes[0].id).toBe('1-1');
    expect(cleared01Tree.chapters[1].nodes[0].status).toBe('active');
    expect(cleared01Tree.chapters[1].nodes[1].id).toBe('1-2');
    expect(cleared01Tree.chapters[1].nodes[1].status).toBe('locked');

    const cleared11Tree = registry.getTechTree({
      '0-1': { status: 'cleared', clearedAt: '2026-11-23T00:00:00Z' },
      '1-1': { status: 'cleared', clearedAt: '2026-11-23T00:00:30Z' },
    });
    expect(cleared11Tree.chapters[1].nodes[0].status).toBe('cleared');
    expect(cleared11Tree.chapters[1].nodes[1].id).toBe('1-2');
    expect(cleared11Tree.chapters[1].nodes[1].status).toBe('active');

    // Legacy backward compatibility: existing 1-2+ progress or activeStageId >= 1-2 keeps 1-1 playable and does not lock Ch 1
    const legacyClearedTree = registry.getTechTree({
      '1-2': { status: 'cleared', clearedAt: '2026-11-23T00:00:00Z' },
    });
    expect(legacyClearedTree.chapters[1].nodes[0].id).toBe('1-1');
    expect(legacyClearedTree.chapters[1].nodes[0].status).toBe('active');
    expect(legacyClearedTree.chapters[1].nodes[1].id).toBe('1-2');
    expect(legacyClearedTree.chapters[1].nodes[1].status).toBe('cleared');
    expect(legacyClearedTree.chapters[1].nodes[2].id).toBe('1-3');
    expect(legacyClearedTree.chapters[1].nodes[2].status).toBe('active');

    const legacyActiveTree = registry.getTechTree({}, '1-2');
    expect(legacyActiveTree.chapters[1].nodes[0].status).toBe('active');
    expect(legacyActiveTree.chapters[1].nodes[1].status).toBe('active');

    const clearedTree = registry.getTechTree({
      '0-1': { status: 'cleared', clearedAt: '2026-11-23T00:00:00Z' },
      '1-1': { status: 'cleared', clearedAt: '2026-11-23T00:00:30Z' },
      '1-2': { status: 'cleared', clearedAt: '2026-11-23T00:01:00Z' },
    });
    expect(clearedTree.chapters[1].nodes[1].status).toBe('cleared');
    expect(clearedTree.chapters[1].nodes[2].id).toBe('1-3');
    expect(clearedTree.chapters[1].nodes[2].status).toBe('active');
    expect(clearedTree.chapters[1].nodes[3].status).toBe('locked');

    const cleared13Tree = registry.getTechTree({
      '0-1': { status: 'cleared', clearedAt: '2026-11-23T00:00:00Z' },
      '1-1': { status: 'cleared', clearedAt: '2026-11-23T00:00:30Z' },
      '1-2': { status: 'cleared', clearedAt: '2026-11-23T00:01:00Z' },
      '1-3': { status: 'cleared', clearedAt: '2026-11-23T00:02:00Z' },
    });
    expect(cleared13Tree.chapters[1].nodes[2].status).toBe('cleared');
    expect(cleared13Tree.chapters[1].nodes[3].id).toBe('1-4');
    expect(cleared13Tree.chapters[1].nodes[3].status).toBe('active');
  });

  it('provides stage 1-3 definition with gpio_read_aux function stub, checklist, and 3-tier penalty-free hints', () => {
    const stage12 = registry.getStage('1-2');
    expect(stage12?.functionStub).toContain('void gpio_init_outputs(void)');

    const stage13 = registry.getStage('1-3');
    expect(stage13).toBeDefined();
    expect(stage13!.title).toContain('1-3');
    expect(stage13!.functionStub).toContain('bool gpio_read_aux(void)');
    expect(stage13!.briefing.summary.length).toBeGreaterThan(20);
    expect(stage13!.checklist.length).toBeGreaterThanOrEqual(2);

    const hints = registry.getHints('1-3');
    expect(hints).toHaveLength(3);
    expect(hints.every((h) => h.penalty === 0)).toBe(true);
    expect(hints[0].manualSectionId).toBe('mcu-gpio');
    expect(hints[2].body).not.toMatch(/\*\s*\(\s*volatile\s+uint32_t\s*\*\s*\)\s*0x4000/i);
  });

  it('provides 4 Docs & Reference Manual tabs with memory map, SYS/GPIO 32-bit bitfields, locked sections, and unlocked keyword search', () => {
    const tabs = registry.getManualTabs();
    expect(tabs.map((t) => t.id)).toEqual(['mcu', 'iec', 'c-guide', 'concepts']);
    expect(tabs.map((t) => t.label)).toEqual([
      'Virtual MCU Datasheet',
      'IEC 61851-1 & Testbed Spec',
      'C & Build Guide',
      'Concepts & Help',
    ]);

    const memMap = registry.getManualSection('mcu-memory-map');
    expect(memMap?.unlocked).toBe(true);
    const regions = memMap?.memoryMap ?? [];
    expect(regions.some((r) => r.baseAddress === '0x0800_0000' && r.name === 'Flash')).toBe(true);
    expect(regions.some((r) => r.baseAddress === '0x2000_0000' && r.name === 'SRAM')).toBe(true);
    expect(regions.some((r) => r.baseAddress === '0x4000_0000' && r.name === 'MMIO')).toBe(true);

    const sysSec = registry.getManualSection('mcu-sys');
    expect(sysSec?.unlocked).toBe(true);
    const sysNames = sysSec?.registers?.map((r) => r.name) ?? [];
    expect(sysNames).toEqual(['RST_SR', 'CYCLE_LO', 'CYCLE_HI']);

    const gpioSec = registry.getManualSection('mcu-gpio');
    expect(gpioSec?.unlocked).toBe(true);
    const gpioRegs = gpioSec?.registers ?? [];
    expect(gpioRegs.map((r) => r.name)).toEqual(['DIR', 'OUT', 'IN', 'BSRR']);
    const bsrr = gpioRegs.find((r) => r.name === 'BSRR');
    expect(bsrr?.access).toBe('W');
    expect(bsrr?.bitfields.some((b) => b.bits === '15:0' && b.access === 'W')).toBe(true);
    expect(bsrr?.bitfields.some((b) => b.bits === '31:16' && b.access === 'W')).toBe(true);

    const dir = gpioRegs.find((r) => r.name === 'DIR');
    expect(dir?.bitfields.some((b) => b.bits === '31:16' && b.name === 'RESERVED')).toBe(true);
    expect(dir?.bitfields.some((b) => b.bits === '15:0' && b.name === 'DIR[15:0]')).toBe(true);

    const inReg = gpioRegs.find((r) => r.name === 'IN');
    expect(inReg?.bitfields.some((b) => b.bits === '31:16' && b.name === 'RESERVED')).toBe(true);
    expect(inReg?.bitfields.some((b) => b.bits === '15:0' && b.name === 'IN[15:0]')).toBe(true);

    // Locked future sections exist
    const uartSec = registry.getManualSection('mcu-uart0');
    expect(uartSec?.unlocked).toBe(false);

    // Search only returns unlocked sections
    const bsrrHits = registry.searchManualSections('BSRR');
    expect(bsrrHits.some((s) => s.id === 'mcu-gpio')).toBe(true);

    const uartHits = registry.searchManualSections('UART0');
    expect(uartHits).toHaveLength(0);
  });

  it('resolves every manualSectionId emitted by DiagnosticsParser and HardFault handler', () => {
    const expectedIds = [
      'mcu-gpio',
      'mcu-memory-map',
      'memory-map',
      'c-preprocess',
      'c-syntax',
      'c-types',
      'linker-symbols',
      'build-link',
    ];
    for (const id of expectedIds) {
      const resolved = registry.resolveManualSection(id);
      expect(resolved).toBeDefined();
      expect(resolved!.unlocked).toBe(true);
    }
  });

  it('unlocks stage 1-4 definition, UART0 Datasheet bitfields, and Build Stage 2 (#include) guide when on stage 1-4', () => {
    const stage14 = registry.getStage('1-4');
    expect(stage14).toBeDefined();
    expect(stage14!.title).toContain('1-4');
    expect(stage14!.functionStub).toContain('uart0_putc');
    expect(stage14!.functionStub).toContain('uart0_puts');
    expect(stage14!.functionStub).toContain('uart0_put_dec');
    expect(registry.getHints('1-4')).toHaveLength(3);

    // Locked in 1-2 / 1-3
    expect(registry.getManualSection('mcu-uart0', '1-3')?.unlocked).toBe(false);
    expect(registry.getManualSection('c-build-stage-2', '1-3')?.unlocked).toBe(false);

    // Unlocked in 1-4
    const uartSec = registry.getManualSection('mcu-uart0', '1-4');
    expect(uartSec?.unlocked).toBe(true);
    expect(uartSec?.registers?.map((r) => r.name)).toEqual(['SR', 'TXDR']);
    expect(uartSec?.registers?.[0]?.bitfields.some((b) => b.name === 'TX_READY')).toBe(true);

    const build2Sec = registry.getManualSection('c-build-stage-2', '1-4');
    expect(build2Sec?.unlocked).toBe(true);
    expect(registry.searchManualSections('UART0', '1-4').some((s) => s.id === 'mcu-uart0')).toBe(
      true,
    );
  });

  it('unlocks stage 1-5 definition, ADC0 Datasheet bitfields, and Tech Tree node 1-5 after 1-4 clear', () => {
    const stage15 = registry.getStage('1-5');
    expect(stage15).toBeDefined();
    expect(stage15!.title).toContain('1-5');
    expect(stage15!.functionStub).toContain('adc0_read_raw');
    expect(stage15!.functionStub).toContain('adc0_read_cp_mv');
    expect(stage15!.functionStub).toContain('adc0_read_pp_mv');
    expect(registry.getHints('1-5')).toHaveLength(3);

    // ADC0 manual locked in 1-4, unlocked in 1-5
    expect(registry.getManualSection('mcu-adc0', '1-4')?.unlocked).toBe(false);
    const adcSec = registry.getManualSection('mcu-adc0', '1-5');
    expect(adcSec?.unlocked).toBe(true);
    expect(adcSec?.registers?.map((r) => r.name)).toEqual(['CR', 'SR', 'DR']);
    expect(adcSec?.registers?.[1]?.bitfields.some((b) => b.name === 'EOC')).toBe(true);

    const tree = registry.getTechTree({
      '1-2': { status: 'cleared', clearedAt: '2026-11-23T00:00:00Z' },
      '1-3': { status: 'cleared', clearedAt: '2026-11-23T00:01:00Z' },
      '1-4': { status: 'cleared', clearedAt: '2026-11-23T00:02:00Z' },
    });
    const node15 = tree.chapters[1].nodes.find((n) => n.id === '1-5');
    expect(node15).toBeDefined();
    expect(node15!.status).toBe('active');
  });

  it('unlocks ch1-cert (Ch 1 POST) after 1-5 clear and exposes needs_reverify non-blockingly in Tech Tree', () => {
    const certStage = registry.getStage('ch1-cert');
    expect(certStage).toBeDefined();
    expect(certStage!.title).toContain('Ch 1 Certification');
    expect(certStage!.functionStub).toContain('post_run');
    expect(registry.getHints('ch1-cert')).toHaveLength(3);
    expect(registry.getStage('1-5')?.id).toBe('1-5');

    const tree = registry.getTechTree({
      '1-2': { status: 'needs_reverify', clearedAt: '2026-11-23T00:00:00Z' },
      '1-3': { status: 'cleared', clearedAt: '2026-11-23T00:01:00Z' },
      '1-4': { status: 'cleared', clearedAt: '2026-11-23T00:02:00Z' },
      '1-5': { status: 'cleared', clearedAt: '2026-11-23T00:03:00Z' },
    });

    const node12 = tree.chapters[1].nodes.find((n) => n.id === '1-2');
    const node13 = tree.chapters[1].nodes.find((n) => n.id === '1-3');
    const nodeCert = tree.chapters[1].nodes.find((n) => n.id === 'ch1-cert');

    expect(node12?.status).toBe('needs_reverify');
    expect(node13?.status).toBe('cleared');
    expect(nodeCert?.status).toBe('active');
    expect(nodeCert?.isCert).toBe(true);
  });

  it('provides Ch 2 tech tree 2-1 -> 2-2 -> (b1 optional) / 2-3 -> 2-4 -> ch2-cert without b1 blocking cert', () => {
    const ch1Done = {
      '1-1': { status: 'cleared' as const },
      '1-2': { status: 'cleared' as const },
      '1-3': { status: 'cleared' as const },
      '1-4': { status: 'cleared' as const },
      'ch1-cert': { status: 'cleared' as const },
    };

    const tree21 = registry.getTechTree(ch1Done);
    const ch2Nodes = tree21.chapters[2].nodes;
    expect(ch2Nodes.map((n) => n.id)).toEqual(['2-1', '2-2', 'b1', '2-3', '2-4', 'ch2-cert']);
    expect(ch2Nodes.find((n) => n.id === '2-1')?.status).toBe('active');
    expect(ch2Nodes.find((n) => n.id === '2-2')?.status).toBe('locked');
    expect(ch2Nodes.find((n) => n.id === 'b1')?.status).toBe('locked');

    const tree22 = registry.getTechTree({
      ...ch1Done,
      '2-1': { status: 'cleared' },
    });
    expect(tree22.chapters[2].nodes.find((n) => n.id === '2-2')?.status).toBe('active');

    const treeB1 = registry.getTechTree({
      ...ch1Done,
      '2-1': { status: 'cleared' },
      '2-2': { status: 'cleared' },
    });
    expect(treeB1.chapters[2].nodes.find((n) => n.id === 'b1')?.status).toBe('active');
    expect(treeB1.chapters[2].nodes.find((n) => n.id === 'b1')?.requires).toEqual(['2-2']);
    expect(treeB1.chapters[2].nodes.find((n) => n.id === 'ch2-cert')?.requires).toEqual(['2-4']);
  });

  it('unlocks Ch 2 C & Build Guide sections (header guards, split compile/link T/U/t, -O2 & volatile) progressively', () => {
    // Locked on 1-4
    expect(registry.getManualSection('c-header-guards', '1-4')?.unlocked).toBe(false);
    expect(registry.getManualSection('c-hal-headers', '1-4')?.unlocked).toBe(false);
    expect(registry.getManualSection('c-volatile-o2', '1-4')?.unlocked).toBe(false);

    // 2-1 unlocks c-header-guards and keeps c-build-stage-2 unlocked
    expect(registry.getManualSection('c-build-stage-2', '2-1')?.unlocked).toBe(true);
    expect(registry.getManualSection('c-header-guards', '2-1')?.unlocked).toBe(true);
    expect(registry.getManualSection('c-hal-headers', '2-1')?.unlocked).toBe(false);

    // 2-2 unlocks c-hal-headers (T/U/t symbols)
    const halSec = registry.getManualSection('c-hal-headers', '2-2');
    expect(halSec?.unlocked).toBe(true);
    expect(halSec?.paragraphs.join(' ')).toMatch(/static|extern/);

    // b1 unlocks c-volatile-o2
    const o2Sec = registry.getManualSection('c-volatile-o2', 'b1');
    expect(o2Sec?.unlocked).toBe(true);
    expect(o2Sec?.paragraphs.join(' ')).toContain('volatile');
  });

  it('provides stage 2-1, 2-2, and b1 definitions with starterFiles, functionStub, briefing, and 3-tier hints', () => {
    for (const id of ['2-1', '2-2', 'b1']) {
      const stage = registry.getStage(id);
      expect(stage).toBeDefined();
      expect(Object.keys(stage!.starterFiles).length).toBeGreaterThanOrEqual(2);
      expect(stage!.functionStub.length).toBeGreaterThan(10);
      expect(stage!.briefing.summary.length).toBeGreaterThan(20);
      expect(stage!.checklist.length).toBeGreaterThanOrEqual(3);
      const hints = registry.getHints(id);
      expect(hints).toHaveLength(3);
      expect(hints.every((h) => h.penalty === 0)).toBe(true);
    }
  });

  it('provides IRQ_CTRL (0x4000_4000) Datasheet registers, bitfields, and C vector table guide unlocked from 2-3', () => {
    expect(registry.getManualSection('mcu-irq-ctrl', '1-1')?.unlocked).toBe(false);

    const irqSec = registry.getManualSection('mcu-irq-ctrl', '2-3');
    expect(irqSec?.unlocked).toBe(true);
    expect(irqSec?.registers?.map((r) => r.name)).toEqual(['IER', 'IPR', 'PRIO0', 'GIE']);
    const ipr = irqSec?.registers?.find((r) => r.name === 'IPR');
    expect(ipr?.access).toBe('R/W1C');
    expect(ipr?.address).toBe('0x4000_4004');
    const codeText = (irqSec?.codeExamples ?? []).map((e) => e.code).join('\n');
    expect(codeText).toContain('ISR_TIM0');
    expect(codeText).toContain('ISR_ADC0');
    expect(codeText).toContain('__enable_irq');
    expect(codeText).toContain('__disable_irq');
  });

  it('provides playable ch2-cert (2-5) definition, unlocks 3-1 after ch2-cert clear without requiring b1', () => {
    const cert2 = registry.getStage('ch2-cert');
    expect(cert2).toBeDefined();
    expect(cert2!.id).toBe('ch2-cert');
    expect(cert2!.title).toContain('2-5');
    expect(registry.getStage('2-5')?.id).toBe('ch2-cert');
    expect(registry.getHints('ch2-cert')).toHaveLength(3);
    expect(registry.getPlayableStageIds()).toContain('ch2-cert');

    const treeAfterCert2 = registry.getTechTree({
      '1-1': { status: 'cleared' },
      '1-2': { status: 'cleared' },
      '1-3': { status: 'cleared' },
      '1-4': { status: 'cleared' },
      'ch1-cert': { status: 'cleared' },
      '2-1': { status: 'cleared' },
      '2-2': { status: 'cleared' },
      '2-3': { status: 'cleared' },
      '2-4': { status: 'cleared' },
      'ch2-cert': { status: 'cleared' },
    });

    const nodeCh2Cert = treeAfterCert2.chapters[2].nodes.find((n) => n.id === 'ch2-cert');
    const node31 = treeAfterCert2.chapters[3].nodes.find((n) => n.id === '3-1');
    expect(nodeCh2Cert?.status).toBe('cleared');
    expect(nodeCh2Cert?.isCert).toBe(true);
    expect(node31?.requires).toEqual(['ch2-cert']);
  });

  it('completes all Ch 4~5 Reference Manual sections, 32-bit bitfields, 100% unlock progression, and Ch 4~5 deep-links', () => {
    // Locked before Ch 4
    expect(registry.getManualSection('mcu-exti', '3-3')?.unlocked).toBe(false);
    expect(registry.getManualSection('mcu-wdt', '3-3')?.unlocked).toBe(false);
    expect(registry.getManualSection('iec-fault-latch', '3-3')?.unlocked).toBe(false);
    expect(registry.getManualSection('evcc-safety-interlocks', '4-3')?.unlocked).toBe(false);
    expect(registry.getManualSection('evcc-ac-sequence', '5-2')?.unlocked).toBe(false);
    expect(registry.getManualSection('c-safety-isr-wdt', '3-3')?.unlocked).toBe(false);

    // Parallel Ch 4 stages (4-1, 4-2, 4-3) unlock Ch 4 safety manual sections
    for (const ch4Stage of ['4-1', '4-2', '4-3', 'ch4-cert'] as const) {
      expect(registry.getManualSection('mcu-exti', ch4Stage)?.unlocked).toBe(true);
      expect(registry.getManualSection('mcu-wdt', ch4Stage)?.unlocked).toBe(true);
      expect(registry.getManualSection('iec-fault-latch', ch4Stage)?.unlocked).toBe(true);
      expect(registry.getManualSection('c-safety-isr-wdt', ch4Stage)?.unlocked).toBe(true);
    }

    // Ch 5 + cleared bonus stages unlocks 100% of all Reference Manual tabs with zero locked (🔒) slots
    const allBonusCleared = {
      b1: { status: 'cleared' },
      b2: { status: 'cleared' },
      b3: { status: 'cleared' },
      b4: { status: 'cleared' },
      b5: { status: 'cleared' },
    } as const;
    for (const tab of registry.getManualTabs().filter((t) => t.id !== 'concepts')) {
      const sections = registry.getManualSectionsByTab(tab.id, 'ch8-cert', allBonusCleared);
      expect(sections.length).toBeGreaterThan(0);
      expect(sections.every((s) => s.unlocked && !s.title.includes('🔒'))).toBe(true);
    }

    // EXTI (0x4000_6000) & WDT (0x4000_7000) 32-bit bitfields
    const exti = registry.getManualSection('mcu-exti', '4-2');
    expect(exti?.registers?.map((r) => r.name)).toEqual(['CR', 'SR', 'IER']);
    expect(exti?.registers?.find((r) => r.name === 'SR')?.access).toBe('R/W1C');
    expect(exti?.registers?.find((r) => r.name === 'SR')?.address).toBe('0x4000_6004');

    const wdt = registry.getManualSection('mcu-wdt', '4-3');
    expect(wdt?.registers?.map((r) => r.name)).toEqual(['KR', 'PR', 'RLR', 'SR']);
    expect(wdt?.registers?.find((r) => r.name === 'KR')?.address).toBe('0x4000_7000');
    expect(wdt?.registers?.find((r) => r.name === 'SR')?.bitfields.some((b) => b.name === 'UNLOCKED')).toBe(true);

    // SYS->RST_SR WDT_FLAG, ADC0 CH2/CH3, IRQ_CTRL IRQ 2 (EXTI)
    const sys = registry.getManualSection('mcu-sys', '4-3');
    expect(sys?.registers?.[0].bitfields.some((b) => b.bits === '1' && b.name.includes('WDT_FLAG'))).toBe(true);

    const adc0 = registry.getManualSection('mcu-adc0', '4-2');
    const chSel = adc0?.registers?.find((r) => r.name === 'CR')?.bitfields.find((b) => b.bits === '3:0');
    expect(chSel?.description).toContain('CURRENT');
    expect(chSel?.description).toContain('TEMP');

    const irq = registry.getManualSection('mcu-irq-ctrl', '4-2');
    expect(irq?.registers?.find((r) => r.name === 'IER')?.bitfields.some((b) => b.bits === '2' && b.name.includes('EXTI'))).toBe(true);

    // All Ch 4~5 stage defaultManualSectionId & hint manualSectionIds resolve & unlock for that stage
    for (const stageId of ['4-1', '4-2', '4-3', 'ch4-cert', '5-1', 'ch5-cert'] as const) {
      const stage = registry.getStage(stageId)!;
      expect(stage.defaultManualSectionId).toBeDefined();
      expect(registry.resolveManualSection(stage.defaultManualSectionId!, stageId)?.unlocked).toBe(true);
      for (const hint of stage.hints) {
        if (hint.manualSectionId) {
          expect(registry.resolveManualSection(hint.manualSectionId, stageId)?.unlocked).toBe(true);
        }
      }
    }
    expect(registry.getStage('4-2')?.defaultManualSectionId).toBe('can-dbc-matrix');
    expect(registry.getStage('4-3')?.defaultManualSectionId).toBe('e2e-profile-5');
  });

  it('provides Ch 1~Ch 5 concept glossary with Stage 1-2 core terms unlocked, sequential unlock, stage filter, and 5-section fields', () => {
    const stage12Core = registry.getConceptEntries('1-2', 'stage');
    expect(stage12Core.length).toBeGreaterThanOrEqual(14);
    expect(stage12Core.every((c) => c.unlocked && c.stageIds.includes('1-2'))).toBe(true);

    const requiredStage12Titles = [
      'MMIO',
      'mcu.h',
      'HAL',
      'GPIO',
      'volatile',
      'BSRR',
      'RMW',
      '비트 마스킹',
      'EVSE',
      'S2 스위치',
      'HardFault',
      'Flash',
      'SRAM',
      '레지스터',
    ];
    for (const term of requiredStage12Titles) {
      expect(stage12Core.some((c) => c.title.includes(term))).toBe(true);
    }

    const allAt12 = registry.getConceptEntries('1-2', 'all');
    expect(allAt12.length).toBeGreaterThan(stage12Core.length);
    const uartConceptAt12 = allAt12.find((c) => c.id === 'concept-uart0');
    expect(uartConceptAt12).toBeDefined();
    expect(uartConceptAt12?.unlocked).toBe(false);
    expect(uartConceptAt12?.displayTitle).toContain('🔒');

    // Sequential unlock: 1-4 unlocks UART0 & header guards
    const uartConceptAt14 = registry.getConceptEntry('concept-uart0', '1-4');
    expect(uartConceptAt14?.unlocked).toBe(true);
    expect(uartConceptAt14?.displayTitle).not.toContain('🔒');

    // Ch 8 + cleared bonus stages unlocks 100% of concepts
    const allAtCh8 = registry.getConceptEntries('ch8-cert', 'all', {
      b1: { status: 'cleared' },
      b2: { status: 'cleared' },
      b3: { status: 'cleared' },
      b4: { status: 'cleared' },
      b5: { status: 'cleared' },
    });
    expect(allAtCh8.every((c) => c.unlocked && !c.displayTitle.includes('🔒'))).toBe(true);

    // Every concept has 5-section fields and valid relatedManualSectionId if set
    for (const c of allAtCh8) {
      expect(c.shortSummary.length).toBeGreaterThan(5);
      expect(c.analogy.length).toBeGreaterThan(5);
      expect(c.inGameContext.length).toBeGreaterThan(5);
      expect(c.example.length).toBeGreaterThan(5);
      if (c.relatedManualSectionId) {
        expect(registry.resolveManualSection(c.relatedManualSectionId, 'ch8-cert')).toBeDefined();
      }
    }
  });

  it('searches across all 4 tabs (manual sections + unlocked concepts) while excluding locked items', () => {
    const mmioResults = registry.searchManualAndConcepts('MMIO', '1-1');
    expect(mmioResults.sections.some((s) => s.id === 'mcu-memory-map')).toBe(true);
    expect(mmioResults.concepts.some((c) => c.id === 'concept-mmio')).toBe(true);

    // Locked at 1-1: UART0 must not appear in either sections or concepts
    const uartAt11 = registry.searchManualAndConcepts('UART0', '1-1');
    expect(uartAt11.sections.some((s) => s.id === 'mcu-uart0')).toBe(false);
    expect(uartAt11.concepts.some((c) => c.id === 'concept-uart0')).toBe(false);

    // Unlocked at 1-4: UART0 appears in both
    const uartAt14 = registry.searchManualAndConcepts('UART0', '1-4');
    expect(uartAt14.sections.some((s) => s.id === 'mcu-uart0')).toBe(true);
    expect(uartAt14.concepts.some((c) => c.id === 'concept-uart0')).toBe(true);
  });

  it('tokenizes inline concepts with stage unlock gating, first-occurrence-per-paragraph, longest-match, word boundaries, and inline code coexistence', () => {
    // 1. Stage unlock gating: UART0 and ADC0 are locked at 1-2, unlocked at 1-5
    const lockedSegments = registry.tokenizeInlineConcepts(
      'MMIO와 UART0 및 ADC0를 사용합니다.',
      '1-2',
    );
    expect(lockedSegments.filter((s) => s.type === 'term').map((s) => s.concept.id)).toEqual([
      'concept-mmio',
    ]);

    const unlockedSegments = registry.tokenizeInlineConcepts(
      'MMIO와 UART0 및 ADC0를 사용합니다.',
      '1-5',
    );
    expect(unlockedSegments.filter((s) => s.type === 'term').map((s) => s.concept.id)).toEqual([
      'concept-mmio',
      'concept-uart0',
      'concept-adc0',
    ]);

    // 2. First occurrence per paragraph/item for same concept ID (even via different pattern)
    const repeatedSegments = registry.tokenizeInlineConcepts(
      'MMIO로 Memory-Mapped I/O와 MMIO를 제어합니다.',
      '1-1',
    );
    const mmioTerms = repeatedSegments.filter(
      (s) => s.type === 'term' && s.concept.id === 'concept-mmio',
    );
    expect(mmioTerms).toHaveLength(1);
    expect(mmioTerms[0]?.text).toBe('MMIO');

    // 3. Longest pattern wins at same start position ('컨택터 코일' over '컨택터', 'Memory-Mapped I/O' over 'MMIO')
    const longestSegments = registry.tokenizeInlineConcepts(
      '컨택터 코일과 Memory-Mapped I/O를 확인합니다.',
      '1-1',
    );
    expect(longestSegments.filter((s) => s.type === 'term').map((s) => s.text)).toEqual([
      '컨택터 코일',
      'Memory-Mapped I/O',
    ]);

    // 4. Word boundaries for ASCII tokens (GPIO_DIR / GPIOD should NOT match GPIO, GPIO->BSRR matches both)
    const boundarySegments = registry.tokenizeInlineConcepts(
      'GPIO_DIR과 GPIOD는 제외되고 GPIO->BSRR만 매칭됩니다.',
      '1-1',
    );
    expect(boundarySegments.filter((s) => s.type === 'term').map((s) => s.text)).toEqual([
      'GPIO',
      'BSRR',
    ]);

    // 5. Coexistence with inline code (`...`) chips & budget sharing
    const codeSegments = registry.tokenizeInlineConcepts(
      '`volatile` 키워드와 `GPIO_DIR` 레지스터를 사용하며 volatile을 다시 쓰지 않습니다.',
      '1-1',
    );
    expect(codeSegments).toEqual([
      {
        type: 'code',
        text: 'volatile',
        concept: expect.objectContaining({ id: 'concept-volatile' }),
      },
      { type: 'text', text: ' 키워드와 ' },
      { type: 'code', text: 'GPIO_DIR' },
      { type: 'text', text: ' ' },
      {
        type: 'term',
        text: '레지스터',
        concept: expect.objectContaining({ id: 'concept-register' }),
      },
      { type: 'text', text: '를 사용하며 volatile을 다시 쓰지 않습니다.' },
    ]);
  });

  it('provides pointer-based C examples in mcu-gpio and unlocked C basics syntax guide from stage 0-1/1-1 with unified search', () => {
    const gpioSec = registry.getManualSection('mcu-gpio', '0-1');
    expect(gpioSec?.unlocked).toBe(true);
    expect(gpioSec?.codeExamples?.length).toBeGreaterThanOrEqual(1);
    const gpioCode = gpioSec?.codeExamples?.map((e) => e.code).join('\n') ?? '';
    expect(gpioCode).toContain('volatile uint32_t *');
    expect(gpioCode).toContain('0x40001000');

    const cGuideSections01 = registry.getManualSectionsByTab('c-guide', '0-1');
    const cBasics01 = cGuideSections01.find((s) => s.id === 'c-basics');
    expect(cBasics01).toBeDefined();
    expect(cBasics01?.unlocked).toBe(true);

    const cBasics11 = registry.getManualSection('c-basics', '1-1');
    expect(cBasics11?.unlocked).toBe(true);
    const cBasicsText = [cBasics11?.summary, ...(cBasics11?.paragraphs ?? []), ...(cBasics11?.codeExamples?.map((e) => e.code) ?? [])].join('\n');
    expect(cBasicsText).toContain('volatile uint32_t *');
    expect(cBasicsText).toContain('1u <<');
    expect(cBasicsText).toContain('|=');
    expect(cBasicsText).toContain('&= ~');

    const searchHits = registry.searchManualAndConcepts('1u << n', '0-1');
    expect(searchHits.sections.some((s) => s.id === 'c-basics')).toBe(true);
    const hexHits = registry.searchManualSections('16진수', '0-1');
    expect(hexHits.some((s) => s.id === 'c-basics')).toBe(true);
  });

  it('defines mcu-gpio as a pure 16-pin generic MCU spec without board part names and links to testbed-1-1', () => {
    const gpio = registry.getManualSection('mcu-gpio', '0-1');
    expect(gpio).toBeDefined();
    expect(gpio?.relatedSectionId).toBe('testbed-1-1');

    const linkedTestbed = registry.resolveManualSection(gpio!.relatedSectionId!, '0-1');
    expect(linkedTestbed?.id).toBe('testbed-1-1');
    expect(linkedTestbed?.title).toContain('Testbed I/O 및 핀 배정');

    const boardPartPattern = /S2_SWITCH|INLET_LOCK_CMD|STATUS_LED|FAULT_LED|INLET_LOCK_FB/i;
    expect(gpio!.summary).not.toMatch(boardPartPattern);
    for (const paragraph of gpio!.paragraphs) {
      expect(paragraph).not.toMatch(boardPartPattern);
    }
    for (const kw of gpio!.keywords) {
      expect(kw).not.toMatch(boardPartPattern);
    }
    for (const example of gpio!.codeExamples ?? []) {
      expect(example.label).not.toMatch(boardPartPattern);
      expect(example.code).not.toMatch(boardPartPattern);
    }

    const byReg = new Map(gpio!.registers?.map((r) => [r.name, r]));
    expect(Array.from(byReg.keys())).toEqual(['DIR', 'OUT', 'IN', 'BSRR']);

    for (const regName of ['DIR', 'OUT', 'IN'] as const) {
      const reg = byReg.get(regName)!;
      expect(reg.bitfields.map((b) => [b.bits, b.name])).toEqual([
        ['31:16', 'RESERVED'],
        ['15:0', `${regName}[15:0]`],
      ]);
      for (const bf of reg.bitfields) {
        expect(bf.name).not.toMatch(boardPartPattern);
        expect(bf.description).not.toMatch(boardPartPattern);
      }
    }

    const bsrr = byReg.get('BSRR')!;
    expect(bsrr.bitfields.map((b) => [b.bits, b.name])).toEqual([
      ['31:16', 'BR[15:0]'],
      ['15:0', 'BS[15:0]'],
    ]);
    for (const bf of bsrr.bitfields) {
      expect(bf.name).not.toMatch(boardPartPattern);
      expect(bf.description).not.toMatch(boardPartPattern);
    }
  });

  it('recommends bit_utils.h reuse in Ch 1 follow-up briefings/hints and syncs c-bitwise, mcu-gpio, and Concepts & Help with 1-1', () => {
    const stage12 = registry.getStage('1-2')!;
    const stage12Text = [
      stage12.briefing.summary,
      ...stage12.briefing.constraints,
      ...stage12.hints.map((h) => h.body),
    ].join('\n');
    expect(stage12Text).toContain('bit_utils.h');
    expect(stage12Text).toContain('reg_set_bit');
    expect(stage12Text).toContain('reg_write_bit');
    expect(stage12Text).toContain('BSRR');

    const stage13 = registry.getStage('1-3')!;
    const stage13Text = [
      stage13.briefing.summary,
      ...stage13.hints.map((h) => h.body),
    ].join('\n');
    expect(stage13Text).toContain('bit_utils.h');
    expect(stage13Text).toContain('reg_read_bit');

    const stage14 = registry.getStage('1-4')!;
    expect(stage14.hints.map((h) => h.body).join('\n')).toContain('reg_read_bit');

    const stage15 = registry.getStage('1-5')!;
    expect(stage15.hints.map((h) => h.body).join('\n')).toContain('reg_read_bit');

    const cBitwise = registry.getManualSection('c-bitwise', '1-1')!;
    const cBitwiseText = [
      cBitwise.summary,
      ...cBitwise.paragraphs,
      ...(cBitwise.codeExamples?.map((e) => e.code) ?? []),
    ].join('\n');
    expect(cBitwiseText).toContain('bit_utils.h');
    expect(cBitwiseText).toContain('static inline');
    expect(cBitwiseText).toContain('reg_set_bit');
    expect(cBitwiseText).toContain('reg_clear_bit');
    expect(cBitwiseText).toContain('reg_write_bit');
    expect(cBitwiseText).toContain('reg_read_bit');
    expect(cBitwiseText).toContain('const volatile uint32_t *');

    const mcuGpio = registry.getManualSection('mcu-gpio', '1-1')!;
    const mcuGpioText = [
      mcuGpio.summary,
      ...mcuGpio.paragraphs,
      ...(mcuGpio.codeExamples?.map((e) => e.code) ?? []),
    ].join('\n');
    expect(mcuGpioText).toContain('1-1 ~ 1-3');
    expect(mcuGpioText).toContain('bit_utils.h');

    const cPreprocess = registry.getManualSection('c-preprocess', '1-1')!;
    expect(cPreprocess.paragraphs.join('\n')).toContain('1-4');

    const linkerSymbols = registry.getManualSection('linker-symbols', '1-1')!;
    expect(linkerSymbols.paragraphs.join('\n')).toContain('1-2');

    const concepts11 = registry.getConceptEntries('1-1');
    const bitmaskConcept = concepts11.find((c) => c.id === 'concept-bitmask');
    expect(bitmaskConcept?.stageIds).toContain('1-1');
    const staticInlineConcept = concepts11.find((c) => c.id === 'concept-static-inline');
    expect(staticInlineConcept?.unlocked).toBe(true);
    expect(staticInlineConcept?.unlockedFromStage).toBe('1-1');
  });

  it('relaxes 1-5/ADC0 float wording and provides NXP S32K FPU comparison manual, concepts, and B3 briefing without answer code', () => {
    const registry = new CurriculumRegistry();

    const adc0 = registry.getManualSection('mcu-adc0', '1-5')!;
    const adc0Text = adc0.paragraphs.join('\n');
    expect(adc0Text).not.toContain('금지');
    expect(adc0Text).toContain('Soft-Float');

    const stage15 = registry.getStage('1-5')!;
    expect(stage15.briefing.constraints.join('\n')).not.toContain('금지');
    expect(stage15.briefing.constraints.join('\n')).toContain('Soft-Float');

    const fpuGuide = registry.getManualSection('c-fpu-guide', 'b3')!;
    expect(fpuGuide.unlocked).toBe(true);
    expect(fpuGuide.unlockedFromStage).toBe('1-5');
    const softFloatAt15 = registry.getConceptEntry('concept-soft-float', '1-5')!;
    expect(softFloatAt15.unlocked).toBe(true);
    expect(softFloatAt15.relatedManualSectionId).toBeTruthy();
    expect(
      registry.resolveManualSection(softFloatAt15.relatedManualSectionId!, '1-5')?.unlocked,
    ).toBe(true);
    const fpuText = [...fpuGuide.paragraphs, fpuGuide.summary].join('\n');
    expect(fpuText).toContain('S32K11x');
    expect(fpuText).toContain('S32K14x');
    expect(fpuText).toContain('CPACR');
    expect(fpuText).toContain('mstatus.FS');
    expect(fpuText).toContain('ISR Stacking');
    expect(fpuText).toContain('-Wdouble-promotion');
    expect(fpuText).toContain('NaN');

    const b3Concepts = registry.getConceptEntries('b3');
    for (const id of [
      'concept-soft-float',
      'concept-rv32f',
      'concept-double-promotion',
      'concept-fpu-isr-stacking',
      'concept-nan-safety',
    ]) {
      const entry = b3Concepts.find((c) => c.id === id);
      expect(entry?.unlocked).toBe(true);
      expect(entry?.relatedManualSectionId).toBe('c-fpu-guide');
    }

    const b3 = registry.getStage('b3')!;
    expect(b3.chapterId).toBe('ch4');
    expect(b3.hints).toHaveLength(3);
    for (const hint of b3.hints) {
      expect(hint.penalty).toBe(0);
      expect(hint.body).not.toContain('0.85f');
      expect(hint.body).not.toContain('0.15f');
    }
  });

  it('provides Stage 1-1 static inline guide section, links concept-static-inline, and cross-references from c-bitwise and 1-1 hints', () => {
    const registry = new CurriculumRegistry();

    const sec01 = registry.getManualSection('c-static-inline', '0-1');
    expect(sec01?.unlocked).toBe(false);

    const sec11 = registry.getManualSection('c-static-inline', '1-1')!;
    expect(sec11).toBeDefined();
    expect(sec11.unlocked).toBe(true);
    expect(sec11.unlockedFromStage).toBe('1-1');
    expect(sec11.tabId).toBe('c-guide');

    const secText = [
      sec11.summary,
      ...sec11.paragraphs,
      ...(sec11.codeExamples?.map((e) => `${e.label}\n${e.code}`) ?? []),
    ].join('\n');
    expect(secText).toContain('static');
    expect(secText).toContain('inline');
    expect(secText).toMatch(/Duplicate Symbol|중복 정의/);
    expect(secText).toContain('#define');
    expect(secText).toContain('Flash');
    expect(secText).not.toContain('*reg |=');
    expect(secText).not.toContain('*reg &= ~');

    const searchRes = registry.searchManualAndConcepts('static inline', '1-1');
    expect(searchRes.sections.some((s) => s.id === 'c-static-inline')).toBe(true);
    expect(searchRes.concepts.some((c) => c.id === 'concept-static-inline')).toBe(true);

    const staticInlineConcept = registry
      .getConceptEntries('1-1')
      .find((c) => c.id === 'concept-static-inline')!;
    expect(staticInlineConcept).toBeDefined();
    expect(staticInlineConcept.relatedManualSectionId).toBe('c-static-inline');
    expect(staticInlineConcept.shortSummary).toContain('static');
    expect(staticInlineConcept.shortSummary).toContain('inline');

    const cBitwise = registry.getManualSection('c-bitwise', '1-1')!;
    expect(cBitwise.paragraphs.join('\n')).toContain('1-1. static inline');

    const stage11 = registry.getStage('1-1')!;
    expect(stage11.hints[0].manualSectionId).toBe('c-bitwise');
    expect(stage11.hints[0].body).toContain('static inline');
  });

  it('defines initialEditorFile for multi-file/module stages and resolves fallback paths safely', () => {
    const expectedInitialFiles: Record<string, string> = {
      '1-1': 'include/bit_utils.h',
      '2-1': 'include/hal/board_defs.h',
      '2-2': 'include/hal_status.h',
      b1: 'src/b1_volatile.c',
      '2-3': 'src/tim0_hal.c',
      '2-4': 'src/cp_adc_sync.c',
      '3-1': 'include/make_lab.h',
      b2: 'include/b2_sram_lab.h',
      b3: 'src/b3_filter_lab.c',
    };

    for (const [stageId, expectedPath] of Object.entries(expectedInitialFiles)) {
      const stage = registry.getStage(stageId);
      expect(stage, `stage ${stageId} must exist`).toBeDefined();
      expect(stage!.initialEditorFile).toBe(expectedPath);
      expect(
        Object.prototype.hasOwnProperty.call(stage!.starterFiles, expectedPath),
        `stage ${stageId} starterFiles must include ${expectedPath}`,
      ).toBe(true);
    }

    // Default stages omit initialEditorFile and resolve to src/main.c
    const stage01 = registry.getStage('0-1')!;
    expect(stage01.initialEditorFile).toBeUndefined();
    expect(
      resolveStageInitialFilePath(stage01, [{ path: 'include/bit_utils.h' }, { path: 'src/main.c' }]),
    ).toBe('src/main.c');

    // Uses stage.initialEditorFile when present in playerFiles
    const stage11 = registry.getStage('1-1')!;
    expect(
      resolveStageInitialFilePath(stage11, [{ path: 'src/main.c' }, { path: 'include/bit_utils.h' }]),
    ).toBe('include/bit_utils.h');

    // Falls back to src/main.c when stage.initialEditorFile was deleted/renamed
    expect(
      resolveStageInitialFilePath(stage11, [{ path: 'src/main.c' }, { path: 'include/custom.h' }]),
    ).toBe('src/main.c');

    // Falls back to first VFS file when both initialEditorFile and src/main.c are missing
    expect(
      resolveStageInitialFilePath(stage11, [{ path: 'include/custom.h' }, { path: 'src/app.c' }]),
    ).toBe('include/custom.h');

    // Falls back to src/main.c when playerFiles is empty
    expect(resolveStageInitialFilePath(stage11, [])).toBe('src/main.c');
  });

  it('includes valid Mermaid stateDiagram-v2 diagrams on iec-cp-states, iec-fault-latch, and evcc-safety-interlocks', () => {
    const targets: Array<{ sectionId: string; stageId: string; requiredTokens: string[] }> = [
      {
        sectionId: 'iec-cp-states',
        stageId: '3-2',
        requiredTokens: ['stateDiagram-v2', 'StateA', 'StateB', 'StateC', 'StateE'],
      },
      {
        sectionId: 'iec-fault-latch',
        stageId: '4-1',
        requiredTokens: ['stateDiagram-v2', 'Tier1TempFault', 'Tier2FaultLatch'],
      },
      {
        sectionId: 'evcc-safety-interlocks',
        stageId: '5-1',
        requiredTokens: ['stateDiagram-v2', 'SafeIdle', 'Charging', 'EmergencyCut'],
      },
    ];

    for (const target of targets) {
      const section = registry.getManualSection(target.sectionId, target.stageId);
      expect(section, `${target.sectionId} must exist`).toBeDefined();
      expect(section!.unlocked).toBe(true);
      expect(section!.mermaidDiagrams?.length ?? 0).toBeGreaterThanOrEqual(1);
      const code = section!.mermaidDiagrams![0]!.code;
      for (const token of target.requiredTokens) {
        expect(code).toContain(token);
      }
    }
  });

  it('uses pseudocode/structural guidance instead of copy-pasteable C solution code in Tier 3 hints for 1-5 through 2-4', () => {
    const targetStages = ['1-5', 'ch1-cert', '2-1', '2-2', 'b1', '2-3', '2-4'] as const;
    const forbiddenPatterns: RegExp[] = [
      /void\s+ISR_TIM0\s*\(/,
      /void\s+ISR_ADC0\s*\(/,
      /void\s+tim0_init_pwm_1khz\s*\(/,
      /void\s+tim0_set_dc_mode\s*\(/,
      /void\s+cp_adc_sync_init\s*\(/,
      /uint32_t\s+hal_status_get_count\s*\(\s*void\s*\)\s*\{/,
      /while\s*\(\s*\(ADC0->SR\s*&\s*1\)\s*==\s*0\s*\)\s*\{\}/,
      /if\s*\(\s*pass\s*\)\s*\{\s*gpio_set_status_led/,
      /volatile\s+uint32_t\s*\*cycle_lo\s*=\s*\(volatile\s+uint32_t\s*\*\)/,
      /ADC0->CR\s*=\s*\(1u\s*<<\s*6\)\s*\|\s*\(1u\s*<<\s*5\)/,
    ];

    for (const stageId of targetStages) {
      const hints = registry.getHints(stageId);
      expect(hints, `stage ${stageId} must have 3 hints`).toHaveLength(3);
      const tier3 = hints[2]!;
      expect(tier3.tier).toBe(3);
      expect(tier3.penalty).toBe(0);
      expect(tier3.body.trim().length).toBeGreaterThan(20);
      for (const pattern of forbiddenPatterns) {
        expect(tier3.body, `stage ${stageId} Tier 3 hint must not expose ${pattern}`).not.toMatch(
          pattern,
        );
      }
    }
  });

  it('documents INT32_MIN(-2147483648) signed overflow avoidance in C & Build Guide', () => {
    const section = registry.getManualSection('c-build-stage-2', '1-4');
    expect(section).toBeDefined();
    expect(section!.unlocked).toBe(true);
    const combined = [
      ...section!.paragraphs,
      ...(section!.codeExamples ?? []).map((e) => `${e.label}\n${e.code}`),
    ].join('\n');
    expect(combined).toContain('INT32_MIN');
    expect(combined).toContain('-2147483648');
    expect(combined).toContain('uint32_t');
  });

  it('uses accurate filenames and titles across ch2-cert hint, testbed-1-1, and ch4', () => {
    const ch2CertTier3 = registry.getHints('ch2-cert')[2];
    expect(ch2CertTier3?.body).toContain('include/tim0_hal.h');
    expect(ch2CertTier3?.body).toContain('src/tim0_hal.c');
    expect(ch2CertTier3?.body).toContain('include/cp_adc_sync.h');
    expect(ch2CertTier3?.body).toContain('src/cp_adc_sync.c');

    const testbedSec = registry.getManualSection('testbed-1-1', '0-1');
    expect(testbedSec?.title).toBe('1. Testbed I/O 및 핀 배정');

    const tree = registry.getTechTree({});
    const ch4 = tree.chapters.find((c) => c.id === 'ch4');
    expect(ch4?.title).toBe('Chapter 4. 차량 CAN-FD · AUTOSAR E2E Profile 5');
  });

  it('loads Reference Manual data from its own standalone module decoupled from stage definitions', async () => {
    const manualMod = await import('../../src/core/curriculum/referenceManualData');
    expect(manualMod.MANUAL_TABS.map((t) => t.id)).toEqual(['mcu', 'iec', 'c-guide', 'concepts']);
    expect(manualMod.MANUAL_SECTION_ALIASES).toMatchObject({
      'memory-map': 'mcu-memory-map',
      'iec-cp-pp': 'iec-cp-states',
    });
    expect(manualMod.MANUAL_SECTIONS.length).toBeGreaterThan(0);
    const registryIds = manualMod.MANUAL_TABS.flatMap((tab) =>
      registry.getManualSectionsByTab(tab.id).map((s) => s.id),
    );
    expect(new Set(manualMod.MANUAL_SECTIONS.map((s) => s.id))).toEqual(new Set(registryIds));
    expect(manualMod.MANUAL_SECTIONS).toHaveLength(registryIds.length);
  });
});
