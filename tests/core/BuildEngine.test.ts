import { describe, expect, it } from 'vitest';
import { generateReadOnlyMakefile } from '../../src/core/build/BuildConfig';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { resolveAddressToLocation } from '../../src/core/build/ElfParser';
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
});
