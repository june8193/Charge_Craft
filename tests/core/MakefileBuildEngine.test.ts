import { describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import type { IncrementalBuildCache } from '../../src/core/build/MakeSubsetRunner';
import { SYSTEM_OVERLAY_FILES } from '../../src/core/starter/starterFiles';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';

describe('BuildEngine.buildFromMakefile (Real Native Clang/LLD Incremental Integration)', () => {
  const toolchain = new NativeCompilerToolchain();
  const engine = new BuildEngine(toolchain);

  const BASE_MAKEFILE = [
    'CC := clang',
    'LD := ld.lld',
    'CFLAGS := --target=riscv32-unknown-elf -march=rv32im -mabi=ilp32 -ffreestanding -nostdlib -g -O0 -Wall -Iinclude',
    'OBJS := build/src/main.o build/src/helper.o',
    'TARGET := build/firmware.elf',
    '',
    '.PHONY: all clean',
    'all: $(TARGET)',
    '',
    '$(TARGET): $(OBJS)',
    '\t$(LD) -T system/linker.ld build/crt0.o $^ -o $@',
    '',
    'build/%.o: %.c',
    '\t$(CC) $(CFLAGS) -c $< -o $@',
  ].join('\n');

  function createWorkspace(makefileContent = BASE_MAKEFILE): WorkspaceVfs {
    return new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [
        {
          path: 'include/magic.h',
          content: '#ifndef MAGIC_H\n#define MAGIC_H\n#define MAGIC_VALUE 10\nint helper_val(void);\n#endif\n',
          mtimeSeq: 1,
        },
        {
          path: 'src/helper.c',
          content: '#include "magic.h"\nint helper_val(void) { return MAGIC_VALUE; }\n',
          mtimeSeq: 2,
        },
        {
          path: 'src/main.c',
          content: '#include "magic.h"\nvolatile int observed = 0;\nint main(void) { observed = helper_val(); return 0; }\n',
          mtimeSeq: 3,
        },
        {
          path: 'Makefile',
          content: makefileContent,
          mtimeSeq: 4,
        },
      ],
    });
  }

  it('builds .i, .o (T/U/t symbols), and .elf (Flash/SRAM map) from Makefile and transitions Rebuilt -> Cached', async () => {
    const vfs = createWorkspace();
    const cache: IncrementalBuildCache = { targets: {} };

    const first = await engine.buildFromMakefile(vfs, { cache });
    if (!first.ok) {
      throw new Error(`Expected build success, got (${first.failedStage}): ${first.rawLog}`);
    }

    expect(first.targetStatuses).toEqual({
      'build/src/main.o': 'Rebuilt',
      'build/src/helper.o': 'Rebuilt',
      'build/firmware.elf': 'Rebuilt',
    });
    expect(first.preprocessedByFile['src/main.c']).toContain('int helper_val(void);');
    expect(first.preprocessedByFile['src/helper.c']).toContain('return 10;');
    expect(first.objectSymbolsByPath['build/src/helper.o'].some((s) => s.name === 'helper_val' && s.kind === 'T')).toBe(true);
    expect(first.objectSymbolsByPath['build/src/main.o'].some((s) => s.name === 'helper_val' && s.kind === 'U')).toBe(true);
    expect(first.memoryMap.flashUsedBytes).toBeGreaterThan(0);
    expect(first.memoryMap.sramTotalBytes).toBe(64 * 1024);

    // Second build with no changes -> all Cached
    const second = await engine.buildFromMakefile(vfs, { cache });
    if (!second.ok) {
      throw new Error(`Expected cached build success, got (${second.failedStage}): ${second.rawLog}`);
    }
    expect(second.targetStatuses).toEqual({
      'build/src/main.o': 'Cached',
      'build/src/helper.o': 'Cached',
      'build/firmware.elf': 'Cached',
    });
    expect(second.elfBytes).toEqual(first.elfBytes);
  });

  it('reproduces stale .o when .h dependency is omitted and rebuilds properly once .h dependency is added', async () => {
    const vfs = createWorkspace();
    const cache: IncrementalBuildCache = { targets: {} };

    const build1 = await engine.buildFromMakefile(vfs, { cache });
    if (!build1.ok) throw new Error(build1.rawLog);
    const originalHelperObj = build1.objectsByPath?.['build/src/helper.o'];
    expect(originalHelperObj).toBeDefined();

    // Update header MAGIC_VALUE from 10 -> 42, but Makefile omits include/magic.h
    vfs.write(
      'include/magic.h',
      '#ifndef MAGIC_H\n#define MAGIC_H\n#define MAGIC_VALUE 42\nint helper_val(void);\n#endif\n',
    );

    const build2 = await engine.buildFromMakefile(vfs, { cache });
    if (!build2.ok) throw new Error(build2.rawLog);
    expect(build2.targetStatuses).toEqual({
      'build/src/main.o': 'Cached',
      'build/src/helper.o': 'Cached',
      'build/firmware.elf': 'Cached',
    });
    expect(build2.objectsByPath?.['build/src/helper.o']).toEqual(originalHelperObj);

    // Touch only main.c -> main.o Rebuilt, helper.o still Cached (stale!), firmware.elf Rebuilt
    vfs.write(
      'src/main.c',
      '#include "magic.h"\nvolatile int observed = 0;\nint main(void) { observed = helper_val() + 1; return 0; }\n',
    );
    const build3 = await engine.buildFromMakefile(vfs, { cache });
    if (!build3.ok) throw new Error(build3.rawLog);
    expect(build3.targetStatuses).toEqual({
      'build/src/main.o': 'Rebuilt',
      'build/src/helper.o': 'Cached',
      'build/firmware.elf': 'Rebuilt',
    });
    expect(build3.objectsByPath?.['build/src/helper.o']).toEqual(originalHelperObj);

    // Fix Makefile by adding build/src/helper.o: include/magic.h -> helper.o Rebuilt with new value!
    vfs.write('Makefile', `${BASE_MAKEFILE}\nbuild/src/helper.o: include/magic.h\n`);
    const build4 = await engine.buildFromMakefile(vfs, { cache });
    if (!build4.ok) throw new Error(build4.rawLog);
    expect(build4.targetStatuses).toEqual({
      'build/src/main.o': 'Cached',
      'build/src/helper.o': 'Rebuilt',
      'build/firmware.elf': 'Rebuilt',
    });
    expect(build4.preprocessedByFile['src/helper.c']).toContain('return 42;');
  });

  it('returns structured makefile diagnostic with Quick Fix when Tab is missing', async () => {
    const brokenMakefile = [
      'CC := clang',
      'build/%.o: %.c',
      '  $(CC) -c $< -o $@',
    ].join('\n');
    const vfs = createWorkspace(brokenMakefile);

    const result = await engine.buildFromMakefile(vfs);
    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.failedStage).toBe('makefile');
    expect(result.diagnostics[0]).toMatchObject({
      stage: 'makefile',
      file: 'Makefile',
      line: 3,
      message: '*** missing separator. Stop.',
    });
    expect(result.diagnostics[0].quickFix?.replacementLine).toBe('\t$(CC) -c $< -o $@');
  });
});
