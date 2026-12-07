import { describe, expect, it } from 'vitest';
import { RV32IM_BASE_FLAGS } from '../../src/core/build/BuildEngine';
import { parseElf32 } from '../../src/core/build/ElfParser';
import {
  IRQ_CTRL_BASE,
  IRQ_CTRL_GIE_OFFSET,
  IRQ_CTRL_IER_OFFSET,
  IRQ_CTRL_IPR_OFFSET,
  IRQ_NUM_TIM0,
  SRAM_BASE,
} from '../../src/core/simulation/MemoryMap';
import { PeripheralBus } from '../../src/core/simulation/Peripherals';
import { Rv32imCore } from '../../src/core/simulation/Rv32imCore';
import { SYSTEM_OVERLAY_FILES } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';

const RV32IMF_FLAGS = RV32IM_BASE_FLAGS.map((f) => (f === '-march=rv32im' ? '-march=rv32imf' : f));

function runElf(elfBytes: Uint8Array, maxCycles = 200_000, onStep?: (core: Rv32imCore, bus: PeripheralBus, cycle: number) => void) {
  const parsed = parseElf32(elfBytes);
  const bus = new PeripheralBus();
  const core = new Rv32imCore(bus);
  core.clearMemory();
  for (const seg of parsed.segments) {
    core.loadSegment(seg.paddr, seg.data);
  }
  core.reset(parsed.entryPoint);

  let totalCycles = 0;
  while (totalCycles < maxCycles && !core.halted) {
    const out = core.step(1);
    if (out.status === 'fault') {
      throw new Error(`CPU fault: ${core.faultKind} at pc=0x${core.faultPc.toString(16)}`);
    }
    totalCycles += out.cyclesExecuted;
    onStep?.(core, bus, totalCycles);
  }
  expect(core.halted).toBe(true);
  return { core, bus, parsed, totalCycles };
}

