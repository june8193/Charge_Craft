import { describe, expect, it } from 'vitest';
import { generateReadOnlyMakefile } from '../../src/core/build/BuildConfig';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { resolveAddressToLocation } from '../../src/core/build/ElfParser';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { STAGE_1_1_STARTER_MAIN_C, SYSTEM_OVERLAY_FILES } from '../../src/core/starter/starterFiles';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';

describe('BuildEngine (Real Native Clang/LLD Integration)', () => {
  const toolchain = new NativeCompilerToolchain();
  const engine = new BuildEngine(toolchain);

  function createVfs(mainC: string): WorkspaceVfs {
    return new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [{ path: 'src/main.c', content: mainC, mtimeSeq: 1 }],
    });
  }

  it('builds starter src/main.c into .i, .o, and RV32IM .elf with valid .symtab and .debug_line', async () => {
    const vfs = createVfs(STAGE_1_1_STARTER_MAIN_C);
    const result = await engine.build(vfs);

    if (!result.ok) {
      throw new Error(`Expected build success, got (${result.failedStage}): ${result.rawLog}`);
    }
    expect(result.ok).toBe(true);

    expect(result.preprocessedSource).toContain('typedef unsigned int uint32_t;');
    expect(result.elfBytes.length).toBeGreaterThan(100);
    expect(result.elf.entryPoint).toBeGreaterThanOrEqual(0x08000000);
    expect(result.elf.memoryUsage.flashUsedBytes).toBeGreaterThan(0);
    expect(result.elf.memoryUsage.flashTotalBytes).toBe(256 * 1024);
    expect(result.elf.memoryUsage.sramTotalBytes).toBe(64 * 1024);

    const mainSym = result.elf.symbols.find((s) => s.name === 'main');
    expect(mainSym).toBeDefined();
    expect(result.elf.symbols.some((s) => s.name === '_start')).toBe(true);

    if (mainSym) {
      const loc = resolveAddressToLocation(result.elf.lineTable, mainSym.address);
      expect(loc).not.toBeNull();
      expect(loc?.file).toContain('main.c');
      expect(loc?.line).toBeGreaterThanOrEqual(26);
    }
  });

  it('reports structured compile diagnostic on C syntax error', async () => {
    const broken = `#include <stdint.h>\nint main(void) {\n  int x = 1\n  return x;\n}\n`;
    const result = await engine.build(createVfs(broken));

    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.failedStage).toBe('compile');
    expect(result.diagnostics.length).toBeGreaterThan(0);
    expect(result.diagnostics[0]).toMatchObject({
      stage: 'compile',
      stageLabel: '컴파일',
      file: 'src/main.c',
      line: 3,
    });
  });

  it('reports structured preprocess diagnostic when including locked mcu.h', async () => {
    const withMcuH = `#include "mcu.h"\nint main(void) { return 0; }\n`;
    const result = await engine.build(createVfs(withMcuH));

    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.failedStage).toBe('preprocess');
    expect(result.diagnostics[0]).toMatchObject({
      stage: 'preprocess',
      stageLabel: '전처리',
      file: 'src/main.c',
      line: 1,
      manualSectionId: 'mcu-gpio',
    });
  });

  it('reports structured link diagnostic on undefined symbol', async () => {
    const undef = `void missing_symbol_fn(void);\nint main(void) { missing_symbol_fn(); return 0; }\n`;
    const result = await engine.build(createVfs(undef));

    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.failedStage).toBe('link');
    expect(result.diagnostics[0]).toMatchObject({
      stage: 'link',
      stageLabel: '링크',
      manualSectionId: 'linker-symbols',
    });
    expect(result.diagnostics[0].explanation).toContain('missing_symbol_fn');
  });

  it('reports structured link diagnostic on SRAM overflow', async () => {
    const overflow = `#include <stdint.h>\nvolatile uint8_t huge_buf[70000];\nint main(void) { huge_buf[0] = 1; return 0; }\n`;
    const result = await engine.build(createVfs(overflow));

    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.failedStage).toBe('link');
    expect(result.diagnostics[0]).toMatchObject({
      stage: 'link',
      stageLabel: '링크',
      manualSectionId: 'memory-map',
    });
  });

  it('compiles multiple .c files with -I, -D, -Wall, -O2 into per-file .i/.o and links selected .o into .elf', async () => {
    const vfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [
        {
          path: 'include/hal_math.h',
          content: '#ifndef HAL_MATH_H\n#define HAL_MATH_H\nint hal_add(int a, int b);\n#endif\n',
          mtimeSeq: 1,
        },
        {
          path: 'src/hal_math.c',
          content: '#include "hal_math.h"\nint hal_add(int a, int b) { return a + b + BONUS_VAL; }\n',
          mtimeSeq: 2,
        },
        {
          path: 'src/main.c',
          content:
            '#include "hal_math.h"\nvolatile int result = 0;\nint main(void) { result = hal_add(2, 3); return 0; }\n',
          mtimeSeq: 3,
        },
      ],
    });

    const result = await engine.build(vfs, {
      compileSources: ['src/main.c', 'src/hal_math.c'],
      linkObjects: ['build/src/main.o', 'build/src/hal_math.o'],
      includeDirs: ['include'],
      defines: ['BONUS_VAL=10'],
      wall: true,
      optLevel: '-O2',
    });

    if (!result.ok) {
      throw new Error(`Expected multi-file build success, got (${result.failedStage}): ${result.rawLog}`);
    }

    expect(result.preprocessedByFile?.['src/main.c']).toContain('int hal_add(int a, int b);');
    expect(result.preprocessedByFile?.['src/hal_math.c']).toContain('a + b + 10');
    expect(result.objectsByPath?.['build/src/main.o']?.byteLength).toBeGreaterThan(0);
    expect(result.objectsByPath?.['build/src/hal_math.o']?.byteLength).toBeGreaterThan(0);
    expect(result.elf.symbols.some((s) => s.name === 'hal_add')).toBe(true);
    expect(result.elf.symbols.some((s) => s.name === 'main')).toBe(true);
  });

  it('reports undefined symbol when a compiled .o is excluded from linkObjects', async () => {
    const vfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [
        {
          path: 'src/hal_math.c',
          content: 'int hal_add(int a, int b) { return a + b; }\n',
          mtimeSeq: 1,
        },
        {
          path: 'src/main.c',
          content: 'int hal_add(int a, int b);\nint main(void) { return hal_add(1, 2); }\n',
          mtimeSeq: 2,
        },
      ],
    });

    const result = await engine.build(vfs, {
      compileSources: ['src/main.c', 'src/hal_math.c'],
      linkObjects: ['build/src/main.o'],
      includeDirs: ['include'],
      defines: [],
      wall: false,
      optLevel: '-O0',
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.failedStage).toBe('link');
    expect(result.diagnostics[0].explanation).toContain('hal_add');
  });

  it('reports duplicate symbol when two linked .o files define the same global symbol', async () => {
    const vfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [
        {
          path: 'src/a.c',
          content: 'int shared_counter = 1;\n',
          mtimeSeq: 1,
        },
        {
          path: 'src/main.c',
          content: 'int shared_counter = 2;\nint main(void) { return shared_counter; }\n',
          mtimeSeq: 2,
        },
      ],
    });

    const result = await engine.build(vfs, {
      compileSources: ['src/main.c', 'src/a.c'],
      linkObjects: ['build/src/main.o', 'build/src/a.o'],
      includeDirs: ['include'],
      defines: [],
      wall: false,
      optLevel: '-O0',
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.failedStage).toBe('link');
    expect(result.diagnostics[0].explanation).toContain('shared_counter');
  });

  it('normalizes include/ header paths in compile diagnostics', async () => {
    const vfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [
        {
          path: 'include/broken.h',
          content: 'typedef bad_type my_t;\n',
          mtimeSeq: 1,
        },
        {
          path: 'src/main.c',
          content: '#include "broken.h"\nint main(void) { return 0; }\n',
          mtimeSeq: 2,
        },
      ],
    });

    const result = await engine.build(vfs, {
      compileSources: ['src/main.c'],
      linkObjects: ['build/src/main.o'],
      includeDirs: ['include'],
      defines: [],
      wall: false,
      optLevel: '-O0',
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.diagnostics[0].file).toBe('include/broken.h');
  });

  it('generates deterministic read-only Makefile preview and populates .o T/U/t symbols and .elf memory map', async () => {
    const config = {
      compileSources: ['src/main.c', 'src/hal.c'],
      linkObjects: ['build/src/main.o', 'build/src/hal.o'],
      includeDirs: ['include', 'include/hal'],
      defines: ['USE_HAL=1'],
      wall: true,
      optLevel: '-O2' as const,
    };

    const mk1 = generateReadOnlyMakefile(config);
    const mk2 = generateReadOnlyMakefile(config);
    expect(mk1).toBe(mk2);
    expect(mk1).toContain('SRCS := src/main.c src/hal.c');
    expect(mk1).toContain('OBJS := build/src/main.o build/src/hal.o');
    expect(mk1).toContain('-O2');
    expect(mk1).toContain('-Wall');
    expect(mk1).toContain('-Iinclude');
    expect(mk1).toContain('-Iinclude/hal');
    expect(mk1).toContain('-DUSE_HAL=1');
    expect(mk1).toContain('\t$(CC) $(CFLAGS) -c $< -o $@');

    const vfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [
        {
          path: 'include/hal.h',
          content: '#ifndef HAL_H\n#define HAL_H\nint hal_add(int a, int b);\n#endif\n',
          mtimeSeq: 1,
        },
        {
          path: 'src/hal.c',
          content:
            '#include "hal.h"\nstatic int internal_bias(void) { return 3; }\nint hal_add(int a, int b) { return a + b + internal_bias(); }\n',
          mtimeSeq: 2,
        },
        {
          path: 'src/main.c',
          content:
            '#include "hal.h"\nconst char banner[] = "HAL";\nint g_counter = 1;\nint g_bss;\nint main(void) { return hal_add(g_counter, 2); }\n',
          mtimeSeq: 3,
        },
      ],
    });

    const result = await engine.build(vfs, {
      compileSources: ['src/main.c', 'src/hal.c'],
      linkObjects: ['build/src/main.o', 'build/src/hal.o'],
      includeDirs: ['include'],
      defines: [],
      wall: true,
      optLevel: '-O0',
    });

    if (!result.ok) {
      throw new Error(`Expected build success, got (${result.failedStage}): ${result.rawLog}`);
    }

    expect(result.makefilePreview).toContain('SRCS := src/main.c src/hal.c');
    expect(result.preprocessedByFile['src/main.c']).toContain('int hal_add(int a, int b);');
    expect(result.preprocessedByFile['src/hal.c']).toContain('internal_bias');

    const mainSyms = result.objectSymbolsByPath['build/src/main.o'];
    expect(mainSyms).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'main', kind: 'T' }),
        expect.objectContaining({ name: 'hal_add', kind: 'U' }),
      ]),
    );

    const halSyms = result.objectSymbolsByPath['build/src/hal.o'];
    expect(halSyms).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'hal_add', kind: 'T' }),
        expect.objectContaining({ name: 'internal_bias', kind: 't' }),
      ]),
    );

    expect(result.memoryMap.sections.map((s) => s.name)).toEqual([
      '.text',
      '.rodata',
      '.data',
      '.bss',
    ]);
    expect(result.memoryMap.sections.find((s) => s.name === '.text')?.size).toBeGreaterThan(0);
    expect(result.memoryMap.flashUsedBytes).toBeGreaterThan(0);
  });

  it('links soft-float runtime automatically across build and Makefile paths and executes IEEE-754 ops on Virtual MCU', async () => {
    const mainC = `#include <stdint.h>
volatile float f_in1 = 3.5f;
volatile float f_in2 = -1.25f;
volatile float f_add, f_sub, f_mul, f_div, f_neg;
volatile double d_in1 = 10.5;
volatile double d_in2 = 2.0;
volatile double d_add, d_sub, d_mul, d_div, d_from_f;
volatile float f_from_d;
volatile int32_t i32_from_f, i32_from_d;
volatile uint32_t u32_from_f;
volatile int64_t i64_from_d;
volatile uint64_t u64_from_d;
volatile float f_from_i32, f_from_i64;
volatile double d_from_i32, d_from_u64;
volatile uint32_t cmp_mask = 0;

int main(void) {
  float a = f_in1;
  float b = f_in2;
  f_add = a + b;
  f_sub = a - b;
  f_mul = a * b;
  f_div = a / b;
  f_neg = -b;

  double da = d_in1;
  double db = d_in2;
  d_add = da + db;
  d_sub = da - db;
  d_mul = da * db;
  d_div = da / db;

  d_from_f = (double)a;
  f_from_d = (float)da;

  i32_from_f = (int32_t)b;
  u32_from_f = (uint32_t)a;
  i32_from_d = (int32_t)(-da);
  i64_from_d = (int64_t)(-123456789012.0);
  u64_from_d = (uint64_t)(987654321098.0);

  f_from_i32 = (float)(-42);
  f_from_i64 = (float)(1000000000000LL);
  d_from_i32 = (double)(-42);
  d_from_u64 = (double)(1234567890123ULL);

  if (a > b) cmp_mask |= 1u << 0;
  if (b < a) cmp_mask |= 1u << 1;
  if (a != b) cmp_mask |= 1u << 2;
  if (a == 3.5f) cmp_mask |= 1u << 3;
  if (da >= db) cmp_mask |= 1u << 4;
  if (db <= da) cmp_mask |= 1u << 5;
  if (-0.0f == 0.0f) cmp_mask |= 1u << 6;

  __asm__ volatile("ebreak");
  return 0;
}
`;
    const vfs = createVfs(mainC);
    const buildRes = await engine.build(vfs);
    if (!buildRes.ok) {
      throw new Error(`Expected soft-float build ok, got (${buildRes.failedStage}): ${buildRes.rawLog}`);
    }

    const session = new SimulationSession();
    session.loadElf(buildRes.elf);
    const stepRes = session.step(200_000);
    expect(stepRes.status).toBe('halted');
    const snap = session.getSnapshot();
    expect(snap.hardFault).toBeNull();

    const watchByName = new Map(snap.watchVariables.map((w) => [w.name, w]));
    const readBytes = (symName: string, expectedSize: number): DataView => {
      const entry = watchByName.get(symName);
      expect(entry).toBeDefined();
      expect(entry!.rawBytes.length).toBeGreaterThanOrEqual(expectedSize);
      return new DataView(Uint8Array.from(entry!.rawBytes).buffer);
    };
    const readF32 = (symName: string): number => readBytes(symName, 4).getFloat32(0, true);
    const readF64 = (symName: string): number => readBytes(symName, 8).getFloat64(0, true);
    const readU32 = (symName: string): number => readBytes(symName, 4).getUint32(0, true);
    const readI64 = (symName: string): bigint => readBytes(symName, 8).getBigInt64(0, true);
    const readU64 = (symName: string): bigint => readBytes(symName, 8).getBigUint64(0, true);

    expect(readF32('f_add')).toBeCloseTo(2.25, 6);
    expect(readF32('f_sub')).toBeCloseTo(4.75, 6);
    expect(readF32('f_mul')).toBeCloseTo(-4.375, 6);
    expect(readF32('f_div')).toBeCloseTo(-2.8, 6);
    expect(readF32('f_neg')).toBeCloseTo(1.25, 6);

    expect(readF64('d_add')).toBeCloseTo(12.5, 12);
    expect(readF64('d_sub')).toBeCloseTo(8.5, 12);
    expect(readF64('d_mul')).toBeCloseTo(21.0, 12);
    expect(readF64('d_div')).toBeCloseTo(5.25, 12);
    expect(readF64('d_from_f')).toBeCloseTo(3.5, 12);
    expect(readF32('f_from_d')).toBeCloseTo(10.5, 6);

    expect(readU32('i32_from_f') | 0).toBe(-1);
    expect(readU32('u32_from_f')).toBe(3);
    expect(readU32('i32_from_d') | 0).toBe(-10);
    expect(readI64('i64_from_d')).toBe(-123456789012n);
    expect(readU64('u64_from_d')).toBe(987654321098n);

    expect(readF32('f_from_i32')).toBe(-42.0);
    expect(readF32('f_from_i64')).toBeCloseTo(1e12, -6);
    expect(readF64('d_from_i32')).toBe(-42.0);
    expect(readF64('d_from_u64')).toBe(1234567890123);
    expect(readU32('cmp_mask')).toBe(0x7f);

    // Makefile path also links soft-float cleanly
    const mkVfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [
        { path: 'src/main.c', content: mainC, mtimeSeq: 1 },
        {
          path: 'Makefile',
          content: generateReadOnlyMakefile({
            compileSources: ['src/main.c'],
            linkObjects: ['build/src/main.o'],
            includeDirs: [],
            defines: [],
            wall: true,
            optLevel: '-O0',
          }),
          mtimeSeq: 2,
        },
      ],
    });
    const mkRes = await engine.buildFromMakefile(mkVfs);
    expect(mkRes.ok).toBe(true);

    // Integer-only program does not pull in unused soft-float symbols
    const intOnlyRes = await engine.build(createVfs('int main(void) { return 0; }\n'));
    expect(intOnlyRes.ok).toBe(true);
    if (intOnlyRes.ok) {
      expect(intOnlyRes.elf.symbols.some((s) => s.name === '__addsf3' || s.name === '__adddf3')).toBe(false);
    }
  });

  it('provides freestanding <float.h> and lightweight <math.h> without external libm dependencies', async () => {
    const mainC = `#include <stdint.h>
#include <float.h>
#include <math.h>

volatile int32_t flt_radix = FLT_RADIX;
volatile int32_t flt_mant = FLT_MANT_DIG;
volatile int32_t flt_dig = FLT_DIG;
volatile int32_t dbl_mant = DBL_MANT_DIG;
volatile float flt_eps = FLT_EPSILON;
volatile float flt_max = FLT_MAX;
volatile double dbl_max = DBL_MAX;

volatile float out_fabsf, out_fminf, out_fmaxf, out_fmin_nan, out_sqrt2, out_sqrt9, out_sqrt0, out_sqrt_neg;
volatile double out_fabs;
volatile uint32_t checks_mask = 0;

int main(void) {
  float neg = -4.5f;
  double dneg = -7.25;
  out_fabsf = fabsf(neg);
  out_fabs = fabs(dneg);
  out_fminf = fminf(3.0f, -2.0f);
  out_fmaxf = fmaxf(3.0f, -2.0f);
  out_fmin_nan = fminf(NAN, 3.0f);
  out_sqrt2 = sqrtf(2.0f);
  out_sqrt9 = sqrtf(9.0f);
  out_sqrt0 = sqrtf(0.0f);
  out_sqrt_neg = sqrtf(-1.0f);

  if (isnan(NAN)) checks_mask |= 1u << 0;
  if (!isnan(1.0f)) checks_mask |= 1u << 1;
  if (isinf(INFINITY)) checks_mask |= 1u << 2;
  if (!isinf(1.0f)) checks_mask |= 1u << 3;
  if (isfinite(1.0f) && !isfinite(INFINITY) && !isfinite(NAN)) checks_mask |= 1u << 4;
  if (isnan(out_sqrt_neg)) checks_mask |= 1u << 5;
  if (FLT_MIN > 0.0f && FLT_MAX > 1e30f && DBL_MIN > 0.0) checks_mask |= 1u << 6;

  __asm__ volatile("ebreak");
  return 0;
}
`;
    const buildRes = await engine.build(createVfs(mainC));
    if (!buildRes.ok) {
      throw new Error(`Expected <float.h>/<math.h> build ok, got (${buildRes.failedStage}): ${buildRes.rawLog}`);
    }

    const session = new SimulationSession();
    session.loadElf(buildRes.elf);
    const stepRes = session.step(200_000);
    expect(stepRes.status).toBe('halted');
    const snap = session.getSnapshot();
    expect(snap.hardFault).toBeNull();

    const watchByName = new Map(snap.watchVariables.map((w) => [w.name, w]));
    const readView = (name: string): DataView => {
      const entry = watchByName.get(name);
      expect(entry).toBeDefined();
      return new DataView(Uint8Array.from(entry!.rawBytes).buffer);
    };

    expect(readView('flt_radix').getInt32(0, true)).toBe(2);
    expect(readView('flt_mant').getInt32(0, true)).toBe(24);
    expect(readView('flt_dig').getInt32(0, true)).toBe(6);
    expect(readView('dbl_mant').getInt32(0, true)).toBe(53);
    expect(readView('flt_eps').getFloat32(0, true)).toBeCloseTo(1.1920929e-7, 12);
    expect(readView('flt_max').getFloat32(0, true)).toBeGreaterThan(3.4e38);
    expect(readView('dbl_max').getFloat64(0, true)).toBeGreaterThan(1.7e308);

    expect(readView('out_fabsf').getFloat32(0, true)).toBe(4.5);
    expect(readView('out_fabs').getFloat64(0, true)).toBe(7.25);
    expect(readView('out_fminf').getFloat32(0, true)).toBe(-2.0);
    expect(readView('out_fmaxf').getFloat32(0, true)).toBe(3.0);
    expect(readView('out_fmin_nan').getFloat32(0, true)).toBe(3.0);
    expect(readView('out_sqrt2').getFloat32(0, true)).toBeCloseTo(Math.SQRT2, 6);
    expect(readView('out_sqrt9').getFloat32(0, true)).toBe(3.0);
    expect(readView('out_sqrt0').getFloat32(0, true)).toBe(0.0);
    expect(Number.isNaN(readView('out_sqrt_neg').getFloat32(0, true))).toBe(true);
    expect(readView('checks_mask').getUint32(0, true)).toBe(0x7f);
  });
});
