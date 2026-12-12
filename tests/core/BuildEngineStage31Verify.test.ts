import { describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import type { IncrementalBuildCache } from '../../src/core/build/MakeSubsetRunner';
import { getSystemOverlayFilesForStage } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';

function createStage31Vfs(makefileContent: string): WorkspaceVfs {
  return new WorkspaceVfs({
    overlayFiles: getSystemOverlayFilesForStage('3-1'),
    playerFiles: [
      {
        path: 'include/make_lab.h',
        content: '#ifndef MAKE_LAB_H\n#define MAKE_LAB_H\nint make_lab_value(void);\n#endif\n',
        mtimeSeq: 1,
      },
      {
        path: 'src/main.c',
        content: '#include "make_lab.h"\nint make_lab_value(void) { return 42; }\nint main(void) { return make_lab_value(); }\n',
        mtimeSeq: 2,
      },
      {
        path: 'Makefile',
        content: makefileContent,
        mtimeSeq: 3,
      },
    ],
  });
}

describe('BuildEngine.buildVerify Stage 3-1 unification', () => {
  const engine = new BuildEngine(new NativeCompilerToolchain());

  it('fails direct buildVerify on Stage 3-1 when Makefile omits header dependency tracking', async () => {
    const staleMakefile = [
      'CC = clang',
      'CFLAGS = -Wall -Iinclude -Isystem/include',
      '',
      'all: build/firmware.elf',
      '',
      'build/src/main.o: src/main.c',
      '\t$(CC) $(CFLAGS) -c $< -o $@',
      '',
      'build/firmware.elf: build/src/main.o',
      '\t$(CC) $^ -o $@',
      '',
    ].join('\n');

    const vfs = createStage31Vfs(staleMakefile);
    const result = await engine.buildVerify(vfs, '3-1');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failedStage).toBe('makefile');
    }
  });

  it('succeeds direct buildVerify on Stage 3-1 when Makefile tracks header dependencies and supports incremental cache', async () => {
    const validMakefile = [
      'CC = clang',
      'CFLAGS = -Wall -Iinclude -Isystem/include',
      '',
      'all: build/firmware.elf',
      '',
      'build/src/main.o: src/main.c include/make_lab.h',
      '\t$(CC) $(CFLAGS) -c $< -o $@',
      '',
      'build/firmware.elf: build/src/main.o',
      '\t$(CC) $^ -o $@',
      '',
    ].join('\n');

    const vfs = createStage31Vfs(validMakefile);
    const cache: IncrementalBuildCache = { targets: {} };

    const first = await engine.buildVerify(vfs, '3-1', undefined, undefined, { cache });
    expect(first.ok).toBe(true);
    if (first.ok) {
      expect(first.targetStatuses?.['build/src/main.o']).toBe('Rebuilt');
    }

    const second = await engine.buildVerify(vfs, '3-1', undefined, undefined, { cache });
    expect(second.ok).toBe(true);
    if (second.ok) {
      expect(second.targetStatuses?.['build/src/main.o']).toBe('Cached');
    }
  });
});
