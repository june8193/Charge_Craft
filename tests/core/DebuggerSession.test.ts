import { describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { resolveLocationToAddresses } from '../../src/core/build/ElfParser';
import { SYSTEM_OVERLAY_FILES } from '../../src/core/starter/systemOverlay';
import { SimulationLoopController } from '../../src/core/simulation/SimulationLoopController';
import {
  formatWatchValue,
  SimulationSession,
} from '../../src/core/simulation/SimulationSession';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';

async function compileC(mainC: string) {
  const vfs = new WorkspaceVfs({
    overlayFiles: SYSTEM_OVERLAY_FILES,
    playerFiles: [{ path: 'src/main.c', content: mainC, mtimeSeq: 1 }],
  });
  const engine = new BuildEngine(new NativeCompilerToolchain());
  const result = await engine.build(vfs);
  if (!result.ok) {
    throw new Error(`Build failed: ${result.rawLog}`);
  }
  return result.elf;
}

describe('SimulationSession Step Debugger, Breakpoints & Watch', () => {
  it('resolves .debug_line file:line, pauses at breakpoint during Lockstep execution, and steps 1 cycle on stepInstruction', async () => {
    const source = [
      '#include <stdint.h>',
      '#define GPIO_DIR (*(volatile uint32_t *)0x40001000u)',
      '#define GPIO_OUT (*(volatile uint32_t *)0x40001004u)',
      '',
      'int main(void) {',
      '  GPIO_DIR = 0x7u;', // line 6
      '  GPIO_OUT = 0x2u;', // line 7
      '  GPIO_OUT = 0x4u;', // line 8
      '  return 0;',        // line 9
      '}',
    ].join('\n');

    const elf = await compileC(source);
    const addrs = resolveLocationToAddresses(elf.lineTable, 'src/main.c', 7);
    expect(addrs.length).toBeGreaterThan(0);

    const session = new SimulationSession();
    session.loadElf(elf);
    session.setBreakpoints([{ file: 'src/main.c', line: 7 }]);

    const bpOutcome = session.step(10_000);
    expect(bpOutcome.status).toBe('paused');
    expect(bpOutcome.stopReason).toBe('breakpoint');

    const snapAtBp = session.getSnapshot();
    expect(snapAtBp.location?.line).toBe(7);
    expect(snapAtBp.gpioDir).toBe(0x7);
    // Line 7 (GPIO_OUT = 0x2u) has not executed yet because we paused at its entry PC
    expect(snapAtBp.gpioOut).toBe(0x0);

    // Instruction step executes exactly 1 cycle in Lockstep
    const instrOutcome = session.stepInstruction();
    expect(instrOutcome.cyclesExecuted).toBe(1);
    expect(session.getSnapshot().cycleCount).toBe(snapAtBp.cycleCount + 1);
  });

  it('supports Source Step Into, Source Step Over, and Continue via SimulationSession and SimulationLoopController', async () => {
    const source = [
      '#include <stdint.h>',
      '#define GPIO_DIR (*(volatile uint32_t *)0x40001000u)',
      '#define GPIO_OUT (*(volatile uint32_t *)0x40001004u)',
      '',
      '__attribute__((noinline)) void write_out(uint32_t val) {', // line 5
      '  GPIO_OUT = val;',                                          // line 6
      '}',                                                          // line 7
      '',
      'int main(void) {',
      '  GPIO_DIR = 0x7u;', // line 10
      '  write_out(0x2u);', // line 11
      '  write_out(0x4u);', // line 12
      '  return 0;',        // line 13
      '}',
    ].join('\n');

    const elf = await compileC(source);
    const session = new SimulationSession();
    session.loadElf(elf);
    session.setBreakpoints([{ file: 'src/main.c', line: 11 }]);

    // Run until line 11
    const bp1 = session.step(10_000);
    expect(bp1.status).toBe('paused');
    expect(session.getSnapshot().location?.line).toBe(11);

    // Step Over line 11 -> should land on line 12 with GPIO_OUT == 0x2
    const overOutcome = session.stepOver();
    expect(overOutcome.status).toBe('paused');
    expect(overOutcome.cyclesExecuted).toBeGreaterThan(1);
    const snapAfterOver = session.getSnapshot();
    expect(snapAfterOver.location?.line).toBe(12);
    expect(snapAfterOver.gpioOut).toBe(0x2);

    // Step Into line 12 -> should enter write_out (line 5 or 6)
    const intoOutcome = session.stepInto();
    expect(intoOutcome.status).toBe('paused');
    const snapAfterInto = session.getSnapshot();
    expect(snapAfterInto.location?.line).toBeGreaterThanOrEqual(5);
    expect(snapAfterInto.location?.line).toBeLessThanOrEqual(6);

    // Also test SimulationLoopController breakpoint stop + step commands
    const controller = new SimulationLoopController();
    controller.handleCommand({ type: 'load_elf', elf });
    controller.handleCommand({
      type: 'set_breakpoints',
      breakpoints: [{ file: 'src/main.c', line: 11 }],
    });
    controller.handleCommand({ type: 'run' });
    expect(controller.isRunning()).toBe(true);

    const frame = controller.tickFrame(16);
    expect(frame.snapshot.status).toBe('paused');
    expect(controller.isRunning()).toBe(false);
    expect(frame.snapshot.location?.line).toBe(11);

    const overFrame = controller.handleCommand({ type: 'step_over' });
    expect(overFrame.snapshot.status).toBe('paused');
    expect(overFrame.snapshot.location?.line).toBe(12);
  });

  it('extracts .symtab global variables and formats 1/2/4-byte scalars (uint/int/hex) and >4-byte dumps', async () => {
    const source = [
      '#include <stdint.h>',
      'volatile uint8_t g_byte = 0xFEu;',
      'volatile int16_t g_signed = -12;',
      'volatile uint32_t g_counter = 0x12345678u;',
      'volatile uint8_t g_buf[6] = {1, 2, 3, 4, 5, 6};',
      '',
      'int main(void) {',
      '  g_counter = g_counter + 1u;', // line 8
      '  g_buf[0] = 0xAAu;',           // line 9
      '  return 0;',                   // line 10
      '}',
    ].join('\n');

    const elf = await compileC(source);
    const session = new SimulationSession();
    session.loadElf(elf);
    session.setBreakpoints([{ file: 'src/main.c', line: 10 }]);
    session.step(10_000);

    const vars = session.getWatchVariables();
    const byName = new Map(vars.map((v) => [v.name, v]));

    const vByte = byName.get('g_byte');
    expect(vByte).toBeDefined();
    expect(vByte!.size).toBe(1);
    expect(formatWatchValue(vByte!, 'uint')).toBe('254');
    expect(formatWatchValue(vByte!, 'int')).toBe('-2');
    expect(formatWatchValue(vByte!, 'hex')).toBe('0xfe');

    const vSigned = byName.get('g_signed');
    expect(vSigned).toBeDefined();
    expect(vSigned!.size).toBe(2);
    expect(formatWatchValue(vSigned!, 'int')).toBe('-12');
    expect(formatWatchValue(vSigned!, 'uint')).toBe('65524');
    expect(formatWatchValue(vSigned!, 'hex')).toBe('0xfff4');

    const vCounter = byName.get('g_counter');
    expect(vCounter).toBeDefined();
    expect(vCounter!.size).toBe(4);
    expect(formatWatchValue(vCounter!, 'hex')).toBe('0x12345679');

    const vBuf = byName.get('g_buf');
    expect(vBuf).toBeDefined();
    expect(vBuf!.size).toBe(6);
    expect(vBuf!.isScalar).toBe(false);
    expect(formatWatchValue(vBuf!, 'hex')).toBe('aa 02 03 04 05 06');
  });

  it('supports 4-byte float and 8-byte double IEEE-754 watch formatting including NaN, Inf, and -0.0', async () => {
    const source = [
      'volatile float g_flt = 0.85f;',
      'volatile double g_dbl = 3.141592653589793;',
      'int main(void) {',
      '  g_flt = g_flt + 0.0f;',
      '  return 0;',
      '}',
    ].join('\n');

    const elf = await compileC(source);
    const session = new SimulationSession();
    session.loadElf(elf);
    session.step(10_000);

    const vars = session.getWatchVariables();
    const byName = new Map(vars.map((v) => [v.name, v]));

    const vFlt = byName.get('g_flt');
    expect(vFlt).toBeDefined();
    expect(vFlt!.size).toBe(4);
    expect(vFlt!.isScalar).toBe(true);
    expect(formatWatchValue(vFlt!, 'float')).toBe('0.85');

    const vDbl = byName.get('g_dbl');
    expect(vDbl).toBeDefined();
    expect(vDbl!.size).toBe(8);
    expect(vDbl!.isScalar).toBe(true);
    expect(formatWatchValue(vDbl!, 'double')).toBe('3.141592653589793');

    const f32Bytes = (val: number) => {
      const buf = new ArrayBuffer(4);
      new DataView(buf).setFloat32(0, val, true);
      return [...new Uint8Array(buf)];
    };
    const f64Bytes = (val: number) => {
      const buf = new ArrayBuffer(8);
      new DataView(buf).setFloat64(0, val, true);
      return [...new Uint8Array(buf)];
    };

    expect(
      formatWatchValue(
        { name: 'f_neg_zero', address: 0x20000000, size: 4, rawBytes: f32Bytes(-0.0), isScalar: true },
        'float',
      ),
    ).toBe('-0.0');
    expect(
      formatWatchValue(
        { name: 'f_nan', address: 0x20000000, size: 4, rawBytes: f32Bytes(Number.NaN), isScalar: true },
        'float',
      ),
    ).toBe('NaN');
    expect(
      formatWatchValue(
        { name: 'f_inf', address: 0x20000000, size: 4, rawBytes: f32Bytes(Number.POSITIVE_INFINITY), isScalar: true },
        'float',
      ),
    ).toBe('Inf');
    expect(
      formatWatchValue(
        { name: 'f_ninf', address: 0x20000000, size: 4, rawBytes: f32Bytes(Number.NEGATIVE_INFINITY), isScalar: true },
        'float',
      ),
    ).toBe('-Inf');

    expect(
      formatWatchValue(
        { name: 'd_neg_zero', address: 0x20000000, size: 8, rawBytes: f64Bytes(-0.0), isScalar: true },
        'double',
      ),
    ).toBe('-0.0');
    expect(
      formatWatchValue(
        { name: 'd_nan', address: 0x20000000, size: 8, rawBytes: f64Bytes(Number.NaN), isScalar: true },
        'double',
      ),
    ).toBe('NaN');
    expect(
      formatWatchValue(
        { name: 'd_inf', address: 0x20000000, size: 8, rawBytes: f64Bytes(Number.POSITIVE_INFINITY), isScalar: true },
        'double',
      ),
    ).toBe('Inf');
  });
});
