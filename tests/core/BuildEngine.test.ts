import { describe, expect, it } from 'vitest';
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
});
