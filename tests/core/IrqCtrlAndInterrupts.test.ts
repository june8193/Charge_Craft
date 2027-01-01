import { describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import {
  FLASH_BASE,
  IRQ_CTRL_BASE,
  IRQ_CTRL_GIE_OFFSET,
  IRQ_CTRL_IER_OFFSET,
  IRQ_CTRL_IPR_OFFSET,
  IRQ_CTRL_PRIO0_OFFSET,
  IRQ_NUM_ADC0,
  IRQ_NUM_TIM0,
} from '../../src/core/simulation/MemoryMap';
import { buildLiveMmioRegisterMap } from '../../src/core/simulation/MmioBitfields';
import {
  createMmioRegisterBlock,
  MMIO_REGISTER_INDEX,
} from '../../src/core/simulation/MmioRegisterCatalog';
import { PeripheralBus } from '../../src/core/simulation/Peripherals';
import { Rv32imCore } from '../../src/core/simulation/Rv32imCore';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import {
  BUILD_STAGE_2_OVERLAY_FILES,
  SYSTEM_OVERLAY_FILES,
} from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';

describe('IRQ_CTRL Peripheral & Priority Evaluation', () => {
  it('registers IRQ_CTRL (0x4000_4000) with IER, IPR (RW1C), PRIO0, GIE and evaluates priority', () => {
    const bus = new PeripheralBus();

    // Reset state: all 0
    expect(bus.read32(IRQ_CTRL_BASE + IRQ_CTRL_IER_OFFSET)).toEqual({ ok: true, value: 0 });
    expect(bus.read32(IRQ_CTRL_BASE + IRQ_CTRL_IPR_OFFSET)).toEqual({ ok: true, value: 0 });
    expect(bus.read32(IRQ_CTRL_BASE + IRQ_CTRL_PRIO0_OFFSET)).toEqual({ ok: true, value: 0 });
    expect(bus.read32(IRQ_CTRL_BASE + IRQ_CTRL_GIE_OFFSET)).toEqual({ ok: true, value: 0 });

    // Enable IRQ 0 (TIM0) and IRQ 1 (ADC0), set PRIO0: TIM0=2, ADC0=1 (lower is higher priority)
    expect(bus.write32(IRQ_CTRL_BASE + IRQ_CTRL_IER_OFFSET, (1 << IRQ_NUM_TIM0) | (1 << IRQ_NUM_ADC0))).toBe(true);
    expect(bus.write32(IRQ_CTRL_BASE + IRQ_CTRL_PRIO0_OFFSET, (1 << 4) | 2)).toBe(true);

    // Raise both IRQs; GIE is 0 so nothing dispatches
    bus.raiseIrq(IRQ_NUM_TIM0);
    bus.raiseIrq(IRQ_NUM_ADC0);
    expect(bus.read32(IRQ_CTRL_BASE + IRQ_CTRL_IPR_OFFSET)).toEqual({ ok: true, value: 0b11 });
    expect(bus.getHighestPendingIrq(null)).toBeNull();

    // Enable GIE -> ADC0 (prio 1) wins over TIM0 (prio 2)
    expect(bus.write32(IRQ_CTRL_BASE + IRQ_CTRL_GIE_OFFSET, 1)).toBe(true);
    expect(bus.getHighestPendingIrq(null)).toEqual({ irq: IRQ_NUM_ADC0, priority: 1 });

    // If currently in prio 1, neither prio 1 nor prio 2 can preempt
    expect(bus.getHighestPendingIrq(1)).toBeNull();
    // If currently in prio 2, prio 1 CAN preempt
    expect(bus.getHighestPendingIrq(2)).toEqual({ irq: IRQ_NUM_ADC0, priority: 1 });

    // RW1C on IPR: writing 0 does NOT clear; writing 1 clears only that bit
    expect(bus.write32(IRQ_CTRL_BASE + IRQ_CTRL_IPR_OFFSET, 0)).toBe(true);
    expect(bus.read32(IRQ_CTRL_BASE + IRQ_CTRL_IPR_OFFSET)).toEqual({ ok: true, value: 0b11 });
    expect(bus.write32(IRQ_CTRL_BASE + IRQ_CTRL_IPR_OFFSET, 1 << IRQ_NUM_ADC0)).toBe(true);
    expect(bus.read32(IRQ_CTRL_BASE + IRQ_CTRL_IPR_OFFSET)).toEqual({ ok: true, value: 0b01 });

    // Now TIM0 (prio 2) is the highest pending IRQ
    expect(bus.getHighestPendingIrq(null)).toEqual({ irq: IRQ_NUM_TIM0, priority: 2 });

    // Equal priority tie-breaker: lower IRQ number wins
    expect(bus.write32(IRQ_CTRL_BASE + IRQ_CTRL_PRIO0_OFFSET, (3 << 4) | 3)).toBe(true);
    bus.raiseIrq(IRQ_NUM_ADC0);
    expect(bus.getHighestPendingIrq(null)).toEqual({ irq: IRQ_NUM_TIM0, priority: 3 });

    // Snapshot & MmioBitfields mapping
    const irqMmio = createMmioRegisterBlock();
    irqMmio[MMIO_REGISTER_INDEX.IRQ_CTRL_IER] = 0x03;
    irqMmio[MMIO_REGISTER_INDEX.IRQ_CTRL_IPR] = 0x01;
    irqMmio[MMIO_REGISTER_INDEX.IRQ_CTRL_PRIO0] = 0x12;
    irqMmio[MMIO_REGISTER_INDEX.IRQ_CTRL_GIE] = 0x01;
    const snap = {
      ...new SimulationSession().getSnapshot(),
      mmioRegisters: irqMmio,
    };
    const regMap = buildLiveMmioRegisterMap(snap);
    expect(regMap['0x4000_4000']).toBe(0x03);
    expect(regMap['0x4000_4004']).toBe(0x01);
    expect(regMap['0x4000_4008']).toBe(0x12);
    expect(regMap['0x4000_400C']).toBe(0x01);
  });

  it('preempts at instruction boundary on higher-priority IRQ, preserves PC/mcause across nesting, and restores on mret', () => {
    const bus = new PeripheralBus();
    const core = new Rv32imCore(bus);

    const flash = new Uint32Array(128);
    // Main @ 0x08000000:
    // +0x00: csrw mtvec, x1 (x1 will be 0x08000100)
    flash[0] = 0x30509073;
    // +0x04: addi x2, x0, 10
    flash[1] = 0x00a00113;
    // +0x08: addi x2, x2, 5
    flash[2] = 0x00510113;
    // +0x0c: ebreak
    flash[3] = 0x00100073;

    // Trap @ 0x08000100 (word index 0x40 = 64):
    // +0x100: csrr x3, mcause
    flash[64] = 0x342021f3;
    // +0x104: addi x4, x4, 1 (count ISR entries)
    flash[65] = 0x00120213;
    // +0x108: mret
    flash[66] = 0x30200073;

    core.loadSegment(FLASH_BASE, new Uint8Array(flash.buffer));
    core.reset(FLASH_BASE);
    core.regs[1] = FLASH_BASE + 0x100;

    // Execute csrw mtvec, x1 and first addi
    expect(core.step(2)).toEqual({ status: 'running', cyclesExecuted: 2 });
    expect(core.regs[2]).toBe(10);
    expect(core.pc).toBe(FLASH_BASE + 0x08);

    // Enable IRQ 0 (prio 2) and IRQ 1 (prio 0) and GIE=1, raise IRQ 0
    bus.write32(IRQ_CTRL_BASE + IRQ_CTRL_IER_OFFSET, 0b11);
    bus.write32(IRQ_CTRL_BASE + IRQ_CTRL_PRIO0_OFFSET, (0 << 4) | 2);
    bus.write32(IRQ_CTRL_BASE + IRQ_CTRL_GIE_OFFSET, 1);
    bus.raiseIrq(IRQ_NUM_TIM0);

    // Step 1 cycle -> preempts to 0x08000100 and executes csrr x3, mcause
    expect(core.step(1)).toEqual({ status: 'running', cyclesExecuted: 1 });
    expect(core.regs[3]).toBe((0x80000000 | IRQ_NUM_TIM0) >>> 0);
    expect(core.pc).toBe(FLASH_BASE + 0x104);

    // Raise higher-priority IRQ 1 (prio 0 < 2) while inside IRQ 0 handler!
    bus.raiseIrq(IRQ_NUM_ADC0);
    // Step 1 cycle -> preempts IRQ 0 handler to 0x08000100 and executes csrr x3, mcause for IRQ 1
    expect(core.step(1)).toEqual({ status: 'running', cyclesExecuted: 1 });
    expect(core.regs[3]).toBe((0x80000000 | IRQ_NUM_ADC0) >>> 0);
    expect(core.pc).toBe(FLASH_BASE + 0x104);

    // Clear both IPR bits so they don't re-trigger after mret
    bus.write32(IRQ_CTRL_BASE + IRQ_CTRL_IPR_OFFSET, 0b11);

    // Finish IRQ 1 (addi + mret) -> returns to IRQ 0 at 0x08000104
    expect(core.step(2)).toEqual({ status: 'running', cyclesExecuted: 2 });
    expect(core.regs[4]).toBe(1);
    expect(core.pc).toBe(FLASH_BASE + 0x104);

    // Finish IRQ 0 (addi + mret) -> returns to main at 0x08000008
    expect(core.step(2)).toEqual({ status: 'running', cyclesExecuted: 2 });
    expect(core.regs[4]).toBe(2);
    expect(core.pc).toBe(FLASH_BASE + 0x08);

    // Finish main (addi + ebreak)
    expect(core.step(2)).toEqual({ status: 'halted', cyclesExecuted: 2 });
    expect(core.regs[2]).toBe(15);

    // Executing mret outside an active IRQ should fault with illegal_instruction
    const faultCore = new Rv32imCore(bus);
    const faultFlash = new Uint32Array([0x30200073]); // mret
    faultCore.loadSegment(FLASH_BASE, new Uint8Array(faultFlash.buffer));
    faultCore.reset(FLASH_BASE);
    expect(faultCore.step(1)).toEqual({ status: 'fault', cyclesExecuted: 0 });
    expect(faultCore.getFaultState()?.kind).toBe('illegal_instruction');
  });

  it('links weak ISR_* symbols cleanly when undefined in both crt0 and crt0_verify', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const vfs = new WorkspaceVfs({
      overlayFiles: { ...SYSTEM_OVERLAY_FILES, ...BUILD_STAGE_2_OVERLAY_FILES },
      playerFiles: [
        {
          path: 'src/main.c',
          content: [
            '#include <stdbool.h>',
            '#include <mcu.h>',
            'void gpio_init_outputs(void) {}',
            'void gpio_set_status_led(bool on) { (void)on; }',
            'void gpio_set_fault_led(bool on) { (void)on; }',
            'void gpio_set_contactor_coil(bool on) { (void)on; }',
            'int main(void) {',
            '  __disable_irq();',
            '  __enable_irq();',
            '  return 0;',
            '}',
          ].join('\n'),
          mtimeSeq: 1,
        },
      ],
    });

    const buildRes = await engine.build(vfs);
    expect(buildRes.ok ? '' : buildRes.rawLog).toBe('');
    expect(buildRes.ok).toBe(true);

    const verifyRes = await engine.buildVerify(vfs, '1-2');
    expect(verifyRes.ok).toBe(true);
  });

  it('runs compiled C firmware with __enable_irq/__disable_irq critical section, weak ISR_* override, and nested priority preemption', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const vfs = new WorkspaceVfs({
      overlayFiles: { ...SYSTEM_OVERLAY_FILES, ...BUILD_STAGE_2_OVERLAY_FILES },
      playerFiles: [
        {
          path: 'src/main.c',
          content: [
            '#include <stdbool.h>',
            '#include <mcu.h>',
            '',
            'volatile uint32_t g_trace[8] = {0};',
            'volatile uint32_t g_trace_len = 0;',
            'volatile uint32_t g_tim0_entered = 0;',
            'volatile uint32_t g_tim0_proceed = 0;',
            'volatile uint32_t g_main_sum = 0;',
            '',
            'void ISR_TIM0(void) {',
            '  g_trace[g_trace_len++] = 1u;',
            '  g_tim0_entered = 1u;',
            '  while (g_tim0_proceed == 0u) {',
            '    /* wait for test harness to raise higher-priority ADC0 IRQ */',
            '  }',
            '  g_trace[g_trace_len++] = 3u;',
            '  IRQ_CTRL->IPR = (1u << 0);',
            '}',
            '',
            'void ISR_ADC0(void) {',
            '  g_trace[g_trace_len++] = 2u;',
            '  g_tim0_proceed = 1u;',
            '  IRQ_CTRL->IPR = (1u << 1);',
            '}',
            '',
            'int main(void) {',
            '  IRQ_CTRL->PRIO0 = (0u << 4) | 2u;',
            '  IRQ_CTRL->IER = (1u << 0) | (1u << 1);',
            '  __disable_irq();',
            '  for (volatile uint32_t i = 0; i < 20u; i++) {',
            '    g_main_sum += i;',
            '  }',
            '  __enable_irq();',
            '  for (volatile uint32_t i = 0; i < 40u; i++) {',
            '    g_main_sum += 1u;',
            '  }',
            '  return 0;',
            '}',
          ].join('\n'),
          mtimeSeq: 1,
        },
      ],
    });

    const buildRes = await engine.build(vfs);
    expect(buildRes.ok ? '' : buildRes.rawLog).toBe('');
    expect(buildRes.ok).toBe(true);
    if (!buildRes.ok) return;

    const session = new SimulationSession();
    session.loadElf(buildRes.elf);
    const readWatchByte = (name: string): number =>
      session.getWatchVariables().find((v) => v.name === name)?.rawBytes[0] ?? 0;

    // Step through crt0 and into main's __disable_irq() loop
    session.step(120);
    // Raise TIM0 while GIE == 0 -> must NOT preempt during critical section
    session.raiseIrq(IRQ_NUM_TIM0);
    session.step(30);
    expect(readWatchByte('g_tim0_entered')).toBe(0);

    // Run until main reaches __enable_irq() and enters ISR_TIM0
    for (let i = 0; i < 20; i++) {
      session.step(50);
      if (readWatchByte('g_tim0_entered') === 1) break;
    }
    expect(readWatchByte('g_tim0_entered')).toBe(1);

    // Now raise higher-priority ADC0 (prio 0 < TIM0 prio 2) -> must preempt ISR_TIM0!
    session.raiseIrq(IRQ_NUM_ADC0);
    session.step(3000);

    const snap = session.getSnapshot();
    expect(snap.status).toBe('halted');
    const traceLen = snap.watchVariables.find((v) => v.name === 'g_trace_len')?.rawBytes[0] ?? 0;
    expect(traceLen).toBe(3);

    const traceEntry = snap.watchVariables.find((v) => v.name === 'g_trace');
    expect(traceEntry).toBeDefined();
    // g_trace is uint32_t[8] in little-endian: [1, 2, 3]
    expect(traceEntry!.rawBytes.slice(0, 12)).toEqual([1, 0, 0, 0, 2, 0, 0, 0, 3, 0, 0, 0]);

    // Verify main() completed its sum accurately after returning from nested ISRs:
    // sum(0..19) = 190, + 40 = 230
    const mainSumBytes = snap.watchVariables.find((v) => v.name === 'g_main_sum')?.rawBytes ?? [];
    const mainSum = (mainSumBytes[0] ?? 0) | ((mainSumBytes[1] ?? 0) << 8);
    expect(mainSum).toBe(230);
  });
});