describe('RV32F Hardware FPU E2E & Preemptive ISR Context', () => {
  it('executes float with 1-cycle RV32F and falls back double to soft-float under -march=rv32imf -mabi=ilp32', async () => {
    const toolchain = new NativeCompilerToolchain();
    const floatSource = `
      #include <stdint.h>
      #include <math.h>
      volatile float in_mul = 0.85f;
      volatile float in_add = 0.5f;
      volatile float out_val = 0.0f;
      int main(void) {
        float acc = 1.25f;
        for (int i = 0; i < 20; i++) {
          acc = acc * in_mul + in_add;
        }
        out_val = sqrtf(acc);
        return 0;
      }
    `;
    const doubleSource = `
      #include <stdint.h>
      volatile double in_mul = 0.85;
      volatile double in_add = 0.5;
      volatile double out_val = 0.0;
      int main(void) {
        double acc = 1.25;
        for (int i = 0; i < 20; i++) {
          acc = acc * in_mul + in_add;
        }
        out_val = acc;
        return 0;
      }
    `;

    const buildWith = async (src: string, flags: readonly string[]) => {
      const vfs = new WorkspaceVfs({ overlayFiles: SYSTEM_OVERLAY_FILES });
      vfs.write('src/main.c', src);
      const files: Record<string, string> = {};
      for (const item of vfs.list()) {
        files[item.path] = item.content;
      }
      const res = await toolchain.runBuildPipeline({
        files,
        entrySourcePath: 'src/main.c',
        sourcePaths: ['src/main.c'],
        linkObjectPaths: ['build/src/main.o'],
        includeDirs: ['include'],
        extraFlags: ['-O2'],
        crt0Path: 'system/crt0.s',
        linkerScriptPath: 'system/linker.ld',
        includeDir: 'system/include',
        targetFlags: flags,
      });
      if (!res.ok || !res.elfBytes) {
        throw new Error(`Build failed: ${res.rawLog}`);
      }
      return { elfBytes: res.elfBytes, parsed: parseElf32(res.elfBytes) };
    };

    const floatHw = await buildWith(floatSource, RV32IMF_FLAGS);
    const floatSw = await buildWith(floatSource, RV32IM_BASE_FLAGS);
    const doubleMix = await buildWith(doubleSource, RV32IMF_FLAGS);

    const hwRun = runElf(floatHw.elfBytes);
    const swRun = runElf(floatSw.elfBytes);
    const dblRun = runElf(doubleMix.elfBytes);

    // HW RV32F float is dramatically faster and smaller than SW soft-float & double fallback
    expect(hwRun.totalCycles).toBeLessThan(swRun.totalCycles / 4);
    expect(hwRun.totalCycles).toBeLessThan(dblRun.totalCycles / 4);
    const textSizeOf = (parsed: ReturnType<typeof parseElf32>) =>
      parsed.sections.find((s) => s.name === '.text')?.size ?? 0;

    expect(textSizeOf(floatHw.parsed)).toBeLessThan(textSizeOf(floatSw.parsed));
    expect(textSizeOf(floatHw.parsed)).toBeLessThan(textSizeOf(doubleMix.parsed));

    // Verify float result stored in out_val matches expected (~1.8035)
    const outSym = floatHw.parsed.symbols.find((s) => s.name === 'out_val');
    expect(outSym).toBeDefined();
    const outBytes = hwRun.core.readMemoryBytes(outSym!.address, 4)!;
    const outFloat = new DataView(outBytes.buffer).getFloat32(0, true);
    expect(outFloat).toBeCloseTo(1.8035, 3);
  });

  it('preserves caller-saved FP registers and fcsr across preemptive ISR under -march=rv32imf', async () => {
    const toolchain = new NativeCompilerToolchain();
    const vfs = new WorkspaceVfs({ overlayFiles: SYSTEM_OVERLAY_FILES });
    vfs.write(
      'src/main.c',
      `
      #include <stdint.h>
      #define IRQ_IPR (*(volatile uint32_t *)0x${IRQ_CTRL_BASE.toString(16)} + 0)
      volatile uint32_t isr_count = 0;
      volatile float main_result = 0.0f;
      volatile uint32_t main_fcsr_before = 0;
      volatile uint32_t main_fcsr_after = 0;

      void ISR_TIM0(void) {
        // Clobber caller-saved FP registers and fflags (1.0f / 0.0f -> DZ=0x08, 1.0f / 3.0f -> NX=0x01)
        volatile float x = 1.0f;
        volatile float y = 3.0f;
        volatile float z = x / y;
        volatile float zero = 0.0f;
        volatile float inf = x / zero;
        (void)z;
        (void)inf;
        __asm__ volatile(
          "fmv.w.x ft0, zero\\n"
          "fmv.w.x ft1, zero\\n"
          "fmv.w.x fa0, zero\\n"
          "fmv.w.x fa1, zero\\n"
          "fmv.w.x ft11, zero\\n"
          ::: "ft0", "ft1", "fa0", "fa1", "ft11"
        );
        isr_count = isr_count + 1;
        *(volatile uint32_t *)0x${(IRQ_CTRL_BASE + IRQ_CTRL_IPR_OFFSET).toString(16)} = 1U;
      }

      int main(void) {
        // Set frm = 1 (RTZ) and fflags = 0x02 (UF) in fcsr = 0x22
        uint32_t fcsr_val = 0x22;
        __asm__ volatile("csrw fcsr, %0" :: "r"(fcsr_val));
        __asm__ volatile("csrr %0, fcsr" : "=r"(main_fcsr_before));

        // Load distinct values into caller-saved FP regs and loop so TIM0 ISR preempts mid-computation
        register float a __asm__("fa0") = 12.5f;
        register float b __asm__("ft0") = 3.5f;
        register float c __asm__("ft11") = 2.0f;
        __asm__ volatile("" : "+f"(a), "+f"(b), "+f"(c));

        for (volatile uint32_t i = 0; i < 400; i++) {
          __asm__ volatile("" : "+f"(a), "+f"(b), "+f"(c));
        }

        main_result = a * b + c; // 12.5 * 3.5 + 2.0 = 45.75
        __asm__ volatile("csrr %0, fcsr" : "=r"(main_fcsr_after));
        return 0;
      }
      `,
    );

    const files: Record<string, string> = {};
    for (const item of vfs.list()) {
      files[item.path] = item.content;
    }
    const res = await toolchain.runBuildPipeline({
      files,
      entrySourcePath: 'src/main.c',
      sourcePaths: ['src/main.c'],
      linkObjectPaths: ['build/src/main.o'],
      includeDirs: ['include'],
      extraFlags: ['-O1'],
      crt0Path: 'system/crt0.s',
      linkerScriptPath: 'system/linker.ld',
      includeDir: 'system/include',
      targetFlags: RV32IMF_FLAGS,
    });
    if (!res.ok || !res.elfBytes) {
      throw new Error(`Build failed: ${res.rawLog}`);
    }

    let irqRaised = false;
    const { core, parsed } = runElf(res.elfBytes, 100_000, (_core, bus, cycle) => {
      if (cycle === 100 && !irqRaised) {
        irqRaised = true;
        bus.write32(IRQ_CTRL_BASE + IRQ_CTRL_IER_OFFSET, 1 << IRQ_NUM_TIM0);
        bus.write32(IRQ_CTRL_BASE + IRQ_CTRL_GIE_OFFSET, 1);
        bus.raiseIrq(IRQ_NUM_TIM0);
      }
    });

    const readU32 = (name: string) => {
      const sym = parsed.symbols.find((s) => s.name === name)!;
      const bytes = core.readMemoryBytes(sym.address, 4)!;
      return new DataView(bytes.buffer).getUint32(0, true);
    };
    const readF32 = (name: string) => {
      const sym = parsed.symbols.find((s) => s.name === name)!;
      const bytes = core.readMemoryBytes(sym.address, 4)!;
      return new DataView(bytes.buffer).getFloat32(0, true);
    };

    expect(readU32('isr_count')).toBe(1);
    expect(readF32('main_result')).toBe(45.75);
    expect(readU32('main_fcsr_after')).toBe(readU32('main_fcsr_before'));
    expect(SRAM_BASE).toBeGreaterThan(0);
  });
});
